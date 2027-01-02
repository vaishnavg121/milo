import { createHash, randomUUID } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { z } from 'zod';
import type { CutFile, CutPart, CutShape } from '../../shared/cuts';
import { parts as partsOf, type Word } from '../cuts/listen';
import { finishArgs, frameOf, framesOf, opened, pieceArgs, type Frame } from '../cuts/make';
import { begin, spoken } from '../cuts/plan';
import { probe, shots } from '../cuts/probe';
import { gain, measureArgs, mixArgs } from '../video/joinArgs';
import { ffmpeg, whole as wholeFile } from '../video/run';
import { captions } from '../video/words';
import { GRADES, HIGH, LOOKS, WIDE, beats, evened, calmest, focusOf, oneShot, turnsIn, rises, slips, stretches, torn, toBeat, toneOf, type Slip, type Tone } from './editing';
import { AT_ONCE, LETTERING, TITLE_KINDS, lettering, readLetters, type Title } from './lettering';
import { listened, type Ear } from './listen';
import { SOUND_RATE, makeSound, wav } from './sounds';

/**
 * A folder with the user's own material: what is in every film, sound and picture, and a film that is put together from
 * them. Milo only reads these files. What it heard is kept on this computer, so the same file is listened to once.
 */
const FILM = /\.(mp4|mov|mkv|webm|m4v|avi)$/i;
const SOUND = /\.(wav|mp3|m4a|aac|ogg|opus|flac)$/i;
const PHOTO = /\.(png|jpe?g|webp|svg|gif|bmp|avif)$/i;
const TEXT = /\.(txt|md|srt|csv|json|html?|pdf|docx?|pptx?|xlsx?)$/i;
const HIDDEN = /^(\.|node_modules$|\$RECYCLE|System Volume|Thumbs\.db$|desktop\.ini$)/i;
export const MATERIAL_LIMITS = { files: 300, deep: 6, listen: 2 * 3600, text: 24_000, cells: 24, parts: 80, seconds: 3600 } as const;

type Kind = 'film' | 'sound' | 'picture' | 'text';
type Found = { name: string; path: string; kind: Kind; size: number; stamp: string };
type Known = { stamp: string; file: CutFile; parts: CutPart[]; words: Word[]; /** The model for voice typing was there. */ heard: boolean; shots: number[]; /** A tune: where it opens up. */ rises?: number[] };
type Kept = { root: string; since: number; originals: Record<string, string>; known: Record<string, Known> };
export type MaterialDeps = {
  editor: () => string | null;
  ear: Ear;
  /** The letters of captions. Those of the titles lie beside them: titles.ttf and titles-small.ttf. */
  letters: () => string;
  /** Where Milo keeps what it heard. */
  folder: string;
};
export class Fault extends Error {}
const slashed = (p: string) => p.replaceAll('\\', '/');
const key = (p: string) => slashed(p).toLowerCase();
const time = (s: number) => (s < 60 ? `${s.toFixed(1)} s` : `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')} min`);
const at = (s: number) => s.toFixed(1);

