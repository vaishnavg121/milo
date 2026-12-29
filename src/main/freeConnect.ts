import http from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { listedOf } from '../shared/workModels';
import { ONLINE_SOURCES, type FreeConnected, type KeyCheck } from '../shared/freeSources';

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
type Ask = { url: string; headers: Record<string, string>; body?: object };

const bearer = (key: string) => ({ authorization: `Bearer ${key}` });
/**
 * The smallest question that a service answers only with a key of its own, and none that uses up a free request. Tried with
 * made-up keys on 2026-12-29: each said no. NVIDIA lists its models to everyone, so it is asked in another way.
 */
function question(service: string, key: string, account: string | undefined, model: string | undefined): Ask | null {
  switch (service) {
    case 'openrouter': return { url: 'https://openrouter.ai/api/v1/key', headers: bearer(key) };
    case 'groq': return { url: 'https://api.groq.com/openai/v1/models', headers: bearer(key) };
    case 'google': return { url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', headers: { 'x-goog-api-key': key } };
    case 'zai': return { url: 'https://api.z.ai/api/paas/v4/models', headers: bearer(key) };
    // Its list of models says no to a wrong token, but not to a wrong old key. Its profile says no to every token.
    case 'kilo': return { url: `https://api.kilo.ai/api/${key.startsWith('eyJ') ? 'profile' : 'gateway/models'}`, headers: bearer(key) };
    case 'agnes': return { url: 'https://apihub.agnes-ai.com/v1/models', headers: bearer(key) };
    case 'freeai': return { url: 'https://www.freeai.com/api/v1/models', headers: bearer(key) };
    case 'cloudflare-workers-ai': return account ? { url: `https://api.cloudflare.com/client/v4/accounts/${account}/ai/models/search?per_page=1`, headers: bearer(key) } : null;
    // A message without words: refused for the key first, and for its emptiness after that.
    case 'nvidia': return model ? { url: 'https://integrate.api.nvidia.com/v1/chat/completions', headers: { ...bearer(key), 'content-type': 'application/json' }, body: { model, messages: [], max_tokens: 1 } } : null;
    default: return null;
  }
}

/** Asks the service itself whether it knows the key. The key goes there and nowhere else, and is not written down. */
export async function checkKey(o: { service: string; key: string; account?: string; model?: string }, fetcher: Fetch = fetch): Promise<KeyCheck> {
  const ask = question(o.service, o.key, o.account, o.model);
  if (!ask) return 'unsure';
  try {
    const r = await fetcher(ask.url, { method: ask.body ? 'POST' : 'GET', headers: ask.headers, ...(ask.body ? { body: JSON.stringify(ask.body) } : {}), redirect: 'error', signal: AbortSignal.timeout(15_000) });
    const text = (await r.text().catch(() => '')).slice(0, 4000);
    // Kilo says 403 to a token that is real but may not read this.
    if (r.status === 401 || (r.status === 403 && o.service !== 'kilo') || /api key not valid|invalid api key/i.test(text)) return 'refused';
    if (r.ok || r.status === 429) return 'works';
    // Here a complaint about the empty message means that the key was taken.
    return o.service === 'nvidia' && (r.status === 400 || r.status === 422) ? 'works' : 'unsure';
  } catch {
    return 'unsure';
  }
}

/** The account of a Cloudflare token, when the token may see exactly one. */
export async function cloudflareAccount(key: string, fetcher: Fetch = fetch): Promise<string | null> {
  try {
    const r = await fetcher('https://api.cloudflare.com/client/v4/accounts?per_page=2', { headers: bearer(key), redirect: 'error', signal: AbortSignal.timeout(15_000) });
    const all = r.ok ? ((await r.json()) as { result?: { id?: string }[] }).result || [] : [];
    return all.length === 1 && /^[0-9a-f]{32}$/.test(all[0].id || '') ? all[0].id! : null;
  } catch {
    return null;
  }
}

const PAGE = (words: string) =>
  `<!doctype html><meta charset="utf-8"><title>Milo</title><body style="font:16px system-ui;display:grid;place-items:center;min-height:90vh;margin:0"><p>${words}</p>`;

/**
 * OpenRouter's own sign-in for programs (PKCE): the browser opens its page, the user says yes there, and this computer
 * gets a key of its own that can be removed at OpenRouter at any time. https://openrouter.ai/docs/guides/overview/auth/oauth
 */
export class OpenRouterSignIn {
  private end: ((why: string) => void) | null = null;
  constructor(private open: (url: string) => Promise<unknown>, private fetcher: Fetch = fetch, private wait = 10 * 60_000) {}

  cancel() {
    this.end?.('The sign-in was cancelled.');
  }

  async key(): Promise<string> {
    this.cancel();
    const verifier = randomBytes(32).toString('base64url');
    const state = randomBytes(16).toString('hex');
    const server = http.createServer();
    try {
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
      });
      const code = new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Nobody finished the sign-in, so Milo stopped waiting.')), this.wait);
        const done = () => { clearTimeout(timer); this.end = null; };
        this.end = (why) => { done(); reject(Error(why)); };
        server.on('request', (req, res) => {
          const url = new URL(req.url || '/', 'http://localhost');
          const given = Buffer.from(url.searchParams.get('state') || '');
          const right = url.pathname === '/callback' && given.length === state.length && timingSafeEqual(given, Buffer.from(state));
          const found = right ? url.searchParams.get('code') : null;
          res.writeHead(found ? 200 : 404, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', connection: 'close' });
          res.end(PAGE(found ? 'OpenRouter is connected. You can close this page and go back to Milo.' : 'Nothing here.'));
          if (found) { done(); resolve(found); }
        });
      });
      // A sign-in that is ended while the browser opens must not count as an unhandled error.
      code.catch(() => {});
      const page = new URL('https://openrouter.ai/auth');
      page.search = new URLSearchParams({ callback_url: `http://localhost:${(server.address() as AddressInfo).port}/callback`, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', key_label: 'Milo', state }).toString();
      await this.open(page.href);
      const r = await this.fetcher('https://openrouter.ai/api/v1/auth/keys', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: await code, code_verifier: verifier, code_challenge_method: 'S256' }), redirect: 'error', signal: AbortSignal.timeout(20_000) });
      const key = r.ok ? ((await r.json()) as { key?: unknown }).key : null;
      if (typeof key !== 'string' || !key) throw Error('OpenRouter did not give Milo a key. Try again, or paste a key.');
      return key;
    } finally {
      this.end = null;
      server.close();
      server.closeAllConnections();
    }
  }
}

