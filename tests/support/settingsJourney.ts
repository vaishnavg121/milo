import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openPage } from './ui';
export async function settingsShellJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  evidence: string,
) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo063-settings-'));
  await mkdir(evidence, { recursive: true });
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const nav = page.getByRole('navigation', { name: 'Settings sections', exact: true });
    await expect(nav.getByRole('button')).toHaveCount(10);
    await expect(
      page.getByRole('navigation', { name: 'Main navigation', exact: true }),
    ).toBeVisible();
    const first = await nav.getByRole('button').first().boundingBox(),
      last = await nav.getByRole('button').last().boundingBox();
    expect(last!.y).toBeGreaterThan(first!.y + 100);
    await page.getByLabel('Find a Setting', { exact: true }).fill('accent');
    await page.getByRole('button', { name: /Accent colors Appearance/ }).click();
    await expect(page.getByLabel('Primary accent color')).toBeFocused();
    await expect(nav.getByRole('button', { name: 'Appearance', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByLabel('Find a Setting', { exact: true }).fill('no-such-setting');
    await expect(page.getByLabel('Settings search results')).toContainText('No matching settings');
    await page.getByLabel('Find a Setting', { exact: true }).fill('');
    await page.screenshot({ path: `${evidence}/navigation.png` });
    await nav.getByRole('button', { name: 'Workspace', exact: true }).click();
    await page.getByRole('button', { name: 'Milo home', exact: true }).click();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(nav.getByRole('button', { name: 'Workspace', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(
      page
        .getByRole('navigation', { name: 'Settings sections' })
        .getByRole('button', { name: 'Workspace', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.unmaximize();
      w.setContentSize(900, 640);
    });
    await page.evaluate(async () => {
      await window.milo.invoke('preferences.update', { zoomFactor: 1.5 });
    });
    await expect(page.getByLabel('Settings section', { exact: true })).toBeInViewport({ ratio: 1 });
    await page.getByLabel('Settings section', { exact: true }).selectOption('general');
    await page.screenshot({ path: `${evidence}/narrow-navigation.png` });
    await writeFile(
      `${evidence}/shell.json`,
      JSON.stringify(
        {
          verticalNavigation: true,
          registeredSearch: true,
          lastSectionRestored: true,
          narrowNavigation: true,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
}

export async function settingsEverydayJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  evidence: string,
) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo063-everyday-'));
  await mkdir(evidence, { recursive: true });
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await openPage(page, 'Conversation behavior');
    await page.getByRole('switch', { name: 'Send with Enter', exact: true }).uncheck();
    await openPage(page, 'Interface');
    await page.getByLabel('Interface font', { exact: true }).selectOption('arial');
    await page.getByLabel('Application zoom', { exact: true }).selectOption('1.25');
    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0].webContents.getZoomFactor(),
        ),
      )
      .toBe(1.25);
    await openPage(page, 'Keyboard Shortcuts');
    await page.getByLabel('Search keyboard shortcuts').fill('zoom');
    await expect(page.locator('.shortcuts-list>div')).toHaveCount(3);
    await page.screenshot({ path: `${evidence}/general.png` });
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    await page.getByRole('button', { name: 'Forest palette', exact: true }).click();
    await openPage(page, 'Your own colours');
    await page.getByRole('button', { name: 'Triple', exact: true }).click();
    await page.getByLabel('Primary accent color').fill('#ccbbef');
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'custom');
    await openPage(page, 'Background and motion');
    await page.getByLabel('Background style').selectOption('mesh');
    await page.getByLabel('Ambient motion').selectOption('subtle');
    await page.getByLabel('Motion preference').selectOption('reduced');
    await expect(
      page.getByRole('status').filter({ hasText: 'Saved on this device' }),
    ).toBeVisible();
    await page.screenshot({ path: `${evidence}/appearance.png` });
    await page.getByRole('button', { name: 'Back to the list' }).click();
    await page.getByRole('button', { name: 'Reset theme', exact: true }).click();
    await page.getByRole('button', { name: 'Keep theme', exact: true }).click();
    await expect(page.getByLabel('Background style')).toHaveValue('mesh');
    await page.getByRole('button', { name: 'Reset theme', exact: true }).click();
    await page.getByRole('button', { name: 'Restore default theme', exact: true }).click();
    await expect(page.getByLabel('Background style')).toHaveValue('solid');
    await expect(page.getByRole('button', { name: 'Milo palette', exact: true })).toHaveAttribute('aria-pressed', 'true');
    const prefs = await page.evaluate(async () => {
      const r = await window.milo.invoke('snapshot', undefined);
      return r.ok ? r.value.preferences : null;
    });
    expect(prefs?.fontFamily).toBe('arial');
    expect(prefs?.sendWithEnter).toBe(false);
    expect(prefs?.zoomFactor).toBe(1.25);
    expect(prefs?.motion).toBe('reduced');
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    await expect(page.locator('html')).toHaveAttribute('data-background', 'solid');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Appearance', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('button', { name: 'General', exact: true }).click();
    await openPage(page, 'Conversation behavior');
    await expect(
      page.getByRole('switch', { name: 'Send with Enter', exact: true }),
    ).not.toBeChecked();
    await openPage(page, 'Interface');
    await expect(page.getByLabel('Interface font', { exact: true })).toHaveValue('arial');
    await expect(page.getByLabel('Application zoom', { exact: true })).toHaveValue('1.25');
    await writeFile(
      `${evidence}/everyday.json`,
      JSON.stringify(
        {
          fontPersisted: true,
          zoomPersisted: true,
          keyboardPreferencePersisted: true,
          themeResetConfirmed: true,
          resetOnlyTheme: true,
          customAccents: true,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
}

export async function settingsDataJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  evidence: string,
) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo063-data-'));
  await mkdir(evidence, { recursive: true });
  let app = await launch(data);
  try {
    let page = await app.firstWindow();
    await app.evaluate(({ shell }) => {
      (globalThis as any).openedSettingsFolders = [];
      shell.openPath = async (p) => {
        (globalThis as any).openedSettingsFolders.push(p);
        return '';
      };
    });
    const initial = await page.evaluate(async () => {
      const r = await window.milo.invoke('snapshot', undefined);
      if (!r.ok) throw Error(r.error);
      const p = await window.milo.invoke('project.create', {
        name: 'Existing project',
        description: 'Retain this metadata',
      });
      const c = await window.milo.invoke('chat.create', { title: 'Existing conversation' });
      await window.milo.invoke('preferences.update', {
        dockLayouts: {
          fixture: {
            version: 1,
            direction: 'horizontal',
            ratio: 50,
            tabs: [
              { id: 'files', kind: 'files' },
              { id: 'terminal', kind: 'terminal' },
            ],
            closed: [],
            panes: [
              { id: 'a', tabs: ['files'], active: 'files' },
              { id: 'b', tabs: ['terminal'], active: 'terminal' },
            ],
          },
        },
        fontFamily: 'arial',
      });
      return { project: p.ok ? p.value : null, chat: c.ok ? c.value : null };
    });
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Workspace', exact: true }).click();
    await openPage(page, 'Editor');
    await page.getByLabel('Editor font size', { exact: true }).fill('18');
    await page.getByLabel('Editor font size', { exact: true }).press('Tab');
    await openPage(page, 'Terminal');
    await page.getByLabel('Terminal font size', { exact: true }).fill('16');
    await page.getByLabel('Terminal font size', { exact: true }).press('Tab');
    await openPage(page, 'Editor');
    await page.getByRole('switch', { name: 'Wrap editor lines', exact: true }).check();
    await page.getByLabel('Editor font size', { exact: true }).fill('99');
    await page.getByLabel('Editor font size', { exact: true }).press('Tab');
    await expect(page.getByRole('alert').filter({ hasText: 'Enter a whole number' })).toBeVisible();
    await page.getByRole('button', { name: 'General', exact: true }).click();
    await page.getByRole('button', { name: 'Workspace', exact: true }).click();
    await openPage(page, 'Editor');
    await expect(page.getByLabel('Editor font size', { exact: true })).toHaveValue('99');
    await page.getByLabel('Editor font size', { exact: true }).fill('18');
    await page.getByLabel('Editor font size', { exact: true }).press('Tab');
    await openPage(page, 'Panels and layout');
    await page.getByRole('button', { name: 'Reset saved workspace layout', exact: true }).click();
    await page.getByRole('button', { name: 'Keep layout', exact: true }).click();
    await page.getByRole('button', { name: 'Reset saved workspace layout', exact: true }).click();
    await page.getByRole('button', { name: 'Reset layout', exact: true }).click();
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const r = await window.milo.invoke('snapshot', undefined);
          return r.ok ? r.value.preferences.dockLayouts?.fixture.panes.length : 0;
        }),
      )
      .toBe(1);
    await page.screenshot({ path: `${evidence}/workspace.png` });
    await page.getByRole('button', { name: 'Data & Privacy', exact: true }).click();
    await openPage(page, 'Local data');
    await expect(page.locator('.data-directory')).toHaveText(data);
    await page.getByRole('button', { name: 'Copy path', exact: true }).click();
    expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(data);
    await page.getByRole('button', { name: 'Open data folder', exact: true }).click();
    await page.screenshot({ path: `${evidence}/privacy.png` });
    const unsafe = await page.evaluate(() =>
      window.milo.invoke('app.openFolder', { target: 'C:/secrets' } as any),
    );
    expect(unsafe.ok).toBe(false);
    await page.getByRole('button', { name: 'Advanced', exact: true }).click();
    await openPage(page, 'Diagnostics');
    await page.getByRole('button', { name: 'Open logs folder', exact: true }).click();
    await page.getByRole('button', { name: 'Copy diagnostic information', exact: true }).click();
    const copied = await app.evaluate(({ clipboard }) => clipboard.readText());
    expect(JSON.parse(copied).security.sandbox).toBe(true);
    expect(copied).not.toContain('Existing conversation');
    expect(copied).not.toContain('Existing project');
    expect(copied).not.toMatch(/password|Bearer|api_key/i);
    const opened = await app.evaluate(() => (globalThis as any).openedSettingsFolders);
    expect(opened).toEqual([data, path.join(data, 'logs')]);
    await page.locator('.application-events summary').click();
    await page.screenshot({ path: `${evidence}/advanced.png` });
    await app.close();
    app = await launch(data);
    page = await app.firstWindow();
    const snapshot = await page.evaluate(async () => {
      const r = await window.milo.invoke('snapshot', undefined);
      return r.ok ? r.value : null;
    });
    expect(snapshot?.chats.some((c) => c.id === initial.chat?.id)).toBe(true);
    expect(snapshot?.projects.some((p) => p.id === initial.project?.id)).toBe(true);
    expect(snapshot?.preferences.fontFamily).toBe('arial');
    expect(snapshot?.preferences.workspaceTools).toEqual({
      editorFontSize: 18,
      terminalFontSize: 16,
      wordWrap: true,
    });
    expect(snapshot?.preferences.dockLayouts?.fixture.tabs).toHaveLength(2);
    await writeFile(
      `${evidence}/data-workspace.json`,
      JSON.stringify(
        {
          workspacePreferencesPersisted: true,
          invalidInputRetained: true,
          layoutResetConservesTabs: true,
          foldersValidated: true,
          copiedDiagnosticsExcludeConversations: true,
          existingChatsProjectsPreserved: true,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
}

export async function settingsLiveResetJourney(
  launch: (data: string) => Promise<ElectronApplication>,
) {
  const root = await mkdtemp(path.join(tmpdir(), 'milo063-reset-live-'));
  await writeFile(path.join(root, 'test.ts'), 'let keep = 1;');
  const app = await launch(path.join(root, 'data'));
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ dialog, ipcMain }, root) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [root] });
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
      const old = (ipcMain as any)._invokeHandlers.get('milo:invoke');
      ipcMain.removeHandler('milo:invoke');
      ipcMain.handle('milo:invoke', async (e, op, input) => {
        const r = await old(e, op, input);
        if (op === 'terminal.start' && r.ok) (globalThis as any).resetTerminal = r.value;
        return r;
      });
    }, root);
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    await page.getByRole('button', { name: 'Open Folder', exact: true }).click();
    await page.getByRole('treeitem', { name: 'test.ts', exact: true }).click();
    await page.getByRole('textbox', { name: 'Source code editor', exact: true }).focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('let keep = "unsaved";');
    const uri = await page
      .locator('.dock-pane-content .monaco-editor:visible')
      .getAttribute('data-uri');
    await page
      .getByRole('navigation', { name: 'Work tools', exact: true })
      .getByRole('button', { name: 'Terminal', exact: true })
      .click();
    await page.getByRole('button', { name: 'Start PowerShell', exact: true }).click();
    const terminal = await app.evaluate(() => (globalThis as any).resetTerminal);
    await page.getByRole('button', { name: 'Actions for Terminal', exact: true }).click();
    await page.getByRole('button', { name: 'Split Right', exact: true }).click();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Workspace', exact: true }).click();
    await openPage(page, 'Panels and layout');
    await page.getByRole('button', { name: 'Reset saved workspace layout', exact: true }).click();
    await page.getByRole('button', { name: 'Reset layout', exact: true }).click();
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const r = await window.milo.invoke('snapshot', undefined);
          return r.ok ? Object.values(r.value.preferences.dockLayouts || {})[0]?.panes.length : 0;
        }),
      )
      .toBe(1);
    process.kill(terminal.pid, 0);
    await page.getByRole('button', { name: 'Milo home', exact: true }).click();
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    await page.getByRole('tab', { name: /test.ts/ }).click();
    await expect(page.locator('.dock-pane-content .monaco-editor:visible')).toContainText(
      'unsaved',
    );
    await expect(page.locator('.dock-pane-content .monaco-editor:visible')).toHaveAttribute(
      'data-uri',
      uri!,
    );
    process.kill(terminal.pid, 0);
  } finally {
    await app
      .evaluate(({ dialog }) => {
        dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
      })
      .catch(() => {});
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
}

