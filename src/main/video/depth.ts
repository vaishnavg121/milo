import { nativeImage, type UtilityProcess } from 'electron';
import { cpus } from 'node:os';
import path from 'node:path';
import { Worker } from '../media/worker';
import type { VoiceModel } from '../voice/model';
import type { DepthAnswer, DepthJob } from './depthProcess';
import type { Photo } from './photo';

/** The short side that the model knows best, and the step of its sides. */
const SHORT = 518, STEP = 14;
/** The largest side of a photo in a page. */
const MOST = 2400;

/** Gives the person's photos depth, on the processor, in a second or two each. */
export class Depth {
  private worker: Worker<DepthJob, Exclude<DepthAnswer, { error: string }>>;
  constructor(readonly model: VoiceModel, fork: () => UtilityProcess) {
    this.worker = new Worker(fork, { failed: (why) => `The model for depth failed: ${why}`, gone: 'The model for depth stopped working.', slow: 'The model for depth took too long.' }, 60_000, 120_000);
  }
  /** A photo for a page. Without the model it stays flat. Null: this file is no picture. */
  async photo(file: string, signal: AbortSignal): Promise<Photo | null> {
    const image = nativeImage.createFromPath(file);
    if (image.isEmpty()) return null;
    const { width, height } = image.getSize();
    const small = Math.max(width, height) > MOST ? image.resize(width > height ? { width: MOST, quality: 'best' } : { height: MOST, quality: 'best' }) : image;
    const shown = `data:image/jpeg;base64,${small.toJPEG(90).toString('base64')}`;
    const near = this.model.ready ? await this.near(small, width, height, signal).catch((e) => (signal.throwIfAborted(), console.warn('Milo videos: no depth:', (e as Error).message), null)) : null;
    return { image: shown, near, width, height };
  }
  private async near(image: Electron.NativeImage, width: number, height: number, signal: AbortSignal): Promise<string> {
    const k = SHORT / Math.min(width, height);
    const side = (n: number) => Math.max(STEP, Math.min(1400, Math.round((n * k) / STEP) * STEP));
    const [w, h] = [side(width), side(height)];
    const size = { width: w, height: h };
    const four = image.resize({ ...size, quality: 'best' }).toBitmap();
    const pixels = new Uint8Array(w * h * 3);
    // Blue comes first in the pictures of Windows.
    for (let i = 0; i < w * h; i++) pixels[i * 3] = four[i * 4 + 2], pixels[i * 3 + 1] = four[i * 4 + 1], pixels[i * 3 + 2] = four[i * 4];
    const made = await this.worker.run({ file: path.join(this.model.folder, 'model.onnx'), threads: Math.max(2, Math.min(8, Math.floor(cpus().length / 2))), width: w, height: h, pixels }, signal);
    const grey = Buffer.alloc(made.width * made.height * 4, 255);
    made.near.forEach((v, i) => grey.fill(v, i * 4, i * 4 + 3));
    return `data:image/png;base64,${nativeImage.createFromBitmap(grey, { width: made.width, height: made.height }).toPNG().toString('base64')}`;
  }
  close() {
    this.worker.close();
  }
  async remove() {
    this.close();
    await this.model.remove();
  }
}
