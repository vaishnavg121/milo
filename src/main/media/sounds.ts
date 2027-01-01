/** Small sounds for buttons, messages and games, made by calculation: no model, no download, no license. */
export const SOUND_RATE = 44_100;

type Tone = { at: number; long: number; from: number; to?: number; wave?: 'sine' | 'square' | 'triangle' | 'saw'; loud?: number; /** How fast it fades: higher is shorter. */ fade?: number; /** Noise instead of a tone, through a filter that moves between these. */ noise?: boolean };
const note = (at: number, from: number, long = 0.22, more: Partial<Tone> = {}): Tone => ({ at, long, from, fade: 5, ...more });

export const SOUNDS = {
  click: [note(0, 1800, 0.03, { to: 900, fade: 6 })],
  tick: [note(0, 3200, 0.015, { fade: 5 })],
  pop: [note(0, 320, 0.09, { to: 900, fade: 4 })],
  toggle: [note(0, 700, 0.04), note(0.05, 1050, 0.05)],
  success: [note(0, 523.25), note(0.1, 659.25), note(0.2, 783.99, 0.4)],
  error: [note(0, 220, 0.18, { wave: 'triangle' }), note(0.16, 165, 0.35, { wave: 'triangle' })],
  notify: [note(0, 880, 0.3), note(0.12, 1174.66, 0.5)],
  whoosh: [{ at: 0, long: 0.45, from: 300, to: 3500, noise: true, fade: 2.5 }],
  swish: [{ at: 0, long: 0.34, from: 500, to: 2600, noise: true, fade: 1.2, loud: 0.8 }, { at: 0.16, long: 0.3, from: 2600, to: 500, noise: true, fade: 4, loud: 0.5 }],
  boom: [note(0, 88, 1.5, { to: 34, fade: 4 }), note(0, 176, 0.35, { to: 50, fade: 7, loud: 0.35 }), { at: 0, long: 0.5, from: 700, to: 70, noise: true, fade: 7, loud: 0.5 }],
  coin: [note(0, 987.77, 0.08, { wave: 'square', loud: 0.5 }), note(0.08, 1318.5, 0.4, { wave: 'square', loud: 0.5 })],
  jump: [note(0, 260, 0.22, { to: 780, wave: 'square', loud: 0.5, fade: 3 })],
  laser: [note(0, 1600, 0.22, { to: 180, wave: 'saw', loud: 0.5, fade: 3 })],
  hit: [{ at: 0, long: 0.16, from: 2400, to: 300, noise: true, fade: 6 }, note(0, 160, 0.14, { to: 60 })],
  explosion: [{ at: 0, long: 1.1, from: 1800, to: 90, noise: true, fade: 4 }, note(0, 90, 0.6, { to: 35 })],
  powerup: [0, 1, 2, 3, 4, 5].map((n) => note(n * 0.06, 392 * 2 ** ((n * 4) / 12), 0.12, { wave: 'square', loud: 0.45 })),
  lose: [note(0, 392, 0.25, { wave: 'triangle' }), note(0.22, 330, 0.25, { wave: 'triangle' }), note(0.44, 262, 0.6, { wave: 'triangle' })],
  rain: [{ at: 0, long: 4, from: 5200, noise: true, fade: 0, loud: 0.35 }],
  wind: [{ at: 0, long: 4, from: 380, to: 620, noise: true, fade: 0, loud: 0.8 }],
} satisfies Record<string, Tone[]>;
export type SoundKind = keyof typeof SOUNDS;
export const SOUND_KINDS = Object.keys(SOUNDS) as SoundKind[];

const WAVES = {
  sine: (p: number) => Math.sin(2 * Math.PI * p),
  square: (p: number) => (p % 1 < 0.5 ? 0.6 : -0.6),
  triangle: (p: number) => 4 * Math.abs((p % 1) - 0.5) - 1,
  saw: (p: number) => (2 * (p % 1) - 1) * 0.6,
};
/** The same request gives the same sound, so a file does not change without a reason. */
const dice = (seed: number) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 31 - 1);

/** `pitch` moves it by half tones, `seconds` stretches or shortens the whole, `volume` goes from 0 to 1. */
export function makeSound(kind: SoundKind, { pitch = 0, seconds, volume = 0.7 }: { pitch?: number; seconds?: number; volume?: number } = {}): Float32Array {
  const tones: Tone[] = SOUNDS[kind];
  const usual = Math.max(...tones.map((t) => t.at + t.long));
  const stretch = (seconds || usual) / usual;
  const up = 2 ** (pitch / 12);
  const out = new Float32Array(Math.ceil(usual * stretch * SOUND_RATE) + 1);
  tones.forEach((t, i) => {
    const start = Math.floor(t.at * stretch * SOUND_RATE);
    const count = Math.floor(t.long * stretch * SOUND_RATE);
    const random = dice(i * 7919 + 17);
    const [rise, end] = [Math.min(count / 4, 0.004 * SOUND_RATE), Math.min(count / 4, (t.fade ? 0.01 : 0.3) * SOUND_RATE)];
    let phase = 0;
    let [low, lower] = [0, 0];
    for (let n = 0; n < count; n++) {
      const part = n / count;
      const pitchNow = t.from * ((t.to ?? t.from) / t.from) ** part * up;
      let value: number;
      if (t.noise) {
        const open = 1 - Math.exp((-2 * Math.PI * Math.min(pitchNow, SOUND_RATE / 3)) / SOUND_RATE);
        low += open * (random() - low);
        lower += open * (low - lower);
        // The narrower the filter, the less is left to hear.
        value = lower / Math.sqrt(open);
      } else value = WAVES[t.wave || 'sine']((phase += pitchNow / SOUND_RATE));
      const loud = (t.loud ?? 1) * Math.min(1, n / rise, (count - n) / end) * Math.exp(-(t.fade ?? 5) * part);
      if (start + n < out.length) out[start + n] += value * loud;
    }
  });
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const level = peak ? Math.min(1, Math.max(0, volume)) * 0.95 / peak : 0;
  return out.map((v) => v * level);
}

/** 16 bits. With two channels, left and right take turns. */
export function wav(samples: Float32Array, rate: number, channels = 1): Buffer {
  const out = Buffer.alloc(44 + samples.length * 2);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + samples.length * 2, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(channels, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * channels * 2, 28);
  out.writeUInt16LE(channels * 2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return out;
}
