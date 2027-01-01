import type { CutPart } from '../../shared/cuts';
import type { Word } from '../cuts/listen';
import { jumps } from '../video/learn';

/**
 * The craft of an editor, as far as it can be worked out: which part of a wide picture belongs into an upright one, how
 * the colours of different cameras come together, where the beat falls, and what nobody wants to hear in a finished film.
 */
export const GRADES = ['natural', 'film', 'warm', 'cool', 'vivid', 'mono'] as const;
export type Grade = (typeof GRADES)[number];
/** Small pictures of `WIDE` x `HIGH` points, three bytes each. */
export const WIDE = 96, HIGH = 96;

// ------------------------------------------------------------- what matters in a picture

/**
 * Where the middle of the crop belongs, from 0 to 1 along the side that is cut: where there is sharp detail and skin. A
 * blurred background has neither. `keep`: how much of that side stays.
 */
export function focusOf(frames: Buffer[], keep: number, upright = true): number {
  if (keep >= 0.999 || !frames.length) return 0.5;
  const long = upright ? WIDE : HIGH, across = upright ? HIGH : WIDE;
  const sum = new Float64Array(long);
  for (const f of frames) for (let a = 0; a < long - 1; a++) for (let b = 0; b < across - 1; b++) {
    const [x, y] = upright ? [a, b] : [b, a];
    const i = (y * WIDE + x) * 3, r = f[i], g = f[i + 1], bl = f[i + 2];
    const right = i + 3, down = i + WIDE * 3;
    const edge = Math.abs(f[right + 1] - g) + Math.abs(f[down + 1] - g);
    const skin = r > 70 && g > 40 && r > g * 1.12 && g > bl * 1.02 && r - bl > 22 && r - bl < 130;
    // What stands at the very top or bottom is seldom what the picture is about.
    const mid = upright ? 1 - Math.abs(b / across - 0.42) * 0.9 : 1;
    sum[a] += (Math.min(90, edge) ** 1.3 * 0.12 + (skin ? 14 : 0)) * mid;
  }
  const window = Math.max(1, Math.round(long * keep));
  const all = sum.reduce((s, v) => s + v, 0);
  if (all <= 0) return 0.5;
  const weigh = (from: number) => {
    let inside = 0, balance = 0;
    for (let k = 0; k < window; k++) (inside += sum[from + k]), (balance += sum[from + k] * ((k + 0.5) / window - 0.5));
    // It should lie in the middle of the crop, and when nothing stands out, the middle of the picture is right.
    return inside / all - (inside ? Math.abs(balance / inside) * 0.35 : 0) - Math.abs((from + window / 2) / long - 0.5) * 0.12;
  };
  let best = { from: 0, score: -Infinity };
  for (let from = 0; from + window <= long; from++) {
    const score = weigh(from);
    if (score > best.score) best = { from, score };
  }
  return long === window ? 0.5 : Math.round((best.from / (long - window)) * 1000) / 1000;
}

// ------------------------------------------------------------- colours

