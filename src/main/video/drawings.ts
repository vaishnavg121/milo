import { readFile } from 'node:fs/promises';

/** Flat drawings of about a thousand things, for scenes: models that cannot draw a fish can still put one in its place. */
export type Drawings = Record<string, string>;
let read: { file: string; all: Promise<Drawings> } | null = null;
export const drawings = (file: string): Promise<Drawings> => {
  if (read?.file !== file) read = { file, all: readFile(file, 'utf8').then((t) => JSON.parse(t) as Drawings, () => ({})) };
  return read.all;
};
export const svgOf = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="320" height="320">${body}</svg>`;

/** Things that people call something else. */
const ALSO: Record<string, string[]> = {
  earth: ['full-earth', 'half-earth', 'crescent-earth'], phase: ['half-earth', 'crescent-earth', 'crescent-moon', 'first-quarter-moon'],
  phone: ['mobile-phone'], smartphone: ['mobile-phone'], computer: ['laptop', 'desktop-computer'], money: ['coin', 'money-bag'], euro: ['coin', 'euro-banknote'], savings: ['coin', 'money-bag'], glass: ['tumbler-glass'], drink: ['cup-with-straw', 'tumbler-glass'], pond: ['fish', 'duck'], lake: ['fish', 'canoe'],
  stone: ['rock'], pebble: ['rock'],
  winter: ['snowflake', 'snow-capped-mountain'], snow: ['snowflake', 'snow-capped-mountain', 'cloud-with-snow'], forest: ['evergreen-tree', 'deciduous-tree'], tree: ['deciduous-tree', 'evergreen-tree'], plant: ['potted-plant', 'seedling'], flower: ['tulip', 'sunflower'], idea: ['light-bulb'], letter: ['envelope'], mail: ['envelope'],
  time: ['alarm-clock', 'hourglass-not-done'], clock: ['alarm-clock', 'mantelpiece-clock'], car: ['automobile'], train: ['bullet-train', 'locomotive'], plane: ['airplane'], bike: ['bicycle'], coffee: ['hot-beverage'], tea: ['teacup-without-handle', 'teapot'], desk: ['laptop', 'potted-plant'], student: ['student', 'backpack'], child: ['child'],
  search: ['magnifying-glass-tilted-left'], doctor: ['health-worker', 'stethoscope'], city: ['office-building', 'houses'], home: ['house-with-garden'], bed: ['bed'], growth: ['seedling', 'potted-plant'], grow: ['seedling', 'potted-plant'], video: ['movie-camera', 'clapper-board'], film: ['movie-camera', 'clapper-board'], microphone: ['studio-microphone'], safe: ['locked'], night: ['crescent-moon'], moon: ['crescent-moon', 'full-moon'],
};
const one = (w: string) => (/ies$/.test(w) ? `${w.slice(0, -3)}y` : /(ses|xes|ches|shes)$/.test(w) ? w.slice(0, -2) : /[^s]s$/.test(w) ? w.slice(0, -1) : w);

/** The drawings whose names fit these words, the best first. */
export function fitting(names: string[], words: string, most = 16): string[] {
  const said = (words.toLowerCase().match(/[a-z]{2,}/g) || []).flatMap((w) => [w, one(w)]);
  const often = new Map<string, number>();
  for (const w of said) often.set(w, (often.get(w) || 0) + 1);
  // “A ribbon of river” is no bow on a present.
  if (!/\b(gift|present|bow|birthday|wrap\w*)\b/i.test(words)) names = names.filter((n) => !/ribbon$/.test(n));
  const points = new Map<string, number>();
  const there = new Set(names);
  for (const [w, n] of often) for (const a of ALSO[w] || []) if (there.has(a)) points.set(a, Math.max(points.get(a) || 0, 0.9 + n / 100));
  for (const name of names) {
    const parts = name.split('-').filter((p) => !['with', 'and', 'of', 'in', 'the', 'behind', 'without', 'on', 'not'].includes(p)).map(one);
    const hit = parts.filter((p) => often.has(p));
    // The thing itself has to be spoken of, and most of its name.
    if (!hit.length || hit.length / parts.length < 0.5) continue;
    // “Ice” is not an ice cream, and “white” is not a white cane: a part of the name counts only when it is the last word.
    if (hit.length < parts.length && (!often.has(parts.at(-1)!) || (ALSO[parts.at(-1)!] && hit.length === 1))) continue;
    const value = hit.length / parts.length + Math.min(5, Math.max(...hit.map((p) => often.get(p)!))) / 100;
    points.set(name, Math.max(points.get(name) || 0, value));
  }
  return [...points].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, most).map(([n]) => n);
}
