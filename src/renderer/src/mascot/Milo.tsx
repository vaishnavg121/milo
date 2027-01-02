import { useEffect, useRef, useState } from 'react';
import { FRAMES, HEIGHT, STILL, WIDTH, pose, type Look, type Move } from './sprite';

export type { Look, Move } from './sprite';

export const INK: Record<string, string> = { e: '#14231b', w: '#ffffff', c: '#f2a48f', m: '#b4524d', y: '#f0bd4a', b: '#cfe9f5', B: '#79b7df', p: '#f6f3e8', k: '#8d8f86', t: '#98a4ad', T: '#6f7b84', r: '#e0635c', R: '#b8453f', n: '#a5764c' };
const TINTED = { g: '--milo-body', d: '--milo-shade', l: '--milo-belly', s: '--milo-spikes', q: '--milo-shade' };
/** His face alone, for small places: where it lies in a drawing. */
const FACE = { x: 8, y: 9, width: 16, height: 11 };

/** Something to redraw a few times a second. One clock for everything, and none while Milo is not on screen. */
const beats = new Set<() => void>();
let clock: ReturnType<typeof setInterval> | undefined;
export function onBeat(beat: () => void) {
  beats.add(beat);
  clock ??= setInterval(() => {
    if (document.visibilityState === 'visible' && document.documentElement.dataset.paused !== 'true') for (const b of beats) b();
  }, 110);
  return () => {
    beats.delete(beat);
    if (!beats.size) {
      clearInterval(clock);
      clock = undefined;
    }
  };
}
export const isStill = () => document.documentElement.dataset.reducedMotion === 'true';

/** Redraws when the theme changes the colours, without looking for them in every frame. */
export function onTheme(redraw: () => void) {
  const watch = new MutationObserver(redraw);
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme', 'data-reduced-motion'] });
  return () => watch.disconnect();
}

/** The dinosaur. He is a picture: what he shows is always said in words beside him as well. */
export function Milo({ move = 'idle', look, size = 4, face = false, className = '' }: { move?: Move; look?: Look; /** Screen pixels for one art pixel. */ size?: number; face?: boolean; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef({ move, look });
  now.current = { move, look };
  const draw = useRef<() => void>(() => {});
  useEffect(() => {
    const pen = canvas.current!.getContext('2d')!;
    let colours: Record<string, string> = {};
    let frame = 0;
    let shown = '';
    const paint = () => {
      const still = isStill();
      // A face only blinks now and then; the whole dinosaur moves all the time.
      const f = still ? STILL : face ? (frame % 40 === 39 ? 6 : STILL) : frame % FRAMES;
      const key = `${now.current.move}${now.current.look}${f}`;
      if (key === shown) return;
      shown = key;
      const grid = pose(now.current.move, f, now.current.look);
      const [ox, oy] = face ? [FACE.x, FACE.y] : [0, 0];
      pen.clearRect(0, 0, WIDTH, HEIGHT);
      for (const y in grid)
        for (const x in grid[y]) {
          const px = Number(x) - ox;
          const py = Number(y) - oy;
          if (face && (px < 0 || py < 0 || px >= FACE.width || py >= FACE.height || (py > 9 && grid[y][x] !== 's'))) continue;
          pen.fillStyle = colours[grid[y][x]];
          pen.fillRect(px, py, 1, 1);
        }
    };
    const recolour = () => {
      // Where he stands: a small picture of Milo has other colours than the window.
      const root = getComputedStyle(canvas.current!);
      const outline = root.getPropertyValue('--faint').trim();
      colours = { ...INK, ...Object.fromEntries(Object.entries(TINTED).map(([k, name]) => [k, root.getPropertyValue(name).trim()])) };
      // Thought bubbles and Zs are drawn on the page itself, where white would not show in a light theme.
      if (document.documentElement.dataset.theme === 'light' && ['think', 'sleep', 'coffee'].includes(now.current.move)) colours.w = outline;
      shown = '';
      paint();
    };
    draw.current = recolour;
    recolour();
    const stops = [onTheme(recolour), onBeat(() => {
      frame++;
      if (!isStill() || !shown) paint();
    })];
    return () => stops.forEach((stop) => stop());
  }, [face]);
  useEffect(() => draw.current(), [move, look]);
  const [w, h] = face ? [FACE.width, FACE.height] : [WIDTH, HEIGHT];
  return <canvas ref={canvas} aria-hidden="true" data-move={move} data-look={look} className={`milo-sprite ${className}`} width={w} height={h} style={{ width: w * size, height: h * size }} />;
}

/** Milo on an empty page: clearly the star of it, and smaller in a low window. Whole steps keep his pixels sharp. */
export function useHomeSize() {
  const fit = () => (innerHeight < 700 ? 4 : 5);
  const [size, setSize] = useState(fit);
  useEffect(() => {
    const put = () => setSize(fit());
    addEventListener('resize', put);
    return () => removeEventListener('resize', put);
  }, []);
  return size;
}
