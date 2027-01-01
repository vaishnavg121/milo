// Makes resources/people/*.vrm small enough to come with Milo: pictures as WebP of at most 1024, whole numbers where they
// are enough, no unused parts. node scripts/make-people.mjs <folder with the original .vrm files>
// The originals: "VRoid Studio CC0 models", https://opengameart.org/content/vroid-studio-cc0-models
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const from = process.argv[2];
const WHO = { shino: 'sendagaya_shino', fumiriya: 'sakurada_fumiriya', vivi: 'avatarsample_e', vita: 'avatarsample_f', victoria: 'avatarsample_g' };
const MOST = 1024;
let browser;
for (const channel of ['chrome', 'msedge', undefined]) { try { browser = await chromium.launch({ channel, headless: true }); break; } catch {} }
const page = await browser.newPage();
const small = (b64, type, most) => page.evaluate(async ([b64, type, most]) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const image = await createImageBitmap(new Blob([bytes], { type }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const k = Math.min(1, most / Math.max(image.width, image.height));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(image.width * k)), Math.max(1, Math.round(image.height * k)));
  const x = canvas.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(image, 0, 0, canvas.width, canvas.height);
  const made = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 })).arrayBuffer());
  let s = '';
  for (let i = 0; i < made.length; i += 32768) s += String.fromCharCode(...made.subarray(i, i + 32768));
  return btoa(s);
}, [b64, type, most]);

mkdirSync('resources/people', { recursive: true });
for (const [name, source] of Object.entries(WHO)) {
  const b = readFileSync(path.join(from, source, 'm.vrm'));
  const l = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + l).toString('utf8')), data = b.subarray(28 + l);
  const parts = j.bufferViews.map((v) => data.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
  const thumb = j.extensions.VRM.meta.texture;
  const kinds = { pictures: 0 };
  for (const [i, image] of (j.images || []).entries()) {
    const isThumb = j.textures?.[thumb]?.source === i;
    parts[image.bufferView] = Buffer.from(await small(parts[image.bufferView].toString('base64'), image.mimeType, isThumb ? 1 : MOST), 'base64');
    image.mimeType = 'image/webp';
    kinds.pictures += parts[image.bufferView].length;
  }
  const used = new Set((j.images || []).map((i) => i.bufferView));
  for (const a of j.accessors) {
    if (a.bufferView === undefined) continue;
    used.add(a.bufferView);
    kinds[`${a.type}/${a.componentType}`] = (kinds[`${a.type}/${a.componentType}`] || 0) + a.count;
  }
  const out = [];
  let at = 0;
  for (const [i, p] of parts.entries()) {
    const keep = used.has(i) ? p : Buffer.alloc(0);
    j.bufferViews[i].byteOffset = at;
    j.bufferViews[i].byteLength = Math.max(1, keep.length);
    const pad = Buffer.alloc((4 - (keep.length % 4)) % 4 || (keep.length ? 0 : 4));
    out.push(keep, pad);
    at += keep.length + pad.length;
  }
  j.buffers[0].byteLength = at;
  let text = Buffer.from(JSON.stringify(j), 'utf8');
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + at, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16);
  mid.writeUInt32LE(at, 0); mid.write('BIN\0', 4);
  const whole = Buffer.concat([head, text, mid, ...out]);
  writeFileSync(`resources/people/${name}.vrm`, whole);
  console.log(name, `${b.length >> 10} KB, now ${whole.length >> 10} KB`, 'text', text.length >> 10, JSON.stringify(kinds), 'targets', j.meshes.map((m) => m.primitives.reduce((n, p) => n + (p.targets?.length || 0), 0)).join(' '));
}
await browser.close();
