/** Which remembered lines fit what the user asks, by the words they share. It runs on this computer and costs no agent turn. */

const COMMON = new Set(
  'the and for with that this from what when where which who how why you your are was were have has had not but can could will would should does did into out its our their them they then than there here about after before also just more most some any all only new make made use used using want wants need needs please let lets get gets add change changes now still work works working thing things way like very much many one two file files code project app hello hey hiya bruh bro thanks thank okay milo'.split(' '),
);
const GREETING = new Set('hello hi hey hii helo heya hiya yo sup bruh bro dude man there milo good morning afternoon evening night how are you doing whats up thanks thank thx ty cool nice great ok okay k test testing ping'.split(' '));
/** “hello”, “hey, how are you?” or “thanks”: nothing to look up for it. */
export function isGreeting(text: string) {
  const said = text.toLowerCase().replace(/['’]/g, '').match(/[\p{L}\p{N}]+/gu) || [];
  return said.length > 0 && said.length <= 6 && said.every((w) => GREETING.has(w));
}
/** A rough stem, so that "exports" finds "export". */
const stem = (w: string) => (w.length > 4 ? w.replace(/(?:ing|ies|ed|es|s)$/, '') : w);
export function words(text: string): Set<string> {
  // "weekGrid.js" is found by "week grid" too.
  const spaced = text.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').toLowerCase();
  return new Set((spaced.match(/[\p{L}\p{N}]{2,}/gu) || []).filter((w) => !COMMON.has(w) && !(w.length < 3 && /^[a-z]+$/.test(w))).map(stem));
}

export type Match = { score: number; shared: number };
/** Rates each line against what is asked. A word that few lines have says more than one that most have. */
export function match(lines: string[], asked: string): Match[] {
  const wanted = words(asked);
  const sets = lines.map(words);
  const often = new Map<string, number>();
  for (const set of sets) for (const w of set) often.set(w, (often.get(w) || 0) + 1);
  return sets.map((set) => {
    const hits = [...set].filter((w) => wanted.has(w));
    return { shared: hits.length, score: hits.reduce((n, w) => n + Math.log(1 + lines.length / often.get(w)!), 0) };
  });
}

/**
 * Rates passages that a full-text search brought up. `score`: how much of the question a passage has, from 0 to 1, where
 * a rare word counts more. `clear`: it is not only one common word. `rare`: the words in common that few passages have.
 * `total`: how many passages there are in all.
 */
export function rate(sets: Set<string>[], wanted: string[], total: number): { score: number; clear: boolean; hits: string[]; rare: string[] }[] {
  const often = new Map(wanted.map((w) => [w, sets.filter((s) => s.has(w)).length]));
  const weight = new Map(wanted.map((w) => [w, Math.log(1 + total / Math.max(1, often.get(w)!))]));
  // A word that no passage has says nothing about which one is right, but the question is less covered.
  const whole = wanted.reduce((n, w) => n + weight.get(w)!, 0);
  return sets.map((set) => {
    const hits = wanted.filter((w) => set.has(w));
    const rare = hits.filter((w) => often.get(w)! <= 4);
    // One word is enough when it is rare here.
    return { score: hits.reduce((n, w) => n + weight.get(w)!, 0) / whole, clear: hits.length >= Math.min(2, wanted.length) || rare.length > 0, hits, rare };
  });
}

/** Two lines that say nearly the same. Numbers and names in it must agree: "port 3000" is not "port 4000", and "Node 8" not "Node 9". */
export function sameMeaning(a: string, b: string): boolean {
  const [x, y] = [words(a), words(b)];
  if (x.size < 3 || y.size < 3) return false;
  const digits = (s: string) => [...new Set(s.toLowerCase().match(/[\p{L}\p{N}]*\p{N}+(?:\.\p{N}+)*[\p{L}\p{N}]*/gu) || [])].sort().join(' ');
  if (digits(a) !== digits(b)) return false;
  // One of them says no and the other does not.
  const no = (s: string) => /\b(?:not|never|no|without|cannot|don['’]?t|doesn['’]?t|can['’]?t|isn['’]?t)\b/i.test(s);
  if (no(a) !== no(b)) return false;
  const both = [...x].filter((w) => y.has(w)).length;
  return both / (x.size + y.size - both) >= 0.75;
}
