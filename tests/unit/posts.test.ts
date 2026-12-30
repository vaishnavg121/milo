// Posts for LinkedIn and X: counting, the services' answers, and each one out only once. No test talks to a real service.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Places, Refused, type Token } from '../../src/main/posts/places';
import { PostService, alike, type PostRules } from '../../src/main/posts/service';
import { PluginSecrets } from '../../src/main/pluginSecrets';
import { POST_BACK, hasLink, postLength, wrongPost, xCost, xPage } from '../../src/shared/posts';

test('lengths as each service counts them', () => {
  assert.equal(postLength('Hello', 'x'), 5);
  assert.equal(postLength('See https://example.com/a/very/long/address?with=things now', 'x'), 4 + 23 + 4);
  assert.equal(postLength('日本', 'x'), 4);
  assert.equal(postLength('Hi 👩‍💻', 'x'), 5);
  assert.equal(postLength('It’s “fine” – really…', 'x'), 22);
  assert.equal(postLength('日本 👋', 'linkedin'), 5);
  assert.equal(wrongPost('a'.repeat(280), 'x'), '');
  assert.match(wrongPost('a'.repeat(283), 'x'), /3 characters too long for X/);
  assert.match(wrongPost('  ', 'linkedin'), /no text/);
  assert.equal(hasLink('Read milo.dev today'), true);
  assert.equal(hasLink('Version 2.0 is out. Now test'), false);
  assert.ok(xCost('See https://a.com') > xCost('See it'));
  assert.equal(xPage('a & b\n#c'), 'https://x.com/intent/tweet?text=a%20%26%20b%0A%23c');
});

test('the same post is known again, also with shortened links', () => {
  assert.ok(alike('Tea &amp; code https://t.co/abc', 'Tea & code https://example.com/x'));
  assert.ok(!alike('Tea', 'Tea and code'));
});

type Answer = { status?: number; body?: unknown; headers?: Record<string, string> } | 'dead';
function service(answers: Record<string, Answer | Answer[]>) {
  const calls: { url: string; method: string; headers: Record<string, string>; body: string }[] = [];
  const fake = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method || 'GET', headers: (init.headers || {}) as Record<string, string>, body: typeof init.body === 'string' ? init.body : '' });
    const key = Object.keys(answers).filter((k) => url.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    const given = answers[key];
    const a = Array.isArray(given) ? (given.length > 1 ? given.shift()! : given[0]) : given;
    if (!a || a === 'dead') throw new TypeError('fetch failed');
    return new Response(a.body === undefined ? null : JSON.stringify(a.body), { status: a.status || 200, headers: a.headers });
  }) as unknown as typeof fetch;
  return { places: new Places(fake), calls };
}
const token = (more: Partial<Token> = {}): Token => ({ access: 'acc', until: null, me: '42', name: 'Ann', ...more });

test('LinkedIn: a text and a picture in its own form, and its number afterwards', async () => {
  const s = service({
    'https://api.linkedin.com/v2/assets': { body: { value: { asset: 'urn:li:digitalmediaAsset:1', uploadMechanism: { 'com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest': { uploadUrl: 'https://www.linkedin.com/dms-uploads/1' } } } } },
    'https://www.linkedin.com/dms-uploads/1': { status: 201 },
    'https://api.linkedin.com/v2/ugcPosts': { status: 201, body: {}, headers: { 'x-restli-id': 'urn:li:share:7' } },
  });
  const out = await s.places.post('linkedin', token(), 'Hello', { bytes: Buffer.from('p'), mime: 'image/png' }, 'k');
  assert.equal(out.url, 'https://www.linkedin.com/feed/update/urn:li:share:7');
  const sent = JSON.parse(s.calls.at(-1)!.body);
  assert.equal(sent.author, 'urn:li:person:42');
  assert.equal(sent.specificContent['com.linkedin.ugc.ShareContent'].shareCommentary.text, 'Hello');
  assert.equal(sent.specificContent['com.linkedin.ugc.ShareContent'].media[0].media, 'urn:li:digitalmediaAsset:1');
  // The sign-in never goes to an address outside LinkedIn.
  const bad = service({ 'https://api.linkedin.com/v2/assets': { body: { value: { asset: 'a', uploadMechanism: { 'com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest': { uploadUrl: 'https://linkedin.com.evil.example/1' } } } } } });
  await assert.rejects(bad.places.post('linkedin', token(), 'Hello', { bytes: Buffer.from('p'), mime: 'image/png' }, 'k'), Refused);
  assert.equal(bad.calls.length, 1);
});

