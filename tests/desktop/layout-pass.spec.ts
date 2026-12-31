// Every screen of Milo at many sizes, zooms, fonts and divider positions, looked at by layoutFaults: nothing may lie on
// top of something else, be cut off, stick out of its box or be squeezed. STUB CLIs; disposable profile.
// MILO_LAYOUT_SHOTS=<folder> keeps a picture of every view with a fault.
import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment } from './helpers';
import { closePicker, pickAgent, setUpMilo, toProviders } from '../support/choices';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { listFaults, showLayout, sweepLayout, type FoundFault, type LayoutView } from '../support/layoutCheck';

/** The smallest window, common ones, both sides of the width where the tools move under the chat, and large text. */
const PAGE: LayoutView[] = [
  { width: 900, height: 640 },
  { width: 1024, height: 768, comic: true },
  { width: 1280, height: 720, zoom: 1.5 },
  { width: 1440, height: 900, sidebar: 'collapsed' },
  { width: 1440, height: 900, zoom: 2, comic: true },
  { width: 1920, height: 1080, comic: true, sidebarWidth: 170 },
  { width: 900, height: 640, comic: true, sidebarWidth: 320 },
  { width: 900, height: 640, zoom: 1.5, sidebar: 'collapsed' },
];
/** With the tools beside or under the chat, the dividers count as well. */
const TOOLS: LayoutView[] = [
  { width: 1210, height: 800, comic: true, sidebar: 'collapsed', split: 65 },
  { width: 1210, height: 800, split: 70 },
  { width: 1210, height: 800, comic: true, split: 30 },
  { width: 1320, height: 900, zoom: 1.05, comic: true, sidebar: 'collapsed', split: 70 },
  { width: 1440, height: 900, split: 50 },
  { width: 1210, height: 640, comic: true, sidebarWidth: 320, split: 70 },
  { width: 1200, height: 800, split: 50 },
  { width: 900, height: 640, comic: true, split: 70 },
  { width: 900, height: 640, split: 30 },
  { width: 1440, height: 900, zoom: 1.5, comic: true, split: 50 },
  { width: 1920, height: 1080, comic: true, split: 70 },
];

const LONG = 'A conversation with quite a long name about the semester planner and its tests';
async function open() {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-layout-'));
  const project = path.join(root, 'a project with a long folder name');
  const data = path.join(root, 'data');
  await mkdir(project, { recursive: true });
  await mkdir(data, { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# Project\n');
  await writeFile(path.join(project, 'package.json'), JSON.stringify({ scripts: { test: 'node --test' } }));
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const semester = repo.createProject('Semester planner with a long name', 'Everything about the semester, in one place.', null);
  for (const name of ['Weather', 'Recipes', 'Milo']) repo.createProject(name, '', null);
  for (let i = 0; i < 24; i++) repo.saveMessage(repo.createChat(i % 3 ? `Chat number ${i}` : `${LONG} ${i}`, i % 4 ? null : semester.id).id, 'Hello');
  repo.updatePreferences({ startup: 'new-chat' });
  repo.close();
  const fakes = installFakeClis(root);
  const delay = (ms: number) => {
    writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: fakes.codexState().log || [], autoDelay: ms }));
    writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: fakes.claudeState().log || [], autoDelay: ms }));
  };
  delay(300);
  const env = { ...fakeCliEnvironment(environment(data), [fakes.codexDir, fakes.claudeDir, fakes.cursorDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    dialog.showMessageBox = (async () => ({ response: 0, checkboxChecked: false })) as any;
  }, project);
  await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
  await expect(page.locator('.sidebar .recent-item').first()).toBeVisible();
  return { app, page, delay, close: async () => (await closeMilo(app), await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {})) };
}
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
async function useCodex(page: Page) {
  await page.getByRole('button', { name: /^Choose .* model$/ }).first().click();
  const picker = page.getByRole('dialog', { name: 'Choose model', exact: true });
  await pickAgent(picker, 'Codex');
}
async function report(found: FoundFault[], name: string) {
  if (process.env.MILO_LAYOUT_SHOTS) await writeFile(path.join(process.env.MILO_LAYOUT_SHOTS, `${name}.txt`), listFaults(found).join('\n'));
  expect(listFaults(found)).toEqual([]);
}
async function run(name: string, steps: (app: ElectronApplication, page: Page, look: (where: string, views?: LayoutView[]) => Promise<void>, delay: (ms: number) => void) => Promise<void>) {
  const { app, page, delay, close } = await open();
  const found: FoundFault[] = [];
  try {
    await steps(app, page, (where, views = PAGE) => sweepLayout(app, page, where, views, found), delay);
  } finally {
    await close();
  }
  await report(found, name);
}
const wide: LayoutView = { width: 1440, height: 900 };