type Hands = {
  /** A free model of the service that exists now, for one that can only be asked with a model. */
  model(service: string): string | undefined;
  /** Switches the service on, if it is off. */
  use(service: string): Promise<void>;
  /** Gives the key to OpenCode, the only place that keeps it. */
  keep(service: string, key: string, fields: Record<string, string>): Promise<unknown>;
};
/** A key goes to its own service first, and to OpenCode only when that service did not refuse it. */
export async function handOver(hands: Hands, o: { service: string; key: string; account?: string }, fetcher: Fetch = fetch): Promise<Omit<FreeConnected, 'view'>> {
  if (!ONLINE_SOURCES.some((s) => s.id === o.service)) throw Error('Milo does not know this service.');
  const cloudflare = o.service === 'cloudflare-workers-ai';
  const account = cloudflare ? o.account || (await cloudflareAccount(o.key, fetcher)) || undefined : undefined;
  if (cloudflare && !account) return { state: 'account', sure: false };
  // Before a key is there, OpenCode may not list the service's models: then those of Milo's own list, until one still exists.
  let said: KeyCheck = 'unsure';
  for (const model of new Set([hands.model(o.service), ...listedOf(o.service)])) {
    said = await checkKey({ service: o.service, key: o.key, account, model }, fetcher);
    if (said !== 'unsure' || o.service !== 'nvidia') break;
  }
  if (said === 'refused') return { state: 'refused', sure: true };
  await hands.use(o.service);
  await hands.keep(o.service, o.key, account ? { accountId: account } : {});
  return { state: 'connected', sure: said === 'works' };
}
