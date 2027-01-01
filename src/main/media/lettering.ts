import { GlobalFonts, createCanvas } from '@napi-rs/canvas';
import { stamp, safe } from '../cuts/titles';
import type { Line, Said } from '../video/words';

/**
 * Titles and captions that look designed, drawn by FFmpeg (ASS). Every line is measured first, so that nothing is ever cut
 * off at the edge, and every movement is worked out here picture by picture, because ASS itself moves only evenly.
 * Letters: resources/titles.ttf (Anton) and titles-small.ttf (Barlow), both under the Open Font License.
 */
export const LETTERING = ['bold', 'cinema', 'clean'] as const;
export type Lettering = (typeof LETTERING)[number];
export const TITLE_KINDS = ['hook', 'line', 'name', 'end'] as const;
export type TitleKind = (typeof TITLE_KINDS)[number];
export type Title = { from: number; to: number; text: string; small?: string; kind: TitleKind; /** Its middle, as a part of the height. */ middle?: number };
type Face = { family: string; /** Height of a line in libass for one em: what Windows calls ascent and descent. */ box: number; /** How far the middle of a capital lies under the middle of that line, in em. */ low: number };
const FACES = {
  big: { family: 'Anton', box: 3550 / 2048, low: 221 / 2048 },
  plain: { family: 'Barlow SemiBold', box: 1.361, low: (1112 - 350) / 1000 - 1.361 / 2 },
  round: { family: 'Milo Captions', box: 1.377, low: (1077 - 352) / 1000 - 1.377 / 2 },
} satisfies Record<string, Face>;
const known = new Set<string>();
/** The three files, so that a line can be measured with the letters in which FFmpeg will draw it. */
export function readLetters(files: { big: string; plain: string; round: string }) {
  for (const [k, file] of Object.entries(files)) if (!known.has(file) && GlobalFonts.registerFromPath(file, FACES[k as keyof typeof FACES].family)) known.add(file);
}
const paint = createCanvas(8, 8).getContext('2d');
export function wide(text: string, face: Face, em: number, space = 0): number {
  paint.font = `${em}px "${face.family}"`;
  return paint.measureText(text).width + space * text.length;
}
/** Words on at most `most` lines, as even as they get. */
export function broken(words: string[], most: number, width: (line: string) => number): string[] {
  const whole = words.join(' ');
  let best = { lines: [whole], widest: width(whole) };
  const go = (rest: string[], lines: string[]) => {
    if (!rest.length) {
      const widest = Math.max(...lines.map(width));
      // One more line has to be worth it.
      if (widest < best.widest * (lines.length > best.lines.length ? 0.82 : 1)) best = { lines, widest };
      return;
    }
    if (lines.length === most) return;
    for (let n = rest.length; n > 0; n--) go(rest.slice(n), [...lines, rest.slice(0, n).join(' ')]);
  };
  if (words.length <= 12) go(words, []);
  return best.lines;
}
const colour = (hex: string) => `&H${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`.toUpperCase();
const n = (x: number) => String(Math.round(x * 10) / 10);
const settle = (p: number) => 1 - (1 - Math.min(1, Math.max(0, p))) ** 4;

