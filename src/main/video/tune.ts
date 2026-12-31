/**
 * Quiet music and small sounds that Milo works out by himself: no model, no download and nobody else's rights. The same
 * wish gives the same sound every time.
 */
export const RATE = 44_100;
export const TUNES = ['calm', 'bright', 'steady', 'warm'] as const;
export type Tune = (typeof TUNES)[number];
export const CUES = ['tap', 'pop', 'whoosh', 'tick', 'chime', 'wrong'] as const;
export type Cue = (typeof CUES)[number];

type Score = { beat: number; /** Half tones above A2, one chord a bar. */ chords: number[][]; lead: number[]; drums: boolean };
const SCORES: Record<Tune, Score> = {
  bright: { beat: 112, chords: [[3, 7, 10, 14], [10, 14, 17, 21], [0, 3, 7, 10], [8, 12, 15, 19]], lead: [24, 0, 22, 19, 0, 15, 17, 19, 22, 0, 26, 0, 24, 22, 19, 0], drums: true },
  steady: { beat: 100, chords: [[0, 7, 10, 15], [8, 12, 15, 19], [3, 7, 10, 14], [10, 14, 17, 22]], lead: [12, 0, 0, 15, 0, 17, 0, 0, 19, 0, 17, 0, 15, 0, 14, 0], drums: true },
  calm: { beat: 76, chords: [[3, 10, 14, 19], [8, 12, 15, 22], [0, 7, 10, 15], [10, 14, 17, 21]], lead: [22, 0, 0, 0, 19, 0, 0, 0, 24, 0, 0, 22, 0, 0, 0, 0], drums: false },
  warm: { beat: 88, chords: [[5, 9, 12, 16], [2, 5, 9, 12], [10, 14, 17, 21], [0, 4, 7, 10]], lead: [21, 0, 19, 0, 16, 0, 0, 17, 0, 19, 0, 0, 16, 0, 14, 0], drums: false },
};
const pitch = (half: number) => 110 * 2 ** (half / 12);

/** Rounded waves only: hard edges would whistle. */
const soft = (phase: number) => Math.sin(phase) + Math.sin(phase * 3) / 9 + Math.sin(phase * 5) / 25;
const hollow = (phase: number) => Math.sin(phase) + Math.sin(phase * 3) / 3.6 + Math.sin(phase * 5) / 8;

/** Left and right take turns. */
export type Sound = Float32Array;
function add(to: Sound, at: number, long: number, side: number, tone: (t: number) => number) {
  const first = Math.round(at * RATE);
  const count = Math.round(long * RATE);
  for (let i = 0; i < count; i++) {
    const k = (first + i) * 2;
    if (k < 0) continue;
    if (k + 1 >= to.length) return;
    const v = tone(i / RATE);
    to[k] += v * (1 - Math.max(0, side));
    to[k + 1] += v * (1 + Math.min(0, side));
  }
}
const note = (hz: number, loud: number, fade: number, wave = soft) => (t: number) => wave(2 * Math.PI * hz * t) * loud * Math.min(1, t / 0.006) * Math.exp(-t / fade);
function noise(seed: number) {
  let n = seed;
  return () => ((n = (n * 48271) % 2147483647) / 1073741823.5 - 1);
}

