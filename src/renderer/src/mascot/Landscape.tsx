import { useEffect, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { isStill, onBeat, onTheme } from './Milo';

/** Screen pixels for one art pixel, and the art pixels of ground under Milo's feet. */
export const ART = 5;
const GROUND = 22;
/** Where the ground starts, in screen pixels from the top of a stage of this height. */
export const groundAt = (height: number) => (Math.floor(height / ART) - GROUND) * ART;

export type World = {
  /** What stands on the left: a camp fire for the talk, a drawing board for the plan, a crane, a lab, a wall being painted, or bunting when it is ready. */
  place: 'camp' | 'board' | 'site' | 'lab' | 'paint' | 'ready';
  /** How far along its stages the project is, from 0 to 1: the sun or the moon stands there, and the sky warms up. */
  way: number;
  /** The house has one floor for each step. */
  floors: { done: number; working: number; total: number };
  weather: 'clear' | 'rain' | 'night';
  /** The user writes or reads: the fire burns, whatever the place. */
  talking: boolean;
  /** Screen pixels at the right that something else covers. */
  inset: number;
  /** Somebody works, so smoke rises and clouds move. */
  lively: boolean;
};
const MOST_FLOORS = 8;
/** The same scattered number for the same `i`, from 0 to `n`. */
const strewn = (i: number, n: number) => Math.floor((((Math.sin(i * 127.1 + 3.7) * 43758.5453) % 1) + 1) % 1 * n);

/** What stands on the left in each place, for its shadow: middle, width and height. */
const CAST: Record<World['place'], [number, number, number][]> = {
  camp: [[4, 9, 5], [32, 9, 5]], board: [[18, 35, 30]], site: [[14, 24, 12], [32, 9, 6]], lab: [[18, 36, 18]], paint: [[17, 34, 26]], ready: [[1, 2, 30], [41, 2, 30]],
};
/**
 * Buttons and cards take their light from where the sun or moon stands (styles/moonlight.css), here as a part of the
 * window's width. It always counts as coming from above: lit from below, a raised button would look pressed. Every
 * change restyles the whole window, so it goes in steps.
 */
function lean(at: number | null) {
  const root = document.documentElement.style;
  if (at === null) {
    root.removeProperty('--light-x');
    root.removeProperty('--light-y');
    return;
  }
  const x = Math.round(Math.min(0.6, Math.max(-0.6, (0.5 - at) * 1.6)) * 5) / 5;
  if (root.getPropertyValue('--light-x') === String(x)) return;
  root.setProperty('--light-x', String(x));
  root.setProperty('--light-y', Math.sqrt(1 - x * x).toFixed(2));
}

/**
 * The pixel world behind Milo: night in dark themes, day in light ones, in the colours of the theme. It tells how the
 * project goes. It fills the whole window behind everything else, with the user's own background as its sky; `stage` is
 * the part where Milo walks, and everything in the world stands where that part has it.
 */
export function Landscape({ world, stage, strong = false }: { world: World; stage: RefObject<HTMLElement | null>; /** As clear as Milo himself; otherwise only a hint behind the work. */ strong?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef(world);
  now.current = world;
  const redraw = useRef(() => {});
  useEffect(() => {
    const at = canvas.current!;
    const pen = at.getContext('2d')!;
    let beat = 0;
    /** The sun and the sky follow slowly. */
    let way = now.current.way;
    let colour: Record<string, string> = {};
    const recolour = () => {
      const root = getComputedStyle(document.documentElement);
      const name = (n: string) => root.getPropertyValue(n).trim();
      const day = document.documentElement.dataset.theme === 'light';
      const mix = (percent: number) => `color-mix(in srgb, ${name('--milo-body')} ${percent}%, ${name('--bg')})`;
      colour = {
        star: name('--faint'), light: day ? '#f0bd4a' : name('--milo-belly'), rim: day ? '#fff6d8' : name('--milo-belly'), flower: name('--milo-spikes'), day: day ? '1' : '', body: name('--milo-body'), shade: name('--milo-shade'),
        far: mix(day ? 11 : 9), mid: mix(day ? 19 : 18), near: mix(day ? 32 : 33), grass: mix(day ? 40 : 46), edge: mix(day ? 50 : 58), cloud: day ? '#ffffff' : mix(15), rain: day ? '#8fb4cf' : '#58758a',
        wall: day ? '#ead9bd' : '#8a7a63', wall2: day ? '#dcc7a5' : '#7a6b56', plan: mix(day ? 24 : 24), window: '#f6cf6a', dim: day ? '#a9b7bd' : '#3b4a4d', roof: name('--milo-shade'), brick: mix(day ? 62 : 72), brick2: mix(day ? 74 : 58), belly: name('--milo-belly'),
      };
      paint();
    };
    const paint = () => {
      const on = stage.current?.getBoundingClientRect();
      if (!on) return;
      const w = Math.floor(on.width / ART);
      const h = Math.floor(on.height / ART);
      if (w < 20 || h < 30) return;
      // The window in art pixels, placed so that its grid meets the stage.
      const ox = Math.ceil(on.left / ART);
      const oy = Math.ceil(on.top / ART);
      const [full, high] = [Math.ceil(innerWidth / ART) + 2, Math.ceil(innerHeight / ART) + 2];
      if (at.width !== full || at.height !== high) {
        at.width = full;
        at.height = high;
        at.style.width = `${full * ART}px`;
        at.style.height = `${high * ART}px`;
      }
      at.style.translate = `${on.left - ox * ART}px ${on.top - oy * ART}px`;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, full, high);
      pen.setTransform(1, 0, 0, 1, ox, oy);
      const [x0, x1] = [-ox, full - ox];
      const down = high - oy;
      const it = now.current;
      const ground = h - GROUND;
      const open = w - Math.round(it.inset / ART);
      const box = (c: string, x: number, y: number, bw: number, bh: number) => {
        pen.fillStyle = c;
        pen.fillRect(Math.round(x), Math.round(y), bw, bh);
      };
      const mx = Math.round(30 + (open - 74) * way);
      const my = Math.round(44 - Math.sin(Math.PI * (0.2 + way * 0.6)) * 14 + 8);
      const lit = it.weather !== 'rain';
      lean(lit ? (on.left + mx * ART) / innerWidth : 0.5);
      // Rings of light, stronger the further the project has come.
      if (lit)
        for (const [r, alpha] of [[46, 0.03], [32, 0.045], [21, 0.07], [14, 0.1]]) {
          pen.globalAlpha = alpha * (0.6 + way * 0.5) * (colour.day ? 1.5 : 1);
          for (let y = -r; y < r; y += 2) {
            const half = Math.floor(Math.sqrt(r * r - y * y) / 2) * 2;
            box(colour.light, mx - half, my + y, half * 2, 2);
          }
        }
      pen.globalAlpha = 1;
      /** How much light reaches this column, and a bright edge there. */
      const edge = (x: number, y: number, alpha: number, reach: number) => {
        if (!lit) return;
        pen.globalAlpha = alpha * Math.max(0, 1 - Math.abs(x - mx) / reach);
        box(colour.rim, x, y, 1, 1);
        pen.globalAlpha = 1;
      };
      const stars = colour.day ? 0 : it.weather === 'rain' ? 6 : it.weather === 'night' ? 36 : Math.round(22 - way * 10);
      for (let i = 0; i < stars; i++) {
        const [x, y] = [x0 + strewn(i, open - x0), 4 + strewn(i + 500, h * 0.5)];
        // None behind the words at the top left.
        if ((beat + i * 7) % 60 > 4 && (x < -2 || x > 84 || y > 26)) box(colour.star, x, y, 1, 1);
      }
      if (lit) {
        for (let y = -8; y < 9; y++) for (let x = -8; x < 9; x++) if (x * x + y * y < 54 && (colour.day || (x - 5) ** 2 + (y + 4) ** 2 > 58)) box(colour.light, mx + x, my + y, 1, 1);
      }
      for (let i = 0; i < (it.weather === 'rain' ? 6 : 3); i++) {
        const x = ((i * 71 + 20 + beat * (0.05 + i * 0.02)) % (full + 40)) - 30 + x0;
        const y = 30 + ((i * 17) % 30);
        box(colour.cloud, x + 4, y - 3, 11, 3);
        box(colour.cloud, x, y, 22, 4);
      }
      for (let x = x0; x < x1; x++) {
        const [far, mid] = [ground - 37 - Math.sin(x / 29) * 6, ground - 19 - Math.sin(x / 37 + 2) * 5];
        box(colour.far, x, far, 1, 40);
        edge(x, far, 0.28, 90);
        box(colour.mid, x, mid, 1, 20 + 8);
        edge(x, mid, 0.22, 110);
      }
      box(colour.grass, x0, ground, full, 2);
      box(colour.edge, x0, ground + 2, full, 1);
      box(colour.near, x0, ground + 3, full, down);
      for (let i = 0; i < 70; i++) box(colour.grass, x0 + strewn(i, full), ground + 6 + strewn(i + 300, Math.max(15, down - ground - 8)), 2, 1);
      const trees: [number, number, number][] = [];
      for (let i = Math.floor(x0 / 26); i < x1 / 26 + 1; i++) {
        const x = i * 26 + 1;
        // Room for what stands left and right.
        if ((x > 6 && x < 52) || (it.floors.total > 0 && x > open - 58 && x < open + 2)) continue;
        trees.push([x, 12 + (Math.abs(i * 7) % 8), i]);
      }
      if (lit) {
        // A pool of light on the grass, and on it the shadows, which lean away from the sun or moon.
        pen.globalAlpha = 0.04;
        for (const [r, deep] of [[96, 20], [70, 14], [44, 8]])
          for (let y = 0; y < deep; y++) {
            const half = Math.round((r * Math.sqrt(1 - (y / deep) ** 2)) / 2) * 2;
            box(colour.rim, mx - half, ground + 3 + y, half * 2, 1);
          }
        const shadow = (x: number, wide: number, tall: number, narrow: number) => {
          const slant = Math.min(2.4, Math.max(-2.4, (x - mx) / 46));
          const long = Math.min(16, Math.round(tall * 0.55));
          pen.globalAlpha = colour.day ? 0.13 : 0.26;
          for (let r = 0; r < long; r++) {
            const now = Math.max(2, Math.round(wide * (1 - (narrow * r) / long)));
            box('#000000', x - now / 2 + slant * r, ground + 1 + r, now, 1);
          }
        };
        for (const [x, tall] of trees) shadow(x, 9, tall + 4, 0.8);
        if (it.floors.total && it.floors.done) shadow(open - 28, 28, 30, 0.1);
        for (const [x, wide, tall] of it.talking ? CAST.camp : CAST[it.place]) shadow(14 + x, wide, tall, 0);
        for (const x of standing()) shadow((x - on.left) / ART, 14, 24, 0.25);
        pen.globalAlpha = 1;
      }
      for (const [x, tall, i] of trees) {
        const sway = it.lively && (beat + Math.abs(i) * 5) % 24 < 3 ? 1 : 0;
        for (let r = 0; r < tall; r++) {
          const wide = 1 + 2 * Math.floor(((r % 6) + r / 3) / 1.6);
          const from = x - (wide >> 1) + (r < 4 ? sway : 0);
          box(colour.near, from, ground - 4 - tall + r, wide, 1);
          edge(mx < x ? from : from + wide - 1, ground - 4 - tall + r, 0.4, 130);
        }
        box('#8d6244', x - 1, ground - 4, 2, 4);
      }
      if (it.floors.total) house(box, open - 42, ground, it);
      place(box, 14, ground, it);
      for (let i = Math.floor(x0 / 23); i < x1 / 23; i++) box([colour.flower, colour.edge, colour.belly][Math.abs(i) % 3], i * 23 + 6, ground - 2, 2, 2);
      pen.globalAlpha = 0.6;
      if (it.weather === 'rain') for (let i = 0; i < 70; i++) box(colour.rain, x0 + ((i * 37 + beat) % full), -oy + ((i * 23 + beat * 5) % (ground + oy)), 1, 3);
      pen.globalAlpha = 1;
      if (it.place === 'ready' && it.weather === 'clear') for (let k = 0; k < 2; k++) rocket(box, open * (0.36 + k * 0.26), 46 + k * 16, beat + k * 9);
    };
    /** Where Milo and the agents stand, in screen pixels. Nobody casts a shadow while the user talks: Milo sits on the message box. */
    const standing = () => (now.current.talking ? [] : [...stage.current!.querySelectorAll('.milo-walker, .stage-agent > .robot')].map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => Math.round(r.left + r.width / 2)));
    let stood = '';
    type Box = (c: string, x: number, y: number, bw: number, bh: number) => void;
    /** One floor for each step: drawn in outline, built, or with a scaffold and a crane while someone builds it. */
    const house = (box: Box, x: number, ground: number, it: World) => {
      const total = Math.min(MOST_FLOORS, it.floors.total);
      const share = (n: number) => Math.floor((n / it.floors.total) * total);
      const done = it.floors.done >= it.floors.total ? total : share(it.floors.done);
      const building = it.floors.working ? Math.max(1, share(it.floors.working)) : 0;
      const high = Math.min(8, Math.floor((ground - 62) / total));
      if (high < 4) return;
      for (let i = 0; i < total; i++) {
        const y = ground - (i + 1) * high;
        if (i < done) {
          box(i % 2 ? colour.wall : colour.wall2, x, y, 28, high);
          for (let k = 0; k < 3; k++) box(it.place === 'ready' || (it.lively && (i * 3 + k + (beat >> 4)) % 5 < 3) ? colour.window : colour.dim, x + 4 + k * 8, y + 2, 4, Math.max(2, high - 4));
        } else if (i < done + building) {
          const rows = 1 + ((beat >> 2) % high);
          box(colour.wall2, x, y + high - rows, 28, rows);
          for (let k = 0; k < 4; k++) box('#a5764c', x - 1 + k * 9.6, y, 1, high);
          box('#a5764c', x - 2, y, 32, 1);
        } else {
          for (let k = 0; k < 28; k += 4) box(colour.plan, x + k, y, 2, 1);
          box(colour.plan, x, y, 1, high);
          box(colour.plan, x + 27, y, 1, high);
        }
      }
      if (done) box('#7b5236', x + 12, ground - Math.min(6, high), 4, Math.min(6, high));
      if (done === total) {
        for (let r = 0; r < 8; r++) box(colour.roof, x - 2 + r * 2, ground - total * high - 1 - r, 32 - r * 4, 1);
        const flag = (beat >> 1) % 2;
        box('#98a4ad', x + 13, ground - total * high - 18, 1, 10);
        box('#f0bd4a', x + 14, ground - total * high - 18 + flag, 6, 4);
      } else if (building) {
        const top = Math.max(26, ground - total * high - 10);
        box('#e0a83c', x + 33, top, 2, ground - top);
        box('#e0a83c', x + 6, top, 32, 2);
        const drop = 6 + ((beat >> 1) % 10);
        const trolley = x + 9 + (((beat >> 3) % 8) > 3 ? 8 : 0);
        box(colour.star, trolley, top + 2, 1, drop);
        box(colour.brick, trolley - 2, top + 2 + drop, 5, 3);
      }
    };
    const place = (box: Box, x: number, ground: number, it: World) => {
      if (it.talking || it.place === 'camp') {
        // Two logs to sit on, and the fire between them.
        const f = beat % 6 >> 1;
        box('#7b5236', x, ground - 4, 9, 4);
        box('#a5764c', x, ground - 4, 2, 4);
        box('#7b5236', x + 28, ground - 4, 9, 4);
        box('#a5764c', x + 35, ground - 4, 2, 4);
        pen.globalAlpha = 0.14;
        box('#f0bd4a', x + 6 - f, ground - 20 - f, 25 + f * 2, 20 + f);
        pen.globalAlpha = 1;
        box('#8d6244', x + 13, ground - 2, 11, 2);
        box('#e0635c', x + 14, ground - 7 - f, 9, 5 + f);
        box('#f0bd4a', x + 15 + (f % 2), ground - 10 + f, 6, 7 - f);
        box('#f6e3a1', x + 17, ground - 5, 3, 3);
        for (let i = 0; i < 3; i++) box('#f0bd4a', x + 14 + ((i * 5 + beat) % 9), ground - 14 - ((beat + i * 6) % 16), 1, 1);
        return;
      }
      if (it.place === 'board') {
        box('#a5764c', x + 4, ground - 30, 1, 30);
        box('#a5764c', x + 32, ground - 30, 1, 30);
        box('#a5764c', x + 1, ground - 31, 35, 23);
        box(colour.plan, x + 2, ground - 30, 33, 21);
        // The drawing grows line by line.
        const lines: [number, number, number, number][] = [[6, 16, 25, 1], [8, 8, 1, 8], [22, 8, 1, 8], [8, 8, 15, 1], [11, 11, 3, 5], [26, 5, 1, 11], [17, 11, 3, 2], [6, 3, 12, 1]];
        const drawn = it.lively ? 1 + ((beat >> 3) % lines.length) : lines.length;
        for (const [a, b, c, d] of lines.slice(0, drawn)) box(colour.belly, x + 2 + a, ground - 30 + b, c, d);
      }
      if (it.place === 'site') {
        for (let r = 0; r < 4; r++) for (let k = 0; k < 4 - r; k++) box(r % 2 ? colour.brick2 : colour.brick, x + 2 + k * 6 + r * 3, ground - 3 - r * 3, 5, 2);
        box('#f0bd4a', x + 28, ground - 5, 9, 5);
        box('#8d8f86', x + 30, ground - 3, 2, 3);
        box('#98a4ad', x + 34, ground - 12, 1, 7);
      }
      if (it.place === 'lab') {
        box('#a5764c', x, ground - 10, 36, 2);
        box('#a5764c', x + 2, ground - 8, 2, 8);
        box('#a5764c', x + 32, ground - 8, 2, 8);
        [colour.body, colour.shade, colour.body].forEach((c, i) => {
          const fx = x + 3 + i * 11;
          box('#cfe9f5', fx + 3, ground - 19, 3, 4);
          box('#cfe9f5', fx, ground - 15, 9, 5);
          box(c, fx + 1, ground - 13, 7, 3);
          if (it.lively) box(c, fx + 3 + ((beat + i) % 3), ground - 21 - ((beat + i * 4) % 9), 1, 1);
        });
      }
      if (it.place === 'paint') {
        // A wall that gets its coat of paint, in the theme's own colour, and the pot below it.
        const wide = 34;
        const painted = it.lively ? (beat >> 1) % (wide + 10) : wide;
        box(colour.wall2, x, ground - 26, wide, 22);
        box(colour.body, x, ground - 26, Math.min(wide, painted), 22);
        box('#a5764c', x + 2, ground - 4, 2, 4);
        box('#a5764c', x + wide - 4, ground - 4, 2, 4);
        const roll = x + Math.min(wide - 3, painted);
        box(colour.belly, roll, ground - 27 + ((beat >> 1) % 6), 3, 8);
        box('#98a4ad', x + wide + 4, ground - 8, 9, 8);
        box(colour.body, x + wide + 4, ground - 9, 9, 3);
      }
      if (it.place === 'ready') {
        box('#a5764c', x, ground - 34, 2, 34);
        box('#a5764c', x + 40, ground - 34, 2, 34);
        for (let i = 0; i < 9; i++) {
          const sag = Math.round(Math.sin((i / 8) * Math.PI) * 5);
          box([colour.body, colour.belly, colour.shade][i % 3], x + 2 + i * 4.2, ground - 33 + sag, 3, 3 + ((beat + i) % 6 < 3 ? 1 : 0));
        }
      }
    };
    const rocket = (box: Box, x: number, y: number, t: number) => {
      const f = t % 26;
      if (f < 8) return box('#f0bd4a', x, y + (8 - f) * 6, 1, 3);
      if (f > 20) return;
      const c = Math.floor(t / 26) % 2 ? colour.belly : '#f0bd4a';
      for (let i = 0; i < 12; i++) box(c, x + Math.cos((i / 12) * Math.PI * 2) * (f - 7) * 1.4, y + Math.sin((i / 12) * Math.PI * 2) * (f - 7) * 1.2, f < 16 ? 2 : 1, f < 16 ? 2 : 1);
    };
    redraw.current = () => {
      if (isStill()) way = now.current.way;
      paint();
    };
    recolour();
    const size = new ResizeObserver(paint);
    size.observe(stage.current!);
    addEventListener('resize', paint);
    let turn = 0;
    const stops = [
      onTheme(recolour),
      onBeat(() => {
        if (isStill()) return;
        const it = now.current;
        const goes = Math.abs(it.way - way) > 0.004;
        if (goes) way += (it.way - way) * 0.09;
        // Half as often as Milo moves; when nothing happens it rests.
        // Milo's shadow goes with him.
        const stands = standing().join();
        const moved = stands !== stood;
        stood = stands;
        if (++turn % 2 && !moved) return;
        if (!(moved || goes || it.lively || it.talking || it.weather === 'rain' || it.place === 'ready')) return;
        beat++;
        paint();
      }),
      () => size.disconnect(),
      () => removeEventListener('resize', paint),
    ];
    return () => {
      stops.forEach((stop) => stop());
      lean(null);
    };
  }, []);
  useEffect(() => redraw.current(), [JSON.stringify(world)]);
  return createPortal(<canvas ref={canvas} className={`landscape${strong ? ' is-strong' : ''}${world.talking ? ' is-far' : ''}`} data-place={world.talking ? 'camp' : world.place} data-weather={world.weather} aria-hidden="true" />, document.getElementById('root')!.querySelector('.milo-scene') || document.body);
}
