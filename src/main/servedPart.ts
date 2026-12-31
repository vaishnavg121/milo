import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';

/** A film or a picture for Milo's own window. A player asks for parts of a film, so that one can jump in it. */
export async function servedPart(file: string | null, range: string | null): Promise<Response> {
  const size = file ? await stat(file).then((s) => s.size, () => -1) : -1;
  if (!file || size < 0) return new Response('Not found', { status: 404 });
  const type = /\.mp4$/i.test(file) ? 'video/mp4' : /\.mp3$/i.test(file) ? 'audio/mpeg' : 'image/jpeg';
  const asked = range?.match(/^bytes=(\d*)-(\d*)$/);
  let from = 0, to = size - 1;
  if (asked && (asked[1] || asked[2])) {
    from = asked[1] ? Number(asked[1]) : Math.max(0, size - Number(asked[2]));
    if (asked[1] && asked[2]) to = Math.min(to, Number(asked[2]));
    if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  }
  const body = size ? (Readable.toWeb(createReadStream(file, { start: from, end: to })) as ReadableStream) : null;
  return new Response(body, { status: asked ? 206 : 200, headers: { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': String(size ? to - from + 1 : 0), 'cache-control': 'no-store', ...(asked ? { 'content-range': `bytes ${from}-${to}/${size}` } : {}) } });
}