/** Music of exactly this length, with an end instead of a cut. */
export function tune(which: Tune, seconds: number): Sound {
  const { beat, chords, lead, drums } = SCORES[which];
  const out = new Float32Array(Math.ceil(seconds * RATE) * 2);
  const step = 60 / beat / 4;
  const hiss = noise(11);
  const steps = Math.ceil(seconds / step);
  for (let i = 0; i < steps; i++) {
    const at = i * step;
    const bar = Math.floor(i / 16);
    const inBar = i % 16;
    const chord = chords[bar % chords.length];
    if (inBar === 0) for (const [n, half] of chord.entries()) add(out, at, step * 16, n % 2 ? 0.35 : -0.35, ((hz) => (t: number) => Math.sin(2 * Math.PI * hz * t) * 0.035 * Math.min(1, t / 0.25) * Math.min(1, Math.max(0, (step * 16 - t) / 0.2)))(pitch(half + 12)));
    if ([0, 6, 8, 14].includes(inBar)) add(out, at, step * 3, 0, note(pitch(chord[0] - 12 + (inBar === 14 ? 7 : 0)), 0.17, 0.22));
    if (i % 2 === 0) add(out, at, step * 3, i % 4 ? 0.5 : -0.5, note(pitch(chord[(i / 2) % 4] + 24), 0.045, 0.11, hollow));
    // The melody comes in after two bars and rests every fourth, so that a voice has room.
    const half = lead[inBar];
    if (half && bar >= 2 && bar % 4 !== 3) add(out, at, 0.7, 0.15, note(pitch(half + 12), 0.05, 0.24, hollow));
    if (drums && bar >= 1) {
      if (inBar % 8 === 0) add(out, at, 0.2, 0, (t) => Math.sin(2 * Math.PI * (48 * t + 5.5 * (1 - Math.exp(-t * 32)))) * 0.24 * Math.exp(-t / 0.07));
      if (inBar % 4 === 2) add(out, at, 0.05, 0.3, (t) => hiss() * 0.022 * Math.exp(-t / 0.012));
      if (inBar === 4 || inBar === 12) add(out, at, 0.14, -0.1, (t) => (hiss() * 0.04 + Math.sin(2 * Math.PI * 190 * t) * 0.05) * Math.exp(-t / 0.04));
    }
  }
  const end = Math.min(2.5, seconds / 4) * RATE;
  const count = out.length / 2;
  for (let i = 0; i < count; i++) {
    const loud = Math.min(1, i / (0.05 * RATE), (count - i) / end);
    out[i * 2] *= loud;
    out[i * 2 + 1] *= loud;
  }
  return out;
}

const HIT: Record<Cue, (to: Sound, at: number, loud: number) => void> = {
  tap: (to, at, l) => (add(to, at, 0.08, 0, note(1250, 0.16 * l, 0.012)), add(to, at + 0.012, 0.09, 0, note(420, 0.2 * l, 0.018))),
  pop: (to, at, l) => add(to, at, 0.16, 0, (t) => Math.sin(2 * Math.PI * (430 * t + 900 * t * t)) * 0.2 * l * Math.min(1, t / 0.004) * Math.exp(-t / 0.035)),
  tick: (to, at, l) => add(to, at, 0.04, 0, note(2100, 0.07 * l, 0.007)),
  whoosh(to, at, l) {
    const hiss = noise(5);
    let low = 0;
    add(to, at, 0.42, 0, (t) => ((low += (hiss() - low) * (0.03 + 0.22 * Math.sin((Math.PI * t) / 0.42))), low * 0.5 * l * Math.sin((Math.PI * t) / 0.42) ** 2));
  },
  chime: (to, at, l) => [27, 34, 39].forEach((h, i) => add(to, at + i * 0.075, 0.9, i * 0.2 - 0.2, note(pitch(h), 0.1 * l, 0.24))),
  wrong: (to, at, l) => [15, 11].forEach((h, i) => add(to, at + i * 0.13, 0.3, 0, note(pitch(h), 0.14 * l, 0.08, hollow))),
};
/** Small sounds at their places in a video of this length. */
export function sounds(cues: { cue: Cue; at: number; loud?: number }[], seconds: number): Sound {
  const out = new Float32Array(Math.ceil(seconds * RATE) * 2);
  for (const c of cues) HIT[c.cue](out, c.at, c.loud ?? 1);
  return out;
}

/** A WAV file with 16 bits. */
export function wav(sound: Sound, rate = RATE, channels = 2): Buffer {
  const file = Buffer.alloc(44 + sound.length * 2);
  file.write('RIFF', 0); file.writeUInt32LE(36 + sound.length * 2, 4); file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16); file.writeUInt16LE(1, 20); file.writeUInt16LE(channels, 22);
  file.writeUInt32LE(rate, 24); file.writeUInt32LE(rate * channels * 2, 28); file.writeUInt16LE(channels * 2, 32); file.writeUInt16LE(16, 34);
  file.write('data', 36); file.writeUInt32LE(sound.length * 2, 40);
  for (let i = 0; i < sound.length; i++) file.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sound[i])) * 32767), 44 + i * 2);
  return file;
}
