// Makes resources/band.ogg: single notes of the free FluidR3 instruments (MIT), which Milo plays for the music of his videos.
// node scripts/make-band.mjs <FluidR3_GM.sf2 from Debian's fluid-soundfont 3.1> <fluidsynth.exe 2.6.4> (ffmpeg has to be there too)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [soundfont, fluidsynth] = process.argv.slice(2).map((f) => path.resolve(f));
// Program, lowest and highest note. Every fourth half tone is enough: the ones between are played a little faster or slower.
const PLAYERS = { keys: [4, 48, 88], piano: [0, 48, 88], strings: [49, 44, 84], bass: [32, 28, 56], bells: [11, 60, 96], guitar: [24, 48, 84], marimba: [12, 56, 92], pad: [89, 44, 80], celesta: [8, 68, 96], flute: [73, 64, 92] };
const DRUMS = { kick: 36, rim: 37, snare: 38, clap: 39, hat: 42, crash: 49, shaker: 70 };
const LONG = 3.6;
const TICKS = 1000; // a tick is a millisecond
const events = [];
const notes = {};
let slot = 0;
const put = (channel, midi, long) => (events.push([slot * LONG * TICKS, [0x90 | channel, midi, 92]], [(slot * LONG + long) * TICKS, [0x80 | channel, midi, 0]]), slot++);
Object.entries(PLAYERS).forEach(([player, [program, low, high]], i) => {
  const channel = i < 9 ? i : i + 1;
  events.push([slot * LONG * TICKS - (slot ? 100 : 0), [0xc0 | channel, program]]);
  notes[player] = [];
  for (let midi = low; midi <= high; midi += 4) notes[player].push([midi, put(channel, midi, player === 'strings' || player === 'pad' ? 2.5 : 3)]);
});
const drums = Object.fromEntries(Object.entries(DRUMS).map(([name, midi]) => [name, put(9, midi, 0.5)]));
const long = (n) => { const out = [n & 127]; while ((n >>= 7)) out.unshift((n & 127) | 128); return out; };
let at = 0;
const track = [0, 0xff, 0x51, 3, 0x0f, 0x42, 0x40]; // a beat is a second
for (const [when, bytes] of events) track.push(...long(Math.round(when) - at), ...bytes), (at = Math.round(when));
track.push(...long(4000), 0xff, 0x2f, 0);
const head = Buffer.from('MThd\0\0\0\x06\0\0\0\x01\0\0', 'latin1'); head.writeUInt16BE(TICKS, 12);
const size = Buffer.alloc(4); size.writeUInt32BE(track.length);
const folder = mkdtempSync(path.join(tmpdir(), 'band-'));
try {
  const midi = path.join(folder, 'band.mid');
  const wav = path.join(folder, 'band.wav');
  writeFileSync(midi, Buffer.concat([head, Buffer.from('MTrk'), size, Buffer.from(track)]));
  execFileSync(fluidsynth, ['-ni', '-R', '0', '-C', '0', '-g', '0.7', '-r', '44100', '-F', wav, soundfont, midi], { stdio: 'ignore' });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-t', String(slot * LONG), '-ac', '1', '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', '4', 'resources/band.ogg']);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
writeFileSync('resources/band.json', `${JSON.stringify({ seconds: LONG, notes, drums })}\n`);
console.log(slot, 'sounds');
