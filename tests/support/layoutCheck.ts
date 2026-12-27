import type { ElectronApplication, Page } from '@playwright/test';
import { DEFAULT_TYPOGRAPHY } from '../../src/shared/typography';

export type LayoutFault = { kind: string; detail: string };

/**
 * Looks at the page as it is drawn and lists what a person would call broken: things on top of each other, cut off,
 * sticking out of their box, or squeezed. It knows nothing about Milo's parts, so it also finds faults in new ones.
 */
export function layoutFaults(page: Page): Promise<LayoutFault[]> {
  return page.evaluate(async () => {
    // Measured where things come to rest, not on their way.
    const moving = () => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.race([Promise.allSettled(moving().map((a) => a.finished)), new Promise((r) => setTimeout(r, 900))]);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    type Box = { left: number; top: number; right: number; bottom: number };
    const faults: { kind: string; detail: string }[] = [];
    const seen = new Set<string>();
    const add = (kind: string, detail: string) => {
      const text = detail.replace(/\s+/g, ' ').trim().slice(0, 220);
      if (!seen.has(kind + text)) faults.push({ kind, detail: text });
      seen.add(kind + text);
    };
    const styles = new Map<Element, CSSStyleDeclaration>();
    const css = (el: Element) => styles.get(el) || (styles.set(el, getComputedStyle(el)), styles.get(el)!);
    const name = (el: Element) => {
      const said = el.getAttribute('aria-label') || (el as HTMLElement).innerText || '';
      const first = typeof el.className === 'string' ? el.className.split(' ').slice(0, 2).join('.') : '';
      return `${el.tagName.toLowerCase()}${first ? `.${first}` : ''}${said ? ` “${said.trim().slice(0, 40)}”` : ''}`;
    };
    const cut = (a: Box, b: Box): Box => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
    const wide = (b: Box) => b.right - b.left;
    const high = (b: Box) => b.bottom - b.top;
    const screen: Box = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    const clips = (v: string) => v !== 'visible';
    const rolls = (v: string) => v === 'auto' || v === 'scroll';
    /** What is left of a box after everything around it has cut it, and who cut it without a way to scroll there. */
    const shownPart = (el: Element, box: Box, own = false) => {
      let left = cut(box, screen);
      let by: Element | null = null;
      let fixed = !own && css(el).position === 'fixed';
      for (let p = own ? el : el.parentElement; p && !fixed; p = p.parentElement) {
        const s = css(p);
        if (s.display === 'contents') continue;
        if (clips(s.overflowX) || clips(s.overflowY)) {
          const r = p.getBoundingClientRect();
          const inside = { left: r.left + p.clientLeft, top: r.top + p.clientTop, right: r.left + p.clientLeft + p.clientWidth, bottom: r.top + p.clientTop + p.clientHeight };
          const next = cut(left, { left: clips(s.overflowX) ? inside.left : -1e6, right: clips(s.overflowX) ? inside.right : 1e6, top: clips(s.overflowY) ? inside.top : -1e6, bottom: clips(s.overflowY) ? inside.bottom : 1e6 });
          const sideways = wide(left) - wide(next) > 2 && !rolls(s.overflowX);
          const upright = high(left) - high(next) > 2 && !rolls(s.overflowY);
          // What a scrolling list hides may also lie behind the edge of something further out.
          if (rolls(s.overflowX) && wide(left) - wide(next) > 2) return { part: next, by: null };
          if (rolls(s.overflowY) && high(left) - high(next) > 2) return { part: next, by: null };
          if (!by && (sideways || upright)) by = p;
          left = next;
        }
        fixed = s.position === 'fixed';
      }
      return { part: left, by };
    };
    const drawn = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 1.5 && r.height > 1.5 && (el as HTMLElement).checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && !el.closest('[inert]');
    };
    /** Popups lie over the page on purpose; only things in the same one are compared. */
    const LAYER = 'dialog, [role=dialog], [role=alertdialog], [role=tooltip], .anchored-popover, .composer-popover, .more-menu-list, [role=menu], [popover], .toast, .toast-region, .jump-latest, .xterm, .monaco-editor';
    const layer = (el: Element) => el.closest(LAYER);
    const top = (box: Box, el: Element) => {
      const hit = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
      return !hit || hit === el || el.contains(hit) || hit.contains(el);
    };
    const IGNORE = '.xterm, .monaco-editor, .milo-scene, .ambient-background, [data-decor], .sr-only, .visually-hidden, .skip-link, option, .mascot, .milo-host, svg.widget-graph *';
    const CONTROL = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=switch], [role=option], [role=menuitem]';

    if (document.documentElement.scrollWidth > innerWidth + 1) add('page wider than the window', `${document.documentElement.scrollWidth} of ${innerWidth}`);

    const all = [...document.body.querySelectorAll<HTMLElement>('*')].filter((el) => !el.closest(IGNORE));
    const controls = all.filter((el) => el.matches(CONTROL) && drawn(el));
    type Ink = { el: Element; owner: Element; box: Box; what: string };
    const ink: Ink[] = [];
    const painted = (el: Element) => {
      const s = css(el);
      return !/^(rgba\(.*, 0\)|transparent)$/.test(s.backgroundColor) || s.backgroundImage !== 'none' || (parseFloat(s.borderRightWidth) > 0 && !/, 0\)$/.test(s.borderRightColor) && parseFloat(s.borderBottomWidth) > 0);
    };

    for (const el of controls) {
      const r = el.getBoundingClientRect();
      const { part, by } = shownPart(el, r);
      if (wide(part) < 2 || high(part) < 2) {
        // Nothing of it can be seen, and nothing scrolls there.
        if (by && !el.closest('[aria-hidden=true]') && !css(el).opacity.startsWith('0')) add('hidden behind an edge', `${name(el)} in ${name(by)}`);
        continue;
      }
      if (by) add('cut off', `${name(el)} by ${name(by)}: ${Math.round(wide(part))}×${Math.round(high(part))} of ${Math.round(r.width)}×${Math.round(r.height)}`);
      ink.push({ el, owner: el, box: part, what: 'control' });
      if (el.matches('input, textarea, select')) continue;
      // What is inside must fit: an icon keeps its size, and text that is too long ends with "…".
      for (const kid of el.querySelectorAll('svg, img')) {
        if (!drawn(kid) || kid.closest('[data-decor]')) continue;
        const k = kid.getBoundingClientRect();
        if (k.right > r.right + 1 || k.left < r.left - 1 || k.bottom > r.bottom + 1 || k.top < r.top - 1) add('icon outside its button', `${name(el)}`);
        const asked = Number(kid.getAttribute('width'));
        if (asked && css(kid).width !== 'auto' && k.width < asked * 0.8 && Math.abs(k.width - k.height) > 1.5) add('squashed icon', `${name(el)} ${Math.round(k.width)}×${Math.round(k.height)}`);
      }
      if (painted(el) && r.width < 20 && !el.matches('[role=switch], [role=radio]')) add('squashed button', `${name(el)} ${Math.round(r.width)}×${Math.round(r.height)}`);
    }

    // The knob of a switch stays inside its track.
    for (const el of controls.filter((c) => c.matches('input[role=switch]'))) {
      const s = getComputedStyle(el, '::after');
      if (s.content === 'none') continue;
      const [w, h] = [parseFloat(s.width), parseFloat(s.height)];
      const move = (s.translate === 'none' ? '0px' : s.translate).split(' ').map((v, i) => (v.endsWith('%') ? (parseFloat(v) / 100) * (i ? h : w) : parseFloat(v)));
      const x = parseFloat(s.left) + (move[0] || 0);
      const y = parseFloat(s.top) + (move[1] || 0);
      if (x < 0 || y < 0 || x + w > el.clientWidth + 1 || y + h > el.clientHeight + 1 || Math.abs(y + h / 2 - el.clientHeight / 2) > 1.5) add('knob outside its switch', name(el));
    }

    // Headings and paragraphs of one page begin at the same place, or clearly further in.
    const starts = all.filter((el) => el.matches('.settings-content :is(h1, h2, h3, p)') && drawn(el) && !el.closest('.control-card, .page-row, [role=dialog], button, .settings-card, article, .connection-card'));
    for (const el of starts) {
      const x = el.getBoundingClientRect().left + parseFloat(css(el).paddingLeft);
      const first = starts[0].getBoundingClientRect().left + parseFloat(css(starts[0]).paddingLeft);
      if (Math.abs(x - first) > 0.8 && Math.abs(x - first) < 13) add('slightly out of line', `${name(el)} ${Math.round(x - first)}px beside ${name(starts[0])}`);
    }

    // Text as it is drawn.
    for (const el of all) {
      if (el.matches('input, textarea, select, script, style')) continue;
      const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent!.trim());
      if (!own.length || !drawn(el)) continue;
      const s = css(el);
      if (el.matches('details:not([open])')) continue;
      // Only for screen readers.
      if (s.clipPath !== 'none' && s.position === 'absolute') continue;
      const range = document.createRange();
      const lines: DOMRect[] = [];
      for (const n of own) {
        range.selectNodeContents(n);
        lines.push(...range.getClientRects());
      }
      const box = lines.reduce<Box>((b, l) => ({ left: Math.min(b.left, l.left), top: Math.min(b.top, l.top), right: Math.max(b.right, l.right), bottom: Math.max(b.bottom, l.bottom) }), { left: 1e6, top: 1e6, right: -1e6, bottom: -1e6 });
      // The nearest one that shortens long text on purpose.
      let short: Element | null = el;
      for (let i = 0; short && i < 4 && !(css(short).textOverflow === 'ellipsis' || css(short).webkitLineClamp !== 'none'); i++) short = short.parentElement;
      if (short && !(css(short).textOverflow === 'ellipsis' || css(short).webkitLineClamp !== 'none')) short = null;
      const { part, by } = shownPart(el, box, true);
      if (wide(part) < 1 || high(part) < 1) continue;
      if (short) {
        const room = short.getBoundingClientRect().width;
        if ((short as HTMLElement).scrollWidth > (short as HTMLElement).clientWidth + 1 && room < 3 * parseFloat(s.fontSize)) add('text squeezed to nothing', `${name(el)} has ${Math.round(room)}px`);
      } else if (by && wide(box) - wide(part) > 3) add('text cut off', `${name(el)} by ${name(by)}`);
      else if (by && high(box) - high(part) > 5) add('text cut off', `${name(el)} by ${name(by)}, in height`);
      const button = el.closest('button, [role=tab], a.button');
      if (button && !short) {
        const b = button.getBoundingClientRect();
        if (box.right > b.right + 1 || box.left < b.left - 1) add('text wider than its button', name(button));
        else if (painted(button) && Math.min(b.right - box.right, box.left - b.left) < 3) add('no padding in button', `${name(button)}: ${Math.round(box.left - b.left)} left, ${Math.round(b.right - box.right)} right`);
      }
      for (const l of lines) {
        const line = cut(l, part);
        // A line box is taller than its letters.
        const spare = high(l) * 0.2;
        if (wide(line) > 2 && high(line) > 2) ink.push({ el, owner: button || el, box: { ...line, top: line.top + spare, bottom: line.bottom - spare }, what: 'text' });
      }
    }

    // Two things in the same place.
    const roll = (el: Element) => {
      for (let p = el.parentElement; p; p = p.parentElement) if (rolls(css(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return p;
      return null;
    };
    const stays = (el: Element) => {
      for (let p: Element | null = el; p; p = p.parentElement) if (css(p).position === 'sticky') return p;
      return null;
    };
    ink.sort((a, b) => a.box.top - b.box.top);
    const free = (i: Ink) => css(i.el).pointerEvents === 'none';
    for (let i = 0; i < ink.length; i++)
      for (let j = i + 1; j < ink.length && ink[j].box.top < ink[i].box.bottom; j++) {
        const [a, b] = [ink[i], ink[j]];
        if (a.owner === b.owner || a.el.contains(b.el) || b.el.contains(a.el) || a.owner.contains(b.owner) || b.owner.contains(a.owner)) continue;
        const both = cut(a.box, b.box);
        if (wide(both) < 3 || high(both) < 3) continue;
        if (layer(a.el) !== layer(b.el)) continue;
        // A small button inside a field, such as "clear", belongs there. So does the label of a field.
        const field = [a, b].find((x) => x.el.matches('input, textarea, select'));
        const other = field === a ? b : a;
        if (field && (other.el.closest('label') === field.el.closest('label') || (other.box.left >= field.box.left - 1 && other.box.right <= field.box.right + 1 && other.what === 'control'))) continue;
        if (free(a) || free(b)) continue;
        // The buttons of a row that is itself a button; its words are compared on their own.
        const holds = (x: Ink, y: Ink) => {
          const [o, n] = [x.el.getBoundingClientRect(), y.owner.getBoundingClientRect()];
          return x.what === 'control' && y.owner.matches(CONTROL) && o.left <= n.left + 4 && o.right >= n.right - 4 && o.top <= n.top + 4 && o.bottom >= n.bottom - 4;
        };
        if (holds(a, b) || holds(b, a)) continue;
        // What scrolls away under something that stays, such as the message box.
        const [ra, rb] = [roll(a.el), roll(b.el)];
        const [sa, sb] = [stays(a.el), stays(b.el)];
        if (sa !== sb && ((sa && top(both, a.owner)) || (sb && top(both, b.owner)) || !(top(both, a.owner) || top(both, b.owner)))) continue;
        if (ra !== rb && ((ra && !top(both, a.owner)) || (rb && !top(both, b.owner)))) continue;
        // Behind a picture of a page or a cover: not visible at all.
        if (!top(a.box, a.owner) && !top(b.box, b.owner) && !top(both, a.owner) && !top(both, b.owner)) continue;
        add('on top of each other', `${name(a.owner)} and ${name(b.owner)} (${Math.round(wide(both))}×${Math.round(high(both))})`);
      }

    // Out of its box: the nearest thing around it that is drawn as a surface.
    for (const { el, owner, box, what } of ink) {
      if (what === 'text' && owner !== el) continue;
      if (css(el).position === 'absolute' || css(el).position === 'fixed') continue;
      // Meant to stand in the gap below, such as "Copy" under a message.
      if (parseFloat(css(el).marginBottom) < -8) continue;
      let p = el.parentElement;
      while (p && p !== document.body && !painted(p)) p = /fixed|absolute/.test(css(p).position) ? null : p.parentElement;
      if (!p || p === document.body) continue;
      const r = p.getBoundingClientRect();
      const over = Math.max(box.right - r.right, r.left - box.left, box.bottom - r.bottom, r.top - box.top);
      if (over > 1.5) add('sticks out of its box', `${name(el)} by ${Math.round(over)}px out of ${name(p)}`);
      else if (what === 'control' && painted(el) && parseFloat(css(p).borderTopLeftRadius) > 10 && !el.matches('input, textarea') && r.width - wide(box) > 24) {
        const gap = Math.min(r.right - box.right, box.left - r.left);
        if (gap < 3) add('touches the edge of its box', `${name(el)} ${Math.round(gap)}px from the edge of ${name(p)}`);
      }
    }
    return faults;
  });
}

