import { createCanvas, loadImage, type Canvas } from '@napi-rs/canvas';
import type { FileReading } from './types';

/** More pixels cost more and show an agent nothing new; some services refuse larger pictures. */
const LONGEST = 2000;
const LARGEST = 4 * 1024 * 1024;
const MOST_PIXELS = 120_000_000;

/** Pictures every agent can open as they are. */
const PLAIN = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

function save(canvas: Canvas, clear: boolean): NonNullable<FileReading['image']> {
  if (clear) {
    const data = canvas.toBuffer('image/png');
    if (data.length <= LARGEST) return { data, mime: 'image/png' };
  }
  return { data: canvas.toBuffer('image/jpeg', 88), mime: 'image/jpeg' };
}

type Raw = { width: number; height: number; rgba: Uint8ClampedArray };
function fromRaw({ width, height, rgba }: Raw) {
  const canvas = createCanvas(width, height);
  const paint = canvas.getContext('2d');
  const image = paint.createImageData(width, height);
  image.data.set(rgba);
  paint.putImageData(image, 0, 0);
  return canvas;
}

/** Draws any picture small enough for agents. Null when it can stay as it is. */
export async function fit(data: Buffer, type: string): Promise<FileReading['image'] | null> {
  let source: Awaited<ReturnType<typeof loadImage>> | Canvas;
  if (type === 'image/tiff') {
    const { default: utif } = await import('utif2');
    const { decode, decodeImage, toRGBA8 } = utif;
    const file = data.buffer.slice(data.byteOffset, data.byteOffset + data.length) as ArrayBuffer;
    const [page] = decode(file);
    decodeImage(file, page);
    if (!page.width || page.width * page.height > MOST_PIXELS) throw Error('This picture is too large.');
    source = fromRaw({ width: page.width, height: page.height, rgba: new Uint8ClampedArray(toRGBA8(page)) });
  } else if (type === 'image/heic') {
    const { default: decode } = await import('heic-decode');
    const { width, height, data: rgba } = await decode({ buffer: new Uint8Array(data) });
    source = fromRaw({ width, height, rgba: new Uint8ClampedArray(rgba) });
  } else {
    // Photos come upright: the reader follows their orientation mark.
    const image = await loadImage(data).catch(() => null);
    // What this reader cannot open, the agent may still be able to.
    if (!image && PLAIN.has(type)) return null;
    if (!image) throw Error('Milo could not open this picture. It may be damaged.');
    if (type === 'image/svg+xml' && image.width && image.height) {
      const grow = 1200 / Math.max(image.width, image.height);
      [image.width, image.height] = [image.width * grow, image.height * grow];
    }
    source = image;
  }
  const { width, height } = source;
  if (!width || !height || width * height > MOST_PIXELS) throw Error('This picture is too large.');
  const scale = Math.min(1, LONGEST / Math.max(width, height));
  if (PLAIN.has(type) && scale === 1 && data.length <= LARGEST) return null;
  const [w, h] = [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
  const canvas = createCanvas(w, h);
  const paint = canvas.getContext('2d');
  if (type === 'image/jpeg' || type === 'image/svg+xml') {
    paint.fillStyle = '#fff';
    paint.fillRect(0, 0, w, h);
  }
  paint.imageSmoothingQuality = 'high';
  paint.drawImage(source as Canvas, 0, 0, w, h);
  return save(canvas, type !== 'image/jpeg' && type !== 'image/heic');
}