test('X: made pictures are marked, a clear no is a no, and silence is no answer', async () => {
  const s = service({ 'https://api.x.com/2/media/upload': { body: { data: { id: '9' } } }, 'https://api.x.com/2/tweets': { status: 201, body: { data: { id: '77', text: 'Hi' } } } });
  assert.equal((await s.places.post('x', token(), 'Hi', { bytes: Buffer.from('p'), mime: 'image/png' }, 'key-1')).url, 'https://x.com/i/web/status/77');
  assert.deepEqual(JSON.parse(s.calls.at(-1)!.body), { text: 'Hi', media: { media_ids: ['9'] }, made_with_ai: true });
  assert.equal(s.calls.at(-1)!.headers['idempotency-key'], 'key-1');
  const is = async (a: Answer) => service({ 'https://api.x.com/2/tweets': a }).places.post('x', token(), 'Hi', null, 'k').then(() => null, (e: Error) => e);
  assert.ok((await is({ status: 401, body: {} }) as Refused).again);
  assert.match((await is({ status: 402, body: {} }))!.message, /credits/);
  assert.match((await is({ status: 403, body: { detail: 'You are not allowed.' } }))!.message, /You are not allowed/);
  for (const nobodyKnows of ['dead' as const, { status: 503, body: {} }]) assert.ok(!((await is(nobodyKnows)) instanceof Refused));
});

const plain = { encrypt: async (v: string) => Buffer.from(v), decrypt: async (v: Buffer) => v.toString('utf8'), valid: () => true };
async function fixture(answers: Record<string, Answer | Answer[]>, rules: PostRules = { post: 'yes', unsaid: 'hold' }) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-posts-'));
  const saved = new Map<string, string>();
  const repo = { setting: (k: string, d: unknown) => (saved.has(k) ? JSON.parse(saved.get(k)!) : d), saveSetting: (k: string, v: unknown) => void saved.set(k, JSON.stringify(v)) };
  const web = service(answers);
  const secrets = new PluginSecrets(path.join(root, 'secrets'), plain);
  let now = new Date(2027, 0, 4, 9);
  let back: (q: Record<string, string>) => void = () => {};
  const opened: string[] = [], asked: { id: string; text: string; tell: boolean }[] = [], settled: string[] = [], told: string[] = [];
  const make = async () => {
    const s = new PostService(repo as never, {
      secrets, places: web.places, changed: () => {}, now: () => now, open: async (url) => void opened.push(url),
      loopback: (async () => {
        let cancel = () => {};
        const result = new Promise<URLSearchParams>((resolve, reject) => { back = (q) => resolve(new URLSearchParams(q)); cancel = () => reject(Error('Sign-in was cancelled.')); });
        result.catch(() => {});
        return { redirect: '', result, cancel };
      }) as never,
    });
    await s.begin({ rules: () => rules, folder: () => root, ask: (p, text, tell) => void asked.push({ id: p.id, text, tell }), settled: (p) => void settled.push(p.id), tell: (_p, _k, title) => void told.push(title) });
    return s;
  };
  const f = {
    s: await make(), root, web, opened, asked, settled, told, secrets, saved,
    answer: (q: Record<string, string>) => back(q),
    later: (hours: number) => (now = new Date(now.getTime() + hours * 3_600_000)),
    tick: () => f.s.tick(now),
    reopen: async () => void (f.s = await make()),
    signedIn: async (place: 'linkedin' | 'x', t: Partial<Token> = {}) => {
      await secrets.set(place, 'app', JSON.stringify({ id: 'client-1', secret: 'secret-1' }));
      await secrets.set(place, 'token', JSON.stringify(token(t)));
      repo.saveSetting('posts.accounts', { [place]: { name: 'Ann', until: null, note: '' } });
      await f.reopen();
    },
    draft: (place: 'linkedin' | 'x' = 'linkedin', text = 'A thought.', run = 'run-1', picture?: string) => (f.s.take('r1', run, place, text, picture), f.s.view().posts[0]),
    end: () => rm(root, { recursive: true, force: true }),
  };
  return f;
}
const LINKED = { 'https://api.linkedin.com/v2/ugcPosts': { status: 201, body: {}, headers: { 'x-restli-id': 'urn:li:share:7' } } };

