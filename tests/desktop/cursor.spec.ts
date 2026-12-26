import { expect, test, _electron as electron } from '@playwright/test';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { openCliModelPicker } from '../support/choices';
import { openPage } from '../support/ui';

const out = 'evidence/local/090/cursor-desktop';

test('Cursor: connect, models with fixed effort, Chat (Ask) turn, Work blocked, Stop, sign-out (STUB CLI)', async () => {
  test.setTimeout(300000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-cursor-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  const fakes = installFakeClis(root);
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.cursorDir, fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  const log = () => fakes.cursorState().log.join('\n');
  try {
    await app.evaluate(({ dialog }, folder) => {
      (globalThis as any).prompts = [];
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      dialog.showMessageBox = (async (_w: unknown, o: any) => {
        (globalThis as any).prompts.push(o.title);
        return { response: 1, checkboxChecked: false };
      }) as any;
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));

    // The picker lists Cursor next to the other runtimes.
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await picker.getByRole('button', { name: 'Cursor', exact: true }).click();
    const chip = page.getByRole('button', { name: 'Choose Cursor model', exact: true });
    // Milo checks an existing sign-in by itself, so Connect can go away at any moment; Manage stays.
    await openCliModelPicker(chip);
    await picker.getByLabel('Cursor account').getByRole('button', { name: 'Manage', exact: true }).click();
    const connect = page.getByRole('dialog', { name: 'Connect Cursor' });
    await expect(connect.getByText('Cursor 2026.11.22-e9042b2 found')).toBeVisible({ timeout: 20000 });
    await expect(connect.getByText(/Signed in · Cursor Free · stub@example\.invalid/)).toBeVisible({ timeout: 20000 });
    await page.screenshot({ path: `${out}/connect.png` });
    await connect.getByRole('button', { name: 'Use this sign-in', exact: true }).click();
    await expect(connect).toBeHidden({ timeout: 20000 });

    // Models come from Cursor itself; effort is shown as fixed by Cursor.
    await chip.click();
    await expect(picker.getByRole('option', { name: /Auto \(Cursor chooses\)/ })).toBeVisible({ timeout: 20000 });
    await expect(picker.getByRole('option', { name: /stub-sonnet.*effort high, fixed by Cursor/ })).toBeVisible();
    await page.screenshot({ path: `${out}/models.png` });
    await picker.getByRole('option', { name: /stub-sonnet/ }).click();
    await expect(picker).toBeHidden();
    await expect(chip).toHaveText('Cursor · stub-sonnet · High (set by Cursor)');

    // Chat mode: Cursor's Ask mode; nothing written; a command request is declined by Milo.
    const draft = page.getByLabel('Cursor draft message');
    const send = page.getByRole('button', { name: 'Send', exact: true });
    await draft.fill('Please write a file now.');
    await send.click();
    await expect(page.locator('.cli-runtime-panel .history-scroll')).toContainText('Ask mode is read-only', { timeout: 20000 });
    expect(existsSync(path.join(project, 'agent_wrote_this.txt'))).toBe(false);
    expect(log()).toContain('set:mode=ask');
    expect(log()).toContain('prompt:mode=ask:model=stub-sonnet[thinking=true,effort=high]');
    await draft.fill('Please run a command.');
    await send.click();
    await expect(page.locator('.cli-runtime-panel .history-scroll')).toContainText('Hello from stub Cursor.', { timeout: 20000 });
    expect(log()).toContain('permission:reject-once');
    expect(log()).not.toContain('agent-mode-write');
    await page.screenshot({ path: `${out}/chat-turn.png` });

    // Work mode: blocked, with the reason and a way to use Cursor directly.
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    const status = page.locator('.cli-runtime-panel .composer-status');
    await expect(status).toContainText('Work mode is blocked for Cursor', { timeout: 10000 });
    await expect(status.getByRole('button', { name: 'Open in terminal' })).toBeVisible();
    await draft.fill('Please write a file now.');
    await expect(send).toBeDisabled();
    await page.screenshot({ path: `${out}/work-blocked.png` });
    await page.getByRole('button', { name: 'Chat', exact: true }).click();

    // Stop: confirmed by Cursor (the prompt ends as cancelled).
    await draft.fill('Write a slow answer.');
    await send.click();
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(send).toBeVisible({ timeout: 20000 });
    await expect(page.locator('.cli-runtime-panel .history-scroll')).toContainText('Stopped by you.');
    expect(log()).toContain('cancel');

    // Settings: the same account; sign-out is confirmed and verified.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'Cursor');
    const account = page.getByRole('region', { name: 'Cursor account' });
    await account.scrollIntoViewIfNeeded();
    await expect(account.getByRole('status').first()).toContainText('Signed in · Cursor Free · stub@example.invalid');
    await account.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(account.getByText(/Signed out\. Cursor confirmed that no account is signed in\./)).toBeVisible({ timeout: 20000 });
    expect(log()).toContain('logout');
    expect(await app.evaluate(() => (globalThis as any).prompts)).toContain('Sign out of Cursor?');
    await page.screenshot({ path: `${out}/settings-signed-out.png` });
  } finally {
    await app.close();
  }
});
