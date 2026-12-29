import type { VideoShape } from '../../shared/media';
import type { Fetch } from './pictures';

const MODEL = 'agnes-video-2.5-flash';
const HOST = 'https://apihub.agnes-ai.com';
/** The page that names the price. Agnes gives this model away “for a limited time”, so Milo reads it before it asks for a video. */
export const PRICE_PAGE = 'https://wiki.agnes-ai.com/en/docs/agnes-video-25-flash.md';
const PRICE_HOLDS_MS = 6 * 60 * 60_000;
const POLL_MS = 3000;
const LONGEST_MS = 15 * 60_000;
const MOST_BYTES = 200 * 1024 * 1024;
/** Agnes makes no video shorter than this. */
export const LEAST_AGNES_SECONDS = 4;
const RATIO: Record<VideoShape, string> = { wide: '16:9', tall: '9:16', square: '1:1' };

/** Whether the page still says that a second costs nothing. Anything else counts as no. */
export const saysFree = (page: string) => {
  const prices = [...page.matchAll(/Angel User Trial Price[^\n$]*\$\s*([\d.]+)\s*\/\s*second/gi)].map((m) => Number(m[1]));
  return prices.length > 0 && prices.every((p) => p === 0);
};
const nap = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done, stop) => {
    const end = () => (clearTimeout(timer), stop(signal.reason));
    const timer = setTimeout(() => (signal.removeEventListener('abort', end), done()), ms);
    signal.addEventListener('abort', end, { once: true });
  });
const words = (body: any): string => String(body?.error?.message || body?.error || body?.detail || body?.message || '').slice(0, 200);

/** Videos at Agnes. It may train on what it gets, so only shared projects come here. */
export class AgnesVideo {
  private free: { at: number; yes: boolean } | null = null;
  constructor(private fetch: Fetch, private pollMs = POLL_MS) {}
  /** Asked before each video, and remembered for some hours. When nobody can say, the answer is no. */
  async isFree(signal: AbortSignal): Promise<boolean> {
    if (this.free && Date.now() - this.free.at < PRICE_HOLDS_MS) return this.free.yes;
    const page = await this.fetch(PRICE_PAGE, { signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]) }).then((r) => (r.ok ? r.text() : null)).catch(() => null);
    if (page === null) return false;
    this.free = { at: Date.now(), yes: saysFree(page) };
    return this.free.yes;
  }
  /** Costs nothing: the list of models. */
  async check(key: string) {
    const r = await this.fetch(`${HOST}/v1/models`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (!r) throw Error('Milo could not reach Agnes. Check your internet connection.');
    if (r.status === 401 || r.status === 403) throw Error('Agnes does not accept this key.');
    if (!r.ok) throw Error(`Agnes answered with an error (${r.status}). Try again later.`);
  }
  private async json(url: string, init: RequestInit, signal: AbortSignal) {
    const r = await this.fetch(url, { ...init, signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]) });
    const body = (await r.json().catch(() => null)) as any;
    if (r.ok) return body;
    if (r.status === 401 || r.status === 403) throw Error('Agnes does not accept the key.');
    if (r.status === 402) throw Error('Agnes wants money for this now, so Milo did not use it.');
    if (r.status === 429) throw Object.assign(Error('Agnes is busy, or its limit is reached for now.'), { busy: true });
    throw Object.assign(Error(`Agnes made no video: ${words(body) || r.status}`), { busy: r.status >= 500 });
  }
  /** An MP4 file. */
  async film(key: string, prompt: string, form: VideoShape, seconds: number, signal: AbortSignal): Promise<Buffer> {
    if (!(await this.isFree(signal))) throw Error('Milo could not confirm that videos at Agnes are still free, so it did not use Agnes.');
    const headers = { authorization: `Bearer ${key}`, 'content-type': 'application/json' };
    const body = JSON.stringify({ model: MODEL, prompt, seconds: String(Math.min(12, Math.max(LEAST_AGNES_SECONDS, Math.ceil(seconds)))), mode: 'text', size: '720P', aspect_ratio: RATIO[form] });
    const task = await this.json(`${HOST}/v1/videos`, { method: 'POST', headers, body }, signal);
    const id = task?.video_id;
    if (typeof id !== 'string' || !id) throw Error('Agnes did not start the video.');
    const until = Date.now() + LONGEST_MS;
    let lost = 0;
    for (;;) {
      await nap(this.pollMs, signal);
      if (Date.now() > until) throw Error('Agnes did not finish the video in 15 minutes.');
      const now = await this.json(`${HOST}/agnesapi?video_id=${encodeURIComponent(id)}&model_name=${MODEL}`, { headers }, signal).catch((e: Error & { busy?: boolean }) => {
        signal.throwIfAborted();
        // The video goes on being made while a single question about it fails.
        if ((e.busy || e.name === 'TimeoutError' || e instanceof TypeError) && ++lost < 10) return null;
        throw e;
      });
      if (!now) continue;
      lost = 0;
      if (now.status === 'failed') throw Error(`Agnes made no video: ${words(now) || 'it gave no reason.'}`);
      if (now.status === 'completed') return this.load(now.url, signal);
    }
  }
  private async load(url: unknown, signal: AbortSignal) {
    if (typeof url !== 'string' || !/^https:\/\//i.test(url)) throw Error('Agnes gave no address for the video.');
    // The address belongs to a storage service: the key does not go there.
    const r = await this.fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(180_000)]) });
    if (!r.ok) throw Error(`The video could not be fetched (${r.status}).`);
    if (Number(r.headers.get('content-length')) > MOST_BYTES) throw Error('The video is too large.');
    const data = Buffer.from(await r.arrayBuffer());
    if (data.length > MOST_BYTES || data.toString('latin1', 4, 8) !== 'ftyp') throw Error('Agnes sent something that is not an MP4 video.');
    return data;
  }
}