export type Tone = { /** The darkest, the middle and the lightest, from 0 to 1. */ low: number; mid: number; high: number; /** How much red and blue stand over green in the middle tones. */ red: number; blue: number };
export function toneOf(frames: Buffer[]): Tone {
  const light: number[] = [];
  let red = 0, blue = 0, n = 0;
  for (const f of frames) for (let i = 0; i + 2 < f.length; i += 3) {
    const y = (0.2126 * f[i] + 0.7152 * f[i + 1] + 0.0722 * f[i + 2]) / 255;
    light.push(y);
    const most = Math.max(f[i], f[i + 1], f[i + 2]), least = Math.min(f[i], f[i + 1], f[i + 2]);
    // Only what is nearly grey tells something about the light: an orange suit is meant to be orange.
    if (y > 0.15 && y < 0.9 && most - least < 46) (red += f[i] / (f[i + 1] + 1)), (blue += f[i + 2] / (f[i + 1] + 1)), n++;
  }
  light.sort((a, b) => a - b);
  const at = (k: number) => light[Math.min(light.length - 1, Math.floor(light.length * k))] ?? 0.5;
  return { low: at(0.02), mid: at(0.5), high: at(0.98), red: n > light.length * 0.04 ? red / n : 1, blue: n > light.length * 0.04 ? blue / n : 1 };
}
const USUAL: Tone = { low: 0.03, mid: 0.36, high: 0.93, red: 1, blue: 1 };
const between = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const r3 = (x: number) => String(Math.round(x * 1000) / 1000);
/** Brings one picture near to the others, never the whole way: a night stays a night. */
export function evened(own: Tone, to: Tone = USUAL): string {
  const steps: string[] = [];
  const black = between(own.low - to.low, 0, 0.1) * 0.7, white = between(1 - (to.high - own.high) * 0.5, 0.86, 1);
  const night = own.mid < 0.1;
  const gain = (own: number, want: number) => between(1 + (want / own - 1) * 0.55, 0.92, 1.08);
  const r = gain(own.red, to.red), b = gain(own.blue, to.blue);
  if (black > 0.01 || white < 0.99 || Math.abs(r - 1) > 0.01 || Math.abs(b - 1) > 0.01) {
    const top = night ? 1 : white;
    steps.push(`colorlevels=rimin=${r3(black)}:gimin=${r3(black)}:bimin=${r3(black)}:rimax=${r3(between(top / r, 0.5, 1))}:gimax=${r3(top)}:bimax=${r3(between(top / b, 0.5, 1))}`);
  }
  if (!night && own.mid < 0.95) {
    const gamma = between(Math.log(Math.max(0.05, own.mid)) / Math.log(own.mid + (to.mid - own.mid) * 0.5), 0.8, 1.25);
    if (Math.abs(gamma - 1) > 0.03) steps.push(`eq=gamma=${r3(gamma)}`);
  }
  return steps.join(',');
}
/** The last touch, the same for every picture of the film. */
export const LOOKS: Record<Grade, string> = {
  natural: '',
  film: "curves=master='0/0.015 0.25/0.215 0.75/0.79 1/0.975',colorbalance=rs=-0.05:gs=0.005:bs=0.055:rh=0.045:gh=0.01:bh=-0.045,eq=saturation=0.94,vignette=angle=PI/5.5,noise=alls=4:allf=t",
  warm: "colorbalance=rs=0.02:bs=-0.03:rm=0.035:bm=-0.045:rh=0.05:gh=0.015:bh=-0.05,eq=saturation=1.05,vignette=angle=PI/7",
  cool: "curves=master='0/0 0.25/0.21 0.75/0.78 1/1',colorbalance=rs=-0.06:gs=0.005:bs=0.07:rm=-0.03:bm=0.04:rh=0.01:bh=0.01,eq=saturation=0.88,vignette=angle=PI/5.5,noise=alls=3:allf=t",
  vivid: "curves=master='0/0 0.25/0.22 0.75/0.8 1/1',eq=saturation=1.22",
  mono: "hue=s=0,curves=master='0/0 0.25/0.18 0.75/0.82 1/1',vignette=angle=PI/5.5,noise=alls=6:allf=t",
};

// ------------------------------------------------------------- the beat

