import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { LARGEST_PAGE, PAGE_HEADERS, pageOf, pageText } from '../../../relay/src/pageProtocol';
import { textOf } from '../../../relay/src/shareProtocol';
import { MOST_PAGE_FILES, pageContent, type PageContent, type PagesView, type PublicPage } from '../../shared/page';
import { pageKey, sign, type Identity } from './seal';

type Kept = { page: string; salt: string; chatId: string; title: string; address: string; /** The last number that went there. */ sent: number; at: string; messages: number; size: number; files: boolean; ending: boolean };
/** A chat as it may leave the computer: filtered as for collaborators (pieces.ts), without commands and file names. */
export type PageChat = { title: string; messages: { role: 'user' | 'assistant'; by: string; text: string; at: string; files: { id: string; name: string }[] }[] };
type Deps = {
  store: { get<T>(key: string, fallback: T): T; set(key: string, value: unknown): void };
  identity: () => Promise<Identity>;
  /** Throws when it may not be shared. Null: it is gone. */
  chat: (id: string) => PageChat | null;
  /** An attachment as it was given, or null when it may not or cannot go. */
  original: (id: string) => Promise<Buffer | null>;
  picture: (bytes: Buffer) => PageContent['messages'][number]['files'][number]['mime'];
  /** The user's relay as `wss://…`, or empty. */
  address: () => string;
  /** The page that shows a chat, as one file. */
  view: () => Promise<string>;
  changed: () => void;
  fetch?: typeof fetch;
  laterMs?: number;
};
const KEPT = 'share.pages';
const MOST_PAGES = 200;
const pack = promisify(gzip);
const web = (address: string) => address.replace(/^ws/, 'http');
/** The relay answered, and it does not want this. Trying again changes nothing. */
class Refused extends Error {}

/**
 * Chats that anybody with a link reads in a browser, without Milo. Each is a copy of one moment, locked on this computer
 * and put into the relay of the user's own Cloudflare account (relay/src/page.ts). The key stands only in the link.
 * docs/architecture/SHARING.md
 */
export class PageService {
  private pages: Kept[];
  private me: Identity | null = null;
  private busy = new Map<string, Promise<unknown>>();
  private timer: NodeJS.Timeout | null = null;
  private closed = false;
  constructor(private deps: Deps) {
    this.pages = deps.store.get<Kept[]>(KEPT, []);
  }
  private keep() {
    this.deps.store.set(KEPT, this.pages);
    this.deps.changed();
  }
  async start() {
    if (this.pages.some((p) => p.ending)) await this.tidy();
  }
  close() {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
  }
  async view(): Promise<PagesView> {
    if (this.pages.length) this.me ??= await this.deps.identity();
    return {
      address: web(this.deps.address()),
      pages: this.pages.map((p): PublicPage => {
        let now = p.messages;
        try {
          now = (!p.ending && this.deps.chat(p.chatId)?.messages.length) || p.messages;
        } catch {
          /* It may not be shared any more; what is online stays as it is. */
        }
        return { page: p.page, chatId: p.chatId, title: p.title, link: `${web(p.address)}/s/${p.page}#${textOf(pageKey(this.me!, p.page))}`, at: p.at, messages: p.messages, size: p.size, files: p.files, newer: Math.max(0, now - p.messages), ending: p.ending };
      }),
    };
  }

