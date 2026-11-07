import { test, expect } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { launch } from './helpers';
test('isolated browser previews localhost, supports history and blocks privileged schemes and IPC', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-preview-'));
  const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.end(
      `<title>${req.url}</title><h1>Local preview</h1><a href="/second">Next</a><script>window.previewPrivileges={node:typeof require,milo:typeof window.milo,process:typeof process}</script>`,
    );
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as any).port;
  const app = await launch(path.join(root, 'data'));
  try {
    const page = await app.firstWindow();
    await page.keyboard.press('Control+Shift+W');
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    await page.getByLabel('Browser preview address').fill(`http://127.0.0.1:${port}/first`);
    await page.getByRole('button', { name: 'Go', exact: true }).click();
    await expect
      .poll(() =>
        app.evaluate(
          ({ webContents }) =>
            webContents.getAllWebContents().filter((w) => w.getURL().includes('/first')).length,
        ),
      )
      .toBe(1);
    const facts = await app.evaluate(async ({ webContents, ipcMain, BrowserWindow }) => {
      const wc = webContents.getAllWebContents().find((w) => w.getURL().includes('/first'))!;
      const pref = (wc as any).getLastWebPreferences();
      const handler = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      return {
        prefs: {
          sandbox: pref.sandbox,
          nodeIntegration: pref.nodeIntegration,
          contextIsolation: pref.contextIsolation,
          preload: pref.preload || '',
        },
        globals: await wc.executeJavaScript('window.previewPrivileges'),
        ipc: await handler({ sender: wc, senderFrame: wc.mainFrame }, 'snapshot', undefined),
      };
    });
    expect(facts.globals).toEqual({ node: 'undefined', milo: 'undefined', process: 'undefined' });
    expect(facts.prefs).toEqual({
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
      preload: '',
    });
    expect(facts.ipc.ok).toBe(false);
    await page.getByLabel('Browser preview address').fill(`http://127.0.0.1:${port}/second`);
    await page.getByRole('button', { name: 'Go', exact: true }).click();
    await expect
      .poll(async () => {
        const r = await page.evaluate(() =>
          window.milo.invoke('preview.action', { action: 'state' }),
        );
        return r.ok && r.value.canBack;
      })
      .toBe(true);
    await page.getByTitle('Back', { exact: true }).click();
    await expect
      .poll(async () => {
        const r = await page.evaluate(() =>
          window.milo.invoke('preview.action', { action: 'state' }),
        );
        return r.ok ? r.value.url : '';
      })
      .toContain('/first');
    await page.getByLabel('Browser preview address').fill('file:///C:/Windows/win.ini');
    await page.getByRole('button', { name: 'Go', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('blocked');
    await page.screenshot({ path: 'evidence/v0.5.0/ux/browser.png' });
  } finally {
    await app.close();
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
    await rm(root, { recursive: true, force: true });
  }
});
