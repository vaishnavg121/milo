import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { closeMilo, environment } from './helpers';

const out = 'evidence/local/0110/background';

/** The real app with a stand-in Claude Code. Notifications and the menu by the clock are recorded. */
async function start(root: string, setUp: (repo: Repository) => string) {
  const data = path.join(root, 'data');
  const project = path.join(root, 'planner');
  for (const folder of [data, project, out]) await mkdir(folder, { recursive: true });
  const fakes = installFakeClis(root);
  await writeFile(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const chat = setUp(repo);
  repo.saveSetting('ui.route', { page: 'chat', id: chat });
  repo.close();
  const app = await electron.launch({ args: ['.'], env: { ...fakeCliEnvironment(environment(data), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' } });
  const page = await app.firstWindow();
  await app.evaluate(({ dialog, Menu, BrowserWindow, Tray }, folder) => {
    const g = globalThis as any;
    g.notes = [];
    g.asked = [];
    g.answer = 1;
    BrowserWindow.getAllWindows()[0].setContentSize(1280, 860);
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    dialog.showMessageBox = (async (...a: any[]) => (g.asked.push(a.at(-1)), { response: g.answer, checkboxChecked: false })) as any;
    // Electron's own would change the Start menu of whoever runs this test.
    g.miloTestNote = (options: { title: string; body: string }) => {
      const clicks: (() => void)[] = [];
      const note = { ...options, on: (_event: string, does: () => void) => void clicks.push(does), emit: () => clicks.forEach((c) => c()), show: () => void g.notes.push(note) };
      return note;
    };
    const tip = Tray.prototype.setToolTip;
    Tray.prototype.setToolTip = function (this: any, text) {
      g.tray = this;
      return tip.call(this, text);
    };
    // The menu is read, not opened: an open one waits for a click.
    Tray.prototype.popUpContextMenu = () => {};
    const build = Menu.buildFromTemplate.bind(Menu);
    Menu.buildFromTemplate = (t: any) => {
      if (t.some((i: any) => i.label === 'Quit Milo')) g.menu = t;
      return build(t);
    };
  }, project);
  await page.evaluate(async () => {
    const r = await window.milo.invoke('workspace.open', {});
    if (!r.ok) throw Error(r.error);
  });
  return { app, page, chat, project };
}
const chatWithClaude = (title: string, mode: 'chat' | 'work') => (repo: Repository) => {
  const { id } = repo.createChat(title);
  for (const key of ['chat.runtime', 'chat.activeRuntime']) repo.saveSetting(`${key}/${id}`, 'claude-code');
  repo.saveSetting(`chat.mode/${id}`, mode);
  return id;
};
const notes = (app: ElectronApplication) => app.evaluate(() => (globalThis as any).notes.map((n: any) => `${n.title}|${n.body}`) as string[]);
const visible = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible());
/** Windows makes the menu when the icon is clicked with the right button; Linux has it before. */
const menu = (app: ElectronApplication) =>
  app.evaluate(() => {
    const g = globalThis as any;
    if (process.platform !== 'linux') g.tray.emit('right-click');
    return g.menu.map((i: any) => i.label).filter(Boolean) as string[];
  });
const answers = (page: Page) => page.locator('.message', { hasText: 'Claude stub reply.' });
const box = (page: Page) => page.getByLabel('Claude Code draft message');

test('Milo goes on without its window, tells what the user needs to know, and sends the message that waited', async () => {
  test.setTimeout(120000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-background-'));
  const { app, page, chat } = await start(root, chatWithClaude('Semester planner', 'work'));
  try {
    // In the first moments the box can still be replaced while the conversation opens.
    await expect(async () => {
      await box(page).fill('Please edit the notes.');
      await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeEnabled({ timeout: 2000 });
    }).toPass({ timeout: 20000 });
    await box(page).press('Enter');
    await expect(page.getByRole('button', { name: 'Approve once' })).toBeVisible({ timeout: 20000 });

    // The agent is at work: the box stays open, and Enter lets the message wait.
    await box(page).fill('Then say which file it was.');
    await page.screenshot({ path: `${out}/writing-the-next-message.png` });
    await box(page).press('Enter');
    const waiting = page.getByRole('group', { name: 'Next messages' });
    await expect(waiting).toContainText('Then say which file it was.');
    await expect(waiting).toContainText('Goes when the agent is done');
    await expect(box(page)).toHaveValue('');
    await page.screenshot({ path: `${out}/waiting.png` });

    // The close button of the window, not of the app.
    await page.evaluate(() => window.milo.invoke('window.control', { action: 'close' }));
    await expect.poll(() => visible(app)).toBe(false);
    expect((await notes(app)).at(-1)).toMatch(/^Milo keeps running\|/);
    expect(await menu(app)).toEqual(['Open Milo', '1 agent waits for you', 'Claude Code: Semester planner', 'Check for updates', 'Quit Milo']);

    // Answered from elsewhere, as the phone will do it. Both messages finish with the window closed.
    await page.evaluate(async (chatId) => {
      const s = await window.milo.invoke('cliRuntime.state', { runtime: 'claude-code', chatId });
      if (!s.ok) throw Error(s.error);
      await window.milo.invoke('cliRuntime.approve', { runtime: 'claude-code', chatId, approvalId: s.value.approvals[0].id, decision: 'accept' });
    }, chat);
    await expect.poll(() => notes(app), { timeout: 20000 }).toContain('Claude Code is done|Semester planner\nClaude stub reply.');
    // One notification for both: after the first answer the work was not over.
    expect((await notes(app)).filter((n) => n.startsWith('Claude Code is done'))).toHaveLength(1);
    await expect.poll(() => menu(app)).toEqual(['Open Milo', 'Nothing is running', 'Check for updates', 'Quit Milo']);

    // Somewhere else in Milo, a click on the notification opens the conversation.
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'general' } })));
    await app.evaluate(() => (globalThis as any).notes.at(-1).emit('click'));
    await expect.poll(() => visible(app)).toBe(true);
    await expect(answers(page)).toHaveCount(2);
    await expect(page.locator('.message', { hasText: 'Then say which file it was.' })).toHaveCount(1);
    await expect(waiting).toHaveCount(0);
    await page.screenshot({ path: `${out}/opened-again.png` });

    // Quit in the menu by the clock ends Milo.
    const ended = app.waitForEvent('close');
    await app.evaluate(() => void setTimeout(() => (globalThis as any).menu.at(-1).click(), 50));
    await ended;
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true });
  }
});

