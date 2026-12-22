// Route-driven Settings layout audit (v0.10.4). Visits every Settings section from the real route
// registry and every subsection inside it, captures screenshots, and measures layout defects in the
// rendered page: overflow, stretched or tall buttons, buttons touching card edges, uneven button
// gaps, misaligned group edges, card padding variants, clipped text, unreachable last controls and
// nested scrollbars. Writes a coverage manifest. STUB CLIs; disposable profile.
//
// MILO_SETTINGS_AUDIT_OUT=artifacts/v0.10.4-verification/<stage>  (default .../settings-after)
// MILO_SETTINGS_AUDIT_STRICT=1 fails on any geometry defect (used once the layout system is in place).
import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const out = process.env.MILO_SETTINGS_AUDIT_OUT || 'artifacts/v0.10.4-verification/settings-after';
const strict = process.env.MILO_SETTINGS_AUDIT_STRICT === '1';

/** The section ids and labels exactly as the app registers them. */
function registry() {
  const src = readFileSync('src/renderer/src/settingsRegistry.ts', 'utf8');
  const block = src.match(/settingsSections = \[([\s\S]*?)\] as const/)![1];
  return [...block.matchAll(/\['([\w-]+)',\s*'([^']+)'\]/g)].map((m) => ({ id: m[1], label: m[2] }));
}

export type Defect = { section: string; kind: string; detail: string };

/** Geometry measured in the rendered Settings page (nothing inferred from source). */
export function measureSettings(page: Page, section: string) {
  return page.evaluate((section) => {
    const content = document.querySelector<HTMLElement>('.settings-content')!;
    const defects: { section: string; kind: string; detail: string }[] = [];
    const add = (kind: string, detail: string) => defects.push({ section, kind, detail: detail.replace(/\s+/g, ' ').trim().slice(0, 160) });
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect();
      const v = typeof (el as any).checkVisibility === 'function' ? (el as any).checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }) : true;
      return v && r.width > 0 && r.height > 0 && !el.closest('[hidden]');
    };
    const label = (el: Element) => ((el.getAttribute('aria-label') || (el as HTMLElement).innerText || el.className || el.tagName) + '').trim().replace(/\s+/g, ' ').slice(0, 50);
    const panel = content.querySelector<HTMLElement>(':scope > div:not([hidden])') || content;
    // Bordered boxes only (the Jev Playground is a separated region inside its card, not a box).
    const cardSel = '.control-card, .connection-card, .settings-card, .studio-group, .provider-connect';
    // 1. Horizontal overflow of the page or any scroll container in it.
    if (content.scrollWidth > content.clientWidth + 1) {
      // Name the widest element that sticks out, so the cause is visible in the report.
      const right = content.getBoundingClientRect().right;
      const culprits = Array.from(panel.querySelectorAll<HTMLElement>('*')).filter((e) => e.getBoundingClientRect().right > right + 1 && e.getBoundingClientRect().width > 0);
      const worst = culprits.sort((a, b) => a.getBoundingClientRect().width - b.getBoundingClientRect().width)[0];
      add('horizontal overflow', `settings content ${content.scrollWidth} > ${content.clientWidth}: ${worst ? `${worst.tagName.toLowerCase()}.${String(worst.className).split(' ')[0]} "${label(worst)}"` : '?'}`);
    }
    for (const el of Array.from(panel.querySelectorAll<HTMLElement>('*'))) {
      if (!shown(el)) continue;
      const s = getComputedStyle(el);
      if (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 2 && !el.matches('pre, pre *, code, .jev-raw, .perf-table-wrap, textarea, .install-command'))
        add('horizontal overflow', label(el));
      // 9. Nested vertical scrolling inside the Settings scroller (bounded code/json/tables are fine).
      if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 2 && el.clientHeight > 120 && !el.matches('pre, textarea, .jev-raw, .jev-raw *, .quick-model-list, select, [role=listbox], .settings-search-results'))
        add('nested scroll area', `${label(el)} (${el.clientHeight}px tall)`);
    }
    const contentBox = content.getBoundingClientRect();
    const buttons = Array.from(panel.querySelectorAll<HTMLElement>('button, a.button, [role=button]')).filter(shown);
    for (const b of buttons) {
      const r = b.getBoundingClientRect();
      const text = label(b);
      // 2. Stretched across its container.
      const parent = b.parentElement!.getBoundingClientRect();
      if (r.width > 320 && r.width > parent.width * 0.6 && !b.matches('.settings-categories *, summary, [role=tab], .link-button, .quick-model-row *, .base-options *'))
        add('stretched button', `"${text}" ${Math.round(r.width)}px of ${Math.round(parent.width)}px`);
      // 3. Stretched vertically.
      const lh = parseFloat(getComputedStyle(b).fontSize) * 1.25;
      if (r.height > Math.max(48, lh * 2.6) && !b.matches('.base-options *, .theme-swatch, .settings-categories *, [role=radio], .studio-tile, [aria-label$=" palette"]'))
        add('tall button', `"${text}" ${Math.round(r.height)}px`);
      // 4. Touching or crossing its card's padding edge.
      // The nearest box that is actually drawn (a flattened panel without a border is not a box).
      let card = b.closest(cardSel);
      while (card && parseFloat(getComputedStyle(card).borderTopWidth) === 0) card = card.parentElement?.closest(cardSel) || null;
      if (card) {
        const c = card.getBoundingClientRect();
        const cs = getComputedStyle(card);
        const inset = Math.min(r.left - c.left - parseFloat(cs.borderLeftWidth), c.right - r.right - parseFloat(cs.borderRightWidth), c.bottom - r.bottom - parseFloat(cs.borderBottomWidth));
        if (inset < 8) add('button touches card edge', `"${text}" ${Math.round(inset)}px from the edge`);
      }
      // 5. Outside the visible content horizontally.
      if (r.right > contentBox.right + 1 || r.left < contentBox.left - 1) add('button outside content', `"${text}"`);
    }
    // 6. Gaps inside button rows: siblings on the same line.
    const rows = new Set<HTMLElement>();
    for (const b of buttons) if (b.parentElement) rows.add(b.parentElement);
    for (const row of rows) {
      const kids = Array.from(row.children).filter((k) => k.matches('button, a.button, [role=button]') && shown(k)) as HTMLElement[];
      if (kids.length < 2 || row.matches('[role=tablist], [role=radiogroup], .settings-categories, .base-options, nav, .segmented, [role=group][aria-label*="mode" i], [aria-label*="zoom" i]')) continue;
      // Only buttons that are next to each other in the row (a select or text between them is a different layout),
      // and not a destructive action deliberately pushed to the end of its row.
      const siblings = Array.from(row.children).filter((k) => shown(k)) as HTMLElement[];
      for (let i = 1; i < siblings.length; i++) {
        const left = siblings[i - 1];
        const right = siblings[i];
        if (!left.matches('button, a.button, [role=button]') || !right.matches('button, a.button, [role=button]')) continue;
        if (right.matches('[data-tone=destructive], .button-danger, .push-end')) continue;
        const a = left.getBoundingClientRect();
        const b = right.getBoundingClientRect();
        if (Math.abs(a.top - b.top) > 4) continue; // wrapped onto another line
        const gap = b.left - a.right;
        if (gap < 6 || gap > 20) add('uneven button gap', `${Math.round(gap)}px between buttons in ${label(row)}`);
      }
    }
    // 7. Top-level groups should share one left and right edge.
    const groups = Array.from(panel.children).filter(shown) as HTMLElement[];
    const lefts = new Set(groups.map((g) => Math.round(g.getBoundingClientRect().left)));
    const rights = new Set(groups.filter((g) => g.getBoundingClientRect().width > 200).map((g) => Math.round(g.getBoundingClientRect().right)));
    if (lefts.size > 1) add('misaligned groups', `left edges ${[...lefts].join(', ')}`);
    if (rights.size > 1) add('misaligned groups', `right edges ${[...rights].join(', ')}`);
    // 8. Clipped text (hard clipping; ellipsis is deliberate).
    for (const el of Array.from(panel.querySelectorAll<HTMLElement>('h1, h2, h3, label, p, button, strong, small, span'))) {
      if (!shown(el) || el.children.length > 2) continue;
      const s = getComputedStyle(el);
      if (el.scrollWidth > el.clientWidth + 2 && /(hidden|clip)/.test(s.overflowX) && s.textOverflow !== 'ellipsis') add('clipped text', label(el));
    }
    // Facts for consistency (reported, compared across sections).
    const cardPadding = [...new Set(Array.from(panel.querySelectorAll<HTMLElement>(cardSel)).filter(shown).map((c) => getComputedStyle(c).padding))];
    const headings = [...new Set(Array.from(panel.querySelectorAll<HTMLElement>('h2')).filter(shown).map((h) => `${getComputedStyle(h).fontSize}/${getComputedStyle(h).marginTop}`))];
    const subsections = Array.from(panel.querySelectorAll<HTMLElement>('h2, section[id], [id$="-management"]')).filter(shown).map((h) => (h.id ? `#${h.id}` : (h.textContent || '').trim()).slice(0, 60));
    return { defects, cardPadding, headings, subsections: [...new Set(subsections)], scrollHeight: content.scrollHeight, clientHeight: content.clientHeight };
  }, section);
}

