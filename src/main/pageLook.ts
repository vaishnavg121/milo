import { existsSync, realpathSync } from 'node:fs';
import { lstat, mkdir, realpath, rm, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { announced, pageCssFaults } from './pageCss';
import { tryPage, type PageTry } from './pageTry';
import { gentler, tellsMore, walk } from './pageWalk';
import { KIT, MADE } from './siteKit';

/** Built pages first: the page beside the sources of a bundled app does not run by itself. */
const PAGES = ['dist/index.html', 'build/index.html', 'out/index.html', 'index.html'];

/** The page of a prototype that opens as a file, or null. */
export function prototypePage(root: string): string | null {
  return PAGES.map((p) => path.join(root, p)).find((p) => existsSync(p)) || null;
}

/** `faults`: what is wrong with the page whoever judges its look. Milo measured each one. */
export type PageLook = { text: string; pictures: string[]; faults: string[]; /** Parts that are only announced: fine while later steps build them, a fault in a finished product. */ unfinished?: string[] };
/** Milo's own folder in the project; its ignore file keeps it out of Git. */
export const LOOKS = '.milo';
const SECTIONS = 5;
/** How long Milo uses the page: enough for about forty buttons. */
const USE_MS = 80_000;
/** How long it scrolls through a page that one picture does not show. */
const WALK_MS = 75_000;
const SIZES = [{ name: 'desktop', width: 1280, height: 800 }, { name: 'phone', width: 390, height: 844 }];

/**
 * Texts and controls that lie on top of each other, by their words. Models that cannot see pictures, and ones that
 * look too quickly, still get to know it. Layers above the page, labels in fields and SVG are meant to overlap.
 */
const OVERLAPS = `(() => {
  const parts = [];
  const layer = (e) => e.closest('dialog,[role=dialog],[role=alert],[role=status],[role=tooltip],[popover]');
  // A bar that stays in place may cover what scrolls below it. At the top of the page, and within itself, nothing may be covered.
  const floats = (e) => { for (; e && e !== document.body; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') return { root: e, rests: p === 'sticky' || (e.getBoundingClientRect().top <= 1 && e.getBoundingClientRect().height < innerHeight / 3) }; } return null; };
  const drawn = (e, x, y) => {
    for (; e && e !== document.body; e = e.parentElement) {
      const r = e.getBoundingClientRect();
      if (getComputedStyle(e).overflow !== 'visible' && (x < r.left || x > r.right || y < r.top || y > r.bottom)) return false;
    }
    return true;
  };
  const solid = (e) => { const s = getComputedStyle(e), c = /rgba\\(.*, ([\\d.]+)\\)$/.exec(s.backgroundColor); return c ? Number(c[1]) > 0.8 : s.backgroundColor !== 'transparent'; };
  const meet = (x, y) => Math.min(x.right, y.right) - Math.max(x.left, y.left) > 2 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 2;
  const wordsOf = (e) => { const r = document.createRange(); r.selectNodeContents(e); const texts = []; const walk = document.createTreeWalker(e, 4); while (walk.nextNode()) if (walk.currentNode.data.trim()) { r.selectNodeContents(walk.currentNode); texts.push(...r.getClientRects()); } return texts; };
  const control = 'button,input,select,textarea';
  for (const e of document.body.querySelectorAll('*')) {
    if (parts.length > 1200) break;
    if (e.closest('svg,script,style,option') || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const box = e.matches(control);
    if (!box && e.closest(control)) continue;
    const texts = [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim());
    if (!box && !texts.length) continue;
    const bar = floats(e);
    const name = (box ? e.innerText || e.getAttribute('aria-label') || e.placeholder || e.tagName.toLowerCase() : texts.map((n) => n.data).join(' ')).trim().replace(/\\s+/g, ' ').slice(0, 50);
    const range = document.createRange();
    const rects = box ? [e.getBoundingClientRect()] : texts.flatMap((n) => (range.selectNodeContents(n), [...range.getClientRects()]));
    for (const r of rects) if (r.width > 4 && r.height > 4) parts.push({ e, name, box, r, bar, layer: layer(e) });
  }
  const found = new Set();
  for (let i = 0; i < parts.length && found.size < 6; i++) for (let k = i + 1; k < parts.length && found.size < 6; k++) {
    const a = parts[i], b = parts[k];
    if (a.e === b.e || a.layer !== b.layer || a.e.contains(b.e) || b.e.contains(a.e)) continue;
    if (a.bar?.root !== b.bar?.root && (scrollY > 0 || !(a.bar?.rests ?? true) || !(b.bar?.rests ?? true))) continue;
    const left = Math.max(a.r.left, b.r.left), right = Math.min(a.r.right, b.r.right), top = Math.max(a.r.top, b.r.top), bottom = Math.min(a.r.bottom, b.r.bottom);
    if (right - left < 6 || bottom - top < 0.4 * Math.min(a.r.height, b.r.height)) continue;
    if ((a.box || b.box) && (a.e.closest('label') || b.e.closest('label'))) continue;
    const inside = (x, y) => x.left <= y.left + 1 && x.right >= y.right - 1 && x.top <= y.top + 1 && x.bottom >= y.bottom - 1;
    if ((a.box && inside(a.r, b.r)) || (b.box && inside(b.r, a.r))) continue;
    // A small label with its own colour over the edge of a button, such as the time now in a calendar, only disturbs on the button's words.
    if (a.box !== b.box && solid((a.box ? b : a).e) && !wordsOf((a.box ? a : b).e).some((w) => meet(w, (a.box ? b : a).r))) continue;
    // Both are really drawn there: neither is cut off by a scrolling or closed container.
    const x = (left + right) / 2, y = (top + bottom) / 2;
    if (drawn(a.e, x, y) && drawn(b.e, x, y)) found.add('“' + a.name + '” and “' + b.name + '”');
  }
  return [...found];
})()`;

/** Headings, labels and controls that end at an edge in the middle of a word. Runs in the page. */
const CUT = `(() => {
  const found = new Set();
  for (const e of document.querySelectorAll('h1,h2,h3,button,label,nav a,[role=tab],th')) {
    if (found.size >= 5) break;
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.closest('[aria-hidden=true]')) continue;
    const name = e.innerText.trim().replace(/\\s+/g, ' ').slice(0, 50);
    const range = document.createRange();
    range.selectNodeContents(e);
    const r = range.getBoundingClientRect();
    if (!name || r.width < 8 || r.height < 6) continue;
    let left = 0, right = innerWidth, scrolls = false, dots = false;
    for (let p = e; p && p !== document.documentElement; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.textOverflow === 'ellipsis') dots = true;
      if (/auto|scroll/.test(s.overflowX)) { scrolls = true; break; }
      if (/hidden|clip/.test(s.overflowX) && p !== document.body) { const b = p.getBoundingClientRect(); left = Math.max(left, b.left); right = Math.min(right, b.right); }
    }
    if (scrolls || dots || right - left < 8) continue;
    const seen = Math.min(r.right, right) - Math.max(r.left, left);
    // Wholly outside is hidden on purpose, such as a link for screen readers.
    if (seen > 8 && r.width - seen > 6) found.add('“' + name + '”');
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
 * that is thrown away, and it reaches no file outside the project. `quick` only opens it at both sizes.
 */
export async function lookAtPage(root: string, quick = false): Promise<PageLook | null> {
  const waitMs = quick ? 700 : 2500;
  const page = prototypePage(root);
  if (!page) return null;
  const { BrowserWindow, session } = await import('electron');
  const storage = session.fromPartition(`auto-look-${Date.now()}`);
  const inside = realpathSync(root).toLowerCase() + path.sep;
  storage.setPermissionRequestHandler((_c, _p, answer) => answer(false));
  storage.on('will-download', (e) => e.preventDefault());
  const problems: string[] = [];
  const styles = pageCssFaults(root, page);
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
  const away = new Set<string>();
  storage.webRequest.onErrorOccurred((d) => {
    if (d.error === 'net::ERR_ABORTED') return;
    // Something from the internet can be missing only today, or only here.
    if (d.url.startsWith('file:')) problems.push(`Not loaded: ${name(d.url, root)}`);
    else away.add(`Not loaded: ${d.url.slice(0, 200)}`);
  });
  // Off-screen, a page draws its frames as if it were seen. In a merely hidden window, fades and frame-by-frame drawing stand still.
  const window = new BrowserWindow({ show: false, useContentSize: true, width: 1280, height: 800, webPreferences: { offscreen: true, session: storage, sandbox: true, contextIsolation: true, nodeIntegration: false, disableDialogs: true, backgroundThrottling: false } });
  try {
    const web = window.webContents;
    web.setAudioMuted(true);
    web.setFrameRate(30);
    web.setWindowOpenHandler(() => ({ action: 'deny' }));
    web.on('will-navigate', (e) => e.preventDefault());
    web.on('will-prevent-unload', (e) => e.preventDefault());
    web.on('console-message', (e) => {
      if (e.level === 'error' && !/^Failed to load resource/.test(e.message)) problems.push(`Error in the page: ${e.message.slice(0, 400)}`);
    });
    const limit = (ms: number) => {
      const late = new Promise<never>((_r, reject) => setTimeout(() => reject(Error('It did not finish loading.')), ms));
      late.catch(() => {});
      return late;
    };
    await Promise.race([window.loadFile(page), limit(15_000)]);
    const late = limit(70_000);
    await new Promise((r) => setTimeout(r, waitMs));
    const seen: { title: string; text: string; controls: number } = await Promise.race([
      web.executeJavaScript(`({ title: document.title, text: (document.body?.innerText || '').slice(0, 1500), controls: document.querySelectorAll('button,input,select,textarea,a[href]').length })`),
      late,
    ]);
    // Milo's scene lies beside the page because the plan asked for it: a page that never starts it shows nothing of it.
    const kit = 'kit';
    if (existsSync(path.join(path.dirname(page), kit, 'site3d.js')) && !(await Promise.race([web.executeJavaScript(`Boolean(document.querySelector('canvas#scene') || document.documentElement.classList.contains('no-3d'))`), late])))
      problems.push(`The 3D scene of this page never starts, so the visitor sees only an empty ground. The page needs <link rel="stylesheet" href="${kit}/site3d.css"> in its head, a <section id="…" data-scene><div class="say">…</div></section> for each moment, and at the end of the body <script src="${kit}/site3d.js"></script> and then <script src="scene.js"></script>, which calls site3d({ … }) at once: not in a function that nobody calls, and without loading scripts by itself.`);
    const pictures: string[] = [];
    const wide: string[] = [];
    const overlaps: string[] = [];
    const cut: string[] = [];
    const unfinished: string[] = [];
    const sections: string[] = [];
    const labels: string[] = [];
    const thin: string[] = [];
    const poor: { where: string; large: number }[] = [];
    let used: PageTry = { faults: [], notes: [], tried: 0 };
    const run = <T>(code: string): Promise<T> => Promise.race([web.executeJavaScript(code), late]);
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    // A picture that fails is only missing: the facts below still count.
    try {
      const folder = await looksFolder(root);
      const words = new Map<string, number>();
      const take = async (size: (typeof SIZES)[number], prefix: string, where: string) => {
        const { name: kind, width, height } = size;
        // A phone draws no scrollbar beside the page: on Windows it would take 15 of the 390 pixels.
        const bare = kind === 'phone' ? await web.insertCSS('::-webkit-scrollbar { display: none !important; } * { scrollbar-width: none !important; }', { cssOrigin: 'user' }) : null;
        await pause(300);
        const now = await run<{ full: number; wide: number; room: number }>('({ full: document.documentElement.scrollHeight, wide: document.documentElement.scrollWidth, room: document.documentElement.clientWidth })');
        if (kind === 'phone' && now.wide > now.room + 1) wide.push(`At a phone width of ${width} ${where} is ${now.wide} wide, so it scrolls sideways.`);
        // The whole page, as far as it is still readable.
        window.setContentSize(width, Math.min(Math.max(now.full, height), 2400));
        await pause(400);
        const count = async () => (await run<string>("(document.querySelector('main') || document.body).innerText")).split(/\s+/).length;
        const here = await count();
        const large = words.get(where) || 0;
        if (kind === 'phone' && large > 60 && here < large / 4) poor.push({ where, large });
        words.set(where, here);
        for (const label of await run<string[]>(CUT)) cut.push(`On a ${kind}, on ${where}, ${label} is cut off at the edge.`);
        const later = kind === 'desktop' ? announced(await run<string>('document.body.innerText')) : null;
        if (later) unfinished.push(`${where[0].toUpperCase()}${where.slice(1)} still says “${later}”.`);
        for (const pair of await run<string[]>(OVERLAPS)) overlaps.push(`On a ${kind}, on ${where}: ${pair}`);
        const image = await Promise.race([web.capturePage(), late]);
        if (bare) await web.removeInsertedCSS(bare);
        window.setContentSize(width, height);
        await pause(200);
        if (image.isEmpty()) return;
        await writeFile(path.join(folder, `${prefix}${kind}.png`), image.toPNG());
        pictures.push(`${LOOKS}/${prefix}${kind}.png`);
      };
      await take(SIZES[0], '', 'the page');
      // What sits behind the page's own tabs and menu, too: a broken section is not seen from the first one.
      const names = quick ? [] : await run<string[]>(`[...${MENU}.keys()]`);
      let before = await run<string>('document.body.innerText');
      for (const label of names) {
        if (labels.length >= SECTIONS) break;
        await run(`${MENU}.get(${JSON.stringify(label)})?.click()`);
        await pause(700);
        const text = await run<string>('document.body.innerText');
        if (text === before) continue;
        before = text;
        labels.push(label);
        const n = labels.length;
        await take(SIZES[0], `section-${n}-`, `“${label}”`);
        sections.push(`After a click on “${label}”: ${LOOKS}/section-${n}-desktop.png and ${LOOKS}/section-${n}-phone.png\n${text.trim().slice(0, 700)}`);
      }
      // On a phone the page opens at that width: some pages choose their layout only once.
      const [desktop, phone] = SIZES;
      window.setContentSize(phone.width, phone.height);
      await Promise.race([window.loadFile(page), late]);
      await pause(700);
      await take(phone, '', 'the page');
      for (const [n, label] of labels.entries()) {
        const click = `(() => { const e = ${MENU}.get(${JSON.stringify(label)}); e?.click(); return Boolean(e); })()`;
        if (!(await run<boolean>(click))) {
          // The menu is folded away on a phone.
          window.setContentSize(desktop.width, desktop.height);
          await pause(300);
          await run(click);
          window.setContentSize(phone.width, phone.height);
        }
        await pause(500);
        await take(phone, `section-${n + 1}-`, `“${label}”`);
        const least = poor.at(-1);
        if (least?.where !== `“${label}”`) continue;
        // One day or one part at a time is a good layout for a phone: the others are opened before it counts as empty.
        let most = 0;
        for (let i = 0; i < 8; i++) {
          const more = await run<number>(`(() => { const root = document.querySelector('main') || document.body; const e = [...root.querySelectorAll('button,[role=tab]')].filter((b) => b.getClientRects().length && b.innerText.trim() && b.innerText.trim().length <= 14 && !/add|new|delete|remove|clear|reset|save|import|export/i.test(b.innerText))[${i}]; e?.click(); return e ? 1 : 0; })()`);
          if (!more) break;
          await pause(250);
          most = Math.max(most, (await run<string>("(document.querySelector('main') || document.body).innerText")).split(/\s+/).length);
        }
        if (most < least.large / 4) thin.push(`On a phone, “${label}” is nearly empty: ${most || 'only a few'} words, on a desktop ${least.large}. Milo also tried its buttons there.`);
      }
      window.setContentSize(desktop.width, desktop.height);
    } catch {}
    const broken = [...new Set(problems)];
    // A page that tells something while it scrolls is not seen from one picture.
    const walked: string[] = [], sheets: string[] = [];
    if (!quick) try {
      const until = Date.now() + WALK_MS;
      const tools = { window, until, run: <T>(code: string): Promise<T> => Promise.race([web.executeJavaScript(code), limit(10_000)]), open: () => Promise.race([window.loadFile(page), limit(15_000)]) };
      const folder = await looksFolder(root, false);
      for (const size of SIZES) {
        window.setContentSize(size.width, size.height);
        await tools.open();
        await pause(1500);
        if (!(await tellsMore(tools.run))) break;
        const bare = size.name === 'phone' ? await web.insertCSS('::-webkit-scrollbar { display: none !important; } * { scrollbar-width: none !important; }', { cssOrigin: 'user' }) : null;
        const { sheet, faults, ground } = await walk(tools, size);
        if (bare) await web.removeInsertedCSS(bare).catch(() => {});
        walked.push(...faults);
        if (ground) {
          const beside = path.dirname(fileURLToPath(ground.beside)), inside = path.relative(root, beside);
          const to = path.join(beside, `ground-${size.name}.jpg`);
          if (path.basename(beside) === KIT && !inside.startsWith('..') && !path.isAbsolute(inside) && !(await lstat(to).catch(() => null))?.isSymbolicLink()) await writeFile(to, ground.picture).then(() => utimes(to, MADE, MADE)).catch(() => {});
        }
        if (!sheet) continue;
        await writeFile(path.join(folder, `scroll-${size.name}.jpg`), sheet);
        sheets.push(`${LOOKS}/scroll-${size.name}.jpg`);
      }
      window.setContentSize(SIZES[0].width, SIZES[0].height);
      if (sheets.length || walked.length || (await tellsMore(tools.run))) walked.push(...(await gentler(tools)));
    } catch {}
    pictures.push(...sheets);
    if (!quick) try {
      used = await tryPage({
        run: (code) => Promise.race([web.executeJavaScript(code, true), limit(8_000)]),
        open: async (fresh) => {
          if (fresh) {
            await web.loadURL('about:blank');
            await storage.clearStorageData();
          }
          await Promise.race([window.loadFile(page), limit(8_000)]);
          await pause(150);
        },
        errors: () => [...new Set(problems)],
        menu: MENU,
      }, labels, Date.now() + USE_MS);
    } catch {}
    const lies = [...new Set(overlaps)].slice(0, 12).map((o) => `Lying on top of each other. ${o}`);
    const faults = [...styles, ...broken, ...wide, ...thin, ...new Set(cut), ...lies, ...walked, ...used.faults].slice(0, 25);
    return { pictures, faults, unfinished: [...new Set(unfinished)], text: [
      `Milo opened ${path.relative(root, page).replaceAll('\\', '/')} as a file in a browser window of 1280 by 800.`,
      `Title: ${seen.title || '(none)'}. Buttons, fields and links: ${seen.controls}.`,
      faults.length ? `Faults that Milo measured. They are real, so each one has to be fixed:\n${faults.map((f) => `- ${f}`).join('\n')}` : 'Milo measured no faults.',
      used.tried ? `Milo clicked ${used.tried} buttons in a copy of the page’s data, and filled in and saved the forms they open.` : '',
      unfinished.length ? `Only announced so far:\n${[...new Set(unfinished)].map((u) => `- ${u}`).join('\n')}` : '',
      away.size || used.notes.length ? `To look at, as it may be meant so:\n${[...away].slice(0, 5).concat(used.notes).map((f) => `- ${f}`).join('\n')}` : '',
      seen.text.trim() ? `Visible text before any click:\n${seen.text.trim()}` : 'The page shows no text.',
      ...sections,
      pictures.length ? `Pictures, in the project folder: ${LOOKS}/desktop.png (1280 wide) and ${LOOKS}/phone.png (390 wide)${sections.length ? ', and the ones named above for the other sections' : ''}. Open them with your tool for reading files or viewing images, if you can see images.` : '',
      sheets.length ? `The way down the page, as a visitor scrolls it, from the top left to the bottom right: ${sheets.join(' and ')}. Look at these first.` : '',
    ].filter(Boolean).join('\n') };
  } catch (e) {
    return { pictures: [], faults: [...styles, `The page could not be opened: ${(e as Error).message.slice(0, 300)}`], text: `Milo tried to open ${path.relative(root, page).replaceAll('\\', '/')} in a browser window, but: ${(e as Error).message.slice(0, 300)}\n${[...new Set(problems)].slice(0, 10).join('\n')}`.trim() };
  } finally {
    window.destroy();
  }
}

/** `.milo` in the project, never a link to somewhere else. */
async function looksFolder(root: string, fresh = true) {
  const folder = path.join(root, LOOKS);
  await mkdir(folder, { recursive: true });
  if ((await lstat(folder)).isSymbolicLink() || path.dirname(await realpath(folder)) !== (await realpath(root))) throw Error('Not a folder of this project.');
  // Milo's own pictures of sections from an earlier look.
  if (fresh) for (const { name: size } of SIZES) await rm(path.join(folder, `scroll-${size}.jpg`), { force: true });
  if (fresh) for (let n = 1; n <= SECTIONS; n++) for (const { name: size } of SIZES) await rm(path.join(folder, `section-${n}-${size}.png`), { force: true });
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
