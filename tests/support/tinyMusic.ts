/**
 * Four tiny models with the inputs and outputs of Stable Audio 3 Small, written by hand in the format of ONNX. They make
 * noise instead of music, and let the real runtime and the real process be tested without a download.
 */
const FLOAT = 1;
const INT64 = 7;
const BOOL = 9;
const varint = (n: number) => {
  const out: number[] = [];
  for (; n > 127; n = Math.floor(n / 128)) out.push((n % 128) | 128);
  return Buffer.from([...out, n]);
};
const number = (field: number, n: number) => Buffer.concat([varint(field * 8), varint(n)]);
const bytes = (field: number, data: Buffer | string) => Buffer.concat([varint(field * 8 + 2), varint(Buffer.byteLength(data)), Buffer.from(data as never)]);
const all = (...parts: Buffer[]) => Buffer.concat(parts);

type Value = [name: string, type: number, shape: (number | string)[]];
const value = ([name, type, shape]: Value) => all(bytes(1, name), bytes(2, bytes(1, all(number(1, type), bytes(2, all(...shape.map((d) => bytes(1, typeof d === 'number' ? number(1, d) : bytes(2, d)))))))));
const node = (op: string, inputs: string[], output: string, axis?: number) => bytes(1, all(...inputs.map((i) => bytes(1, i)), bytes(2, output), bytes(4, op), ...(axis === undefined ? [] : [bytes(5, all(bytes(1, 'axis'), number(3, axis), number(20, 2)))])));
const list = (name: string, numbers: number[]) => bytes(5, all(number(1, numbers.length), number(2, INT64), bytes(8, name), bytes(9, Buffer.from(BigInt64Array.from(numbers.map(BigInt)).buffer))));
const model = (inputs: Value[], output: Value, ...graph: Buffer[]) => all(number(1, 8), bytes(7, all(...graph, bytes(2, 'tiny'), ...inputs.map((i) => bytes(11, value(i))), bytes(12, value(output)))), bytes(8, number(2, 17)));

export const tinyMusic = (): Record<string, Buffer> => ({
  'tokenizer.json': Buffer.from(JSON.stringify({ model: { vocab: { '<pad>': 0, '<unk>': 3, c: 4, a: 5, l: 6, m: 7 }, merges: [] } })),
  'text_encoder_q4.onnx': model([['input_ids', INT64, [1, 256]], ['attention_mask', INT64, [1, 256]]], ['out', FLOAT, [1, 256, 768]], node('ConstantOfShape', ['shape'], 'out'), list('shape', [1, 256, 768])),
  'number_conditioner.onnx': model([['seconds', FLOAT, [1]]], ['out', FLOAT, [1, 1, 768]], node('Expand', ['seconds', 'shape'], 'out'), list('shape', [1, 1, 768])),
  'dit_q4.onnx': model([['x', FLOAT, [1, 256, 'T']], ['t', FLOAT, [1]], ['cross_attn_cond', FLOAT, [1, 257, 768]], ['global_embed', FLOAT, [1, 768]], ['local_add_cond', FLOAT, [1, 257, 'T']], ['padding_mask', BOOL, [1, 'T']]], ['out', FLOAT, [1, 256, 'T']], node('Identity', ['x'], 'out')),
  'decoder_q4.onnx': model([['latents', FLOAT, [1, 256, 'T']]], ['out', FLOAT, [1, 2, 'S']], node('Gather', ['latents', 'two'], 'a', 1), node('Unsqueeze', ['a', 'last'], 'b'), node('Expand', ['b', 'long'], 'c'), node('Reshape', ['c', 'flat'], 'out'), list('two', [0, 1]), list('last', [3]), list('long', [1, 1, 1, 4096]), list('flat', [1, 2, -1])),
});
