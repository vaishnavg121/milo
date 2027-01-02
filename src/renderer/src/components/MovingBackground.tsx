import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { calmFor, type Moving } from '../../../shared/appearance';
import { onPhone } from '../device';
import { dotsOn, type Picture, type Zone } from '../look/dots';
import { useMilo } from '../state';

export const DOTS = { fine: { pitch: 5, grain: 0.31 }, finer: { pitch: 4, grain: 0.3 } } as const;
export const STRONG = { calm: 0.55, full: 1 } as const;
export const SPEED = { slow: 0.5, normal: 1 } as const;
/** No dot may stand closer to the next than this many pixels of the screen, or the grid shows stripes. */
const LEAST = 3.6;
/**
 * Pictures a second, and fewer on battery or where the computer cannot keep up. Drawing the dots is nearly free, but with
 * every picture the browser puts the whole window together again: 8 of them take about 4% of a small graphics chip.
 */
const FPS = [8, 5];
/** After a key or a scroll the dots wait this long, so that the whole computer is there for the words. */
const QUIET_MS = 1200;
const LOOK_MS = 700;

const quiet = (el: Element | null | undefined, x: number, y: number): Zone | null => {
  const b = el?.getBoundingClientRect();
  return b?.width && b.height ? [b.left + b.width / 2, b.top + b.height / 2, b.width / 2 + x, b.height / 2 + y] : null;
};
const NOWHERE: Zone = [0, -900, 1, 1];
/** Where words stand on the bare page. Null: a picture of its own is there, such as Milo's landscape. */
export function places(): { left: number; zones: Zone[] } | null {
  const view = document.querySelector('.chat-view, .phone-page');
  if (!view || document.querySelector('.landscape')) return null;
  const all = (selector: string) => [...view.querySelectorAll(selector)];
  const near = [quiet(view.querySelector('.chat-header h1, .phone-top h1')?.parentElement, 6, 8), quiet(view.querySelector('.chat-header-actions'), 4, 4), quiet(document.querySelector('.window-controls'), 4, 4)];
  const box = quiet(view.querySelector('.agent-configuration, .composer-area form, .chat-composer'), 10, 0);
  const begun = view.querySelector('.message');
  const frame = view.getBoundingClientRect();
  const far = begun && box ? [[box[0], frame.top + frame.height / 2, box[2], frame.height] as Zone] : all('.conversation-welcome :is(h2, p), .phone-hello :is(h2, p)').slice(0, 3).map((e) => quiet(e, 12, 10));
  return { left: Math.max(0, Math.round(document.querySelector('.desktop-main')?.getBoundingClientRect().left || 0)), zones: [...near.map((z) => z || NOWHERE), ...far.filter((z) => z !== null)] };
}

/** On battery they move less often. A low one is saved: Windows and Android do so from 20% on, too. */
export function useBattery(): 'plugged' | 'battery' | 'low' {
  const [state, setState] = useState<'plugged' | 'battery' | 'low'>('plugged');
  useEffect(() => {
    type Battery = EventTarget & { level: number; charging: boolean };
    let battery: Battery | null = null;
    const look = () => battery && setState(battery.charging ? 'plugged' : battery.level <= 0.2 ? 'low' : 'battery');
    void (navigator as Navigator & { getBattery?: () => Promise<Battery> }).getBattery?.().then((b) => {
      battery = b;
      look();
      for (const event of ['levelchange', 'chargingchange']) b.addEventListener(event, look);
    }, () => {});
    return () => void (battery && ['levelchange', 'chargingchange'].forEach((event) => battery!.removeEventListener(event, look)));
  }, []);
  return state;
}

