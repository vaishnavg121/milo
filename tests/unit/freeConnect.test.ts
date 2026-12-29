import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { checkKey, cloudflareAccount, handOver, OpenRouterSignIn } from '../../src/main/freeConnect';
import { ONLINE_SOURCES } from '../../src/shared/freeSources';

const says = (status: number, body: unknown = {}) => {
  const asked: { url: string; init: RequestInit }[] = [];
  return { asked, fetch: async (url: string, init: RequestInit) => (asked.push({ url, init }), new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })) };
};
const ACCOUNT = '1234567890abcdef1234567890abcdef';

test('every service is asked at its own address, and the key is in no address', async () => {
  const hosts: Record<string, string> = { nvidia: 'integrate.api.nvidia.com', zai: 'api.z.ai', openrouter: 'openrouter.ai', kilo: 'api.kilo.ai', google: 'generativelanguage.googleapis.com', groq: 'api.groq.com', 'cloudflare-workers-ai': 'api.cloudflare.com', agnes: 'apihub.agnes-ai.com', freeai: 'www.freeai.com' };
  for (const s of ONLINE_SOURCES) {
    const f = says(200);
    assert.equal(await checkKey({ service: s.id, key: 'SECRET-KEY', account: ACCOUNT, model: 'a/b' }, f.fetch), 'works', s.id);
    assert.equal(f.asked.length, 1);
    const url = new URL(f.asked[0].url);
    assert.deepEqual([url.protocol, url.host], ['https:', hosts[s.id]]);
    assert.doesNotMatch(url.href, /SECRET/);
    assert.equal(f.asked[0].init.redirect, 'error', 'the key does not follow to another address');
    assert.equal(await checkKey({ service: s.id, key: 'k', account: ACCOUNT, model: 'a/b' }, says(401).fetch), 'refused', s.id);
  }
});

test('only a clear no is a no', async () => {
  const check = (service: string, status: number, body: unknown = {}) => checkKey({ service, key: 'k', model: 'a/b' }, says(status, body).fetch);
  assert.equal(await check('google', 400, { error: { message: 'API key not valid. Please pass a valid API key.' } }), 'refused');
  assert.equal(await check('groq', 429), 'works', 'a used-up limit belongs to a real key');
  assert.equal(await check('groq', 500), 'unsure');
  assert.equal(await check('nvidia', 422), 'works', 'only the empty message was refused');
  assert.equal(await check('nvidia', 410), 'unsure', 'the model is gone, which says nothing about the key');
  assert.equal(await checkKey({ service: 'groq', key: 'k' }, async () => { throw Error('offline'); }), 'unsure');
  // Nothing to ask with: no guess.
  assert.equal(await checkKey({ service: 'nvidia', key: 'k' }, says(200).fetch), 'unsure');
  assert.equal(await checkKey({ service: 'cloudflare-workers-ai', key: 'k' }, says(200).fetch), 'unsure');
});

test('Kilo’s two kinds of key are asked in the place that knows them', async () => {
  for (const [key, address] of [['kilo_pat_abc', 'https://api.kilo.ai/api/gateway/models'], ['eyJa.eyJb.c', 'https://api.kilo.ai/api/profile']]) {
    const f = says(200);
    assert.equal(await checkKey({ service: 'kilo', key }, f.fetch), 'works');
    assert.equal(f.asked[0].url, address);
  }
  assert.equal(await checkKey({ service: 'kilo', key: 'kilo_pat_abc' }, says(401, { error: 'invalid_token' }).fetch), 'refused');
  assert.equal(await checkKey({ service: 'kilo', key: 'kilo_pat_abc' }, says(403, { error: 'insufficient_scope' }).fetch), 'unsure');
});

test('Cloudflare’s account is taken only when there is exactly one', async () => {
  assert.equal(await cloudflareAccount('k', says(200, { result: [{ id: ACCOUNT }] }).fetch), ACCOUNT);
  assert.equal(await cloudflareAccount('k', says(200, { result: [{ id: ACCOUNT }, { id: ACCOUNT }] }).fetch), null);
  assert.equal(await cloudflareAccount('k', says(200, { result: [] }).fetch), null);
  assert.equal(await cloudflareAccount('k', says(403).fetch), null);
});

