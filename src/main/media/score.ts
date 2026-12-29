/** The parts of making music that need no model: from words to numbers, how much noise each step takes away, and the end. */

export const MUSIC_RATE = 44_100;
const PER_LATENT = 4096;
/** How long the model's inner picture of the music is. It gets six seconds more than asked for, as it was trained. */
export const latents = (seconds: number) => Math.ceil(((seconds + 6) * MUSIC_RATE) / (PER_LATENT * 2)) * 2;
/** From pure noise (1) to music (0), in even steps of loudness between the two. */
export function schedule(steps: number) {
  return Float32Array.from({ length: steps + 1 }, (_v, i) => (i === 0 ? 1 : i === steps ? 0 : 1 / (1 + Math.exp(2 - (1 - i / steps) * 8.2))));
}

type Tokenizer = { model: { vocab: Record<string, number>; merges: [string, string][] } };
/** Gemma's word pieces: the pair that comes first in its list is joined first, over the whole text. */
export function reader({ model: { vocab, merges } }: Tokenizer) {
  const ranks = new Map(merges.map(([a, b], i) => [`${a}\0${b}`, i]));
  return (text: string): number[] => {
    const parts = [...text.replaceAll(' ', '▁')].flatMap((c) => (Object.hasOwn(vocab, c) ? [c] : [...Buffer.from(c)].map((b) => `<0x${b.toString(16).toUpperCase().padStart(2, '0')}>`)));
    for (;;) {
      let best = Infinity;
      let at = -1;
      for (let i = 0; i + 1 < parts.length; i++) {
        const rank = ranks.get(`${parts[i]}\0${parts[i + 1]}`) ?? Infinity;
        if (rank < best) [best, at] = [rank, i];
      }
      if (at < 0) break;
      parts.splice(at, 2, parts[at] + parts[at + 1]);
    }
    return parts.map((p) => vocab[p] ?? vocab['<unk>'] ?? 3);
  };
}

/** Left and right take turns, cut to the wanted length, softly ended, and never louder than possible. */
export function finish(sound: Float32Array, seconds: number): Float32Array {
  const whole = sound.length / 2;
  const count = Math.min(whole, Math.round(seconds * MUSIC_RATE));
  const fade = Math.min(count, Math.round(Math.min(2, seconds / 8) * MUSIC_RATE));
  let peak = 0;
  for (let i = 0; i < count; i++) peak = Math.max(peak, Math.abs(sound[i]), Math.abs(sound[whole + i]));
  if (!Number.isFinite(peak) || peak < 1e-4) throw Error('the model made only silence');
  const level = peak > 0.95 ? 0.95 / peak : 1;
  const out = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const loud = level * Math.min(1, (count - i) / fade);
    out[i * 2] = sound[i] * loud;
    out[i * 2 + 1] = sound[whole + i] * loud;
  }
  return out;
}

/** A sound effect begins when it is heard, so that a game does not wait for it, and is no longer than asked for. */
export function strike(sound: Float32Array, rate: number, seconds: number): Float32Array {
  let peak = 0;
  for (const v of sound) peak = Math.max(peak, Math.abs(v));
  const first = Math.max(0, Math.floor(sound.findIndex((v) => Math.abs(v) >= peak * 0.03) / 2) - Math.round(rate * 0.01));
  const count = Math.min(sound.length / 2 - first, Math.round(seconds * rate));
  const out = sound.slice(first * 2, (first + count) * 2);
  const soft = Math.max(1, Math.min(count, Math.round(rate * Math.min(0.1, seconds / 8))));
  for (let i = count - soft; i < count; i++) for (const side of [0, 1]) out[i * 2 + side] *= (count - i) / soft;
  return out;
}
