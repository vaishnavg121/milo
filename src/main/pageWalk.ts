import type { BrowserWindow, NativeImage } from 'electron';

/** A look at a page the way a visitor meets it: scrolled from top to bottom, at the usual size of the window. */
export const STOPS = 8;
export type Line = { words: string; x: number; y: number; w: number; h: number; color: string; fade: number; big: boolean; fixed: boolean };
type Pixels = { data: Buffer; width: number; height: number };

const lum = (c: number[]) => { const f = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** How well each line can be read on what really lies behind it. `bare`: the same picture without its words, in blue, green, red, alpha. */
export function hardToRead(lines: Line[], bare: Pixels, width: number): { words: string; has: number; needs: number; color: string; fixed?: boolean }[] {
  const k = bare.width / width;
  return lines.flatMap((l) => {
    const c = (l.color.match(/[\d.]+/g) || []).map(Number);
    const a = (c[3] ?? 1) * l.fade;
    // Letters that are filled with a picture or a run of colours have no colour of their own.
    if (!l.color.startsWith('rgb') || c.length < 3 || a < 0.3) return [];
    const all: number[] = [];
    for (let y = l.y + 2; y < l.y + l.h - 2; y += 4) for (let x = l.x; x < l.x + l.w; x += 5) {
      const q = (Math.min(bare.height - 1, Math.floor(y * k)) * bare.width + Math.min(bare.width - 1, Math.floor(x * k))) * 4;
      const under = [bare.data[q + 2], bare.data[q + 1], bare.data[q]];
      all.push(ratio(lum(under), lum(under.map((u, j) => u * (1 - a) + c[j] * a))));
    }
    all.sort((x, y) => x - y);
    const has = all[Math.floor(all.length * 0.1)] ?? 21, needs = l.big ? 3 : 4.5;
    // A tenth less than wanted is not worth another round.
    return has < needs * 0.97 ? [{ words: l.words, has, needs, color: l.color, fixed: l.fixed }] : [];
  });
}
/** Words that pass behind words that stay in place. */
export function slidesUnder(lines: Line[]): [string, string][] {
  return lines.flatMap((a) => (!a.fixed ? [] : lines.filter((b) => !b.fixed
    && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 6
    && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.4 * Math.min(a.h, b.h)).map((b): [string, string] => [b.words, a.words])));
}

export type Panel = { name: string; x: number; y: number; w: number; h: number; words: boolean };
/** Panels that lie over a scene or a large picture: empty ones, and one that leaves nothing of it to see. `bare` is the picture without words. */
export function hidesScene(panels: Panel[], bare: Pixels, size: { width: number; height: number }): { name: string; part: number; empty: boolean }[] {
  const k = bare.width / size.width;
  const flat = (p: Panel) => {
    const seen = new Map<number, number>();
    let all = 0;
    for (let y = p.y + 6; y < p.y + p.h - 6; y += 12) for (let x = p.x + 6; x < p.x + p.w - 6; x += 12) {
      const q = (Math.min(bare.height - 1, Math.floor(y * k)) * bare.width + Math.min(bare.width - 1, Math.floor(x * k))) * 4;
      const key = ((bare.data[q] >> 3) << 10) | ((bare.data[q + 1] >> 3) << 5) | (bare.data[q + 2] >> 3);
      seen.set(key, (seen.get(key) ?? 0) + 1);
      all++;
    }
    return all > 0 && Math.max(...seen.values()) > all * 0.85;
  };
  return panels.flatMap((p) => {
    const part = (p.w * p.h) / (size.width * size.height);
    return (p.words ? part < 0.85 : part < 0.14) || !flat(p) ? [] : [{ name: p.name, part, empty: !p.words }];
  });
}

/** What scrolls: the page, or the one large part in it that does. */
const SCROLLER = `(() => {
  const page = document.scrollingElement;
  if (page.scrollHeight > innerHeight * 1.1) return page;
  return [...document.querySelectorAll('main,div,section')].find((e) => e.scrollHeight > e.clientHeight * 1.1 && e.clientHeight > innerHeight * 0.6 && e.clientWidth > innerWidth * 0.6 && /auto|scroll/.test(getComputedStyle(e).overflowY)) || page;
})()`;
/** Every line of text that can be read now. What is covered, cut off or still fading is left out. */
const LINES = `(() => {
  const out = [], walk = document.createTreeWalker(document.body, 4);
  const solid = (e) => { const s = getComputedStyle(e), c = s.backgroundColor.match(/[\\d.]+/g) || []; return /^(IMG|CANVAS|VIDEO)$/.test(e.tagName) || s.backgroundImage !== 'none' || s.backdropFilter && s.backdropFilter !== 'none' || (c.length === 4 ? +c[3] > 0.8 : c.length === 3); };
  while (walk.nextNode() && out.length < 400) {
    const n = walk.currentNode, e = n.parentElement;
    if (!n.data.trim() || e.closest('script,style,noscript,option,[aria-hidden=true],[disabled],[aria-disabled=true]')) continue;
    let fade = 1, fixed = false;
    for (let p = e; p; p = p.parentElement) { const s = getComputedStyle(p); fade *= +s.opacity; if (s.position === 'fixed' || s.position === 'sticky' && p.getBoundingClientRect().height < innerHeight / 3) fixed = true; }
    const s = getComputedStyle(e);
    if (fade < 0.9 || s.visibility === 'hidden' || s.textShadow !== 'none' && /^rgba?\\(0, 0, 0/.test(s.textShadow) || (s.backgroundClip || s.webkitBackgroundClip) === 'text') continue;
    const r = document.createRange();
    r.selectNodeContents(n);
    for (const b of r.getClientRects()) {
      if (b.width < 8 || b.height < 6 || b.top < 0 || b.bottom > innerHeight || b.left < 0 || b.right > innerWidth) continue;
      const over = document.elementsFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2), at = over.findIndex((o) => o === e);
      if (at < 0 ? s.pointerEvents !== 'none' : over.slice(0, at).some((o) => !e.contains(o) && solid(o))) continue;
      out.push({ words: n.data.trim().replace(/\\s+/g, ' ').slice(0, 40), x: b.left, y: b.top, w: b.width, h: b.height, color: s.webkitTextFillColor || s.color, fade, big: parseFloat(s.fontSize) >= 24 || parseFloat(s.fontSize) >= 18.6 && +s.fontWeight >= 700, fixed });
    }
  }
  return out;
})()`;
/** Opaque boxes over a canvas, a film or a picture that is at least a third of the window. */
const PANELS = `((lines) => {
  const out = [], inside = (e) => { const b = e.getBoundingClientRect(), x = Math.max(0, b.left), y = Math.max(0, b.top); return { x, y, w: Math.min(innerWidth, b.right) - x, h: Math.min(innerHeight, b.bottom) - y }; };
  const large = [...document.querySelectorAll('canvas,video,img')].filter((e) => { const b = inside(e); return b.w > 0 && b.h > 0 && b.w * b.h > innerWidth * innerHeight / 3 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); });
  if (!large.length) return out;
  for (const e of document.querySelectorAll('body *')) {
    if (/^(CANVAS|VIDEO|IMG|IFRAME|INPUT|TEXTAREA|SELECT)$/.test(e.tagName) || large.some((l) => e.contains(l))) continue;
    const s = getComputedStyle(e), c = s.backgroundColor.match(/[\\d.]+/g) || [];
    if (!s.backgroundColor.startsWith('rgb') || (c.length === 4 ? +c[3] < 0.85 : c.length !== 3) || s.backgroundImage !== 'none' || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const b = inside(e);
    if (b.w <= 0 || b.h <= 0 || b.w * b.h < innerWidth * innerHeight * 0.14 || e.querySelector('input,textarea,select,table,img,video,canvas')) continue;
    // An ordinary part of the page with its own ground comes after the scene. That is how it should be.
    const whole = b.w >= innerWidth - 2 && e.getBoundingClientRect().height > innerHeight * 1.2 && getComputedStyle(e).position !== 'absolute';
    if (whole || e.closest('.after,footer')) continue;
    out.push({ name: e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/)[0] : e.tagName.toLowerCase(), ...b, words: lines.some((l) => l.x + l.w > b.x && l.x < b.x + b.w && l.y + l.h > b.y && l.y < b.y + b.h) });
  }
  return out.slice(0, 12);
})`;
/** A menu or bar that stays while the page scrolls and takes more than a third of the window: nobody opened it. */
const STAYS = `[...document.querySelectorAll('header,nav,[role=navigation],[role=banner],body > div')].flatMap((e) => {
  const s = getComputedStyle(e), b = e.getBoundingClientRect(), h = Math.min(innerHeight, b.bottom) - Math.max(0, b.top), c = s.backgroundColor.match(/[\\d.]+/g) || [];
  if (!['fixed', 'sticky'].includes(s.position) || b.width < innerWidth * 0.6 || h < innerHeight / 3 || !e.querySelector('a[href]') || e.closest('dialog,[role=dialog]') || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return [];
  if ((c.length === 4 ? +c[3] < 0.3 : c.length !== 3) && s.backgroundImage === 'none' && (s.backdropFilter || 'none') === 'none') return [];
  return [{ name: e.tagName.toLowerCase(), part: h / innerHeight }];
}).slice(0, 1)`;
/** Marked as hidden in the HTML and seen all the same: a rule of the CSS gives it a display. */
const UNHIDDEN = `[...document.querySelectorAll('[hidden]:not([hidden="until-found"])')].filter((e) => !e.parentElement.closest('[hidden]') && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 8 && e.getBoundingClientRect().height > 8).slice(0, 4).map((e) => (e.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 50) || (e.id ? '#' + e.id : e.tagName.toLowerCase()))`;
const BARE = '*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; text-decoration-color: transparent !important; transition: none !important; }';

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
type Run = <T>(code: string) => Promise<T>;
type Tools = { window: BrowserWindow; run: Run; open: () => Promise<unknown>; until: number };
type Size = { name: string; width: number; height: number };

/** True pixels, whatever the scale of the screen is. */
async function pixels(image: NativeImage): Promise<Pixels> {
  const { nativeImage } = await import('electron');
  const real = nativeImage.createFromBuffer(image.toPNG());
  return { data: real.toBitmap(), ...real.getSize() };
}
/** One colour all over: nothing is drawn yet. */
export function flat({ data }: Pixels): boolean {
  let least = 255, most = 0;
  for (let i = 0; i < data.length; i += 4) { const v = (data[i] + data[i + 1] + data[i + 2]) / 3; least = Math.min(least, v); most = Math.max(most, v); }
  return most - least < 12;
}
/** Several pictures as one, four beside each other. */
async function sheet(all: NativeImage[], size: Size): Promise<Buffer> {
  const { nativeImage } = await import('electron');
  const width = size.width < 600 ? 260 : 480, height = Math.round((width * size.height) / size.width), per = 4, gap = 6;
  const rows = Math.ceil(all.length / per), full = per * (width + gap);
  const out = Buffer.alloc(full * rows * (height + gap) * 4, 0x77);
  for (const [i, image] of all.entries()) {
    const small = nativeImage.createFromBuffer(nativeImage.createFromBuffer(image.toPNG()).resize({ width, height, quality: 'better' }).toPNG());
    const from = small.toBitmap(), left = (i % per) * (width + gap), top = Math.floor(i / per) * (height + gap);
    for (let y = 0; y < height; y++) from.copy(out, ((top + y) * full + left) * 4, y * width * 4, (y + 1) * width * 4);
  }
  return nativeImage.createFromBitmap(out, { width: full, height: rows * (height + gap) }).toJPEG(84);
}

/** Whether the page is longer than a window and a half, or draws on a canvas: then one picture does not show it. */
export const tellsMore = (run: Run) => run<boolean>(`${SCROLLER}.scrollHeight > innerHeight * 1.5 || Boolean(document.querySelector('canvas'))`);

/** One way down the page. The page is open at this size. */
export async function walk({ window, run, until }: Tools, size: Size): Promise<{ sheet: Buffer | null; faults: string[]; ground: { beside: string; picture: Buffer } | null }> {
  const web = window.webContents, faults = new Set<string>(), shots: NativeImage[] = [];
  const blank = { at: [] as number[] };
  let ground: { beside: string; picture: Buffer } | null = null;
  const long = await run<boolean>(`${SCROLLER}.scrollHeight > innerHeight * 1.1`);
  const stops = long ? STOPS : 1;
  for (let i = 0; i < stops && Date.now() < until; i++) {
    const down = stops === 1 ? 0 : Math.round((i / (stops - 1)) * 100);
    await run(`(() => { const e = ${SCROLLER}; e.scrollTo({ top: (e.scrollHeight - e.clientHeight) * ${down / 100}, behavior: 'instant' }); })()`);
    await pause(900);
    // The ready 3D scene alone, for computers that cannot draw it. Its first frame can take a while, and an empty one tells nothing.
    const kit = i ? '' : await run<string>("document.documentElement.classList.contains('no-3d') ? '' : document.querySelector('#scene') && document.querySelector('link[href$=\"site3d.css\"]')?.href || ''");
    if (kit) {
      const alone = await web.insertCSS('*, *::before, *::after { transition: none !important; } ::-webkit-scrollbar { display: none !important; } body > *:not(#scene) { visibility: hidden !important; } body > *:not(#scene) * { visibility: hidden !important; }', { cssOrigin: 'user' });
      for (let n = 0; n < 12 && !ground && Date.now() < until; n++) {
        await pause(n ? 400 : 150);
        const picture = await web.capturePage();
        if (!flat(await pixels(picture.resize({ width: 160 })))) ground = { beside: kit, picture: picture.toJPEG(80) };
      }
      await web.removeInsertedCSS(alone);
      await pause(150);
    }
    const shot = await web.capturePage();
    if (shot.isEmpty()) continue;
    shots.push(shot);
    const lines = await run<Line[]>(LINES);
    if (!lines.some((l) => !l.fixed)) blank.at.push(down);
    if (!i) for (const words of await run<string[]>(UNHIDDEN)) faults.add(`“${words}” has the attribute hidden and is seen all the same, because a rule in the CSS gives it a display. Add [hidden] { display: none !important; }.`);
    const menu = (await run<{ name: string; part: number }[]>(STAYS))[0], under = menu ? menu.part * size.height : 0;
    if (i && menu) faults.add(`On a ${size.name}, the menu “${menu.name}” stays over ${Math.round(menu.part * 100)}% of the window while the page scrolls, and nobody opened it. It is one line at most; what does not fit opens and closes with a button.`);
    const panels = await run<Panel[]>(`${PANELS}(${JSON.stringify(lines)})`);
    const css = await web.insertCSS(BARE, { cssOrigin: 'user' });
    await pause(120);
    let bare = await pixels(await web.capturePage());
    const readable = lines.filter((l) => l.fixed || l.y >= under);
    // A contrast near 1 mostly means that a busy computer gave the frame before, with the words still in it.
    for (let n = 0; n < 4 && hardToRead(readable, bare, size.width).some((w) => w.has < 1.5); n++) {
      await pause(400);
      bare = await pixels(await web.capturePage());
    }
    await web.removeInsertedCSS(css);
    // Words of one bar and one colour are one fault, and it says where they stand.
    // What an open menu covers is the menu's fault, not the colour's.
    const hard = hardToRead(readable, bare, size.width);
    for (const w of hard) {
      const same = w.fixed ? hard.filter((o) => o.fixed && o.color === w.color) : [w];
      if (same[0] === w) faults.add(`On a ${size.name}, ${down}% down the page, ${same.map((o) => `“${o.words}”`).join(', ')} ${same.length > 1 ? 'are' : 'is'} hard to read on what lies behind ${same.length > 1 ? 'them' : 'it'}${w.fixed ? ', in the bar that stays while the page scrolls' : ''} (colour ${w.color}, contrast ${Math.min(...same.map((o) => o.has)).toFixed(1)}, it needs ${w.needs}).`);
    }
    for (const { name, part, empty } of hidesScene(panels, bare, size)) faults.add(`On a ${size.name}, ${down}% down the page, the panel “${name}” ${empty ? `is empty and covers ${Math.round(part * 100)}% of the window, over the scene or picture behind it. A panel is only as large as its words, or it is not there at all.` : 'covers the whole window, so nothing of the scene or picture behind it is seen.'}`);
    for (const [words, over] of slidesUnder(lines)) faults.add(`On a ${size.name}, ${down}% down the page, “${words}” slides under “${over}”, and both can be seen.`);
  }
  // The same words at several stops are one fault.
  const seen = new Set<string>();
  const once = [...faults].filter((f) => { const key = f.replace(/\d+% down the page, |covers \d+%|\((?:colour|contrast).*/g, ''); return !seen.has(key) && seen.add(key); });
  return { sheet: shots.length > 1 ? await sheet(shots, size) : null, faults: once.slice(0, 6), ground };
}

/** What a visitor sees who asked for less motion, and one whose computer cannot draw in 3D. */
export async function gentler({ window, run, open, until }: Tools): Promise<string[]> {
  const faults: string[] = [], { debugger: tools } = window.webContents;
  if (Date.now() > until - 9000) return faults;
  tools.attach('1.3');
  try {
    await tools.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await open();
    await pause(2500);
    const [a, b] = [await window.webContents.capturePage(), (await pause(1500), await window.webContents.capturePage())];
    const [x, y] = [await pixels(a.resize({ width: 160 })), await pixels(b.resize({ width: 160 }))];
    let moved = 0;
    for (let i = 0; i < Math.min(x.data.length, y.data.length); i++) if (Math.abs(x.data[i] - y.data[i]) > 8) moved++;
    // What runs for ever further down the page is not in these pictures. Fading in place is fine.
    const endless = await run<boolean>(`document.getAnimations().some((a) => { const e = a.effect; return a.playState === 'running' && e && e.getTiming().iterations === Infinity && e.getKeyframes().some((k) => ['transform', 'translate', 'rotate', 'scale', 'left', 'top', 'offsetDistance', 'backgroundPosition'].some((p) => p in k && k[p] !== 'none')); })`);
    if (endless || moved > x.data.length / 400) faults.push('The page still moves by itself when the visitor asked for less motion (prefers-reduced-motion).');
    await tools.sendCommand('Emulation.setEmulatedMedia', { features: [] });
    if (!(await run<boolean>("Boolean(document.querySelector('canvas'))")) || Date.now() > until - 5000) return faults;
    await tools.sendCommand('Page.enable');
    const { identifier } = await tools.sendCommand('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
      window.__miloErrors = [];
      addEventListener('error', (e) => window.__miloErrors.push(e.message));
      addEventListener('unhandledrejection', (e) => window.__miloErrors.push(String(e.reason && e.reason.message || e.reason)));
      for (const C of [window.HTMLCanvasElement, window.OffscreenCanvas]) if (C) { const real = C.prototype.getContext; C.prototype.getContext = function (kind, ...more) { return /webgl|webgpu/.test(kind) ? null : real.call(this, kind, ...more); }; }
    })()` });
    await open();
    await pause(1500);
    const left = await run<{ words: number; errors: string[] }>('({ words: document.body.innerText.trim().length, errors: window.__miloErrors || [] })');
    // The words also have to hold on what stands there instead of the scene.
    const pale = new Set<string>();
    for (const part of [0, 0.3, 0.6]) {
      if (Date.now() > until - 3000) break;
      await run(`(() => { const e = ${SCROLLER}; e.scrollTo({ top: (e.scrollHeight - e.clientHeight) * ${part}, behavior: 'instant' }); })()`);
      await pause(700);
      const lines = await run<Line[]>(LINES), css = await window.webContents.insertCSS(BARE, { cssOrigin: 'user' });
      await pause(120);
      const bare = await pixels(await window.webContents.capturePage());
      await window.webContents.removeInsertedCSS(css);
      for (const w of hardToRead(lines, bare, await run<number>('innerWidth'))) pale.add(w.words);
    }
    if (pale.size) faults.push(`On a computer without 3D, ${[...pale].slice(0, 4).map((w) => `“${w}”`).join(', ')} ${pale.size > 1 ? 'are' : 'is'} hard to read on what stands there instead of the scene.`);
    await tools.sendCommand('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    if (left.errors.length || left.words < 40) faults.push(`On a computer without 3D the page breaks: ${left.errors[0]?.slice(0, 200) || 'hardly any words are left'}. It needs a picture or a calm ground instead.`);
  } finally {
    tools.detach();
  }
  return faults;
}
