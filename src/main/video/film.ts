import { spawn } from 'node:child_process';
import { rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { VideoTurn } from '../../shared/videos';
import { gain, joinArgs, measureArgs, mixArgs, type Join } from './joinArgs';
import { FPS, SIZE, type Shape } from './shape';
import { Stage, type Change } from './stage';
import type { Line } from './words';


const env = () => Object.fromEntries(['SystemRoot', 'TEMP', 'TMP', 'PATH'].flatMap((k) => (process.env[k] ? [[k, process.env[k]!]] : [])));
const why = (said: string) => said.split(/\r?\n/).map((l) => l.replace(/^\[[^\]]*\]\s*/, '').trim()).filter(Boolean).at(-1)?.slice(0, 200) || 'no reason given';

function ffmpeg(program: string, args: string[], cwd: string, signal: AbortSignal, takes = false, level = 'error') {
  const child = spawn(program, ['-hide_banner', '-loglevel', level, '-nostdin', '-y', ...args], { cwd, windowsHide: true, stdio: [takes ? 'pipe' : 'ignore', 'ignore', 'pipe'], signal, env: env() });
  let said = '';
  child.stderr!.on('data', (d: Buffer) => (said = (said + d).slice(-8000)));
  const done = new Promise<string>((resolve, reject) => {
    child.once('error', (e) => reject(signal.aborted ? Error('It was stopped.') : e));
    child.once('close', (code) => (code === 0 ? resolve(said) : reject(Error(signal.aborted ? 'It was stopped.' : `FFmpeg could not do this: ${why(said)}`))));
  });
  // Whoever writes to it hears of the end through `done`.
  done.catch(() => {});
  child.stdin?.on('error', () => {});
  return { child, done };
}
/** The result takes its place only when it is whole. */
async function whole(file: string, make: (part: string) => Promise<unknown>) {
  const { dir, name, ext } = path.parse(file);
  const part = path.join(dir, `.${name}.part${ext}`);
  try {
    await make(part);
    await rename(part, file);
  } finally {
    await rm(part, { force: true }).catch(() => {});
  }
}

export type SceneFilm = { /** The scene's page. */ page: string; /** The video's folder: the page reaches nothing else. */ folder: string; shape: Shape; seconds: number; lines: Line[]; /** The size of the captions. */ big?: number; change?: Change; out: string; /** The scene before, whose last picture leaves while this one begins. */ before?: { page: string; seconds: number; turn: VideoTurn; change?: Change } };
/** Films one scene without sound. Says what the page did wrong. */
export async function filmScene(program: string, scene: SceneFilm, signal: AbortSignal, onFrame?: (done: number, all: number) => void): Promise<string[]> {
  const { width, height } = SIZE[scene.shape];
  const all = Math.max(1, Math.round(scene.seconds * FPS));
  let last: Buffer | null = null;
  if (scene.before) {
    const old = await Stage.open(scene.before.page, scene.folder, width, height);
    try {
      await old.change(scene.before.change || {});
      last = await old.picture(scene.before.seconds);
    } finally {
      old.close();
    }
  }
  const stage = await Stage.open(scene.page, scene.folder, width, height);
  try {
    if (last) await stage.after(last, scene.before!.turn, scene.shape);
    await stage.change(scene.change || {});
    await stage.captions(scene.lines, scene.shape, scene.big);
    await whole(scene.out, async (part) => {
      const { child, done } = ffmpeg(program, [
        '-f', 'rawvideo', '-pixel_format', 'bgra', '-video_size', `${width}x${height}`, '-framerate', String(FPS), '-i', 'pipe:0',
        '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-threads', '4', '-g', String(FPS * 2),
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-video_track_timescale', '30000', part,
      ], scene.folder, signal, true);
      try {
        for (let i = 0; i < all; i++) {
          signal.throwIfAborted();
          const { pixels } = await stage.at(i / FPS);
          if (!child.stdin!.write(pixels)) await Promise.race([new Promise((r) => child.stdin!.once('drain', r)), done]);
          onFrame?.(i + 1, all);
        }
        child.stdin!.end();
      } catch (e) {
        child.kill();
        throw signal.aborted ? Error('It was stopped.') : e;
      }
      await done;
    });
    return stage.faults;
  } finally {
    stage.close();
  }
}

export async function join(program: string, wish: Join, folder: string, signal: AbortSignal) {
  const list = path.join(folder, '.scenes.txt');
  const mix = path.join(folder, '.mix.wav');
  try {
    const args = mixArgs(wish, mix);
    if (args) await ffmpeg(program, args, folder, signal).done;
    const louder = args ? gain(await ffmpeg(program, measureArgs(mix), folder, signal, false, 'info').done) : 0;
    await writeFile(list, wish.scenes.map((f) => `file '${f.replaceAll('\\', '/').replaceAll("'", "'\\''")}'`).join('\n'));
    await whole(wish.out, (part) => ffmpeg(program, joinArgs(list, { mix: args && mix, louder, seconds: wish.seconds, out: part }), folder, signal).done);
  } finally {
    for (const f of [list, mix]) await rm(f, { force: true }).catch(() => {});
  }
}
