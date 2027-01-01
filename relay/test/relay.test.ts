import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { newKeys } from '../../src/shared/phoneChannel';
import { readInvite } from '../../src/shared/phone';
import { PhoneLink, type LinkState } from '../../src/shared/phoneClient';
import { PhoneService } from '../../src/main/phone/phoneService';

// The real relay in Cloudflare's own runtime, with the real computer and phone sides.
let relay: Miniflare;
let url = '';
let folder = '';
before(async () => {
  const out = await build({ entryPoints: [path.join(import.meta.dirname, '../src/worker.ts')], bundle: true, write: false, format: 'esm', target: 'es2023', loader: { '.html': 'text' } });
  relay = new Miniflare(convertV4MiniflareOptions({ modules: true, script: out.outputFiles[0].text, compatibilityDate: '2026-12-01', durableObjects: { ROOMS: { className: 'Room', useSQLite: true } } }));
  url = (await relay.ready).href.replace(/^http/, 'ws').replace(/\/$/, '');
  folder = await mkdtemp(path.join(tmpdir(), 'milo-relay-'));
});
after(async () => {
  await relay.dispose();
  await rm(folder, { recursive: true, force: true });
});
const until = async (what: () => unknown, ms = 6000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 10))) if (what()) return;
  assert.fail(`Did not happen: ${what}`);
};
const heard = (ws: WebSocket) => {
  const got: { text?: string; bytes?: Uint8Array; code?: number }[] = [];
  ws.binaryType = 'arraybuffer';
  ws.addEventListener('message', (e) => got.push(typeof e.data === 'string' ? { text: e.data } : { bytes: new Uint8Array(e.data) }));
  ws.addEventListener('close', (e) => got.push({ code: e.code }));
  return got;
};

test('a phone reaches its computer only through the relay, with large messages both ways', async () => {
  const saved = new Map<string, unknown>();
  const big = 'x'.repeat(400_000);
  const service = new PhoneService({
    desk: { every: () => null, answer: async (_op, input) => ({ got: (input as string).length, big }) },
    store: { get: (k, f) => (saved.has(k) ? (saved.get(k) as typeof f) : f), set: (k, v) => void saved.set(k, v) },
    file: path.join(folder, 'a.key'), protect: { seal: async (t) => Buffer.from(t), open: async (b) => b.toString() }, host: 'Laptop', version: '1', relay: url, port: 0,
  });
  await service.configure({ on: true });
  await until(() => service.view().relay.state === 'ready');
  const invite = readInvite((await service.invite()).invite!.link)!;
  assert.equal(invite.relay, url);
  const states: LinkState[] = [];
  const keys = newKeys();
  const host = { name: 'Laptop', key: invite.key, room: invite.room, relay: invite.relay, near: [] };
  const link = new PhoneLink(keys, host, { name: 'Far phone', code: invite.code, changed: (s) => states.push(s) });
  await until(() => service.view().asking.length);
  service.confirm(service.view().asking[0].id, true);
  await until(() => link.state.at === 'ready');
  assert.deepEqual(link.state, { at: 'ready', way: 'relay' });
  assert.equal(service.view().phones[0].connected, 'relay');
  assert.deepEqual(await link.ask('any', big), { got: big.length, big });
  link.close();
  await until(() => service.view().phones[0].connected === null);
  // The computer goes: the phone is told that it is the computer, and not its own network.
  const back = new PhoneLink(keys, { ...host }, { name: 'Far phone', changed: () => {} });
  await until(() => back.state.at === 'ready');
  service.close();
  await until(() => back.state.at === 'away' && !back.state.computer);
  back.close();
});

test('nobody else can wait in a computer’s room, and an empty room says so', async () => {
  const room = 'a'.repeat(40);
  const thief = new WebSocket(`${url}/host/${room}`);
  const got = heard(thief);
  await until(() => got.length === 1);
  assert.match(got[0].text!, /^[0-9a-f]{64}$/);
  thief.send(new Uint8Array(96));
  await until(() => got.length === 2);
  assert.equal(got[1].code, 4403);
  const phone = heard(new WebSocket(`${url}/phone/${room}`));
  await until(() => phone.length);
  assert.equal(phone[0].code, 4404);
  assert.equal((await fetch(url.replace(/^ws/, 'http') + '/host/short')).status, 404);
});
