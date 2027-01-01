import { EAR, joined, levels, loud, pieces, type Span, type Word } from '../cuts/listen';
import { hear } from '../cuts/probe';

export type Ear = { ready: () => boolean; words: (sound: { samples: Float32Array; rate: number }) => Promise<Word[]> };
/** What is said in a file and when, and where something is heard at all. `step` hears how far it is, from 0 to 1. */
export async function listened(program: string, file: string, seconds: number, ear: Ear, signal: AbortSignal, step: (part: number) => void = () => {}): Promise<{ spans: Span[]; words: Word[] }> {
  const samples = await hear(program, file, seconds, signal);
  const level = levels(samples), spans = loud(level);
  let words: Word[] = [];
  if (!ear.ready()) return { spans, words };
  const some = pieces(spans, samples.length / EAR, 12, level);
  for (const [k, p] of some.entries()) {
    signal.throwIfAborted();
    step(k / some.length);
    const at = Math.round(p.from * EAR);
    const said = await ear.words({ samples: samples.slice(at, Math.round(p.to * EAR)), rate: EAR });
    words = joined(words, said.filter((w) => w.text.trim()).map((w) => ({ text: w.text.trim(), at: Math.round((w.at + p.from) * 1000) / 1000 })));
  }
  return { spans, words };
}
