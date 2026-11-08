import sharp from 'sharp';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';
const root = path.resolve('resources/brand');
const geometry = JSON.parse(await readFile(path.join(root, 'geometry.json'), 'utf8'));
const mark = `<path d="${geometry.body}" fill-rule="evenodd"/><path d="${geometry.prompt}"/>`;
const svgText = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="1" y="1" width="62" height="62" rx="15" fill="#1b1d22" stroke="#42464e"/><g fill="#eceef1">${mark}</g></svg>`;
await writeFile(path.join(root, 'milo.svg'), svgText + '\n');
await writeFile(
  path.join(root, 'milo-mark.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g fill="currentColor">${mark}</g></svg>\n`,
);
await writeFile(
  path.join(root, 'milo-light.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="1" y="1" width="62" height="62" rx="15" fill="#f0f1f3" stroke="#c6cbd2"/><g fill="#24272d">${mark}</g></svg>\n`,
);
const svg = Buffer.from(svgText);
const directions = [
  ['Dino Prompt', mark],
  [
    'M Dino',
    '<path d="M14 48V19L30 32V16H49V29H39V48H32V37L22 29V48ZM40 20V24H44V20Z" fill-rule="evenodd"/><path d="M46 44H54V48H46Z"/>',
  ],
  [
    'Terminal Fossil',
    '<path d="M20 15H12V49H20V44H17V20H20ZM44 15H52V49H44V44H47V20H44Z"/><rect x="25" y="15" width="14" height="9" rx="3"/><rect x="27" y="28" width="10" height="8" rx="3"/><rect x="25" y="40" width="14" height="9" rx="3"/>',
  ],
];
const exploration = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="350" viewBox="0 0 900 350"><rect width="900" height="350" fill="#15171b"/>${directions.map(([name, path], i) => `<g transform="translate(${i * 300 + 94} 65) scale(1.75)" fill="#eceef1">${path}</g><text x="${i * 300 + 150}" y="255" fill="#e1e4e9" font-family="Segoe UI, sans-serif" font-size="17" text-anchor="middle">${name}</text><text x="${i * 300 + 150}" y="282" fill="#8c929c" font-family="Segoe UI, sans-serif" font-size="12" text-anchor="middle">${i === 0 ? 'Selected · curious, precise, readable' : i === 1 ? 'Letterform-led · less distinctive' : 'Systems-led · less personal'}</text>`).join('')}</svg>`;
await writeFile(path.join(root, 'directions.svg'), exploration + '\n');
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
