import { VIDEO_CUES } from '../../shared/videos';
import { nearest, type Band, type Drum, type Player } from './band';
/**
 * Quiet music and small sounds that Milo puts together by himself: the score and the effects are worked out here, the notes are
 * recordings of real instruments (band.ts). No model, no download and nobody else's rights. The same wish gives the same sound every time.
 */
export const RATE = 44_100;
export const TUNES = ['calm', 'bright', 'steady', 'warm', 'battle'] as const;
export type Tune = (typeof TUNES)[number];
export const CUES = VIDEO_CUES;
export type Cue = (typeof CUES)[number];

type Hit = [at: number, loud: number];
type Score = {
  beat: number;
  /** Half tones above A2, one chord a bar. */ chords: number[][];
  /** Four bars of melody: beat in the bar, half tone above A2, length in beats. */ lead: [number, number, number][][];
  singer: Player; /** An octave more for the melody. */ up: number;
  /** Broken chords: which note of the chord on which beat. */ run: Player; steps: [at: number, note: number][];
  bed: Player; bass: [at: number, step: number, long: number][];
  drums: Partial<Record<Drum, Hit[]>>;
  /** The drums sound this much lower: below 0.7 they are as large as those of a temple. */ low?: number;
};
const SCORES: Record<Tune, Score> = {
  bright: {
    beat: 112, chords: [[3, 7, 10, 14], [10, 14, 17, 21], [0, 3, 7, 10], [8, 12, 15, 19]],
    lead: [[[0, 14, 0.5], [0.5, 19, 0.5], [1.5, 22, 1], [3, 19, 0.5]], [[0, 17, 1], [1.5, 14, 0.5], [2, 17, 1.5]], [[0, 15, 0.5], [0.5, 19, 0.5], [1.5, 22, 1], [3, 24, 0.5]], [[0, 22, 1], [1.5, 19, 0.5], [2, 15, 1.5]]],
    singer: 'marimba', up: 12, run: 'guitar', steps: [[0, 0], [0.5, 2], [1, 1], [1.5, 3], [2, 2], [2.5, 1], [3, 3], [3.5, 2]], bed: 'strings', bass: [[0, 0, 0.9], [1.5, 0, 0.4], [2, 7, 0.9], [3.5, 12, 0.4]],
    drums: { kick: [[0, 0.8], [2, 0.7], [2.5, 0.4]], clap: [[1, 0.3], [3, 0.34]], shaker: [[0, 0.13], [0.5, 0.2], [1, 0.12], [1.5, 0.2], [2, 0.13], [2.5, 0.2], [3, 0.12], [3.5, 0.22]] },
  },
  steady: {
    beat: 100, chords: [[0, 7, 10, 15], [8, 12, 15, 19], [3, 7, 10, 14], [10, 14, 17, 22]],
    lead: [[[0, 19, 1], [1.5, 22, 0.5], [2.5, 19, 1]], [[0, 24, 1.5], [2.5, 22, 1]], [[0, 22, 1], [1.5, 19, 0.5], [2.5, 14, 1]], [[0, 17, 2.5]]],
    singer: 'celesta', up: 12, run: 'keys', steps: [[0, 0], [0.75, 2], [1.5, 1], [2.25, 3], [3, 2], [3.5, 1]], bed: 'pad', bass: [[0, 0, 0.7], [0.75, 0, 0.2], [1.5, 0, 0.45], [2.5, 0, 0.45], [3.25, 12, 0.4]],
    drums: { kick: [[0, 0.85], [1, 0.55], [2, 0.8], [3, 0.55]], hat: [[0.5, 0.5], [1.5, 0.6], [2.5, 0.5], [3.5, 0.65]], rim: [[1, 0.25], [3, 0.3]], shaker: [[0.25, 0.08], [0.75, 0.12], [1.25, 0.08], [1.75, 0.12], [2.25, 0.08], [2.75, 0.12], [3.25, 0.08], [3.75, 0.12]] },
  },
  calm: {
    beat: 76, chords: [[3, 10, 14, 19], [8, 12, 15, 22], [0, 7, 10, 15], [10, 14, 17, 21]],
    lead: [[[0, 22, 2], [2.5, 19, 1.5]], [[0, 20, 3]], [[0, 19, 2], [2.5, 15, 1.5]], [[0, 17, 3]]],
    singer: 'bells', up: 0, run: 'piano', steps: [[0, 0], [1, 2], [1.5, 1], [2, 3], [3, 2]], bed: 'strings', bass: [[0, 0, 3]],
    drums: { shaker: [[0.5, 0.05], [1.5, 0.07], [2.5, 0.05], [3.5, 0.07]] },
  },
  warm: {
    beat: 88, chords: [[5, 9, 12, 16], [2, 5, 9, 12], [10, 14, 17, 21], [0, 4, 7, 10]],
    lead: [[[0, 21, 1], [1.5, 19, 0.5], [2, 16, 2]], [[0, 17, 1], [1.5, 19, 0.5], [2, 21, 2]], [[0, 24, 1], [1.5, 22, 0.5], [2, 21, 2]], [[0, 19, 1.5], [2, 16, 2]]],
    singer: 'bells', up: 0, run: 'keys', steps: [[0, 1], [0.5, 2], [1.5, 3], [2, 2], [3, 1], [3.5, 3]], bed: 'strings', bass: [[0, 0, 1.4], [2, 0, 0.9], [3.5, 7, 0.4]],
    drums: { kick: [[0, 0.5], [2.5, 0.35]], rim: [[1, 0.2], [3, 0.24]], shaker: [[0.5, 0.09], [1.5, 0.12], [2.5, 0.09], [3.5, 0.13]] },
  },
  battle: {
    beat: 126, chords: [[5, 12, 17, 20], [1, 8, 13, 17], [3, 10, 15, 19], [0, 7, 12, 16]],
    lead: [[[0, 17, 1.5], [1.5, 20, 0.5], [2, 24, 2]], [[0, 25, 1], [1, 24, 0.5], [1.5, 20, 2.5]], [[0, 22, 1.5], [1.5, 24, 0.5], [2, 19, 2]], [[0, 16, 1], [1, 19, 1], [2, 16, 2]]],
    singer: 'flute', up: 12, run: 'strings', steps: [[0, 0], [0.5, 0], [1, 1], [1.5, 0], [2, 0], [2.5, 2], [3, 1], [3.5, 0]], bed: 'strings', bass: [[0, 0, 0.45], [0.5, 0, 0.4], [1.5, 0, 0.45], [2, 0, 0.45], [3, 0, 0.45], [3.5, 7, 0.4]],
    drums: { kick: [[0, 1.5], [0.75, 0.7], [1.5, 1.1], [2, 0.8], [2.75, 0.7], [3, 1.3], [3.5, 0.8]], snare: [[0, 0.12], [1.5, 0.1], [3, 0.12]], rim: [[1, 0.2], [2.5, 0.2]], shaker: [[0.5, 0.1], [1.5, 0.12], [2.5, 0.1], [3.5, 0.14]] }, low: 0.58,
  },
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

/** A small room: some short echoes that lose their edge. What comes in stays, the room is added. */
function room(sound: Sound, wet: number) {
  const LONG = [1557, 1617, 1491, 1422];
  const all = LONG.map((n, i) => [new Float32Array(n + 23 * i), new Float32Array(n + 31 * i + 37)]);
  const low = all.map(() => [0, 0]);
  for (let i = 0; i < sound.length; i += 2) {
    const into = (sound[i] + sound[i + 1]) * 0.5;
    for (let ch = 0; ch < 2; ch++) {
      let back = 0;
      for (let k = 0; k < all.length; k++) {
        const line = all[k][ch];
        const at = (i / 2) % line.length;
        const old = line[at];
        back += old;
        low[k][ch] += (old - low[k][ch]) * 0.45;
        line[at] = into + low[k][ch] * 0.78;
      }
      sound[i + ch] += back * 0.25 * wet;
    }
  }
}
/** The end fades, and the start does not click. */
function edges(out: Sound, fade: number) {
  const count = out.length / 2;
  const end = Math.min(fade * RATE, count / 3);
  for (let i = 0; i < count; i++) {
    const loud = Math.min(1, i / (0.02 * RATE), (count - 1 - i) / end);
    out[i * 2] *= loud;
    out[i * 2 + 1] *= loud;
  }
}

/** Music of exactly this length: it begins small, grows, and closes with a chord that rings out. */
export function tune(which: Tune, seconds: number, band: Band): Sound {
  const { beat, chords, lead, singer, up, run, steps, bed, bass, drums, low = 1 } = SCORES[which];
  const out = new Float32Array(Math.ceil(seconds * RATE) * 2);
  const { places, sound } = band;
  const random = noise(23);
  const slot = places.seconds * RATE;
  /** `long`: when the note is let go. `side`: -1 left to 1 right. */
  const play = (place: number, speed: number, at: number, long: number, loud: number, side: number, rise = 0) => {
    const first = Math.round((at + random() * 0.005) * RATE);
    const from = Math.round(place * slot);
    const v = loud * (1 + random() * 0.08);
    const most = Math.min((slot - 2) / speed, (long + 0.25) * RATE);
    const go = long * RATE;
    for (let i = Math.max(0, -first); i < most; i++) {
      const k = (first + i) * 2;
      if (k + 1 >= out.length) return;
      const p = i * speed;
      const n = Math.floor(p);
      const s = sound[from + n] + (sound[from + n + 1] - sound[from + n]) * (p - n);
      const e = v * (rise ? Math.min(1, i / (rise * RATE)) : 1) * (i > go ? Math.max(0, 1 - (i - go) / (0.25 * RATE)) : 1);
      out[k] += s * e * (1 - Math.max(0, side));
      out[k + 1] += s * e * (1 + Math.min(0, side));
    }
  };
  const note = (player: Player, half: number, at: number, long: number, loud: number, side = 0, rise = 0) => {
    const { place, speed } = nearest(places, player, 45 + half);
    play(place, speed, at, long, loud, side, rise);
  };
  const hit = (drum: Drum, at: number, loud: number, side = 0) => play(places.drums[drum], drum === 'kick' || drum === 'snare' ? low : 1, at, low < 1 ? 1.6 : 0.5, loud, side);
  // The bars are made a little longer or shorter, so that the last chord comes where the video ends.
  const ring = Math.min(3.2, seconds * 0.35);
  const bars = Math.max(1, Math.round(((seconds - ring) * beat) / 240));
  const bar = Math.min(240 / beat * 1.15, (seconds - ring) / bars);
  const b = bar / 4;
  for (let n = 0; n < bars; n++) {
    const at = n * bar;
    const chord = chords[n % 4];
    // Four bars grow, then every second group of four is fuller.
    const grow = Math.min(1, (n + 2) / 5);
    const full = n >= 4 && n % 8 >= 4;
    const last = n === bars - 1;
    for (const [i, half] of chord.entries()) note(bed, half + (half < 5 ? 24 : 12), at, bar, 0.16 * grow, i % 2 ? 0.45 : -0.45, 0.35);
    if (n || bars < 5) for (const [s, step, long] of bass) note('bass', chord[0] - (chord[0] > 5 ? 12 : 0) + step, at + s * b, long * b, 0.55 * grow, 0);
    for (const [i, [s, k]] of steps.entries()) note(run, chord[k] + 12, at + s * b, b * 1.4, (i ? 0.42 : 0.55) * grow, i % 2 ? 0.3 : -0.3);
    if (full) for (const [i, half] of chord.slice(1).entries()) note('pad', half + 12, at, bar, 0.12, i % 2 ? 0.7 : -0.7, 0.3);
    // The melody comes in after two bars and rests in every fourth group of two, so that a voice has room.
    if (n >= 2 && n % 8 < 6) for (const [s, half, long] of lead[n % 4]) note(singer, half + 12 + up, at + s * b, long * b + 0.5, full ? 0.5 : 0.42, 0.15);
    if (n >= (bars < 5 ? 1 : 2)) for (const [drum, hits] of Object.entries(drums) as [Drum, Hit[]][]) for (const [s, loud] of hits) if (!last || s < 3) hit(drum, at + s * b, loud * 0.8, drum === 'shaker' ? 0.4 : drum === 'hat' ? -0.3 : 0);
    if (n === 4 && bars > 7 && drums.kick) hit('crash', at, 0.16, 0.2);
  }
  const close = bars * bar;
  const home = chords[0];
  for (const [i, half] of home.entries()) {
    note(bed, half + (half < 5 ? 24 : 12), close, ring, 0.17, i % 2 ? 0.45 : -0.45, 0.1);
    note(run, half + 12, close + i * 0.06, ring, 0.5, i % 2 ? 0.3 : -0.3);
  }
  note('bass', home[0], close, ring, 0.55);
  note(singer, home[2] + 24, close + 0.3, ring, 0.35, 0.15);
  room(out, which === 'calm' || which === 'battle' ? 0.34 : 0.2);
  let most = 0;
  for (const v of out) most = Math.max(most, Math.abs(v));
  const even = most ? 0.8 / most : 1;
  for (let i = 0; i < out.length; i++) out[i] *= even;
  edges(out, Math.min(2, seconds / 4));
  return out;
}

/** Noise through a narrow door whose place moves from `low` to `high` (in Hz). */
function wind(long: number, low: number, high: number, narrow: number, seed: number) {
  const hiss = noise(seed);
  const out = new Float32Array(Math.round(long * RATE));
  let a = 0;
  let b = 0;
  let most = 1e-6;
  for (let i = 0; i < out.length; i++) {
    const g = 2 * Math.sin((Math.PI * Math.min(7000, low * (high / low) ** (i / out.length))) / RATE);
    a += g * b;
    b += g * (hiss() - a - b / narrow);
    out[i] = b;
    most = Math.max(most, Math.abs(b));
  }
  return (t: number) => (out[Math.round(t * RATE)] || 0) / most;
}
const drop = (hz: number, loud: number, up = 1.7, long = 0.09) => (t: number) => Math.sin((2 * Math.PI * hz * long * (up ** (t / long) - 1)) / Math.log(up)) * loud * Math.exp((-t * 3) / long) * Math.min(1, t * 600);

const HIT: Record<Cue, (to: Sound, at: number, loud: number) => void> = {
  tap: (to, at, l) => (add(to, at, 0.08, 0, note(1250, 0.16 * l, 0.012)), add(to, at + 0.012, 0.09, 0, note(420, 0.2 * l, 0.018))),
  pop: (to, at, l) => add(to, at, 0.2, 0, drop(420, 0.34 * l, 2.4, 0.12)),
  tick: (to, at, l) => add(to, at, 0.04, 0, note(2100, 0.07 * l, 0.007)),
  whoosh(to, at, l) {
    const air = wind(0.7, 350, 2600, 1.6, 5);
    add(to, at, 0.7, 0, (t) => air(t) * 0.24 * l * Math.sin((Math.PI * t) / 0.7) ** 2);
  },
  chime: (to, at, l) => [1174.7, 1760, 2349.3].forEach((hz, i) => add(to, at + i * 0.07, 1.4, i * 0.3 - 0.3, (t) => (Math.sin(2 * Math.PI * hz * t) + 0.3 * Math.sin(2 * Math.PI * hz * 2.76 * t) * Math.exp(-t * 9)) * 0.08 * l * Math.min(1, t / 0.003) * Math.exp(-t * 4))),
  wrong: (to, at, l) => [15, 11].forEach((h, i) => add(to, at + i * 0.13, 0.3, 0, note(pitch(h), 0.14 * l, 0.08, hollow))),
  splash(to, at, l) {
    const chance = noise(31);
    const water = wind(0.7, 5200, 900, 0.8, 7);
    add(to, at, 0.35, 0, (t) => Math.sin(2 * Math.PI * (70 * t + 5.9 * (1 - Math.exp(-t * 22)))) * 0.3 * l * Math.exp(-t * 11));
    add(to, at, 0.7, 0, (t) => water(t) * 0.24 * l * Math.exp(-t * 6.5));
    for (let i = 0; i < 12; i++) add(to, at + 0.05 + (chance() + 1) * 0.3, 0.2, chance() * 0.4, drop(825 + chance() * 475, 0.07 * l));
  },
  bubbles(to, at, l) {
    const chance = noise(17);
    for (let i = 0; i < 14; i++) add(to, at + (chance() + 1) * 0.9, 0.2, chance() * 0.6, drop(600 + chance() * 300, 0.07 * l * (1.2 + chance()) * 0.6));
  },
  freeze(to, at, l) {
    const chance = noise(13);
    const air = wind(1.2, 2400, 6200, 3, 9);
    for (let i = 0; i < 46; i++) {
      const hz = 5100 + chance() * 2400;
      const quick = 77 + chance() * 32;
      const loud = 0.028 * l * (0.7 + chance() * 0.3);
      add(to, at + ((chance() + 1) / 2) ** 1.3 * 1.2, 0.12, chance() * 0.7, (t) => Math.sin(2 * Math.PI * hz * t) * loud * Math.min(1, t * 2000) * Math.exp(-t * quick));
    }
    add(to, at, 1.2, 0, (t) => air(t) * 0.05 * l * Math.sin((Math.PI * t) / 1.2));
  },
  thud: (to, at, l) => add(to, at, 0.4, 0, (t) => Math.sin(2 * Math.PI * (52 * t + 2.33 * (1 - Math.exp(-t * 30)))) * 0.42 * l * Math.min(1, t * 900) * Math.exp(-t * 9)),
  clink: (to, at, l) => [2637, 3951, 5588].forEach((hz, i) => add(to, at, 0.5, i * 0.2 - 0.2, (t) => Math.sin(2 * Math.PI * hz * t) * 0.05 * l * Math.min(1, t * 1500) * Math.exp(-t * 14))),
};
/** Small sounds at their places in a video of this length, in the same small room. */
export function sounds(cues: { cue: Cue; at: number; loud?: number }[], seconds: number): Sound {
  const out = new Float32Array(Math.ceil(seconds * RATE) * 2);
  for (const c of cues) HIT[c.cue](out, c.at, c.loud ?? 1);
  room(out, 0.16);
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
