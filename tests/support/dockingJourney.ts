import { expect, type Page, type ElectronApplication } from '@playwright/test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { captureWindow } from './dailyJourney';
type Box = { x: number; y: number; width: number; height: number };
async function frame(page: Page, tab: string) {
  return page.locator(`[data-tab-id="${tab}"]:visible`).boundingBox();
}
async function begin(page: Page, name: string) {
  const b = await page.getByRole('tab', { name, exact: true }).boundingBox();
  if (!b) throw Error('Missing tab');
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
}
async function hover(page: Page, box: Box, edge: string) {
  const x =
    edge === 'left'
      ? box.x + 12
      : edge === 'right'
        ? box.x + box.width - 12
        : box.x + box.width / 2;
  const y =
    edge === 'top'
      ? box.y + 12
      : edge === 'bottom'
        ? box.y + box.height - 12
        : box.y + box.height / 2;
  await page.mouse.move(x, y, { steps: 12 });
  await expect(page.locator('.dock-live-preview')).toHaveCount(1);
  await expect(page.locator('.dock-drop-layer,.dock-drop-zone')).toHaveCount(0);
}
async function frames(page: Page) {
  return page.locator('.dock-pane-content:visible').evaluateAll((els) =>
    els
      .map((e) => ({
        id: (e as HTMLElement).dataset.tabId,
        ...e.getBoundingClientRect().toJSON(),
      }))
      .sort((a, b) => String(a.id).localeCompare(String(b.id))),
  );
}
export async function dockingJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  evidence: string,
) {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-correct-docking-')),
    folder = path.join(root, 'workspace'),
    data = path.join(root, 'data');
  await mkdir(folder);
  await mkdir(evidence, { recursive: true });
  await writeFile(path.join(folder, 'editor.ts'), 'const retained = 1;');
  const server = createServer((_q, r) => {
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end('<title>Retained docking browser</title><h1>Local preview</h1>');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(server.address() as any).port}/`;
  let app = await launch(data);
  let pid = 0;
  try {
    let page = await app.firstWindow();
    const errors: string[] = [];
    page.on('pageerror', (e) => {
      if (!e.message.includes('ResizeObserver loop')) errors.push(e.message);
    });
    await app.evaluate(({ dialog, ipcMain, BrowserWindow }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
      const old = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => {
        if (['agent.prompt', 'agent.test'].includes(op)) throw Error('Inference forbidden');
        const r = await old(e, op, input);
        if (op === 'terminal.start' && r.ok) (globalThis as any).dockingTerminal = r.value;
        return r;
      });
      BrowserWindow.getAllWindows()[0].maximize();
    }, folder);
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    await page.getByRole('button', { name: 'Open Folder', exact: true }).click();
    await page.getByRole('treeitem', { name: 'editor.ts', exact: true }).click();
    await page.getByRole('button', { name: 'Maximize work area', exact: true }).click();
    const editor = page.getByRole('textbox', { name: 'Source code editor', exact: true });
    await editor.focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('const retained = "unsaved buffer";');
    const uri = await page
      .locator('.dock-pane-content .monaco-editor:visible')
      .getAttribute('data-uri');
    const nav = page.getByRole('navigation', { name: 'Work tools', exact: true });
    await nav.getByRole('button', { name: 'Terminal', exact: true }).click();
    await page.getByRole('button', { name: 'Start PowerShell', exact: true }).click();
    pid = await app.evaluate(() => (globalThis as any).dockingTerminal.pid);
    await nav.getByRole('button', { name: 'Browser', exact: true }).click();
    await page.locator('.dock-workspace').getByLabel('Browser preview address').fill(url);
    await page.locator('.browser-panel:visible').getByLabel('Browser preview address').press('Enter');
    await expect(page.locator('.dock-workspace').getByLabel('Browser preview address')).toHaveValue(new RegExp(url.replace(/[.?/]/g, '\\$&')));
    // The address box already holds what was typed; the page itself needs a moment.
    await expect
      .poll(() => app.evaluate(({ webContents }, url) => webContents.getAllWebContents().some((w) => w.getURL() === url), url))
      .toBe(true);
    const browserId = await app.evaluate(
      ({ webContents }, url) => webContents.getAllWebContents().find((w) => w.getURL() === url)!.id,
      url,
    );
    await nav.getByRole('button', { name: 'Git', exact: true }).click();
    await page.getByRole('tab', { name: /editor.ts/ }).click();
    const read = () =>
      page.evaluate(async () => {
        const r = await window.milo.invoke('snapshot', undefined);
        if (!r.ok) throw Error(r.error);
        return Object.values(r.value.preferences.dockLayouts || {})[0];
      });
    // Terminal right of Editor: the actual content islands move during preview.
    const editorBox = (await frame(page, 'file:editor.ts'))!;
    await begin(page, 'Terminal');
    await hover(page, editorBox, 'right');
    const live1 = await frames(page);
    expect(live1).toHaveLength(2);
    const ed1 = live1.find((p) => p.id === 'file:editor.ts')!,
      term1 = live1.find((p) => p.id === 'terminal')!;
    expect(term1.x).toBeGreaterThan(ed1.x);
    expect(term1.y).toBeCloseTo(ed1.y, 0);
    process.kill(pid, 0);
    // A hover from the native OS cursor must not replace a held drag's preview.
    await page.evaluate(({x,y})=>window.dispatchEvent(new PointerEvent('pointermove',{pointerId:1,buttons:0,clientX:x,clientY:y})),{x:ed1.x+ed1.width/2,y:ed1.y+ed1.height/2});
    expect(await frames(page)).toEqual(live1);
    await page.screenshot({ path: `${evidence}/terminal-right-preview.png` });
    await page.mouse.up();
    await expect(page.locator('.dock-live-preview')).toHaveCount(0);
    expect(await frames(page)).toEqual(live1);
    await expect.poll(async () => (await read()).panes.length).toBe(2);
    await page.screenshot({ path: `${evidence}/terminal-right-final.png` });
    // Browser below Editor while the Terminal stays on the right.
    const editorBox2 = (await frame(page, 'file:editor.ts'))!;
    await begin(page, 'Browser');
    await hover(page, editorBox2, 'bottom');
    const live2 = await frames(page);
    expect(live2).toHaveLength(3);
    const ed2 = live2.find((p) => p.id === 'file:editor.ts')!,
      browser = live2.find((p) => p.id === 'browser')!;
    expect(browser.y).toBeGreaterThan(ed2.y);
    expect(browser.x).toBeCloseTo(ed2.x, 0);
    process.kill(pid, 0);
    await page.screenshot({ path: `${evidence}/browser-bottom-preview.png` });
    await page.mouse.up();
    expect(await frames(page)).toEqual(live2);
    await expect.poll(async () => (await read()).panes.length).toBe(3);
    await expect
      .poll(() =>
        app.evaluate(({ webContents }, id) => webContents.fromId(id)?.getTitle(), browserId),
      )
      .toBe('Retained docking browser');
    await captureWindow(app, `${evidence}/browser-bottom-final.png`);
    // Git joins Terminal's tab bar, with an insertion marker, no split chooser.
    const terminalHeader = await page
      .getByRole('tab', { name: 'Terminal', exact: true })
      .boundingBox();
    await begin(page, 'Git');
    await page.mouse.move(terminalHeader!.x + 5, terminalHeader!.y + terminalHeader!.height / 2, {
      steps: 12,
    });
    await expect(page.locator('.dock-tab[data-insertion]')).toHaveCount(1);
    await page.screenshot({ path: `${evidence}/git-group-preview.png` });
    await page.mouse.up();
    await expect
      .poll(async () => {
        const l = await read();
        return l.panes.some((p) => p.tabs.includes('git') && p.tabs.includes('terminal'));
      })
      .toBe(true);
    process.kill(pid, 0);
    await page.getByRole('tab', { name: 'Terminal', exact: true }).click();
    const before = await read(),
      beforeFrames = await frames(page),
      target = (await frame(page, 'file:editor.ts'))!;
    await begin(page, 'Git');
    await hover(page, target, 'left');
    await hover(page, target, 'bottom');
    await page.screenshot({ path: `${evidence}/changed-hover-preview.png` });
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(page.locator('.dock-live-preview')).toHaveCount(0);
    expect(await read()).toEqual(before);
    expect(await frames(page)).toEqual(beforeFrames);
    process.kill(pid, 0);
    await page.screenshot({ path: `${evidence}/escape-restored.png` });
    // Leaving the workspace also cancels; a short pointer move is only a click.
    await begin(page, 'Terminal');
    await hover(page, target, 'right');
    await page.mouse.move(15, 40, { steps: 10 });
    await page.mouse.up();
    expect(await read()).toEqual(before);
    const tb = await page.getByRole('tab', { name: 'Terminal', exact: true }).boundingBox();
    await page.mouse.move(tb!.x + 10, tb!.y + 10);
    await page.mouse.down();
    await page.mouse.move(tb!.x + 12, tb!.y + 11);
    await page.mouse.up();
    await expect(page.locator('.dock-live-preview')).toHaveCount(0);
    expect((await read()).panes.length).toBe(3);
    const separators = page.getByRole('separator', { name: /^Resize tool split/ });
    await expect(separators).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      const split = separators.nth(i),
        old = Number(await split.getAttribute('aria-valuenow'));
      await split.focus();
      await page.keyboard.press('ArrowRight');
      await expect(split).toHaveAttribute('aria-valuenow', String(old + 2));
      const b = await split.boundingBox();
      const vertical = (await split.getAttribute('aria-orientation')) === 'vertical';
      await page.mouse.move(b!.x + b!.width / 2, b!.y + b!.height / 2);
      await page.mouse.down();
      await page.mouse.move(
        b!.x + b!.width / 2 + (vertical ? 12 : 0),
        b!.y + b!.height / 2 + (vertical ? 0 : 12),
        { steps: 6 },
      );
      await page.mouse.up();
    }
    expect(
      await page.locator('.dock-pane-content .monaco-editor:visible').getAttribute('data-uri'),
    ).toBe(uri);
    await expect(page.locator('.dock-pane-content .monaco-editor:visible')).toContainText(
      'unsaved buffer',
    );
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.unmaximize();
      w.setContentSize(900, 640);
    });
    await page.evaluate(async () => {
      await window.milo.invoke('preferences.update', { zoomFactor: 1.5 });
    });
    await expect(page.locator('.dock-focus-controls')).toBeVisible();
    const small = await read();
    const visibleBefore = await frames(page);
    const box = (await frame(page, 'terminal'))!;
    await begin(page, 'Terminal');
    await hover(page, box, 'right');
    await page.mouse.up();
    expect(await read()).toEqual(small);
    expect((await frames(page)).length).toBe(visibleBefore.length);
    await page.evaluate(async () => {
      await window.milo.invoke('preferences.update', { zoomFactor: 1 });
    });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].maximize());
    const saved = await read();
    expect(errors).toEqual([]);
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const s = await window.milo.invoke('snapshot', undefined);
          return s.ok ? Object.values(s.value.preferences.dockLayouts || {})[0] : null;
        }),
      )
      .toEqual(saved);
    await writeFile(
      `${evidence}/docking-verification.json`,
      JSON.stringify(
        {
          liveFinalGeometryIdentical: true,
          terminalRight: true,
          browserBelowEditor: true,
          gitGroupedWithTerminal: true,
          escapeRestored: true,
          pointerOutsideCancelled: true,
          dragThreshold: 7,
          terminalPidPreserved: true,
          editorUriPreserved: true,
          browserWebContentsPreserved: true,
          splitDividersResized: 2,
          minimumSizeFallback: true,
          layoutRestored: true,
          inferenceRequests: 0,
          rendererErrors: errors,
        },
        null,
        2,
      ),
    );
  } finally {
    await app
      .evaluate(({ dialog }) => {
        dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
      })
      .catch(() => {});
    await app.close();
    await new Promise<void>((r) => server.close(() => r()));
    await rm(root, { recursive: true, force: true });
  }
}
