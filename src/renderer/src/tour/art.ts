import { logoOf } from '../components/AgentLogo';
import { INK } from '../mascot/Milo';
import { FRAMES, HEIGHT, PARTS, STILL, WIDTH, pose, type Look, type Move } from '../mascot/sprite';

/**
 * The pixel stage of the walkthrough. Every film is drawn live in the colours of the theme, so there is no video file to
 * load, and nothing is blurred on any screen. One unit is one art pixel; only logos are drawn in full sharpness on top.
 */
type Rgb = [number, number, number];
const probe = () => Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
let reader: CanvasRenderingContext2D | null = null;
export function rgb(colour: string): Rgb {
  reader ??= probe();
  reader.clearRect(0, 0, 1, 1);
  reader.fillStyle = '#6ebe8a';
  reader.fillStyle = colour;
  reader.fillRect(0, 0, 1, 1);
  const [r, g, b] = reader.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}
export const hex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const blend = (a: Rgb, b: Rgb, share: number) => hex([0, 1, 2].map((i) => a[i] * share + b[i] * (1 - share)) as Rgb);

export type World = { sky: string; far: string; mid: string; near: string; grass: string; edge: string; star: string; card: string; cardTop: string; line: string; text: string; soft: string };
export type Inks = { body: string; shade: string; belly: string; spikes: string; accent: string; night: World; day: World; light: boolean };
export function inks(): Inks {
  const root = getComputedStyle(document.documentElement);
  const read = (name: string, or: string) => rgb(root.getPropertyValue(name).trim() || or);
  const body = read('--milo-body', '#6ebe8a'), shade = read('--milo-shade', '#459664'), belly = read('--milo-belly', '#c8f2d4'), spikes = read('--milo-spikes', '#9cc8d5');
  const world = (ground: Rgb, steps: number[], card: Rgb, ink: Rgb): World => {
    const [sky, far, mid, near, grass, edge] = steps.map((s) => blend(body, ground, s));
    return { sky, far, mid, near, grass, edge, star: blend(belly, ground, 0.9), card: blend(body, card, 0.1), cardTop: blend(body, card, 0.24), line: blend(body, card, 0.42), text: hex(ink), soft: blend(ink, card, 0.45) };
  };
  return {
    body: hex(body), shade: hex(shade), belly: hex(belly), spikes: hex(spikes), accent: hex(read('--accent', '#8fd9a8')), light: document.documentElement.dataset.theme === 'light',
    night: world([9, 12, 15], [0.05, 0.11, 0.19, 0.3, 0.44, 0.58], [26, 30, 32], [240, 244, 240]),
    day: world([250, 249, 241], [0.11, 0.2, 0.34, 0.55, 0.74, 0.92], [255, 255, 252], [32, 40, 36]),
  };
}

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** How far `t` has come between two moments, from 0 to 1. */
export const span = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
export const ease = (k: number) => k * k * (3 - 2 * k);
export const out = (k: number) => 1 - (1 - k) ** 3;
/** Goes a little past its end and comes back. */
export const back = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
export const bounce = (k: number) => (k < 0.36 ? 7.56 * k * k : k < 0.73 ? 7.56 * (k - 0.545) ** 2 + 0.75 : k < 0.91 ? 7.56 * (k - 0.818) ** 2 + 0.9375 : 7.56 * (k - 0.955) ** 2 + 0.984);
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const scatter = (i: number, j = 0) => {
  const v = Math.sin(i * 127.1 + j * 311.7 + 3.7) * 43758.5453;
  return v - Math.floor(v);
};

const logos = new Map<string, HTMLImageElement>();
function logo(runtime: string) {
  let image = logos.get(runtime);
  if (!image) logos.set(runtime, (image = Object.assign(new Image(), { src: logoOf(runtime) })));
  return image.complete && image.naturalWidth ? image : null;
}
const DIGITS: Record<string, string[]> = { '0': ['###', '#.#', '#.#', '#.#', '###'], '3': ['###', '..#', '.##', '..#', '###'], '7': ['###', '..#', '.#.', '.#.', '.#.'], '9': ['###', '#.#', '###', '..#', '##.'], '6': ['.##', '#..', '###', '#.#', '###'], '5': ['###', '#..', '##.', '..#', '##.'], '2': ['##.', '..#', '.#.', '#..', '###'], '8': ['###', '#.#', '###', '#.#', '###'] };
const TICK = ['......#', '.....##', '#...##.', '##.##..', '.###...', '..#....'];

