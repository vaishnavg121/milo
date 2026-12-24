import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
export async function browserJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  evidence = 'evidence/local/072/ux',
) {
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
    await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();
    const controls = await page.locator('.window-controls').boundingBox();
    expect(controls!.x).toBeGreaterThan((await page.evaluate(() => innerWidth)) - 200);
    await page.keyboard.press('Control+Shift+W');
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    await page
      .getByRole('textbox', { name: 'Browser preview address', exact: true })
      .fill(`http://127.0.0.1:${port}/first`);
    await page.locator('.browser-panel:visible').getByLabel('Browser preview address').press('Enter');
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
    await mkdir(evidence, { recursive: true });
    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow, webContents }) => {
          const wc = webContents.getAllWebContents().find((w) => w.getURL().includes('/first'));
          if (!wc) return false;
          const view = BrowserWindow.getAllWindows()[0].contentView.children.find(
            (v) => (v as any).webContents?.id === wc.id,
          );
          return Boolean(
            view?.getVisible() && view.getBounds().width > 50 && view.getBounds().height > 40,
          );
        }),
      )
      .toBe(true);
    const contentImage = await app.evaluate(async ({ webContents }) => {
      const wc = webContents.getAllWebContents().find((w) => w.getURL().includes('/first'))!;
      return (await wc.capturePage()).toPNG().toString('base64');
    });
    expect(contentImage.length).toBeGreaterThan(100);
    await writeFile(`${evidence}/browser-content.png`, Buffer.from(contentImage, 'base64'));
    expect(facts.globals).toEqual({ node: 'undefined', milo: 'undefined', process: 'undefined' });
    expect(facts.prefs).toEqual({
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
      preload: '',
    });
    expect(facts.ipc.ok).toBe(false);
    // The renderer reports CSS coordinates; native child views use window DIPs.
    const scaling = [];
    for (const zoom of [1.25, 0.8, 1]) {
      await app.evaluate(
        ({ BrowserWindow }, factor) =>
          BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(factor),
        zoom,
      );
      await expect
        .poll(async () => {
          const rect = await page.locator('.browser-surface:visible').boundingBox();
          if (!rect) return false;
          return app.evaluate(
            ({ BrowserWindow }, { rect, zoom }) => {
              const host = BrowserWindow.getAllWindows()[0];
              const view = host.contentView.children.find((v) =>
                (v as any).webContents?.getURL().includes('/first'),
              );
              if (!view) return false;
              const b = view.getBounds(),
                [w, h] = host.getContentSize();
              const x = Math.round(rect.x * zoom),
                y = Math.round(rect.y * zoom);
              return (
                Math.abs(b.x - x) <= 1 &&
                Math.abs(b.y - y) <= 1 &&
                Math.abs(b.width - Math.min(w - x, Math.round(rect.width * zoom))) <= 1 &&
                Math.abs(b.height - Math.min(h - y, Math.round(rect.height * zoom))) <= 1
              );
            },
            { rect, zoom },
          );
        })
        .toBe(true);
      scaling.push({
        zoom,
        css: await page.locator('.browser-surface:visible').boundingBox(),
        native: await app.evaluate(({ BrowserWindow }) => {
          const host = BrowserWindow.getAllWindows()[0];
          return host.contentView.children
            .find((v) => (v as any).webContents?.getURL().includes('/first'))!
            .getBounds();
        }),
      });
      if (zoom === 1.25) await page.screenshot({ path: `${evidence}/browser-zoom-125.png` });
    }
    await writeFile(`${evidence}/browser-scaling.json`, JSON.stringify(scaling, null, 2));
    await page
      .getByRole('textbox', { name: 'Browser preview address', exact: true })
      .fill(`http://127.0.0.1:${port}/second`);
    await page.locator('.browser-panel:visible').getByLabel('Browser preview address').press('Enter');
    await expect
      .poll(async () => {
        const r = await page.evaluate(() =>
          window.milo.invoke('preview.action', { action: 'state' }),
        );
        return r.ok && r.value.canBack;
      })
      .toBe(true);
    await page.locator('.browser-panel:visible').getByTitle('Back', { exact: true }).click();
    await expect
      .poll(async () => {
        const r = await page.evaluate(() =>
          window.milo.invoke('preview.action', { action: 'state' }),
        );
        return r.ok ? r.value.url : '';
      })
      .toContain('/first');
    await page
      .getByRole('textbox', { name: 'Browser preview address', exact: true })
      .fill('file:///C:/Windows/win.ini');
    await page.locator('.browser-panel:visible').getByLabel('Browser preview address').press('Enter');
    await expect(page.getByRole('alert')).toContainText('blocked');
    await page.screenshot({ path: `${evidence}/browser.png` });
  } finally {
    await app.close();
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
    await rm(root, { recursive: true, force: true });
  }
}
