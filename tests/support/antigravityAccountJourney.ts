import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

export async function antigravityAccountJourney(
  launch: (data: string) => Promise<ElectronApplication>,
) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo074-cli-account-'));
  const app = await launch(data);
  try {
    const page = await app.firstWindow();
    await page.getByRole('button', { name: 'Local notes', exact: true }).click();
    await page
      .getByLabel('Write a local note')
      .fill('Retain conversation history during account setup.');
    await page.getByRole('button', { name: 'Save local note', exact: true }).click();
    await page
      .getByLabel('Write a local note')
      .fill('Keep this draft through native account setup.');
    await app.evaluate(({ ipcMain }) => {
      const original = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      const fixture = {
        actions: [] as string[],
        installed: false,
        approved: false,
        cancelled: false,
        finish: false,
      };
      (globalThis as any).accountFixture = fixture;
      const ok = (value: unknown) => ({ ok: true, value });
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', (event, op, input) => {
        if (op === 'link.open') {
          fixture.actions.push('link');
          return ok(true);
        }
        if (op === 'antigravity.detect') {
          return ok({
            installed: fixture.installed,
            compatible: fixture.installed,
            path: fixture.installed ? 'C:\\Official CLI fixture\\agy.exe' : null,
            version: fixture.installed ? '1.5.14' : '',
            error: '',
            checks: [],
          });
        }
        if (op === 'antigravity.cliAccount') {
          fixture.actions.push(input.action);
          if (!fixture.installed) return ok('installation-required');
          return ok(input.action === 'sign-out' ? 'cancelled' : 'opened');
        }
        if (op === 'antigravity.install') {
          if (input.action === 'start') {
            fixture.actions.push('install');
            fixture.cancelled = !fixture.approved;
          }
          if (input.action === 'cancel') fixture.cancelled = true;
          if (input.action === 'state' && fixture.finish) fixture.installed = true;
          return ok({
            phase: fixture.cancelled ? 'cancelled' : fixture.installed ? 'complete' : 'downloading',
            bytes: 1048576,
            error: '',
          });
        }
        return original(event, op, input);
      });
    });

    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    const account = page.getByRole('region', { name: 'Native Antigravity account', exact: true });
    const open = account.getByRole('button', {
      name: 'Connect Google Account in CLI',
      exact: true,
    });
    const signOut = account.getByRole('button', { name: 'Sign Out in CLI', exact: true });
    await expect(signOut).toBeDisabled();
    await open.click();
    await expect(account.getByRole('status')).toHaveText('Installation cancelled.');
    await app.evaluate(() => {
      (globalThis as any).accountFixture.approved = true;
    });
    await open.click();
    await expect(account.getByRole('status')).toContainText('1.0 MB downloaded.');
    await account.getByRole('button', { name: 'Cancel Google CLI installation' }).click();
    await expect(account.getByRole('status')).toHaveText('Installation cancelled.');
    await open.click();
    await expect(account.getByRole('status')).toContainText('Downloading');
    await app.evaluate(() => {
      (globalThis as any).accountFixture.finish = true;
    });
    await expect(account.getByRole('status')).toContainText('Antigravity opened.');
    await signOut.click();
    await expect(account.getByRole('status')).toHaveText('Account action cancelled.');
    await account.getByRole('button', { name: 'Change Google Account in CLI' }).click();
    await expect(account.getByRole('status')).toContainText('Enter /logout');
    const calls = await app.evaluate(() => (globalThis as any).accountFixture.actions);
    expect(calls).toEqual([
      'open',
      'install',
      'open',
      'install',
      'open',
      'install',
      'open',
      'sign-out',
      'switch-account',
    ]);
    await page.getByRole('button', { name: 'Manage API Connections', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Add Connection', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Set up Antigravity', exact: true }).click();
    const setup = page.getByRole('dialog', { name: 'Set up Antigravity' });
    await expect(
      setup.getByRole('button', { name: 'Connect Google Account in CLI', exact: true }),
    ).toBeVisible();
    await setup.getByRole('button', { name: 'Close dialog' }).click();
    await page.locator('.recent-item').first().click();
    await expect(
      page.getByText('Retain conversation history during account setup.', { exact: true }).last(),
    ).toBeVisible();
    await expect(page.getByLabel('Write a local note')).toHaveValue(
      'Keep this draft through native account setup.',
    );
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
}
