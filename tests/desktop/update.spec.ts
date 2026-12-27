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
    const button = page.getByRole('button', { name: 'Update Milo', exact: true });
    await expect(button).toBeVisible();
    await page.screenshot({ path: `${out}/1-sidebar.png` });
    await button.click();
    const settings = page.locator('#milo-update');
    await expect(settings).toContainText(`Milo ${NEXT} is available.`);
    await expect(settings).toBeInViewport();
    expect(downloads).toBe(0);
    await page.screenshot({ path: `${out}/2-found.png` });
    await settings.getByRole('button', { name: 'Update (3 MB)' }).click();
    const restart = settings.getByRole('button', { name: 'Restart and update' });
    await expect(restart).toBeVisible();
    await expect(page.getByRole('button', { name: 'Restart to update' })).toBeVisible();
    await page.screenshot({ path: `${out}/3-ready.png` });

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
