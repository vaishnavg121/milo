import { existsSync, realpathSync } from 'node:fs';
import { lstat, mkdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Built pages first: the page beside the sources of a bundled app does not run by itself. */
const PAGES = ['dist/index.html', 'build/index.html', 'out/index.html', 'index.html'];

/** The page of a prototype that opens as a file, or null. */
export function prototypePage(root: string): string | null {
  return PAGES.map((p) => path.join(root, p)).find((p) => existsSync(p)) || null;
}

/** `wide`: where the page scrolls sideways on a phone, which is a fault whoever judges the look. */
export type PageLook = { text: string; pictures: string[]; wide: string[] };
/** Milo's own folder in the project; its ignore file keeps it out of Git. */
export const LOOKS = '.milo';
const SECTIONS = 5;
const SIZES = [{ name: 'desktop', width: 1280, height: 800 }, { name: 'phone', width: 390, height: 844 }];

/**
 * Texts and controls that lie on top of each other, by their words. Models that cannot see pictures, and ones that
 * look too quickly, still get to know it. Layers above the page, labels in fields and SVG are meant to overlap.
 */
const OVERLAPS = `(() => {
  const parts = [];
  const layer = (e) => e.closest('dialog,[role=dialog],[role=alert],[role=status],[role=tooltip],[popover]');
  const floats = (e) => { for (; e && e !== document.body; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) return true; return false; };
  const drawn = (e, x, y) => {
    for (; e && e !== document.body; e = e.parentElement) {
      const r = e.getBoundingClientRect();
      if (getComputedStyle(e).overflow !== 'visible' && (x < r.left || x > r.right || y < r.top || y > r.bottom)) return false;
    }
    return true;
  };
  const control = 'button,input,select,textarea';
  for (const e of document.body.querySelectorAll('*')) {
    if (parts.length > 1200) break;
    if (e.closest('svg,script,style,option') || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const box = e.matches(control);
    if (!box && e.closest(control)) continue;
    const texts = [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim());
    if (!box && !texts.length) continue;
    if (floats(e)) continue;
    const name = (box ? e.innerText || e.getAttribute('aria-label') || e.placeholder || e.tagName.toLowerCase() : texts.map((n) => n.data).join(' ')).trim().replace(/\\s+/g, ' ').slice(0, 50);
    const range = document.createRange();
    const rects = box ? [e.getBoundingClientRect()] : texts.flatMap((n) => (range.selectNodeContents(n), [...range.getClientRects()]));
    for (const r of rects) if (r.width > 4 && r.height > 4) parts.push({ e, name, box, r, layer: layer(e) });
  }
  const found = new Set();
  for (let i = 0; i < parts.length && found.size < 6; i++) for (let k = i + 1; k < parts.length && found.size < 6; k++) {
    const a = parts[i], b = parts[k];
    if (a.e === b.e || a.layer !== b.layer || a.e.contains(b.e) || b.e.contains(a.e)) continue;
    const left = Math.max(a.r.left, b.r.left), right = Math.min(a.r.right, b.r.right), top = Math.max(a.r.top, b.r.top), bottom = Math.min(a.r.bottom, b.r.bottom);
    if (right - left < 6 || bottom - top < 0.4 * Math.min(a.r.height, b.r.height)) continue;
    if ((a.box || b.box) && (a.e.closest('label') || b.e.closest('label'))) continue;
    const inside = (x, y) => x.left <= y.left + 1 && x.right >= y.right - 1 && x.top <= y.top + 1 && x.bottom >= y.bottom - 1;
    if ((a.box && inside(a.r, b.r)) || (b.box && inside(b.r, a.r))) continue;
    // Both are really drawn there: neither is cut off by a scrolling or closed container.
    const x = (left + right) / 2, y = (top + bottom) / 2;
    if (drawn(a.e, x, y) && drawn(b.e, x, y)) found.add('“' + a.name + '” and “' + b.name + '”');
  }
  return [...found];
})()`;

/** The page's own tabs and menu entries, by their words. Runs in the page. */
const MENU = `(() => {
  const found = new Map();
  for (const e of document.querySelectorAll('[role=tab], nav a[href^="#"], nav button, [role=navigation] a[href^="#"], [role=navigation] button')) {
    const name = (e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ');
    const here = e.getAttribute('aria-selected') === 'true' || (e.getAttribute('aria-current') || 'false') !== 'false';
    if (name && name.length <= 40 && !here && !e.disabled && e.getClientRects().length && !/delete|remove|clear|reset|sign out|log out|print|download|export|import/i.test(name) && !found.has(name)) found.set(name, e);
  }
  return found;
})()`;

/**
 * Opens the page once, unseen, the way the user will: from its file. Agents have no browser, so the lead and
 * the final tester get what happened, with pictures of the page on a desktop and on a phone. The page runs without Node, without permissions and with storage
 * that is thrown away, and it reaches no file outside the project.
 */
export async function lookAtPage(root: string, waitMs = 2500): Promise<PageLook | null> {
  const page = prototypePage(root);
  if (!page) return null;
  const { BrowserWindow, session } = await import('electron');
  const storage = session.fromPartition(`auto-look-${Date.now()}`);
  const inside = realpathSync(root).toLowerCase() + path.sep;
  storage.setPermissionRequestHandler((_c, _p, answer) => answer(false));
  storage.on('will-download', (e) => e.preventDefault());
  const problems: string[] = [];
  storage.webRequest.onBeforeRequest((details, answer) => {
    let ok = /^(https|data|blob):/.test(details.url);
    if (details.url.startsWith('file:'))
      try {
        ok = realpathSync(fileURLToPath(details.url)).toLowerCase().startsWith(inside);
      } catch {
        ok = false;
      }
    answer({ cancel: !ok });
  });
  storage.webRequest.onErrorOccurred((d) => void problems.push(`Not loaded: ${name(d.url, root)}`));
  const window = new BrowserWindow({ show: false, paintWhenInitiallyHidden: true, useContentSize: true, width: 1280, height: 800, webPreferences: { session: storage, sandbox: true, contextIsolation: true, nodeIntegration: false, disableDialogs: true, backgroundThrottling: false } });
  try {
    const web = window.webContents;
    web.setAudioMuted(true);
    web.setWindowOpenHandler(() => ({ action: 'deny' }));
    web.on('will-navigate', (e) => e.preventDefault());
    web.on('console-message', (e) => {
      if (e.level === 'error') problems.push(`Error in the page: ${e.message.slice(0, 400)}`);
    });
    const limit = (ms: number) => {
      const late = new Promise<never>((_r, reject) => setTimeout(() => reject(Error('It did not finish loading.')), ms));
      late.catch(() => {});
      return late;
    };
    await Promise.race([window.loadFile(page), limit(15_000)]);
    const late = limit(40_000);
    await new Promise((r) => setTimeout(r, waitMs));
    const seen: { title: string; text: string; controls: number } = await Promise.race([
      web.executeJavaScript(`({ title: document.title, text: (document.body?.innerText || '').slice(0, 1500), controls: document.querySelectorAll('button,input,select,textarea,a[href]').length })`),
      late,
    ]);
    const pictures: string[] = [];
    const wide: string[] = [];
    const overlaps: string[] = [];
    const sections: string[] = [];
    const run = <T>(code: string): Promise<T> => Promise.race([web.executeJavaScript(code), late]);
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    // A picture that fails is only missing: the facts below still count.
    try {
      const folder = await looksFolder(root);
      const take = async (prefix: string, where: string) => {
        const taken: string[] = [];
        for (const { name: size, width, height } of SIZES) {
          window.setContentSize(width, height);
          // A phone draws no scrollbar beside the page: on Windows it would take 15 of the 390 pixels.
          const bare = size === 'phone' ? await web.insertCSS('::-webkit-scrollbar { display: none !important; } * { scrollbar-width: none !important; }', { cssOrigin: 'user' }) : null;
          await pause(400);
          const now = await run<{ full: number; wide: number; room: number }>('({ full: document.documentElement.scrollHeight, wide: document.documentElement.scrollWidth, room: document.documentElement.clientWidth })');
          if (size === 'phone' && now.wide > now.room + 1) wide.push(`At a phone width of ${width} ${where} is ${now.wide} wide, so it scrolls sideways.`);
          // The whole page, as far as it is still readable.
          window.setContentSize(width, Math.min(Math.max(now.full, height), 2400));
          await pause(400);
          for (const pair of await run<string[]>(OVERLAPS)) overlaps.push(`On a ${size}, on ${where}: ${pair}`);
          const image = await Promise.race([web.capturePage(undefined, { stayHidden: true }), late]);
          if (bare) await web.removeInsertedCSS(bare);
          if (image.isEmpty()) continue;
          await writeFile(path.join(folder, `${prefix}${size}.png`), image.toPNG());
          taken.push(`${LOOKS}/${prefix}${size}.png`);
        }
        window.setContentSize(SIZES[0].width, SIZES[0].height);
        await pause(300);
        pictures.push(...taken);
        return taken;
      };
      await take('', 'the page');
      // What sits behind the page's own tabs and menu, too: a broken section is not seen from the first one.
      const names = await run<string[]>(`[...${MENU}.keys()]`);
      let before = await run<string>('document.body.innerText');
      for (const label of names) {
        if (sections.length >= SECTIONS) break;
        await run(`${MENU}.get(${JSON.stringify(label)})?.click()`);
        await pause(700);
        const text = await run<string>('document.body.innerText');
        if (text === before) continue;
        before = text;
        const taken = await take(`section-${sections.length + 1}-`, `“${label}”`);
        sections.push(`After a click on “${label}”: ${taken.join(' and ') || 'no picture'}\n${text.trim().slice(0, 700)}`);
      }
    } catch {}
    return { pictures, wide, text: [
      `Milo opened ${path.relative(root, page).replaceAll('\\', '/')} as a file in a browser window of 1280 by 800.`,
      `Title: ${seen.title || '(none)'}. Buttons, fields and links: ${seen.controls}.`,
      problems.length ? [...new Set(problems)].slice(0, 10).join('\n') : 'No errors in the page.',
      ...wide,
      overlaps.length ? `Texts or controls that lie on top of each other (measured, so check each one in its picture or its styles):\n${overlaps.slice(0, 12).map((o) => `- ${o}`).join('\n')}` : '',
      seen.text.trim() ? `Visible text before any click:\n${seen.text.trim()}` : 'The page shows no text.',
      ...sections,
      pictures.length ? `Pictures, in the project folder: ${LOOKS}/desktop.png (1280 wide) and ${LOOKS}/phone.png (390 wide)${sections.length ? ', and the ones named above for the other sections' : ''}. Open them with your tool for reading files or viewing images, if you can see images.` : '',
    ].filter(Boolean).join('\n') };
  } catch (e) {
    return { pictures: [], wide: [], text: `Milo tried to open ${path.relative(root, page).replaceAll('\\', '/')} in a browser window, but: ${(e as Error).message.slice(0, 300)}\n${[...new Set(problems)].slice(0, 10).join('\n')}`.trim() };
  } finally {
    window.destroy();
  }
}

/** `.milo` in the project, never a link to somewhere else. */
async function looksFolder(root: string) {
  const folder = path.join(root, LOOKS);
  await mkdir(folder, { recursive: true });
  if ((await lstat(folder)).isSymbolicLink() || path.dirname(await realpath(folder)) !== (await realpath(root))) throw Error('Not a folder of this project.');
  // Milo's own pictures of sections from an earlier look.
  for (let n = 1; n <= SECTIONS; n++) for (const { name: size } of SIZES) await rm(path.join(folder, `section-${n}-${size}.png`), { force: true });
  for (const file of ['.gitignore', 'desktop.png', 'phone.png'])
    if ((await lstat(path.join(folder, file)).catch(() => null))?.isSymbolicLink()) throw Error('A link is in the way.');
  await writeFile(path.join(folder, '.gitignore'), '*\n');
  return folder;
}

/** Never this computer's own folders in what an agent reads. */
function name(url: string, root: string) {
  try {
    return path.relative(root, fileURLToPath(url)).replaceAll('\\', '/');
  } catch {
    return url.slice(0, 200);
  }
}
