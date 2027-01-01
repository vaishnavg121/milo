/** Which word is spoken when: the user's own words, with the times of a speech model that listened to the voice. */
export type Heard = { text: string; at: number };
export type Said = { text: string; from: number };
export type Line = { from: number; to: number; words: Said[] };

const plain = (w: string) => w.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
const MOST_WORDS = 5;
const MOST_LETTERS = 24;

/**
 * Each word of the text with its time. The model may hear “52” for “fifty two” or miss a word: what does not match
 * stands between its neighbours, by its length.
 */
export function timed(text: string, heard: Heard[], seconds: number): Said[] {
  // A dash between two words is no word of its own.
  const words = text.trim().split(/\s+/).filter((w) => w && !/^[-–—]+$/.test(w));
  const a = words.map(plain);
  const b = heard.map((h) => plain(h.text));
  const best = Array.from({ length: a.length + 1 }, () => new Int32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let k = b.length - 1; k >= 0; k--) best[i][k] = a[i] && a[i] === b[k] ? best[i + 1][k + 1] + 1 : Math.max(best[i + 1][k], best[i][k + 1]);
  const at: (number | null)[] = a.map(() => null);
  const partner = a.map(() => -1);
  for (let i = 0, k = 0; i < a.length && k < b.length; ) {
    if (a[i] && a[i] === b[k] && best[i][k] === best[i + 1][k + 1] + 1) [partner[i], at[i]] = [k, heard[k].at], i++, k++;
    else if (best[i + 1][k] >= best[i][k + 1]) i++;
    else k++;
  }
  for (let i = 0; i < a.length; i++) {
    if (at[i] !== null) continue;
    let end = i;
    while (end < a.length && at[end] === null) end++;
    // The first word that the model heard differently begins where its own version begins.
    const before = i ? partner[i - 1] : -1;
    const own = heard[before + 1];
    const until = end < a.length ? at[end]! : seconds;
    const start = own && own.at < until ? own.at : i ? Math.min(until, at[i - 1]! + 0.25) : 0;
    const letters = words.slice(i, end).map((w) => w.length + 1);
    const all = letters.reduce((s, n) => s + n, 0);
    let passed = 0;
    for (let j = i; j < end; j++) (at[j] = start + ((until - start) * passed) / all), (passed += letters[j - i]);
    i = end - 1;
  }
  return words.map((w, i) => ({ text: w, from: Math.round(at[i]! * 1000) / 1000 }));
}

/** How much of the text the model understood, from 0 to 1. A voice that acts sometimes swallows words. */
export function understood(text: string, heard: Heard[]): number {
  const left = heard.map((h) => plain(h.text));
  const words = text.split(/\s+/).map(plain).filter(Boolean);
  const found = words.filter((w) => {
    const at = left.indexOf(w);
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  });
  return words.length ? found.length / words.length : 1;
}

/** A line that ends with one of these leaves the reader waiting for the word it belongs to. */
const HANGS = new Set('a an the of in on at to for from by with and or but so because that which who if when as than i we you he she they it is are was were be my our your his her their this these those not no very can will would could has have had de la le el los las der die das den und un una et y'.split(' '));
/** Short captions that end where a sentence or a thought ends. A longer thought becomes even lines, and none ends in the middle of “the Moon”. */
export function captions(said: Said[], seconds: number, [mostWords, mostLetters] = [MOST_WORDS, MOST_LETTERS], joints: number[] = []): Line[] {
  const thoughts: Said[][] = [[]];
  for (const w of said) {
    const now = thoughts.at(-1)!;
    const last = now.at(-1)?.text || '';
    if (now.length && (/[.!?…:]["”’)]*$/.test(last) || (/[,;]$/.test(last) && now.length > 1) || joints.some((j) => now.at(-1)!.from < j - 0.02 && w.from >= j - 0.02))) thoughts.push([w]);
    else now.push(w);
  }
  const groups: Said[][] = [];
  for (const t of thoughts.filter((x) => x.length)) {
    const letters = [0];
    for (const w of t) letters.push(letters.at(-1)! + w.text.length + 1);
    const long = (i: number, j: number) => letters[j] - letters[i] - 1;
    const aim = long(0, t.length) / Math.ceil(Math.max(long(0, t.length) / mostLetters, t.length / mostWords));
    // The cheapest way to cut the first j words into lines.
    const best: { cost: number; from: number }[] = [{ cost: 0, from: 0 }];
    for (let j = 1; j <= t.length; j++) {
      best[j] = { cost: Infinity, from: j - 1 };
      for (let i = j - 1; i >= 0 && j - i <= mostWords && (i === j - 1 || long(i, j) <= mostLetters); i--) {
        const hangs = j < t.length && HANGS.has(t[j - 1].text.toLowerCase());
        const cost = best[i].cost + 0.5 + 3 * ((long(i, j) - aim) / mostLetters) ** 2 + (hangs ? 0.35 : 0) + (j - i === 1 && t.length > 1 && long(i, j) < 7 ? 0.5 : 0);
        if (cost < best[j].cost) best[j] = { cost, from: i };
      }
    }
    const own: Said[][] = [];
    for (let j = t.length; j > 0; j = best[j].from) own.unshift(t.slice(best[j].from, j));
    groups.push(...own);
  }
  return groups.map((g, i, all) => ({ from: g[0].from, to: Math.min(seconds, all[i + 1]?.[0].from ?? seconds), words: g }));
}

const clock = (s: number, dot: string) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(ms / 3_600_000))}:${two(Math.floor(ms / 60_000) % 60)}:${two(Math.floor(ms / 1000) % 60)}${dot}${String(ms % 1000).padStart(3, '0')}`;
};
/** The captions as a file that YouTube and players read. */
export const srt = (lines: Line[]) => lines.map((l, i) => `${i + 1}\n${clock(l.from, ',')} --> ${clock(l.to, ',')}\n${l.words.map((w) => w.text).join(' ')}\n`).join('\n');
