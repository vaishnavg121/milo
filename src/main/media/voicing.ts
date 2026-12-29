/** What Milo does with a voice besides the words: deeper or higher, louder or softer, and the sounds between the words. */

export type Voicing = { pitch: number; volume: number };
const held = (value: unknown, least: number, most: number) => Math.min(most, Math.max(least, Number(value) || 0));
/** Beyond this a voice no longer sounds like a person. */
export const MOST_PITCH = 6;
export const voicing = (args: Record<string, unknown>): Voicing => ({ pitch: held(args.pitch, -MOST_PITCH, MOST_PITCH), volume: held(args.volume, -20, 12) });
const factor = (pitch: number) => 2 ** (pitch / 12);

/** The model speaks this much slower or faster, so that the text takes as long as asked once the pitch is changed. */
export const speedFor = (speed: number, { pitch }: Voicing, least: number, most: number) => Math.min(most, Math.max(least, speed / factor(pitch)));

/** Plays the sound faster or slower, which makes it higher or deeper, without the hiss of plain skipping. */
function replay(sound: Float32Array, by: number): Float32Array {
  const out = new Float32Array(Math.floor(sound.length / by));
  const cut = Math.min(1, 1 / by), reach = 12 / cut;
  for (let i = 0; i < out.length; i++) {
    const at = i * by;
    let sum = 0, weight = 0;
    for (let j = Math.max(0, Math.ceil(at - reach)), end = Math.min(sound.length - 1, Math.floor(at + reach)); j <= end; j++) {
      const x = (j - at) * cut;
      const w = (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * (0.5 + 0.5 * Math.cos((Math.PI * (j - at)) / reach));
      sum += sound[j] * w;
      weight += w;
    }
    out[i] = weight ? sum / weight : 0;
  }
  return out;
}
export function voiced(sound: Float32Array, { pitch, volume }: Voicing): Float32Array {
  const out = pitch ? replay(sound, factor(pitch)) : sound;
  if (!volume) return out;
  const by = 10 ** (volume / 20);
  // Loud parts are pressed together instead of cut off, which would crackle.
  return out.map((s) => { const x = s * by, size = Math.abs(x); return size <= 0.7 ? x : Math.sign(x) * (0.7 + 0.28 * Math.tanh((size - 0.7) / 0.28)); });
}

/** Sounds that the second speech model makes between words. It reads every other mark aloud, so those are taken out. */
export const ASIDES = ['laugh', 'sigh', 'breath'];
const MARK = /<\/?([a-z][a-z _-]{0,30})\s*\/?>/gi;
/** `with`: this voice can make them. */
export function asides(text: string, able: boolean): { text: string; has: boolean; left: string[] } {
  let has = false;
  const left = new Set<string>();
  const said = text.replace(MARK, (all, name: string) => {
    const known = !all.startsWith('</') && ASIDES.find((a) => a === name.toLowerCase());
    if (known) has = true;
    if (known && able) return ` <${known}> `;
    left.add(name.toLowerCase());
    return ' ';
  }).replace(/\s+/g, ' ').trim();
  return { text: said, has, left: [...left] };
}
