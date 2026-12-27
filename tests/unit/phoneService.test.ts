import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { newKeys, type Keys } from '../../src/shared/phoneChannel';
import { inviteLink, readInvite, relayAddress, FORGET_MS, PAIR_MS } from '../../src/shared/phone';
import { PhoneLink, type KnownHost, type LinkState } from '../../src/shared/phoneClient';
import { PhoneService } from '../../src/main/phone/phoneService';

let folder = '';
before(async () => void (folder = await mkdtemp(path.join(tmpdir(), 'milo-phone-'))));
after(() => rm(folder, { recursive: true, force: true }));
const until = async (what: () => unknown, ms = 4000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 10))) if (what()) return;
  assert.fail(`Did not happen: ${what}`);
};

let made = 0;
async function computer(more: Partial<ConstructorParameters<typeof PhoneService>[0]> = {}) {
  const saved = new Map<string, string>();
  const state = { text: 'Hello', n: 0 };
  const asked: { op: string; input: unknown }[] = [];
  const clock = { now: Date.now() };
  const service = new PhoneService({
    desk: {
      every: (op) => (op === 'state' ? 15 : null),
      async answer(op, input) {
        asked.push({ op, input });
        if (op === 'state') return state;
        if (op === 'echo') return input;
        throw new Error('A phone cannot do this.');
      },
    },
    store: { get: (key, fallback) => (saved.has(key) ? JSON.parse(saved.get(key)!) : fallback), set: (key, value) => void saved.set(key, JSON.stringify(value)) },
    file: path.join(folder, `${++made}.key`),
    protect: { seal: async (t) => Buffer.from(`sealed ${t}`), open: async (b) => b.toString().slice(7) },
    host: 'Laptop', version: '1', relay: '', port: 0, now: () => clock.now, ...more,
  });
  await service.start();
  return { service, state, asked, clock, saved };
}
function phone(invite: { link: string } | KnownHost, keys: Keys = newKeys(), code = true) {
  const read = 'link' in invite ? readInvite(invite.link)! : null;
  const host: KnownHost = read ? { name: read.host, key: read.key, room: read.room, relay: read.relay, near: read.near.map((a) => a.replace(/^.*:/, '127.0.0.1:')).slice(0, 1) } : (invite as KnownHost);
  const states: LinkState[] = [];
  const link = new PhoneLink(keys, host, { name: 'Test phone', code: code ? read?.code : undefined, changed: (s) => states.push(s) });
  return { link, states, keys, host };
}
async function paired(c: Awaited<ReturnType<typeof computer>>) {
  await c.service.configure({ on: true });
  const p = phone((await c.service.invite()).invite!);
  await until(() => c.service.view().asking.length);
  c.service.confirm(c.service.view().asking[0].id, true);
  await until(() => p.link.state.at === 'ready');
  return p;
}

test('nothing listens until phone access is turned on, and off closes every door', async () => {
  const c = await computer();
  assert.deepEqual(c.service.view().near.addresses, []);
  await assert.rejects(c.service.invite(), /Turn on/);
  const p = await paired(c);
  assert.equal(c.service.view().phones[0].connected, 'near');
  await c.service.configure({ on: false });
  await until(() => p.link.state.at === 'away');
  assert.deepEqual(c.service.view().near.addresses, []);
  p.link.close();
});

test('a phone gets in only with the code and a yes on the computer, and both show the same number', async () => {
  const c = await computer();
  await c.service.configure({ on: true });
  const { invite } = await c.service.invite();
  const p = phone(invite!);
  await until(() => p.link.state.at === 'confirm');
  const [ask] = c.service.view().asking;
  assert.equal(ask.name, 'Test phone');
  assert.deepEqual(p.link.state, { at: 'confirm', check: ask.check });
  await assert.rejects(p.link.ask('echo', 1));
  assert.equal(c.service.view().invite, null, 'the code is spent');
  const second = phone(invite!);
  await until(() => second.link.state.at === 'refused');
  assert.deepEqual(second.link.state, { at: 'refused', why: 'code' });
  c.service.confirm(ask.id, true);
  await until(() => p.link.state.at === 'ready');
  assert.deepEqual(await p.link.ask('echo', { a: [1, 'ü'] }), { a: [1, 'ü'] });
  assert.equal(c.service.view().phones.length, 1);
  p.link.close();
  // Next time no code and no question.
  const back = phone(p.host, p.keys);
  await until(() => back.link.state.at === 'ready');
  assert.equal(c.service.view().asking.length, 0);
  back.link.close();
  c.service.close();
});

