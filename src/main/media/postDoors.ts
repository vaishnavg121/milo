import type { WebContents } from 'electron';
import type { Doors } from './posts';
import { getPublic } from '../video/getPublic';
import { publicSite } from '../video/publicSite';
import { visit } from '../video/site';

const SIZE = { width: 700, height: 1400 };
/** How long a page may take until its post is there. */
const PATIENCE = 14;

/** In a world of its own: scripts of the page cannot change what Milo's script does. */
const read = (web: WebContents, code: string) => web.executeJavaScriptInIsolatedWorld(1207, [{ code }]).catch(() => null);

/** The real ways to a post: a window that nobody sees, and the official interfaces. */
export const doors = (reader: () => Promise<string>, film?: Doors['film']): Doors => ({
  film,
  page: (address, script, signal) =>
    visit(address, SIZE, signal, async (web, wait, went) => {
      let found = null;
      for (let i = 0; i < PATIENCE && !found; i++) {
        await wait(i ? 1000 : 1500);
        signal.throwIfAborted();
        found = await read(web, script);
      }
      // Pictures come after the words.
      if (found && !found.gone) await wait(1500), (found = (await read(web, script)) || found);
      return { ...went(), found };
    }),
  article: (address, signal) =>
    visit(publicSite(address), { width: 1200, height: 1400 }, signal, async (web, wait, went) => {
      await wait(1500);
      const code = await reader();
      signal.throwIfAborted();
      return { ...went(), found: await read(web, `(() => { const module = { exports: {} }, exports = module.exports;\n${code}\n${ARTICLE}\n})()`) };
    }),
  get: async (address, signal) => {
    const r = await getPublic(address, 3e6, signal);
    return { status: r.status, body: r.body.toString('utf8') };
  },
});
/** Defuddle finds the article in the page. `useAsync: false`: otherwise it asks services of other people. */
const ARTICLE = `const D = module.exports.default || module.exports.Defuddle || module.exports, r = new D(document, { url: location.href, useAsync: false, markdown: true }).parse();
const about = document.createElement('div'); about.innerHTML = r.content || '';
const text = (r.contentMarkdown || about.innerText || document.body.innerText || '').trim();
return { author: [...new Set([r.author, r.site].filter(Boolean))].join(', '), text: [r.title, text].filter(Boolean).join('\\n\\n'), date: r.published || '', numbers: r.wordCount ? { words: r.wordCount } : {}, pictures: [...new Set([r.image, ...[...about.querySelectorAll('img')].map((i) => i.src)])].filter((s) => /^https:/.test(s || '')).slice(0, 6), films: [] };`;
