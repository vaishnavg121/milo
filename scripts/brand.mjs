import sharp from 'sharp';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';
const root = path.resolve('resources/brand');
const svg = await readFile(path.join(root, 'milo.svg'));
const sizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024];
await mkdir('src/renderer/public/brand', { recursive: true });
const images = new Map();
for (const size of sizes) {
  const png = await sharp(svg).resize(size, size).png().toBuffer();
  images.set(size, png);
  await writeFile(path.join(root, `milo-${size}.png`), png);
}
const iconSizes = [16, 24, 32, 48, 64, 128, 256];
const header = Buffer.alloc(6 + iconSizes.length * 16);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(iconSizes.length, 4);
let offset = header.length;
for (const [i, size] of iconSizes.entries()) {
  const png = images.get(size),
    at = 6 + i * 16;
  header[at] = size === 256 ? 0 : size;
  header[at + 1] = size === 256 ? 0 : size;
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(png.length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += png.length;
}
await writeFile(
  path.join(root, 'milo.ico'),
  Buffer.concat([header, ...iconSizes.map((s) => images.get(s))]),
);
for (const name of ['milo.svg', 'milo-mark.svg', 'milo-light.svg'])
  await copyFile(path.join(root, name), `src/renderer/public/brand/${name}`);
console.log(
  `Generated ${sizes.length} PNG sizes, a seven-resolution ICO, and renderer SVG assets.`,
);
