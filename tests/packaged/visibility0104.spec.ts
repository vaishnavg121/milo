// v0.10.4 Checkpoint H: every new entry point is reachable in the packaged Milo.exe (not a mock-up,
// not the development build). STUB CLIs, disposable Git project. Screenshots: artifacts/v0.10.4-verification/packaged/.
import { openPage } from '../support/ui';
import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const exe = () => process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe');
const out = 'artifacts/v0.10.4-verification/packaged';

test('packaged 0.10.4: fonts (Comic Sans MS), Side Chat with its own picker and linked context, Workspace Hub with Git, tabs, agents; refined Settings', async () => {
  test.setTimeout(300000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-packaged-0104-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'app.py'), 'x = 1\n');
  const g = (...a: string[]) => execFileSync('git', ['-C', project, '-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', ...a], { stdio: 'ignore' });
  g('init', '-q', '-b', 'main');
  g('add', '-A');
  g('commit', '-q', '-m', 'Packaged fixture commit');
  await writeFile(path.join(project, 'app.py'), 'x = 2\n');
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
  try {
    expect(await app.evaluate(({ app }) => app.getVersion())).toBe(JSON.parse(readFileSync('package.json', 'utf8')).version);
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));

    // 1–3, 15: Settings with the refined layout and Appearance → Typography (Comic Sans MS).
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: 'Appearance', exact: true }).click();
    await openPage(page, 'Typography');
    const typography = page.locator('#typography');
    await typography.scrollIntoViewIfNeeded();
    await expect(typography.getByLabel('Interface font family')).toBeVisible();
    await expect(typography.getByLabel('Conversation font family')).toBeVisible();
    await expect(typography.getByLabel('Code font family')).toBeVisible();
    await expect(typography.getByLabel('Terminal font family')).toBeVisible();
    // Font discovery in the packaged app (the Windows font registry), then the option in the picker.
    const fonts = await page.evaluate(async () => (window as any).milo.invoke('fonts.list', undefined));
    expect(fonts.ok, JSON.stringify(fonts).slice(0, 200)).toBe(true);
    expect(fonts.value.fonts.map((f: { family: string }) => f.family)).toContain('Comic Sans MS');
    await expect.poll(() => typography.getByLabel('Interface font family').locator('option', { hasText: 'Comic Sans MS' }).count()).toBeGreaterThan(0);
    await typography.getByLabel('Interface font family').selectOption('Comic Sans MS');
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontFamily)).toContain('Comic Sans MS');
    await capture('H-01-typography-comic-sans');
    await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await capture('H-02-settings-ai-agents');
    await typography.isVisible().catch(() => false);

    // A conversation with Codex (stub) in Work mode.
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
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    const main = page.locator('.chat-view');
    // v0.10.6: Work mode makes the open folder this conversation's project (shown on its chip).
    await main.getByRole('button', { name: 'Work', exact: true }).click();
    await expect(main.getByRole('button', { name: /^Project: project\. Change project$/ })).toBeVisible({ timeout: 15000 });
    await main.getByLabel('Codex draft message').fill('Summarise app.py.');
    await main.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(main).toContainText('Done with the request.', { timeout: 30000 });

    // 4–7: Side Chat button, panel, its own picker, linked context.
    await expect(page.getByRole('button', { name: 'Side chat', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Workspace hub', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Side chat', exact: true }).click();
    const panel = page.getByRole('complementary', { name: 'Side Chat panel' });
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
    await expect(side.getByRole('button', { name: 'Choose Claude Code model', exact: true })).toBeVisible({ timeout: 20000 });
    await expect(side.getByLabel('Context mode')).toHaveValue('follow');
    await side.getByRole('button', { name: 'Inspect context', exact: true }).click();
    await expect(side.getByLabel('Prepared context')).toContainText('Summarise app.py.');
    await capture('H-03-side-chat');

    // 8–14: Workspace Hub with Git, changed files, commits, tabs and agents.
    await page.getByRole('button', { name: 'Workspace hub', exact: true }).click();
    const hub = page.getByRole('dialog', { name: 'Workspace Hub' });
    await expect(hub.getByLabel('Active agents')).toBeVisible({ timeout: 15000 });
    await hub.getByRole('tab', { name: 'Git' }).click();
    await expect(hub.getByLabel('Git status')).toContainText('main', { timeout: 15000 });
    await expect(hub.getByLabel('Changed files')).toContainText('app.py');
    await expect(hub.getByLabel('Commit history')).toContainText('Packaged fixture commit');
    await hub.getByRole('tab', { name: 'Workspace' }).click();
    await expect(hub.getByLabel('Open tools')).toContainText('Browser tabs');
    await expect(hub.getByLabel('Open tools')).toContainText('Terminals');
    await hub.getByRole('tab', { name: 'Activity' }).click();
    await expect(hub.getByLabel('Needs you')).toBeVisible();
    await capture('H-04-workspace-hub');
  } finally {
    await app.close();
  }
});
