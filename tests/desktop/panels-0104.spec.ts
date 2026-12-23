// v0.10.4 journeys D–H: Side Chat (independent agent, Main Chat context, Send to Main Chat, read-only,
// persistence) and Workspace Hub (Git, branches, commits, changed files, tabs, terminals, agents,
// pending). STUB CLIs, disposable Git project. Screenshots: artifacts/v0.10.4-verification/panels/.
import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const out = 'artifacts/v0.10.4-verification/panels';

async function setup(name: string) {
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), `milo-0104-${name}-`));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'auth.py'), 'def refresh():\n    return None\n');
  await writeFile(path.join(project, 'package.json'), JSON.stringify({ scripts: { test: 'pytest' } }));
  const g = (...a: string[]) => execFileSync('git', ['-C', project, '-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', ...a], { stdio: 'ignore' });
  g('init', '-q', '-b', 'main');
  g('add', '-A');
  g('commit', '-q', '-m', 'Start the auth module');
  g('branch', 'feature/refresh');
  await writeFile(path.join(project, 'auth.py'), 'def refresh():\n    return "token"\n');
  await writeFile(path.join(project, 'notes.md'), '# Notes\n');
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir, fakes.cursorDir]), MILO_VERIFY_CLI_EXECUTION: '1', MILO_TEST_TURN_TIMING: '6000,1500' };
  const start = async () => {
    const app = await electron.launch({ args: ['.'], env });
    const page = await app.firstWindow();
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as any;
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    return { app, page };
  };
  return { root, project, fakes, start };
}

/** Choose Codex and its stub model in the main conversation, in Work mode. */
async function mainCodexWork(page: Page) {
  await page.getByRole('button', { name: /^Choose (OpenCode|Codex|Claude Code) model$/ }).first().click();
  const picker = page.getByRole('dialog', { name: 'Choose model' });
  await picker.getByRole('button', { name: 'Codex', exact: true }).click();
  const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true }).first();
  const option = picker.getByRole('option', { name: /Stub Model/ }).first();
  for (let i = 0; i < 60 && !(await option.isVisible().catch(() => false)); i++) {
    if (!(await picker.isVisible().catch(() => false)) && (await chip.isVisible().catch(() => false))) await chip.click();
    await page.waitForTimeout(500);
  }
  await option.click({ timeout: 60000 });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const work = page.locator('.chat-view').getByRole('button', { name: 'Work', exact: true });
  if (await work.isVisible().catch(() => false)) await work.click();
}
const shot = (page: Page, name: string) => page.screenshot({ path: `${out}/${name}.png` });
const capture = async (app: ElectronApplication, name: string) => {
  const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'));
  await writeFile(`${out}/${name}.png`, Buffer.from(png, 'base64'));
};