/** Scroll to the very bottom and check the last control is fully visible inside the scroller. */
export function lastControlReachable(page: Page) {
  return page.evaluate(async () => {
    const content = document.querySelector<HTMLElement>('.settings-content')!;
    content.scrollTop = content.scrollHeight;
    await new Promise((r) => setTimeout(r, 150));
    // Reachable means: at full scroll, the end of the section is inside the scroller (with its bottom padding).
    const panel = content.querySelector<HTMLElement>(':scope > div:not([hidden])') || content;
    const atEnd = Math.abs(content.scrollHeight - content.clientHeight - content.scrollTop) <= 2;
    const r = panel.getBoundingClientRect();
    const c = content.getBoundingClientRect();
    return { ok: atEnd && r.bottom <= c.bottom + 1, detail: `section bottom ${Math.round(r.bottom)} vs scroller bottom ${Math.round(c.bottom)}${atEnd ? '' : ' (not at end)'}` };
  });
}

async function capture(app: ElectronApplication, page: Page, file: string) {
  const png = await app
    .evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'))
    .catch(() => null);
  if (png) await writeFile(file, Buffer.from(png, 'base64'));
  else await page.screenshot({ path: file });
}

export async function settingsAuditApp(name: string) {
  const root = await mkdtemp(path.join(tmpdir(), `milo-${name}-`));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'package.json'), JSON.stringify({ scripts: { test: 'node --test' } }));
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir, fakes.cursorDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    dialog.showMessageBox = (async () => ({ response: 0, checkboxChecked: false })) as any;
  }, project);
  await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
  return { app, page, project };
}

