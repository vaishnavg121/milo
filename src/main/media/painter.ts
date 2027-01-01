import { spawn } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { constants, setPriority, tmpdir } from 'node:os';
import path from 'node:path';
import type { VideoShape } from '../../shared/media';
import type { VoiceModel } from '../voice/model';
import { ENGINE } from './models';
import { unpacked } from './program';

const MINUTE = 60_000;
/** The model may name files in a prompt with this. No prompt of an agent may. */
const plain = (prompt: string) => prompt.replace(/<\s*lora\s*:[^>]*>?/gi, ' ').replace(/\s+/g, ' ').trim();
/** The parts of a model go from the disk to the graphics card, one after the other: the computer's own memory stays free. */
const LIGHT = ['--params-backend', 'disk'];
/** What the model can draw, close to the wanted shape: multiples of 16, and no more than its card can hold. */
export function localSize(width: number, height: number): [number, number] {
  const area = Math.min(1024 * 1024, Math.max(512 * 512, width * height));
  const scale = Math.sqrt(area / (width * height));
  const side = (n: number) => Math.max(256, Math.floor((n * scale) / 16) * 16);
  return [side(width), side(height)];
}
export const VIDEO_SIZES: Record<VideoShape, [number, number]> = { wide: [832, 480], tall: [480, 832], square: [640, 640] };
const FPS = 24;
/** The model makes four frames at a time, after the first one. */
export const frames = (seconds: number) => Math.round((seconds * FPS) / 4) * 4 + 1;

const files = (folder: string, text: string) => ['--diffusion-model', path.join(folder, 'model.gguf'), '--vae', path.join(folder, 'vae.safetensors'), text, path.join(folder, 'text.gguf')];
export const pictureArgs = (folder: string, prompt: string, [w, h]: [number, number], out: string, seed: number) =>
  ['-M', 'img_gen', ...files(folder, '--llm'), '-p', plain(prompt), '--cfg-scale', '1', '--steps', '8', '-W', String(w), '-H', String(h), '--seed', String(seed), ...LIGHT, '--disable-image-metadata', '-o', out];
/** Ten steps. The first words are those that its makers advise for clean pictures that everybody may see. */
export const animeArgs = (folder: string, prompt: string, [w, h]: [number, number], out: string, seed: number) =>
  ['-M', 'img_gen', '--diffusion-model', path.join(folder, 'model.gguf'), '--vae', path.join(folder, 'vae.safetensors'), '--llm', path.join(folder, 'text.safetensors'), '-p', `masterpiece, best quality, score_7, safe. ${plain(prompt)}`, '--cfg-scale', '1', '--steps', '10', '--sampling-method', 'euler',
    '-W', String(w), '-H', String(h), '--seed', String(seed), '--diffusion-fa', '--vae-tiling', ...LIGHT, '--disable-image-metadata', '-o', out];
export const videoArgs = (folder: string, prompt: string, [w, h]: [number, number], seconds: number, out: string, seed: number, start?: string) =>
  ['-M', 'vid_gen', ...files(folder, '--t5xxl'), '-p', plain(prompt), '--cfg-scale', '1', '--sampling-method', 'lcm', '--steps', '3', '--sigmas', '1,0.757,0.522,0', '-W', String(w), '-H', String(h), '--video-frames', String(frames(seconds)), '--fps', String(FPS),
    '--seed', String(seed), '--vae-tiling', '--vae-tile-size', '256x256', ...LIGHT, '--disable-image-metadata', ...(start ? ['--init-img', start] : []), '-o', out];

/** Pictures and videos from the graphics card of this computer, one after the other. Nothing leaves the computer. */
export class Painter {
  private last: Promise<unknown> = Promise.resolve();
  private stop = new AbortController();
  /** `test` stands in for the program. */
  constructor(readonly drawing: VoiceModel, readonly video: VoiceModel, readonly anime: VoiceModel, private test?: string[]) {}