test('layout: the start pages, lists and plugins', async () => {
  test.setTimeout(240_000);
  await run('pages', async (app, page, look) => {
    await look('new chat');
    await button(page, 'Work').click();
    await look('new chat in Work');
    await button(page, 'Milo').click();
    await look('Milo mode');
    await showLayout(app, page, wide);
    await button(page, 'Chat').click();
    await button(page, 'Projects').click();
    await look('projects');
    await showLayout(app, page, wide);
    await page.locator('.main-content').getByText('Semester planner with a long name').first().click();
    await look('one project');
    await button(page, 'Plugins').click();
    await look('plugins');
    await showLayout(app, page, wide);
    // The official list of packages, as a stand-in.
    await app.evaluate(({ net }) => {
      const list = { plugins: Array.from({ length: 5 }, (_, i) => ({ name: `a-package-with-a-rather-long-name-${i}`, description: 'Plans, reviews and remembers for your coding agent, and says so in a sentence that is longer than one line on most windows.', category: 'development', source: './plugins/x' })) };
      net.fetch = (async (url: string) => new Response(String(url).endsWith('marketplace.json') ? JSON.stringify(list) : '', { status: String(url).endsWith('marketplace.json') ? 200 : 404 })) as typeof net.fetch;
    });
    await page.getByRole('tab', { name: 'Packages' }).click();
    await expect(page.getByRole('list', { name: 'Official packages' }).getByRole('listitem')).toHaveCount(5);
    await look('plugins: packages');
    await showLayout(app, page, wide);
    await page.getByRole('tab', { name: /^Updates/ }).click();
    await look('plugins: updates');
    await button(page, 'Videos').click();
    await look('videos');
    await showLayout(app, page, wide);
    await button(page, 'Routines').click();
    await look('routines');
    await showLayout(app, page, wide);
    await page.getByLabel('What should Milo do again and again?').fill('Three practice questions from my notes every weekday, ready by 18:00');
    await page.getByRole('combobox', { name: 'Models' }).selectOption('paid');
    await button(page, 'Plan it with me').click();
    await expect(page.locator('.routine-questions fieldset')).toHaveCount(3, { timeout: 30_000 });
    await look('a routine: questions');
    await showLayout(app, page, wide);
    await button(page, 'Use your suggestions for the rest').click();
    await expect(button(page, 'This is right, without a folder')).toBeVisible({ timeout: 30_000 });
    await look('a routine: the plan');
    await showLayout(app, page, wide);
    await button(page, 'Choose the folder').click();
    await expect(button(page, 'This is right')).toBeVisible();
    await look('a routine: the plan with a folder');
    await showLayout(app, page, wide);
    // Posts: the user's own app, and two that wait for a yes.
    await button(page, 'All routines').click();
    await page.getByLabel('What should Milo do again and again?').fill('My daily posts for LinkedIn and X about what I learn');
    await page.getByRole('combobox', { name: 'Models' }).selectOption('paid');
    await button(page, 'Plan it with me').click();
    await button(page, 'Use your suggestions for the rest').click({ timeout: 30_000 });
    await button(page, 'This is right').click({ timeout: 30_000 });
    const did = page.getByRole('region', { name: 'What it did' }).getByRole('listitem');
    await button(page, 'Trial run').click();
    await expect(did.first()).toContainText('Done', { timeout: 60_000 });
    await button(page, 'Run now').click();
    await expect(did).toHaveCount(2, { timeout: 30_000 });
    await expect(did.first()).toContainText('Done', { timeout: 60_000 });
    await look('a routine that wrote posts');
    await showLayout(app, page, wide);
    if (await button(page, 'All routines').count()) await button(page, 'All routines').click();
    await expect(page.locator('.post-card')).toHaveCount(2);
    await look('posts that wait');
    await showLayout(app, page, wide);
    const places = page.getByRole('region', { name: 'Where Milo may post' });
    await places.getByRole('button', { name: 'Connect' }).first().click();
    await expect(page.getByRole('dialog', { name: 'Connect LinkedIn' })).toBeVisible();
    await look('connecting LinkedIn');
    await page.getByRole('dialog', { name: 'Connect LinkedIn' }).getByRole('button', { name: 'Cancel' }).click();
    await showLayout(app, page, wide);
    await button(page, 'Search').click();
    await look('search');
  });
});

