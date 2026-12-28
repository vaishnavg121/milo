import { cpus } from 'node:os';
import type { UtilityProcess } from 'electron';
import type { VoiceModel } from '../voice/model';
import type { MusicJob } from './musicProcess';
import { Worker } from './worker';

/** Left and right take turns. */
export type Played = { samples: Float32Array; rate: number };

/** Music on this computer, on its processor. The graphics card stays free. */
export class Music {
  private worker: Worker<MusicJob, Played & { last?: boolean }>;
  /** `test` stands in for the model. */
  constructor(readonly model: VoiceModel, fork: () => UtilityProcess, private test?: (seconds: number) => Played) {
    this.worker = new Worker(fork, { failed: (why) => `The music model failed: ${why}`, gone: 'The music model stopped working. The computer may have too little free memory.', slow: 'This took too long. Ask for shorter music.' }, 30_000, 20 * 60_000);
  }
  async play(prompt: string, seconds: number, signal: AbortSignal): Promise<Played> {
    if (!this.model.ready) throw Error('The music model is not on this computer.');
    if (this.test) return this.test(seconds);
    return this.worker.run({ folder: this.model.folder, threads: Math.max(2, Math.min(8, Math.floor(cpus().length / 2))), prompt, seconds }, signal);
  }
  close() {
    this.worker.close();
  }
  async remove() {
    this.close();
    await this.model.remove();
  }
}
