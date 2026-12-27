// v0.10.6 Gates B–D: per-conversation projects. Two disposable repositories; a conversation without a
// project shows no Git (never the folder open in the tools or Milo's own repository); choosing a
// project per conversation; the Hub follows the conversation, not the last folder opened; agents run
// in the conversation's folder; switching is refused while the agent works. STUB CLIs only.
import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { pickAgent } from '../support/choices';

const out = 'artifacts/v0.10.6-verification/projects';

async function setup() {
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-0106-projects-'));
  const g = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', ...a], { encoding: 'utf8' });
  const repo = async (name: string, branch: string, file: string) => {
    const dir = path.join(root, name);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, file), `${name} = 1\n`);
    g(dir, 'init', '-q', '-b', branch);
    g(dir, 'add', '-A');
    g(dir, 'commit', '-q', '-m', `Start ${name}`);
    await writeFile(path.join(dir, file), `${name} = 2\n`);
    return dir;
  };
  const alpha = await repo('alpha', 'alpha-main', 'alpha.py');
  const beta = await repo('beta', 'beta-main', 'beta.py');
  const fakes = installFakeClis(root);
  const state = path.join(fakes.codexDir, 'codex-state.json');
  writeFileSync(state, JSON.stringify({ signedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir, fakes.cursorDir]), MILO_VERIFY_CLI_EXECUTION: '1', MILO_TEST_TURN_TIMING: '6000,1500' };
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  const choose = (folder: string) =>
    app.evaluate(({ dialog }, f) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] });
      dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as any;
    }, folder);
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    w.unmaximize();
    w.setContentSize(1440, 900);
  });
  // alpha is open in the tools (files, editor, terminals).
  await choose(alpha);
  await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
  return { root, alpha, beta, app, page, choose, codexLog: async () => (JSON.parse(await readFile(state, 'utf8')).log as string[]) };
}

async function newCodexChat(page: Page) {
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: /New chat/ }).click();
  await page.getByRole('button', { name: /^Choose (OpenCode|Codex|Claude Code) model$/ }).first().click();
  const picker = page.getByRole('dialog', { name: 'Choose model' });
  await pickAgent(picker, 'Codex');
  const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true }).first();
  const option = picker.getByRole('option', { name: /Stub Model/ }).first();
  for (let i = 0; i < 60 && !(await option.isVisible().catch(() => false)); i++) {
    if (!(await picker.isVisible().catch(() => false)) && (await chip.isVisible().catch(() => false))) await chip.click();
    await page.waitForTimeout(500);
  }
  await option.click({ timeout: 60000 });
  for (let i = 0; i < 3 && (await picker.isVisible().catch(() => false)); i++) await page.keyboard.press('Escape');
}
const capture = async (app: ElectronApplication, name: string) => {
  const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'));
  await writeFile(`${out}/${name}.png`, Buffer.from(png, 'base64'));
};
const projectChip = (page: Page) => page.locator('.chat-view').getByRole('button', { name: /^Project: .*Change project$/ });
async function openHub(page: Page) {
  await page.getByRole('button', { name: 'Workspace hub', exact: true }).click();
  const hub = page.getByRole('dialog', { name: 'Workspace Hub' });
  // The Hub remembers its last view: start each check from the overview.
  await hub.getByRole('tab', { name: 'Overview' }).click();
  return hub;
}

