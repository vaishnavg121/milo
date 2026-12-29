import { cpus } from 'node:os';
import type { UtilityProcess } from 'electron';
import { VOICES, type LanguageId, type VoiceId } from '../../shared/media';
import type { ModelSource, VoiceModel } from '../voice/model';
import type { SpeechJob, TongueJob } from './process';
import { sayNumbers } from './words';
import { Worker } from './worker';

/**
 * Kokoro 82M v1.0 (Apache 2.0) as prepared by the sherpa-onnx project, with its English word lists. One fixed
 * revision, and every file is compared with its checksum.
 */
export const KOKORO: ModelSource = {
  base: 'https://huggingface.co/csukuangfj/kokoro-int8-multi-lang-v1_0/resolve/d384ef19c482b7ada4a247f3441a652c9c3a7c87/',
  files: [
    { name: 'tokens.txt', bytes: 687, sha256: '6ebb6bb288f20f3ae8d004d3c2ca27697da27c037d75e81a60e2a6a663f95425' },
    { name: 'lexicon-us-en.txt', bytes: 5956885, sha256: '7daaab53a181be9885b853a8582bf1838186317e5dadacbcef9c426d6fa0da14' },
    { name: 'lexicon-gb-en.txt', bytes: 6366635, sha256: 'c4cbb37316f62210dff52718a7afcaae24f50c032cc75ab47ae67b831d1049e7' },
    { name: 'voices.bin', bytes: 28200960, sha256: '1c5a5b983d3d50d8586d437a51f3faa2da7919ce76a013c081e65671a3447c29' },
    { name: 'model.int8.onnx', bytes: 114260535, sha256: '6bd8278f9da7ef00b4efba1478b05a8d284187dc3de441685ffe23e96c13ec61' },
  ],
};
/** Supertonic 3 (OpenRAIL-M) as prepared by the sherpa-onnx project: 31 languages, ten voices. */
export const SUPERTONIC: ModelSource = {
  base: 'https://huggingface.co/csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/resolve/cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4/',
  files: [
    { name: 'tts.json', bytes: 8253, sha256: '42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09' },
    { name: 'unicode_indexer.bin', bytes: 262144, sha256: '8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30' },
    { name: 'voice.bin', bytes: 517168, sha256: '67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8' },
    { name: 'duration_predictor.int8.onnx', bytes: 3700147, sha256: 'c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db' },
    { name: 'text_encoder.int8.onnx', bytes: 36416150, sha256: 'c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff' },
    { name: 'vocoder.int8.onnx', bytes: 25991073, sha256: 'e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152' },
    { name: 'vector_estimator.int8.onnx', bytes: 78400833, sha256: '20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd' },
  ],
};
/** Which of its ten voices comes closest: 0 to 4 are women, 5 to 9 are men, measured by how high they speak. */
const TONGUES: Record<VoiceId, number> = { heart: 2, bella: 1, nicole: 4, michael: 7, fenrir: 9, emma: 3, george: 8 };
export type Spoken = { samples: Float32Array; rate: number; /** Words whose sound was only a guess. */ guessed?: string[] };
const REST_MS = 3 * 60_000;
const LIMIT_MS = 100_000;

const threads = () => Math.max(2, Math.min(6, Math.floor(cpus().length / 2)));

/** The speaking voice. */
export class Speech {
  private worker: Worker<SpeechJob, Spoken & { last?: boolean }>;
  /** `test` stands in for the model. */
  constructor(readonly model: VoiceModel, fork: () => UtilityProcess, private test?: (text: string) => Spoken) {
    this.worker = new Worker(fork, { failed: (why) => `The speech model failed: ${why}`, gone: 'The speech model stopped working. Try again.', slow: 'This took too long. Use a shorter text.' }, REST_MS, LIMIT_MS);
  }

  async say(text: string, voice: VoiceId, speed: number, signal: AbortSignal): Promise<Spoken> {
    if (!this.model.ready) throw Error('The speech model is not on this computer.');
    if (this.test) return this.test(text);
    const speaker = VOICES.find((v) => v.id === voice)!;
    return this.worker.run({ folder: this.model.folder, threads: threads(), text, speaker: speaker.number, speed, british: speaker.number >= 20 }, signal);
  }
  close() {
    this.worker.close();
  }
  async remove() {
    this.close();
    await this.model.remove();
  }
}

/** The voice for every other language, and for English when the first one is not here. */
export class Tongues {
  private worker: Worker<TongueJob, Spoken & { last?: boolean }>;
  /** `test` stands in for the model. */
  constructor(readonly model: VoiceModel, fork: () => UtilityProcess, private test?: (text: string, language: LanguageId) => Spoken) {
    this.worker = new Worker(fork, { failed: (why) => `The speech model failed: ${why}`, gone: 'The speech model stopped working. Try again.', slow: 'This took too long. Use a shorter text.' }, REST_MS, LIMIT_MS);
  }
  async say(text: string, language: LanguageId, voice: VoiceId, speed: number, signal: AbortSignal): Promise<Spoken> {
    if (!this.model.ready) throw Error('The model for other languages is not on this computer.');
    // It stumbles over amounts of money. English ones can be written out here.
    const said = language === 'en' ? sayNumbers(text) : text;
    if (this.test) return this.test(said, language);
    return this.worker.run({ folder: this.model.folder, threads: threads(), text: said, speaker: TONGUES[voice], speed, language }, signal);
  }
  close() {
    this.worker.close();
  }
  async remove() {
    this.close();
    await this.model.remove();
  }
}