  private async content(chatId: string, files: boolean): Promise<PageContent> {
    const chat = this.deps.chat(chatId);
    if (!chat) throw Error('This chat is gone.');
    if (!chat.messages.length) throw Error('There is nothing in this chat yet.');
    let room = MOST_PAGE_FILES;
    const messages: PageContent['messages'] = [];
    for (const m of chat.messages) {
      const going: PageContent['messages'][number]['files'] = [];
      for (const f of files ? m.files : []) {
        const bytes = await this.deps.original(f.id);
        if (!bytes || bytes.length > room) continue;
        room -= bytes.length;
        going.push({ name: f.name.slice(0, 200), size: bytes.length, mime: this.deps.picture(bytes), data: bytes.toString('base64') });
      }
      messages.push({ role: m.role, by: m.by, text: m.text, at: m.at, files: going, kept: m.files.length - going.length });
    }
    return pageContent.parse({ v: 1, title: chat.title, at: new Date().toISOString(), messages });
  }
  /** One after the other for each page, so that an older copy never comes after a newer one. */
  private alone<T>(id: string, work: () => Promise<T>): Promise<T> {
    const next = (this.busy.get(id) || Promise.resolve()).catch(() => {}).then(work);
    this.busy.set(id, next);
    void next.catch(() => {}).finally(() => this.busy.get(id) === next && this.busy.delete(id));
    return next;
  }
  private async send(p: Kept, what: 'put' | 'end', body: Uint8Array<ArrayBuffer> = new Uint8Array(0)) {
    const me = (this.me ??= await this.deps.identity());
    p.sent = Math.max(Date.now(), p.sent + 1);
    const hash = createHash('sha256').update(body).digest('base64url');
    const answer = await (this.deps.fetch || fetch)(`${web(p.address)}/s/${p.page}/data`, {
      method: what === 'put' ? 'PUT' : 'DELETE', redirect: 'error', signal: AbortSignal.timeout(120_000),
      headers: { [PAGE_HEADERS.key]: me.sign, [PAGE_HEADERS.salt]: p.salt, [PAGE_HEADERS.at]: String(p.sent), [PAGE_HEADERS.sig]: sign(me, pageText(what, p.page, p.sent, hash)) },
      ...(what === 'put' ? { body } : {}),
    }).catch(() => { throw Error('Milo cannot reach your Cloudflare now. Look at your connection and try again.'); });
    if (answer.ok) return;
    const said = (await answer.text().catch(() => '')).slice(0, 200);
    if (answer.status === 404) throw new Refused('Your relay is from before links for everybody. Set it up once more in Settings, Sharing. Its address stays the same.');
    if (answer.status === 409) throw new Refused('The links at this address belong to another Milo. Set up a relay of your own with another name.');
    if (answer.status === 413) throw new Refused('This chat is too large for a page. Leave the attached files out.');
    if (answer.status === 403) throw new Refused('Your relay did not accept this page.');
    throw Error(answer.status === 429 ? 'Too much at once. Try again in a minute.' : `Your Cloudflare did not keep the page${said ? `: ${said}` : ''}.`);
  }
  private async put(p: Kept) {
    const content = await this.content(p.chatId, p.files);
    const me = (this.me ??= await this.deps.identity());
    const iv = randomBytes(12);
    const lock = createCipheriv('aes-256-gcm', pageKey(me, p.page), iv).setAAD(Buffer.from(`milo page 1 ${p.page}`));
    const body = new Uint8Array(Buffer.concat([iv, lock.update(await pack(JSON.stringify(content))), lock.final(), lock.getAuthTag()]));
    if (body.length > LARGEST_PAGE) throw Error('This chat is too large for a page. Leave the attached files out.');
    await this.send(p, 'put', body);
    Object.assign(p, { title: content.title, at: content.at, messages: content.messages.length, size: body.length });
  }
  async share(chatId: string, files: boolean) {
    return this.alone(chatId, async () => {
      if (this.pages.some((p) => p.chatId === chatId && !p.ending)) return this.view();
      const address = this.deps.address();
      if (!address) throw Error('A link needs your own free Cloudflare account. Or save the chat as a file and send that.');
      if (this.pages.length >= MOST_PAGES) throw Error(`You share ${MOST_PAGES} links already. Stop one of them first.`);
      const me = (this.me ??= await this.deps.identity());
      const salt = randomBytes(12).toString('base64url');
      const p: Kept = { page: await pageOf(me.sign, salt), salt, chatId, title: '', address, sent: 0, at: '', messages: 0, size: 0, files, ending: false };
      try {
        await this.put(p);
      } catch (e) {
        // It may have arrived although no answer came back. Then it must not stay there unknown.
        if (!(e instanceof Refused) && p.sent) {
          this.pages.push({ ...p, title: this.deps.chat(chatId)?.title || '', at: new Date().toISOString(), ending: true });
          this.keep();
          void this.tidy();
        }
        throw e;
      }
      this.pages.push(p);
      this.keep();
      return this.view();
    });
  }
  async update(page: string, files?: boolean) {
    const p = this.pages.find((x) => x.page === page && !x.ending);
    if (!p) throw Error('This link is off.');
    return this.alone(page, async () => {
      const before = p.files;
      p.files = files ?? p.files;
      try {
        await this.put(p);
      } catch (e) {
        p.files = before;
        throw e;
      } finally {
        this.keep();
      }
      return this.view();
    });
  }
  async stop(page: string, anyway = false) {
    const p = this.pages.find((x) => x.page === page);
    if (p && anyway) this.pages = this.pages.filter((x) => x !== p);
    else if (p) {
      p.ending = true;
      this.keep();
      await this.tidy();
    }
    this.keep();
    return this.view();
  }
  /** The chat was deleted here, so it does not stay online. */
  async forget(chatId: string) {
    const mine = this.pages.filter((p) => p.chatId === chatId);
    if (!mine.length) return;
    for (const p of mine) p.ending = true;
    this.keep();
    await this.tidy();
  }
  /** Takes away what was turned off. What cannot be reached now is tried again later. */
  private async tidy() {
    for (const p of this.pages.filter((x) => x.ending)) await this.alone(p.page, async () => {
      if (!this.pages.includes(p)) return;
      await this.send(p, 'end');
      this.pages = this.pages.filter((x) => x !== p);
      this.keep();
    }).catch(() => {});
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.closed || !this.pages.some((p) => p.ending)) return;
    this.timer = setTimeout(() => void this.tidy(), this.deps.laterMs ?? 5 * 60_000);
    this.timer.unref();
  }
  /** The same page with the chat in it, for sending as a file. Nobody locked it: who has the file reads it. */
  async file(chatId: string, files: boolean) {
    const content = await this.content(chatId, files);
    const [before, after, ...more] = (await this.deps.view()).split('<script type="application/json" id="chat"></script>');
    if (after === undefined || more.length) throw Error('The page for shared chats is broken.');
    // A browser reads this as text and never as tags.
    const inside = JSON.stringify(content).replace(/[<>&\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
    return { title: content.title, html: `${before}<script type="application/json" id="chat">${inside}</script>${after}` };
  }
}