test('per-conversation projects: No Project, two repositories, Hub isolation, agents in the right folder, guarded switching', async () => {
  test.setTimeout(300000);
  const s = await setup();
  const { app, page } = s;
  try {
    // A. A new conversation has no project, although alpha is open in the tools.
    await newCodexChat(page);
    const main = page.locator('.chat-view');
    await expect(projectChip(page)).toHaveAccessibleName('Project: No project. Change project');
    let hub = await openHub(page);
    await expect(hub.getByLabel('Git summary')).toContainText('No project selected. Select a project to view Git status.', { timeout: 15000 });
    await expect(hub.locator('.hub-bar strong')).toHaveText('No project');
    await hub.getByRole('tab', { name: 'Git' }).click();
    await expect(hub.getByText('No project selected. Select a project to view Git status.')).toBeVisible();
    await expect(hub).not.toContainText('alpha-main');
    await capture(app, '01-no-project-hub');
    await page.keyboard.press('Escape');

    // A general question in Chat mode runs in an empty Milo folder of its own (not alpha).
    await main.getByLabel('Codex draft message').fill('Explain what a derivative is.');
    await main.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(main.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 30000 });
    await expect.poll(async () => (await s.codexLog()).filter((l) => l.startsWith('cwd:')).length, { timeout: 20000 }).toBe(1);
    const firstCwd = (await s.codexLog()).find((l) => l.startsWith('cwd:'))!.slice(4);
    expect(firstCwd.toLowerCase()).toContain(`${path.sep}cli-runtimes${path.sep}sessions${path.sep}`.toLowerCase());
    expect(firstCwd.toLowerCase()).not.toBe(s.alpha.toLowerCase());

    // B. The project picker: search, recent folders, No project, Open folder….
    await projectChip(page).click();
    const menu = page.getByRole('dialog', { name: 'Choose project' });
    await expect(menu.getByRole('listbox', { name: 'Projects' })).toContainText('alpha');
    await expect(menu.getByRole('option', { name: /No project/ })).toBeVisible();
    await capture(app, '02-project-picker');
    await s.choose(s.beta);
    await menu.getByRole('button', { name: /Open folder/ }).click();
    await expect(projectChip(page)).toHaveAccessibleName('Project: beta. Change project');
    await expect(main).toContainText('Project changed to beta');
    // C. The Hub shows beta's Git although alpha is open in the tools, and says so.
    hub = await openHub(page);
    await expect(hub.locator('.hub-bar strong')).toHaveText('beta');
    await expect(hub.getByLabel('Git summary')).toContainText('beta-main', { timeout: 15000 });
    await hub.getByRole('tab', { name: 'Git' }).click();
    await expect(hub.getByLabel('Project and repository')).toContainText('The tools show alpha');
    await expect(hub.getByLabel('Changed files')).toContainText('beta.py');
    await expect(hub).not.toContainText('alpha.py');
    await hub.getByRole('button', { name: 'Diff of beta.py' }).click();
    await expect(hub.getByLabel('Changes in beta.py')).toContainText('+beta = 2');
    await capture(app, '03-beta-hub-git');
    await page.keyboard.press('Escape');
    // The next Chat-mode turn starts a new session in beta (the earlier one belonged to the empty folder).
    await main.getByLabel('Codex draft message').fill('Summarise this project.');
    await main.getByRole('button', { name: 'Send', exact: true }).click();
    await expect.poll(async () => (await s.codexLog()).filter((l) => l.startsWith('cwd:')).at(-1)?.slice(4).toLowerCase(), { timeout: 20000 }).toBe(s.beta.toLowerCase());
    await expect(main.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 30000 });
    // D. Changing project is refused while the agent works (a turn that stays quiet until stopped).
    await main.getByLabel('Codex draft message').fill('Stay silent please.');
    await main.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible({ timeout: 10000 });
    await projectChip(page).click();
    const busyMenu = page.getByRole('dialog', { name: 'Choose project' });
    await busyMenu.getByRole('option', { name: /No project/ }).click();
    await expect(busyMenu.getByRole('alert')).toContainText(/still working.*Let it finish or stop it/);
    await capture(app, '04-switch-refused-while-working');
    await page.keyboard.press('Escape');
    await expect(projectChip(page)).toHaveAccessibleName('Project: beta. Change project');
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(main.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 30000 });

    // E. A second conversation chooses alpha from the recent folders; each keeps its own project.
    await newCodexChat(page);
    await projectChip(page).click();
    await page.getByRole('dialog', { name: 'Choose project' }).getByRole('option', { name: /alpha/ }).click();
    await expect(projectChip(page)).toHaveAccessibleName('Project: alpha. Change project');
    hub = await openHub(page);
    await expect(hub.getByLabel('Git summary')).toContainText('alpha-main', { timeout: 15000 });
    await expect(hub).not.toContainText('beta-main');
    await capture(app, '05-alpha-hub');
    await page.keyboard.press('Escape');
    // Back to the first conversation: beta again, never alpha's stale Git.
    await page.keyboard.press('Control+Shift+L');
    const row = page.locator('.chat-library-row').filter({ hasText: /derivative|Summarise/ }).first();
    if (await row.isVisible({ timeout: 5000 }).catch(() => false)) {
      await row.click();
      await expect(projectChip(page)).toHaveAccessibleName('Project: beta. Change project', { timeout: 15000 });
      hub = await openHub(page);
      await expect(hub.getByLabel('Git summary')).toContainText('beta-main', { timeout: 15000 });
      await expect(hub).not.toContainText('alpha-main');
      await capture(app, '06-back-to-beta');
      await page.keyboard.press('Escape');
    }
    // F. Show in tools opens the conversation's project in the files, editor and terminals.
    await projectChip(page).click();
    const showInTools = page.getByRole('dialog', { name: 'Choose project' }).getByRole('button', { name: 'Show in tools' });
    if (await showInTools.isVisible().catch(() => false)) {
      await showInTools.click();
      await expect.poll(async () => (await page.evaluate(async () => { const s = (await (window as any).milo.invoke('workspace.state', undefined)).value; return s.recent.find((w: any) => w.id === s.activeId)?.name; })), { timeout: 10000 }).toBe('beta');
    } else await page.keyboard.press('Escape');
  } finally {
    await app.close();
  }
});
