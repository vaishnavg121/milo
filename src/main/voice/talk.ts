import { VOICE_RATE, type VoiceText } from '../../shared/voice';

const seconds = (n: number) => Math.round(n * VOICE_RATE);
/** From this length on, a part ends at the next pause, so that reading it again stays quick. */
const LONG = seconds(12);
const PAUSE = seconds(0.6);
/** Speech without any pause is parted at its quietest moment. */
const LONGEST = seconds(25);
const FRAME = seconds(0.05);

const loudness = (samples: Float32Array) => {
  let sum = 0;
  for (const s of samples) sum += s * s;
  return Math.sqrt(sum / (samples.length || 1));
};
const join = (parts: string[]) => parts.map((p) => p.trim()).filter(Boolean).join(' ');

/**
 * One stretch of speech. The current part is read again as it grows, because the words after a word help to understand
 * it. Nothing is left out for being quiet: silence only decides where a part ends.
 */
export class Talk {
  private samples = new Float32Array(seconds(30));
  private length = 0;
  /** Up to where the current part was read. */
  private read = 0;
  private parts: string[] = [];
  private current = '';
  private cut = 0;
  constructor(private recognize: (samples: Float32Array) => string) {}

  get result(): VoiceText {
    return { text: join([...this.parts, this.current]), cut: this.cut };
  }
  get waiting() {
    return this.length > this.read;
  }
  add(pcm: Int16Array, cut: number) {
    if (cut > this.cut) this.forget(cut);
    if (this.length + pcm.length > this.samples.length) {
      const larger = new Float32Array((this.length + pcm.length) * 2);
      larger.set(this.samples.subarray(0, this.length));
      this.samples = larger;
    }
    for (let i = 0; i < pcm.length; i++) this.samples[this.length + i] = pcm[i] / 32768;
    this.length += pcm.length;
  }
  /** The user has the words up to here. What was said since they were read still counts. */
  private forget(cut: number) {
    this.cut = cut;
    this.parts = [];
    this.current = '';
    this.drop(this.read);
  }
  private drop(count: number) {
    this.samples.copyWithin(0, count, this.length);
    this.length -= count;
    this.read = 0;
  }
  step(): VoiceText {
    while (this.length > LONGEST) this.close(this.quietest());
    if (this.length >= LONG && this.pausing()) this.close(this.length);
    else if (this.waiting) {
      this.current = this.recognize(this.samples.subarray(0, this.length));
      this.read = this.length;
    }
    return this.result;
  }
  private close(end: number) {
    this.parts.push(this.recognize(this.samples.subarray(0, end)));
    this.current = '';
    this.drop(end);
  }
  private frames(from: number, to: number) {
    const out: { at: number; loud: number }[] = [];
    for (let at = from; at + FRAME <= to; at += FRAME) out.push({ at, loud: loudness(this.samples.subarray(at, at + FRAME)) });
    return out;
  }
  /** The end is much quieter than the loud parts before it. */
  private pausing() {
    const loud = this.frames(0, this.length).map((f) => f.loud).sort((a, b) => a - b);
    const speech = loud[Math.floor(loud.length * 0.9)];
    return this.frames(this.length - PAUSE, this.length).every((f) => f.loud < speech * 0.15);
  }
  private quietest() {
    const frames = this.frames(LONG, LONGEST);
    return frames.reduce((a, b) => (b.loud < a.loud ? b : a)).at + FRAME / 2;
  }
}
