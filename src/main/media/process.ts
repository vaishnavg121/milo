/** Turns text into speech in a process of its own, so that Milo's window never waits for it. */
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ready } from './words';

export type SpeechJob = { folder: string; threads: number; text: string; speaker: number; speed: number; british: boolean };
export type TongueJob = { folder: string; threads: number; text: string; speaker: number; speed: number; language: string };
export type SpeechAnswer = { samples: Float32Array; rate: number; guessed: string[]; /** This process ends now: the next text needs a new one. */ last?: boolean } | { error: string };
type Model = { generate: (o: object) => { samples: Float32Array; sampleRate: number } };

const list = (british: boolean) => (british ? 'lexicon-gb-en.txt' : 'lexicon-us-en.txt');
const lists = new Map<boolean, Map<string, string>>();
function known(folder: string, british: boolean) {
  let words = lists.get(british);
  if (!words) {
    words = new Map();
    for (const line of readFileSync(join(folder, list(british)), 'utf8').split('\n')) {
      const at = line.indexOf(' ');
      if (at > 0 && !words.has(line.slice(0, at))) words.set(line.slice(0, at), line.slice(at + 1).trim());
    }
    lists.set(british, words);
  }
  return words;
}

let open: { british: boolean; extra: Map<string, string>; model: Model } | null = null;
let opened = 0;
function modelFor(job: SpeechJob, extra: Map<string, string>) {
  // The model reads its word list only when it is opened.
  if (open?.british === job.british && [...extra].every(([w, s]) => open!.extra.get(w) === s)) return open.model;
  const all = new Map([...(open?.british === job.british ? open.extra : []), ...extra]);
  open = null;
  const { OfflineTts } = createRequire(import.meta.url)('sherpa-onnx-node');
  const file = (name: string) => join(job.folder, name);
  const more = join(tmpdir(), `milo-words-${process.pid}.txt`);
  writeFileSync(more, [...all].map(([w, s]) => `${w} ${s}\n`).join(''));
  try {
    const model: Model = new OfflineTts({
      model: { kokoro: { model: file('model.int8.onnx'), voices: file('voices.bin'), tokens: file('tokens.txt'), lexicon: `${more},${file(list(job.british))}` }, numThreads: job.threads, provider: 'cpu', debug: false },
      maxNumSentences: 1,
    });
    open = { british: job.british, extra: all, model };
    opened++;
    return model;
  } finally {
    rmSync(more, { force: true });
  }
}
type Tongue = { generate: (o: object) => { samples: Float32Array; sampleRate: number } };
let tongue: Tongue | null = null;
/** Other languages. The model reads the text itself, without word lists. */
function speak(job: TongueJob): SpeechAnswer {
  const { OfflineTts, GenerationConfig } = createRequire(import.meta.url)('sherpa-onnx-node');
  const file = (name: string) => join(job.folder, name);
  tongue ||= new OfflineTts({
    model: { supertonic: { durationPredictor: file('duration_predictor.int8.onnx'), textEncoder: file('text_encoder.int8.onnx'), vectorEstimator: file('vector_estimator.int8.onnx'), vocoder: file('vocoder.int8.onnx'), ttsJson: file('tts.json'), unicodeIndexer: file('unicode_indexer.bin'), voiceStyle: file('voice.bin') }, numThreads: job.threads, provider: 'cpu', debug: false },
    maxNumSentences: 1,
  }) as Tongue;
  const { samples, sampleRate } = tongue.generate({ text: job.text, enableExternalBuffer: false, generationConfig: new GenerationConfig({ sid: job.speaker, speed: job.speed, numSteps: 8, extra: { lang: job.language } }) });
  return { samples: samples || new Float32Array(), rate: sampleRate || 44_100, guessed: [] };
}
process.parentPort.on('message', ({ data: job }: { data: SpeechJob | TongueJob }) => {
  let answer: SpeechAnswer;
  try {
    if ('language' in job) return process.parentPort.postMessage(speak(job));
    const { text, extra, guessed } = ready(job.text, known(job.folder, job.british), job.british);
    const { samples, sampleRate } = text ? modelFor(job, extra).generate({ text, sid: job.speaker, speed: job.speed, enableExternalBuffer: false }) : { samples: new Float32Array(), sampleRate: 24_000 };
    // Each opened model stays in memory until this process ends.
    answer = { samples, rate: sampleRate, guessed, last: opened >= 4 };
  } catch (e) {
    answer = { error: (e as Error).message || 'unknown' };
  }
  process.parentPort.postMessage(answer);
  if (opened >= 4) setTimeout(() => process.exit(0), 200);
});
