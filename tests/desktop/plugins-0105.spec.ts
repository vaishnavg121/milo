// v0.10.5 Gates H–K: the plugin system end to end with a real MCP fixture server (official SDK) and
// STUB agent CLIs. Directory and catalog, custom server setup with a launch preview, discovery,
// read-only confirmation, a direct tool call, the composer control, hand-off to Claude Code / Codex
// / Cursor with approvals and attribution, Side Chat isolation, conversation scope, the Workspace
// Hub's Plugins view, import from a runtime's own config (left unchanged), diagnostics, Settings.
import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { openPage } from '../support/ui';
import { pickAgent } from '../support/choices';

const out = 'artifacts/v0.10.5-verification/plugins';
const fixture = path.resolve('tests/fixtures/mcp/fixture-server.mjs');

async function setup() {
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-0105-plugins-'));
  const project = path.join(root, 'project');
  const home = path.join(root, 'home');
  await mkdir(project, { recursive: true });
  await mkdir(path.join(home, '.codex'), { recursive: true });
  await writeFile(path.join(project, 'app.py'), 'x = 1\n');
  execFileSync('git', ['-C', project, 'init', '-q', '-b', 'main']);
  // The user's own runtime configs (in a disposable home): Milo lists them and never changes them.
  const claudeJson = JSON.stringify({ mcpServers: { 'docs-server': { type: 'http', url: 'https://docs.example.invalid/mcp', headers: { Authorization: 'Bearer user-secret-in-claude-json' } } }, oauthAccount: { emailAddress: 'someone@example.invalid' } });
  const codexToml = '[mcp_servers.node_repl]\ncommand = "node"\nargs = ["repl.js"]\n[mcp_servers.node_repl.env]\nTOKEN = "user-secret-in-toml"\n';
  await writeFile(path.join(home, '.claude.json'), claudeJson);
  await writeFile(path.join(home, '.codex', 'config.toml'), codexToml);
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir, fakes.cursorDir]), MILO_VERIFY_CLI_EXECUTION: '1', USERPROFILE: home, HOME: home, FIXTURE_LOG: path.join(root, 'fixture.log') };
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  await app.evaluate(({ dialog, BrowserWindow }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as any;
    const w = BrowserWindow.getAllWindows()[0];
    w.unmaximize();
    w.setContentSize(1440, 900);
  }, project);
  await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
  return { root, home, project, fakes, app, page, claudeJson, codexToml };
}
const capture = async (app: ElectronApplication, name: string) => {
  const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'));
  await writeFile(`${out}/${name}.png`, Buffer.from(png, 'base64'));
};
async function chooseRuntime(page: Page, scope: ReturnType<Page['locator']>, runtime: 'Codex' | 'Claude Code', option = /Stub Model|Default model/) {
  await scope.getByRole('button', { name: /^Choose (OpenCode|Codex|Claude Code|Cursor) model$/ }).first().click();
  const picker = page.getByRole('dialog', { name: 'Choose model' });
  await pickAgent(picker, runtime);
  const chip = scope.getByRole('button', { name: `Choose ${runtime} model`, exact: true }).first();
  const opt = picker.getByRole('option', { name: option }).first();
  for (let i = 0; i < 60 && !(await opt.isVisible().catch(() => false)); i++) {
    if (!(await picker.isVisible().catch(() => false)) && (await chip.isVisible().catch(() => false))) await chip.click();
    await page.waitForTimeout(500);
  }
  await opt.click({ timeout: 60000 });
  for (let i = 0; i < 3 && (await picker.isVisible().catch(() => false)); i++) await page.keyboard.press('Escape');
}

