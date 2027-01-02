import type { Look } from '../theme';
import { clamp } from './form';

export type Rgb = number[];
/** A lightness, a colourfulness and a hue (OKLCH), made into red, green and blue from 0 to 1. */
export const rgb = (L: number, C: number, h: number): Rgb => {
  const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => { v = clamp(v, 0, 1); return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055; });
};
export const ofHex = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export const css = (c: Rgb) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`;
type Tone = { L: number; C: number; h: number };
const tone = (hex: string): Tone => {
  const [r, g, b] = ofHex(hex).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, C: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
};
const turn = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
/** Below this a colour counts as grey. */
const GREYISH = 0.014;

/**
 * All colours of the picture, out of the theme that the user chose. The subjects begin with the theme's own tones, and
 * then always take the one that is furthest from those already taken. `apart`: it may go further round the circle, so
 * that many subjects are easier to tell apart.
 */
export function graphColours(look: Look, subjects: { name: string }[], apart = false) {
  const light = look.base === 'light', ground = tone(look.background);
  const own: Tone[] = [];
  for (const c of [look.primary, look.secondary, look.tertiary, ...look.dots.filter((_, i) => i % 3 === 1)].map(tone)) if (!own.some((o) => (c.C < GREYISH ? o.C < GREYISH : o.C >= GREYISH && turn(o.h, c.h) < 20))) own.push(c);
  const main = own[0], colourful = own.filter((c) => c.C >= GREYISH), base = colourful.length ? colourful : own;
  const L = light ? 0.55 : 0.79, steps = light ? [0, -0.1, 0.09] : [0, -0.13, 0.1];
  // Dots are tiny, so they need more colour than a button. Greys stay quiet.
  const strong = (C: number) => (C < GREYISH ? 0.028 : Math.min(0.125, Math.max(apart ? 0.095 : 0.07, C * (light ? 1.9 : 1.75))));
  const pool: (Tone & { cost: number })[] = [];
  for (const c of base)
    for (const off of apart ? [0, 25, -25, 50, -50, 80, -80, 115, -115, 150, 180] : [0, 14, -14, 28, -28, 40, -40])
      for (const d of steps) pool.push({ L: L + d, C: strong(c.C) * (d > 0.05 ? 0.8 : 1), h: (c.h + off + 360) % 360, cost: (Math.abs(off) / 180) * (apart ? 0.02 : 0.07) + Math.abs(d) * 0.12 });
  if (own.length > colourful.length) for (const d of steps) pool.push({ L: L + d, C: 0.012, h: main.h, cost: 0.01 + Math.abs(d) * 0.1 });
  const at = (c: Tone) => [c.L * 1.1, c.C * Math.cos((c.h * Math.PI) / 180) * 2.2, c.C * Math.sin((c.h * Math.PI) / 180) * 2.2];
  const far = (a: Tone, b: Tone) => { const p = at(a), q = at(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  const taken: Tone[] = base.map((c) => ({ L, C: strong(c.C), h: c.h }));
  const other = subjects.at(-1)?.name === 'Other', count = subjects.length - Number(other);
  while (taken.length < Math.max(count, 5)) taken.push(pool.map((p) => ({ p, v: Math.min(...taken.map((g) => far(g, p))) - p.cost })).reduce((a, b) => (b.v > a.v ? b : a)).p);
  const all = taken.map((c) => rgb(c.L, c.C, c.h)), soft = Math.min(0.02, ground.C + 0.006), second = (own[1] || main).h;
  return {
    subjects: [...all.slice(0, count), ...(other ? [rgb(light ? 0.6 : 0.72, soft, ground.h)] : [])],
    kinds: all.slice(0, 5),
    ground: ofHex(look.background),
    grey: rgb(light ? 0.66 : 0.56, soft, ground.h),
    accent: rgb(light ? 0.5 : 0.82, Math.min(0.12, Math.max(main.C * 1.5, main.C < GREYISH ? 0.01 : 0.06)), main.h),
    bright: light ? rgb(0.34, Math.min(0.06, main.C), main.h) : rgb(0.96, Math.min(0.03, main.C * 0.5), main.h),
    warm: light ? rgb(0.45, 0.08, second) : rgb(0.86, main.C < GREYISH ? 0.01 : 0.07, second),
  };
}
