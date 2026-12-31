/** Turns speech into text in a process of its own, so that Milo's window never waits for it. The sound stays in memory. */
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { VOICE_RATE } from '../../shared/voice';
import { Talk } from './talk';

export type VoiceJob =
  | { kind: 'open'; folder: string; threads: number; words?: string[] }
  | { kind: 'start'; id: string }
  | { kind: 'audio'; id: string; pcm: Uint8Array; cut: number }
  | { kind: 'stop'; id: string }
  /** Which word is spoken when, in a sound that is there already. */
  | { kind: 'times'; id: string; samples: Float32Array; rate: number };
export type VoiceAnswer = { kind: 'text'; id: string; text: string; cut: number; last: boolean } | { kind: 'ready' } | { kind: 'times'; id: string; words: { text: string; at: number }[] } | { kind: 'failed'; error: string };

const say = (answer: VoiceAnswer) => process.parentPort.postMessage(answer);
let recognize: ((samples: Float32Array) => string) | null = null;
let times: ((samples: Float32Array, rate: number) => { text: string; at: number }[]) | null = null;
let talk: Talk | null = null;
let id = '';
let timer: NodeJS.Timeout | null = null;

function open(job: Extract<VoiceJob, { kind: 'open' }>) {
  // Tests bring the words, one for each half second.
  if (job.words) {
    const words = job.words;
    recognize = (samples) => words.slice(0, Math.floor(samples.length / (VOICE_RATE / 2))).join(' ');
    return;
  }
  const { OfflineRecognizer } = createRequire(import.meta.url)('sherpa-onnx-node');
  const file = (name: string) => join(job.folder, name);
  const model = new OfflineRecognizer({
    modelConfig: {
      transducer: { encoder: file('encoder.int8.onnx'), decoder: file('decoder.int8.onnx'), joiner: file('joiner.int8.onnx') },
      tokens: file('tokens.txt'),
      modelType: 'nemo_transducer',
      numThreads: job.threads,
      provider: 'cpu',
    },
  });
  // A little silence at the end, or the last word can go missing.
  const rest = VOICE_RATE * 0.4;
  times = (samples, rate) => {
    const stream = model.createStream();
    stream.acceptWaveform({ sampleRate: rate, samples });
    model.decode(stream);
    const { tokens = [], timestamps = [] } = model.getResult(stream) as { tokens?: string[]; timestamps?: number[] };
    const words: { text: string; at: number }[] = [];
    // A token that begins with a space begins a word.
    tokens.forEach((t, i) => (/^[ ▁]/.test(t) || !words.length ? words.push({ text: t.replace(/^[ ▁]/, ''), at: timestamps[i] ?? 0 }) : (words.at(-1)!.text += t)));
    return words;
  };
  recognize = (samples) => {
    const stream = model.createStream();
    const whole = new Float32Array(samples.length + rest);
    whole.set(samples);
    // All at once: the recognizer ends the whole process when a stream gets a second piece.
    stream.acceptWaveform({ sampleRate: VOICE_RATE, samples: whole });
    model.decode(stream);
    return String(model.getResult(stream).text || '');
  };
}
function step(last = false) {
  if (!talk) return;
  const before = Date.now();
  say({ kind: 'text', id, ...talk.step(), last });
  // At most about half of the time is spent on reading.
  if (!last) timer = setTimeout(() => { timer = null; if (talk?.waiting) step(); }, Math.max(500, Date.now() - before));
}
const quiet = () => {
  if (timer) clearTimeout(timer);
  timer = null;
};
process.parentPort.on('message', ({ data: job }: { data: VoiceJob }) => {
  try {
    if (job.kind === 'open') {
      open(job);
      return say({ kind: 'ready' });
    }
    if (job.kind === 'start') {
      quiet();
      id = job.id;
      talk = new Talk((samples) => recognize!(samples));
      return;
    }
    if (job.kind === 'times') return say({ kind: 'times', id: job.id, words: times?.(job.samples, job.rate) || [] });
    if (job.id !== id || !talk) return;
    if (job.kind === 'audio') {
      talk.add(new Int16Array(job.pcm.slice().buffer), job.cut);
      timer ||= setTimeout(() => { timer = null; step(); }, 300);
      return;
    }
    quiet();
    step(true);
    talk = null;
  } catch (e) {
    say({ kind: 'failed', error: (e as Error).message || 'unknown' });
  }
});
