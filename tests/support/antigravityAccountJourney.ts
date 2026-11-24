import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import type { AntigravitySetupState } from '../../src/shared/antigravity';

export async function antigravityAccountJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  evidence?: string,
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
      const initial: AntigravitySetupState = {
        id: null,
        action: null,
        phase: 'idle',
        busy: false,
        canCancel: false,
        install: null,
        version: '',
        reusedConsole: false,
        error: '',
      };
      const fixture = {
        actions: [] as string[],
        installed: false,
        approved: false,
        finish: false,
        fail: false,
        state: initial,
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
          if (input.action === 'state') {
            if (fixture.state.busy && fixture.finish) {
              fixture.installed = true;
              fixture.state = {
                ...fixture.state,
                phase: 'console',
                busy: false,
                canCancel: false,
                install: null,
                version: '1.5.14',
              };
            }
          } else if (input.action === 'cancel') {
            if (input.id === fixture.state.id) {
              fixture.actions.push('cancel');
              fixture.state = {
                ...fixture.state,
                phase: 'cancelled',
                busy: false,
                canCancel: false,
                install: null,
              };
            }
          } else {
            fixture.actions.push(input.action);
            const state = {
              ...initial,
              id: `setup-${fixture.actions.length}`,
              action: input.action,
            };
            if (fixture.fail)
              fixture.state = {
                ...state,
                phase: 'error',
                error: 'Windows ran out of disk space. Free space and retry.',
              };
            else if (input.action === 'sign-out' || !fixture.approved) {
              fixture.state = {
                ...state,
                phase: 'cancelled',
                version: fixture.installed ? '1.5.14' : '',
              };
            } else if (fixture.installed)
              fixture.state = {
                ...state,
                phase: 'console',
                version: '1.5.14',
                reusedConsole: true,
              };
            else
              fixture.state = {
                ...state,
                phase: 'installing',
                busy: true,
                canCancel: true,
                install: {
                  phase: 'downloading',
                  bytes: 1048576,
                  version: '1.5.14',
                  error: '',
                  sha512: '',
                  signature: '',
                },
              };
          }
          return ok(fixture.state);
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
    await expect(account.getByRole('status')).toHaveText('Antigravity setup cancelled.');
    await app.evaluate(() => {
      (globalThis as any).accountFixture.approved = true;
    });
    await open.click();
    await expect(account.getByRole('status')).toContainText('1.0 MB downloaded.');
    await page.getByRole('button', { name: 'General', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await expect(account.getByRole('status')).toContainText('1.0 MB downloaded.');
    await expect(open).toBeDisabled();
    await account.getByRole('button', { name: 'Cancel Antigravity setup' }).click();
    await expect(account.getByRole('status')).toHaveText('Antigravity setup cancelled.');
    await app.evaluate(() => {
      (globalThis as any).accountFixture.fail = true;
    });
    await open.click();
    await expect(account.getByRole('alert')).toContainText('ran out of disk space');
    if (evidence) {
      await mkdir(evidence, { recursive: true });
      await account.screenshot({ path: `${evidence}/install-error.png` });
    }
    await app.evaluate(() => {
      (globalThis as any).accountFixture.fail = false;
    });
    await account.getByRole('button', { name: 'Retry Google CLI setup' }).click();
    await expect(account.getByRole('status')).toContainText('Downloading');
    await app.evaluate(() => {
      (globalThis as any).accountFixture.finish = true;
    });
    await expect(account.getByRole('status')).toContainText('Antigravity terminal opened.');
    if (evidence) await account.screenshot({ path: `${evidence}/console-opened.png` });
    await signOut.click();
    await expect(account.getByRole('status')).toHaveText('Antigravity setup cancelled.');
    await account.getByRole('button', { name: 'Change Google Account in CLI' }).click();
    await expect(account.getByRole('status')).toContainText('Enter /logout');
    const calls = await app.evaluate(() => (globalThis as any).accountFixture.actions);
    expect(calls).toEqual(['open', 'open', 'cancel', 'open', 'open', 'sign-out', 'switch-account']);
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
