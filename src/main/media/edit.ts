import { spawn } from 'node:child_process';
import { rename, rm } from 'node:fs/promises';
import path from 'node:path';

/**
 * Cutting, joining and mixing with the user's own FFmpeg. Agents name what they want, never FFmpeg's own options, and
 * FFmpeg may open nothing but plain media files: a playlist or a script that hides behind a media name is refused.
 */
export type Edit =
  | { action: 'info'; inputs: string[] }
  | { action: 'convert'; inputs: string[]; output: string; width?: number }
  | { action: 'cut'; inputs: string[]; output: string; start?: number; seconds: number }
  | { action: 'join'; inputs: string[]; output: string }
  | { action: 'mix'; inputs: string[]; output: string; quieter?: number }
  | { action: 'level'; inputs: string[]; output: string }
  | { action: 'add-sound'; inputs: string[]; output: string };
export const EDITS = ['info', 'convert', 'cut', 'join', 'mix', 'level', 'add-sound'] as const;

export const AUDIO = /\.(wav|mp3|ogg|opus|m4a|flac)$/i;
export const VIDEO = /\.(mp4|webm|mov|mkv|gif)$/i;
export const PICTURE = /\.(png|jpe?g|webp)$/i;
const FORMATS = 'wav,mp3,ogg,flac,aac,mov,matroska,avi,gif,gif_pipe,png_pipe,jpeg_pipe,webp_pipe';
const LIMIT_MS = 100_000;
const MOST_SECONDS = 1800;

