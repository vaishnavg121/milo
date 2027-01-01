/// <reference types="@cloudflare/workers-types" />
import { LARGEST_PAGE, PAGE_HEADERS, PAGE_ROUTE, PAGE_VERSION, pageOf, pageText } from './pageProtocol';
import { signedBy, textOf } from './shareProtocol';
import view from './page.html';

/**
 * A chat that its owner shares with anybody who has the link. Milo encrypts it on the computer, and the key stands behind
 * the # of the link, which browsers never send. So this keeps bytes that it cannot read, and a page (page.html) that
 * opens them in the reader's browser.
 *
 * The link tells the address of this relay to everybody, so only one Milo may put pages here: the first that did.
 */
const PART = 1_500_000;
const QUIET = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow' };
const say = (text: string, status: number) => new Response(text, { status, headers: QUIET });
const policy = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(view)?.[1] || "default-src 'none'";

type Limit = { limit(options: { key: string }): Promise<{ success: boolean }> };
export type PageEnv = { PAGES?: DurableObjectNamespace; PAGE_CALLS?: Limit };
const OWNER = 'owner';
const owner = (env: PageEnv) => env.PAGES!.get(env.PAGES!.idFromName(OWNER));
/** Whether this Milo may bring something new into the relay. Until somebody shared a page, everybody may, as before. */
export async function mayMake(env: PageEnv, key: string) {
  if (!env.PAGES) return true;
  const known = await (await owner(env).fetch('https://page/owner')).text();
  return !known || known === key;
}

export async function page(request: Request, env: PageEnv, url: URL): Promise<Response> {
  if (url.pathname === '/s') return Response.json({ milo: 'page', version: PAGE_VERSION }, { headers: QUIET });
  const [, name, data] = PAGE_ROUTE.exec(url.pathname) || [];
  if (!name) return say('Not found', 404);
  const caller = request.headers.get('cf-connecting-ip');
  if (caller && env.PAGE_CALLS && !(await env.PAGE_CALLS.limit({ key: caller })).success) return say('Too many at once. Try again in a minute.', 429);
  const box = env.PAGES!.get(env.PAGES!.idFromName(name));
  if (request.method === 'GET' || request.method === 'HEAD') {
    if (data) return box.fetch('https://page/data');
    // The same for every chat, and without a word about this one.
    return new Response(request.method === 'HEAD' ? null : view, { headers: { ...QUIET, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': `${policy}; frame-ancestors 'none'` } });
  }
  if (!data || (request.method !== 'PUT' && request.method !== 'DELETE')) return say('Not found', 404);

  const [key, salt, at, sig] = [PAGE_HEADERS.key, PAGE_HEADERS.salt, PAGE_HEADERS.at, PAGE_HEADERS.sig].map((h) => request.headers.get(h) || '');
  if (Number(request.headers.get('content-length')) > LARGEST_PAGE) return say('Too large', 413);
  if (!/^[\w-]{43}$/.test(key) || !/^\d{1,15}$/.test(at) || (await pageOf(key, salt)) !== name) return say('Not yours', 403);
  const put = request.method === 'PUT';
  const body = put ? await request.arrayBuffer() : new ArrayBuffer(0);
  if (body.byteLength > LARGEST_PAGE) return say('Too large', 413);
  const hash = textOf(new Uint8Array(await crypto.subtle.digest('SHA-256', body)));
  if (!(await signedBy(key, sig, pageText(put ? 'put' : 'end', name, Number(at), hash)))) return say('Not yours', 403);
  if (put && !(await (await owner(env).fetch('https://page/owner', { method: 'POST', body: key })).json<boolean>())) return say('Somebody else has pages here', 409);
  return box.fetch('https://page/data', { method: request.method, headers: { [PAGE_HEADERS.at]: at }, ...(put ? { body } : {}) });
}

/** One page, or, under a name that no page can have, whose pages these are. */
export class Page {
  constructor(private state: DurableObjectState) {}
  private rows<T>(sql: string, ...values: (string | number | Uint8Array)[]) {
    return this.state.storage.sql.exec(sql, ...values).toArray() as T[];
  }
  /** A guessed link leaves no trace: nothing is written before something is put here. */
  private there(table: string) {
    return this.rows("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", table).length > 0;
  }
  async fetch(request: Request): Promise<Response> {
    if (new URL(request.url).pathname === '/owner') {
      const key = request.method === 'POST' ? await request.text() : '';
      let known = this.there('owner') ? this.rows<{ key: string }>('SELECT key FROM owner')[0]?.key || '' : '';
      if (!key) return new Response(known);
      if (!known) this.state.storage.transactionSync(() => {
        this.rows('CREATE TABLE owner(key TEXT NOT NULL)');
        this.rows('INSERT INTO owner VALUES (?)', (known = key));
      });
      return Response.json(known === key);
    }
    const at = Number(request.headers.get(PAGE_HEADERS.at));
    const last = this.there('page') ? this.rows<{ at: number }>('SELECT at FROM page')[0]?.at || 0 : 0;
    if (request.method === 'GET') {
      if (!last) return say('This chat is not shared any more.', 404);
      const parts = this.rows<{ bytes: ArrayBuffer }>('SELECT bytes FROM parts ORDER BY n').map((p) => new Uint8Array(p.bytes));
      return new Response(new Blob(parts), { headers: { ...QUIET, 'content-type': 'application/octet-stream' } });
    }
    if (request.method === 'DELETE') {
      if (last) await this.state.storage.deleteAll();
      return say('', 200);
    }
    if (at <= last) return say('Something newer is here', 412);
    const body = new Uint8Array(await request.arrayBuffer());
    try {
      this.state.storage.transactionSync(() => {
        for (const table of ['page(at INTEGER NOT NULL)', 'parts(n INTEGER PRIMARY KEY, bytes BLOB NOT NULL)']) this.rows(`CREATE TABLE IF NOT EXISTS ${table}`);
        this.rows('DELETE FROM page');
        this.rows('DELETE FROM parts');
        for (let n = 0; n * PART < body.length; n++) this.rows('INSERT INTO parts VALUES (?,?)', n, body.slice(n * PART, (n + 1) * PART));
        this.rows('INSERT INTO page VALUES (?)', at);
      });
    } catch (e) {
      // Cloudflare's own words, for example that the free space is full.
      return say(e instanceof Error ? e.message : 'The page was not kept.', 507);
    }
    return say('', 200);
  }
}