export type LayoutView = { width: number; height: number; zoom?: number; comic?: boolean; split?: number; sidebar?: 'expanded' | 'collapsed'; sidebarWidth?: number };
export type FoundFault = LayoutFault & { where: string; at: string };

const say = (v: LayoutView) =>
  [`${v.width}×${v.height}`, v.zoom && v.zoom !== 1 && `zoom ${v.zoom}`, v.comic && 'Comic Sans', v.split && `tools ${v.split}%`, v.sidebar, v.sidebarWidth && `sidebar ${v.sidebarWidth}`].filter(Boolean).join(', ');

/** Brings Milo into a size, a zoom, a font and a place for its dividers, the same way his settings do. */
export async function showLayout(app: ElectronApplication, page: Page, v: LayoutView) {
  const font = v.comic ? 'Comic Sans MS' : null;
  await page.evaluate(async (wanted) => {
    const done = await (window as any).milo.invoke('preferences.update', wanted);
    if (!done.ok) throw Error(done.error);
  }, {
    zoomFactor: v.zoom ?? 1,
    dockSize: v.split ?? 50,
    sidebarMode: v.sidebar ?? 'expanded',
    sidebarWidth: v.sidebarWidth ?? 244,
    typography: { ...DEFAULT_TYPOGRAPHY, ui: font, chat: font },
  });
  await app.evaluate(({ BrowserWindow }, [w, h]) => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win.isMaximized()) win.unmaximize();
    win.setContentSize(w, h);
    win.webContents.send('milo:changed');
  }, [v.width, v.height] as const);
  await page.waitForFunction((w) => Math.abs(innerWidth - w) < 3, v.width / (v.zoom ?? 1), { timeout: 5000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
}

/** Looks at what is open now, in each of the views or, without any, as it stands. Pictures of faults go to `MILO_LAYOUT_SHOTS`. */
export async function sweepLayout(app: ElectronApplication, page: Page, where: string, views: LayoutView[], found: FoundFault[]) {
  for (const v of views.length ? views : [null]) {
    if (v) await showLayout(app, page, v);
    const at = v ? say(v) : 'as it stands';
    const plain = (f: LayoutFault) => f.kind + f.detail.replace(/\d+/g, '');
    const fresh = (await layoutFaults(page)).filter((f) => !found.some((old) => old.where === where && plain(old) === plain(f)));
    found.push(...fresh.map((f) => ({ ...f, where, at })));
    const shots = process.env.MILO_LAYOUT_SHOTS;
    if (shots && fresh.length) await page.screenshot({ path: `${shots}/${`${where} ${at}`.replace(/[^\w]+/g, '-')}.png` });
  }
}
export const listFaults = (found: FoundFault[]) => found.map((f) => `${f.where} | ${f.at} | ${f.kind}: ${f.detail}`);
