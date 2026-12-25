// v0.10.5 Gates D–E: fonts verified by what Chromium actually rendered (CSS.getPlatformFontsForNode),
// not by CSS values: genuine Comic Sans MS (system file), bundled open-license fonts, independent
// Main Chat / Side Chat / code / editor / terminal fonts, weights, a missing font's real fallback,
// the font library (filters, search, apply, live download from Fontsource when online), Monaco and the
// terminal, layout with four kinds of font, and persistence across a restart.
import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { existsSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { openPage } from '../support/ui';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const out = 'artifacts/v0.10.5-verification/fonts';
const comicInstalled = existsSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'Fonts', 'comic.ttf'));

/** The platform fonts Chromium used to draw the text inside the first element matching `selector`. */
async function rendered(page: Page, selector: string) {
  return Promise.race([renderedNow(page, selector), new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`CDP font query timed out for ${selector}`)), 15000))]);
}
async function renderedNow(page: Page, selector: string) {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
    if (!nodeId) throw new Error(`No element for ${selector}`);
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    return fonts as { familyName: string; postScriptName: string; isCustomFont: boolean; glyphCount: number }[];
  } finally {
    await cdp.detach().catch(() => {});
  }
}
/** The font that drew most glyphs. */
const main = (fonts: Awaited<ReturnType<typeof rendered>>) => [...fonts].sort((a, b) => b.glyphCount - a.glyphCount)[0];

const capture = async (app: ElectronApplication, name: string) => {
  const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'));
  await writeFile(`${out}/${name}.png`, Buffer.from(png, 'base64'));
};

