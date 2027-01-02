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
/** Why it did not work, in the user's words. `refused`: Instagram does not want to be asked now. */
export function why(said: string): { text: string; refused: boolean } {
  if (/429|rate.?limit|too many requests|wait a few minutes|login required|log ?in|cookies|empty media response|challenge/i.test(said)) return { refused: true, text: 'Instagram shows this reel only to people who are signed in, or it wants to be asked less often. Milo never signs in.' };
  if (/no video|there is no video/i.test(said)) return { refused: false, text: 'This post has no video in it.' };
  if (/404|not found|unavailable|removed|does not exist|private/i.test(said)) return { refused: false, text: 'This reel is private or was deleted.' };
  return { refused: false, text: 'The reel could not be read.' };
}

const GAP = 15_000, REST = 60 * 60_000, REFUSALS = 2;

export class Reels {
  private last: Promise<unknown> = Promise.resolve();
  private stop = new AbortController();
  private asked = -Infinity;
  private refusals = 0;
  private restUntil = 0;
  /** `test` stands in for the program. */
  constructor(readonly model: VoiceModel, private test?: string[], private gap = GAP, private now = () => Date.now()) {}

  /** One after the other, never faster than one in fifteen seconds. */
  read<T>(code: string, ffmpeg: string, take: (reel: Reel) => Promise<T>, signal: AbortSignal): Promise<T> {
    const stop = AbortSignal.any([signal, this.stop.signal]);
    const next = this.last.catch(() => {}).then(async () => {
      stop.throwIfAborted();
      if (!this.model.ready) throw new NoReel('The reader for reels is not on this computer any more.');
      if (this.now() < this.restUntil) throw new NoReel(`Instagram said no ${REFUSALS} times in a row, so Milo leaves it alone for ${Math.ceil((this.restUntil - this.now()) / 60_000)} more minutes. Do not try again before that.`);
      await pause(this.asked + this.gap - this.now(), stop);
      const folder = path.join(tmpdir(), `milo-reel-${randomUUID()}`);
      await mkdir(folder);
      try {
        this.asked = this.now();
        const [program, ...first] = this.test ?? [path.join(this.model.folder, 'yt-dlp.exe')];
        await this.run(program, [...first, ...reelArgs(code, ffmpeg)], folder, stop);
        const film = (await readdir(folder)).find((f) => /^reel\.(mp4|webm|mkv|mov)$/i.test(f));
        if (!film) throw new NoReel('This post has no video in it, or it is longer than 15 minutes.');
        this.refusals = 0;
        return await take({ ...about(code, await readFile(path.join(folder, 'reel.info.json'), 'utf8').catch(() => '{}')), film: path.join(folder, film) });
      } finally {
        await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
      }
    });
    this.last = next;
    return next;
  }
  private run(program: string, args: string[], cwd: string, signal: AbortSignal) {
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
        this.refusals = refused ? this.refusals + 1 : 0;
        if (this.refusals >= REFUSALS) (this.restUntil = this.now() + REST), (this.refusals = 0);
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
    await this.last.catch(() => {});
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