test('no, an old code, and an unknown phone are refused', async () => {
  const c = await computer();
  await c.service.configure({ on: true });
  const no = phone((await c.service.invite()).invite!);
  await until(() => c.service.view().asking.length);
  c.service.confirm(c.service.view().asking[0].id, false);
  await until(() => no.link.state.at === 'refused');
  assert.deepEqual(no.link.state, { at: 'refused', why: 'declined' });
  const { invite } = await c.service.invite();
  c.clock.now += PAIR_MS + 1;
  const late = phone(invite!);
  await until(() => late.link.state.at === 'refused');
  assert.deepEqual(late.link.state, { at: 'refused', why: 'code' });
  const stranger = phone(late.host, newKeys());
  await until(() => stranger.link.state.at === 'refused');
  assert.deepEqual(stranger.link.state, { at: 'refused', why: 'unknown' });
  assert.equal(c.asked.length, 0);
  assert.equal(c.service.view().phones.length, 0);
  c.service.close();
});

test('a removed phone is cut off at once and cannot come back, and an unused one is forgotten', async () => {
  const c = await computer();
  const p = await paired(c);
  c.service.remove(c.service.view().phones[0].id);
  await until(() => p.link.state.at === 'refused');
  const other = await paired(c);
  other.link.close();
  await until(() => c.service.view().phones[0].connected === null);
  c.clock.now += FORGET_MS + 1;
  assert.equal(c.service.view().phones.length, 0);
  const back = phone(other.host, other.keys);
  await until(() => back.link.state.at === 'refused');
  c.service.close();
});

test('watched states follow changes, survive a lost connection, and end when dropped', async () => {
  const c = await computer();
  const p = await paired(c);
  const seen: unknown[] = [];
  const stop = p.link.watch('state', {}, (v) => seen.push(v));
  await until(() => seen.length === 1);
  c.state.text += ', and this is a longer text';
  await until(() => seen.length === 2);
  c.state.text += '!';
  await until(() => seen.length === 3);
  assert.deepEqual(seen.at(-1), { text: 'Hello, and this is a longer text!', n: 0 });
  // The computer's network goes and comes back.
  await c.service.configure({ on: false });
  c.state.n = 5;
  await until(() => p.link.state.at === 'away');
  await c.service.configure({ on: true });
  const near = c.service.view().near.addresses[0].replace(/^.*:/, '127.0.0.1:');
  (p.link as unknown as { host: KnownHost }).host.near = [near];
  p.link.retry();
  await until(() => (seen.at(-1) as { n: number }).n === 5);
  stop();
  await new Promise((r) => setTimeout(r, 60));
  const n = c.asked.length;
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(c.asked.length, n, 'nobody looks any more');
  const errors: string[] = [];
  p.link.watch('secret', {}, () => {}, (e) => errors.push(e.message));
  await until(() => errors.length);
  await assert.rejects(p.link.ask('secret'), /cannot do this/);
  p.link.close();
  c.service.close();
});

test('the identity stays between starts and is kept sealed', async () => {
  const c = await computer({ file: path.join(folder, 'same.key') });
  await c.service.configure({ on: true });
  const first = readInvite((await c.service.invite()).invite!.link)!;
  c.service.close();
  const again = await computer({ file: path.join(folder, 'same.key') });
  await again.service.configure({ on: true });
  assert.equal(readInvite((await again.service.invite()).invite!.link)!.key, first.key);
  assert.match(await readFile(path.join(folder, 'same.key'), 'utf8'), /^sealed /);
  again.service.close();
});

test('codes and relay addresses that are not Milo’s are refused', () => {
  const good = { host: 'Büro', key: 'a'.repeat(43), code: 'b'.repeat(22), room: 'c'.repeat(40), relay: 'wss://relay.example', near: ['192.168.1.2:47821'] };
  assert.deepEqual(readInvite(inviteLink(good)), good);
  for (const bad of ['', 'https://example.com', 'milo://pair#', 'milo://pair#e30', inviteLink({ ...good, relay: 'ws://relay.example' }), inviteLink({ ...good, key: 'short' })]) assert.equal(readInvite(bad), null);
  assert.equal(relayAddress('https://relay.example/x'), 'wss://relay.example');
  assert.equal(relayAddress('ws://localhost:8787'), 'ws://localhost:8787');
  for (const bad of ['http://relay.example', 'wss://a:b@relay.example', 'file:///x', 'relay']) assert.equal(relayAddress(bad), null);
});
