import { randomUUID } from 'node:crypto';
import { cpus } from 'node:os';
import type { UtilityProcess } from 'electron';
import type { VoiceText } from '../../shared/voice';
import type { VoiceModel } from './model';
import type { FarTalk, OnlineVoice } from './online';
import type { VoiceAnswer, VoiceJob } from './process';

/** The model takes about 900 MB of memory, so it is let go some time after the last use. */
const REST_MS = 5 * 60_000;
const LAST_WORDS_MS = 60_000;
const BROKEN = 'Voice typing stopped working. Click the microphone to try again.';

export class VoiceService {
  private child: UtilityProcess | null = null;
  private now: { id: string; heard: VoiceText; stopping: ((r: VoiceText | Error) => void) | null; error: string | null; /** An online service writes it down. */ far?: FarTalk } | null = null;
  private rest: NodeJS.Timeout | null = null;
  private ready = false;
  constructor(readonly model: VoiceModel, private fork: () => UtilityProcess, private words?: string[], private restMs = REST_MS, private online?: OnlineVoice) {}

  /** The microphone is only allowed while the user is speaking to Milo. */
  get listening() {
    return Boolean(this.now);
  }
  private letGo() {
    if (this.rest) clearTimeout(this.rest);
    this.rest = setTimeout(() => this.close(), this.restMs);
    this.rest.unref?.();
  }
  /** Loading takes some seconds, so it begins when the pointer comes to the microphone. */
  warm() {
    if (!this.model.ready || this.now || this.online?.use) return;
    this.open();
    this.letGo();
  }
  private open() {
    if (this.child) return this.child;
    this.ready = false;
    const child = (this.child = this.fork());
    child.on('message', (a: VoiceAnswer) => child === this.child && this.heard(a));
    child.on('exit', () => {
      if (child !== this.child) return;
      this.child = null;
      this.failed();
    });
    this.tell({ kind: 'open', folder: this.model.folder, threads: Math.max(2, Math.min(6, Math.floor(cpus().length / 2))), ...(this.words ? { words: this.words } : {}) });
    return child;
  }
  private tell(job: VoiceJob) {
    this.child?.postMessage(job);
  }
  private heard(a: VoiceAnswer) {
    if (a.kind === 'failed') {
      console.warn('Milo: voice typing failed.', a.error);
      this.close();
      return this.failed();
    }
    if (a.kind === 'ready') return void (this.ready = true);
    if (a.id !== this.now?.id) return;
    this.now.heard = { text: a.text, cut: a.cut };
    if (a.last) this.now.stopping?.(this.now.heard);
  }
  private failed() {
    if (!this.now) return;
    this.now.error = BROKEN;
    this.now.stopping?.(Error(BROKEN));
  }
  start() {
    const far = this.online?.use ? this.online.talk() : undefined;
    if (!far && !this.model.ready) throw Error('Download voice typing first.');
    if (this.rest) clearTimeout(this.rest);
    this.now?.stopping?.(this.now.heard);
    const id = randomUUID();
    this.now = { id, heard: { text: '', cut: 0 }, stopping: null, error: null, far };
    if (far) return id;
    this.open();
    this.tell({ kind: 'start', id });
    return id;
  }
  audio(id: string, pcm: Uint8Array, cut: number): VoiceText {
    if (this.now?.id !== id) throw Error('This recording has ended.');
    if (this.now.error) throw Error(this.now.error);
    const { far } = this.now;
    if (far) {
      far.add(new Int16Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength)), cut);
      // The words that are there already stay: the user hears about the rest when the recording ends.
      if (far.problem) throw Error(far.problem);
      return { ...far.result, ready: true };
    }
    this.tell({ kind: 'audio', id, pcm, cut });
    return { ...this.now.heard, ready: this.ready };
  }
  /** Reads what is left and gives the whole text. */
  async stop(id: string): Promise<VoiceText> {
    const now = this.now;
    if (now?.id !== id) return { text: '', cut: 0 };
    if (now.far) return now.far.finish().finally(() => void (this.now === now && (this.now = null)));
    let timer: NodeJS.Timeout | undefined;
    try {
      if (now.error) throw Error(now.error);
      const last = await new Promise<VoiceText | Error>((resolve) => {
        now.stopping = resolve;
        timer = setTimeout(() => {
          this.close();
          resolve(Error(BROKEN));
        }, LAST_WORDS_MS);
        this.tell({ kind: 'stop', id });
      });
      if (last instanceof Error) throw last;
      return last;
    } finally {
      clearTimeout(timer);
      if (this.now === now) {
        this.now = null;
        this.letGo();
      }
    }
  }
  close() {
    const child = this.child;
    this.child = null;
    child?.kill();
  }
  async remove() {
    if (this.now) throw Error('Stop speaking first.');
    this.close();
    await this.model.remove();
  }
}
