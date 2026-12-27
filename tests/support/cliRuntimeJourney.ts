import { expect, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from '../desktop/helpers';
import { fakeCliEnvironment, installFakeClis } from './fakeCli';
import { closePicker, pickAgent } from './choices';

/**
 * Codex and Claude Code through Milo's real main process, IPC, approval server, PTY terminals
 * and SQLite. Only the CLIs are test doubles (STUB: tests/fixtures/fake-cli). The browser and
 * native dialogs are recorded instead of shown. No provider is contacted.
 */
export async function cliRuntimeJourney(
  launch: (env: Record<string, string>) => Promise<ElectronApplication>,
  evidence?: string,
) {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-cli-journey-'));
  const data = path.join(root, 'data');
  const project = path.join(root, 'calculator project');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# Calculator\n');
  const fakes = installFakeClis(root);
  const base = fakeCliEnvironment(environment(data), [fakes.codexDir, fakes.claudeDir]);
  const verify = { ...base, MILO_VERIFY_CLI_EXECUTION: '1' };
  if (evidence) await mkdir(evidence, { recursive: true });
  const stub = (app: ElectronApplication) =>
    app.evaluate(({ dialog, shell }, folder) => {
      (globalThis as any).opened = [];
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as any;
      shell.openExternal = async (url: string) => void (globalThis as any).opened.push(url);
    }, project);
  const shot = async (page: Page, name: string) => evidence && page.screenshot({ path: path.join(evidence, name) });
  const tabs = (page: Page, name: string) =>
    page.getByRole('region', { name: 'Dockable workspace' }).getByRole('tab', { name, exact: true });

  // 1. Picker shows four runtimes; a version whose check cannot end (the stand-in ignores it) is gated, with the reason.
  let app = await launch(base);
  let page = await app.firstWindow();
  await stub(app);
  await page.getByLabel('Draft message').fill('Draft survives runtime changes.');
  await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
  const picker = page.getByRole('dialog', { name: 'Choose model', exact: true });
  for (const name of ['OpenCode', 'Antigravity', 'Codex', 'Claude Code'])
    await expect(picker.getByRole('button', { name, exact: true })).toBeVisible();
  await shot(page, 'picker-four-runtimes.png');
  await pickAgent(picker, 'Codex');
  await expect(page.getByLabel('Codex draft message')).toHaveValue('Draft survives runtime changes.');
  await expect(page.locator('.composer-status').getByText(/could not finish its safety check of Codex/)).toBeVisible({ timeout: 20000 });
  await shot(page, 'codex-gated.png');
  // The user may let this version work after all; Milo asks once more.
  const version = (action: string) => page.evaluate(async (action) => (await (window as any).milo.invoke('agents.version', { agent: 'codex', action })).value, action);
  expect((await version('look')).state).toBe('unfinished');
  expect((await version('allow')).state).toBe('allowed');
  await expect(page.locator('.composer-status').getByText(/could not finish its safety check of Codex/)).toBeHidden({ timeout: 20000 });
  // Forgotten again, so the rest of the journey starts as before.
  expect((await version('again')).state).toBe('unfinished');
  await app.close();

  // 2. Verification profile: connect, choose model and effort, Work mode with approvals.
  app = await launch(verify);
  page = await app.firstWindow();
  await stub(app);
  await page.evaluate(async () => {
    const r = await (window as any).milo.invoke('workspace.open', {});
    if (!r.ok) throw Error(r.error);
  });
  const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true });
  await chip.click();
  const cliPicker = page.getByRole('dialog', { name: 'Choose model' });
  // 0.9.1: an existing sign-in is checked by itself; the picker goes straight to the models.
  await expect(cliPicker.getByRole('option', { name: /Stub Model/ })).toBeVisible({ timeout: 20000 });
  await expect(cliPicker.getByRole('button', { name: 'Connect Codex', exact: true })).toHaveCount(0);
  await expect(cliPicker.getByLabel('Codex account')).toContainText('Signed in · ChatGPT Plus');
  await shot(page, 'connect-codex.png');
  await cliPicker.getByRole('option', { name: /Stub Model/ }).click();
  await cliPicker.getByRole('option', { name: 'High', exact: true }).click();
  await expect(chip).toHaveText('Codex · Stub Model · High');
  await closePicker(cliPicker);
  await page.getByRole('button', { name: 'Work', exact: true }).click();
  const draft = page.getByLabel('Codex draft message');
  await draft.fill('Please edit calc.py to add an add function.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const approval = page.getByRole('region', { name: 'Codex approval request' });
  await expect(approval.getByText('Edit files')).toBeVisible({ timeout: 20000 });
  await expect(approval.getByText(path.join(project, 'calc.py'))).toBeVisible();
  await shot(page, 'codex-approval.png');
  await approval.getByRole('button', { name: 'Approve once', exact: true }).click();
  await expect(page.getByText('Done with the request.')).toBeVisible({ timeout: 20000 });
  expect(existsSync(path.join(project, 'calc.py'))).toBe(true);
  await page.getByText('All changes in this turn').first().click().catch(() => {});
  await shot(page, 'codex-diff.png');
  const log = () => fakes.codexState().log.join('\n');
  expect(log()).toContain('fileChange-decision:accept');
  expect(log()).toMatch(/thread\/start:workspace-write:untrusted:\{"mcp_servers":\{"user-configured-server":\{"enabled":false\}\}\}/);
  expect(log()).toContain('turn/start:stub-model:high:workspaceWrite');
  expect(log()).toMatch(/app-server:--disable apps --disable plugins --disable computer_use/);

  // A denied command does not run.
  await draft.fill('Now run tests please.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(approval.getByText('Run: python -m unittest')).toBeVisible({ timeout: 20000 });
  await approval.getByRole('button', { name: 'Deny', exact: true }).click();
  await expect.poll(log, { timeout: 20000 }).toContain('command-decision:decline');

  // Stop interrupts the provider turn.
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 20000 });
  await draft.fill('Write a slow answer.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect.poll(log, { timeout: 20000 }).toContain('turn/interrupt');
  await expect(page.getByText('Stopped by you.').first()).toBeVisible({ timeout: 20000 });

  // Terminal profile: the interactive CLI as a Work tools tab, in the open folder.
  await page.getByRole('button', { name: 'Tools', exact: true }).click().catch(() => {});
  await page.getByRole('button', { name: 'Open a tool', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Codex CLI' }).click();
  await expect(tabs(page, 'Codex CLI')).toHaveAttribute('aria-selected', 'true', { timeout: 20000 });
  await shot(page, 'codex-terminal-profile.png');
  await app.close();

  // 3. Restart: history is kept; the native session is resumed by id.
  app = await launch(verify);
  page = await app.firstWindow();
  await stub(app);
  await expect(page.getByText('Done with the request.').first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByText('Stopped by you.').first()).toBeVisible();
  await shot(page, 'codex-after-restart.png');
  await page.getByLabel('Codex draft message').fill('Hello again.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(log, { timeout: 20000 }).toMatch(/thread\/resume:thread-(\d+-\w+-)?1\b/);

  // 4. Claude Code: its own sign-in in a terminal tab, then a denied write.
  await page.getByRole('button', { name: 'New chat', exact: false }).first().click();
  await page.getByRole('button', { name: /Choose OpenCode model|Choose Codex model/ }).click();
  await pickAgent(page.getByRole('dialog', { name: 'Choose model' }), 'Claude Code');
  const claudeChip = page.getByRole('button', { name: 'Choose Claude Code model', exact: true });
  await claudeChip.click();
  await page.getByRole('dialog', { name: 'Choose model' }).getByRole('button', { name: 'Connect Claude Code', exact: true }).click();
  const claudeConnect = page.getByRole('dialog', { name: 'Connect Claude Code' });
  await expect(claudeConnect.getByText(/Signed out/)).toBeVisible({ timeout: 20000 });
  await shot(page, 'connect-claude-code.png');
  await claudeConnect.getByRole('button', { name: 'Sign in with your Claude account', exact: true }).click();
  await expect(tabs(page, 'Claude Code sign-in')).toHaveAttribute('aria-selected', 'true', { timeout: 20000 });
  await page.locator('.xterm:visible').first().click();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Signed in to Claude Code.')).toBeVisible({ timeout: 20000 });
  await claudeChip.click();
  await page.getByRole('dialog', { name: 'Choose model' }).getByLabel('Claude Code account').getByRole('button', { name: 'Manage', exact: true }).click(); // Already signed in by itself: the terminal's exit refreshed the status.
  await claudeConnect.getByRole('button', { name: 'Use this sign-in', exact: true }).click();
  await expect(claudeConnect).toBeHidden({ timeout: 20000 });
  await claudeChip.click();
  await expect(page.getByRole('option', { name: /Opus \(alias\).*confirmed after its first reply/ })).toBeVisible();
  await page.getByRole('option', { name: /Opus \(alias\)/ }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Work', exact: true }).click();
  await page.getByLabel('Claude Code draft message').fill('Please edit notes.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const claudeApproval = page.getByRole('region', { name: 'Claude Code approval request' });
  await expect(claudeApproval.getByText(/^Write: .*notes\.md$/)).toBeVisible({ timeout: 20000 });
  await shot(page, 'claude-approval.png');
  await claudeApproval.getByRole('button', { name: 'Deny', exact: true }).click();
  await expect(page.getByText('Claude stub reply.').first()).toBeVisible({ timeout: 20000 });
  expect(existsSync(path.join(project, 'notes.md'))).toBe(false);
  const claudeLog = fakes.claudeState().log.join('\n');
  expect(claudeLog).toContain('write-decision:deny');
  expect(claudeLog).toMatch(/mode=manual sources=\[\]/);
  expect(claudeLog).toContain('--strict-mcp-config');
  expect(claudeLog).not.toMatch(/dangerously|bypassPermissions/);
  await app.close();
  await rm(root, { recursive: true, force: true, maxRetries: 30, retryDelay: 100 }).catch(() => {});
}