test('signing in with the user’s own app: only the right answer counts, and nothing secret is shown', async () => {
  const f = await fixture({ 'https://www.linkedin.com/oauth/v2/accessToken': { body: { access_token: 'tok', expires_in: 5_184_000 } }, 'https://api.linkedin.com/v2/userinfo': { body: { sub: '42', name: 'Ann' } } });
  const settle = async () => { for (let i = 0; i < 200 && f.s.account('linkedin').connecting; i++) await new Promise((r) => setTimeout(r, 5)); };
  try {
    await assert.rejects(f.s.connect('linkedin', { id: 'client-1' }), /client secret/);
    await f.s.connect('linkedin', { id: 'client-1', secret: 'secret-1' });
    const url = new URL(f.opened[0]);
    assert.equal(url.searchParams.get('redirect_uri'), POST_BACK.linkedin);
    assert.ok(!f.opened[0].includes('secret-1'));
    f.answer({ code: 'c', state: 'another' });
    await settle();
    assert.equal(f.s.account('linkedin').connected, false);
    assert.match(f.s.account('linkedin').note, /came back changed/);
    await f.s.connect('linkedin');
    f.answer({ code: 'c', state: new URL(f.opened[1]).searchParams.get('state')! });
    await settle();
    const a = f.s.account('linkedin');
    assert.equal(a.connected, true);
    assert.equal(a.name, 'Ann');
    assert.ok(a.until);
    assert.ok(!/tok|secret-1|client-1/.test(JSON.stringify(f.s.view()) + [...f.saved.values()].join()));
    f.later(24 * 61);
    assert.equal(f.s.account('linkedin').connected, false);
    assert.match(f.s.account('linkedin').note, /is over/);
    await f.s.disconnect('linkedin');
    assert.equal(await f.secrets.get('linkedin', 'token'), null);
  } finally {
    await f.end();
  }
});

test('a post goes out once, as the user left it', async () => {
  const f = await fixture(LINKED);
  try {
    await f.signedIn('linkedin');
    const p = f.draft();
    assert.equal(f.asked.length, 1);
    // Nothing goes out without the yes.
    f.later(5);
    await f.tick();
    assert.equal(f.web.calls.length, 0);
    await Promise.all([f.s.send(p.id, 'A better thought.'), f.s.send(p.id)]);
    assert.equal(f.web.calls.length, 1);
    assert.match(f.web.calls[0].body, /A better thought/);
    const out = f.s.view().posts[0];
    assert.equal(out.state, 'posted');
    assert.equal(out.first, 'A thought.');
    assert.deepEqual(f.settled, [p.id]);
    // The same run brings no second draft, and the next one hears that the words are old.
    f.s.take('r1', 'run-1', 'linkedin', 'Again');
    assert.equal(f.s.view().posts.length, 1);
    assert.match(f.draft('linkedin', 'A better  thought.', 'run-2').note, /written before/);
  } finally {
    await f.end();
  }
});

test('nobody knows whether it is out: the user is asked, and Milo never sends it by itself', async () => {
  const f = await fixture({ 'https://api.linkedin.com/v2/ugcPosts': 'dead' }, { post: 'self', unsaid: 'post' });
  try {
    await f.signedIn('linkedin');
    const p = f.draft();
    await f.s.send(p.id);
    assert.equal(f.s.view().posts[0].state, 'unsure');
    f.later(30);
    await f.tick();
    await assert.rejects(f.s.send(p.id), /First say whether/);
    assert.equal(f.web.calls.length, 1);
    f.s.notThere(p.id);
    assert.equal(f.s.view().posts[0].state, 'draft');
    f.later(30);
    await f.tick();
    assert.equal(f.web.calls.length, 1);
    // Closed in the middle of posting is the same.
    f.saved.set('posts.all', JSON.stringify([{ ...f.s.view().posts[0], state: 'posting' }]));
    await f.reopen();
    assert.equal(f.s.view().posts[0].state, 'unsure');
  } finally {
    await f.end();
  }
});

