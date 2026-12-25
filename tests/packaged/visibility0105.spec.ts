// v0.10.5 packaged check: every new entry point works in the packaged Milo.exe (not the development
// build). STUB CLIs, a disposable Git project, the MCP fixture server. Screenshots:
// artifacts/v0.10.5-verification/packaged/.
import { openPage } from '../support/ui';
import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const exe = () => process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe');
const out = 'artifacts/v0.10.5-verification/packaged';
const fixture = path.resolve('tests/fixtures/mcp/fixture-server.mjs');

test('packaged 0.10.5: Workspace Hub pop-up, Build with Milo Side Chat, plugins with a real MCP server, bundled and installed fonts', async () => {
  test.setTimeout(300000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-packaged-0105-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'app.py'), 'x = 1\n');
  const g = (...a: string[]) => execFileSync('git', ['-C', project, '-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', ...a], { stdio: 'ignore' });
  g('init', '-q', '-b', 'main');
  g('add', '-A');
  g('commit', '-q', '-m', 'Packaged fixture commit');
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ executablePath: exe(), env });
  const page = await app.firstWindow();
  const capture = async (name: string) => {
    const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'));
    await writeFile(`${out}/${name}.png`, Buffer.from(png, 'base64'));
  };
  const rendered = async (selector: string) => {
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send('DOM.enable');
      await cdp.send('CSS.enable');
      const { root: doc } = await cdp.send('DOM.getDocument', { depth: -1 });
      const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: doc.nodeId, selector });
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
      return [...(fonts as { familyName: string; isCustomFont: boolean; glyphCount: number }[])].sort((a, b) => b.glyphCount - a.glyphCount)[0];
    } finally {
      await cdp.detach().catch(() => {});
    }
  };
  try {
    expect(await app.evaluate(({ app }) => app.getVersion())).toBe(JSON.parse(readFileSync('package.json', 'utf8')).version);
    // The packaged resources carry the bundled fonts with their licenses.
    const resources = await app.evaluate(() => process.resourcesPath);
    expect(existsSync(path.join(resources, 'fonts', 'inter', 'LICENSE'))).toBe(true);
    await app.evaluate(({ dialog, BrowserWindow }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      const w = BrowserWindow.getAllWindows()[0];
      w.unmaximize();
      w.setContentSize(1440, 900);
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));

    // Fonts: the library lists bundled fonts; Inter (bundled) renders as a web font served by Milo;
    // Comic Sans MS is the genuine system font when this computer has it.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: 'Appearance', exact: true }).click();
    await openPage(page, 'Typography');
    const typography = page.locator('#typography');
    await typography.scrollIntoViewIfNeeded();
    const lib = await page.evaluate(async () => (await (window as any).milo.invoke('fonts.library', undefined)).value.local.map((f: any) => `${f.family}:${f.source}`));
    expect(lib).toEqual(expect.arrayContaining(['Inter:bundled', 'Comic Neue:bundled', 'JetBrains Mono:bundled', 'Source Serif 4:bundled']));
    await typography.getByLabel('Interface font family').selectOption('Inter');
    await expect.poll(async () => (await rendered('.settings-categories button'))?.familyName, { timeout: 15000 }).toBe('Inter');
    expect((await rendered('.settings-categories button')).isCustomFont).toBe(true);
    if (existsSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'Fonts', 'comic.ttf'))) {
      await expect(typography.getByRole('note', { name: 'Comic Sans MS check' })).toContainText('genuine Microsoft font file', { timeout: 15000 });
      await typography.getByRole('button', { name: 'Use Comic Sans MS', exact: true }).click();
      await expect.poll(async () => (await rendered('.settings-categories button'))?.familyName, { timeout: 15000 }).toBe('Comic Sans MS');
    }
    await capture('P-01-fonts');
    await page.getByRole('region', { name: 'Font library' }).scrollIntoViewIfNeeded();
    await capture('P-02-font-library');

    // Plugins: sidebar entry, catalog, a real MCP server (the fixture) added and connected.
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Plugins', exact: true }).click();
    const view = page.locator('.plugins-view');
    await expect(view.getByRole('list', { name: 'Catalog' }).getByRole('listitem', { name: 'Context7' })).toBeVisible();
    await capture('P-03-plugins-directory');
    await view.getByRole('tab', { name: 'Custom' }).click();
    await view.getByLabel('Server name').fill('Fixture');
    // The fixture runs on Node from this checkout (it needs the SDK's server package).
    await view.getByLabel('Program').fill(process.execPath);
    await view.getByLabel('Custom arguments').fill(`${fixture}\nstdio`);
    await view.getByRole('button', { name: 'Review and add' }).click();
    await page.getByRole('dialog', { name: 'Add Fixture' }).getByRole('button', { name: 'Add and test' }).click();
    const card = view.getByRole('listitem', { name: 'Fixture plugin' });
    await expect(card).toContainText('Ready', { timeout: 60000 });
    await expect(card.getByLabel('Fixture tools')).toContainText('echo');
    await capture('P-04-plugin-ready');

    // A conversation: composer plugin control, Workspace Hub pop-up with its Plugins view, Side Chat.
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: /New chat/ }).click();
    await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await picker.getByRole('button', { name: 'Codex', exact: true }).click();
    const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true }).first();
    const option = picker.getByRole('option', { name: /Stub Model/ }).first();
    for (let i = 0; i < 60 && !(await option.isVisible().catch(() => false)); i++) {
      if (!(await picker.isVisible().catch(() => false)) && (await chip.isVisible().catch(() => false))) await chip.click();
      await page.waitForTimeout(500);
    }
    await option.click({ timeout: 60000 });
    for (let i = 0; i < 3 && (await picker.isVisible().catch(() => false)); i++) await page.keyboard.press('Escape');
    const main = page.locator('.chat-view');
    await expect(main.getByRole('heading', { name: 'Build with Milo' })).toBeVisible();
    // v0.10.6: the Hub shows this conversation's project; Work mode makes the open folder its project.
    await main.getByRole('button', { name: 'Work', exact: true }).click();
    await expect(main.getByRole('button', { name: /^Project: project\. Change project$/ })).toBeVisible({ timeout: 15000 });
    await expect(main.getByRole('button', { name: /^Plugins for this conversation/ })).toBeVisible();
    await page.getByRole('button', { name: 'Workspace hub', exact: true }).click();
    const hub = page.getByRole('dialog', { name: 'Workspace Hub' });
    await expect(hub.getByLabel('Git summary')).toContainText('main', { timeout: 15000 });
    await hub.getByRole('tab', { name: 'Plugins' }).click();
    await expect(hub.getByLabel('Plugin status')).toContainText('Fixture');
    await capture('P-05-hub-popover-plugins');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Side chat', exact: true }).click();
    const side = page.getByRole('complementary', { name: 'Side Chat panel' }).getByLabel('Side Chat', { exact: true });
    await expect(side.getByRole('heading', { name: 'Build with Milo' })).toBeVisible({ timeout: 20000 });
    await expect(side.getByRole('group', { name: 'Suggested questions' })).toBeVisible();
    await capture('P-06-side-chat');
  } finally {
    await app.close();
  }
});
