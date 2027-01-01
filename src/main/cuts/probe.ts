import { spawn } from 'node:child_process';
import type { CutFile } from '../../shared/cuts';
import { EAR } from './listen';
import { opened } from './make';

/** Reads a recording without changing it: what is in it, its sound, and where its picture changes. */
const env = () => Object.fromEntries(['SystemRoot', 'TEMP', 'TMP', 'PATH'].flatMap((k) => (process.env[k] ? [[k, process.env[k]!]] : [])));
function run(program: string, args: string[], signal: AbortSignal, level = 'error', heard?: (d: Buffer) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(program, ['-hide_banner', '-loglevel', level, '-nostdin', '-y', ...args], { windowsHide: true, signal, stdio: ['ignore', heard ? 'pipe' : 'ignore', 'pipe'], env: env() });
    let said = '';
    if (heard) child.stdout!.on('data', heard);
    child.stderr!.on('data', (d: Buffer) => (said = (said + d).slice(-400_000)));
    child.once('error', (e) => reject(signal.aborted ? Error('It was stopped.') : e));
    child.once('close', () => (signal.aborted ? reject(Error('It was stopped.')) : resolve(said)));
  });
}
export async function probe(program: string, file: string, signal: AbortSignal): Promise<Pick<CutFile, 'seconds' | 'video' | 'sound'>> {
  const said = await run(program, opened(file), signal, 'info');
  const long = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(said);
  const seconds = long ? Number(long[1]) * 3600 + Number(long[2]) * 60 + Number(long[3]) : 0;
  const line = [...said.matchAll(/Stream #\S+?(?:\([^)]*\))?: Video: ([^\n]+)/g)].map((m) => m[1]).find((l) => !/attached pic/.test(l));
  const size = line && /\b(\d{2,5})x(\d{2,5})\b/.exec(line);
  // A phone keeps an upright film as a lying one and says how to turn it.
  const turned = Math.abs(Math.round(Number(/rotation of (-?[\d.]+) degrees/.exec(said)?.[1] ?? 0) / 90)) % 2 === 1;
  const rate = Number(/([\d.]+) fps/.exec(line || '')?.[1] || /([\d.]+) tbr/.exec(line || '')?.[1] || 30);
  return {
    seconds, sound: /Stream #\S+?(?:\([^)]*\))?: Audio:/.test(said),
    video: size ? { width: Number(size[turned ? 2 : 1]), height: Number(size[turned ? 1 : 2]), rate, hdr: /smpte2084|arib-std-b67/.test(line!) } : null,
  };
}
export async function hear(program: string, file: string, seconds: number, signal: AbortSignal): Promise<Float32Array> {
  let all = new Float32Array(Math.ceil((seconds + 2) * EAR));
  let at = 0, half: Buffer | null = null;
  await run(program, [...opened(file), '-map', '0:a:0', '-af', 'aresample=16000:async=1:first_pts=0', '-ac', '1', '-f', 's16le', 'pipe:1'], signal, 'error', (d) => {
    if (half) (d = Buffer.concat([half, d])), (half = null);
    if (d.length % 2) (half = d.subarray(-1)), (d = d.subarray(0, -1));
    const n = Math.min(d.length / 2, all.length - at);
    for (let i = 0; i < n; i++) all[at++] = d.readInt16LE(i * 2) / 32768;
  });
  return (all = all.subarray(0, at));
}
/** The moments at which the picture changes to another one. */
export async function shots(program: string, file: string, signal: AbortSignal): Promise<number[]> {
  const said = await run(program, [...opened(file), '-an', '-vf', "scale=320:-2:flags=fast_bilinear,select='gt(scene,0.28)',showinfo", '-f', 'null', '-'], signal, 'info');
  return [...said.matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1]));
}
/** Up to twelve moments side by side in one picture. */
export async function moments(program: string, at: { file: string; second: number }[], place: (n: number) => string, out: string, signal: AbortSignal): Promise<number> {
  const some = at.slice(0, 12);
  for (const [i, m] of some.entries()) await run(program, [...opened(m.file, ['-ss', m.second.toFixed(2)]), '-an', '-frames:v', '1', '-vf', 'scale=400:400:force_original_aspect_ratio=decrease,pad=400:400:(ow-iw)/2:(oh-ih)/2:white', '-q:v', '4', place(i)], signal);
  await run(program, [...some.flatMap((_m, i) => ['-i', place(i)]), '-filter_complex', some.length > 1 ? `${some.map((_m, i) => `[${i}:v]setsar=1[p${i}]`).join(';')};${some.map((_m, i) => `[p${i}]`).join('')}concat=n=${some.length}:v=1:a=0,tile=4x${Math.ceil(some.length / 4)}:padding=8:color=white` : 'null', '-frames:v', '1', '-q:v', '4', out], signal);
  return some.length;
}
