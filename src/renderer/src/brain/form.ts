import { BRAIN_SUBJECTS, type BrainView } from '../../../shared/brain';
import { makeInside, type Inside } from './inside';

export type P3 = [number, number, number];
/** A note as the designs see it. `i` is its place in the list, `age` runs from 0 for the newest day to 1. */
export type Dot = { i: number; id: number; kind: number; sub: number; topic: number; /** It belongs to no topic. */ loose: boolean; day: number; age: number; open: boolean; title: string; seed: number };
export type BrainData = { dots: Dot[]; subjects: BrainView['subjects']; links: [number, number][]; near: number[][]; days: number; first: string; inside: Inside };
export type Label = { text: string; pos: (time: number) => P3; mode: 'mid' | 'left'; /** Shown only while it faces the user. */ front?: boolean };
export type Design = {
  id: string;
  name: string;
  line: string;
  /** 0: lights, 2: squares. */
  style: 0 | 2;
  /** How much the lights add up where they meet. */
  glow: number;
  yaw: number;
  pitch: number;
  /** Turns by itself, or only to and fro. */
  spin?: number;
  sway?: number;
  /** How strong all links are drawn. */
  lines: number;
  fog?: number;
  float?: boolean;
  dustA?: number;
  wave?: number;
  swirl?: number;
  /** A dark ball in the middle: its size, and whether it is lit. */
  core?: [number, number];
  /** Turned only a little way, and only from above. */
  lock?: boolean;
  low?: boolean;
  /** The notes change their places with the time. */
  moving?: boolean;
  roll?: (tall: boolean) => number;
  /** For topics, notes, projects, days and chats. */
  size: number[];
  /** Half of the width and height that must fit. */
  box: (tall: boolean) => [number, number];
  shift?: (tall: boolean) => [number, number];
  /** y points up. `tall`: the picture stands upright, as on a phone. */
  at: (n: Dot, tall: boolean, time: number) => P3;
  /** A speck of the background: x, y, z, colour, strength, size, and a way to drift along. Sizes over 8 are soft haze. */
  dust: (k: number, tall: boolean) => number[];
  labels: (tall: boolean) => Label[];
  panes?: (tall: boolean) => { corners: P3[]; tone: number; strength: number }[];
  /** How high the curtains of light are, and the subject at each place of them: two colours and how much of the second. */
  veil?: { high: (tall: boolean) => number; tone: (u: number) => [number, number, number] };
  houses?: { cell: number; list: () => { x: number; z: number; s: number; floors: number }[] };
};
/** Colours of dust and panes: first the subjects, then these. */
export const GREY = BRAIN_SUBJECTS, TINT = GREY + 1, WHITE = GREY + 2, WARM = GREY + 3;
export const TAU = Math.PI * 2;
export const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** Numbers around 0, most of them near to it. */
export const bell = (a: number, b: number) => Math.sqrt(-2 * Math.log(1 - hash(a) * 0.9999)) * Math.cos(TAU * hash(b));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const ball = (k: number, r: number): P3 => {
  const y = 1 - 2 * hash(k + 0.31), q = Math.sqrt(1 - y * y), a = TAU * hash(k + 0.67);
  return [Math.cos(a) * q * r, y * r, Math.sin(a) * q * r];
};
export const star = (k: number, x = 6, y = 4, z = -3) => [(hash(k + 0.1) - 0.5) * 2 * x, (hash(k + 0.2) - 0.5) * 2 * y, z - hash(k + 0.3) * 2, WHITE, 0.7 * hash(k + 0.4) ** 3, 1.3];

const WIDE: [number, number][][] = [
  [[0, 0]],
  [[-1.25, 0.2], [1.25, -0.15]],
  [[-1.7, 0.35], [0, -0.45], [1.7, 0.35]],
  [[-1.7, 0.62], [0.3, 0.7], [-0.4, -0.65], [1.7, -0.4]],
  [[-1.8, 0.7], [0.1, 0.85], [1.9, 0.6], [-0.95, -0.7], [1, -0.7]],
  [[-1.85, 0.7], [0, 0.95], [1.85, 0.7], [-1.2, -0.72], [1.2, -0.74], [0.05, -0.05]],
  [[-1.75, 0.72], [0, 0.98], [1.75, 0.7], [-1.15, -0.72], [1.2, -0.74], [0.05, -0.1], [2.75, -0.3]],
  [[-1.75, 0.72], [0, 0.98], [1.75, 0.7], [-1.15, -0.72], [1.2, -0.74], [0.05, -0.1], [2.75, -0.3], [-2.75, -0.3]],
];
const TALL: [number, number][] = [[-0.72, 1.55], [0.82, 1.3], [-0.85, 0.12], [0.78, -0.12], [-0.72, -1.22], [0.1, 0.72], [0.78, -1.5], [0.02, -2.05]];
/** Where the middle of each subject stands when they lie spread over the picture. */
export const spread = (n: number, tall: boolean): [number, number][] => (!tall ? WIDE[n - 1] : n > 6 ? TALL.slice(0, n) : WIDE[n - 1].map(([x, y]) => [y * 0.95, -x * 0.8]));
/** How far the outermost of them lie from the middle. */
export const reach = (places: number[][]): [number, number] => [0, 1].map((i) => Math.max(...places.map((p) => Math.abs(p[i])))) as [number, number];
/** The notes of each subject, which part of all that is, and where its part begins. */
export function parts(data: BrainData) {
  const of = data.subjects.map((_, s) => data.dots.filter((d) => d.sub === s));
  const share = of.map((l) => l.length / Math.max(1, data.dots.length));
  const start = share.map((_, s) => share.slice(0, s).reduce((a, b) => a + b, 0));
  const subOf = (u: number) => {
    let s = share.length - 1;
    while (s && start[s] > u) s--;
    return s;
  };
  return { n: share.length, of, share, start, subOf, most: Math.max(...share) };
}
export function brainData(view: BrainView): BrainData {
  const dots = view.notes.map(([id, kind, sub, topic, day, open, title], i) => ({ id, kind, sub, topic: topic < 0 ? -1 - topic : topic, loose: topic < 0, day, open: open === 1, title, i, age: (view.days - day) / view.days, seed: hash(id * 3.1 + i * 0.7) }));
  const links: [number, number][] = [];
  const near: number[][] = dots.map(() => []);
  for (let k = 0; k < view.links.length; k += 2) {
    const a = view.links[k], b = view.links[k + 1];
    links.push([a, b]);
    near[a].push(b);
    near[b].push(a);
  }
  const data = { dots, subjects: view.subjects, links, near, days: view.days, first: view.first };
  return { ...data, inside: makeInside(data) };
}
