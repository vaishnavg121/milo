import type { CutPart } from '../../shared/cuts';

/** What is heard in a recording: where somebody speaks, where it is quiet, and which words belong together. */
export const EAR = 16_000;
const STEP = 0.02;
export type Span = { from: number; to: number };
export type Word = { text: string; at: number };

/** How loud each fiftieth of a second is, in decibels. */
export function levels(samples: Float32Array, rate = EAR): Float32Array {
  const size = Math.round(rate * STEP);
  const all = new Float32Array(Math.floor(samples.length / size));
  for (let i = 0; i < all.length; i++) {
    let sum = 0;
    for (let k = i * size; k < (i + 1) * size; k++) sum += samples[k] * samples[k];
    all[i] = 10 * Math.log10(sum / size + 1e-10);
  }
  return all;
}
/** Where something is heard. What counts as quiet depends on the recording: a fan is quiet beside a voice. */
export function loud(level: Float32Array, pause = 0.3): Span[] {
  if (!level.length) return [];
  const sorted = [...level].sort((a, b) => a - b);
  const at = (k: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * k))];
  const floor = at(0.08), top = at(0.95);
  if (top < -55) return [];
  // Without real quiet there are no pauses to find.
  if (top - floor < 9) return [{ from: 0, to: level.length * STEP }];
  const line = Math.max(-58, Math.min(floor + (top - floor) * 0.35, top - 14));
  const spans: Span[] = [];
  for (let i = 0; i < level.length; i++) {
    if (level[i] < line) continue;
    const from = i * STEP, to = from + STEP, last = spans.at(-1);
    if (last && from - last.to < pause) last.to = to;
    else spans.push({ from, to });
  }
  // A click is no word.
  return spans.filter((s) => s.to - s.from >= 0.08);
}
/** Pieces for the speech model, cut where it is quiet. In long ones with pauses the model leaves out whole sentences. */
export function pieces(spans: Span[], seconds: number, most = 12, level?: Float32Array): Span[] {
  /** Somebody who never pauses is cut where the voice is lowest, which is mostly between two words. */
  const lowest = (from: number, to: number) => {
    let best = to, least = Infinity;
    for (let i = Math.round(from / STEP) + 2; level && i < Math.round(to / STEP) - 2; i++) {
      const loud = level[i - 2] + level[i - 1] + level[i] + level[i + 1] + level[i + 2];
      if (loud < least) (least = loud), (best = (i + 0.5) * STEP);
    }
    return best;
  };
  const out: Span[] = [];
  for (const s of spans) {
    const last = out.at(-1);
    if (last && s.to - last.from <= most && (s.from - last.to < 0.9 || last.to - last.from < 2)) last.to = s.to;
    else for (let from = s.from; from < s.to; ) {
      const to = s.to - from <= most ? s.to : lowest(from + most * 0.6, from + most);
      out.push({ from, to });
      from = to;
    }
  }
  return out.map((p) => ({ from: Math.max(0, p.from - 0.15), to: Math.min(seconds, p.to + 0.25) }));
}

