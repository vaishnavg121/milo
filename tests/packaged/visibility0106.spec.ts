// v0.10.6 packaged check: the new entry points work in the packaged Milo.exe. STUB CLIs, two
// disposable Git projects. Screenshots: artifacts/v0.10.6-verification/packaged/.
import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const exe = () => process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe');
const out = 'artifacts/v0.10.6-verification/packaged';

test('packaged 0.10.6: Chat without a project, per-conversation project picker, project-scoped Hub, plugin sources, Ask Side Chat', async () => {
  test.setTimeout(300000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-packaged-0106-'));
  const repo = async (name: string, branch: string) => {
    const dir = path.join(root, name);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, `${name}.py`), 'x = 1\n');
    const g = (...a: string[]) => execFileSync('git', ['-C', dir, '-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', ...a], { stdio: 'ignore' });
    g('init', '-q', '-b', branch);
    g('add', '-A');
    g('commit', '-q', '-m', `Start ${name}`);
    return dir;
  };
  const tools = await repo('tools-folder', 'tools-main');
  const study = await repo('study-notes', 'notes-main');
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
  const chooseFolder = (folder: string) =>
    app.evaluate(({ dialog }, f) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] });
    }, folder);
  try {
    expect(await app.evaluate(({ app }) => app.getVersion())).toBe(JSON.parse(readFileSync('package.json', 'utf8')).version);
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.unmaximize();
      w.setContentSize(1440, 900);
    });
    await chooseFolder(tools);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));

    // A conversation with Codex (stub): no project, although a folder is open in the tools.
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
    const projectChip = main.getByRole('button', { name: /^Project: .*Change project$/ });
    await expect(projectChip).toHaveAccessibleName('Project: No project. Change project');
    await page.getByRole('button', { name: 'Workspace hub', exact: true }).click();
    const hub = page.getByRole('dialog', { name: 'Workspace Hub' });
    await hub.getByRole('tab', { name: 'Overview' }).click();
    await expect(hub.getByLabel('Git summary')).toContainText('No project selected. Select a project to view Git status.', { timeout: 15000 });
    await expect(hub).not.toContainText('tools-main');
    await capture('P-01-no-project-hub');
    await page.keyboard.press('Escape');

    // A general question, then "Ask Side Chat" on the reply (prepared, not sent).
    await main.getByLabel('Codex draft message').fill('Explain what a derivative is.');
    await main.getByRole('button', { name: 'Send', exact: true }).click();
    const reply = main.locator('.message.agent-message').last();
    await expect(reply).toContainText('Done with the request.', { timeout: 30000 });
    await page.evaluate(() => {
      const target = [...document.querySelectorAll('.chat-view .message.agent-message .message-body p')].pop()!;
      const range = document.createRange();
      range.selectNodeContents(target);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
      target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    await page.getByRole('button', { name: 'Ask Side Chat' }).click();
    const side = page.getByRole('complementary', { name: 'Side Chat panel' }).getByLabel('Side Chat', { exact: true });
    await expect(side.getByRole('group', { name: 'Ask about the excerpt' })).toBeVisible({ timeout: 20000 });
    await expect(side.getByRole('textbox', { name: /draft message/ })).toHaveValue('');
    await expect(side.locator('.attachment-chip')).toContainText('From Main Chat (Codex)', { timeout: 20000 });
    await side.getByRole('button', { name: 'Simplify', exact: true }).click();
    await expect(side.getByRole('textbox', { name: /draft message/ })).toHaveValue('Explain the attached text more simply.');
    await capture('P-02-ask-side-chat');

    // Choose a project for this conversation only: the Hub follows it, not the tools.
    await chooseFolder(study);
    await projectChip.click();
    await page.getByRole('dialog', { name: 'Choose project' }).getByRole('button', { name: /Open folder/ }).click();
    await expect(projectChip).toHaveAccessibleName('Project: study-notes. Change project', { timeout: 15000 });
    await page.getByRole('button', { name: 'Workspace hub', exact: true }).click();
    await hub.getByRole('tab', { name: 'Overview' }).click();
    await expect(hub.getByLabel('Git summary')).toContainText('notes-main', { timeout: 15000 });
    await capture('P-03-project-hub');
    await page.keyboard.press('Escape');

    // Plugins: reviewed catalog with new categories; the MCP Registry source answers or says why not.
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Plugins', exact: true }).click();
    const view = page.locator('.plugins-view');
    await view.getByRole('group', { name: 'Plugin categories' }).getByRole('button', { name: 'Academic', exact: true }).click();
    await expect(view.getByRole('list', { name: 'Catalog' }).getByRole('listitem', { name: 'arXiv' })).toBeVisible();
    await capture('P-04-plugins-academic');
    await view.getByRole('group', { name: 'Plugin source' }).getByRole('button', { name: 'MCP Registry', exact: true }).click();
    await expect(view.getByRole('status', { name: 'Registry status' })).toContainText(/Live from the official MCP Registry|could not be reached|did not answer|answered/, { timeout: 30000 });
    await capture('P-05-plugins-registry');
  } finally {
    await app.close();
  }
});