test('plugins: install once (fixture MCP server), choose agents, tools in Claude Code / Codex / Cursor with approvals, Side Chat read-only, scope, Hub, import, diagnostics', async () => {
  test.setTimeout(420000);
  const s = await setup();
  const { app, page } = s;
  try {
    // Directory: sidebar entry, catalog with verified entries, unavailable ones marked.
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Plugins', exact: true }).click();
    const view = page.locator('.plugins-view');
    await expect(view.getByRole('heading', { name: 'Plugins' })).toBeVisible();
    const catalog = view.getByRole('list', { name: 'Catalog' });
    await expect(catalog.getByRole('listitem', { name: 'GitHub' })).toContainText('Official');
    await expect(catalog.getByRole('listitem', { name: 'Context7' })).toContainText('resolve-library-id');
    await expect(catalog.getByRole('listitem', { name: 'PostgreSQL (reference)' })).toContainText('Not available');
    await view.getByLabel('Search plugins').fill('figma');
    await expect(catalog.getByRole('listitem')).toHaveCount(2);
    await view.getByLabel('Search plugins').fill('');
    await capture(app, '01-plugin-directory');

    // Custom server: the fixture (a real MCP server started with this Node), reviewed before it runs.
    await view.getByRole('tab', { name: 'Custom' }).click();
    await view.getByLabel('Server name').fill('Fixture');
    await view.getByLabel('Program').fill(process.platform === 'win32' ? process.execPath : 'node');
    await view.getByLabel('Custom arguments').fill(`${fixture}\nstdio`);
    await capture(app, '02-custom-server-form');
    await view.getByRole('button', { name: 'Review and add' }).click();
    const setupDialog = page.getByRole('dialog', { name: 'Add Fixture' });
    await expect(setupDialog.getByLabel('What Milo will run')).toContainText('fixture-server.mjs stdio');
    await expect(setupDialog.getByLabel('What Milo will run')).toContainText('not sandboxed');
    await setupDialog.getByLabel('Allow Cursor').check();
    await expect(setupDialog.getByLabel('Allow OpenCode')).toBeEnabled();
    await expect(setupDialog.getByLabel('Allow Antigravity')).toBeDisabled();
    await capture(app, '03-setup-preview');
    await setupDialog.getByRole('button', { name: 'Add and test' }).click();
    await expect(setupDialog).toBeHidden({ timeout: 60000 });
    const card = view.getByRole('listitem', { name: 'Fixture plugin' });
    await expect(card).toContainText('Ready', { timeout: 30000 });
    await expect(card.getByLabel('Fixture tools')).toContainText('write_note');
    await expect(card.getByLabel('Fixture tools')).toContainText('says destructive');
    await expect(card.getByLabel('write_note is read-only')).toBeDisabled();
    // Confirm two tools as read-only; Side Chat on.
    await card.getByLabel('echo is read-only').check();
    await expect(card.getByLabel('echo is read-only')).toBeChecked();
    await card.getByLabel('add is read-only').check();
    await card.getByLabel('Fixture in Side Chat').check();
    await expect(card).toContainText('2 read-only tools');
    // A direct, harmless call from the plugin page.
    await card.getByLabel('Tool to try in Fixture').selectOption('add');
    await card.getByLabel('Tool arguments (JSON)').fill('{"a": 2, "b": 40}');
    await card.getByRole('button', { name: 'Run' }).click();
    await expect(card.getByLabel('Tool result')).toContainText('42');
    await expect(card.getByLabel('Structured result')).toContainText('"sum": 42');
    await capture(app, '04-installed-plugin-tools');

    // Main Chat with Claude Code: the composer control, then a tool call that Milo approves.
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: /New chat/ }).click();
    const main = page.locator('.chat-view');
    await chooseRuntime(page, main, 'Claude Code');
    await main.getByRole('button', { name: 'Work', exact: true }).click();
    const control = main.getByRole('button', { name: /^Plugins for this conversation/ });
    await expect(control).toHaveAccessibleName('Plugins for this conversation: 1 on', { timeout: 15000 });
    await control.click();
    const pop = page.getByRole('dialog', { name: 'Plugins' });
    await expect(pop.getByLabel('Use Fixture in this conversation')).toBeChecked();
    await expect(pop).toContainText('This conversation only');
    await capture(app, '05-composer-plugin-control');
    await page.keyboard.press('Escape');
    await main.getByLabel('Claude Code draft message').fill('Please use the plugin to echo something.');
    await main.getByRole('button', { name: 'Send', exact: true }).click();
    const approval = page.getByRole('region', { name: 'Claude Code approval request' });
    await expect(approval).toContainText('Use Fixture: echo', { timeout: 30000 });
    await expect(approval).not.toContainText('should-be-redacted');
    await capture(app, '06-plugin-approval');
    await approval.getByRole('button', { name: 'Approve once', exact: true }).click();
    await expect(main).toContainText('Claude stub reply.', { timeout: 30000 });
    const log = () => s.fakes.claudeState().log.join('\n');
    expect(log()).toMatch(/plugins:milo-fixture/);
    expect(log()).toMatch(/plugin-decision:allow/);
    expect(log()).not.toMatch(/MILO_P_\w+=missing/);
    // The conversation shows the call attributed to the plugin.
    // Live it carries a plugin label; saved in history it keeps the plugin's name in the event.
    await expect(main.getByText(/Fixture · echo/).first()).toBeVisible({ timeout: 15000 });
    await capture(app, '07-plugin-tool-in-conversation');

    // Conversation scope: switched off here, the next turn gets no plugin servers.
    await control.click();
    await page.getByRole('dialog', { name: 'Plugins' }).getByLabel('Use Fixture in this conversation').uncheck();
    await page.keyboard.press('Escape');
    const turnsBefore = s.fakes.claudeState().log.filter((l) => l.startsWith('turn:')).length;
    await main.getByLabel('Claude Code draft message').fill('Another question.');
    await main.getByRole('button', { name: 'Send', exact: true }).click();
    await expect.poll(() => s.fakes.claudeState().log.filter((l) => l.startsWith('turn:')).length, { timeout: 30000 }).toBe(turnsBefore + 1);
    await expect(main.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 30000 });
    expect(s.fakes.claudeState().log.slice(-4).join('\n')).not.toMatch(/plugins:milo-fixture/);

    // Side Chat (read-only): echo is confirmed read-only → allowed without asking; nothing else is offered.
    await page.getByRole('button', { name: 'Side chat', exact: true }).click();
    const side = page.getByRole('complementary', { name: 'Side Chat panel' }).getByLabel('Side Chat', { exact: true });
    await expect(side.getByRole('heading', { name: 'Build with Milo' })).toBeVisible({ timeout: 20000 });
    const sideChip = side.getByRole('button', { name: /^Choose (Codex|Claude Code|Cursor) model$/ });
    if ((await sideChip.getAttribute('aria-label')) !== 'Choose Claude Code model') await chooseRuntime(page, side, 'Claude Code');
    await side.getByLabel('Claude Code draft message').fill('Please use the plugin from the side.');
    const decisions = () => s.fakes.claudeState().log.filter((l) => l.startsWith('plugin-decision:'));
    const before = decisions().length;
    await side.getByRole('button', { name: 'Send', exact: true }).click();
    await expect.poll(() => decisions().length, { timeout: 30000 }).toBe(before + 1);
    expect(decisions().at(-1)).toBe('plugin-decision:allow');
    await expect(side.getByRole('region', { name: 'Claude Code approval request' })).toHaveCount(0);
    await capture(app, '08-side-chat-read-only-plugin');
    // Unconfirm echo: Side Chat no longer receives the plugin at all.
    await page.evaluate(async () => (window as any).milo.invoke('plugins.update', { id: 'fixture', change: { readOnlyTools: ['add'] } }));
    await expect(side.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 30000 });
    // The previous side turn has finished (its draft was cleared) before the next one is typed.
    await expect(side.getByRole('button', { name: 'Stop', exact: true })).toHaveCount(0, { timeout: 30000 });
    await expect(side).toContainText('Claude stub reply.', { timeout: 30000 });
    await side.getByLabel('Claude Code draft message').fill('Please use the plugin again.');
    await expect(side.getByLabel('Claude Code draft message')).toHaveValue('Please use the plugin again.');
    await side.getByRole('button', { name: 'Send', exact: true }).click();
    await expect.poll(() => decisions().length, { timeout: 30000 }).toBe(before + 2);
    expect(decisions().at(-1)).toBe('plugin-decision:deny');

    // Codex gets the same plugin in its thread config, with prompts for every tool.
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: /New chat/ }).click();
    await chooseRuntime(page, main, 'Codex', /Stub Model/);
    await main.getByRole('button', { name: 'Work', exact: true }).click();
    await main.getByLabel('Codex draft message').fill('Hello Codex.');
    await main.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(main).toContainText('Done with the request.', { timeout: 30000 });
    const threadStart = s.fakes.codexState().log.find((l) => l.startsWith('thread/start:'))!;
    expect(threadStart).toContain('"milo-fixture"');
    expect(threadStart).toContain('"default_tools_approval_mode":"prompt"');
    expect(threadStart).toContain('"user-configured-server":{"enabled":false}');

    // Workspace Hub: the Plugins view.
    await page.getByRole('button', { name: 'Workspace hub', exact: true }).click();
    const hub = page.getByRole('dialog', { name: 'Workspace Hub' });
    await hub.getByRole('tab', { name: 'Plugins' }).click();
    await expect(hub.getByLabel('Plugin status')).toContainText('Fixture · Ready');
    await expect(hub.getByLabel('Plugin status')).toContainText('Claude Code, Codex, Cursor');
    await expect(hub.getByLabel('Recent plugin calls')).toContainText('echo');
    await capture(app, '09-hub-plugins');
    await hub.getByRole('button', { name: 'Manage' }).click();
    await expect(view).toBeVisible();

    // Runtimes: the integration matrix and servers configured in each agent (listed, never changed).
    await view.getByRole('tab', { name: 'Runtimes' }).click();
    await expect(view.getByLabel('Runtime integration matrix')).toContainText('--mcp-config');
    const external = view.getByRole('list', { name: 'External servers' });
    await expect(external.getByRole('listitem', { name: 'docs-server in Claude Code' })).toContainText('headers: Authorization');
    await expect(external.getByRole('listitem', { name: 'node_repl in Codex' })).toContainText('variables: TOKEN');
    expect(await external.innerText()).not.toMatch(/user-secret|someone@example/);
    await capture(app, '10-runtimes-and-import');
    await external.getByRole('button', { name: 'Import docs-server from Claude Code' }).click();
    await expect(external.getByRole('listitem', { name: 'docs-server in Claude Code' })).toContainText('In Milo', { timeout: 15000 });
    expect(await readFile(path.join(s.home, '.claude.json'), 'utf8')).toBe(s.claudeJson);
    expect(await readFile(path.join(s.home, '.codex', 'config.toml'), 'utf8')).toBe(s.codexToml);
    const imported = await page.evaluate(async () => (await (window as any).milo.invoke('plugins.list', undefined)).value.plugins.find((p: any) => p.name === 'docs-server'));
    expect(imported.source).toBe('imported');
    expect(Object.values(imported.runtimes).every((v) => v === false)).toBe(true);
    expect(JSON.stringify(imported)).not.toContain('user-secret');

    // Diagnostics: the imported server is not reachable → a named state, bounded attempts, no secrets in the log.
    await page.evaluate(async (id) => (window as any).milo.invoke('plugins.test', { id }), imported.id);
    await view.getByRole('tab', { name: 'Diagnostics' }).click();
    await expect(view.getByRole('listitem', { name: 'docs-server problem' })).toBeVisible({ timeout: 30000 });
    await expect(view.getByLabel('Tool calls')).toContainText('echo');
    expect(await view.getByLabel('Plugin log').innerText()).not.toMatch(/user-secret/);
    await capture(app, '11-diagnostics');

    // Settings → AI & Agents → Plugins.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'Plugins');
    const group = page.locator('#plugin-management');
    await group.scrollIntoViewIfNeeded();
    await expect(group).toContainText('2 installed');
    await capture(app, '12-settings-plugins');
  } finally {
    await app.close();
  }
});
