import { expect, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtemp, mkdir, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { chatAction, openPage } from './ui';
export async function dailyJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  evidence: string,
) {
  const root = await mkdtemp(path.join(tmpdir(), 'milo061-daily-')),
    folder = path.join(root, 'workspace'),
    data = path.join(root, 'data');
  await mkdir(folder);
  await mkdir(evidence, { recursive: true });
  await writeFile(path.join(folder, 'a.py'), 'print("first")\n');
  await writeFile(path.join(folder, 'b.ts'), 'const value = 1;\n');
  spawnSync('git', ['init'], { cwd: folder, windowsHide: true });
  const server = createServer((_q, r) => {
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end('<title>Milo split fixture</title><h1>Isolated browser pane</h1>');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(server.address() as any).port}/`;
  let app = await launch(data),
    pids: number[] = [];
  const errors: string[] = [];
  try {
    let page = await app.firstWindow();
    page.on('pageerror', (e) => {
      if (!e.message.includes('ResizeObserver loop')) errors.push(e.message);
    });
    await app.evaluate(({ dialog, ipcMain, BrowserWindow }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      (globalThis as any).dailyConfirm = 1;
      dialog.showMessageBox = async () => ({
        response: (globalThis as any).dailyConfirm,
        checkboxChecked: false,
      });
      const old = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      (globalThis as any).dailyTerminals = [];
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => {
        if (['agent.prompt', 'agent.test', 'agent.create'].includes(op))
          throw Error('External inference forbidden in layout test');
        const r = await old(e, op, input);
        if (op === 'terminal.start' && r.ok) (globalThis as any).dailyTerminals.push(r.value);
        return r;
      });
      BrowserWindow.getAllWindows()[0].maximize();
    }, folder);
    await expect(page.getByRole('heading', { name: 'New chat', exact: true })).toBeVisible();
    await chatAction(page, 'Local notes');
    await page
      .getByLabel('Write a local note')
      .fill(
        '# Daily workspace\n\nReadable text, `inline code`, and the same conversation.\n\n- A useful starting point\n- One workspace, multiple tools\n\n```python\nprint("Milo")\n```',
      );
    await page.getByRole('button', { name: 'Save local note', exact: true }).click();
    await expect(page.locator('.markdown pre')).toBeVisible();
    const width = await page.locator('.message').evaluate((e) => e.getBoundingClientRect().width);
    // A readable column, as wide as the message box.
    expect(width).toBeGreaterThan(780);
    await page.screenshot({ path: `${evidence}/full-width-chat.png` });
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    const nav = page.getByRole('navigation', { name: 'Work tools', exact: true });
    await page.getByRole('button', { name: 'Open Folder', exact: true }).click();
    await page.getByRole('treeitem', { name: 'a.py', exact: true }).click();
    let editor = page.getByRole('textbox', { name: 'Source code editor', exact: true });
    await editor.focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('print("retained edit")');
    const uri = await page
      .locator('.dock-pane-content .monaco-editor:visible')
      .getAttribute('data-uri');
    await nav.getByRole('button', { name: 'Files', exact: true }).click();
    await page.getByRole('treeitem', { name: 'b.ts', exact: true }).click();
    await page.getByRole('textbox', { name: 'Source code editor', exact: true }).focus();
    await page.keyboard.press('Control+End');
    await page.keyboard.type('// retained second');
    await tabAction(page, 'b.ts', 'Move Left');
    await tabAction(page, 'b.ts', 'Split Right');
    await page.getByRole('button', { name: 'Maximize work area', exact: true }).click();
    await expect(
      page.getByRole('separator', { name: 'Resize tool split', exact: true }),
    ).toBeVisible();
    const split = page.getByRole('separator', { name: 'Resize tool split', exact: true });
    const before = Number(await split.getAttribute('aria-valuenow'));
    await split.focus();
    await page.keyboard.press('ArrowRight');
    await expect(split).toHaveAttribute('aria-valuenow', String(before + 2));
    await dragDivider(page, split, 28);
    await page.getByRole('tab', { name: /a.py/ }).click();
    await expect(
      page
        .locator('.dock-pane-content .monaco-editor:visible')
        .filter({ hasText: 'retained edit' }),
    ).toHaveAttribute('data-uri', uri!);
    await page.screenshot({ path: `${evidence}/split-editors.png` });
    await dragDock(
      page,
      page.getByRole('tab', { name: /a.py/ }).locator('..'),
      'Dock center in pane 2',
    );
    await expect(
      page
        .locator('.dock-pane-content .monaco-editor:visible')
        .filter({ hasText: 'retained edit' }),
    ).toHaveAttribute('data-uri', uri!);
    await page
      .getByRole('tab', { name: /a.py/ })
      .locator('..')
      // On its left half: that is in front of it.
      .dragTo(page.getByRole('tab', { name: /b.ts/ }).locator('..'), { targetPosition: { x: 14, y: 16 } });
    await expect
      .poll(() =>
        page
          .getByRole('tablist', { name: 'Tool pane 2', exact: true })
          .getByRole('tab')
          .first()
          .textContent(),
      )
      .toContain('a.py');
    await page.getByRole('button', { name: 'More tool actions', exact: true }).click();await page.getByRole('menuitem', { name: 'Undo docking', exact: true }).click();
    await page.getByRole('button', { name: 'More tool actions', exact: true }).click();await page.getByRole('menuitem', { name: 'Undo docking', exact: true }).click();
    await expect(
      page
        .locator('.dock-pane-content .monaco-editor:visible')
        .filter({ hasText: 'retained edit' }),
    ).toHaveAttribute('data-uri', uri!);

    await nav.getByRole('button', { name: 'Terminal', exact: true }).click();
    await tabAction(page, 'Terminal', 'Split Down');
    await page.getByRole('tab', { name: /a.py/ }).click();
    await page
      .getByRole('button', { name: 'Start PowerShell', exact: true })
      .and(page.locator(':not(:disabled)'))
      .click();
    const firstTerminal = await app.evaluate(() => (globalThis as any).dailyTerminals[0]);
    await page.evaluate(
      async (id) =>
        window.milo.invoke('terminal.input', { id, data: "Write-Output 'MILO_EDITOR_TERMINAL'\r" }),
      firstTerminal.id,
    );
    await expect(page.locator('.dock-pane-content:visible .xterm-accessibility')).toContainText(
      'MILO_EDITOR_TERMINAL',
    );
    await page.screenshot({ path: `${evidence}/editor-terminal.png` });
    await dragDivider(
      page,
      page.getByRole('separator', { name: 'Resize tool split', exact: true }),
      18,
    );
    await tabAction(page, 'b.ts', 'Move to Other Pane');
    // Real HTML dragging through every edge, then center grouping; no close operation.
    const tabHeader = () => page.getByRole('tab', { name: 'Terminal', exact: true }).locator('..');
    const readLayout = async () =>
      page.evaluate(async () => {
        const r = await window.milo.invoke('snapshot', undefined);
        if (!r.ok) throw Error(r.error);
        return Object.values(r.value.preferences.dockLayouts || {})[0];
      });
    for (const edge of ['left', 'right', 'top', 'bottom'] as const) {
      const before = await readLayout();
      const target = before.panes.findIndex((p) => !p.tabs.includes('terminal'));
      await dragDock(
        page,
        tabHeader(),
        `Dock ${edge} in pane ${target + 1}`,
        `${evidence}/drop-preview-${edge}.png`,
      );
      await expect
        .poll(async () => (await readLayout()).direction)
        .toBe(edge === 'top' || edge === 'bottom' ? 'vertical' : 'horizontal');
      const arranged = await readLayout();
      expect(arranged.panes[edge === 'left' || edge === 'top' ? 0 : 1].tabs).toContain('terminal');
      process.kill(firstTerminal.pid, 0);
      await page.screenshot({ path: `${evidence}/docking-${edge}.png` });
    }
    const arranged = await readLayout();
    await dragDock(
      page,
      tabHeader(),
      `Dock center in pane ${arranged.panes.findIndex((p) => !p.tabs.includes('terminal')) + 1}`,
    );
    await expect.poll(async () => (await readLayout()).panes.length).toBe(1);
    await page.getByRole('button', { name: 'More tool actions', exact: true }).click();await page.getByRole('menuitem', { name: 'Undo docking', exact: true }).click();
    await expect.poll(async () => (await readLayout()).panes.length).toBe(2);
    process.kill(firstTerminal.pid, 0);
    await page.getByRole('button', { name: 'Open a tool', exact: true }).click();
    await page.getByRole('menuitem', { name: 'New terminal' }).click();
    await page
      .getByRole('button', { name: 'Start PowerShell', exact: true })
      .and(page.locator(':not(:disabled)'))
      .click();
    const terms = await app.evaluate(() => (globalThis as any).dailyTerminals);
    expect(terms).toHaveLength(2);
    pids = terms.map((t: any) => t.pid);
    expect(pids[0]).not.toBe(pids[1]);
    for (const t of terms) {
      process.kill(t.pid, 0);
      await page.evaluate(
        async (id) =>
          window.milo.invoke('terminal.input', {
            id,
            data: "Write-Output 'MILO_SPLIT_TERMINAL'\r",
          }),
        t.id,
      );
    }
    await tabAction(page, 'Terminal 2', 'Move to Other Pane');
    for (const pid of pids) process.kill(pid, 0);
    await page.screenshot({ path: `${evidence}/split-terminals.png` });
    await page.getByRole('button', { name: 'Close Terminal 2', exact: true }).click();
    await page.getByRole('button', { name: 'Keep terminal', exact: true }).click();
    process.kill(pids[1], 0);
    await page.getByRole('button', { name: 'Close Terminal 2', exact: true }).click();
    await page.getByRole('button', { name: 'Close terminal', exact: true }).click();
    await expect
      .poll(() => {
        try {
          process.kill(pids[1], 0);
          return true;
        } catch {
          return false;
        }
      })
      .toBe(false);
    await page.getByRole('button', { name: 'More tool actions', exact: true }).click();await page.getByRole('menuitem', { name: 'Reopen closed tab', exact: true }).click();
    expect(await app.evaluate(() => (globalThis as any).dailyTerminals.length)).toBe(2);
    await page.getByRole('tab', { name: /a.py/ }).click();
    await tabAction(page, 'a.py', 'Split Right');
    await page.getByRole('tab', { name: /a.py/ }).click();
    const retainedEditor = page.locator('.dock-pane-content.tool-editor').filter({
      has: page.locator('.dock-editor-actions [title="a.py"]'),
    });
    await expect(retainedEditor).toBeVisible();
    await expect(retainedEditor.locator('.monaco-editor')).toContainText('retained edit');
    await retainedEditor.getByRole('button', { name: 'Save', exact: true }).click();
    await expect
      .poll(async () => {
        const saved = await readFile(path.join(folder, 'a.py'), 'utf8');
        // Name what Milo shows when the save did not land.
        const shown = await page.locator('[role="alert"]:visible, [role="dialog"]:visible').allTextContents();
        return saved === 'print("retained edit")' ? 'saved' : `${saved} | shown: ${shown.join(' / ')}`;
      })
      .toBe('saved');
    await app.evaluate(() => {
      (globalThis as any).dailyConfirm = 0;
    });
    await page.getByRole('button', { name: 'Close b.ts', exact: true }).click();
    await expect(page.getByRole('tab', { name: /b.ts/ })).toBeVisible();
    await app.evaluate(() => {
      (globalThis as any).dailyConfirm = 1;
    });
    await nav.getByRole('button', { name: 'Browser', exact: true }).click();
    await tabAction(page, 'Browser', 'Move to Other Pane');
    await nav.getByRole('button', { name: 'Git', exact: true }).click();
    await tabAction(page, 'Git', 'Split Down');
    await nav.getByRole('button', { name: 'Browser', exact: true }).click();
    await page.getByRole('textbox', { name: 'Browser preview address', exact: true }).fill(url);
    await page.locator('.browser-panel:visible').getByLabel('Browser preview address').press('Enter');
    await expect(page.locator('.dock-workspace').getByLabel('Browser preview address')).toHaveValue(new RegExp(url.replace(/[.?/]/g, '\\$&')));
    await expect(page.locator('.dock-git:visible')).toContainText('changed / untracked');
    await expect
      .poll(() =>
        app.evaluate(({ webContents, BrowserWindow }, url) => {
          const wc = webContents.getAllWebContents().find((w) => w.getURL() === url);
          const view = BrowserWindow.getAllWindows()[0].contentView.children.find(
            (v) => (v as any).webContents?.id === wc?.id,
          );
          return !!wc && wc.getTitle() === 'Milo split fixture' && !!view?.getVisible();
        }, url),
      )
      .toBe(true);
    await captureWindow(app, `${evidence}/browser-git.png`);
    await page.getByRole('button', { name: 'Close Browser', exact: true }).click();
    await page.getByRole('button', { name: 'More tool actions', exact: true }).click();await page.getByRole('menuitem', { name: 'Reopen closed tab', exact: true }).click();
    await expect(
      page.getByRole('textbox', { name: 'Browser preview address', exact: true }),
    ).toHaveValue(url);
    await page.getByRole('button', { name: 'Maximize pane 1', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Restore panes', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Restore panes', exact: true }).click();
    await page.getByRole('button', { name: 'Restore chat and tools', exact: true }).click();
    const divider = page.getByRole('separator', {
      name: 'Resize chat and work tools',
      exact: true,
    });
    await divider.focus();
    await page.keyboard.press('ArrowRight');
    await dragDivider(page, divider, 20);
    await page.screenshot({ path: `${evidence}/chat-work.png` });
    const sidebar = page.getByRole('separator', { name: 'Resize sidebar', exact: true });
    await sidebar.focus();
    await page.keyboard.press('ArrowRight');
    await dragDivider(page, sidebar, 12);
    const sidebarWidth = Number(await sidebar.getAttribute('aria-valuenow'));
    await page.getByRole('button', { name: 'Close tools', exact: true }).click();
    process.kill(pids[0], 0);
    await page
      .getByLabel('Write a local note')
      .fill('Unsent draft survives layout and zoom changes');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    await openPage(page, 'Typography');
    await page.getByLabel('Interface font family').selectOption('Arial');
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontFamily))
      .toContain('Arial');
    await page.getByRole('button', { name: 'Milo home', exact: true }).click();
    await expect(page.getByLabel('Write a local note')).toHaveValue(
      'Unsent draft survives layout and zoom changes',
    );
    const zoomResults = [];
    for (const zoom of [0.8, 1, 1.25, 1.5]) {
      await page.evaluate(
        async (zoom) => window.milo.invoke('preferences.update', { zoomFactor: zoom }),
        zoom,
      );
      await expect
        .poll(() =>
          app.evaluate(({ BrowserWindow }) =>
            BrowserWindow.getAllWindows()[0].webContents.getZoomFactor(),
          ),
        )
        .toBe(zoom);
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      );
      await expect(
        page.getByRole('button', { name: 'Save local note', exact: true }),
      ).toBeInViewport({ ratio: 1 });
      zoomResults.push(
        await page.evaluate(() => ({
          width: innerWidth,
          height: innerHeight,
          dpr: devicePixelRatio,
          rootWidth: document.documentElement.scrollWidth,
        })),
      );
      const img = await app.evaluate(async ({ BrowserWindow }) =>
        (await BrowserWindow.getAllWindows()[0].webContents.capturePage())
          .toPNG()
          .toString('base64'),
      );
      await writeFile(`${evidence}/zoom-${zoom}.png`, Buffer.from(img, 'base64'));
    }
    await page.keyboard.press('Control+0');
    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0].webContents.getZoomFactor(),
        ),
      )
      .toBe(1);
    await page.keyboard.press('Control+=');
    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0].webContents.getZoomFactor(),
        ),
      )
      .toBe(1.05);
    await page.keyboard.press('Control+-');
    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0].webContents.getZoomFactor(),
        ),
      )
      .toBe(1);
    const previewZoom = await app.evaluate(
      ({ webContents }, url) =>
        webContents
          .getAllWebContents()
          .find((w) => w.getURL() === url)
          ?.getZoomFactor(),
      url,
    );
    expect(previewZoom).toBe(1);
    await page.evaluate(async () => window.milo.invoke('preferences.update', { zoomFactor: 1.25 }));
    const snapshot = await page.evaluate(async () => {
      const r = await window.milo.invoke('snapshot', undefined);
      return r.ok ? r.value : null;
    });
    expect(snapshot?.preferences.dockLayouts).toBeTruthy();
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await expect(page.getByLabel('Write a local note')).toHaveValue(
      'Unsent draft survives layout and zoom changes',
    );
    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0].webContents.getZoomFactor(),
        ),
      )
      .toBe(1.25);
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    const restored = await page.evaluate(async () => {
      const r = await window.milo.invoke('snapshot', undefined);
      return r.ok ? r.value : null;
    });
    expect(restored?.preferences.dockLayouts).toEqual(snapshot!.preferences.dockLayouts);
    expect(restored?.preferences.sidebarWidth).toBe(sidebarWidth);
    expect(JSON.stringify(restored?.preferences.typography)).toContain('Arial');
    await page.screenshot({ path: `${evidence}/restored-layout.png` });
    expect(errors).toEqual([]);
    await writeFile(
      `${evidence}/daily-verification.json`,
      JSON.stringify(
        {
          fullChatWidth: width,
          independentTerminals: 2,
          editorUriRetained: true,
          closingTerminalRequiredConfirmation: true,
          closedTerminalReopenedWithoutExecution: true,
          layoutRestored: true,
          dockingEdges: ['left', 'right', 'top', 'bottom'],
          centerGrouping: true,
          dockingUndo: true,
          terminalSurvivedDocking: true,
          unsavedEditorSurvivedDrag: true,
          realTabReordering: true,
          draftRestored: true,
          fontRestored: 'Arial',
          zoomRestored: 1.25,
          embeddedBrowserZoom: previewZoom,
          browserGitCapture: 'owned HWND PrintWindow capture; no desktop copying',
          zoomResults,
          rendererErrors: errors,
          inferenceRequests: 0,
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
async function tabAction(page: Page, name: string, action: string) {
  // Only the open tab shows its "…"; a right click opens the actions of every tab.
  await page
    .locator('.dock-tab')
    .filter({ has: page.locator(`[aria-label="Actions for ${name}"]`) })
    .getByRole('tab')
    .click({ button: 'right' });
  const dialog = page.getByRole('dialog', { name: `Tab actions: ${name}`, exact: true });
  await dialog.getByRole('button', { name: action, exact: true }).click();
}
async function dragDivider(page: Page, divider: import('@playwright/test').Locator, delta: number) {
  const b = await divider.boundingBox();
  if (!b) throw Error('Divider missing');
  const vertical = (await divider.getAttribute('aria-orientation')) === 'vertical';
  const before = await divider.getAttribute('aria-valuenow');
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    b.x + b.width / 2 + (vertical ? delta : 0),
    b.y + b.height / 2 + (vertical ? 0 : delta),
    { steps: 5 },
  );
  await page.mouse.up();
  await expect.poll(() => divider.getAttribute('aria-valuenow')).not.toBe(before);
}
export async function captureWindow(app: ElectronApplication, file: string) {
  const owned = await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    w.focus();
    return { handle: w.getNativeWindowHandle().readBigUInt64LE().toString(), pid: process.pid };
  });
  const result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      path.resolve('tests/support/captureWindow.ps1'),
      '-WindowHandle',
      owned.handle,
      '-ExpectedProcessId',
      String(owned.pid),
      '-OutputFile',
      path.resolve(file),
    ],
    { windowsHide: true, encoding: 'utf8' },
  );
  if (result.status !== 0) throw Error(`Owned-window capture failed: ${result.stderr}`);
}

async function dragDock(
  page: Page,
  source: import('@playwright/test').Locator,
  targetName: string,
  screenshot?: string,
) {
  const box = await source.boundingBox();
  if (!box) throw Error('Missing draggable tab');
  const match = targetName.match(/Dock (center|left|right|top|bottom) in pane (\d+)/)!;
  const edge = match[1],
    pane = Number(match[2]) - 1;
  const canvas = await page.locator('.dock-canvas').boundingBox();
  const header = await page
    .getByRole('tablist', { name: `Tool pane ${pane + 1}`, exact: true })
    .boundingBox();
  if (!canvas || !header) throw Error('Missing dock geometry');
  // Use the original group geometry; the preview itself intentionally moves it.
  const r = await page.evaluate(async (pane) => {
    const s = await window.milo.invoke('snapshot', undefined);
    if (!s.ok) throw Error(s.error);
    const layout = Object.values(s.value.preferences.dockLayouts || {})[0];
    return layout.panes[pane].id;
  }, pane);
  // Current pane's visible active content supplies its bottom edge.
  const content = await page.locator('.dock-pane-content:visible').evaluateAll((els, id) => {
    const el = els.find((e) => {
      const rect = e.getBoundingClientRect();
      return (
        rect.width > 0 &&
        Math.abs(rect.x - (id as any).x) < 5 &&
        Math.abs(rect.y - ((id as any).y + 42)) < 5
      );
    });
    return el?.getBoundingClientRect().toJSON();
  }, header);
  const height = content ? content.y + content.height - header.y : canvas.height;
  const x =
    edge === 'left'
      ? header.x + 15
      : edge === 'right'
        ? header.x + header.width - 15
        : header.x + header.width / 2;
  const y =
    edge === 'top'
      ? header.y + 50
      : edge === 'bottom'
        ? header.y + height - 15
        : header.y + 42 + (height - 42) / 2;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 12 });
  await expect(page.locator('.dock-live-preview')).toHaveCount(1);
  await expect(page.locator('.dock-drop-layer,.dock-drop-zone')).toHaveCount(0);
  if (screenshot) await page.screenshot({ path: screenshot });
  await page.mouse.up();
  await expect(page.locator('.dock-live-preview')).toHaveCount(0);
}
