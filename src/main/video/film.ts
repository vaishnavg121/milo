import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { VideoTurn } from '../../shared/videos';
import { gain, joinArgs, measureArgs, mixArgs, type Join } from './joinArgs';
import { FPS, SIZE, type Shape } from './shape';
import { ffmpeg, whole } from './run';
import { drawnByBlender, type Blender } from './blender';
import { Stage, type Change } from './stage';
import type { Line } from './words';

export type SceneFilm = { /** The scene's page. */ page: string; /** The video's folder: the page reaches nothing else. */ folder: string; shape: Shape; seconds: number; lines: Line[]; /** The size of the captions. */ big?: number; change?: Change; out: string; /** The scene before, whose last picture leaves while this one begins. */ before?: { page: string; seconds: number; turn: VideoTurn; change?: Change; /** Its last picture, when Blender drew it. */ last?: string } ; /** Blender draws the 3D. */ blender?: Blender; /** Where the last picture is kept for the scene after this one. */ last?: string };
/** Films one scene without sound. Says what the page did wrong. */
export async function filmScene(program: string, scene: SceneFilm, signal: AbortSignal, onFrame?: (done: number, all: number) => void): Promise<string[]> {
  const { width, height } = SIZE[scene.shape];
  const all = Math.max(1, Math.round(scene.seconds * FPS));
  let last: Buffer | null = null;
  const kept = scene.before?.last && (await readFile(scene.before.last).catch(() => null));
  if (kept) last = kept;
  else if (scene.before) {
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
    // Blender takes most of the time, so what follows is only the end of the bar.
    const share = scene.blender ? 0.9 : 0;
    if (scene.blender) await drawnByBlender(scene.blender, stage, scene.folder, all, FPS, scene.change?.pace ?? 1, signal, (done) => onFrame?.(done * share, all));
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
          onFrame?.(all * share + (i + 1) * (1 - share), all);
        }
        child.stdin!.end();
      } catch (e) {
        child.kill();
        throw signal.aborted ? Error('It was stopped.') : e;
      }
      await done;
    });
    if (scene.last) await writeFile(scene.last, await stage.picture((all - 1) / FPS));
    return stage.faults;
  } finally {
    stage.close();
    if (scene.blender) await rm(path.join(scene.folder, '.blender'), { recursive: true, force: true }).catch(() => {});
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