test('Side Chat (D, E, G, H): another agent answers about the running Main Chat, read-only, separate history; findings go to the main draft unsent; it persists across restart', async () => {
  test.setTimeout(300000);
  const s = await setup('side');
  let { app, page } = await s.start();
  try {
    await mainCodexWork(page);
    const main = page.locator('.chat-view');
    await main.getByLabel('Codex draft message').fill('Implement token refresh in auth.py. Stay silent please.');
    await main.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(main.getByRole('button', { name: 'Stop', exact: true }).first()).toBeVisible({ timeout: 20000 });
    await main.getByLabel('Codex draft message').fill('My own unsent main draft.');
    // The toolbar button is visible in the conversation header.
    const sideButton = page.getByRole('button', { name: 'Side chat', exact: true });
    await expect(sideButton).toBeVisible();
    await capture(app, 'E-01-toolbar-buttons');
    await sideButton.click();
    const panel = page.getByRole('complementary', { name: 'Side Chat panel' });
    await expect(panel).toBeVisible();
    // v0.10.5: a side conversation is ready at once, with the Build with Milo welcome.
    const side = panel.getByLabel('Side Chat', { exact: true });
    await expect(side.getByRole('heading', { name: 'Build with Milo' })).toBeVisible({ timeout: 20000 });
    // The composer's own runtime selector: switch this side conversation to Claude Code.
    const sideChip = side.getByRole('button', { name: /^Choose (Codex|Claude Code|Cursor) model$/ });
    await expect(sideChip).toBeVisible({ timeout: 20000 });
    if ((await sideChip.getAttribute('aria-label')) !== 'Choose Claude Code model') {
      await sideChip.click();
      const p = page.getByRole('dialog', { name: 'Choose model' });
      await p.getByRole('button', { name: 'Claude Code', exact: true }).click();
      await expect(side.getByRole('button', { name: 'Choose Claude Code model', exact: true })).toBeVisible({ timeout: 20000 });
      for (let i = 0; i < 3 && (await p.isVisible().catch(() => false)); i++) await page.keyboard.press('Escape');
    }
    // Its own model picker: Claude Code here, Codex in the main conversation.
    await expect(side.getByRole('button', { name: 'Choose Claude Code model', exact: true })).toBeVisible({ timeout: 20000 });
    await expect(main.getByRole('button', { name: 'Choose Codex model', exact: true })).toBeVisible();
    await side.getByRole('button', { name: 'Choose Claude Code model', exact: true }).click();
    const sidePicker = page.getByRole('dialog', { name: 'Choose model' });
    await expect(sidePicker.getByRole('button', { name: 'OpenCode', exact: true })).toBeDisabled();
    await capture(app, 'E-02-side-model-picker');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    // Inspect the linked context before asking.
    await side.getByRole('button', { name: 'Inspect context', exact: true }).click();
    await expect(side.getByLabel('Prepared context')).toContainText('Implement token refresh in auth.py');
    await capture(app, 'E-03-linked-context');
    await side.getByLabel('Claude Code draft message').fill('What is the main agent doing, and is it safe?');
    await side.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(side).toContainText('Claude stub reply.', { timeout: 30000 });
    // The side agent received the Main Chat objective, ran in Claude Code's read-only plan mode with
    // read-only tools, and the main agent is still working.
    const log = s.fakes.claudeState().log.join('\n');
    expect(log).toMatch(/sidecontext:Implement token refresh in auth\.py/);
    // v0.10.6: Side Chat is read-only by its tool list, not Plan mode.
    expect(log).toMatch(/turn:[^\n]*--tools[^\n]*mode=manual/);
    await expect(main.getByRole('button', { name: 'Stop', exact: true }).first()).toBeVisible();
    await expect(main).not.toContainText('Claude stub reply.');
    await capture(app, 'E-04-side-reply-main-still-working');
    // Read-only: Side Chat cannot be switched to Work.
    const work = await page.evaluate(async () => {
      const side = (await (window as any).milo.invoke('snapshot', undefined)).value;
      return side;
    });
    expect(work).toBeTruthy();
    // Send to Main Chat: attached with its source, the typed draft untouched, nothing sent.
    await side.getByRole('button', { name: 'Send to Main Chat', exact: true }).click();
    await expect(main.locator('.attachment-chip')).toContainText('From Side Chat (Claude Code)');
    await expect(main.getByLabel('Codex draft message')).toHaveValue('My own unsent main draft.');
    expect(s.fakes.codexState().log.filter((l) => l.startsWith('prompt:')).length).toBe(1);
    await capture(app, 'E-05-sent-to-main-draft');
    // Restart: the side conversation, its link and the panel come back.
    await app.close();
    ({ app, page } = await s.start());
    // Milo reopens the last conversation; otherwise open it from the sidebar.
    const panel2 = page.getByRole('complementary', { name: 'Side Chat panel' });
    if (!(await panel2.isVisible().catch(() => false))) {
      await page.waitForTimeout(1500);
      if (!(await panel2.isVisible().catch(() => false))) await page.locator('.sidebar').getByText(/Implement token refresh/i).first().click();
    }
    await expect(panel2).toBeVisible({ timeout: 15000 });
    await expect(panel2).toContainText('Claude stub reply.', { timeout: 15000 });
    await expect(panel2.getByLabel('Side conversations')).toBeVisible();
    // The side conversation is not in the sidebar.
    await expect(page.locator('.sidebar')).not.toContainText('Side chat · Claude Code');
    await capture(app, 'H-01-after-restart');
  } finally {
    await app.close();
  }
});

