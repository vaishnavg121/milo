// Stands in for stable-diffusion.cpp: a plain picture or a stand-in video in the size that was asked for.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

const args = process.argv.slice(2);
const of = (name) => args[args.indexOf(name) + 1];
const [prompt, out, w, h] = [of('-p'), of('-o'), Number(of('-W')), Number(of('-H'))];
writeFileSync(join(dirname(of('--diffusion-model')), 'asked.json'), JSON.stringify(args));
if (/no memory/.test(prompt)) {
  console.error('ggml_vulkan: Device memory allocation failed: ErrorOutOfDeviceMemory');
  process.exit(1);
}
if (/slow/.test(prompt)) await new Promise((r) => setTimeout(r, 1500));
const le = (...n) => Buffer.concat(n.map((v) => (typeof v === 'string' ? Buffer.from(v, 'latin1') : (() => { const b = Buffer.alloc(4); b.writeUInt32LE(v); return b; })())));
if (out.endsWith('.png')) {
  const part = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const b = Buffer.alloc(8);
    b.writeUInt32BE(data.length);
    b.writeUInt32BE(crc32(body), 4);
    return Buffer.concat([b.subarray(0, 4), body, b.subarray(4)]);
  };
  const head = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 2, 0, 0, 0]);
  head.writeUInt32BE(w);
  head.writeUInt32BE(h, 4);
  const line = Buffer.alloc(1 + w * 3, 90);
  line[0] = 0;
  writeFileSync(out, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', deflateSync(Buffer.concat(Array(h).fill(line)))), part('IEND', Buffer.alloc(0))]));
} else if (out.endsWith('.avi')) {
  // Plain pictures, one after the other, without compression.
  const [count, fps, row] = [Number(of('--video-frames')), Number(of('--fps')), Math.ceil((w * 3) / 4) * 4];
  const size = row * h;
  const chunk = (id, data) => Buffer.concat([le(id, data.length), data]);
  const strh = le('vids', 'DIB ', 0, 0, 0, 1, fps, 0, count, size, 0xffffffff, 0, 0, 0);
  const strf = le(40, w, h, 1 | (24 << 16), 0, size, 0, 0, 0, 0);
  const avih = le(Math.round(1e6 / fps), size * fps, 0, 0, count, 0, 1, size, w, h, 0, 0, 0, 0);
  const list = (type, ...parts) => chunk('LIST', Buffer.concat([Buffer.from(type), ...parts]));
  const frames = Array.from({ length: count }, (_v, i) => chunk('00db', Buffer.alloc(size, (i * 5) % 256)));
  writeFileSync(out, chunk('RIFF', Buffer.concat([Buffer.from('AVI '), list('hdrl', chunk('avih', avih), list('strl', chunk('strh', strh), chunk('strf', strf))), list('movi', ...frames)])));
} else writeFileSync(out, Buffer.from('1a45dfa3', 'hex'));