test('layout: a conversation, its panels and its windows', async () => {
  test.setTimeout(240_000);
  await run('conversation', async (app, page, look) => {
    await showLayout(app, page, wide);
    await useCodex(page);
    // A second account, so that the model window has its choice.
    await page.evaluate(async () => (window as any).milo.invoke('cliRuntime.accounts', { action: 'add', runtime: 'codex', name: 'College' }));
    await page.getByLabel('Codex draft message').fill('rich reply please');
    await button(page, 'Send').click();
    await expect(button(page, 'Send')).toBeVisible({ timeout: 30_000 });
    await look('conversation');
    await showLayout(app, page, wide);
    await page.locator('.task-list > summary').click();
    await look('conversation with its task list open');
    await showLayout(app, page, wide);
    await page.getByLabel('Codex draft message').fill('A long message.\n'.repeat(12));
    await look('long draft');
    await page.getByLabel('Codex draft message').fill('');
    await showLayout(app, page, wide);
    await button(page, 'Chat actions').click();
    await look('chat menu');
    await page.keyboard.press('Escape');
    await page.locator('.menu-dismiss').click({ timeout: 1000 }).catch(() => {});
    await showLayout(app, page, wide);
    await button(page, 'Choose Codex model').click();
    await look('model window');
    const picker = page.getByRole('dialog', { name: 'Choose model', exact: true });
    await toProviders(picker);
    await look('model window, providers');
    await closePicker(picker);
    await showLayout(app, page, wide);
    await button(page, 'Workspace hub').click();
    await look('overview');
    await page.keyboard.press('Escape');
    await showLayout(app, page, wide);
    await button(page, 'Side chat').click();
    await look('side chat');
  });
});

test('layout: the work tools beside and under the chat', async () => {
  test.setTimeout(300_000);
  await run('tools', async (app, page, look) => {
    await showLayout(app, page, wide);
    await useCodex(page);
    await button(page, 'Work').click();
    await button(page, 'Tools').click();
    const dock = page.locator('.conversation-dock');
    await expect(dock).toBeVisible();
    const tools = page.getByRole('navigation', { name: 'Work tools' });
    for (const name of await tools.getByRole('button').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')!))) {
      await showLayout(app, page, wide);
      await tools.getByRole('button', { name, exact: true }).click();
      await look(`tools: ${name}`, TOOLS);
    }
    await showLayout(app, page, wide);
    await button(page, 'Side chat').click();
    await look('tools and side chat', TOOLS);
    await showLayout(app, page, wide);
    await button(page, 'Maximize work area').click();
    await look('tools alone', TOOLS);
  });
});

test('layout: dividers dragged from end to end, panels opened and closed on the way', async () => {
  test.setTimeout(240_000);
  await run('dragging', async (app, page, look) => {
    await showLayout(app, page, { width: 1500, height: 900, comic: true });
    await useCodex(page);
    await button(page, 'Work').click();
    /** Drags a divider in steps with the button held down, and looks at every stop. */
    const drag = async (name: string, to: [number, number][]) => {
      const box = (await page.getByRole('separator', { name, exact: true }).boundingBox())!;
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      for (const [dx, dy] of to) {
        await page.mouse.move(x + dx, y + dy, { steps: 4 });
        await look(`${name} dragged by ${dx}, ${dy}`, []);
      }
      await page.mouse.up();
      await look(`${name} let go`, []);
    };
    await drag('Resize sidebar', [[-200, 0], [-40, 0], [60, 0], [300, 0]]);
    await button(page, 'Tools').click();
    await drag('Resize chat and work tools', [[-600, 0], [-200, 0], [200, 0], [600, 0], [0, 0], [-600, 0]]);
    await button(page, 'Side chat').click();
    await look('side chat opened', []);
    await button(page, 'Maximize work area').click();
    await look('tools maximized', []);
    await button(page, 'Restore chat and tools').click();
    await look('tools restored', []);
    await button(page, 'Close tools').click();
    await look('tools closed', []);
    await drag('Resize panel', [[-500, 0], [100, 0], [500, 0]]);
    await button(page, 'Collapse sidebar').click();
    await look('sidebar collapsed', []);
    // The window itself, made smaller and larger with everything open.
    await button(page, 'Tools').click();
    for (const width of [1400, 1260, 1190, 1000, 900, 1100, 1300, 1700]) {
      await app.evaluate(({ BrowserWindow }, w) => BrowserWindow.getAllWindows()[0].setContentSize(w, 760), width);
      await page.waitForTimeout(150);
      await look(`window made ${width} wide`, []);
    }
  });
});

