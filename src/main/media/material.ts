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
import { overlay } from '../cuts/titles';
import { gain, measureArgs, mixArgs } from '../video/joinArgs';
import { ffmpeg, whole } from '../video/run';
import { captions } from '../video/words';
import { listened, type Ear } from './listen';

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
type Known = { stamp: string; file: CutFile; parts: CutPart[]; words: Word[]; /** The model for voice typing was there. */ heard: boolean; shots: number[] };
type Kept = { root: string; since: number; originals: Record<string, string>; known: Record<string, Known> };
export type MaterialDeps = {
  editor: () => string | null;
  ear: Ear;
  /** The letters of captions and titles. */
  letters: () => string;
  /** Where Milo keeps what it heard. */
  folder: string;
};
export class Fault extends Error {}
const slashed = (p: string) => p.replaceAll('\\', '/');
const key = (p: string) => slashed(p).toLowerCase();
const time = (s: number) => (s < 60 ? `${s.toFixed(1)} s` : `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')} min`);
const at = (s: number) => s.toFixed(1);

const second = z.number().min(0).max(36_000);
const over = z.strictObject({ file: z.string().min(1).max(300), from: second.optional(), after: second.optional(), seconds: z.number().min(0.2).max(600).optional() });
const part = z.strictObject({
  file: z.string().min(1).max(300), from: second.optional(), to: second.optional(), seconds: z.number().min(0.2).max(600).optional(),
  title: z.string().trim().max(120).optional(), fit: z.enum(['fill', 'whole']).optional(), ground: z.string().regex(/^#[0-9a-f]{6}$/i).optional(), mute: z.boolean().optional(), over: z.array(over).max(12).optional(),
});
export const filmSchema = z.strictObject({
  file: z.string(), shape: z.enum(['same', 'tall', 'wide', 'square']).optional(), parts: z.array(part).min(1).max(MATERIAL_LIMITS.parts), captions: z.boolean().optional(),
  spelling: z.array(z.strictObject({ heard: z.string().min(1).max(60), right: z.string().min(1).max(60) })).max(40).optional(),
  music: z.strictObject({ file: z.string().min(1).max(300), louder: z.number().min(-24).max(12).optional() }).optional(), clean: z.boolean().optional(),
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
/** A picture that stays: it fills the frame and comes slowly nearer, or stands whole on one colour. */
export function photoArgs(file: string, seconds: number, { width: W, height: H, rate }: Frame, fit: 'fill' | 'whole', ground: string, out: string): string[] {
  const frames = Math.max(1, Math.round(seconds * rate));
  const filter = fit === 'whole'
    ? `[0:v]scale=${Math.round(W * 0.86)}:${Math.round(H * 0.8)}:force_original_aspect_ratio=decrease:flags=lanczos[z];[1:v][z]overlay=(W-w)/2:(H-h)/2`
    : `[1:v]null[g];[0:v]scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W * 2}:${H * 2},zoompan=z='1+0.07*on/${frames}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=${W}x${H}:fps=${rate}[z];[g][z]overlay=0:0`;
  return [
    '-loop', '1', '-framerate', String(rate), '-protocol_whitelist', 'file', '-i', file, '-f', 'lavfi', '-i', `color=c=0x${ground.slice(1)}:s=${W}x${H}:r=${rate}`, '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-filter_complex', `${filter},setsar=1,format=yuv420p[v]`, '-map', '[v]', '-map', '2:a', '-t', (frames / rate).toFixed(4), '-frames:v', String(frames), ...PIECE, out,
  ];
}
const PIECE = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-threads', '4', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'pcm_s16le'];
/** Other pictures over a part, while its own sound goes on. */
export function coverArgs(base: string, covers: { file: string; from: number; to: number }[], out: string): string[] {
  const steps = covers.map((c, i) => `[${i + 1}:v]setpts=PTS-STARTPTS+${c.from.toFixed(4)}/TB[c${i}];[${i ? `v${i - 1}` : '0:v'}][c${i}]overlay=enable='between(t,${c.from.toFixed(4)},${(c.to - 0.0005).toFixed(4)})':eof_action=pass[v${i}]`);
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
    if (!o.words.length) return `${head}${turns} No words in it${v ? '' : ', so it may be music or noise'}.`;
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
    const names = [...new Set([...plan.parts.flatMap((p) => [p.file, ...(p.over || []).map((o) => o.file)]), ...(plan.music ? [plan.music.file] : [])])];
    for (const name of names) {
      const real = await find(name);
      const f = by.get(key(real));
      if (!f || f.kind === 'text') throw new Fault(`“${name}” is no film, sound or picture that Milo can use.`);
      found.set(name, f);
    }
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
    const list = plan.parts.map((p, i) => this.stretch(p, i + 1, found.get(p.file)!, open.get(p.file)));
    if (sound && list.some((p) => p.kind === 'picture')) throw new Fault('A sound has no pictures. Leave them out, or choose a name that ends in .mp4.');
    const seen = [...open].filter(([name, o]) => o.file.video && plan.parts.some((p) => p.file === name)).map(([, o]) => o.file);
    const shape: CutShape = plan.shape || 'same';
    const frame = sound ? null : frameOf(seen, shape) || { ...SHAPES[shape], rate: 30 };
    const parts = path.join(tmpdir(), `milo-film-${randomUUID()}`);
    await mkdir(path.join(parts, 'letters'), { recursive: true });
    try {
      let now = 0;
      const placed = list.map((p) => {
        const seconds = frame ? framesOf({ file: '', from: p.from, to: p.to, close: false, parts: [] }, 1, frame.rate) / frame.rate : p.to - p.from;
        const one = { ...p, at: now, seconds };
        now += seconds;
        return one;
      });
      const odd = plan.sure ? [] : doubts(placed.map((p) => ({ n: p.n, file: p.part.file, kind: p.kind, seconds: p.seconds, picture: p.kind === 'picture' || Boolean(p.o?.file.video), speaks: !p.part.mute && Boolean(p.o?.words.length), covered: (p.part.over || []).length > 0, from: p.from, to: p.to })), now, plan.length, sound, Object.fromEntries([...open].map(([name, o]) => [name, o.file.video ? o.parts.filter((q) => q.text && q.again === undefined) : []])));
      if (odd.length) throw new Fault(`Nothing is made yet, because this may not be what you want:\n${odd.map((t) => `- ${t}`).join('\n')}\nChange the parts and call it again. If all of it is meant so, call it with "sure": true.`);
      if (now > MATERIAL_LIMITS.seconds) throw new Fault('The film would be longer than an hour. Make it in several pieces.');
      const pieces: string[] = [];
      let count = 0;
      /** One stretch of a file as a piece of the film. */
      const piece = async (f: Found, o: Known | undefined, from: number, seconds: number, fit: Part['fit'], ground: string | undefined, mute: boolean) => {
        const name = `p${++count}.${frame ? 'mkv' : 'wav'}`;
        if (f.kind === 'picture') {
          const clear = /\.(svg|png|webp)$/i.test(f.name) && (await seeThrough(f.path));
          const file = await still(f.path, path.join(parts, `s${count}.png`), frame!);
          await ffmpeg(program, photoArgs(file, seconds, frame!, fit || (clear ? 'whole' : 'fill'), ground || (clear ? await behind(f.path) : '#101312'), path.join(parts, name)), parts, signal).done;
          return name;
        }
        const plan = { ...begin([], []), speed: 1, whole: fit === 'whole', focus: 0.5 };
        await ffmpeg(program, pieceArgs({ file: f.name, from, to: from + seconds, close: false, parts: [] }, { ...o!.file, sound: o!.file.sound && !mute }, f.path, plan, frame, path.join(parts, name)), parts, signal).done;
        return name;
      };
      for (const p of placed) {
        const base = await piece(p.f, p.o, p.from, p.seconds, p.part.fit, p.part.ground, Boolean(p.part.mute));
        const covers: { file: string; from: number; to: number }[] = [];
        if (frame) for (const o of p.part.over || []) {
          const f = found.get(o.file)!, known = open.get(o.file);
          if (f.kind === 'sound') throw new Fault(`“${o.file}” is a sound. Only pictures and films can lie over a part.`);
          const after = o.after ?? 0, start = o.from ?? 0;
          if (after >= p.seconds - 0.1) throw new Fault(`Part ${p.n} is ${at(p.seconds)} seconds long, so “${o.file}” cannot begin after ${at(after)} of them.`);
          const long = Math.min(o.seconds ?? Infinity, p.seconds - after, known ? known.file.seconds - start : Infinity);
          if (!(long > 0.1)) throw new Fault(`“${o.file}” is only ${time(known!.file.seconds)} long.`);
          covers.push({ file: await piece(f, known, start, long, undefined, undefined, true), from: after, to: after + long });
        }
        if (!covers.length) pieces.push(base);
        else {
          const name = `c${count}.mkv`;
          await ffmpeg(program, [...coverArgs(base, covers, name).slice(0, -1), '-t', p.seconds.toFixed(4), name], parts, signal).done;
          pieces.push(name);
        }
      }
      await writeFile(path.join(parts, 'pieces.txt'), pieces.map((n) => `file '${n}'`).join('\n'));
      await ffmpeg(program, ['-f', 'concat', '-safe', '0', '-i', 'pieces.txt', '-map', '0:a:0', '-c:a', 'pcm_s16le', 'heard.wav'], parts, signal).done;
      const heard = placed.some((p) => p.o?.file.sound && !p.part.mute);
      const music = plan.music ? 'music.wav' : null;
      if (music) {
        const song = open.get(plan.music!.file);
        if (!song?.file.sound) throw new Fault(`“${plan.music!.file}” has no sound.`);
        await ffmpeg(program, ['-stream_loop', '-1', ...opened(found.get(plan.music!.file)!.path), '-map', '0:a:0', '-t', now.toFixed(3), '-af', `afade=t=out:st=${Math.max(0, now - 2).toFixed(3)}:d=2`, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', music], parts, signal).done;
      }
      await ffmpeg(program, mixArgs({ voices: heard || !music ? [{ file: 'heard.wav', at: 0 }] : [], music, sounds: null, seconds: now, mix: { music: plan.music?.louder ?? 0 }, own: !heard ? 'same' : plan.clean ? 'clean' : music ? 'even' : 'same' }, 'mix.wav')!, parts, signal).done;
      const louder = plan.clean || music ? gain(await ffmpeg(program, measureArgs('mix.wav'), parts, signal, false, 'info').done) : 0;
      const said = plan.captions && frame ? spelled(spoken(placed.filter((p) => p.o && !p.part.mute).map((p) => ({ file: p.part.file, from: p.from, to: p.to, at: p.at })), 1, Object.fromEntries([...open].map(([name, o]) => [name, o.words]))), plan.spelling || []) : [];
      const lines = captions(said, now).map((l) => {
        const own = placed.find((p) => l.from >= p.at - 0.01 && l.from < p.at + p.seconds)!;
        return { ...l, to: Math.min(l.to, l.words.at(-1)!.from + 1.6, own ? own.at + own.seconds : Infinity) };
      });
      const titles = placed.flatMap((p) => (p.part.title ? [{ from: p.at, to: Math.min(p.at + p.seconds, p.at + Math.max(2.2, p.part.title.split(/\s+/).length / 2.5 + 1)), text: p.part.title }] : []));
      const drawn = frame && (lines.length || titles.length);
      if (drawn) {
        await copyFile(this.deps.letters(), path.join(parts, 'letters', 'captions.ttf'));
        await writeFile(path.join(parts, 'words.ass'), overlay({ ...frame, lines, titles, seconds: now }));
      }
      const end = path.join(parts, `end${path.extname(out).toLowerCase()}`);
      await ffmpeg(program, finishArgs({ list: 'pieces.txt', mix: 'mix.wav', louder, seconds: now, picture: Boolean(frame), overlay: drawn ? 'words.ass' : null, out: end }), parts, signal).done;
      const real = await probe(program, end, signal);
      if (Math.abs(real.seconds - now) > 0.5) throw new Fault(`The film came out ${at(real.seconds)} seconds long and should be ${at(now)}. Try again.`);
      await whole(out, (p) => copyFile(end, p));
      const notes = [
        plan.captions && frame && !said.length ? 'There are no captions, because Milo heard no words.' : '',
        plan.captions && lines.length ? `Captions: ${lines.map((l) => l.words.map((w) => w.text).join(' ')).join(' / ').slice(0, 1500)}` : '',
      ].filter(Boolean);
      return [`${time(now)}${frame ? `, ${frame.width}x${frame.height}` : ''}.`, 'Its parts:', ...placed.map((p) => `  ${p.n}. at ${at(p.at)}: ${p.part.file}${p.kind === 'picture' ? '' : ` ${at(p.from)}-${at(p.to)}`}, ${at(p.seconds)} s`), ...notes].join('\n');
    } finally {
      await rm(parts, { recursive: true, force: true }).catch(() => {});
    }
  }
  private stretch(part: Part, n: number, f: Found, o: Known | undefined) {
    if (f.kind === 'picture') return { part, n, f, o, kind: f.kind, from: 0, to: part.seconds ?? 3 };
    const long = o!.file.seconds, start = part.from ?? 0;
    const stop = part.to ?? (part.seconds ? start + part.seconds : long);
    if (start >= long - 0.05) throw new Fault(`Part ${n} begins at ${at(start)}, and “${part.file}” is only ${time(long)} long.`);
    if (stop <= start) throw new Fault(`Part ${n} ends before it begins.`);
    const [from, to] = part.mute ? [start, Math.min(stop, long)] : edges(start, stop, long, o!.parts, o!.words);
    return { part, n, f, o, kind: f.kind, from, to };
  }
  /** One small picture with moments of a film that is done, for the agent that made it. */
  async glance(file: string, signal: AbortSignal): Promise<Buffer | null> {
    const { seconds, video } = await probe(this.program(), file, signal);
    if (!video) return null;
    const s = await stat(file);
    const f: Found = { name: path.basename(file), path: file, kind: 'film', size: s.size, stamp: '' };
    const n = Math.min(12, Math.max(4, Math.round(seconds / 2.5)));
    return this.sheet(Array.from({ length: n }, (_v, i) => ({ f, second: (seconds * (i + 0.5)) / n })), 1, signal, ...(video.height > video.width ? [236, 412] as const : [420, 240] as const));
  }
}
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
