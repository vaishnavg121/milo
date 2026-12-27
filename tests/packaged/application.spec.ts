import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp, rm, mkdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { environment } from '../desktop/helpers';
import { chatAction, openPage } from '../support/ui';
test('packaged Milo runs locally, keeps data across restart, and handles close', async () => {
  const data = await mkdtemp(path.join(os.tmpdir(), 'milo-packaged-'));
  const executablePath =
    process.env.MILO_PACKAGED_EXE || path.resolve('release/win-unpacked/Milo.exe');
  let app = await electron.launch({ executablePath, env: environment(data) });
  try {
    let page = await app.firstWindow();
    const externalRequests: string[] = [];
    page.on('request', (request) => {
      if (/^https?:/.test(request.url())) externalRequests.push(request.url());
    });
    await expect(page.getByRole('heading', { name: 'New chat' })).toBeVisible();
    expect(page.url()).toBe('milo://app/index.html');
    expect(await app.evaluate(({ app }) => app.isPackaged)).toBe(true);
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await chatAction(page, 'Local notes');
    await page
      .getByLabel('Write a local note')
      .fill('Packaged milestone evidence: local persistence works.');
    await page.getByRole('button', { name: 'Save local note' }).click();
    await expect(page.locator('.message')).toHaveCount(1);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    await page.getByRole('button', { name: 'Forest palette', exact: true }).click();
    await page.getByRole('button', { name: 'Light', exact: true }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Saved on this device' }),
    ).toBeVisible();
    await openPage(page, 'Background and motion');
    await page.getByLabel('Motion preference').selectOption('reduced');
    await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Expand sidebar', exact: true })).toBeVisible();
    await app.close();
    app = await electron.launch({ executablePath, env: environment(data) });
    page = await app.firstWindow();
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'forest');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.getByRole('button', { name: 'Expand sidebar', exact: true })).toBeVisible();
    await page.keyboard.press('Control+Shift+L');
    await page
      .locator('.chat-library-row')
      .filter({ hasText: 'Packaged milestone evidence' })
      .click();
    await expect(page.locator('.message')).toContainText('Packaged milestone evidence');
    expect(externalRequests).toEqual([]);
    await mkdir('evidence/local/072/packaged', { recursive: true });
    await page.screenshot({
      path: 'evidence/local/072/packaged/packaged.png',
      animations: 'disabled',
    });
    const identity = await app.evaluate(({ app, BrowserWindow }) => ({
      name: app.name,
      version: app.getVersion(),
      packaged: app.isPackaged,
      webPreferences: (() => {
        const p = (BrowserWindow.getAllWindows()[0].webContents as any).getLastWebPreferences();
        return {
          sandbox: p.sandbox,
          nodeIntegration: p.nodeIntegration,
          contextIsolation: p.contextIsolation,
        };
      })(),
    }));
    await writeFile(
      'evidence/local/072/packaged-identity.json',
      JSON.stringify(identity, null, 2) + '\n',
    );
    // Closing usually only hides Milo (background.spec.ts); here it has to end.
    await page.evaluate(() => (window as any).milo.invoke('preferences.update', { keepRunning: false }));
    const closing = app.waitForEvent('close');
    await page.getByRole('button', { name: 'Close window', exact: true }).click();
    await closing;
  } finally {
    await app.close().catch(() => {});
    await rm(data, { recursive: true, force: true });
  }
});