test('layout: several agents at once', async () => {
  test.setTimeout(240_000);
  await run('team', async (app, page, look, delay) => {
    await showLayout(app, page, wide);
    await button(page, 'Work').click();
    const box = page.locator('.agent-configuration textarea, .agent-composer textarea').first();
    await box.click();
    await page.keyboard.type('@');
    await expect(page.getByRole('listbox', { name: 'Agents' }).getByRole('option').first()).toBeVisible();
    await look('the list of agents');
    await expect(page.getByRole('listbox', { name: 'Agents' })).toBeVisible();
    await showLayout(app, page, wide);
    await box.fill('');
    await page.keyboard.type('@co');
    await page.keyboard.press('Enter');
    const chooser = page.getByRole('dialog', { name: 'Model of Codex' });
    await expect(chooser.getByRole('option', { selected: true }).first()).toBeVisible({ timeout: 20_000 });
    await look('choosing the model of an agent');
    await expect(chooser).toBeVisible();
    await showLayout(app, page, wide);
    await page.keyboard.press('Escape');
    await box.fill('@Codex TEAMPART week. @Claude TEAMPART marks.');
    const start = page.getByRole('button', { name: 'Start 2 agents' });
    await expect(start).toBeEnabled({ timeout: 20_000 });
    await look('agents named in the message box');
    await showLayout(app, page, wide);
    delay(60_000);
    await start.click();
    await expect(page.locator('.team-pane')).toHaveCount(2, { timeout: 15_000 });
    await expect(page.locator('.team-pane .task-list.is-live')).toHaveCount(2, { timeout: 15_000 });
    await look('agents side by side');
    await showLayout(app, page, wide);
    const more = page.locator('.team-pane').first().getByRole('button', { name: /^More for/ });
    await more.click();
    await look('the menu of an agent', []);
    await page.getByRole('menuitem', { name: 'Put aside' }).click();
    await look('an agent put aside');
    await showLayout(app, page, wide);
    await page.getByRole('group', { name: 'Put aside' }).getByRole('button').click();
    await page.locator('.team-pane').first().getByRole('button', { name: /^Zoom in/ }).click();
    await look('an agent that fills the desk');
  });
});

test('layout: Milo mode, from the start to the team at work', async () => {
  test.setTimeout(300_000);
  await run('milo', async (app, page, look, delay) => {
    await showLayout(app, page, wide);
    await button(page, 'Milo').click();
    await setUpMilo(page, 'Discuss first', async (dialog) => {
      await look('setup');
      await showLayout(app, page, wide);
      await dialog.getByText('More settings', { exact: true }).click();
      await look('setup, more settings');
      await showLayout(app, page, wide);
    });
    await page.getByLabel('Project statement').fill('A tip calculator for a table of friends.');
    await look('statement');
    await showLayout(app, page, wide);
    await page.getByLabel('Project statement').press('Enter');
    await expect(page.locator('.auto-status')).toContainText('Your turn', { timeout: 30_000 });
    await look('talk');
    await showLayout(app, page, wide);
    await button(page, 'Controls').click();
    const controls = page.locator('.auto-side');
    await expect(controls.getByRole('heading', { name: 'Limits' })).toBeVisible();
    await expect(controls.getByRole('button', { name: /^(Pause|Stop)/ })).toHaveCount(0);
    await expect(page.locator('.milo-side')).toHaveCount(0);
    await look('discussion with controls', [...PAGE, ...TOOLS]);
    await showLayout(app, page, wide);
    await button(page, 'Close controls').click();
    await page.getByLabel('Message to Milo').fill('Friends at dinner, warm and light.');
    await button(page, 'Send').click();
    await button(page, 'Show me the plan').click({ timeout: 30_000 });
    const plan = page.getByRole('region', { name: 'The plan', exact: true });
    await expect(plan).toContainText('Tip calculation', { timeout: 30_000 });
    await look('plan');
    await showLayout(app, page, wide);
    delay(90_000);
    await plan.getByRole('button', { name: 'Approve and build' }).click();
    await expect(page.getByRole('region', { name: 'Working now' }).getByRole('article').first()).toBeVisible({ timeout: 30_000 });
    await look('team at work');
    await showLayout(app, page, wide);
    await button(page, 'Progress').click();
    await expect(page.locator('.auto-step.is-current .task-list.is-live').first()).toContainText('Write the part', { timeout: 15_000 });
    await look('progress');
  });
});

test('layout: every page of the settings', async () => {
  test.setTimeout(300_000);
  await run('settings', async (app, page, look) => {
    await button(page, 'Settings').click();
    const nav = page.getByRole('navigation', { name: 'Settings sections' });
    const sections = [...readFileSync('src/renderer/src/settingsRegistry.ts', 'utf8').match(/settingsSections = \[([\s\S]*?)\] as const/)![1].matchAll(/\['[\w-]+',\s*'([^']+)'\]/g)].map((m) => m[1]);
    for (const name of sections) {
      await showLayout(app, page, wide);
      await nav.getByRole('button', { name, exact: true }).click();
      await page.waitForTimeout(400);
      await look(`settings: ${name}`, [PAGE[0], PAGE[4], PAGE[5]]);
    }
  });
});