test('OpenRouter’s sign-in: only the right answer from the browser counts', async () => {
  let challenge = '';
  const f = { asked: [] as any[], fetch: async (url: string, init: RequestInit) => (f.asked.push({ url, body: JSON.parse(String(init.body)) }), new Response(JSON.stringify({ key: 'sk-or-v1-new' }))) };
  const answers: number[] = [];
  const signIn = new OpenRouterSignIn(async (address) => {
    const page = new URL(address);
    assert.equal(page.origin + page.pathname, 'https://openrouter.ai/auth');
    const back = page.searchParams.get('callback_url')!;
    assert.match(back, /^http:\/\/localhost:\d+\/callback$/);
    challenge = page.searchParams.get('code_challenge')!;
    const visit = async (query: string) => answers.push((await fetch(`${back.replace('localhost', '127.0.0.1')}?${query}`)).status);
    void (async () => {
      await visit('code=stolen');
      await visit(`code=stolen&state=${'0'.repeat(32)}`);
      await visit(`code=right&state=${page.searchParams.get('state')}`);
    })();
  }, f.fetch);
  assert.equal(await signIn.key(), 'sk-or-v1-new');
  assert.deepEqual(answers.slice(0, 2), [404, 404]);
  assert.equal(f.asked.length, 1);
  assert.equal(f.asked[0].body.code, 'right');
  assert.equal(createHash('sha256').update(f.asked[0].body.code_verifier).digest('base64url'), challenge);
});

test('OpenRouter’s sign-in ends when it is stopped, when nobody comes, and when no key arrives', async () => {
  const stopped = new OpenRouterSignIn(async () => void setTimeout(() => stopped.cancel(), 20), says(200).fetch);
  await assert.rejects(stopped.key(), /cancelled/);
  await assert.rejects(new OpenRouterSignIn(async () => {}, says(200).fetch, 30).key(), /stopped waiting/);
  const none = new OpenRouterSignIn(async (address) => {
    const page = new URL(address);
    void fetch(`${page.searchParams.get('callback_url')!.replace('localhost', '127.0.0.1')}?code=c&state=${page.searchParams.get('state')}`).catch(() => {});
  }, says(403).fetch);
  await assert.rejects(none.key(), /did not give Milo a key/);
});

test('OpenCode gets a key only when its service did not refuse it', async () => {
  const did: unknown[] = [];
  const hands = { model: () => 'a/b', use: async (s: string) => void did.push(['use', s]), keep: async (...all: unknown[]) => void did.push(['keep', ...all]) };
  assert.deepEqual(await handOver(hands, { service: 'groq', key: 'k' }, says(401).fetch), { state: 'refused', sure: true });
  assert.deepEqual(did, [], 'a refused key goes nowhere');
  assert.deepEqual(await handOver(hands, { service: 'agnes', key: 'k' }, says(200).fetch), { state: 'connected', sure: true });
  assert.deepEqual(did.splice(0), [['use', 'agnes'], ['keep', 'agnes', 'k', {}]]);
  assert.deepEqual(await handOver(hands, { service: 'groq', key: 'k' }, says(503).fetch), { state: 'connected', sure: false });
  did.length = 0;
  // Cloudflare: without an account number the key waits for one.
  assert.deepEqual(await handOver(hands, { service: 'cloudflare-workers-ai', key: 'k' }, says(403).fetch), { state: 'account', sure: false });
  assert.deepEqual(did, []);
  assert.equal((await handOver(hands, { service: 'cloudflare-workers-ai', key: 'k', account: ACCOUNT }, says(200).fetch)).state, 'connected');
  assert.deepEqual(did.at(-1), ['keep', 'cloudflare-workers-ai', 'k', { accountId: ACCOUNT }]);
  // NVIDIA is asked with a model of Milo's list, and with the next one when that model is gone.
  const models: string[] = [];
  const nvidia = async (_: string, init: RequestInit) => (models.push(JSON.parse(String(init.body)).model), new Response('{}', { status: models.length === 1 ? 410 : 422 }));
  assert.deepEqual(await handOver({ ...hands, model: () => undefined }, { service: 'nvidia', key: 'k' }, nvidia), { state: 'connected', sure: true });
  assert.equal(new Set(models).size, 2);
  await assert.rejects(handOver(hands, { service: 'someone', key: 'k' }, says(200).fetch), /does not know/);
});