export type Who = 'codex' | 'claude-code' | 'opencode' | 'cursor';
export class Stage {
  readonly canvas = document.createElement('canvas');
  readonly g: CanvasRenderingContext2D;
  /** What is drawn in full sharpness after the pixels. */
  private late: ((pen: CanvasRenderingContext2D, px: number) => void)[] = [];
  private copy = document.createElement('canvas');
  private sprites = new Map<string, HTMLCanvasElement>();
  i: Inks;
  w: World;
  constructor(public W: number, public H: number) {
    this.canvas.width = W;
    this.canvas.height = H;
    this.g = this.canvas.getContext('2d', { willReadFrequently: true })!;
    this.i = inks();
    this.w = this.i.light ? this.i.day : this.i.night;
  }
  recolour() {
    this.i = inks();
    this.w = this.i.light ? this.i.day : this.i.night;
    this.sprites.clear();
  }
  box(colour: string, x: number, y: number, w = 1, h = 1) {
    if (w <= 0 || h <= 0) return;
    this.g.fillStyle = colour;
    this.g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  /** A card with cut corners. */
  card(colour: string, x: number, y: number, w: number, h: number) {
    this.box(colour, x + 1, y, w - 2, h);
    this.box(colour, x, y + 1, w, h - 2);
  }
  part(part: string | string[], x: number, y: number, colours: Record<string, string> = {}) {
    (typeof part === 'string' ? PARTS[part] : part).forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] !== '.') this.box(colours[row[i]] || INK[row[i]] || this.i.body, x + i, y + j);
    });
  }
  /** Milo, standing with his feet at `y`. `x` is his middle. */
  milo(move: Move, t: number, x: number, y: number, o: { look?: Look; left?: boolean; rate?: number } = {}) {
    const f = Math.floor(Math.max(0, t) * (o.rate ?? 9)) % FRAMES;
    const key = `${move}${f}${o.look || ''}${o.left ? 'l' : ''}`;
    let drawn = this.sprites.get(key);
    if (!drawn) {
      drawn = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
      const pen = drawn.getContext('2d')!;
      if (o.left) pen.setTransform(-1, 0, 0, 1, WIDTH, 0);
      const colours: Record<string, string> = { ...INK, g: this.i.body, d: this.i.shade, l: this.i.belly, s: this.i.spikes, q: this.i.shade };
      const grid = pose(move, f, o.look);
      for (const gy in grid) for (const gx in grid[gy]) {
        pen.fillStyle = colours[grid[gy][gx]];
        pen.fillRect(Number(gx), Number(gy), 1, 1);
      }
      this.sprites.set(key, drawn);
    }
    this.g.drawImage(drawn, Math.round(x - 15), Math.round(y - 29));
  }
  /** One of the agents. The logo on its face says who it is. */
  robot(who: Who, t: number, x: number, y: number, o: { busy?: boolean; walks?: boolean; holds?: 'wrench' | 'paper' | 'pad' | 'glass'; left?: boolean } = {}) {
    const f = Math.floor(Math.max(0, t) * 9) % 8, early = f % 4 < 2, bob = (o.busy || o.walks) && early ? 1 : 0;
    const body = blend(rgb(this.i.body), [179, 185, 187], 0.26), shade = blend(rgb(this.i.body), [125, 133, 136], 0.26);
    const X = Math.round(x) - 9, Y = Math.round(y) - 25;
    const b = (c: string, bx: number, by: number, w: number, h: number) => this.box(c, X + bx, Y + by, w, h);
    b(shade, 9, 1 + bob, 1, 3); b(o.busy && f < 4 ? '#f0bd4a' : shade, 8, bob, 3, 2);
    b(body, 3, 3 + bob, 13, 12); b(body, 2, 4 + bob, 15, 10); b(shade, 1, 7 + bob, 1, 4); b(shade, 17, 7 + bob, 1, 4); b('#f4f5f0', 4, 5 + bob, 11, 8);
    b(shade, 7, 15 + bob, 5, 1); b(body, 4, 16 + bob, 11, 7 - bob); b(shade, 4, 21, 11, 2); b('#f0bd4a', 6, 18 + bob, 2, 1); b(shade, 9, 18 + bob, 2, 1);
    const up = o.busy && early ? 2 : 0;
    b(shade, 2, 17 + bob, 2, 4); b(shade, 15, 17 + bob - up, 3, 2);
    const step = o.walks ? (early ? 1 : -1) : 0;
    b(shade, 5 + step, 23, 3, 2); b(shade, 11 - step, 23, 3, 2);
    if (o.holds) this.part(o.holds, X + (o.left ? -6 : 18), Y + 13 + bob - up);
    const image = logo(who);
    if (image) this.late.push((pen, px) => pen.drawImage(image, (X + 6) * px, (Y + 5.5 + bob) * px, 7 * px, 7 * px));
  }
  mark(who: Who, x: number, y: number, size: number) {
    const image = logo(who);
    if (image) this.late.push((pen, px) => pen.drawImage(image, x * px, y * px, size * px, size * px));
  }
  digits(text: string, x: number, y: number, colour: string) {
    for (const c of text) {
      if (c !== ' ') this.part(DIGITS[c], x, y, { '#': colour });
      x += c === ' ' ? 2 : 4;
    }
  }
  tick(x: number, y: number, colour: string) {
    this.part(TICK, x, y, { '#': colour });
  }
  /** Lines of words, which write themselves from 0 to 1. */
  lines(colour: string, x: number, y: number, widths: number[], k = 1, gap = 3) {
    const all = widths.reduce((a, b) => a + b, 0);
    let left = all * k;
    widths.forEach((w, i) => {
      const now = Math.min(w, left);
      if (now > 0) this.box(colour, x, y + i * gap, now, 1);
      left -= w;
    });
  }
  /** Milo's moving dots, as a sky. */
  stars(t: number, high: number, share = 1, colour = this.w.star) {
    this.g.fillStyle = colour;
    for (let y = 1; y < high; y += 3)
      for (let x = (y % 2) + 1; x < this.W; x += 3) {
        const r = scatter(x, y), cloud = 0.5 + 0.5 * Math.sin(x * 0.031 + t * 0.13 + Math.sin(y * 0.05 - t * 0.09) * 2);
        const v = (r > 0.86 ? 0.9 : 0.16) * cloud * (0.55 + 0.45 * Math.sin(t * (0.6 + r) + r * 40)) * share * (1 - (y / high) ** 2 * 0.8);
        if (v < 0.05) continue;
        this.g.globalAlpha = v;
        this.g.fillRect(x, y, 1, 1);
      }
    this.g.globalAlpha = 1;
  }
  hills(w: World, y: number, shift = 0) {
    const rows: [string, number, number, number, number][] = [[w.far, 24, 0.021, 9, 0.25], [w.mid, 14, 0.034, 6, 0.5]];
    for (const [colour, up, wave, high, far] of rows)
      for (let x = 0; x < this.W; x++) {
        const at = x + shift * far, top = Math.round(y - up - Math.sin(at * wave + up) * high - Math.sin(at * wave * 2.3) * high * 0.35);
        this.box(colour, x, top, 1, this.H - top);
      }
  }
  ground(w: World, y: number, shift = 0) {
    this.box(w.near, 0, y, this.W, this.H - y);
    this.box(w.grass, 0, y, this.W, 3);
    this.box(w.edge, 0, y, this.W, 1);
    for (let i = Math.floor(shift / 7); i < (shift + this.W) / 7 + 1; i++) {
      const r = scatter(i, 5), x = i * 7 + r * 5 - shift;
      if (r > 0.45) this.box(w.edge, x, y - 1 - (r > 0.8 ? 1 : 0), 1, 2);
      if (r > 0.9) this.box(this.i.spikes, x, y - 3, 1, 1);
      if (r < 0.5) this.box(w.grass, x, y + 5 + r * 22, 2, 1);
    }
    // Further down the ground gets deeper, pixel by pixel.
    const deep = this.H - y;
    if (deep > 20)
      for (let j = 6; j < deep; j += 2) for (let x = -(Math.round(shift) % 2); x < this.W; x += 2) if (scatter(x + Math.round(shift), j) < ((j - 6) / deep) * 1.15) this.box(w.mid, x, y + j, 2, 2);
  }
  /** Uncovers what `over` paints, in a growing disc of loose pixels. */
  spread(x: number, y: number, r: number, soft: number, over: () => void) {
    if (r <= 0) return;
    const { W, H } = this, before = this.g.getImageData(0, 0, W, H);
    over();
    if (r - soft > Math.hypot(W, H)) return;
    const after = this.g.getImageData(0, 0, W, H), a = new Uint32Array(before.data.buffer), b = new Uint32Array(after.data.buffer);
    for (let j = 0, k = 0; j < H; j++)
      for (let i = 0; i < W; i++, k++) {
        const d = Math.hypot(i - x, j - y);
        if (d > r || (d > r - soft && (r - d) / soft < scatter(i, j))) b[k] = a[k];
      }
    this.g.putImageData(after, 0, 0);
  }
  /** Comes closer to a point, which then stands in the middle and at `low` of the height. */
  zoom(x: number, y: number, much: number, low: number) {
    if (much <= 1.005) return;
    const w = this.W / much, h = this.H / much, left = clamp(x - w / 2, 0, this.W - w), top = clamp(y - h * low, 0, this.H - h);
    this.copy.width = this.W;
    this.copy.height = this.H;
    const pen = this.copy.getContext('2d')!;
    pen.imageSmoothingEnabled = false;
    pen.drawImage(this.canvas, left, top, w, h, 0, 0, this.W, this.H);
    this.g.drawImage(this.copy, 0, 0);
  }
  show(pen: CanvasRenderingContext2D, px: number) {
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, pen.canvas.width, pen.canvas.height);
    pen.imageSmoothingEnabled = false;
    pen.drawImage(this.canvas, 0, 0, this.W * px, this.H * px);
    pen.imageSmoothingEnabled = true;
    pen.imageSmoothingQuality = 'high';
    for (const draw of this.late) draw(pen, px);
    this.late = [];
  }
  forgetLate() {
    this.late = [];
  }
}
export { STILL };
