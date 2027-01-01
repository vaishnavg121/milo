import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createDecipheriv } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { build } from 'esbuild';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { PageService, type PageChat } from '../../src/main/share/pageService';
import { identityOf } from '../../src/main/share/seal';
import { pageContent } from '../../src/shared/page';
import { OwnBoxes } from '../../src/main/share/ownBox';
import { ShareService } from '../../src/main/share/shareService';

// The real page in Cloudflare's own runtime on this computer.
let relay: Miniflare, url = '', folder = '';
before(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'milo-page-'));
  const out = await build({ entryPoints: [path.join(import.meta.dirname, '../src/worker.ts')], bundle: true, write: false, format: 'esm', target: 'es2023', loader: { '.html': 'text' } });
  relay = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: out.outputFiles[0].text, compatibilityDate: '2026-12-01',
    durableObjects: { ROOMS: { className: 'Room', useSQLite: true }, SHARES: { className: 'Share', useSQLite: true }, PAGES: { className: 'Page', useSQLite: true } },
  }));
  url = (await relay.ready).href.replace(/\/$/, '');
});
after(async () => {
  await relay.dispose();
  await rm(folder, { recursive: true, force: true, maxRetries: 5 });
});
const said = (n: number): PageChat['messages'] => Array.from({ length: n }, (_, i) => ({ role: i % 2 ? 'assistant' as const : 'user' as const, by: i % 2 ? 'Codex' : '', text: `words ${i}`, at: '2027-01-01T10:00:00.000Z', files: [] }));
function milo(chats: Record<string, PageChat>, secret = new Uint8Array(randomBytes(32)), more: { address?: string; fetch?: typeof fetch; files?: Record<string, Buffer>; kept?: Map<string, unknown> } = {}) {
  const kept = more.kept || new Map<string, unknown>();
  const service = new PageService({
    store: { get: (k, f) => structuredClone(kept.has(k) ? (kept.get(k) as typeof f) : f), set: (k, v) => void kept.set(k, structuredClone(v)) },
    identity: async () => identityOf(secret), chat: (id) => chats[id] || null, original: async (id) => more.files?.[id] || null, picture: (b) => (b[0] === 0x89 ? 'image/png' : ''),
    address: () => more.address ?? url.replace(/^http/, 'ws'), view: async () => 'a<script type="application/json" id="chat"></script>b', changed: () => {}, fetch: more.fetch, laterMs: 30,
  });
  return { service, kept, secret };
}
/** As the page does it in a browser. */
async function read(link: string) {
  const [, name, key] = /\/s\/([0-9a-f]{40})#([\w-]{43})$/.exec(link)!;
  const answer = await fetch(`${url}/s/${name}/data`);
  if (!answer.ok) return answer.status;
  const sealed = Buffer.from(await answer.arrayBuffer());
  const lock = createDecipheriv('aes-256-gcm', Buffer.from(key, 'base64url'), sealed.subarray(0, 12)).setAAD(Buffer.from(`milo page 1 ${name}`)).setAuthTag(sealed.subarray(-16));
  return pageContent.parse(JSON.parse(gunzipSync(Buffer.concat([lock.update(sealed.subarray(12, -16)), lock.final()])).toString()));
}