  /** The program from its archive. It gets its name only when it is whole. */
  private async engine(model: VoiceModel): Promise<string[]> {
    if (this.test) return this.test;
    return [await unpacked(model.folder, ENGINE.name, 'sd-cli.exe')];
  }
  /** Makes one file and lets `take` have it before it is deleted. */
  private make<T>(model: VoiceModel, type: string, limit: number, args: (out: string, folder: string) => Promise<string[]> | string[], take: (file: string) => Promise<T>, signal: AbortSignal): Promise<T> {
    const stop = AbortSignal.any([signal, this.stop.signal]);
    const next = this.last.catch(() => {}).then(async () => {
      stop.throwIfAborted();
      if (!model.ready) throw Error('The model is not on this computer any more.');
      const folder = path.join(tmpdir(), `milo-media-${randomUUID()}`);
      await mkdir(folder);
      try {
        const out = path.join(folder, `made.${type}`);
        const [program, ...first] = await this.engine(model);
        await this.run(program, [...first, ...(await args(out, folder))], folder, limit, stop);
        if (!existsSync(out)) throw Error('The model made nothing. Try again with another description.');
        return await take(out);
      } finally {
        await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
      }
    });
    this.last = next;
    return next;
  }
  private run(program: string, args: string[], cwd: string, limit: number, signal: AbortSignal) {
    return new Promise<void>((resolve, reject) => {
      const env = Object.fromEntries(['SystemRoot', 'TEMP', 'TMP', 'PATH', 'LOCALAPPDATA', 'ProgramData'].flatMap((k) => (process.env[k] ? [[k, process.env[k]!]] : [])));
      const child = spawn(program, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], signal: AbortSignal.any([signal, AbortSignal.timeout(limit)]), env: this.test ? { ...env, ELECTRON_RUN_AS_NODE: '1' } : env });
      // The user's own work goes first.
      if (child.pid)
        try {
          setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL);
        } catch {}
      let said = '';
      const hear = (d: Buffer) => (said = (said + d).slice(-20_000));
      child.stdout.on('data', hear);
      child.stderr.on('data', hear);
      child.once('error', (e) => reject(e.name === 'AbortError' ? Error(signal.aborted ? 'It was stopped.' : 'This took too long, so Milo stopped it. Ask for something shorter or smaller.') : Error('The program for pictures and videos did not start.')));
      child.once('close', (code) => {
        if (code === 0) return resolve();
        console.warn('Milo media:', said.slice(-600));
        reject(Error(/out of (device )?memory|failed to allocate|OutOfDeviceMemory|not enough (video )?memory/i.test(said) ? 'The graphics card has not enough free memory for this now. Other programs, such as a game, may use it.' : 'The model stopped with an error.'));
      });
    });
  }

  picture(prompt: string, width: number, height: number, signal: AbortSignal): Promise<Buffer> {
    return this.make(this.drawing, 'png', 10 * MINUTE, (out) => pictureArgs(this.drawing.folder, prompt, localSize(width, height), out, randomInt(2 ** 31)), (file) => readFile(file), signal);
  }
  /** A picture like one of an anime film. */
  painted(prompt: string, width: number, height: number, signal: AbortSignal): Promise<Buffer> {
    return this.make(this.anime, 'png', 10 * MINUTE, (out) => animeArgs(this.anime.folder, prompt, localSize(width, height), out, randomInt(2 ** 31)), (file) => readFile(file), signal);
  }
  /** `start` is the first picture, already in the size of the video. `take` gets a file of this type. */
  film<T>(prompt: string, shape: VideoShape, seconds: number, start: Buffer | null, type: 'avi' | 'webm', take: (file: string) => Promise<T>, signal: AbortSignal): Promise<T> {
    const args = async (out: string, folder: string) => {
      const first = start && path.join(folder, 'start.png');
      if (first) await writeFile(first, start);
      return videoArgs(this.video.folder, prompt, VIDEO_SIZES[shape], seconds, out, randomInt(2 ** 31), first || undefined);
    };
    return this.make(this.video, type, 40 * MINUTE, args, take, signal);
  }
  close() {
    this.stop.abort();
    this.stop = new AbortController();
  }
  async remove(part: 'drawing' | 'anime' | 'video') {
    this.close();
    await this.last.catch(() => {});
    await this[part].remove();
  }
}