test('fonts render for real: Comic Sans MS, bundled and downloaded fonts, six independent categories, weights, fallback, editor, terminal, restart', async () => {
  test.setTimeout(420000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-0105-fonts-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'app.py'), 'def total(items):\n    return sum(i for i in items if i != 0)  # => ligature check\n');
  execFileSync('git', ['-C', project, 'init', '-q', '-b', 'main']);
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const launch = async () => {
    const app = await electron.launch({ args: ['.'], env });
    const page = await app.firstWindow();
    await app.evaluate(({ dialog, BrowserWindow }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      // Closing with a running shell asks first (Close Milo); the test answers it.
      dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as any;
      const w = BrowserWindow.getAllWindows()[0];
      w.unmaximize();
      w.setContentSize(1440, 900);
    }, project);
    return { app, page };
  };
  let { app, page } = await launch();
  const openTypography = async () => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: 'Appearance', exact: true }).click();
    await openPage(page, 'Typography');
    const group = page.locator('#typography');
    await group.scrollIntoViewIfNeeded();
    return group;
  };
  try {
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    const group = await openTypography();
    await expect(group.getByLabel('Interface font family')).toBeVisible();

    // 1. Genuine Comic Sans MS: the Microsoft font files on this computer, drawn as the system font.
    if (comicInstalled) {
      await expect(group.getByRole('note', { name: 'Comic Sans MS check' })).toContainText(/genuine Microsoft font file/, { timeout: 15000 });
      await group.getByRole('button', { name: 'Use Comic Sans MS', exact: true }).click();
      await expect.poll(async () => main(await rendered(page, '.settings-categories button'))?.familyName, { timeout: 15000 }).toBe('Comic Sans MS');
      const ui = main(await rendered(page, '.settings-categories button'));
      expect(ui.isCustomFont).toBe(false); // the installed Windows font, not a web font
      expect(ui.postScriptName).toBe('ComicSansMS');
      expect(main(await rendered(page, '.typography-preview .preview-chat')).familyName).toBe('Comic Sans MS');
      // Bold really draws Comic Sans MS Bold.
      await group.getByLabel('Conversation font weight').selectOption('700');
      await expect.poll(async () => main(await rendered(page, '.typography-preview .preview-chat'))?.postScriptName, { timeout: 10000 }).toBe('ComicSansMS-Bold');
      await group.getByLabel('Conversation font weight').selectOption('400');
      await group.locator('.typography-preview').scrollIntoViewIfNeeded();
      await capture(app, '01-comic-sans-genuine');
    }

    // 2. Independent categories, each verified by the font that drew it.
    await group.getByLabel('Side Chat font family').selectOption('Source Serif 4'); // bundled serif
    await group.getByLabel('Code font family').selectOption('JetBrains Mono'); // bundled mono
    await group.getByLabel('Editor font family').selectOption('Consolas'); // system mono, editor only
    await group.getByLabel('Terminal font family').selectOption('Courier New');
    const expectFont = async (selector: string, family: string, custom: boolean) => {
      await expect.poll(async () => main(await rendered(page, selector))?.familyName, { timeout: 15000, message: selector }).toBe(family);
      expect(main(await rendered(page, selector)).isCustomFont).toBe(custom);
    };
    await expectFont('.typography-preview .preview-side-chat', 'Source Serif 4', true);
    await expectFont('.typography-preview .preview-code', 'JetBrains Mono', true);
    await expectFont('.typography-preview .preview-editor', 'Consolas', false);
    await expectFont('.typography-preview .preview-terminal', 'Courier New', false);
    if (comicInstalled) await expectFont('.typography-preview .preview-chat', 'Comic Sans MS', false);
    await capture(app, '02-independent-categories');

    // 3. A family that is not available: the status says so and the real fallback draws the text.
    const prefs = await page.evaluate(async () => (await (window as any).milo.invoke('snapshot', undefined)).value.preferences.typography);
    await page.evaluate(async (t) => (window as any).milo.invoke('preferences.update', { typography: { ...t, chat: 'Not A Real Font Family' } }), prefs);
    await page.reload();
    await openTypography();
    await expect(group.locator('.font-status.is-missing').first()).toContainText('Not A Real Font Family is unavailable', { timeout: 15000 });
    // The stack's next family (Segoe UI Variable, reported by Windows as Segoe UI) draws it.
    await expect.poll(async () => main(await rendered(page, '.typography-preview .preview-chat'))?.familyName, { timeout: 15000 }).toMatch(/^Segoe UI/);
    await page.evaluate(async (t) => (window as any).milo.invoke('preferences.update', { typography: t }), prefs);
    await page.reload();
    await openTypography();

    // 4. The font library: filters, search, sources, live previews; apply a bundled font.
    const library = page.getByRole('region', { name: 'Font library' });
    await library.scrollIntoViewIfNeeded();
    await expect(library.getByRole('status')).toContainText(/\d+ fonts/, { timeout: 20000 });
    await library.getByRole('group', { name: 'Font categories' }).getByRole('button', { name: 'Monospace', exact: true }).click();
    await expect(library.getByRole('list', { name: 'Fonts' }).getByRole('listitem', { name: 'JetBrains Mono' })).toContainText('Bundled with Milo');
    await library.getByRole('group', { name: 'Font categories' }).getByRole('button', { name: 'All', exact: true }).click();
    await library.getByLabel('Search the font library').fill('Comic Neue');
    const neue = library.getByRole('listitem', { name: 'Comic Neue', exact: true });
    await expect(neue).toContainText('Bundled with Milo');
    await expect(neue).toContainText('OFL-1.1');
    await expectFont('.font-item[aria-label="Comic Neue"] .font-sample', 'Comic Neue', true);
    await capture(app, '03-font-library-comic-neue');
    await library.getByLabel('Search the font library').fill('Inter');
    await library.getByRole('listitem', { name: 'Inter', exact: true }).getByLabel('Apply Inter to').selectOption('ui');
    await expect.poll(async () => main(await rendered(page, '.settings-categories button'))?.familyName, { timeout: 15000 }).toBe('Inter');

    // 5. Live, when Fontsource is reachable: a catalog preview, then a real download applied to Main Chat.
    const catalog = await page.evaluate(async () => (await (window as any).milo.invoke('fonts.catalog', undefined)).value);
    if (catalog.fonts.length > 1000) {
      await library.getByLabel('Search the font library').fill('Patrick Hand');
      const item = library.getByRole('listitem', { name: 'Patrick Hand', exact: true });
      await expect(item).toContainText('Available for download');
      await expect.poll(async () => main(await rendered(page, '.font-item[aria-label="Patrick Hand"] .font-sample'))?.familyName, { timeout: 30000 }).toBe('Patrick Hand');
      // Drawn by the preview web font (Patrick Hand is not installed on Windows), reported by its own name.
      expect(main(await rendered(page, '.font-item[aria-label="Patrick Hand"] .font-sample')).isCustomFont).toBe(true);
      await item.getByRole('button', { name: 'Download Patrick Hand' }).click();
      await expect(item).toContainText('Downloaded', { timeout: 60000 });
      await item.getByLabel('Apply Patrick Hand to').selectOption('chat');
      await expectFont('.typography-preview .preview-chat', 'Patrick Hand', true);
      await capture(app, '04-downloaded-patrick-hand');
      const lib = await page.evaluate(async () => (await (window as any).milo.invoke('fonts.library', undefined)).value);
      const ph = lib.local.find((f: any) => f.id === 'patrick-hand');
      expect(ph.license).toBe('OFL-1.1');
      expect(ph.licenseFile).toBe('LICENSE');
      expect(existsSync(path.join(root, 'data', 'fonts', 'patrick-hand', 'LICENSE'))).toBe(true);
    } else test.info().annotations.push({ type: 'skip-live', description: `Fontsource unreachable: ${catalog.error}` });

    // 6. Layout with four kinds of interface font: no sideways scrolling, nothing clipped in Settings.
    for (const family of ['Comic Sans MS', 'Inter', 'Source Serif 4', 'JetBrains Mono']) {
      if (family === 'Comic Sans MS' && !comicInstalled) continue;
      await group.getByLabel('Interface font family').selectOption(family);
      await expect.poll(async () => main(await rendered(page, '.settings-categories button'))?.familyName, { timeout: 15000 }).toBe(family);
      const overflow = await page.evaluate(() => {
        const c = document.querySelector<HTMLElement>('.settings-content')!;
        const clipped = [...c.querySelectorAll<HTMLElement>('button, select, input')].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width && (r.right > c.getBoundingClientRect().right + 1 || el.scrollWidth > el.clientWidth + 24);
        }).length;
        const cr = c.getBoundingClientRect();
        const wide = [...c.querySelectorAll<HTMLElement>('*')].filter((el) => { return el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'visible' && el.clientWidth > 0; }).slice(-6).map((el) => `${el.tagName}.${String(el.className).slice(0, 40)} ${el.scrollWidth}/${el.clientWidth} ${(el.textContent || '').slice(0, 50)}`);
        const sideways = c.scrollWidth > c.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1;
        return { sideways, clipped, ...(sideways ? { wide, content: [c.scrollWidth, c.clientWidth, Math.round(cr.right)], doc: [document.documentElement.scrollWidth, innerWidth] } : {}) };
      });
      expect(overflow, family).toEqual({ sideways: false, clipped: 0 });
      await group.scrollIntoViewIfNeeded();
      await capture(app, `05-layout-${family.replace(/\s+/g, '-').toLowerCase()}`);
    }
    if (comicInstalled) await group.getByLabel('Interface font family').selectOption('Comic Sans MS');

    // 7. Monaco and the terminal use their own fonts.
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: /New chat/ }).click();
    await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await picker.getByRole('button', { name: 'Codex', exact: true }).click();
    const option = picker.getByRole('option', { name: /Stub Model/ }).first();
    const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true }).first();
    for (let i = 0; i < 60 && !(await option.isVisible().catch(() => false)); i++) {
      if (!(await picker.isVisible().catch(() => false)) && (await chip.isVisible().catch(() => false))) await chip.click();
      await page.waitForTimeout(500);
    }
    await option.click({ timeout: 60000 });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.locator('.chat-view').getByRole('button', { name: 'Work', exact: true }).click();
    // Open app.py the way you would: Workspace Hub → Git → the changed file.
    await page.getByRole('button', { name: 'Workspace hub', exact: true }).click();
    const hubPop = page.getByRole('dialog', { name: 'Workspace Hub' });
    await hubPop.getByRole('tab', { name: 'Git' }).click();
    await hubPop.getByLabel('Changed files').getByRole('button', { name: /app.py/ }).first().click();
    await expect(page.locator('.monaco-editor .view-line').first()).toBeVisible({ timeout: 20000 });
    await expectFont('.monaco-editor .view-line span span', 'Consolas', false);
    const ligatures = await page.evaluate(() => getComputedStyle(document.querySelector('.monaco-editor .view-lines')!).fontFeatureSettings + '|' + getComputedStyle(document.querySelector('.monaco-editor .view-lines')!).fontVariantLigatures);
    expect(ligatures).not.toMatch(/liga" 0|none/);
    await page.getByRole('button', { name: 'Workspace hub', exact: true }).click();
    await page.getByRole('dialog', { name: 'Workspace Hub' }).getByRole('tab', { name: 'Workspace' }).click();
    await page.getByRole('dialog', { name: 'Workspace Hub' }).getByRole('button', { name: 'Terminal', exact: true }).click({ timeout: 20000 });
    // A shell starts only when you ask for it.
    await page.getByRole('button', { name: 'Start PowerShell', exact: true }).click({ timeout: 20000 });
    await expect(page.locator('.xterm-rows').first()).toBeVisible({ timeout: 20000 });
    await expect.poll(async () => (await page.locator('.xterm-rows').first().innerText()).trim().length, { timeout: 20000 }).toBeGreaterThan(0);
    await expectFont('.xterm-rows > div:first-child span', 'Courier New', false);
    await capture(app, '06-editor-and-terminal-fonts');

    // 8. Restart: every choice comes back and still renders.
    await app.close();
    ({ app, page } = await launch());
    await openTypography();
    if (comicInstalled) await expectFont('.settings-categories button', 'Comic Sans MS', false);
    await expectFont('.typography-preview .preview-side-chat', 'Source Serif 4', true);
    await expectFont('.typography-preview .preview-code', 'JetBrains Mono', true);
    await expectFont('.typography-preview .preview-terminal', 'Courier New', false);
    const after = await page.evaluate(async () => (await (window as any).milo.invoke('snapshot', undefined)).value.preferences.typography);
    expect(after.sideChat).toBe('Source Serif 4');
    expect(after.editor).toBe('Consolas');
    expect(after.recent.length).toBeGreaterThan(2);
    await capture(app, '07-after-restart');
  } finally {
    await app.close();
  }
});