const TONE = 11_025;
const second = z.number().min(0).max(36_000);
export const CAMERA = ['in', 'out', 'left', 'right', 'still'] as const;
const shown = { focus: z.number().min(0).max(1).optional(), camera: z.enum(CAMERA).optional(), speed: z.number().min(0.25).max(8).optional() };
const over = z.strictObject({ file: z.string().min(1).max(300), from: second.optional(), after: second.optional(), on: second.optional(), seconds: z.number().min(0.2).max(600).optional(), sound: z.boolean().optional(), ...shown });
const part = z.strictObject({
  file: z.string().min(1).max(300), from: second.optional(), to: second.optional(), seconds: z.number().min(0.2).max(600).optional(), without: z.array(z.strictObject({ from: second, to: second })).max(40).optional(),
  title: z.string().trim().max(120).optional(), small: z.string().trim().max(80).optional(), kind: z.enum(TITLE_KINDS).optional(),
  fit: z.enum(['fill', 'whole']).optional(), ground: z.string().regex(/^#[0-9a-f]{6}$/i).optional(), mute: z.boolean().optional(), begins: z.enum(['cut', 'flash', 'black']).optional(), over: z.array(over).max(30).optional(), ...shown,
});
export const filmSchema = z.strictObject({
  file: z.string(), shape: z.enum(['same', 'tall', 'wide', 'square']).optional(), parts: z.array(part).min(1).max(MATERIAL_LIMITS.parts), captions: z.boolean().optional(),
  spelling: z.array(z.strictObject({ heard: z.string().min(1).max(60), right: z.string().min(1).max(60) })).max(40).optional(),
  style: z.enum(LETTERING).optional(), accent: z.string().regex(/^#[0-9a-f]{6}$/i).optional(), look: z.enum(GRADES).optional(), like: z.string().min(1).max(300).optional(), pauses: z.enum(['short', 'keep']).optional(), accents: z.boolean().optional(),
  music: z.strictObject({ file: z.string().min(1).max(300), louder: z.number().min(-24).max(12).optional(), from: second.optional(), opens: z.number().int().min(1).max(MATERIAL_LIMITS.parts).optional() }).optional(), clean: z.boolean().optional(),
  length: z.number().min(1).max(3600).optional(), sure: z.boolean().optional(),
});
export type FilmPlan = z.infer<typeof filmSchema>;
type Part = FilmPlan['parts'][number];

/** Moves the edges of a cut to where nobody speaks: beside the sentence or the word that the agent meant. */
export function edges(from: number, to: number, seconds: number, parts: CutPart[], words: Word[]): [number, number] {
  const said = parts.filter((p) => p.text);
  if (!words.length || !said.length) return [from, Math.min(to, seconds)];
  const near = (x: number, all: number[]) => all.reduce((best, v) => (Math.abs(v - x) < Math.abs(best - x) ? v : best), Infinity);
  const starts = near(from, said.map((p) => p.from)), ends = near(to, said.map((p) => p.to));
  let a = from, b = Math.min(to, seconds);
  if (Math.abs(starts - from) <= 0.4) {
    const before = Math.max(0, ...said.filter((p) => p.to <= starts).map((p) => p.to));
    a = Math.max(before, starts - 0.09);
  } else {
    // In the middle of a sentence a cut stands just before a word.
    const word = near(from, words.map((w) => w.at));
    if (Math.abs(word - from) <= 0.4) a = Math.max(0, word - 0.04);
  }
  if (Math.abs(ends - to) <= 0.4) b = Math.min(seconds, ends + 0.16, ...said.filter((p) => p.from >= ends).map((p) => p.from));
  else {
    const word = near(to, words.map((w) => w.at));
    if (Math.abs(word - to) <= 0.4) b = Math.max(a + 0.1, word - 0.02);
  }
  return [a, b];
}
type Placed = { n: number; file: string; kind: Kind; seconds: number; picture: boolean; /** Words are heard in it. */ speaks: boolean; covered: boolean; from: number; to: number };
/** What looks wrong in an order, before minutes are spent on it. `said`: the sentences of each film, without those that are said again. */
export function doubts(parts: Placed[], seconds: number, length: number | undefined, sound: boolean, said: Record<string, { from: number; to: number; text: string }[]>): string[] {
  const out: string[] = [];
  const sum = (some: Placed[]) => some.reduce((n, p) => n + p.seconds, 0);
  if (length && Math.abs(seconds - length) > Math.max(1.5, length * 0.12)) out.push(`The parts come to ${at(seconds)} seconds, and it should be about ${at(length)}.`);
  if (sound) return out;
  for (const p of parts.filter((q) => q.kind === 'sound' && !q.covered)) out.push(`Part ${p.n} (${p.file}) is a recording without a picture, so the screen stays empty for ${at(p.seconds)} seconds. Lay pictures or clips over it with "over". If it is a note to you, do what it asks and leave it out of the film.`);
  const silent = parts.filter((p) => !p.speaks && p.picture);
  const talks = [...new Set(parts.filter((p) => p.speaks && p.kind === 'film').map((p) => p.file))];
  const left = talks.flatMap((file) => (said[file] || []).filter((s) => !parts.some((p) => p.file === file && p.speaks && p.from < (s.from + s.to) / 2 && p.to > (s.from + s.to) / 2)).map((s) => ({ file, ...s })));
  // A logo at the end or a picture at the start is no fault.
  if (left.length && silent.length > 2 && sum(silent) > sum(parts.filter((p) => p.speaks)))
    out.push(`For ${at(sum(silent))} of ${at(seconds)} seconds nobody speaks (parts ${silent.map((p) => p.n).join(', ')}), and ${left.length} ${left.length === 1 ? 'sentence' : 'sentences'} of ${talks.join(' and ')} ${left.length === 1 ? 'is' : 'are'} not used, at ${left.slice(0, 8).map((s) => `${at(s.from)}-${at(s.to)}`).join(', ')}. Use the good ones, and lay the pictures and clips over them with "over" while the voice goes on.`);
  return out;
}
type Shown = { /** In the film. */ from: number; to: number; file: string; /** In the file. */ start: number; n: number; cover: boolean; moves: boolean };
/** What an editor would not let pass: slips that stay, one picture for too long, and the same moment twice. */
export function rough(said: { n: number; slips: Slip[] }[], seen: Shown[], seconds: number, tall: boolean, other: string[], pace?: number): string[] {
  const out: string[] = [];
  for (const { n, slips } of said) for (const s of slips.slice(0, 4)) out.push(s.why === 'slip'
    ? `Part ${n} keeps a slip: “${s.text.slice(0, 90)}” (${at(s.from)}-${at(s.to)}). Leave it out: {"without": [{"from": ${at(s.from)}, "to": ${at(s.to)}}]}, or choose other seconds.`
    : `In part ${n} “${s.text.slice(0, 90)}” (${at(s.from)}-${at(s.to)}) is said again later, and better. Leave the first try out with "without".`);
  // A face that speaks holds longer than anything else, and the last picture may stay.
  const most = (s: Shown) => (pace ? Math.min(12, Math.max(s.cover ? 2.6 : 3.6, pace * (s.cover ? 2.3 : 3.2))) : tall ? 4.5 : 9);
  const last = Math.max(...seen.map((s) => s.to));
  // A film of one picture only has no other to change to.
  if (other.length) for (const s of seen) if (s.to - s.from > most(s) && !(s.to === last && !s.cover && s.to - s.from < 6)) out.push(`From ${at(s.from)} to ${at(s.to)} only one picture is seen (part ${s.n}, ${s.file}). ${pace ? `In the film it should be like, a picture stays about ${at(pace)} seconds.` : 'People leave by then.'} Lay something over it with "over", or make it shorter. Not used so far: ${other.slice(0, 6).join(', ')}.`);
  const twice = seen.filter((s, i) => s.cover && s.moves && seen.some((q, k) => k < i && q.cover && q.file === s.file && Math.min(q.start + q.to - q.from, s.start + s.to - s.from) - Math.max(q.start, s.start) > 0.5));
  for (const s of twice.slice(0, 3)) out.push(`At ${at(s.from)} the same moment of ${s.file} is shown a second time. Take other seconds of it, or another file.`);
  if (out.length > 8) out.splice(8, out.length, 'And more of the same kind.');
  return seconds > 1 ? out : [];
}
/** Names and other words that the speech model wrote wrong. Several words may become one, or one several. */
export function spelled(said: { text: string; from: number }[], spelling: { heard: string; right: string }[]) {
  const plain = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const out = [...said];
  for (const { heard, right } of spelling) {
    const want = heard.split(/\s+/).map(plain).filter(Boolean), put = right.trim().split(/\s+/);
    if (!want.length) continue;
    for (let i = 0; i + want.length <= out.length; i++) {
      if (!want.every((w, k) => plain(out[i + k].text) === w)) continue;
      const old = out.slice(i, i + want.length), end = /[.,!?;:…]+$/.exec(old.at(-1)!.text)?.[0] || '';
      out.splice(i, want.length, ...put.map((text, k) => ({ text: k === put.length - 1 && !/[.,!?;:…]$/.test(text) ? text + end : text, from: old[Math.min(old.length - 1, Math.floor((k * old.length) / put.length))].from })));
      i += put.length - 1;
    }
  }
  return out;
}
type Camera = (typeof CAMERA)[number];
/** The camera on a picture that fills the frame: it comes nearer, goes back, or moves along. Worked out at twice the size, so that it glides. */
export function cameraFilter(camera: Camera, seconds: number, { width: W, height: H, rate }: Frame, focus: number): string {
  const frames = Math.max(1, Math.round(seconds * rate)), f = focus.toFixed(4);
  const cover = `scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase:flags=bicubic`;
  if (camera === 'left' || camera === 'right') {
    // As far as the picture goes, but never faster than the eye follows.
    const [a, b] = camera === 'right' ? [0, 1] : [1, 0];
    const way = `min(iw-ow,ow*${Math.min(0.5, 0.11 * seconds).toFixed(3)})`, from = `max(0,min(iw-ow-${way},(iw-ow)*${f}-${way}/2))`;
    return `scale=${Math.round(W * 2.16)}:${Math.round(H * 2.16)}:force_original_aspect_ratio=increase:flags=bicubic,crop=${W * 2}:${H * 2}:x='${from}+${way}*(${a}+(${b - a})*n/${frames})':y='(ih-oh)/2',scale=${W}:${H}:flags=lanczos`;
  }
  const much = Math.min(0.16, 0.035 * seconds + 0.02).toFixed(4);
  const z = camera === 'out' ? `1+${much}*(1-on/${frames})` : camera === 'still' ? '1' : `1+${much}*on/${frames}`;
  return `${cover},crop=${W * 2}:${H * 2}:(iw-ow)*${f}:(ih-oh)*${f},zoompan=z='${z}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=${W}x${H}:fps=${rate}`;
}
/** A picture that stays: it fills the frame and the camera moves slowly, or it stands whole on one colour or on its own blurred self. */
export function photoArgs(file: string, seconds: number, frame: Frame, fit: 'fill' | 'whole', ground: string | null, out: string, { camera = 'in', focus = 0.5, after = '' }: { camera?: Camera; focus?: number; after?: string } = {}): string[] {
  const { width: W, height: H, rate } = frame;
  const frames = Math.max(1, Math.round(seconds * rate));
  const small = `scale=${Math.round(W * (ground ? 0.86 : 1))}:${Math.round(H * (ground ? 0.8 : 1))}:force_original_aspect_ratio=decrease:flags=lanczos`;
  // The picture is read and made big once, and then stays: doing that for every frame took most of the time.
  const stays = `loop=loop=-1:size=1:start=0,setpts=N/${rate}/TB`;
  const filter = fit === 'whole'
    ? ground ? `[0:v]${small},${stays}[z];[1:v][z]overlay=(W-w)/2:(H-h)/2`
      : `[0:v]split[x][y];[x]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},scale=${Math.round(W / 24) * 2}:${Math.round(H / 24) * 2},gblur=sigma=6,scale=${W}:${H},eq=brightness=-0.12[g];[y]${small}[z];[g][z]overlay=(W-w)/2:(H-h)/2,${stays}`
    : `[1:v]null[g];[0:v]${cameraFilter(camera, seconds, frame, focus).replace(',', `,${stays},`)}[z];[g][z]overlay=0:0`;
  return [
    '-protocol_whitelist', 'file', '-i', file, '-f', 'lavfi', '-i', `color=c=0x${(ground || '#101312').slice(1)}:s=${W}x${H}:r=${rate}`, '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-filter_complex', `${filter}${after ? `,${after}` : ''},setsar=1,format=yuv420p[v]`, '-map', '[v]', '-map', '2:a', '-t', (frames / rate).toFixed(4), '-frames:v', String(frames), ...PIECE, out,
  ];
}
const PIECE = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-threads', '4', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'pcm_s16le'];
/** Other pictures over a part, while its own sound goes on. */
export function coverArgs(base: string, covers: { file: string; from: number; to: number }[], out: string): string[] {
  const steps = covers.map((c, i) => `[${i + 1}:v]setpts=PTS-STARTPTS+${c.from.toFixed(4)}/TB[c${i}];[${i ? `v${i - 1}` : '0:v'}][c${i}]overlay=enable='between(t,${c.from.toFixed(4)},${(c.to - 0.0005).toFixed(4)})':eof_action=repeat[v${i}]`);
  return ['-i', base, ...covers.flatMap((c) => ['-i', c.file]), '-filter_complex', steps.join(';'), '-map', `[v${covers.length - 1}]`, '-map', '0:a', ...PIECE, out];
}

export class Material {
  constructor(private deps: MaterialDeps) {}
  private kept = new Map<string, Kept>();
  private line: Promise<unknown> = Promise.resolve();

  private place = (root: string) => path.join(this.deps.folder, `${createHash('sha256').update(key(path.resolve(root))).digest('hex').slice(0, 24)}.json`);
  private async known(root: string): Promise<Kept | null> {
    const have = this.kept.get(key(root));
    if (have) return have;
    const read = await readFile(this.place(root), 'utf8').then((t) => JSON.parse(t) as Kept).catch(() => null);
    if (!read?.known || !read.originals) return null;
    this.kept.set(key(root), read);
    return read;
  }
  private async keep(k: Kept) {
    this.kept.set(key(k.root), k);
    await mkdir(this.deps.folder, { recursive: true });
    const file = this.place(k.root), part = `${file}.${randomUUID().slice(0, 8)}.part`;
    await writeFile(part, JSON.stringify(k));
    await rename(part, file);
  }
  /** Every film, sound, picture and text of the folder. Hidden folders and links are left alone. */
  private async walk(root: string): Promise<{ files: Found[]; more: boolean }> {
    const files: Found[] = [];
    let more = false;
    const go = async (folder: string, deep: number): Promise<void> => {
      for (const e of (await readdir(folder, { withFileTypes: true }).catch(() => [])).sort((a, b) => Number(a.isDirectory()) - Number(b.isDirectory()) || a.name.localeCompare(b.name, 'en', { numeric: true }))) {
        if (HIDDEN.test(e.name) || e.isSymbolicLink()) continue;
        const full = path.join(folder, e.name);
        if (e.isDirectory()) {
          if (deep < MATERIAL_LIMITS.deep) await go(full, deep + 1);
          else more = true;
          continue;
        }
        const kind: Kind | null = FILM.test(e.name) ? 'film' : SOUND.test(e.name) ? 'sound' : PHOTO.test(e.name) ? 'picture' : TEXT.test(e.name) ? 'text' : null;
        if (!kind || !e.isFile()) continue;
        if (files.length >= MATERIAL_LIMITS.files) return void (more = true);
        const s = await stat(full).catch(() => null);
        if (s) files.push({ name: slashed(path.relative(root, full)), path: full, kind, size: s.size, stamp: `${s.size} ${Math.round(s.mtimeMs)}` });
      }
    };
    await go(root, 0);
    return { files, more };
  }
  /** What agents made here from the user's files: the same facts, for whoever judges the result. Empty when there is nothing. */
  async made(root: string, words: boolean, signal: AbortSignal): Promise<string> {
    const { files } = await this.walk(root);
    const originals = (await this.known(root))?.originals || {};
    const names = files.filter((f) => f.kind !== 'text' && !originals[key(f.name)]).slice(0, 12).map((f) => f.name);
    return names.length ? (await this.look(root, { files: names }, words, signal, false)).text : '';
  }
  /** Whether a folder holds material: films or recordings, or a good number of pictures, and no program beside them. */
  async is(root: string): Promise<boolean> {
    const { files } = await this.walk(root);
    if (files.some((f) => /(^|\/)(package\.json|index\.html)$/i.test(f.name))) return false;
    return files.some((f) => f.kind === 'film' || f.kind === 'sound') || files.filter((f) => f.kind === 'picture').length >= 3;
  }
  /** Remembers how the user's files are, before anybody works with them. What is older than that and comes later is theirs too. */
  private async first(root: string, files: Found[]): Promise<Kept> {
    const k = (await this.known(root)) || { root: path.resolve(root), since: Date.now(), originals: {}, known: {} };
    const fresh = !Object.keys(k.originals).length;
    for (const f of files) if (!k.originals[key(f.name)] && f.kind !== 'text' && (fresh || Number(f.stamp.split(' ')[1]) < k.since)) k.originals[key(f.name)] = f.stamp;
    return k;
  }
  /** One of the files that the user brought. Nothing is saved over it. */
  async theirs(root: string, file: string): Promise<boolean> {
    return Boolean((await this.known(root))?.originals[key(path.relative(root, file))]);
  }
  /** The user's files that are gone or no longer what they were. */
  async touched(root: string): Promise<string[]> {
    const k = await this.known(root);
    if (!k) return [];
    const now = await Promise.all(Object.entries(k.originals).map(async ([name, stamp]) => {
      const s = await stat(path.join(root, name)).catch(() => null);
      return s && `${s.size} ${Math.round(s.mtimeMs)}` === stamp ? null : name;
    }));
    return now.filter((n): n is string => n !== null);
  }
  /** What is in one file. Listening takes a while, and is done once. */
  private async open(k: Kept, f: Found, listen: boolean, signal: AbortSignal): Promise<Known> {
    const have = k.known[key(f.name)];
    const ready = this.deps.ear.ready();
    if (have?.stamp === f.stamp && (have.heard || !listen || !ready || !have.file.sound)) return have;
    const program = this.program();
    const file: CutFile = { id: f.name, name: path.posix.basename(f.name), ...(await probe(program, f.path, signal)) };
    if (!file.video && !file.sound) throw new Fault('Milo cannot read it.');
    const { spans, words } = file.sound && listen ? await listened(program, f.path, file.seconds, this.deps.ear, signal) : { spans: [], words: [] };
    const turns = file.video ? await shots(program, f.path, signal).catch(() => []) : [];
    signal.throwIfAborted();
    const one: Known = { stamp: f.stamp, file, words, shots: turns, heard: listen && ready, parts: words.length ? partsOf(f.name, file.seconds, spans, words, turns) : [] };
    if (f.kind === 'sound' && one.heard && !words.length) one.rises = await this.tone(f.path, signal).then((t) => rises(t, TONE));
    k.known[key(f.name)] = one;
    return one;
  }
  private program() {
    const program = this.deps.editor();
    if (!program) throw new Fault('FFmpeg is not on this computer, and Milo needs it to look into films and sounds. See Settings > AI & Agents.');
    return program;
  }
  /** One after another: two agents that ask at once do not listen to the same file twice. */
  private queued<T>(work: () => Promise<T>): Promise<T> {
    const next = this.line.then(work, work);
    this.line = next.catch(() => {});
    return next;
  }

  /**
   * Tells what is in the folder, or in some files of it. `words`: whether what is said may be told. Without that, it stays here.
   */
  look(root: string, { files: names = [], from = 0, to = Infinity }: { files?: string[]; from?: number; to?: number }, words: boolean, signal: AbortSignal, pictures = true): Promise<{ text: string; sheets: Buffer[]; /** Somebody is heard in one of them. */ speaks: boolean }> {
    return this.queued(async () => {
      signal.throwIfAborted();
      const { files: all, more } = await this.walk(root);
      const k = await this.first(root, all);
      const wanted = names.map((n) => key(path.posix.normalize(slashed(n.trim())).replace(/^\.\//, '').replace(/\/$/, '')));
      const some = wanted.length ? all.filter((f) => wanted.some((w) => key(f.name) === w || key(f.name).startsWith(`${w}/`))) : all;
      if (!some.length) throw new Fault(names.length ? 'None of these is in the project. Call it without files to see what is there.' : 'There are no films, sounds or pictures in this folder.');
      const lines: string[] = [];
      const cells: { f: Found; second: number | null; label: string }[] = [];
      let budget = MATERIAL_LIMITS.listen;
      const room = Math.max(600, MATERIAL_LIMITS.text / Math.max(1, some.filter((f) => f.kind === 'film' || f.kind === 'sound').length));
      for (const f of some) {
        signal.throwIfAborted();
        if (f.kind === 'text') {
          lines.push(`${f.name}: a text, ${Math.max(1, Math.round(f.size / 1000))} KB. Read it yourself.`);
          continue;
        }
        if (f.kind === 'picture') {
          const size = await loadImage(await readFile(f.path)).then((i) => `${i.width}x${i.height}`).catch(() => '');
          lines.push(`${f.name}: a picture${size ? `, ${size}` : ' that Milo cannot open'}.`);
          if (size) cells.push({ f, second: null, label: f.name });
          continue;
        }
        try {
          const before = k.known[key(f.name)];
          const long = before?.stamp === f.stamp ? before.file.seconds : (await probe(this.program(), f.path, signal)).seconds;
          const listen = long <= budget;
          const o = await this.open(k, f, listen, signal);
          if (listen) budget -= o.file.seconds;
          await this.keep(k);
          lines.push(this.told(f, o, words, listen, from, to, room));
          if (o.file.video) for (const s of o.words.length || o.file.seconds < 3 ? [0.4] : [0.2, 0.75]) cells.push({ f, second: o.file.seconds * s, label: `${f.name} at ${at(o.file.seconds * s)}` });
        } catch (e) {
          signal.throwIfAborted();
          if (e instanceof Fault && !this.deps.editor()) throw e;
          lines.push(`${f.name}: ${(e as Error).message.slice(0, 160)}`);
        }
      }
      await this.keep(k);
      const sheets: Buffer[] = [];
      const shown = pictures ? cells.slice(0, MATERIAL_LIMITS.cells) : [];
      for (let i = 0; i < shown.length; i += 12) sheets.push(await this.sheet(shown.slice(i, i + 12), i + 1, signal));
      if (shown.length) lines.push('', `The small pictures, by their numbers: ${shown.map((c, i) => `${i + 1} ${c.label}`).join('; ')}.${cells.length > shown.length ? ` ${cells.length - shown.length} more are not shown: ask for those files by name.` : ''}`);
      if (more) lines.push(`There is more than ${MATERIAL_LIMITS.files} files or ${MATERIAL_LIMITS.deep} folders deep. Ask for a folder by its name.`);
      return { text: lines.join('\n'), sheets, speaks: some.some((f) => k.known[key(f.name)]?.words.length) };
    });
  }
  private told(f: Found, o: Known, words: boolean, listened: boolean, from: number, to: number, room: number): string {
    const v = o.file.video;
    const head = `${f.name}: ${v ? `a film, ${v.width}x${v.height}` : 'a sound'}, ${time(o.file.seconds)}${v ? (o.file.sound ? ', with sound' : ', without sound') : ''}.`;
    const turns = o.shots.length ? ` Its picture changes at ${o.shots.slice(0, 20).map(at).join(', ')}${o.shots.length > 20 ? ' and later' : ''}.` : '';
    if (!o.file.sound) return head + turns;
    if (!listened) return `${head}${turns} Milo did not listen to it yet, because there is so much. Ask for it by its name.`;
    if (!o.heard) return `${head}${turns} What is said is not known: the model for voice typing is not on this computer (Settings > Voice).`;
    if (!o.words.length) return `${head}${turns} No words in it${v ? '' : ', so it may be music or noise'}.${o.rises?.length ? ` It opens up at ${o.rises.map(at).join(', ')}: a good moment for the strongest picture.` : ''}`;
    if (!words) return `${head}${turns} Somebody speaks in it. This project may use services that learn from what they read, so Milo does not show the words.`;
    const all = o.parts.filter((p) => p.text && p.to >= from && p.from <= to);
    const said: string[] = [];
    let size = 0;
    for (const p of all) {
      const again = p.again !== undefined ? o.parts.find((q) => q.n === p.again) : undefined;
      const line = `  ${at(p.from)}-${at(p.to)} ${p.text}${again ? ` [said again at ${at(again.from)}]` : ''}`;
      if ((size += line.length) > room) {
        said.push(`  … more from ${at(p.from)} on. Ask for this file with from and to.`);
        break;
      }
      said.push(line);
    }
    return `${head}${turns}${v ? '' : ' It has no picture. It may be a voice for the film, or a note that tells you what the person wants.'} What is said, in seconds from its beginning:\n${said.join('\n')}`;
  }
  /** Small pictures with their numbers. */
  private async sheet(cells: { f: Found; second: number | null }[], first: number, signal: AbortSignal, W = 320, H = 240): Promise<Buffer> {
    const across = Math.min(W < H ? 6 : 4, cells.length);
    const canvas = createCanvas(across * W, Math.ceil(cells.length / across) * H);
    const paint = canvas.getContext('2d');
    paint.fillStyle = '#d8d8d8';
    paint.fillRect(0, 0, canvas.width, canvas.height);
    const folder = path.join(tmpdir(), `milo-look-${randomUUID()}`);
    await mkdir(folder);
    try {
      for (const [i, c] of cells.entries()) {
        const [x, y] = [(i % across) * W, Math.floor(i / across) * H];
        const shot = path.join(folder, `${i}.jpg`);
        const from = c.second === null ? c.f.path : await ffmpeg(this.program(), [...opened(c.f.path, ['-ss', c.second.toFixed(2)]), '-an', '-frames:v', '1', '-vf', `scale=${W}:${H}:force_original_aspect_ratio=decrease`, '-update', '1', shot], folder, signal).done.then(() => shot, () => '');
        signal.throwIfAborted();
        const image = from ? await readFile(from).then((b) => loadImage(b)).catch(() => null) : null;
        if (image) {
          const by = Math.min((W - 6) / image.width, (H - 6) / image.height);
          paint.drawImage(image, x + (W - image.width * by) / 2, y + (H - image.height * by) / 2, image.width * by, image.height * by);
        }
        paint.fillStyle = '#000';
        paint.fillRect(x + 3, y + 3, 40, 28);
        paint.fillStyle = '#fff';
        paint.font = 'bold 20px sans-serif';
        paint.fillText(String(first + i), x + 10, y + 24);
      }
      return canvas.toBuffer('image/jpeg', 82);
    } finally {
      await rm(folder, { recursive: true, force: true }).catch(() => {});
    }
  }

  /** Puts a film together from parts of the user's files. `find` gives the real place of a file in the project. */
  async film(root: string, plan: FilmPlan, out: string, find: (name: string) => Promise<string>, signal: AbortSignal): Promise<string> {
    const program = this.program();
    const sound = SOUND.test(out);
    const { files } = await this.walk(root);
    const by = new Map(files.map((f) => [key(f.path), f]));
    const found = new Map<string, Found>();
    const names = [...new Set([...plan.parts.flatMap((p) => [p.file, ...(p.over || []).map((o) => o.file)]), ...(plan.music ? [plan.music.file] : []), ...(plan.like ? [plan.like] : [])])];
    for (const name of names) {
      const real = await find(name);
      const f = by.get(key(real));
      if (!f || f.kind === 'text') throw new Fault(`“${name}” is no film, sound or picture that Milo can use.`);
      found.set(name, f);
    }
    if (plan.like && found.get(plan.like)!.kind === 'sound') throw new Fault('Only a film or a picture can show what it should look like.');
    const open = new Map<string, Known>();
    await this.queued(async () => {
      const k = await this.first(root, files);
      for (const name of names) {
        const f = found.get(name)!;
        // Captions and clean cuts need the words of what is heard in the film. What only lies over it is not listened to.
        const main = plan.parts.some((p) => p.file === name && !p.mute);
        if (f.kind !== 'picture') open.set(name, await this.open(k, f, main, signal).catch((e) => { throw signal.aborted ? e : new Fault(`“${name}”: ${(e as Error).message}`); }));
      }
      await this.keep(k);
    });
    const list = plan.parts.map((p, i) => this.stretch(p, i + 1, found.get(p.file)!, open.get(p.file), plan.pauses !== 'keep'));
    if (sound && list.some((p) => p.kind === 'picture')) throw new Fault('A sound has no pictures. Leave them out, or choose a name that ends in .mp4.');
    const seen = [...open].filter(([name, o]) => o.file.video && plan.parts.some((p) => p.file === name)).map(([, o]) => o.file);
    const shape: CutShape = plan.shape || 'same';
    const frame = sound ? null : frameOf(seen, shape) || { ...SHAPES[shape], rate: 30 };
    const tall = Boolean(frame && frame.height > frame.width * 1.2);
    const style = plan.style || (tall ? 'bold' : 'clean');
    const parts = path.join(tmpdir(), `milo-film-${randomUUID()}`);
    await mkdir(path.join(parts, 'letters'), { recursive: true });
    try {
      const ff = (args: string[]) => ffmpeg(program, args, parts, signal).done;
      const song = plan.music ? open.get(plan.music.file) : undefined;
      if (plan.music && !song?.file.sound) throw new Fault(`“${plan.music.file}” has no sound.`);
      const tone = song && frame ? await this.tone(found.get(plan.music!.file)!.path, signal) : null;
      let tune = plan.music?.from ?? 0, beat: number[] = [];
      const whole = (x: number) => (frame ? Math.max(1, Math.round(x * frame.rate)) / frame.rate : x);
      let now = 0;
      const place = () => ((now = 0), list.map((p) => {
        // What nobody speaks in ends on the beat. A sentence ends when it ends.
        const free = p.subs.length === 1 && (p.kind === 'picture' || p.part.mute || !p.o?.words.length);
        const most = p.kind === 'picture' ? Infinity : p.o!.file.seconds - p.subs[0].from;
        let stop = 0;
        const subs = p.subs.map((s, i) => {
          let long = (s.to - s.from) / p.speed;
          if (free && beat.length) long = Math.min(most / p.speed, Math.max(0.3, toBeat(now + long, beat, 0.26) - now));
          const one = { ...s, close: i % 2 === 1, seconds: whole(long), at: now + stop };
          stop += one.seconds;
          return one;
        });
        const one = { ...p, subs, at: now, seconds: stop };
        now += stop;
        return one;
      }));
      const listen = () => tone && (beat = beats(tone.subarray(Math.round(tune * TONE), Math.round((tune + 240) * TONE)), TONE));
      let placed = place();
      const opens = plan.music?.opens;
      if (opens && opens > placed.length) throw new Fault(`There is no part ${opens} with which the music could open up.`);
      // The tune begins so that it opens up with that part. Cuts that move to the beat move the part a little, so it is worked out again.
      const rise = opens && tone ? (song!.rises || rises(tone, TONE)).find((r) => r >= placed[opens - 1].at - 0.5) : undefined;
      for (let i = 0; i < (tone ? 3 : 0); i++) {
        if (rise !== undefined) tune = Math.max(0, rise - placed[opens! - 1].at);
        listen();
        placed = place();
      }
      if (rise !== undefined) tune = Math.max(0, rise - placed[opens! - 1].at);
      type Here = (typeof placed)[number];
      /** Where a moment of the part's own file lies in the film. */
      const where = (p: Here, x: number) => { const s = p.subs.find((q) => x < q.to) || p.subs.at(-1)!; return s.at + Math.min(s.seconds, Math.max(0, (x - s.from) / p.speed)); };
      const covers = placed.map((p) => (frame ? this.covers(p, where, found, open, beat, whole, frame.rate) : []));
      const odd = plan.sure ? [] : doubts(placed.map((p) => ({ n: p.n, file: p.part.file, kind: p.kind, seconds: p.seconds, picture: p.kind === 'picture' || Boolean(p.o?.file.video), speaks: !p.part.mute && Boolean(p.o?.words.length), covered: (p.part.over || []).length > 0, from: p.from, to: p.to })), now, plan.length, sound, Object.fromEntries([...open].map(([name, o]) => [name, o.file.video ? o.parts.filter((q) => q.text && q.again === undefined) : []])));
      const model = plan.like ? open.get(plan.like) : undefined;
      if (!plan.sure && frame) {
        const used = new Set(names.map((n) => found.get(n)!.name));
        const other = files.filter((f) => (f.kind === 'film' || f.kind === 'picture') && !used.has(f.name) && f.name !== plan.like && !/(^|\/)(Milo results|references?|examples?|inspiration)\//i.test(f.name)).map((f) => f.name);
        const spare = [...new Set([...other, ...plan.parts.flatMap((p) => (p.over || []).map((o) => o.file))])];
        for (const [i, p] of placed.entries()) {
          if (!p.o?.words.length || p.part.mute || p.kind !== 'film' && p.kind !== 'sound') continue;
          const broken = torn(p.o.words, p.subs[0].from, p.subs.at(-1)!.to), [before, next] = [placed[i - 1], placed[i + 1]];
          // The next part may go on with the same sentence.
          const begins = broken?.begins !== undefined && !(before?.part.file === p.part.file && Math.abs(before.to - p.from) < 0.5) ? broken.begins : undefined;
          const ends = broken?.ends !== undefined && !(next?.part.file === p.part.file && Math.abs(next.from - p.to) < 0.5) ? broken.ends : undefined;
          if (begins !== undefined || ends !== undefined) odd.push(`Part ${p.n} ${begins !== undefined ? 'begins' : 'ends'} in the middle of a sentence: “${broken!.text.length > 110 ? `…${broken!.text.slice(-110)}` : broken!.text}”. The whole of it goes${begins !== undefined ? ` from ${at(begins)}` : ''}${ends !== undefined ? ` to ${at(ends)}` : ''}. Fewer whole sentences are better than many halves.`);
        }
        const many = placed.filter((p, i) => i && i < placed.length - 1 && p.part.title && (p.part.kind || 'line') === 'line').length;
        if (plan.captions && many > Math.max(1, now / 15)) odd.push(`${many} titles stand over the captions, and nobody can read both. Keep the first and the last title and the names of those who speak (kind "name"), and leave the others out.`);
        odd.push(...rough(placed.filter((p) => p.o && !p.part.mute).map((p) => ({ n: p.n, slips: slips(p.o!.parts, p.subs) })), this.views(placed, covers), now, tall, spare, model ? pace(model) : undefined));
      }
      if (odd.length) throw new Fault(`Nothing is made yet, because this may not be what you want:\n${odd.map((t) => `- ${t}`).join('\n')}\nChange the parts and call it again. If all of it is meant so, call it with "sure": true.`);
      if (now > MATERIAL_LIMITS.seconds) throw new Fault('The film would be longer than an hour. Make it in several pieces.');

      const wanted = plan.like && frame ? toneOf(await this.glimpses(found.get(plan.like)!, model ? [0.1, 0.25, 0.4, 0.55, 0.7, 0.85].map((x) => x * model.file.seconds) : [0], parts, signal)) : undefined;
      // A dark reference lends its depth, not its night.
      const target: Tone | undefined = wanted && { ...wanted, mid: Math.max(0.2, wanted.mid), high: Math.max(0.8, wanted.high) };
      const pieces: string[] = [], natural: { file: string; at: number; db: number }[] = [];
      let count = 0;
      /** One stretch of a file as a piece of the film. */
      const piece = async (f: Found, o: Known | undefined, from: number, seconds: number, as: { fit?: Part['fit']; ground?: string; mute: boolean; close?: boolean; speed: number; focus?: number; camera?: Camera; fade?: string; /** The seconds of the file at which to look for what matters. */ look?: number[]; joins?: [boolean, boolean] }) => {
        const n = ++count, name = `p${n}.${frame ? 'mkv' : 'wav'}`;
        const clear = f.kind === 'picture' && /\.(svg|png|webp)$/i.test(f.name) && (await seeThrough(f.path));
        const fit = as.fit || (clear ? 'whole' : 'fill');
        // A logo keeps its colours.
        const shots = !frame || clear ? [] : await this.glimpses(f, f.kind === 'picture' ? [0] : as.look || [0.15, 0.5, 0.85].map((x) => from + x * seconds * as.speed), parts, signal);
        const after = [shots.length ? evened(toneOf(shots), target) : '', clear ? '' : LOOKS[plan.look || 'natural'], as.fade || ''].filter(Boolean).join(',');
        const size = f.kind === 'picture' && frame ? await loadImage(await readFile(f.path)).then((i) => ({ width: i.width, height: i.height })).catch(() => null) : o?.file.video;
        const upright = Boolean(frame && size && size.width / size.height > frame.width / frame.height);
        const keep = frame && size ? (upright ? frame.width / frame.height / (size.width / size.height) : size.width / size.height / (frame.width / frame.height)) : 1;
        const focus = as.focus ?? (shots.length && fit === 'fill' ? focusOf(shots, keep, upright) : 0.5);
        if (f.kind === 'picture') {
          const file = await still(f.path, path.join(parts, `s${n}.png`), frame!);
          await ff(photoArgs(file, seconds, frame!, fit, as.ground || (clear ? await behind(f.path) : null), path.join(parts, name), { camera: as.camera, focus, after }));
          return name;
        }
        const how = { ...begin([], []), speed: as.speed, whole: fit === 'whole', focus: upright ? focus : 0.5 };
        const camera = as.camera && as.camera !== 'still' && frame && fit === 'fill' ? cameraFilter(as.camera, seconds, frame, focus) : '';
        // The camera needs the whole width of the clip, so it is laid over an uncropped one.
        const near = as.close ? 0.13 : 0;
        const one = { file: f.name, from, to: from + seconds * as.speed, close: false, parts: [] };
        const args = pieceArgs(one, { ...o!.file, sound: o!.file.sound && !as.mute }, f.path, how, frame, path.join(parts, name), { after, near, joins: as.joins, ...(near && upright ? { high: 0.3 } : upright ? {} : { high: focus }) });
        if (camera) {
          const i = args.indexOf('-filter_complex') + 1, light = args[i];
          args[i] = light.replace(/scale=\d+:\d+:force_original_aspect_ratio=increase:flags=lanczos,crop=[^,;[]+(?:,|(?=\[))/, `${camera},`).replace(/,\[v\]/, '[v]');
        }
        await ff(args);
        return name;
      };
      const build = async (k: number, p: (typeof placed)[number]) => {
        const fade = p.part.begins === 'flash' ? 'fade=t=in:st=0:d=0.24:color=white' : p.part.begins === 'black' ? 'fade=t=in:st=0:d=0.4' : '';
        const last = placed[k + 1]?.part.begins === 'black';
        const own: string[] = [];
        for (const [i, s] of p.subs.entries()) {
          const end = last && i === p.subs.length - 1 && s.seconds > 0.6 ? `fade=t=out:st=${(s.seconds - 0.35).toFixed(3)}:d=0.35` : '';
          // A cut inside a sentence would jump. Nearer the second time, it looks meant.
          // Each shot in it is cropped for itself, and only what is really seen counts.
          const turns = frame && p.o?.file.video && !p.part.camera && p.part.focus === undefined
            ? turnsIn(p.o.shots, s.from, s.seconds, p.speed, p.o.file.video.rate || frame.rate, frame.rate).filter((t) => t > 0.2 && t < s.seconds - 0.2) : [];
          for (const [j, a] of [0, ...turns].entries()) {
            const b = turns[j] ?? s.seconds, open = [0.1, 0.3, 0.5, 0.7, 0.9].map((x) => a + x * (b - a)).filter((t) => !covers[k].some((c) => c.from <= s.at - p.at + t && c.to > s.at - p.at + t));
            const look = (open.length ? open : [(a + b) / 2]).map((t) => s.from + t * p.speed);
            own.push(await piece(p.f, p.o, s.from + a * p.speed, b - a, { ...p.part, look, joins: [a > 0, b < s.seconds], mute: Boolean(p.part.mute) || p.speed > 2 || p.speed < 0.5, close: s.close && !p.part.fit, speed: p.speed, fade: [i || j ? '' : fade, b === s.seconds ? end : ''].filter(Boolean).join(',') }));
          }
        }
        let base = own[0];
        if (own.length > 1) {
          base = `j${k}.${frame ? 'mkv' : 'wav'}`;
          await writeFile(path.join(parts, `j${k}.txt`), own.map((n) => `file '${n}'`).join('\n'));
          await ff(['-f', 'concat', '-safe', '0', '-i', `j${k}.txt`, '-c', 'copy', base]);
        }
        const laid: { file: string; from: number; to: number }[] = [];
        for (const c of covers[k]) {
          const own = Boolean(c.sound && c.o?.file.sound && c.speed === 1);
          const file = await piece(c.f, c.o, c.start, c.to - c.from, { mute: !own, speed: c.speed, focus: c.focus, camera: c.camera, fade: c.from < 0.05 ? fade : '' });
          laid.push({ file, from: c.from, to: c.to });
          // What is heard in the clip itself lies softly under the voice.
          if (own) natural.push({ file, at: p.at + c.from, db: -11 });
        }
        if (!laid.length) pieces[k] = base;
        else {
          const name = `c${k}.mkv`;
          await ff([...coverArgs(base, laid, name).slice(0, -1), '-t', p.seconds.toFixed(4), name]);
          pieces[k] = name;
        }
      };
      // Two parts at once, which leaves room for what else the computer does.
      const waiting = [...placed.entries()];
      const halt = new AbortController();
      const worker = async () => {
        for (let next = waiting.shift(); next && !halt.signal.aborted; next = waiting.shift()) await build(...next);
      };
      const done = await Promise.allSettled([worker(), worker()].map((w) => w.catch((e) => { halt.abort(); throw e; })));
      for (const d of done) if (d.status === 'rejected') throw d.reason;
      await writeFile(path.join(parts, 'pieces.txt'), pieces.map((n) => `file '${n}'`).join('\n'));
      await ff(['-f', 'concat', '-safe', '0', '-i', 'pieces.txt', '-map', '0:a:0', '-c:a', 'pcm_s16le', 'heard.wav']);
      const heard = placed.some((p) => p.o?.file.sound && !p.part.mute);
      const music = plan.music ? 'music.wav' : null;
      if (music) await ff(['-stream_loop', '-1', ...opened(found.get(plan.music!.file)!.path, tune ? ['-ss', tune.toFixed(3)] : []), '-map', '0:a:0', '-t', now.toFixed(3), '-af', `afade=t=in:d=0.05,afade=t=out:st=${Math.max(0, now - 2).toFixed(3)}:d=2`, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', music]);

      const titles: Title[] = placed.flatMap((p, i) => {
        if (!p.part.title) return [];
        const kind = p.part.kind || (i === placed.length - 1 && placed.length > 1 && p.kind === 'picture' ? 'end' : i === 0 ? 'hook' : 'line');
        const words = p.part.title.split(/\s+/).length + (p.part.small?.split(/\s+/).length || 0);
        // A name stands while its speaker is seen, and no title is torn in two by a cut when it could end with it.
        let free = 0;
        const seen = [...covers[i], { from: p.seconds, to: p.seconds }].flatMap((c) => { const own = { from: free, to: c.from }; free = Math.max(free, c.to); return own.to - own.from > 1 ? [own] : []; })[0];
        const own = kind === 'name' && p.kind !== 'picture' ? seen : undefined;
        const start = p.at + (own?.from || 0) + (kind === 'name' ? 0.2 : kind === 'end' ? 0.25 : 0.1);
        const end = Math.min(p.at + (own ? Math.max(own.to, own.from + 2) : p.seconds), start + Math.max(2.4, words / 2.5 + 1.2));
        const cut = covers[i].flatMap((c) => [p.at + c.from, p.at + c.to]).filter((c) => c > start + 1.2 && c <= end + 0.3).at(-1);
        return [{ kind, text: p.part.title, small: p.part.small, from: start, to: kind === 'end' ? p.at + p.seconds : cut ?? end }];
      });
      const hits = plan.accents && frame ? [
        ...titles.filter((t) => t.kind === 'hook' || t.kind === 'end').map((t) => ({ kind: 'boom' as const, at: t.from, db: -9 })),
        ...placed.filter((p) => p.part.begins === 'flash').map((p) => ({ kind: 'swish' as const, at: Math.max(0, p.at - 0.16), db: -19 })),
      ] : [];
      for (const kind of new Set(hits.map((h) => h.kind))) await writeFile(path.join(parts, `${kind}.wav`), wav(makeSound(kind), SOUND_RATE));
      const extra = [...natural, ...hits.map((h) => ({ file: `${h.kind}.wav`, at: h.at, db: h.db }))];
      if (extra.length) {
        const lanes = extra.map((x, i) => `[${i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,afade=t=in:d=0.02,volume=${x.db + 6}dB,adelay=${Math.round(x.at * 1000)}:all=1[x${i}]`);
        await ff([...extra.flatMap((x) => ['-i', x.file]), '-filter_complex', `${lanes.join(';')};${extra.map((_x, i) => `[x${i}]`).join('')}amix=inputs=${extra.length}:normalize=0:duration=longest,apad[a]`, '-map', '[a]', '-t', now.toFixed(3), '-c:a', 'pcm_s16le', 'accents.wav']);
      }
      await ff(mixArgs({ voices: heard || !music ? [{ file: 'heard.wav', at: 0 }] : [], music, sounds: extra.length ? 'accents.wav' : null, seconds: now, mix: { music: plan.music?.louder ?? 0 }, own: !heard ? 'same' : plan.clean ? 'clean' : music ? 'even' : 'same' }, 'mix.wav')!);
      const louder = plan.clean || music ? gain(await ffmpeg(program, measureArgs('mix.wav'), parts, signal, false, 'info').done) : 0;
      const said = plan.captions && frame ? spelled(spoken(placed.filter((p) => p.o && !p.part.mute && p.speed === 1).flatMap((p) => p.subs.map((s) => ({ file: p.part.file, from: s.from, to: s.to, at: s.at }))), 1, Object.fromEntries([...open].map(([name, o]) => [name, o.words]))), plan.spelling || []) : [];
      // Where a part begins or something was left out, a new caption begins too.
      const joints = placed.flatMap((p) => p.subs.filter((s, i) => !i || s.from - p.subs[i - 1].to > 1).map((s) => s.at));
      const lines = captions(said, now, AT_ONCE[style], joints).map((l) => {
        const own = placed.find((p) => l.from >= p.at - 0.01 && l.from < p.at + p.seconds)!;
        return { ...l, to: Math.min(l.to, l.words.at(-1)!.from + 1.3, own ? own.at + own.seconds : Infinity) };
      });
      const drawn = frame && (lines.length || titles.length);
      if (drawn) {
        const letters = this.letters();
        readLetters(letters);
        await Promise.all(Object.entries(letters).map(([k, file]) => copyFile(file, path.join(parts, 'letters', `${k}.ttf`))));
        for (const t of titles) if (t.kind !== 'name' && t.kind !== 'line') t.middle = await this.calm(pieces, placed, t, frame!, parts, signal);
        await writeFile(path.join(parts, 'words.ass'), lettering({ ...frame, style, accent: plan.accent, lines, titles, seconds: now }));
      }
      const end = path.join(parts, `end${path.extname(out).toLowerCase()}`);
      await ff(finishArgs({ list: 'pieces.txt', mix: 'mix.wav', louder, seconds: now, picture: Boolean(frame), overlay: drawn ? 'words.ass' : null, out: end }));
      const real = await probe(program, end, signal);
      if (Math.abs(real.seconds - now) > 0.5) throw new Fault(`The film came out ${at(real.seconds)} seconds long and should be ${at(now)}. Try again.`);
      await wholeFile(out, (p) => copyFile(end, p));
      const views = frame ? this.views(placed, covers) : [];
      const notes = [
        frame ? `${views.length} ${views.length === 1 ? 'picture' : 'pictures'}, each about ${at(now / views.length)} seconds.${beat.length ? ' The cuts without words fall on the beat of the music.' : ''}${rise !== undefined ? ` The music opens up at ${at(placed[opens! - 1].at)}.` : opens ? ' The music has no place at which it clearly opens up.' : ''}` : '',
        frame ? await this.faults(end, signal) : '',
        plan.captions && frame && !said.length ? 'There are no captions, because Milo heard no words.' : '',
        plan.captions && lines.length ? `Captions: ${lines.map((l) => l.words.map((w) => w.text).join(' ')).join(' / ').slice(0, 1500)}` : '',
      ].filter(Boolean);
      return [`${time(now)}${frame ? `, ${frame.width}x${frame.height}` : ''}.`, 'Its parts:', ...placed.map((p, i) => `  ${p.n}. at ${at(p.at)}: ${p.part.file}${p.kind === 'picture' ? '' : ` ${p.subs.map((s) => `${at(s.from)}-${at(s.to)}`).join(' + ')}`}, ${at(p.seconds)} s${covers[i].length ? `, with ${covers[i].map((c) => `${c.f.name} at ${at(p.at + c.from)}`).join(', ')}` : ''}`), ...notes].join('\n');
    } finally {
      await rm(parts, { recursive: true, force: true }).catch(() => {});
    }
  }
  /** The height at which a big title stands best: where the picture is dark and quiet. */
  private async calm(pieces: string[], placed: { at: number; seconds: number }[], title: Title, frame: Frame, folder: string, signal: AbortSignal): Promise<number | undefined> {
    const k = placed.findIndex((p) => title.from >= p.at - 0.01 && title.from < p.at + p.seconds);
    if (k < 0) return undefined;
    const moments = [0.4, 0.8].map((x) => title.from + x * (title.to - title.from) - placed[k].at).filter((t) => t < placed[k].seconds - 0.05);
    const shots = await this.glimpses({ name: '', path: path.join(folder, pieces[k]), kind: 'film' } as Found, moments, folder, signal);
    return shots.length ? calmest(shots, title.kind === 'end' ? 'end' : 'hook', frame.height > frame.width * 1.2) : undefined;
  }
  /** What lies over a part, with its place in it: on the beat, one shot each, and without flashes of the speaker in between. */
  private covers(p: { n: number; part: Part; at: number; seconds: number; subs: { from: number; to: number; at: number; seconds: number }[]; speed: number; o?: Known }, where: (p: never, x: number) => number, found: Map<string, Found>, open: Map<string, Known>, beat: number[], whole: (x: number) => number, rate: number) {
    const wanted = (p.part.over || []).map((o) => {
      const f = found.get(o.file)!, known = open.get(o.file);
      if (f.kind === 'sound') throw new Fault(`“${o.file}” is a sound. Only pictures and films can lie over a part.`);
      const after = o.on !== undefined ? where(p as never, o.on) - p.at : o.after ?? 0, start = o.from ?? 0, speed = o.speed ?? 1;
      if (after >= p.seconds - 0.1) throw new Fault(`Part ${p.n} is ${at(p.seconds)} seconds long${p.subs.length > 1 ? ' without its pauses' : ''}, so “${o.file}” cannot begin after ${at(after)} of them.${o.on === undefined ? ' Name the second of the speaker’s own file with "on" instead: then it always fits the words.' : ''}`);
      const room = known ? (known.file.seconds - start) / speed : Infinity;
      if (!(room > 0.1)) throw new Fault(`“${o.file}” is only ${time(known!.file.seconds)} long.`);
      return { o, f, known, speed, start, from: after, to: Math.min(p.seconds, after + Math.min(o.seconds ?? Infinity, room)), room };
    }).sort((a, b) => a.from - b.from);
    // Each ends where the next begins, and a glimpse of the speaker between two of them looks like a mistake.
    wanted.forEach((c, i) => {
      const next = wanted[i + 1];
      if (next && (c.to > next.from || next.from - c.to < 0.5)) c.to = Math.min(next.from, c.from + c.room);
      if (!next && p.seconds - c.to < 0.5) c.to = Math.min(p.seconds, c.from + c.room);
      if (!i && c.from < 0.35) c.from = 0;
      // A clip that is a little too short runs slower, so that what lies under it does not flash up.
      const end = next?.from ?? p.seconds;
      if (c.f.kind === 'film' && end - c.to > 0.01 && end - c.to < 0.9 && (c.to - c.from) / (end - c.from) > 0.6) (c.speed *= (c.to - c.from) / (end - c.from)), (c.room = end - c.from + 0.001), (c.to = end);
    });
    const edge = (x: number) => (x < 0.02 || x > p.seconds - 0.02 ? x : toBeat(p.at + x, beat) - p.at);
    // What lies under it changes its picture by itself: a few pictures of the old one between two cuts look like a mistake.
    const turns = p.o?.file.video ? p.subs.flatMap((s) => turnsIn(p.o!.shots, s.from, s.seconds, p.speed, p.o!.file.video!.rate || rate, rate).map((t) => s.at - p.at + t)) : [];
    return wanted.filter((c) => c.to - c.from > 0.12).map((c, i, all) => {
      const begins = edge(c.from), ends = edge(c.to), touches = Boolean(all[i + 1] && Math.abs(all[i + 1].from - c.to) < 0.08);
      const from = turns.find((t) => t < begins && begins - t < 0.45 && !(i && all[i - 1].to > t + 0.02)) ?? begins;
      const to = Math.min((!touches && turns.find((t) => t > ends && t - ends < 0.45)) || ends, from + c.room, p.seconds);
      const long = whole(Math.max(0.2, to - from));
      const start = c.known ? oneShot(c.start, long * c.speed, c.known.file.seconds, c.known.shots) : 0;
      return { f: c.f, o: c.known, start, speed: c.speed, focus: c.o.focus, camera: c.o.camera ?? (c.f.kind === 'picture' ? (i % 2 ? 'out' as const : 'in' as const) : undefined), sound: c.o.sound, from: whole(from + 1e-6) - (from < 0.02 ? whole(0) : 0), to: Math.min(p.seconds, from + long) };
    }).map((c, i, all) => {
      // Two that touch share the very same picture as their border: one picture between them would flash.
      const next = all[i + 1]?.from ?? p.seconds;
      return { ...c, from: Math.max(0, c.from), to: Math.abs(next - c.to) < 0.08 ? next : c.to };
    });
  }
  /** What is seen from when to when. */
  private views(placed: { n: number; part: Part; f: Found; at: number; seconds: number; kind: Kind; speed: number; subs: { from: number; at: number; seconds: number }[]; o?: Known }[], covers: { f: Found; from: number; to: number; start: number }[][]): Shown[] {
    const out: Shown[] = [];
    placed.forEach((p, k) => {
      const own = (from: number, to: number) => {
        for (const s of p.subs) {
          const [a, b] = [Math.max(from, s.at), Math.min(to, s.at + s.seconds)];
          if (b - a < 0.04) continue;
          const turns = (p.o?.shots || []).map((t) => s.at + (t - s.from) / p.speed).filter((t) => t > a + 0.1 && t < b - 0.1);
          [a, ...turns].forEach((x, i, all) => out.push({ from: x, to: all[i + 1] ?? b, file: p.f.name, start: s.from + (x - s.at) * p.speed, n: p.n, cover: false, moves: p.kind === 'film' }));
        }
      };
      let now = p.at;
      for (const c of covers[k]) {
        own(now, p.at + c.from);
        out.push({ from: p.at + c.from, to: p.at + c.to, file: c.f.name, start: c.start, n: p.n, cover: true, moves: c.f.kind === 'film' });
        now = p.at + c.to;
      }
      own(now, p.at + p.seconds);
    });
    return out;
  }
  private letters() {
    const round = this.deps.letters();
    return { big: path.join(path.dirname(round), 'titles.ttf'), plain: path.join(path.dirname(round), 'titles-small.ttf'), round };
  }
  /** A tune as one thin channel, to find its beat and where it opens up. */
  private async tone(file: string, signal: AbortSignal): Promise<Int16Array> {
    const out = path.join(tmpdir(), `milo-tone-${randomUUID()}.raw`);
    try {
      await ffmpeg(this.program(), [...opened(file), '-map', '0:a:0', '-t', '900', '-ac', '1', '-ar', String(TONE), '-f', 's16le', out], tmpdir(), signal).done;
      const b = await readFile(out);
      return new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~1)));
    } finally {
      await rm(out, { force: true }).catch(() => {});
    }
  }
  /** Small pictures of some moments, to ask about their colours and where something is in them. */
  private async glimpses(f: Found, seconds: number[], folder: string, signal: AbortSignal): Promise<Buffer[]> {
    if (f.kind === 'picture') {
      const image = await loadImage(await readFile(f.path)).catch(() => null);
      if (!image) return [];
      const canvas = createCanvas(WIDE, HIGH), paint = canvas.getContext('2d');
      paint.drawImage(image, 0, 0, WIDE, HIGH);
      const d = paint.getImageData(0, 0, WIDE, HIGH).data, out = Buffer.alloc(WIDE * HIGH * 3);
      for (let i = 0, k = 0; i < d.length; i += 4) (out[k++] = d[i]), (out[k++] = d[i + 1]), (out[k++] = d[i + 2]);
      return [out];
    }
    const all = await Promise.all(seconds.map(async (s) => {
      const raw = path.join(folder, `g${randomUUID()}.raw`);
      await ffmpeg(this.program(), [...opened(f.path, ['-ss', Math.max(0, s).toFixed(2)]), '-an', '-frames:v', '1', '-vf', `scale=${WIDE}:${HIGH}:flags=area,format=rgb24`, '-f', 'rawvideo', raw], folder, signal).done.catch(() => signal.throwIfAborted());
      return readFile(raw).catch(() => Buffer.alloc(0));
    }));
    return all.filter((b) => b.length === WIDE * HIGH * 3);
  }
  /** What a viewer would notice at once in the finished film. */
  private async faults(file: string, signal: AbortSignal): Promise<string> {
    const said = await ffmpeg(this.program(), ['-i', file, '-an', '-vf', 'scale=270:-2,blackdetect=d=0.3:pix_th=0.06,freezedetect=n=0.0015:d=2.5', '-f', 'null', '-'], tmpdir(), signal, false, 'info').done.catch(() => '');
    const black = [...said.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => `${at(Number(m[1]))}-${at(Number(m[2]))}`);
    const frozen = [...said.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => at(Number(m[1])));
    return [black.length ? `The screen is black at ${black.slice(0, 5).join(', ')}.` : '', frozen.length ? `Nothing moves for a while from ${frozen.slice(0, 5).join(', ')} on.` : ''].filter(Boolean).join(' ');
  }
  private stretch(part: Part, n: number, f: Found, o: Known | undefined, tight: boolean) {
    const speed = part.speed ?? 1;
    if (f.kind === 'picture') return { part, n, f, o, kind: f.kind, speed: 1, from: 0, to: part.seconds ?? 3, subs: [{ from: 0, to: part.seconds ?? 3 }] };
    const long = o!.file.seconds, start = part.from ?? 0;
    const stop = part.to ?? (part.seconds ? start + part.seconds * speed : long);
    if (start >= long - 0.05) throw new Fault(`Part ${n} begins at ${at(start)}, and “${part.file}” is only ${time(long)} long.`);
    if (stop <= start) throw new Fault(`Part ${n} ends before it begins.`);
    const quiet = part.mute || !o!.words.length;
    const [from, to] = part.mute ? [start, Math.min(stop, long)] : edges(start, stop, long, o!.parts, o!.words);
    const without = (part.without || []).map((w) => { const [a, b] = quiet ? [w.from, w.to] : edges(w.from, w.to, long, o!.parts, o!.words); return { from: a, to: b }; });
    const subs = stretches(from, to, { parts: o!.parts, words: o!.words, without, tight: tight && !quiet && speed === 1 });
    if (!subs.length) throw new Fault(`Nothing is left of part ${n}.`);
    return { part, n, f, o, kind: f.kind, speed, from: subs[0].from, to: subs.at(-1)!.to, subs };
  }
  /** One small picture with moments of a film that is done, for the agent that made it. */
  /** What is said in a film from elsewhere, and when its picture changes. Nothing of it is remembered. */
  async once(file: string, signal: AbortSignal): Promise<string> {
    const s = await stat(file);
    const f: Found = { name: 'The reel', path: file, kind: 'film', size: s.size, stamp: '' };
    return this.queued(async () => this.told(f, await this.open({ root: path.dirname(file), since: 0, originals: {}, known: {} }, f, true, signal), true, true, 0, Infinity, MATERIAL_LIMITS.text));
  }
  async glance(file: string, signal: AbortSignal): Promise<Buffer | null> {
    const { seconds, video } = await probe(this.program(), file, signal);
    if (!video) return null;
    const s = await stat(file);
    const f: Found = { name: path.basename(file), path: file, kind: 'film', size: s.size, stamp: '' };
    const n = Math.min(12, Math.max(4, Math.round(seconds / 2.5)));
    return this.sheet(Array.from({ length: n }, (_v, i) => ({ f, second: (seconds * (i + 0.5)) / n })), 1, signal, ...(video.height > video.width ? [236, 412] as const : [420, 240] as const));
  }
}
/** How long a picture stays in a film, in the middle. */
const pace = (o: Known) => {
  const edges = [0, ...o.shots, o.file.seconds], each = edges.slice(1).map((x, i) => x - edges[i]).filter((x) => x > 0.2).sort((a, b) => a - b);
  return each[Math.floor(each.length / 2)] || o.file.seconds;
};
const SHAPES: Record<CutShape, { width: number; height: number }> = { same: { width: 1920, height: 1080 }, wide: { width: 1920, height: 1080 }, tall: { width: 1080, height: 1920 }, square: { width: 1080, height: 1080 } };
/** Every picture becomes one that FFmpeg reads, large enough for the frame. A drawing (SVG) is drawn at that size. */
async function still(file: string, out: string, { width, height }: Frame): Promise<string> {
  const image = await loadImage(await readFile(file)).catch(() => { throw new Fault(`“${path.basename(file)}” cannot be opened as a picture.`); });
  const most = Math.max(width, height) * 1.5;
  const by = /\.svg$/i.test(file) ? most / Math.max(image.width, image.height) : Math.min(1, most / Math.max(image.width, image.height));
  const canvas = createCanvas(Math.max(2, Math.round(image.width * by)), Math.max(2, Math.round(image.height * by)));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  await writeFile(out, canvas.toBuffer('image/png'));
  return out;
}
/** A small copy, to ask about its colours. */
async function small(file: string) {
  const image = await loadImage(await readFile(file));
  const canvas = createCanvas(48, 48);
  const paint = canvas.getContext('2d');
  paint.drawImage(image, 0, 0, 48, 48);
  return paint.getImageData(0, 0, 48, 48).data;
}
/** A logo or a cut-out: the ground shows through at its edge. */
async function seeThrough(file: string) {
  const d = await small(file).catch(() => null);
  return Boolean(d && [0, 47, 48 * 47, 48 * 48 - 1].some((i) => d[i * 4 + 3] < 200));
}
/** A ground on which a logo can be seen: dark under a light one, light under a dark one. */
async function behind(file: string) {
  const d = await small(file).catch(() => null);
  let light = 0, n = 0;
  if (d) for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) (light += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]), n++;
  return n && light / n > 128 ? '#101312' : '#F4F1EA';
}