const ending = (output: string) => {
  const type = path.extname(output).toLowerCase();
  if (AUDIO.test(output)) return ['-vn', ...(type === '.mp3' ? ['-codec:a', 'libmp3lame', '-q:a', '3'] : type === '.ogg' ? ['-codec:a', 'libvorbis', '-q:a', '5'] : [])];
  // One picture of a video, not a row of them.
  if (PICTURE.test(output)) return ['-frames:v', '1', '-update', '1'];
  if (type === '.mp4' || type === '.mov') return ['-pix_fmt', 'yuv420p', '-movflags', '+faststart'];
  return [];
};
/** Everything that FFmpeg is told, or an error that an agent can act on. */
export function editArgs(edit: Edit): string[] {
  const { inputs } = edit;
  const open = (file: string, before: string[] = []) => [...before, '-protocol_whitelist', 'file', '-format_whitelist', FORMATS, '-i', file];
  const base = ['-hide_banner', '-nostdin', '-y'];
  if (!inputs.length) throw Error('Name at least one file.');
  if (edit.action === 'info') return ['-hide_banner', '-nostdin', ...open(inputs[0])];
  const { output } = edit;
  const out = [...ending(output), '-t', String(MOST_SECONDS), '-map_metadata', '-1', output];
  const sound = (what: string) => {
    if (!AUDIO.test(output) || !inputs.every((f) => AUDIO.test(f))) throw Error(`“${what}” is for sound files only.`);
  };
  const number = (n: number) => String(Math.round(n * 1000) / 1000);
  switch (edit.action) {
    case 'convert': {
      if (inputs.length > 1) throw Error('Convert one file at a time.');
      if (AUDIO.test(inputs[0]) !== AUDIO.test(output) && AUDIO.test(inputs[0])) throw Error('A sound cannot become a picture or a video. Use “add-sound”.');
      return [...base, ...open(inputs[0]), ...(VIDEO.test(output) ? ['-vf', `scale=${edit.width ? Math.round(edit.width / 2) * 2 : 'trunc(iw/2)*2'}:-2`] : []), ...out];
    }
    case 'cut':
      if (inputs.length > 1) throw Error('Cut one file at a time.');
      return [...base, ...open(inputs[0], edit.start ? ['-ss', number(edit.start)] : []), ...ending(output), '-t', number(Math.min(MOST_SECONDS, edit.seconds)), '-map_metadata', '-1', output];
    case 'join':
      sound('join');
      if (inputs.length < 2) throw Error('Name at least two files to join.');
      return [...base, ...inputs.flatMap((f) => open(f)), '-filter_complex', `${inputs.map((_f, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=stereo[a${i}]`).join(';')};${inputs.map((_f, i) => `[a${i}]`).join('')}concat=n=${inputs.length}:v=0:a=1[out]`, '-map', '[out]', ...out];
    case 'mix':
      sound('mix');
      if (inputs.length < 2) throw Error('Name the main sound first, and then what goes under it.');
      return [...base, ...inputs.flatMap((f) => open(f)), '-filter_complex', `${inputs.map((_f, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=stereo,volume=${i ? -Math.min(40, Math.max(0, edit.quieter ?? 12)) : 0}dB[a${i}]`).join(';')};${inputs.map((_f, i) => `[a${i}]`).join('')}amix=inputs=${inputs.length}:duration=first:normalize=0,alimiter=limit=0.95[out]`, '-map', '[out]', ...out];
    case 'level':
      sound('level');
      if (inputs.length > 1) throw Error('One file at a time.');
      return [...base, ...open(inputs[0]), '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100', ...out];
    case 'add-sound': {
      const [picture, audio] = inputs;
      if (inputs.length !== 2 || AUDIO.test(picture) || !AUDIO.test(audio) || !/\.(mp4|webm|mov|mkv)$/i.test(output)) throw Error('Name a picture or video first, then the sound, and a video file for the result.');
      const still = PICTURE.test(picture);
      return [...base, ...open(picture, still ? ['-loop', '1', '-framerate', '25'] : []), ...open(audio), '-map', '0:v:0', '-map', '1:a:0', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-shortest', ...out];
    }
  }
}

/** The last useful line of what FFmpeg says, without the user's folders. */
const reason = (said: string, folder: string) =>
  said.split(/\r?\n/).map((l) => l.replace(/^\[[^\]]*\]\s*/, '').trim()).filter((l) => l && !/^(Conversion failed|Error while|Task finished|Terminating)/i.test(l)).at(-1)?.replaceAll(folder, '').replaceAll(folder.replaceAll('\\', '/'), '').slice(0, 300) || 'no reason given';

function run(program: string, args: string[], cwd: string, signal: AbortSignal) {
  return new Promise<{ code: number | null; said: string }>((resolve, reject) => {
    const child = spawn(program, args, { cwd, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'], signal: AbortSignal.any([signal, AbortSignal.timeout(LIMIT_MS)]), env: Object.fromEntries(['SystemRoot', 'TEMP', 'TMP', 'PATH'].flatMap((k) => (process.env[k] ? [[k, process.env[k]!]] : []))) });
    let said = '';
    child.stderr!.on('data', (d: Buffer) => (said = (said + d).slice(-20_000)));
    child.once('error', (e) => reject(e.name === 'AbortError' ? Error(signal.aborted ? 'It was stopped.' : 'This took too long, so Milo stopped it. Use shorter files.') : e));
    child.once('close', (code) => resolve({ code, said }));
  });
}
export async function ffmpegVersion(program: string) {
  return new Promise<string>((resolve) => {
    const child = spawn(program, ['-version'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'], signal: AbortSignal.timeout(8000) });
    let said = '';
    child.stdout!.on('data', (d) => (said += d));
    child.once('error', () => resolve(''));
    child.once('close', () => resolve(/ffmpeg version (?:n|N-)?(\d+(?:\.\d+)*)/.exec(said)?.[1] || (said ? 'unknown' : '')));
  });
}
/** Runs one edit. The result takes its place only when it is whole. */
export async function edit(program: string, wish: Edit, root: string, signal: AbortSignal): Promise<string> {
  if (wish.action === 'info') {
    const { said } = await run(program, editArgs(wish), root, signal);
    const long = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(said);
    const streams = [...said.matchAll(/Stream #\S+?(?:\([^)]*\))?: (Audio|Video): ([^\n]{0,160})/g)].map((m) => `${m[1]}: ${m[2].trim()}`);
    if (!streams.length) throw Error(`FFmpeg cannot read this file: ${reason(said, root)}`);
    return `${long ? `${Math.round((Number(long[1]) * 3600 + Number(long[2]) * 60 + Number(long[3])) * 100) / 100} seconds. ` : ''}${streams.join('. ')}`;
  }
  const { dir, name, ext } = path.parse(wish.output);
  const part = path.join(dir, `.${name}.part${ext}`);
  try {
    const { code, said } = await run(program, editArgs({ ...wish, output: part }), root, signal);
    if (code !== 0) throw Error(`FFmpeg could not do this: ${reason(said, root)}`);
    await rename(part, wish.output);
    return '';
  } finally {
    await rm(part, { force: true }).catch(() => {});
  }
}