test('by itself only after a while, and not when it is too late or has something wrong', async () => {
  const f = await fixture(LINKED, { post: 'self', unsaid: 'hold' });
  try {
    await f.signedIn('linkedin');
    f.draft();
    await f.tick();
    assert.equal(f.web.calls.length, 0);
    f.later(0.6);
    await f.tick();
    assert.equal(f.web.calls.length, 1);
    assert.deepEqual(f.told, ['Posted on LinkedIn']);
    assert.equal(f.draft('linkedin', 'b'.repeat(3001), 'run-2').from, undefined);
    assert.equal(f.draft('linkedin', 'password: hunter2222', 'run-3').from, undefined);
    f.draft('linkedin', 'Late', 'run-4');
    f.later(8);
    await f.tick();
    assert.equal(f.web.calls.length, 1);
    assert.match(f.s.view().posts[0].note, /closed/);
    const held = f.draft('linkedin', 'Held', 'run-5');
    f.s.hold(held.id);
    f.later(1);
    await f.tick();
    assert.equal(f.web.calls.length, 1);
  } finally {
    await f.end();
  }
});

test('no answer: one reminder, dropped, or posted, as the user chose', async () => {
  const hold = await fixture(LINKED), drop = await fixture(LINKED, { post: 'yes', unsaid: 'drop' }), post = await fixture(LINKED, { post: 'yes', unsaid: 'post' }), mine = await fixture(LINKED, { post: 'me', unsaid: 'post' });
  try {
    for (const f of [hold, drop, post, mine]) {
      await f.signedIn('linkedin');
      f.draft();
      f.later(4);
      await f.tick();
    }
    assert.deepEqual([hold, drop, post, mine].map((f) => f.web.calls.length), [0, 0, 1, 0]);
    for (const f of [hold, drop]) for (let i = 0; i < 4; i++) { f.later(10); await f.tick(); }
    assert.equal(hold.asked.filter((a) => a.tell).length, 2);
    assert.equal(hold.s.view().posts[0].state, 'draft');
    assert.equal(drop.s.view().posts[0].state, 'dropped');
  } finally {
    for (const f of [hold, drop, post, mine]) await f.end();
  }
});

test('X: never above the amount, sign-ins renewed once, and Milo can look', async () => {
  const f = await fixture({
    'https://api.x.com/2/oauth2/token': { body: { access_token: 'new', refresh_token: 'r2', expires_in: 7200 } },
    'https://api.x.com/2/tweets': [{ status: 403, body: { detail: 'No.' } }, { status: 201, body: { data: { id: '1' } } }, 'dead'],
    'https://api.x.com/2/users/42/tweets': { body: { data: [{ id: '5', text: 'Third' }] } },
  });
  try {
    await f.signedIn('x', { refresh: 'r1', until: new Date(2027, 0, 4, 8).getTime() });
    const p = f.draft('x', 'First');
    await f.s.send(p.id);
    assert.match(f.s.view().posts[0].note, /set no amount/);
    assert.equal(f.web.calls.filter((c) => c.url.endsWith('/tweets')).length, 0);
    f.s.setMoney(0.07);
    await f.s.send(p.id);
    // Refused for sure, so it cost nothing.
    assert.equal(f.s.money().spent, 0);
    assert.match(f.s.view().posts[0].note, /No\./);
    await f.s.send(p.id);
    assert.equal(f.s.money().spent, 0.015);
    assert.equal(f.web.calls.filter((c) => c.url.includes('oauth2')).length, 1);
    const kept = JSON.parse((await f.secrets.get('x', 'token'))!);
    assert.deepEqual([kept.refresh, kept.me, kept.name], ['r2', '42', 'Ann']);
    const link = f.draft('x', 'See https://a.com', 'run-2');
    await f.s.send(link.id);
    assert.match(f.s.view().posts[0].note, /go above your 0\.07 dollars/);
    const third = f.draft('x', 'Third', 'run-3');
    await f.s.send(third.id);
    assert.equal(f.s.view().posts[0].state, 'unsure');
    assert.equal(f.s.money().spent, 0.03);
    await f.s.look(third.id);
    assert.equal(f.s.view().posts[0].url, 'https://x.com/i/web/status/5');
  } finally {
    await f.end();
  }
});

test('a picture goes along only from the folder of its run', async () => {
  const f = await fixture(LINKED);
  try {
    await f.signedIn('linkedin');
    const p = f.draft('linkedin', 'With a picture', 'run-1', 'picture.jpg');
    await f.s.send(p.id);
    assert.match(f.s.view().posts[0].note, /not there any more/);
    assert.equal(f.web.calls.length, 0);
    await writeFile(path.join(f.root, 'picture.jpg'), 'x');
    assert.equal((await f.s.shown(p.id))!.mime, 'image/jpeg');
    f.s.bare(p.id);
    await f.s.send(p.id);
    assert.equal(f.s.view().posts[0].state, 'posted');
  } finally {
    await f.end();
  }
});
