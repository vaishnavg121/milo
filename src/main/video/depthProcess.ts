/** How far away everything in a photo is, guessed by Depth Anything V2 Small in a process of its own, on the processor. */
import { createRequire } from 'node:module';
import { constants, setPriority } from 'node:os';
import type { TypedTensor } from 'onnxruntime-node';

/** `pixels`: red, green and blue of each point, row by row. Both sides are multiples of 14. */
export type DepthJob = { file: string; threads: number; width: number; height: number; pixels: Uint8Array };
/** 255 is nearest. */
export type DepthAnswer = { near: Uint8Array; width: number; height: number; last?: boolean } | { error: string };

process.env.ORT_DISABLE_TELEMETRY = '1';
const MEAN = [0.485, 0.456, 0.406], SPREAD = [0.229, 0.224, 0.225];

export async function depth({ file, threads, width, height, pixels }: DepthJob): Promise<DepthAnswer> {
  const ort: typeof import('onnxruntime-node') = createRequire(import.meta.url)('onnxruntime-node');
  const all = width * height;
  const values = new Float32Array(all * 3);
  for (let i = 0; i < all; i++) for (let k = 0; k < 3; k++) values[k * all + i] = (pixels[i * 3 + k] / 255 - MEAN[k]) / SPREAD[k];
  const session = await ort.InferenceSession.create(file, { intraOpNumThreads: threads, executionProviders: ['cpu'] });
  try {
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', values, [1, 3, height, width]) });
    const { data, dims } = out[session.outputNames[0]] as TypedTensor<'float32'>;
    const [h, w] = dims.slice(-2);
    // A few stray points do not decide what is nearest and what is farthest.
    const sorted = Float32Array.from(data).sort();
    const low = sorted[Math.floor(sorted.length * 0.01)], high = sorted[Math.floor(sorted.length * 0.99)];
    return { near: Uint8Array.from(data, (x) => Math.max(0, Math.min(255, Math.round(((x - low) / (high - low || 1)) * 255)))), width: w, height: h };
  } finally {
    await session.release();
  }
}

if (process.parentPort) {
  try {
    setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {}
  process.parentPort.on('message', ({ data }: { data: DepthJob }) => {
    void depth(data).catch((e: Error): DepthAnswer => ({ error: e.message || 'unknown' })).then((a) => process.parentPort.postMessage(a));
  });
}
