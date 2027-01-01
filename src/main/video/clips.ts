import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { VideoClips } from '../../shared/videos';
import { ffmpeg } from './run';
import { SIZE, type Shape } from './shape';

/**
 * Short films by an AI model as scenes of a video. The page of a scene shows single pictures, so that it depends on the
 * second alone like every other scene: the clip is taken apart once, and kept by what it was made from.
 */
export type Clips = { /** Who can make one now. */ by: () => VideoClips[]; make: (by: VideoClips, prompt: string, shape: Shape, seconds: number, out: string, signal: AbortSignal) => Promise<void> };
/** More would take an hour on a small computer, and a video made only of them has no thread. */
export const MOST_CLIPS = 2;
/** The models make about so much at once. A longer scene shows it slower. */
const LONGEST = 5;
/** Pictures for each second of a clip: enough to be shown at half its speed. */
const RATE = 60;

export const clipName = (by: VideoClips, shape: Shape, prompt: string) => `clip-${createHash('sha256').update(JSON.stringify([by, shape, prompt])).digest('hex').slice(0, 16)}`;
const pictures = async (folder: string) => (await readdir(folder).catch(() => [])).filter((f) => /^f\d{5}\.jpg$/.test(f)).length;

/** The pictures of a clip, made when they are not there yet. */
export async function clip(clips: Clips, program: string, wish: { by: VideoClips; prompt: string; shape: Shape; seconds: number; parts: string }, signal: AbortSignal): Promise<{ folder: string; frames: number }> {
  const name = clipName(wish.by, wish.shape, wish.prompt);
  const folder = path.join(wish.parts, name);
  const had = await pictures(folder);
  if (had) return { folder: name, frames: had };
  const part = path.join(wish.parts, `.${name}`);
  await rm(part, { recursive: true, force: true });
  await mkdir(part, { recursive: true });
  try {
    const film = path.join(part, 'clip.mp4');
    await clips.make(wish.by, wish.prompt, wish.shape, Math.min(LONGEST, Math.max(2, Math.ceil(wish.seconds))), film, signal);
    const { width, height } = SIZE[wish.shape];
    await ffmpeg(program, ['-i', film, '-an', '-vf', `minterpolate=fps=${RATE}:mi_mode=blend,scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width}:${height}`, '-frames:v', String(RATE * 15), '-q:v', '3', '-start_number', '0', path.join(part, 'f%05d.jpg')], part, signal).done;
    const frames = await pictures(part);
    if (frames < RATE) throw Error('The clip is too short.');
    await rm(film, { force: true });
    await rm(folder, { recursive: true, force: true });
    await rename(part, folder);
    return { folder: name, frames };
  } finally {
    await rm(part, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
  }
}
