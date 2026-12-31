import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { RATE } from './tune';

export type Player = 'keys' | 'piano' | 'strings' | 'bass' | 'bells' | 'guitar' | 'marimba' | 'pad' | 'celesta' | 'flute';
export type Drum = 'kick' | 'rim' | 'snare' | 'clap' | 'hat' | 'crash' | 'shaker';
type Places = { seconds: number; notes: Record<Player, [midi: number, place: number][]>; drums: Record<Drum, number> };
/** Single notes of real instruments (FluidR3, MIT), made by scripts/make-band.mjs: one sound after the other in one file. */
export type Band = { places: Places; sound: Float32Array };
let kept: Promise<Band> | null = null;
/** `file`: band.ogg, with band.json beside it. */
export function band(program: string, file: string): Promise<Band> {
  kept ??= load(program, file).catch((e) => ((kept = null), Promise.reject(e)));
  return kept;
}
async function load(program: string, file: string): Promise<Band> {
  const places = JSON.parse(await readFile(file.replace(/\.ogg$/, '.json'), 'utf8')) as Places;
  const data = await new Promise<Buffer>((resolve, reject) => {
    const child = spawn(program, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(RATE), 'pipe:1'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    const parts: Buffer[] = [];
    child.stdout.on('data', (d: Buffer) => parts.push(d));
    child.once('error', reject);
    child.once('close', (code) => (code === 0 ? resolve(Buffer.concat(parts)) : reject(Error('FFmpeg could not read the instruments of Milo’s music.'))));
  });
  return { places, sound: new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + (data.length & ~3))) };
}
/** The recorded note that is nearest, and how much faster it has to run. */
export function nearest(places: Places, player: Player, midi: number): { place: number; speed: number } {
  const [near, place] = places.notes[player].reduce((a, b) => (Math.abs(b[0] - midi) < Math.abs(a[0] - midi) ? b : a));
  return { place, speed: 2 ** ((midi - near) / 12) };
}
