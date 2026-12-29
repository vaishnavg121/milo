// "When a limit is reached": in Work the next agent goes on only as the user set it, in Chat nothing changes by itself.
// The agents are stand-ins (tests/fixtures/fake-cli); Milo's main process, handover and window are the real ones.
import { expect, test, _electron as electron } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { closePicker, pickAgent } from '../support/choices';

const shots = process.env.MILO_SHOTS;

test('at a limit Work hands over as it was set, with the same conversation, and Chat only says so', async () => {
  test.setTimeout(180_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-limits-'));
  const project = path.join(root, 'project');
  await mkdir(project);
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir, fakes.cursorDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  let app = await electron.launch({ args: ['.'], env });
  const claudeLog = () => fakes.claudeState().log.join('\n');
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow, dialog }, folder) => {
      BrowserWindow.getAllWindows()[0].setContentSize(1280, 950);
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as any;
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await pickAgent(picker, 'Codex');
    const codex = page.getByRole('button', { name: 'Choose Codex model', exact: true });
    const claude = page.getByRole('button', { name: 'Choose Claude Code model', exact: true });
    const history = page.locator('.history-scroll');
    const notice = history.locator('.chat-notice[role=alert]');
    const send = async (text: string) => {
      await page.getByLabel('Codex draft message').fill(text);
      await page.getByRole('button', { name: 'Send', exact: true }).click();
    };

    // Chat: it says so and offers the free models. Nothing changes by itself.
    await expect(page.getByRole('button', { name: /^When a limit is reached:/ })).toHaveCount(0);
    await send('Please use up the plan.');
    await expect(notice).toContainText('Codex reached its limit.', { timeout: 30_000 });
    await expect(notice).toContainText('In Chat, Milo never changes the model by itself.');
    // One box about it: the message above does not tell the same again.
    await expect(history.locator('.chat-notice:visible')).toHaveCount(1);
    if (shots) await page.screenshot({ path: path.join(shots, 'limit-chat.png') });
    await notice.getByRole('button', { name: 'Show the free models' }).click();
    await expect(picker.getByRole('group', { name: 'Free models', exact: true })).toBeVisible();
    await expect(picker.getByRole('group', { name: 'Agents', exact: true })).toHaveCount(0);
    await closePicker(picker);
    await expect(codex).toBeVisible();
    expect(claudeLog()).not.toMatch(/prompt:/);

    // Free models cannot answer in Side Chat, so it offers the other agents. It starts with the main one's agent.
    await page.getByRole('button', { name: 'Side chat', exact: true }).click();
    const side = page.getByRole('complementary', { name: 'Side Chat panel' }).getByLabel('Side Chat', { exact: true });
    await side.getByLabel('Codex draft message').fill('Please use up the plan.');
    await side.getByRole('button', { name: 'Send', exact: true }).click();
    await side.getByRole('button', { name: 'Choose another agent' }).click({ timeout: 30_000 });
    await expect(picker.getByRole('button', { name: /^Claude Code/ })).toBeVisible();
    if (shots) await page.screenshot({ path: path.join(shots, 'limit-side.png') });
    await closePicker(picker);
    await page.getByRole('button', { name: 'Side chat', exact: true }).click();
    await expect(side).toBeHidden();

    // Work starts by asking as well.
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    const setting = page.getByRole('button', { name: /^When a limit is reached:/ });
    await expect(setting).toHaveAccessibleName('When a limit is reached: Stop and ask me');
    await send('Build the page and use up the plan.');
    await expect(notice.getByRole('button', { name: 'Go on with a free model' })).toBeVisible({ timeout: 30_000 });
    expect(claudeLog()).not.toMatch(/prompt:/);

    // The user ticks Claude Code, first in the order.
    await setting.click();
    const dialog = page.getByRole('dialog', { name: 'When a limit is reached' });
    await dialog.getByRole('radio', { name: /my other agents/ }).check();
    await dialog.getByRole('checkbox', { name: /Claude Code/ }).check();
    await dialog.getByRole('button', { name: 'Claude Code earlier' }).click();
    await expect(dialog.getByRole('listitem').first()).toContainText('1. Claude Code');
    if (shots) await page.screenshot({ path: path.join(shots, 'limit-setting.png') });
    await page.keyboard.press('Escape');
    await expect(setting).toHaveAccessibleName(/my other agents/);

    // The next limit hands over by itself: the same conversation, who and why, and the work goes on.
    await send('Now build the footer and use up the plan.');
    await expect(claude).toBeVisible({ timeout: 40_000 });
    await expect(history.locator('.handoff-event').last()).toContainText('Codex reached its limit. Claude Code goes on');
    await expect(history.getByText('Milo asked the next agent to go on from here.')).toBeVisible();
    await expect(history).toContainText('Claude stub reply.', { timeout: 30_000 });
    await expect(history).toContainText('Now build the footer');
    await expect.poll(claudeLog).toMatch(/prompt:\[Milo context handoff: you \(Claude Code\)[^\n]*\|message:The agent before you reached its usage limit/);
    if (shots) await page.screenshot({ path: path.join(shots, 'limit-taken-over.png') });

    // Later, also after a restart, the first one can go on again. Going back sends nothing.
    await closeMilo(app);
    const repo = new Repository(path.join(root, 'data', 'milo.sqlite3'));
    const chatId = repo.snapshot().chats[0].id;
    const back = repo.setting<{ who: string; until: string } | null>(`limits.back/${chatId}`, null)!;
    expect(back.who).toBe('Codex');
    expect(Date.parse(back.until)).toBeGreaterThan(Date.now());
    repo.saveSetting(`limits.back/${chatId}`, { ...back, until: new Date(Date.now() - 1000).toISOString() });
    repo.saveSetting('ui.route', { page: 'chat', id: chatId });
    repo.close();
    const sent = fakes.codexState().log.filter((l) => l.startsWith('prompt:')).length;
    app = await electron.launch({ args: ['.'], env });
    const again = await app.firstWindow();
    const offer = again.locator('.history-scroll .chat-notice', { hasText: 'Codex can go on again.' });
    await expect(offer).toBeVisible({ timeout: 40_000 });
    if (shots) await again.screenshot({ path: path.join(shots, 'limit-back.png') });
    await offer.getByRole('button', { name: 'Go back to Codex' }).click();
    await expect(again.getByRole('button', { name: 'Choose Codex model', exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(offer).toHaveCount(0);
    await expect(again.locator('.handoff-event').last()).toContainText('Back to Codex');
    expect(fakes.codexState().log.filter((l) => l.startsWith('prompt:')).length).toBe(sent);
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});
