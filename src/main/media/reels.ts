import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { VoiceModel } from '../voice/model';

/**
 * Reads one public reel the way a visitor without an account sees it, with yt-dlp. Milo never signs in there, sends no
 * cookies and uses no detour: when Instagram says no, it is left alone. The idea of reading reels for agents like this is
 * from Reels Research MCP by jindratilk (MIT).
 */
export type Reel = { code: string; url: string; author: string; caption: string; likes: number | null; comments: number | null; date: string; seconds: number | null; /** The film, deleted when `take` is done. */ film: string };
export class NoReel extends Error {}

/** The name of a reel in a link. Nothing else of what was written reaches the program. */
export function reelCode(text: string): string | null {
  const m = /^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/(?:[\w.]{1,40}\/)?(?:reels?|p|tv)\/([A-Za-z0-9_-]{5,20})(?:[/?#]|$)/i.exec(text.trim());
  return m ? m[1] : null;
}
export const reelArgs = (code: string, ffmpeg: string) => [
  // The user's own settings for this program may hold an account or a detour.
  '--ignore-config', '--no-playlist', '--no-cache-dir', '--no-warnings', '--no-progress', '--no-mtime', '--use-extractors', 'Instagram',
  '--write-info-json', '--max-filesize', '250M', '--socket-timeout', '20', '--retries', '1', '--extractor-retries', '0',
  '--match-filters', 'duration<=?900', '-f', 'b[height<=1280]/bv*[height<=1280]+ba/bv*[height<=1280]/b', '--ffmpeg-location', ffmpeg,
  '-o', 'reel.%(ext)s', '--', `https://www.instagram.com/reel/${code}/`,
];
/** Only what is written about a film on YouTube, and its subtitles. The film itself is not fetched. */
export const filmArgs = (id: string) => [
  '--ignore-config', '--no-playlist', '--no-cache-dir', '--no-warnings', '--no-progress', '--use-extractors', 'Youtube', '--socket-timeout', '20', '--retries', '1', '--extractor-retries', '0',
  '--skip-download', '--write-info-json', '--write-subs', '--write-auto-subs', '--sub-langs', 'en,.*-orig', '--sub-format', 'json3', '-o', 'post.%(ext)s', '--', `https://www.youtube.com/watch?v=${id}`,
];
/** Subtitles as running text. */
export function subtitles(json: string): string {
  const j = JSON.parse(json) as { events?: { segs?: { utf8?: string }[] }[] };
  return (j.events || []).map((e) => (e.segs || []).map((s) => s.utf8 || '').join('').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ').replace(/ {2,}/g, ' ').slice(0, 50_000);
}
/** Why it did not work, in the user's words. `refused`: Instagram does not want to be asked now. */
export function why(said: string): { text: string; refused: boolean } {
  if (/429|rate.?limit|too many requests|wait a few minutes|login required|log ?in|cookies|empty media response|challenge/i.test(said)) return { refused: true, text: 'Instagram shows this reel only to people who are signed in, or it wants to be asked less often. Milo never signs in.' };
  if (/no video|there is no video/i.test(said)) return { refused: false, text: 'This post has no video in it.' };
  if (/404|not found|unavailable|removed|does not exist|private/i.test(said)) return { refused: false, text: 'This reel is private or was deleted.' };
  return { refused: false, text: 'The reel could not be read.' };
}

const GAP = 15_000, REST = 60 * 60_000, REFUSALS = 2;

/** How a site is asked: one thing after the other, never faster than `gap`, and not at all for an hour after it said no twice in a row. */
export class Manners {
  private last: Promise<unknown> = Promise.resolve();
  private asked = -Infinity;
  private refusals = 0;
  private restUntil = 0;
  constructor(private site: string, private gap = GAP, private now = () => Date.now()) {}
  turn<T>(stop: AbortSignal, work: () => Promise<T>): Promise<T> {
    const next = this.last.catch(() => {}).then(async () => {
      stop.throwIfAborted();
      if (this.now() < this.restUntil) throw new NoReel(`${this.site} said no ${REFUSALS} times in a row, so Milo leaves it alone for ${Math.ceil((this.restUntil - this.now()) / 60_000)} more minutes. Do not try again before that.`);
      await pause(this.asked + this.gap - this.now(), stop);
      this.asked = this.now();
      return work();
    });
    this.last = next;
    return next;
  }
  refused() {
    if (++this.refusals >= REFUSALS) (this.restUntil = this.now() + REST), (this.refusals = 0);
  }
  fine() {
    this.refusals = 0;
  }
  idle = () => this.last.catch(() => {});
}

export class Reels {
  private stop = new AbortController();
  readonly manners: Manners;
  /** `test` stands in for the program. */
  constructor(readonly model: VoiceModel, private test?: string[], gap = GAP, now = () => Date.now()) {
    this.manners = new Manners('Instagram', gap, now);
  }

  /** One after the other, never faster than one in fifteen seconds. */
  read<T>(code: string, ffmpeg: string, take: (reel: Reel) => Promise<T>, signal: AbortSignal): Promise<T> {
    const stop = AbortSignal.any([signal, this.stop.signal]);
    return this.manners.turn(stop, async () => {
      if (!this.model.ready) throw new NoReel('The reader for reels is not on this computer any more.');
      const folder = path.join(tmpdir(), `milo-reel-${randomUUID()}`);
      await mkdir(folder);
      try {
        const [program, ...first] = this.test ?? [path.join(this.model.folder, 'yt-dlp.exe')];
        await this.run(program, [...first, ...reelArgs(code, ffmpeg)], folder, stop);
        const film = (await readdir(folder)).find((f) => /^reel\.(mp4|webm|mkv|mov)$/i.test(f));
        if (!film) throw new NoReel('This post has no video in it, or it is longer than 15 minutes.');
        this.manners.fine();
        return await take({ ...about(code, await readFile(path.join(folder, 'reel.info.json'), 'utf8').catch(() => '{}')), film: path.join(folder, film) });
      } finally {
        await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
      }
    });
  }
  /** What YouTube wrote down of a film: its description, its numbers and its subtitles. */
  async film(id: string, signal: AbortSignal): Promise<{ text: string; date: string; numbers: Record<string, number>; missing: string } | null> {
    if (!this.model.ready || !/^[\w-]{11}$/.test(id)) return null;
    const folder = path.join(tmpdir(), `milo-reel-${randomUUID()}`);
    await mkdir(folder);
    try {
      const [program, ...first] = this.test ?? [path.join(this.model.folder, 'yt-dlp.exe')];
      await this.run(program, [...first, ...filmArgs(id)], folder, AbortSignal.any([signal, this.stop.signal]), false);
      const j = JSON.parse(await readFile(path.join(folder, 'post.info.json'), 'utf8')) as Record<string, unknown>;
      // What its maker wrote down counts more than what a program heard.
      const files = (await readdir(folder)).filter((f) => f.endsWith('.json3')).sort((a, b) => a.length - b.length);
      const said = files[0] ? subtitles(await readFile(path.join(folder, files[0]), 'utf8')) : '';
      const n = Object.fromEntries([['views', j.view_count], ['likes', j.like_count], ['comments', j.comment_count], ['seconds', j.duration]].filter((x): x is [string, number] => typeof x[1] === 'number'));
      return { text: [String(j.description || '').trim().slice(0, 5000), said && `What is said in it:\n${said}`].filter(Boolean).join('\n\n'), date: String(j.upload_date || '').replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3'), numbers: n, missing: said ? '' : 'Nobody wrote down what is said in it.' };
    } finally {
      await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
    }
  }
  private run(program: string, args: string[], cwd: string, signal: AbortSignal, counts = true) {
    return new Promise<void>((resolve, reject) => {
      const env = Object.fromEntries(['SystemRoot', 'TEMP', 'TMP', 'PATH', 'LOCALAPPDATA', 'ProgramData'].flatMap((k) => (process.env[k] ? [[k, process.env[k]!]] : [])));
      const child = spawn(program, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: this.test ? { ...env, ELECTRON_RUN_AS_NODE: '1' } : env });
      let said = '', late = false;
      const hear = (d: Buffer) => (said = (said + d).slice(-8000));
      child.stdout.on('data', hear);
      child.stderr.on('data', hear);
      // The program starts itself a second time, so both have to end.
      const end = () => {
        if (child.pid && process.platform === 'win32') spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe'), ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' }).once('error', () => child.kill());
        else child.kill();
      };
      const timer = setTimeout(() => ((late = true), end()), 3 * 60_000);
      signal.addEventListener('abort', end, { once: true });
      const over = () => (clearTimeout(timer), signal.removeEventListener('abort', end));
      child.once('error', () => (over(), reject(new NoReel('The reader for reels did not start.'))));
      child.once('close', (code) => {
        over();
        if (signal.aborted) return reject(Error('It was stopped.'));
        if (late) return reject(new NoReel('Instagram took too long to answer.'));
        if (code === 0) return resolve();
        const { text, refused } = why(said);
        if (counts) refused ? this.manners.refused() : this.manners.fine();
        reject(new NoReel(text));
      });
    });
  }
  close() {
    this.stop.abort();
    this.stop = new AbortController();
  }
  async remove() {
    this.close();
    await this.manners.idle();
    await this.model.remove();
  }
}
const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (ms <= 0) return resolve();
    const stop = () => (clearTimeout(timer), reject(Error('It was stopped.')));
    const timer = setTimeout(() => (signal.removeEventListener('abort', stop), resolve()), ms);
    signal.addEventListener('abort', stop, { once: true });
  });
function about(code: string, info: string): Omit<Reel, 'film'> {
  let j: Record<string, unknown> = {};
  try {
    j = JSON.parse(info);
  } catch {}
  const line = (x: unknown, most: number) => (typeof x === 'string' ? x.trim().slice(0, most) : ''), number = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  const at = number(j.timestamp);
  return { code, url: `https://www.instagram.com/reel/${code}/`, author: [line(j.uploader, 80), line(j.channel, 60) && `@${line(j.channel, 60)}`].filter(Boolean).join(' '), caption: line(j.description, 3000), likes: number(j.like_count), comments: number(j.comment_count), date: at ? new Date(at * 1000).toISOString().slice(0, 10) : '', seconds: number(j.duration) };
}
/** What an agent is told about it. */
export const toldReel = (r: Reel, words: string) =>
  [`A public reel: ${r.url}`, [r.author && `By ${r.author}`, r.date && `from ${r.date}`, r.likes !== null && `${r.likes.toLocaleString('en')} likes`, r.comments !== null && `${r.comments.toLocaleString('en')} comments`].filter(Boolean).join(', '), r.caption ? `What its author wrote below it:\n${r.caption}` : 'Its author wrote nothing below it.', words].filter(Boolean).join('\n\n');