export function lettering({ width: W, height: H, rate, style, accent = '#FFD75A', lines, titles, seconds }: { width: number; height: number; rate: number; style: Lettering; accent?: string; lines: Line[]; titles: Title[]; seconds: number }): string {
  const tall = H > W * 1.2, unit = Math.min(W, H);
  const events: string[] = [];
  const strong = colour(accent), white = '&HFFFFFF&', dark = '&H0C0A08&';
  const say = (layer: number, from: number, to: number, face: Face, em: number, tags: string, text: string) => {
    if (Math.min(seconds, to) - from > 0.005) events.push(`Dialogue: ${layer},${stamp(from)},${stamp(Math.min(seconds, to))},N,,0,0,0,,{\\fn${face.family}\\fs${n(em * face.box)}\\q2${tags}}${text}`);
  };
  /** `tags` for every picture while it arrives, and once for the time in which it stands. */
  const arrive = (from: number, to: number, long: number, tags: (p: number) => string, draw: (from: number, to: number, tags: string) => void, leave = 0.14) => {
    const steps = Math.max(1, Math.round(long * rate));
    for (let i = 0; i < steps; i++) if (from + i / rate < to) draw(from + i / rate, Math.min(to, from + (i + 1) / rate), tags((i + 0.5) / steps));
    if (from + steps / rate < to) draw(from + steps / rate, to, `${tags(1)}\\fad(0,${Math.round(leave * 1000)})`);
  };
  /** One line that rises out of nothing behind an edge that nobody sees, with a soft shade under it. */
  const rise = (text: string, face: Face, em: number, x: number, y: number, left: boolean, from: number, to: number, tint: string, space = 0) => {
    const plain = safe(text), high = em * 1.25, w = wide(plain.replaceAll('*', ''), face, em, space);
    const at = (p: number) => `\\an${left ? 4 : 5}\\pos(${n(x)},${n(y - em * face.low + (1 - settle(p)) * high)})\\fsp${n(space)}`;
    const a = left ? x : x - w / 2;
    const edge = `\\clip(${Math.max(0, Math.floor(a - em * 0.3))},${Math.max(0, Math.floor(y - high * 0.62))},${Math.min(W, Math.ceil(a + w + em * 0.3))},${Math.min(H, Math.ceil(y + high * 0.56))})`;
    // A word between stars stands in the strong colour.
    let on = false;
    const shown = plain.split('*').map((t, i) => (i ? ((on = !on), `{\\1c${on ? strong : tint}}${t}`) : t)).join('');
    arrive(from, to, 0.42, at, (a1, b1, t) => say(2, a1, b1, face, em, `${t}${edge}\\1c${tint}\\bord0\\shad0`, shown));
    arrive(from, to, 0.42, (p) => `\\an${left ? 4 : 5}\\pos(${n(x)},${n(y - em * face.low + em * 0.03)})\\fsp${n(space)}\\alpha&H${Math.round(255 - settle(p) * 130).toString(16).padStart(2, '0')}&`, (a1, b1, t) => say(1, a1, b1, face, em, `${t}\\1c${dark}\\3c${dark}\\bord${n(em * 0.07)}\\blur${n(Math.min(20, em * 0.13))}`, plain.replaceAll('*', '')));
  };
  const box = (layer: number, from: number, to: number, x: number, y: number, w: (p: number) => number, h: (p: number) => number, tint: string) =>
    arrive(from, to, 0.35, (p) => `\\an7\\pos(0,0)\\1c${tint}\\bord0\\shad0\\p1`, (a, b, t) => {
      const p = settle((a - from) / 0.35 + 0.08);
      events.push(`Dialogue: ${layer},${stamp(a)},${stamp(b)},N,,0,0,0,,{${t}}m ${n(x)} ${n(y)} l ${n(x + w(p))} ${n(y)} ${n(x + w(p))} ${n(y + h(p))} ${n(x)} ${n(y + h(p))}`);
    });

  // Apps lay their own buttons over the lowest quarter of an upright film.
  const low = H * (tall ? 0.735 : 0.87);
  const loud = style === 'bold', film = style === 'cinema';
  const face = loud ? FACES.big : film ? FACES.plain : FACES.round;
  const size = unit * (loud ? 0.088 : film ? 0.06 : 0.066);
  const room = W * 0.86;
  for (const l of lines) {
    const words = l.words.map((w) => safe(loud ? w.text.replace(/[.,;:]+$/, '').toUpperCase() : w.text));
    const em = size * Math.min(1, room / wide(words.join(' '), face, size));
    const edge = loud ? `\\bord${n(em * 0.075)}\\3c${dark}\\shad0` : film ? '\\bord0\\shad0' : `\\bord${n(em * 0.1)}\\3c${dark}\\shad0`;
    const place = `\\an5\\pos(${n(W / 2)},${n(low - em * face.low)})`;
    // A soft shade, so that light pictures do not swallow the words.
    say(3, l.from, l.to, face, em, `${place}\\1c${dark}\\3c${dark}\\1a&H60&\\3a&H60&\\bord${n(em * 0.12)}\\blur${n(em * 0.16)}${film ? '\\fad(90,90)' : ''}`, words.join(' '));
    if (film) {
      say(4, l.from, l.to, face, em, `${place}${edge}\\1c${white}\\fad(90,90)`, words.join(' '));
      continue;
    }
    for (const [i, w] of l.words.entries()) {
      const from = i ? w.from : l.from, to = l.words[i + 1]?.from ?? l.to;
      const shown = words.map((x, k) => (k === i ? `{\\1c${strong}}${x}{\\1c${white}}` : x)).join(' ');
      // The whole line jumps a little when it comes, and never again: words that keep jumping cannot be read.
      if (!i) arrive(from, to, loud ? 0.13 : 0.08, (p) => `\\fscx${n(86 + 14 * settle(p))}\\fscy${n(86 + 14 * settle(p))}`, (a, b, t) => say(4, a, b, face, em, `${place}${edge}\\1c${white}${t}`, shown), 0);
      else say(4, from, to, face, em, `${place}${edge}\\1c${white}`, shown);
    }
  }
  for (const t of titles) {
    const type = loud || film ? FACES.big : FACES.round, up = loud || film;
    const text = up ? t.text.toUpperCase() : t.text, bare = text.split(/\s+/).filter(Boolean);
    if (!bare.length) continue;
    const measure = (em: number, space = 0) => (line: string) => wide(line.replaceAll('*', ''), type, em, space);
    if (t.kind === 'name') {
      // Above the captions, at the left edge, where a name is expected.
      const em = Math.min(unit * 0.07, (unit * 0.07 * W * 0.74) / measure(unit * 0.07)(text)), x = W * (tall ? 0.085 : 0.06), y = low - unit * (t.small ? 0.235 : 0.19);
      box(2, t.from, t.to, x, y - em * 0.5, () => Math.max(4, unit * 0.008), (p) => (em * (t.small ? 1.75 : 1)) * p, strong);
      rise(text, type, em, x + unit * 0.032, y, true, t.from + 0.08, t.to, white);
      if (t.small) rise(t.small, FACES.plain, em * 0.52, x + unit * 0.034, y + em * 0.93, true, t.from + 0.2, t.to, white);
      continue;
    }
    const most = t.kind === 'line' ? 2 : tall ? 4 : 2;
    const space = t.kind === 'end' ? unit * 0.006 : 0;
    const full = unit * (t.kind === 'hook' ? (tall ? 0.2 : 0.15) : t.kind === 'end' ? 0.12 : 0.085);
    const rows = broken(bare, most, measure(100));
    const em = Math.min(full, ...rows.map((r) => (full * W * (tall ? 0.84 : 0.78)) / measure(full, space)(r)));
    const step = em * (type === FACES.big ? 1.02 : 1.12), small = Math.max(unit * 0.036, em * 0.24);
    const middle = H * (t.middle ?? (t.kind === 'end' ? 0.46 : t.kind === 'hook' ? (tall ? 0.34 : 0.42) : tall ? 0.2 : 0.16));
    let y = middle - ((rows.length - 1) * step) / 2;
    for (const [i, r] of rows.entries()) rise(r, type, em, W / 2, y, false, t.from + i * 0.09, t.to, white, space), (y += step);
    if (t.small) {
      const fit = Math.min(small, (small * W * 0.84) / wide(t.small, FACES.plain, small, small * 0.06));
      rise(t.small, FACES.plain, fit, W / 2, y - step + em * 0.62 + fit * 1.1, false, t.from + rows.length * 0.09 + 0.12, t.to, strong, fit * 0.06);
    }
  }
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: N,Milo Captions,40,&H00FFFFFF,&H00FFFFFF,&H00080A0C,&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events.join('\n')}
`;
}
/** Few words at a time for loud letters, half a sentence for quiet ones. */
export const AT_ONCE: Record<Lettering, [words: number, letters: number]> = { bold: [3, 16], cinema: [7, 30], clean: [5, 24] };
export type { Said };
