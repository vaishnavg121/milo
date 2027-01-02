import { lookup } from 'node:dns';
import { createWriteStream } from 'node:fs';
import { request } from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { inside, publicSite } from './publicSite';

/** The address is looked up once, checked, and used: a name cannot point elsewhere between the check and the call. */
const checked: LookupFunction = (host, options, done) =>
  lookup(host, { ...options, all: true }, (error, all) => {
    if (error) return done(error, '', 4);
    if (!all.length || all.some((a) => inside(a.address))) return done(Object.assign(Error('This address lies inside a private network.'), { code: 'EACCES' }), '', 4);
    return (options as { all?: boolean }).all ? (done as unknown as (e: null, a: typeof all) => void)(null, all) : done(null, all[0].address, all[0].family);
  });

/**
 * Gets one public file over https, without cookies. Every address on the way is checked, also after a redirect.
 * `file`: written there, and `body` stays empty.
 */
export async function getPublic(address: string, most: number, signal: AbortSignal, file?: string): Promise<{ status: number; type: string; body: Buffer }> {
  const stop = AbortSignal.any([signal, AbortSignal.timeout(file ? 120_000 : 25_000)]);
  for (let url = new URL(publicSite(address)), hops = 0; hops < 6; hops++) {
    if (url.protocol !== 'https:') throw Error('Milo reads only over https here.');
    if (isIP(url.hostname.replace(/^\[|\]$/g, ''))) throw Error('Milo opens only public websites here.');
    const res = await new Promise<import('node:http').IncomingMessage>((resolve, reject) => request(url, { lookup: checked, signal: stop, headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Milo', accept: '*/*', 'accept-language': 'en' } }, resolve).once('error', reject).end());
    const status = res.statusCode || 0, next = res.headers.location;
    if (status >= 300 && status < 400 && next) {
      res.destroy();
      url = new URL(publicSite(new URL(next, url).href));
      continue;
    }
    let size = 0;
    const limit = new Transform({ transform: (part: Buffer, _e, done) => ((size += part.length) > most ? done(Error('It is too large.')) : done(null, part)) });
    const parts: Buffer[] = [];
    if (file && status === 200) await pipeline(res, limit, createWriteStream(file), { signal: stop });
    else await pipeline(res, limit, async (from: AsyncIterable<Buffer>) => { for await (const p of from) parts.push(p); }, { signal: stop });
    return { status, type: String(res.headers['content-type'] || ''), body: Buffer.concat(parts) };
  }
  throw Error('This address leads on and on.');
}
