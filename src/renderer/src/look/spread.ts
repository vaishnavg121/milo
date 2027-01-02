import type { SpreadName } from '../../../shared/appearance';

/**
 * The change between light and dark: the new theme spreads over the whole window from the button. The browser keeps a
 * picture of the old look (View Transitions), the new look stays live, and a growing mask uncovers it. `--r` is how far
 * the change has come and `--w` how wide its soft edge is, both measured from the button at (--x, --y). This is the only
 * place in Milo with soft colour changes; every surface stays flat.
 */
const CSS = `@property --r{syntax:'<length>';inherits:true;initial-value:0px}
@keyframes milo-spread{from{--r:0px}to{--r:var(--end)}}
@keyframes milo-spread-again{from{--r:0px}to{--r:var(--end)}}
html[data-spread]::view-transition-group(root){animation:none}
html[data-spread]::view-transition-old(root),html[data-spread]::view-transition-new(root){mix-blend-mode:normal;opacity:1;animation:milo-spread var(--time) cubic-bezier(.45,.05,.45,.95) both}
html[data-spread]::view-transition{pointer-events:none;animation:milo-spread var(--time) cubic-bezier(.45,.05,.45,.95) both}`;
const C = 'circle at var(--x) var(--y)';
const at = (k: number) => `calc(var(--r) - var(--w)*${k})`;
/** A disc whose edge fades gently between two distances. */
const disc = (from: number, to: number) =>
  `radial-gradient(${C},#000 ${at(from)},#000d ${at(from * 0.8 + to * 0.2)},#0008 ${at((from + to) / 2)},#0003 ${at(from * 0.2 + to * 0.8)},#0000 ${at(to)})`;
const hole = (from: number, to: number) =>
  `radial-gradient(${C},#0000 ${at(from)},#0003 ${at(from * 0.8 + to * 0.2)},#0008 ${at((from + to) / 2)},#000d ${at(from * 0.2 + to * 0.8)},#000 ${at(to)})`;
const wave = (c: string[], a: number, b: number) => `radial-gradient(${C},${c.map((x, i) => `${x} ${at(b - ((b - a) * i) / (c.length - 1))}`).join(',')})`;

function tile(w: number, h: number, size: number, fill: (pen: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  const r = Math.min(2, Math.ceil(devicePixelRatio));
  c.width = w * r;
  c.height = h * r;
  const pen = c.getContext('2d')!;
  pen.scale(r, r);
  fill(pen);
  return `url(${c.toDataURL()}) 0 0/${w * size}px ${h * size}px`;
}
type Kind = 'dots' | 'pixels' | 'ink';
const KEEP = { dots: [5.6, 4.4, 3.4, 2.5, 1.7, 1], pixels: [0.9, 0.7, 0.48, 0.28, 0.13, 0.045], ink: [0.8, 0.66, 0.55, 0.45, 0.35, 0.24] };
const made: Partial<Record<Kind, string[]>> = {};
/** Six tiles from nearly full to nearly empty. Each lies inside the one before it, so a pixel that is on stays on. */
const tiles = (kind: Kind) =>
  (made[kind] ??= KEEP[kind].map((keep) => {
    if (kind === 'dots') {
      const a = 9, b = 15.6;
      return tile(a, b, 1, (pen) => {
        for (const [x, y] of [[0, 0], [a, 0], [a / 2, b / 2], [0, b], [a, b]]) {
          pen.beginPath();
          pen.arc(x, y, keep, 0, 7);
          pen.fill();
        }
      });
    }
    if (kind === 'pixels') {
      const n = 72, p = 6;
      let q = 7;
      return tile(n * p, n * p, 1, (pen) => {
        for (let k = 0; k < n * n; k++) {
          q = (q * 16807) % 2147483647;
          if (q / 2147483647 < keep) pen.fillRect((k % n) * p, Math.floor(k / n) * p, p, p);
        }
      });
    }
    // Ink: soft noise at three sizes that fits its own edges, cut at this height.
    const n = 150;
    return tile(n, n, 4, (pen) => {
      const N = pen.canvas.width;
      const picture = pen.getImageData(0, 0, N, N);
      const wrap = (x: number, m: number) => ((x % m) + m) % m;
      const random = (x: number, y: number, m: number, o: number) => {
        const v = Math.sin(wrap(x, m) * 127.1 + wrap(y, m) * 311.7 + o * 74.7) * 43758.5453;
        return v - Math.floor(v);
      };
      const mix = (p: number, q: number, t: number) => p + (q - p) * t;
      const noise = (x: number, y: number, m: number, o: number) => {
        const a = Math.floor(x * m), b = Math.floor(y * m);
        let u = x * m - a, v = y * m - b;
        u *= u * (3 - 2 * u);
        v *= v * (3 - 2 * v);
        return mix(mix(random(a, b, m, o), random(a + 1, b, m, o), u), mix(random(a, b + 1, m, o), random(a + 1, b + 1, m, o), u), v);
      };
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const f = noise(x / N, y / N, 5, 1) * 0.55 + noise(x / N, y / N, 11, 2) * 0.28 + noise(x / N, y / N, 25, 3) * 0.17;
          const v = Math.max(0, Math.min(1, (keep - f) / 0.16 + 0.5));
          picture.data[(y * N + x) * 4 + 3] = 255 * v * v * (3 - 2 * v);
        }
      pen.putImageData(picture, 0, 0);
    });
  }));