test('after Stop the next message stays, can be edited, and goes when the user says so', async () => {
  test.setTimeout(120000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-next-'));
  const { app, page } = await start(root, chatWithClaude('Essay', 'work'));
  try {
    const waiting = page.getByRole('group', { name: 'Next messages' });
    // In the first moments the box can still be replaced while the conversation opens.
    await expect(async () => {
      await box(page).fill('Please edit the notes.');
      await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeEnabled({ timeout: 2000 });
    }).toPass({ timeout: 20000 });
    await box(page).press('Enter');
    await expect(page.getByRole('button', { name: 'Approve once' })).toBeVisible({ timeout: 20000 });
    for (const text of ['Shorten the first part.', 'And check the spelling.']) {
      await box(page).fill(text);
      await page.getByRole('button', { name: 'Send when the agent is done' }).click();
      await expect(waiting).toContainText(text);
    }
    await page.screenshot({ path: `${out}/two-waiting.png` });
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(waiting).toContainText('Still waiting. You stopped the agent.', { timeout: 20000 });
    await page.screenshot({ path: `${out}/held.png` });
    expect(await answers(page).count()).toBe(0);
    await waiting.getByRole('button', { name: 'Edit this message' }).first().click();
    await expect(box(page)).toHaveValue('Shorten the first part.');
    await expect(waiting.getByRole('listitem')).toHaveCount(1);
    await waiting.getByRole('button', { name: 'Send now' }).click();
    await expect(answers(page)).toHaveCount(1, { timeout: 20000 });
    await expect(waiting).toHaveCount(0);
    await expect(box(page)).toHaveValue('Shorten the first part.');

    // Switched off, closing the window ends Milo as before.
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'general', target: '[aria-label="Keep running when closed"]' } })));
    const keep = page.getByRole('switch', { name: 'Keep running when closed' });
    await expect(keep).toBeChecked();
    await expect(page.getByRole('switch', { name: 'Notifications' })).toBeChecked();
    await page.screenshot({ path: `${out}/settings.png` });
    await keep.click();
    await expect(keep).not.toBeChecked();
    const ended = app.waitForEvent('close');
    await page.evaluate(() => void window.milo.invoke('window.control', { action: 'close' }));
    await ended;
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true });
  }
});