export async function settingsVisualJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  evidence: string,
) {
  const data = await mkdtemp(path.join(tmpdir(), 'milo063-visual-'));
  await mkdir(evidence, { recursive: true });
  const app = await launch(data);
  try {
    const page = await app.firstWindow();
    const errors: string[] = [];
    page.on('pageerror', (e) => {
      if (!e.message.includes('ResizeObserver loop')) errors.push(e.message);
    });
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const sections = [
      ['general', 'General'],
      ['appearance', 'Appearance'],
      ['models', 'AI & Agents'],
      ['accounts', 'Account Management'],
      ['usage', 'Usage & Limits'],
      ['workspace', 'Workspace'],
      ['privacy', 'Data & Privacy'],
      ['advanced', 'Advanced'],
      ['about', 'About & Legal'],
    ];
    const facts = [];
    for (const width of [1500, 900]) {
      await app.evaluate(({ BrowserWindow }, width) => {
        const w = BrowserWindow.getAllWindows()[0];
        w.unmaximize();
        w.setContentSize(width, 850);
      }, width);
      for (const zoom of [0.8, 1, 1.25, 1.5]) {
        await page.evaluate(async (zoom) => {
          const r = await window.milo.invoke('preferences.update', { zoomFactor: zoom });
          if (!r.ok) throw Error(r.error);
        }, zoom);
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(Math.round(width / zoom));
        await page.evaluate(
          () =>
            new Promise<void>((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
            ),
        );
        for (const [id, label] of sections) {
          const mobile = page.getByLabel('Settings section', { exact: true });
          if (await mobile.isVisible()) await mobile.selectOption(id);
          else
            await page
              .getByRole('navigation', { name: 'Settings sections' })
              .getByRole('button', { name: label, exact: true })
              .click();
          await page.locator('.settings-content').evaluate((e) => {
            e.scrollTop = 0;
          });
          await expect(page.locator('.settings-content')).toBeVisible();
          const metrics = await page.evaluate(() => {
            const content = document.querySelector('.settings-content')!;
            return {
              width: innerWidth,
              height: innerHeight,
              root: document.documentElement.scrollWidth,
              contentWidth: content.clientWidth,
              contentScrollWidth: content.scrollWidth,
            };
          });
          expect(metrics.root).toBeLessThanOrEqual(metrics.width + 1);
          expect(metrics.contentScrollWidth).toBeLessThanOrEqual(metrics.contentWidth + 2);
          facts.push({ windowWidth: width, zoom, section: id, ...metrics });
          if ((width === 1500 && zoom === 1) || (width === 900 && zoom === 1.5)) {
            const shot = await app.evaluate(async ({ BrowserWindow }) =>
              (await BrowserWindow.getAllWindows()[0].webContents.capturePage())
                .toPNG()
                .toString('base64'),
            );
            await writeFile(
              `${evidence}/${id}${width === 900 ? '-narrow' : ''}.png`,
              Buffer.from(shot, 'base64'),
            );
          }
        }
      }
    }
    await page.evaluate(async () => {
      await window.milo.invoke('preferences.update', { zoomFactor: 1, motion: 'reduced' });
    });
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setContentSize(1500, 850),
    );
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(1500);
    const mobile = page.getByLabel('Settings section', { exact: true });
    if (await mobile.isVisible()) await mobile.selectOption('appearance');
    else await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    await page.getByRole('button', { name: 'Light', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.locator('.settings-content').evaluate((e) => (e.scrollTop = 0));
    const shot = await app.evaluate(async ({ BrowserWindow }) =>
      (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'),
    );
    await writeFile(`${evidence}/appearance-light.png`, Buffer.from(shot, 'base64'));
    // Every registered result resolves to a visible control or a focusable group.
    const registry = await import('../../src/renderer/src/settingsRegistry');
    for (const entry of registry.settingsRegistry) {
      await page.getByLabel('Find a Setting', { exact: true }).fill(entry.label);
      await page
        .getByLabel('Settings search results')
        .getByRole('button')
        .filter({ has: page.getByText(entry.label, { exact: true }) })
        .click();
      await expect(page.locator('.settings-content').locator(entry.selector).first()).toBeVisible();
      // The target takes the focus two frames later; typing before that would land in it.
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
    }
    expect(errors).toEqual([]);
    await writeFile(
      `${evidence}/visual-matrix.json`,
      JSON.stringify(
        {
          facts,
          registeredSettings: registry.settingsRegistry.length,
          rendererErrors: errors,
          reducedMotion: true,
          lightTheme: true,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true, maxRetries: 5 });
  }
}
