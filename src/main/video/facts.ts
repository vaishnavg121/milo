import { setTimeout as sleep } from 'node:timers/promises';
import { ordersIn } from '../../shared/miloPlugins';

/** What Milo read before the script was written. */
export type Fact = { title: string; url: string; text: string };
type Fetch = (url: string, init: { signal: AbortSignal; headers: Record<string, string> }) => Promise<Response>;

const API = 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&action=query&';
const PAGES = 3, PARTS = 4, ROOM = 1800;
const COMMON = new Set('about after also because does from have into over than that their there they this what when where which while why with your'.split(' '));
const wordsOf = (t: string) => [...new Set(t.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [])].filter((w) => !COMMON.has(w)).map((w) => w.replace(/(ing|es|s|ed)$/, ''));

/** The paragraphs of an article that say the most about these words, in their order, with the first one. */
export function passages(article: string, words: string) {
  const wanted = wordsOf(words);
  const all = article.split(/\n+/).map((p) => p.trim()).filter((p) => p.length > 80 && !p.startsWith('=='));
  const best = all
    .map((p, i) => ({ i, p, n: wanted.filter((w) => p.toLowerCase().includes(w)).length + (/\d/.test(p) ? 0.5 : 0) }))
    .slice(1).filter((x) => x.n >= 1).sort((a, b) => b.n - a.n || a.i - b.i).slice(0, PARTS - 1);
  let room = ROOM;
  return [...all.slice(0, 1).map((p) => ({ i: 0, p })), ...best].map((x) => {
    const cut = x.p.length > ROOM / PARTS + 150 ? `${x.p.slice(0, ROOM / PARTS + 150).replace(/\s+\S*$/, '')} …` : x.p;
    room -= cut.length;
    return { i: x.i, p: room > -200 ? cut : '' };
  }).filter((x) => x.p).sort((a, b) => a.i - b.i).map((x) => x.p).join('\n');
}

/** Reads about each of these in Wikipedia, which needs no account. What cannot be read is left out. */
export async function lookUp(topics: { article: string; about: string }[], fetcher: Fetch, signal: AbortSignal): Promise<Fact[]> {
  const read = async (query: string) => {
    const res = await fetcher(API + query, { signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]), headers: { accept: 'application/json' } });
    if (!res.ok) throw Error(`Wikipedia answered ${res.status}`);
    return ((await res.json()) as { query?: { search?: { title: string }[]; pages?: { title: string; extract?: string }[] } }).query;
  };
  const found = new Map<string, Fact>();
  const page = async (title: string) => (await read(`prop=extracts&explaintext=1&redirects=1&titles=${encodeURIComponent(title)}`))?.pages?.find((p) => (p.extract || '').length > 400);
  for (const { article, about } of topics.slice(0, PAGES)) {
    try {
      // Mostly the model knows the name of the article. Otherwise the nearest one is searched.
      let it = await page(article);
      if (!it) {
        const hit = (await read(`list=search&srlimit=1&srprop=&srsearch=${encodeURIComponent(article)}`))?.search?.[0];
        it = hit && (await page(hit.title));
      }
      if (!it || found.has(it.title)) continue;
      const title = it.title;
      const text = passages(it.extract!, about);
      if (text && !ordersIn(text)) found.set(title, { title, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`, text });
      await sleep(200, undefined, { signal });
    } catch (e) {
      signal.throwIfAborted();
      console.warn('Milo: no facts for a video:', e instanceof Error ? e.message : e);
    }
  }
  return [...found.values()];
}