function steps(kind: Kind, lag = 0): [mask: string, mix: string] {
  const layers = [disc(1 + lag, 0.86 + lag)], mix = ['add'];
  tiles(kind).forEach((t, i) => {
    const a = 0.86 - i * 0.145 + lag;
    layers.push(t, disc(a, a - 0.17));
    mix.push('intersect', 'add');
  });
  return [layers.join(','), mix.join(',')];
}
const WHOLE = 'linear-gradient(#000,#000)';
/** What a spread needs: the mask of the new look and how its layers join, the mask of the old one, the colours between, and the width of the edge. */
function parts(name: SpreadName, colours: string[]): [mask: string, mix: string, old: string, between: string, edge: number] {
  switch (name) {
    case 'Fine dots': return [...steps('dots'), WHOLE, 'none', 0.62];
    case 'Colour dots': return [...steps('dots', 0.25), hole(0.75, 0), wave(colours, 0.1, 1.1), 0.72];
    case 'Random pixels': return [...steps('pixels'), WHOLE, 'none', 0.72];
    case 'Colour pixels': return [...steps('pixels', 0.25), hole(0.75, 0), wave(colours, 0.1, 1.1), 0.78];
    case 'Colour wave': return [disc(1, 0.55), 'add', hole(0.5, 0), wave(colours, 0.1, 0.95), 0.85];
    case 'Ink': return [...steps('ink'), WHOLE, 'none', 0.6];
    default: return [disc(1, 0), 'add', WHOLE, 'none', 0.8];
  }
}

let sheet: HTMLStyleElement | null = null;
function rules() {
  if (sheet) return;
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  sheet = document.head.appendChild(document.createElement('style'));
}
/** The same change inside a small picture of Milo: how its box, its old layer and its new layer look on the way. */
export function smallSpread({ name, x, y, width, height, ms, colours, turn }: { name: SpreadName; x: number; y: number; width: number; height: number; ms: number; colours: string[]; /** Counts up: an animation starts anew only under another name. */ turn: number }) {
  rules();
  const [mask, mix, old, between, edge] = parts(name, colours);
  const far = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  const soft = far * edge;
  return {
    box: { '--x': `${x}px`, '--y': `${y}px`, '--w': `${soft}px`, '--end': `${far + soft * (name.startsWith('Colour') ? 1.3 : 1.02)}px`, background: between, animation: `milo-spread${turn % 2 ? '' : '-again'} ${ms}ms cubic-bezier(.45,.05,.45,.95) both` },
    old: { mask: old },
    now: { mask, maskComposite: mix },
  };
}
let running: ViewTransition | null = null;
/** Changes the look with `change`, which has to be done when it returns. A press in the meantime ends the change that is on its way. */
export async function spread({ name, x, y, ms, colours, change }: { name: SpreadName; x: number; y: number; ms: number; colours: string[]; change: () => void }) {
  const before = running;
  if (before) {
    before.skipTransition();
    await before.finished.catch(() => {});
  }
  const root = document.documentElement;
  if (!document.startViewTransition || root.dataset.reducedMotion === 'true' || document.hidden) return change();
  rules();
  const [mask, mix, old, between, edge] = parts(name, colours);
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const soft = far * edge;
  const vars = { '--x': `${x}px`, '--y': `${y}px`, '--w': `${soft}px`, '--end': `${far + soft * (name.startsWith('Colour') ? 1.3 : 1.02)}px`, '--time': `${ms}ms` };
  for (const [key, value] of Object.entries(vars)) root.style.setProperty(key, value);
  // The masks stand in rules of their own: as variables of the page they would be worked out once, with --r still at zero.
  sheet!.textContent = `html[data-spread]::view-transition-new(root){mask:${mask};mask-composite:${mix}}html[data-spread]::view-transition-old(root){mask:${old}}html[data-spread]::view-transition{background:${between}}`;
  root.dataset.spread = name;
  let done = false;
  const once = () => {
    if (!done) change();
    done = true;
  };
  const now = (running = document.startViewTransition(once));
  try {
    await now.finished;
  } catch {
    once();
  }
  if (running !== now) return;
  running = null;
  delete root.dataset.spread;
  sheet!.textContent = '';
  for (const key of Object.keys(vars)) root.style.removeProperty(key);
}