/** Every beat of a tune, in seconds, or nothing when it has no clear beat. `tone`: one channel. */
export function beats(tone: Int16Array, rate: number): number[] {
  const hop = 128, j = jumps(tone, rate);
  if (!j) return [];
  const long = j.length, own = j.reduce((s, v) => s + v * v, 0) / long;
  const at = (x: number) => { const a = Math.floor(x); return a + 1 < long ? j[a] + (j[a + 1] - j[a]) * (x - a) : 0; };
  // How much of the jumps falls on an even row of beats, for each pace and each first beat.
  const on = (lag: number, first: number) => { let s = 0, n = 0; for (let x = first; x < long - 1; x += lag) (s += Math.max(at(x - 1), at(x), at(x + 1))), n++; return n ? s / n : 0; };
  let best = { score: 0, lag: 0, first: 0 };
  const look = (from: number, to: number, step: number, parts: number) => {
    for (let bpm = from; bpm <= to; bpm += step) {
      const lag = ((60 / bpm) * rate) / hop;
      for (let k = 0; k < parts; k++) {
        const first = (lag * k) / parts, score = on(lag, first) * Math.exp(-0.5 * (Math.log2(bpm / 112) / 0.75) ** 2);
        if (score > best.score) best = { score, lag, first };
      }
    }
  };
  look(66, 170, 1, 16);
  // Silence has no beat.
  if (!best.lag) return [];
  const near = ((60 / best.lag) * rate) / hop;
  look(near - 1, near + 1, 0.05, 32);
  if (best.score < Math.sqrt(own) * 1.1) return [];
  const out: number[] = [];
  for (let x = best.first; x < long; x += best.lag) out.push((x * hop) / rate);
  return out;
}
/** A piece that begins or ends in the middle of a sentence, with the seconds that would hold the whole of it. Free models shorten films like that. */
export function torn(words: { text: string; at: number }[], from: number, to: number): { begins?: number; ends?: number; text: string } | null {
  const ended = (w: string) => /[.,!?;:…]["”’)]*$/.test(w);
  const first = words.findIndex((w) => w.at >= from - 0.01), last = words.findLastIndex((w) => w.at < to - 0.04);
  if (first < 0 || last < first) return null;
  // Whoever pauses for so long begins anew, whatever the model for speech wrote.
  const joined = (i: number) => i > 0 && i < words.length && !ended(words[i - 1].text) && words[i].at - words[i - 1].at < 1.2;
  const out: { begins?: number; ends?: number; text: string } = { text: words.slice(first, last + 1).map((w) => w.text).join(' ') };
  if (joined(first)) {
    let i = first;
    while (joined(i)) i--;
    out.begins = Math.max(0, Math.round((words[i].at - 0.05) * 10) / 10);
  }
  if (joined(last + 1)) {
    let i = last + 1;
    while (joined(i)) i++;
    out.ends = Math.round((words[i] ? Math.min(words[i].at - 0.05, words[i - 1].at + 0.8) : words[i - 1].at + 0.8) * 10) / 10;
  }
  return out.begins !== undefined || out.ends !== undefined ? out : null;
}
/** Where one stretch of a film changes its picture, in seconds of the result and on its pictures. The first picture shown is the first one after `from`. */
export function turnsIn(shots: number[], from: number, seconds: number, speed: number, own: number, rate: number): number[] {
  const first = Math.ceil(from * own - 0.01) / own;
  return shots.map((t) => Math.floor(((t - first) / speed) * rate + 0.02) / rate).filter((t) => t > 0 && t < seconds);
}
/** Where a big title stands best, as a part of the height. Its usual place wins unless another one is clearly calmer. */
export function calmest(shots: Buffer[], kind: 'hook' | 'end', tall: boolean): number {
  const usual = kind === 'end' ? 0.46 : tall ? 0.34 : 0.42;
  const reach = kind === 'end' ? 0.09 : 0.11;
  const cost = (middle: number) => {
    let sum = 0, square = 0, n = 0;
    for (const s of shots) for (let y = Math.round((middle - reach) * HIGH); y < (middle + reach) * HIGH; y++) for (let x = Math.round(WIDE * 0.12); x < WIDE * 0.88; x++) {
      const i = (y * WIDE + x) * 3, l = (s[i] * 0.21 + s[i + 1] * 0.72 + s[i + 2] * 0.07) / 255;
      (sum += l), (square += l * l), n++;
    }
    const mean = sum / n;
    return mean + Math.sqrt(Math.max(0, square / n - mean * mean)) * 1.5 + Math.abs(middle - usual) * 0.5;
  };
  const places = tall ? [0.2, 0.25, 0.3, 0.34, 0.4, 0.46, 0.52, 0.58] : [0.25, 0.35, 0.42, 0.46, 0.55, 0.65];
  const best = places.map((m) => [cost(m), m]).sort((a, b) => a[0] - b[0])[0];
  return best[0] < cost(usual) - 0.06 ? best[1] : usual;
}
/** Where a tune opens up: the seconds from which it is clearly louder than before, the clearest first. */
export function rises(tone: Int16Array, rate: number): number[] {
  const step = Math.round(rate / 10), n = Math.floor(tone.length / step), loud = new Float64Array(n);
  for (let i = 0; i < n; i++) { let e = 0; for (let k = 0; k < step; k++) e += (tone[i * step + k] / 32768) ** 2; loud[i] = e / step; }
  const mean = (a: number, b: number) => { let s = 0; for (let i = a; i < b; i++) s += loud[i]; return 10 * Math.log10(s / (b - a) + 1e-9); };
  const all: { at: number; by: number }[] = [];
  for (let i = 40; i + 50 < n; i++) {
    const after = mean(i, i + 50);
    // Out of nothing everything is a rise, and what stays quiet is none.
    if (after > -32) all.push({ at: i, by: after - Math.max(-42, mean(i - 40, i)) });
  }
  const out: { at: number; by: number }[] = [];
  for (const r of all.sort((a, b) => b.by - a.by)) {
    if (r.by < 4 || out.length === 4) break;
    if (out.every((o) => Math.abs(o.at - r.at) > 80)) out.push(r);
  }
  // The very stroke with which it begins.
  const j = jumps(tone, rate);
  return out.map((r) => {
    let best = r.at / 10, most = -Infinity;
    for (let k = Math.round(((r.at / 10 - 0.7) * rate) / 128); j && k < ((r.at / 10 + 0.7) * rate) / 128 && k < j.length; k++) if (j[k] > most) (most = j[k]), (best = (k * 128) / rate);
    return Math.round(best * 100) / 100;
  });
}
/** The nearest beat, when it is near enough that nobody misses anything. */
export function toBeat(x: number, all: number[], most = 0.2): number {
  let best = x, d = most;
  for (const b of all) if (Math.abs(b - x) < d) (best = b), (d = Math.abs(b - x));
  return best;
}

// ------------------------------------------------------------- what is said

/** What people say when something went wrong, or to whoever films them. */
const SLIP = /\b(sorry|oops|no,? wait|wait,? no|scratch that|strike that|let me (start|try|say|do) (that |it |this )?(again|over)|start (again|over)|one more time|take (two|three|four|2|3|4)|cut that|(are we|is it|is this) (rolling|recording|on)|i (messed|screwed) (that )?up|what (was|am) i)\b/i;
export type Slip = { from: number; to: number; text: string; why: 'slip' | 'again' };
/** Sentences that hold a slip, or that are said again later and better, as far as they lie in what was chosen. */
export function slips(parts: CutPart[], chosen: { from: number; to: number }[]): Slip[] {
  const inside = (p: CutPart) => chosen.some((c) => Math.min(p.to, c.to) - Math.max(p.from, c.from) > (p.to - p.from) * 0.5);
  const used = parts.filter((p) => p.text && inside(p));
  return used.flatMap((p): Slip[] => {
    if (SLIP.test(p.text)) return [{ from: p.from, to: p.to, text: p.text, why: 'slip' }];
    const better = p.again !== undefined && used.some((q) => q.n === p.again);
    return better ? [{ from: p.from, to: p.to, text: p.text, why: 'again' }] : [];
  });
}
const HUM = /^(u+h*m*|e+r+m*|h+m+|a+h+)[.,…]*$/i;
/**
 * The stretches of a part that stay: without what the agent left out, without hums, and without pauses longer than a breath.
 * Cuts stand in the quiet beside the words.
 */
export function stretches(from: number, to: number, { parts, words, without = [], tight }: { parts: CutPart[]; words: Word[]; without?: { from: number; to: number }[]; tight: boolean }): { from: number; to: number }[] {
  const gone = without.map((g) => ({ ...g }));
  if (tight) {
    const said = parts.filter((p) => p.text && p.to > from && p.from < to);
    for (let i = 1; i < said.length; i++) if (said[i].from - said[i - 1].to > 0.55) gone.push({ from: said[i - 1].to + 0.16, to: said[i].from - 0.12 });
    words.forEach((w, i) => {
      const next = words[i + 1]?.at;
      if (HUM.test(w.text) && next !== undefined && next - w.at > 0.12 && next - w.at < 1.5) gone.push({ from: w.at - 0.03, to: next - 0.05 });
    });
  }
  let left = [{ from, to }];
  for (const g of gone) left = left.flatMap((s) => (g.to <= s.from || g.from >= s.to ? [s] : [{ from: s.from, to: g.from }, { from: g.to, to: s.to }]));
  return left.filter((s) => s.to - s.from >= 0.12).sort((a, b) => a.from - b.from);
}
/** A stretch of a clip that shows one shot: the nearest place at which the picture does not change in the middle of it. */
export function oneShot(from: number, long: number, seconds: number, turns: number[]): number {
  const clear = (a: number) => a >= 0 && a + long <= seconds + 0.01 && !turns.some((t) => t > a + 0.001 && t < a + long - 0.02);
  if (clear(from)) return from;
  const places = turns.flatMap((t) => [t + 0.05, t - long - 0.05]).filter((a) => clear(a) && Math.abs(a - from) < Math.max(1.5, long));
  return places.sort((a, b) => Math.abs(a - from) - Math.abs(b - from))[0] ?? from;
}
