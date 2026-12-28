/** Makes music with Stable Audio 3 Small in a process of its own, on the processor. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { constants, setPriority } from 'node:os';
import { join } from 'node:path';
import type { InferenceSession, Tensor, TypedTensor } from 'onnxruntime-node';
import { finish, latents, MUSIC_RATE, reader, schedule } from './score';

export type MusicJob = { folder: string; threads: number; prompt: string; seconds: number };
export type MusicAnswer = { samples: Float32Array; rate: number; last?: boolean } | { error: string };

// It would tell Microsoft about its use, and its process can then hang at the end.
process.env.ORT_DISABLE_TELEMETRY = '1';
const ort: typeof import('onnxruntime-node') = createRequire(import.meta.url)('onnxruntime-node');
const WORDS = 256;
const WIDTH = 768;
const STEPS = 8;
try {
  setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
} catch {}

/** Numbers in the kind that this input of the model takes. */
function input(session: InferenceSession, name: string, values: ArrayLike<number>, dims: number[]): Tensor {
  const about = session.inputMetadata.find((m) => m.name === name);
  const type = about?.isTensor ? about.type : 'float32';
  if (type === 'int64') return new ort.Tensor('int64', BigInt64Array.from(Array.from(values, BigInt)), dims);
  if (type === 'bool') return new ort.Tensor('bool', Uint8Array.from(values), dims);
  if (type === 'int32') return new ort.Tensor('int32', Int32Array.from(values), dims);
  return new ort.Tensor('float32', values instanceof Float32Array ? values : Float32Array.from(values), dims);
}
const noise = (count: number) =>
  Float32Array.from({ length: count }, () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()));

async function make({ folder, threads, prompt, seconds }: MusicJob) {
  // One part of the model after the other, so that they are never in memory together.
  const using = async <T>(file: string, work: (run: (values: Record<string, [ArrayLike<number>, number[]]>) => Promise<Float32Array>) => Promise<T>) => {
    const session = await ort.InferenceSession.create(join(folder, file), { intraOpNumThreads: threads, executionProviders: ['cpu'] });
    try {
      return await work(async (values) => {
        const out = await session.run(Object.fromEntries(Object.entries(values).map(([name, [data, dims]]) => [name, input(session, name, data, dims)])));
        return (out[session.outputNames[0]] as TypedTensor<'float32'>).data;
      });
    } finally {
      await session.release();
    }
  };
  const ids = reader(JSON.parse(readFileSync(join(folder, 'tokenizer.json'), 'utf8')))(prompt).slice(0, WORDS);
  const fill = (values: number[]) => [...values, ...Array<number>(WORDS - values.length).fill(0)];
  const text = await using('text_encoder_q4.onnx', (run) => run({ input_ids: [fill(ids), [1, WORDS]], attention_mask: [fill(ids.map(() => 1)), [1, WORDS]] }));
  const length = await using('number_conditioner.onnx', (run) => run({ seconds: [[seconds], [1]] }));
  const about = new Float32Array((WORDS + 1) * WIDTH);
  about.set(text);
  about.set(length, WORDS * WIDTH);
  const count = latents(seconds);
  let x: Float32Array = noise(256 * count);
  await using('dit_q4.onnx', async (run) => {
    const steps = schedule(STEPS);
    const nothing = new Float32Array(257 * count);
    for (let i = 0; i < STEPS; i++) {
      const way = await run({ x: [x, [1, 256, count]], t: [[steps[i]], [1]], cross_attn_cond: [about, [1, WORDS + 1, WIDTH]], global_embed: [length, [1, WIDTH]], local_add_cond: [nothing, [1, 257, count]], padding_mask: [new Uint8Array(count).fill(1), [1, count]] });
      const again = noise(x.length);
      x = x.map((v, n) => (1 - steps[i + 1]) * (v - steps[i] * way[n]) + steps[i + 1] * again[n]);
    }
  });
  return finish(await using('decoder_q4.onnx', (run) => run({ latents: [x, [1, 256, count]] })), seconds);
}

process.parentPort.on('message', ({ data: job }: { data: MusicJob }) => {
  void make(job).then(
    (samples): MusicAnswer => ({ samples, rate: MUSIC_RATE }),
    (e: Error): MusicAnswer => ({ error: e.message || 'unknown' }),
  ).then((answer) => process.parentPort.postMessage(answer));
});