const plain = (w: string) => w.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
/** The words of the next piece. The pieces overlap a little, so words at the seam may be heard twice, as an end and as a beginning. */
export function joined(words: Word[], next: Word[]): Word[] {
  for (let k = Math.min(4, words.length, next.length); k > 0; k--) {
    const end = words.slice(-k), start = next.slice(0, k);
    const same = end.every((w, i) => {
      const [a, b] = [plain(w.text), plain(start[i].text)];
      // The last word was cut off: “process” and then “processes”.
      return a && start[i].at - w.at < 0.9 && (a === b || (i === k - 1 && a.length > 2 && b.startsWith(a)));
    });
    if (!same) continue;
    const last = end[k - 1].text.replace(/[.!?…]+$/, ''), full = start[k - 1].text;
    const text = plain(last) === plain(full) ? last + (/[.,!?;:…]+$/.exec(full)?.[0] || '') : /^[\p{Lu}]/u.test(last) ? full : full[0].toLowerCase() + full.slice(1);
    return [...words.slice(0, -1), { text, at: end[k - 1].at }, ...next.slice(k)];
  }
  // Every piece begins with a capital, also in the middle of a sentence. Only words that are never a name are made small again.
  const last = words.at(-1), first = next[0];
  if (last && first && /^[\p{L}\p{N}’']+$/u.test(last.text) && SMALL.has(first.text)) return [...words, { ...first, text: first.text.toLowerCase() }, ...next.slice(1)];
  return [...words, ...next];
}
const SMALL = new Set('A An The Of In On At To For From By With And Or But So Because That Which Who If When As Than We You He She They It Is Are Was Were Be My Our Your His Her Their This These Those Not No Both There There’s It’s That’s'.split(' '));
const MOST_WORDS = 16, LONG = 5;
/**
 * The recording in pieces that a model can name by a number: one sentence, or a stretch without words. Where nobody speaks
 * at all, the pictures decide (`shots`: the moments at which the picture changes).
 */
export function parts(file: string, seconds: number, spans: Span[], words: Word[], shots: number[], first = 1): CutPart[] {
  const out: Omit<CutPart, 'n'>[] = [];
  const quiet = (from: number, to: number) => {
    const edges = [from, ...shots.filter((s) => s > from + 0.6 && s < to - 0.6), to];
    for (let i = 1; i < edges.length; i++) {
      const n = Math.max(1, Math.round((edges[i] - edges[i - 1]) / LONG));
      for (let k = 0; k < n; k++) out.push({ file, from: edges[i - 1] + ((edges[i] - edges[i - 1]) * k) / n, to: edges[i - 1] + ((edges[i] - edges[i - 1]) * (k + 1)) / n, text: '' });
    }
  };
  if (!words.length) {
    quiet(0, seconds);
    return out.map((p, i) => ({ ...p, n: first + i }));
  }
  let group: Word[] = [];
  const endOf = (from: number, next: number, letters: number) => {
    // A word ends where it gets quiet, or where the next one begins.
    const span = spans.find((s) => s.to > from - 0.2 && s.from <= from + 0.3);
    // In a noise that never ends, a word is as long as its letters.
    return Math.max(from + 0.12, Math.min(next, span ? span.to : next, from + 0.5 + letters * 0.09));
  };
  let before = 0;
  words.forEach((w, i) => {
    group.push(w);
    const next = words[i + 1]?.at ?? seconds;
    const end = endOf(w.at, next, w.text.length);
    const pause = next - end;
    if (i < words.length - 1 && pause < 0.7 && !(/[.!?…]["”’)]*$/.test(w.text) && group.length > 1) && !(group.length >= MOST_WORDS && (/[,;:]$/.test(w.text) || pause > 0.2 || group.length >= MOST_WORDS * 1.6))) return;
    const from = group[0].at;
    if (from - before > 4) quiet(before + 0.3, from - 0.3);
    out.push({ file, from, to: end, text: group.map((x) => x.text).join(' ') });
    before = end;
    group = [];
  });
  if (seconds - before > 4) quiet(before + 0.3, seconds);
  const all: CutPart[] = out.map((p, i) => ({ ...p, n: first + i }));
  // The same said again soon after is a second try, and the last one is usually the good one.
  all.forEach((p, i) => {
    const a = p.text.split(/\s+/).map(plain).filter(Boolean);
    if (a.length < 3) return;
    const twin = all.slice(i + 1, i + 5).find((q) => {
      const b = q.text.split(/\s+/).map(plain).filter(Boolean);
      return b.length >= 3 && begins(a, b) >= 0.7;
    });
    if (twin) p.again = twin.n;
  });
  return all;
}
/** How much of the shorter one is said in the same order in the other, both from their beginnings. */
function begins(a: string[], b: string[]): number {
  const n = Math.min(a.length, b.length);
  const y = b.slice(0, n + 3);
  const row = new Array<number>(y.length + 1).fill(0);
  for (const w of a.slice(0, n + 3)) for (let k = 0, old = 0; k < y.length; k++) {
    const here = row[k + 1];
    row[k + 1] = w === y[k] ? old + 1 : Math.max(row[k + 1], row[k]);
    old = here;
  }
  return row[y.length] / n;
}