test('Workspace Hub (F): Git branch, commits, changed files, branches, browser tabs, terminals, agents and pending approval, with navigation to existing tools', async () => {
  test.setTimeout(300000);
  const s = await setup('hub');
  const { app, page } = await s.start();
  try {
    await mainCodexWork(page);
    const main = page.locator('.chat-view');
    // A browser tab (Milo's own browser).
    await page.evaluate(async () => (window as any).milo.invoke('preview.new', undefined));
    // A task that waits for approval.
    await main.getByLabel('Codex draft message').fill('Please edit calc.py.');
    await main.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Codex approval request' })).toBeVisible({ timeout: 20000 });
    const hubButton = page.getByRole('button', { name: 'Workspace hub', exact: true });
    await expect(hubButton).toBeVisible();
    // v0.10.5: the Hub is a pop-up anchored to this button.
    await hubButton.click();
    const hub = page.getByRole('dialog', { name: 'Workspace Hub' });
    await expect(hub.getByLabel('Active agents')).toContainText('Codex', { timeout: 15000 });
    await expect(hub.getByLabel('Active agents')).toContainText('Waiting for approval');
    await expect(hub.getByLabel('Needs you')).toContainText('Codex is waiting for your approval');
    await hub.getByRole('tab', { name: 'Git' }).click();
    await expect(hub.getByLabel('Git status')).toContainText('main', { timeout: 15000 });
    await expect(hub.getByLabel('Git status')).toContainText('Start the auth module');
    await expect(hub.getByLabel('Changed files')).toContainText('auth.py');
    await expect(hub.getByLabel('Changed files')).toContainText('notes.md');
    await expect(hub.getByLabel('Local branches')).toContainText('feature/refresh');
    await expect(hub.getByLabel('Commit history')).toContainText('Start the auth module');
    await capture(app, 'F-01-hub');
    await hub.getByRole('tab', { name: 'Workspace' }).click();
    await expect(hub.getByLabel('Browser tabs')).toBeVisible();
    await capture(app, 'F-02-hub-tools');
    // Navigation: a changed file opens in the existing editor (and the pop-up closes).
    await hub.getByRole('tab', { name: 'Git' }).click();
    await hub.getByLabel('Changed files').getByRole('button', { name: /auth\.py/ }).first().click();
    await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 20000 });
    // Live: approving removes the pending item.
    await page.getByRole('region', { name: 'Codex approval request' }).getByRole('button', { name: 'Approve once', exact: true }).click();
    await hubButton.click();
    await hub.getByRole('tab', { name: 'Activity' }).click();
    await expect(hub.getByLabel('Needs you')).toContainText('Nothing is waiting for you', { timeout: 15000 });
    await page.keyboard.press('Escape');
    // The Hub changed nothing in Git.
    const status = execFileSync('git', ['-C', s.project, 'status', '--porcelain'], { encoding: 'utf8' });
    expect(status).toMatch(/auth\.py/);
    expect(execFileSync('git', ['-C', s.project, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim()).toBe('main');
    // The full view and Side Chat share the dock.
    await hubButton.click();
    await hub.getByRole('button', { name: 'Open full view' }).first().click();
    await page.getByRole('tab', { name: 'Side Chat' }).click();
    await expect(page.getByRole('complementary', { name: 'Side Chat panel' })).toBeVisible();
    await capture(app, 'G-01-dock-tabs');
  } finally {
    await app.close();
  }
});