// The first Milo that puts a page there owns the relay, so the tests share one secret.
const mine = new Uint8Array(randomBytes(32));
test('a link opens a copy, which is brought up to date and taken away', async () => {
  const chats = { c: { title: 'Bonds <b>', messages: said(2) } };
  const { service } = milo(chats, mine);
  const [page] = (await service.share('c', false)).pages;
  assert.ok(page.link.startsWith(`${url}/s/`));
  const copy = await read(page.link);
  assert.ok(typeof copy === 'object');
  assert.deepEqual([copy.title, copy.messages.map((m) => m.text)], ['Bonds <b>', ['words 0', 'words 1']]);
  // The same chat has one link.
  assert.equal((await service.share('c', false)).pages.length, 1);
  chats.c.messages = said(5);
  assert.equal((await service.view()).pages[0].newer, 3);
  const now = (await service.update(page.page)).pages[0];
  assert.deepEqual([now.link, now.newer, now.messages], [page.link, 0, 5]);
  assert.equal(((await read(page.link)) as { messages: unknown[] }).messages.length, 5);
  assert.deepEqual((await service.stop(page.page)).pages, []);
  assert.equal(await read(page.link), 404);
  // The chat can be shared again, at another link.
  const again = (await service.share('c', false)).pages[0];
  assert.notEqual(again.page, page.page);
  await service.forget('c');
  assert.equal(await read(again.link), 404);
});
test('what lies online says nothing, and the page around it is locked down', async () => {
  const { service } = milo({ c: { title: 'A secret title', messages: [{ role: 'user', by: '', text: 'secret words '.repeat(40), at: '', files: [] }] } }, mine);
  const [page] = (await service.share('c', false)).pages;
  const [address] = page.link.split('#');
  const bytes = Buffer.from(await (await fetch(`${address}/data`)).arrayBuffer());
  assert.ok(!/secret|title|messages/i.test(bytes.toString('latin1')));
  const shell = await fetch(address);
  const html = await shell.text();
  assert.match(shell.headers.get('content-security-policy')!, /default-src 'none'; script-src 'sha256-[^']+'; .*connect-src 'self'.*frame-ancestors 'none'/);
  assert.deepEqual([shell.headers.get('referrer-policy'), shell.headers.get('x-robots-tag')], ['no-referrer', 'noindex, nofollow']);
  assert.ok(html.includes('id="root"') && !html.includes('secret'));
  // A wrong name looks the same until the chat is asked for.
  assert.equal(await read(`${url}/s/${'0'.repeat(40)}#${'a'.repeat(43)}`), 404);
  assert.deepEqual(await (await fetch(`${url}/s`)).json(), { milo: 'page', version: 1 });
  await service.stop(page.page);
});
test('files go along only when asked for, and a large chat goes in parts', async () => {
  const messages = said(2);
  messages[0].files = [{ id: 'p', name: 'chart.png' }, { id: 'big', name: 'film.mp4' }, { id: 'no', name: 'keys.env' }];
  const files = { p: Buffer.concat([Buffer.from([0x89]), randomBytes(4_000_000)]), big: Buffer.alloc(17 * 1024 * 1024) };
  const { service } = milo({ c: { title: 'T', messages } }, mine, { files });
  const [without] = (await service.share('c', false)).pages;
  const first = await read(without.link);
  assert.ok(typeof first === 'object');
  assert.deepEqual([first.messages[0].files, first.messages[0].kept], [[], 3]);
  await service.update(without.page, true);
  const second = await read(without.link);
  assert.ok(typeof second === 'object');
  assert.deepEqual(second.messages[0].files.map((f) => [f.name, f.mime, f.size]), [['chart.png', 'image/png', 4_000_001]]);
  assert.ok(Buffer.from(second.messages[0].files[0].data, 'base64').equals(files.p));
  assert.equal(second.messages[0].kept, 2);
  await service.stop(without.page);
});
test('nobody else changes a page or brings something new into this relay', async () => {
  const owner = milo({ c: { title: 'T', messages: said(2) } }, mine);
  const [page] = (await owner.service.share('c', false)).pages;
  const stranger = milo({ c: { title: 'Bad', messages: said(2) } });
  await assert.rejects(stranger.service.share('c', false), /belong to another Milo/);
  assert.deepEqual((await stranger.service.view()).pages, []);
  // Not with the owner's public key either, and nothing old is taken twice.
  const calls: [string, RequestInit][] = [];
  const spy = milo({ c: { title: 'T', messages: said(3) } }, mine, { kept: owner.kept, fetch: (async (u: string, init: RequestInit) => (calls.push([u, init]), fetch(u, init))) as typeof fetch });
  await spy.service.update(page.page);
  const [to, init] = calls[0];
  assert.equal((await fetch(to, init)).status, 412);
  assert.equal((await fetch(to, { ...init, body: new Uint8Array(9) })).status, 403);
  assert.equal((await fetch(to, { ...init, method: 'DELETE', body: undefined })).status, 403);
  assert.equal(((await read(page.link)) as { messages: unknown[] }).messages.length, 3);
  // The same for boxes of collaborators: the owner may, a stranger may not.
  const people = (secret: Uint8Array, name: string) => new ShareService({
    store: { get: (_k, f) => f, set: () => {} }, file: path.join(folder, `${name}.key`), protect: { seal: async (t) => Buffer.from(t), open: async () => Buffer.from(secret).toString('base64') }, folder: path.join(folder, name),
    chat: () => ({ title: 'T', updatedAt: '1', messages: [], folder: null }), refuse: () => null, clean: (t) => t, label: () => '', group: () => null, relay: () => url.replace(/^http/, 'ws'), changed: () => {}, lookMs: 40, original: async () => null,
    own: new OwnBoxes(path.join(folder, `${name}-own`), { get: () => 0, set: () => {} }), begin: async () => '',
  });
  const { writeFile } = await import('node:fs/promises');
  for (const [secret, name, state] of [[mine, 'owner', 'ready'], [new Uint8Array(randomBytes(32)), 'stranger', 'wrong']] as const) {
    await writeFile(path.join(folder, `${name}.key`), 'x');
    const s = people(secret, name);
    s.set({ name });
    await s.share('c');
    for (let i = 0; i < 200 && s.view().mine[0].state !== state; i++) await new Promise((r) => setTimeout(r, 25));
    assert.equal(s.view().mine[0].state, state, `${name}: ${s.view().mine[0].error}`);
    s.close();
  }
  await owner.service.stop(page.page);
});
test('without a connection nothing is lost: the end comes later, and an old relay is named', async () => {
  let away = false;
  const flaky = (async (u: string, init: RequestInit) => { if (away) throw Error('offline'); return fetch(u, init); }) as typeof fetch;
  const { service, kept } = milo({ c: { title: 'T', messages: said(2) } }, mine, { fetch: flaky });
  const [page] = (await service.share('c', false)).pages;
  away = true;
  await assert.rejects(service.update(page.page), /cannot reach your Cloudflare/);
  assert.equal((await service.stop(page.page)).pages[0].ending, true);
  away = false;
  for (let i = 0; i < 100 && (await service.view()).pages.length; i++) await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual((kept.get('share.pages') as unknown[]), []);
  assert.equal(await read(page.link), 404);
  const old = milo({ c: { title: 'T', messages: said(2) } }, mine, { fetch: (async () => new Response('Not found', { status: 404 })) as typeof fetch });
  await assert.rejects(old.service.share('c', false), /Set it up once more/);
  await assert.rejects(milo({ c: { title: 'T', messages: said(2) } }, mine, { address: '' }).service.share('c', false), /free Cloudflare account/);
  await assert.rejects(milo({ c: { title: 'T', messages: [] } }, mine).service.share('c', false), /nothing in this chat/);
});
test('a file holds the chat as text that is never read as tags', async () => {
  const { service } = milo({ c: { title: 'T', messages: [{ role: 'user', by: '', text: '</script><script>alert(1)</script>&amp;', at: '', files: [] }] } }, mine);
  const { html } = await service.file('c', false);
  const inside = /id="chat">(.*)<\/script>b$/s.exec(html)![1];
  assert.ok(!/[<>&]/.test(inside));
  assert.equal(pageContent.parse(JSON.parse(inside)).messages[0].text, '</script><script>alert(1)</script>&amp;');
});
