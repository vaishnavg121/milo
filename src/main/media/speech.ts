import { cpus } from 'node:os';
import type { UtilityProcess } from 'electron';
import { VOICES, type VoiceId } from '../../shared/media';
import type { ModelSource, VoiceModel } from '../voice/model';
import type { SpeechJob } from './process';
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
export type Spoken = { samples: Float32Array; rate: number; /** Words whose sound was only a guess. */ guessed?: string[] };
const REST_MS = 3 * 60_000;
const LIMIT_MS = 100_000;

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
    return this.worker.run({ folder: this.model.folder, threads: Math.max(2, Math.min(6, Math.floor(cpus().length / 2))), text, speaker: speaker.number, speed, british: speaker.number >= 20 }, signal);
  }
  close() {
    this.worker.close();
  }
  async remove() {
    this.close();
    await this.model.remove();
  }
}
