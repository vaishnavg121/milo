import { expect, test, _electron as electron } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, environment } from './helpers';

const out = 'evidence/local/0110/update';
const NEXT = '99.0.0-stage-a.1';
const file = Buffer.alloc(3_000_000, 7);

/** A stand-in downloads page. The installer is noted down instead of started. */
test('Milo offers its newer version, downloads it after a click and hands over to the installer when it closes', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-update-'));
  await mkdir(out, { recursive: true });
  let downloads = 0;
  const server = createServer((req, res) => {
    if (req.url === '/releases')
      return void res.setHeader('content-type', 'application/json').end(JSON.stringify([{ tag_name: `v${NEXT}`, draft: false, assets: [{ name: `Milo-Setup-${NEXT}-x64.exe`, size: file.length, digest: `sha256:${createHash('sha256').update(file).digest('hex')}` }] }]));
    downloads++;
    res.end(file);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const data = path.join(root, 'data');
  await mkdir(data);
  const app = await electron.launch({ args: ['.'], env: { ...environment(data), MILO_TEST_UPDATES: `http://127.0.0.1:${(server.address() as AddressInfo).port}` } });
  try {
    const page = await app.firstWindow();
    const popup = page.getByRole('region', { name: 'Update of Milo' });
    await expect(popup).toContainText('New version');
    await expect(popup).toContainText(NEXT);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/1-popup.png` });

    // Put away, a button stays, which opens the page with everything about updates.
    await popup.getByRole('button', { name: 'Dismiss' }).click();
    await expect(popup).toBeHidden();
    await page.getByRole('button', { name: 'Update Milo', exact: true }).click();
    const settings = page.locator('#milo-update');
    await expect(settings).toContainText(`Milo ${NEXT} is available.`);
    await expect(settings).toBeInViewport();
    expect(downloads).toBe(0);
    await page.screenshot({ path: `${out}/2-settings.png` });
    await settings.getByRole('button', { name: 'Update (3 MB)' }).click();
    // The popup comes back once, when the download is ready.
    await expect(popup).toContainText('Update ready');
    await expect(settings.getByRole('button', { name: 'Restart and update' })).toBeVisible();
    await page.screenshot({ path: `${out}/3-ready.png` });
    const restart = popup.getByRole('button', { name: 'Restart now' });

    // An unsaved file: Milo asks, and going on with the work installs nothing.
    await app.evaluate(({ dialog }) => {
      const g = globalThis as any;
      g.asked = 0;
      dialog.showMessageBox = (async () => (g.asked++, { response: 0, checkboxChecked: false })) as any;
    });
    await page.evaluate(() => window.milo.invoke('workspace.dirty', { count: 1 }));
    await restart.click();
    await expect.poll(() => app.evaluate(() => (globalThis as any).asked)).toBe(1);
    await expect(restart).toBeVisible();
    await page.evaluate(() => window.milo.invoke('workspace.dirty', { count: 0 }));

    const closed = app.waitForEvent('close');
    await restart.click();
    // It says where it goes before the window is gone.
    await expect(page.getByRole('dialog', { name: 'Milo is updating' })).toContainText('opens again by itself');
    if (process.env.MILO_SHOTS) await page.screenshot({ path: path.join(process.env.MILO_SHOTS, 'updating.png') }).catch(() => {});
    await closed;
    const started = JSON.parse(await readFile(path.join(data, 'installer-started.json'), 'utf8'));
    expect(started.slice(1)).toEqual(['/S', '--updated', '--force-run']);
    expect(path.basename(started[0])).toBe(`Milo-Setup-${NEXT}-x64.exe`);
    expect(existsSync(started[0])).toBe(true);
  } finally {
    await closeMilo(app);
    server.close();
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('one click in the popup downloads the update, and the menu by the clock checks for one', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-update-'));
  let released = false;
  let asked = 0;
  const server = createServer((req, res) => {
    if (req.url === '/releases') {
      asked++;
      return void res.end(JSON.stringify(released ? [{ tag_name: `v${NEXT}`, draft: false, assets: [{ name: `Milo-Setup-${NEXT}-x64.exe`, size: file.length, digest: `sha256:${createHash('sha256').update(file).digest('hex')}` }] }] : []));
    }
    // The first half comes at once, so the progress can be seen.
    res.write(file.subarray(0, file.length / 2));
    setTimeout(() => res.end(file.subarray(file.length / 2)), 2500);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const data = path.join(root, 'data');
  await mkdir(data);
  const app = await electron.launch({ args: ['.'], env: { ...environment(data), MILO_TEST_UPDATES: `http://127.0.0.1:${(server.address() as AddressInfo).port}` } });
  try {
    const page = await app.firstWindow();
    await expect.poll(() => asked).toBe(1);
    const popup = page.getByRole('region', { name: 'Update of Milo' });
    await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();
    await expect(popup).toBeHidden();

    released = true;
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('milo:push', { type: 'updates' }));
    const settings = page.locator('#milo-update');
    await expect(settings).toContainText('This is the newest version.');
    await settings.getByRole('button', { name: 'Check for updates' }).click();
    await expect(popup).toContainText('New version');
    await popup.getByRole('button', { name: 'Update', exact: true }).click();
    await expect(popup.getByRole('progressbar')).toBeVisible();
    await expect(popup).toContainText('of 3 MB');
    await expect(settings.getByRole('button', { name: 'Pause' })).toBeVisible();
    await page.screenshot({ path: `${out}/4-downloading.png` });
    await expect(popup).toContainText('Update ready');
    await popup.getByRole('button', { name: 'Later' }).click();
    await expect(popup).toBeHidden();
    await expect(page.getByRole('button', { name: 'Restart to update' })).toBeVisible();
  } finally {
    await closeMilo(app);
    server.close();
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
