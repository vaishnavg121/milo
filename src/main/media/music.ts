import { cpus } from 'node:os';
import type { UtilityProcess } from 'electron';
import type { VoiceModel } from '../voice/model';
import type { MusicJob } from './musicProcess';
import { strike } from './score';
import { Worker } from './worker';

/** Left and right take turns. */
export type Played = { samples: Float32Array; rate: number };

/** Music, or sound effects, on this computer, on its processor. The graphics card stays free. */
export class Music {
  private worker: Worker<MusicJob, Played & { last?: boolean }>;
  /** `test` stands in for the model. */
  constructor(readonly model: VoiceModel, fork: () => UtilityProcess, private test?: (seconds: number) => Played, private what = { noun: 'music', shorter: 'shorter music', before: '', strikes: false }) {
    this.worker = new Worker(fork, { failed: (why) => `The ${what.noun} model failed: ${why}`, gone: `The ${what.noun} model stopped working. The computer may have too little free memory.`, slow: `This took too long. Ask for ${what.shorter}.` }, 30_000, 20 * 60_000);
  }
  async play(prompt: string, seconds: number, signal: AbortSignal): Promise<Played> {
    if (!this.model.ready) throw Error(`The ${this.what.noun} model is not on this computer.`);
    if (this.what.strikes) {
      // It knows only whole seconds: anything between them becomes noise, and so does less than one.
      const made = await this.make(prompt, Math.max(2, Math.ceil(seconds)), signal);
      return { samples: strike(made.samples, made.rate, seconds), rate: made.rate };
    }
    return this.make(prompt, seconds, signal);
  }
  private async make(prompt: string, seconds: number, signal: AbortSignal): Promise<Played> {
    if (this.test) return this.test(seconds);
    return this.worker.run({ folder: this.model.folder, threads: Math.max(2, Math.min(8, Math.floor(cpus().length / 2))), prompt: this.what.before + prompt, seconds }, signal);
  }
  close() {
    this.worker.close();
  }
  async remove() {
    this.close();
    await this.model.remove();
  }
}
/** What the model for sound effects needs in front of each description, as its makers say. */
export const EFFECTS = { noun: 'sound effect', shorter: 'a shorter one', before: 'TrackType: SFX. ', strikes: true };
