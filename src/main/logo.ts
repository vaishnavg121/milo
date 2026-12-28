import { createCanvas } from '@napi-rs/canvas';
import { LOGO, LOGO_HEIGHT, LOGO_WIDTH, type LogoColours } from '../shared/logo';

/** What Windows asks for between 100% and 300% scaling. */
export const ICON_SIZES = [16, 20, 24, 28, 32, 36, 40, 48, 64, 96, 128, 256];

/** The logo on its dark ground, as a PNG. */
export function drawLogo(size: number, colours: LogoColours): Buffer {
  // A small icon needs every pixel; a larger one gets the room around it that the phone's has.
  const wide = size <= 28 ? (size - 1) / LOGO_WIDTH : (size * 0.72) / LOGO_WIDTH;
  const cell = Math.abs(wide - Math.round(wide)) < 0.05 ? Math.round(wide) : wide;
  // Drawn larger and then made smaller, so that pixels which do not fit the grid have soft edges and no gaps.
  const scale = cell === Math.round(cell) ? 1 : 8;
  const at = (n: number, all: number) => Math.round(((all - n * cell) / 2) * scale) / scale;
  const [left, top] = [scale === 1 ? Math.floor((size - LOGO_WIDTH * cell) / 2) : at(LOGO_WIDTH, size), scale === 1 ? Math.floor((size - LOGO_HEIGHT * cell) / 2) : at(LOGO_HEIGHT, size)];
  const big = createCanvas(size * scale, size * scale);
  const pen = big.getContext('2d');
  pen.fillStyle = colours.tile;
  pen.beginPath();
  pen.roundRect(0, 0, size * scale, size * scale, size * scale * 0.22);
  pen.fill();
  for (const { ink, x, y, width } of LOGO) {
    pen.fillStyle = colours[ink];
    const [x0, x1, y0, y1] = [left + x * cell, left + (x + width) * cell, top + y * cell, top + (y + 1) * cell].map((n) => Math.round(n * scale));
    pen.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  if (scale === 1) return big.toBuffer('image/png');
  let now = big;
  // Halved step by step, which keeps the colours of thin lines.
  for (let s = scale / 2; s >= 1; s /= 2) {
    const next = createCanvas(size * s, size * s);
    const p = next.getContext('2d');
    p.imageSmoothingEnabled = true;
    p.drawImage(now, 0, 0, size * s, size * s);
    now = next;
  }
  return now.toBuffer('image/png');
}

/** A Windows icon with every size in it. */
export function iconFile(colours: LogoColours): Buffer {
  const images = ICON_SIZES.map((size) => drawLogo(size, colours));
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach((png, i) => {
    const at = 6 + i * 16;
    header[at] = header[at + 1] = ICON_SIZES[i] % 256;
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images]);
}