export async function windowSize(app: ElectronApplication, w: number, h: number) {
  await app.evaluate(({ BrowserWindow }, [w, h]) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.unmaximize();
    win.setContentSize(w, h);
  }, [w, h] as const);
  await new Promise((r) => setTimeout(r, 300));
}
export const zoomTo = async (app: ElectronApplication, z: number) => {
  await app.evaluate(({ BrowserWindow }, f) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(f), z);
  await new Promise((r) => setTimeout(r, 500));
};

test('Settings audit: every registered section and subsection, at standard, narrow and zoomed sizes', async () => {
  test.setTimeout(900000);
  await mkdir(out, { recursive: true });
  const { app, page } = await settingsAuditApp('settings-audit');
  const manifest: any = { at: new Date().toISOString(), out, routes: [], sizes: [] };
  const defects: Defect[] = [];
  try {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const nav = page.getByRole('navigation', { name: 'Settings sections' });
    const sections = registry();
    for (const [w, h, z, tag] of [[1440, 900, 1, 'std'], [1024, 768, 1, 'narrow'], [1280, 800, 1.25, 'zoom125'], [900, 850, 1.5, 'small150'], [1440, 900, 1, 'comic'], [1024, 768, 1.25, 'comic-narrow']] as const) {
      // Font-dependent layout: Comic Sans MS everywhere (wider glyphs and taller line metrics).
      if (tag === 'comic')
        await page.evaluate(async () =>
          (window as any).milo.invoke('preferences.update', {
            typography: { ui: 'Comic Sans MS', chat: 'Comic Sans MS', chatSize: 15, chatLineHeight: 1.6, code: null, codeLineHeight: 1.5, terminal: null, terminalLineHeight: 1.2 },
          }),
        );
      await windowSize(app, w, h);
      await zoomTo(app, z);
      manifest.sizes.push(tag);
      for (const s of sections) {
        if (!['std', 'small150', 'comic'].includes(tag) && !['general', 'appearance', 'models', 'accounts', 'workspace'].includes(s.id)) continue;
        const navButton = nav.getByRole('button', { name: s.label, exact: true });
        if (await navButton.isVisible().catch(() => false)) await navButton.click();
        else await page.getByLabel('Settings section', { exact: true }).selectOption(s.id);
        await page.locator('.settings-content').waitFor();
        await page.waitForTimeout(500);
        await page.locator('.settings-content').evaluate((el) => (el.scrollTop = 0));
        const m = await measureSettings(page, `${s.label} @${tag}`);
        defects.push(...m.defects);
        const reach = await lastControlReachable(page);
        if (!reach.ok) defects.push({ section: `${s.label} @${tag}`, kind: 'last control unreachable', detail: reach.detail });
        // One screenshot per screenful, top to bottom.
        const shots: string[] = [];
        const total = await page.locator('.settings-content').evaluate((el) => Math.ceil(el.scrollHeight / el.clientHeight));
        for (let i = 0; i < Math.min(total, 12); i++) {
          await page.locator('.settings-content').evaluate((el, i) => (el.scrollTop = i * (el.clientHeight - 60)), i);
          await page.waitForTimeout(120);
          const file = `${out}/${tag}-${s.id}-${String(i + 1).padStart(2, '0')}.png`;
          await capture(app, page, file);
          shots.push(path.basename(file));
        }
        manifest.routes.push({ section: s.id, label: s.label, size: tag, subsections: m.subsections, cardPadding: m.cardPadding, headings: m.headings, screenshots: shots, lastControl: reach });
      }
    }
    manifest.defects = defects;
    manifest.summary = Object.entries(defects.reduce<Record<string, number>>((n, d) => ((n[d.kind] = (n[d.kind] || 0) + 1), n), {}));
    await writeFile(`${out}/manifest.json`, JSON.stringify(manifest, null, 2));
    if (strict) expect(defects, 'Settings layout defects').toEqual([]);
  } finally {
    await app.close();
  }
});