/** The moving dots behind the start page and the chats. They hold still whenever nobody looks or the computer is needed. */
export function MovingBackground({ moving }: { moving: Moving }) {
  const { look } = useMilo();
  const canvas = useRef<HTMLCanvasElement>(null);
  const battery = useBattery();
  const now = useRef({ moving, look, calm: 0 });
  const redraw = useRef(() => {});
  now.current = { moving, look, calm: now.current.calm };
  // With the new colours at once, also while they spread over the window.
  useLayoutEffect(() => {
    now.current.calm = calmFor(look);
    redraw.current();
  }, [look, moving]);
  useEffect(() => {
    const el = canvas.current!;
    const paint = dotsOn(el);
    if (!paint) return;
    let t = Number(sessionStorage.getItem('milo.dots')) || Math.random() * 600;
    let where = places();
    let shape = JSON.stringify(where);
    const first = battery === 'plugged' ? 0 : 1;
    let busy = 0, last = 0, late = 0, level = first;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;
    const draw = () => {
      el.hidden = !where;
      if (!where) return;
      const { moving: m, look: l, calm } = now.current;
      const r = Math.min(devicePixelRatio, 2);
      const { pitch, grain } = DOTS[m.dots];
      const strong = STRONG[m.strength];
      // Nothing is drawn under the sidebar.
      const { left } = where;
      el.style.left = `${left}px`;
      el.style.width = `${innerWidth - left}px`;
      const picture: Picture = {
        width: innerWidth - left, height: innerHeight, r, left: 0, way: m.way,
        pitch: Math.max(pitch, LEAST / r), grain, strong, calm: Math.min(calm, strong), zones: where.zones.map(([x, ...rest]) => [x - left, ...rest]), dots: l.dots, ground: l.background, t,
      };
      paint(picture);
    };
    redraw.current = draw;
    const still = () =>
      document.hidden || !document.hasFocus() || battery === 'low' || level >= FPS.length || !where ||
      document.documentElement.dataset.reducedMotion === 'true' || performance.now() < busy;
    const next = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      if (still()) {
        last = 0;
        el.dataset.still = 'true';
        // Only the pause after a key ends by itself. Everything else tells when it is over.
        if (!document.hidden && performance.now() < busy) timer = setTimeout(next, busy - performance.now() + 20);
        return;
      }
      el.dataset.still = 'false';
      timer = setTimeout(() => (frame = requestAnimationFrame((at) => {
        const wanted = 1000 / FPS[level];
        if (last) {
          const took = at - last;
          t += (Math.min(took, 200) / 1000) * SPEED[now.current.moving.speed];
          // A computer that cannot keep up gets half as many pictures, and then a still one.
          late = Math.max(0, late + (took > wanted * 1.8 ? 1 : -0.5));
          if (late > 40) (level++, (late = 0));
        }
        last = at;
        draw();
        next();
      })), 1000 / FPS[level] - 8);
    };
    const wait = () => {
      const resting = performance.now() < busy;
      busy = performance.now() + QUIET_MS;
      if (!resting) next();
    };
    const measure = () => {
      if (document.hidden) return;
      const found = places();
      const s = JSON.stringify(found);
      if (s === shape) return;
      const empty = !where;
      where = found;
      shape = s;
      draw();
      if (empty) next();
    };
    const again = () => {
      level = first;
      late = 0;
      measure();
      next();
    };
    const listen: [EventTarget, string, () => void, AddEventListenerOptions?][] = [
      [window, 'focus', again], [window, 'blur', next], [document, 'visibilitychange', again], [window, 'resize', () => (measure(), draw())],
      [window, 'keydown', wait, { capture: true, passive: true }], [window, 'scroll', wait, { capture: true, passive: true }], [window, 'wheel', wait, { capture: true, passive: true }], [window, 'touchmove', wait, { capture: true, passive: true }],
    ];
    for (const [target, type, work, options] of listen) target.addEventListener(type, work, options);
    const looking = setInterval(measure, LOOK_MS);
    const motion = new MutationObserver(next);
    motion.observe(document.documentElement, { attributeFilter: ['data-reduced-motion'] });
    draw();
    next();
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      clearInterval(looking);
      motion.disconnect();
      for (const [target, type, work, options] of listen) target.removeEventListener(type, work, options);
      sessionStorage.setItem('milo.dots', String(t));
      redraw.current = () => {};
    };
  }, [battery]);
  return createPortal(<canvas ref={canvas} className="moving-dots" aria-hidden="true" data-phone={onPhone || undefined} />, document.body);
}
