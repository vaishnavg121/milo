import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { newKeys, type Keys } from '../../src/shared/phoneChannel';
import { fromBase64url, inviteLink, readInvite, relayAddress, FORGET_MS, PAIR_MS } from '../../src/shared/phone';
import { PhoneLink, type KnownHost, type LinkState } from '../../src/shared/phoneClient';
import { createSocket } from 'node:dgram';
import { createServer } from 'node:net';
import { addressBook, answerTo, question } from '../../src/shared/phoneFind';
import { reachOf, type WindowsNetwork } from '../../src/main/phone/network';
import { NearDoor, ownAddresses } from '../../src/main/phone/pipes';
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

test('either device can make a fresh connection without another approval or another copy of a watch', async (t) => {
  const pc = await computer();
  t.after(() => pc.service.close());
  const p = await paired(pc);
  t.after(() => p.link.close());
  const first = pc.service.view().phones[0];
  let seen = -1;
  const stop = p.link.watch('state', undefined, (v) => { seen = v.n; });
  t.after(stop);
  await until(() => seen === 0);
  await p.link.ask('echo', 'before');
  p.link.reconnect();
  await until(() => p.link.state.at === 'ready');
  assert.equal(await p.link.ask('echo', 'after'), 'after');
  pc.state.n = 1;
  await until(() => seen === 1);
  await pc.service.configure({ reconnect: true });
  await until(() => p.link.state.at === 'away' || p.link.state.at === 'connecting');
  await until(() => p.link.state.at === 'ready', 8000);
  pc.state.n = 2;
  await until(() => seen === 2);
  assert.equal(pc.service.view().phones[0].id, first.id);
  assert.equal(pc.service.view().phones[0].addedAt, first.addedAt);
  assert.equal(pc.service.view().asking.length, 0);
  assert.equal(pc.asked.filter(({ op }) => op === 'echo').length, 2);
});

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

test('a phone whose connection breaks while it waits may come again with its code, and no other one', async () => {
  const c = await computer();
  await c.service.configure({ on: true });
  const { invite } = await c.service.invite();
  const p = phone(invite!);
  await until(() => p.link.state.at === 'confirm');
  const first = c.service.view().asking[0];
  // Both at once, as Android does it, and then a break.
  const again = phone(invite!, p.keys);
  await until(() => again.link.state.at === 'confirm');
  const [ask, ...more] = c.service.view().asking;
  assert.equal(more.length, 0, 'asked once');
  assert.notEqual(ask.check, first.check);
  assert.deepEqual(again.link.state, { at: 'confirm', check: ask.check });
  again.link.close();
  await until(() => !c.service.view().asking.length);
  const back = phone(invite!, p.keys);
  await until(() => c.service.view().asking.length);
  const other = phone(invite!);
  await until(() => other.link.state.at === 'refused');
  c.service.confirm(ask.id, true);
  await until(() => back.link.state.at === 'ready');
  c.service.remove(ask.id);
  const late = phone(invite!, p.keys);
  await until(() => late.link.state.at === 'refused');
  assert.deepEqual(late.link.state, { at: 'refused', why: 'code' });
  for (const x of [p, back]) x.link.close();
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

test('a state that is followed from the moment the computer answers is asked for once', async () => {
  const c = await computer();
  const p = await paired(c);
  p.link.close();
  const seen: unknown[] = [];
  const errors: string[] = [];
  const link: PhoneLink = new PhoneLink(p.keys, p.link.known, { name: 'Test phone', changed: (s) => s.at === 'ready' && link.watch('state', {}, (v) => seen.push(v), (e) => errors.push(e.message)) });
  await until(() => seen.length);
  c.state.n = 7;
  await until(() => seen.length > 1);
  assert.deepEqual(errors, []);
  link.close();
  await c.service.configure({ on: false });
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

const wifi = (category: number, rules: WindowsNetwork['rules'] = [], more: Partial<WindowsNetwork> = {}): WindowsNetwork => ({
  networks: [
    { name: 'Virtual switch', category: 0, internet: false, ip: ['172.20.0.1'] },
    { name: 'Home', category, internet: true, ip: ['192.168.1.5'] },
  ],
  firewall: [1, 2, 4].map((bit) => ({ bit, on: true, shut: false, open: false })),
  rules, ...more,
});
const rule = (allow: boolean, profiles: number, protocol = 6, ports = '*') => ({ allow, profiles, protocol, ports });

test('what Windows says decides whether a phone in the same network gets in', () => {
  const at = (w: WindowsNetwork) => reachOf(w, ['192.168.1.5', '172.20.0.1'], 47821);
  assert.deepEqual(at(wifi(1, [rule(true, 2)])), { reach: 'open', network: 'Home', kind: 'private' });
  assert.equal(at(wifi(1))!.reach, 'unasked');
  assert.equal(at(wifi(1, [rule(true, 4)]))!.reach, 'unasked', 'allowed for public networks only');
  assert.equal(at(wifi(1, [rule(true, 2, 17)]))!.reach, 'unasked', 'UDP only');
  assert.equal(at(wifi(1, [rule(true, 2, 6, '80,47000-48000')]))!.reach, 'open');
  assert.equal(at(wifi(1, [rule(true, 2), rule(false, 2)]))!.reach, 'blocked', 'a refusal wins');
  assert.equal(at(wifi(0, [rule(true, 2)]))!.reach, 'public');
  assert.deepEqual(at(wifi(0)), { reach: 'unasked', network: 'Home', kind: 'public' }, 'calling it private would not help');
  assert.equal(at(wifi(0, [rule(true, 4)]))!.reach, 'open');
  assert.equal(at(wifi(0, [rule(true, 4), rule(false, 4)]))!.reach, 'blocked');
  assert.equal(at(wifi(0, [rule(true, 2 ** 31 - 1, 256)]))!.reach, 'open', 'allowed everywhere');
  assert.equal(at(wifi(0, [], { firewall: [{ bit: 4, on: false, shut: false, open: false }] }))!.reach, 'open', 'no firewall');
  assert.equal(at(wifi(1, [rule(true, 2)], { firewall: [{ bit: 2, on: true, shut: true, open: false }] }))!.reach, 'blocked');
  assert.equal(reachOf(wifi(1), ['10.0.0.9'], 47821), null);
});

test('the settings say ready only when Windows lets phones in or one came', async () => {
  let says: WindowsNetwork | null = null;
  const ip = ownAddresses();
  const network = (category: number) => ({ ...wifi(category, [rule(true, 2)]), networks: [{ name: 'Home', category, internet: true, ip }] });
  const c = await computer({ windows: async () => says });
  says = network(0);
  await c.service.configure({ on: true });
  assert.equal(c.service.view().near.reach, 'checking');
  await until(() => c.service.view().near.reach === 'public');
  assert.equal(c.service.view().near.network, 'Home');
  const p = await paired(c);
  assert.equal(c.service.view().near.reach, 'open');
  p.link.close();
  await until(() => !c.service.view().phones[0].connected);
  assert.equal(c.service.view().near.reach, 'open', 'it came in, whatever the rules look like');
  says = { ...network(1), rules: [rule(false, 2)] };
  c.clock.now += 60_000;
  await until(() => c.service.view().near.reach === 'blocked');
  c.service.close();
  const silent = await computer({ windows: async () => null });
  await silent.service.configure({ on: true });
  await until(() => silent.service.view().near.reach === 'unknown');
  silent.service.close();
});

test('a phone that is connected learns a new relay address at once', async () => {
  const c = await computer();
  const p = await paired(c);
  let known = '';
  (p.link as any).options.learned = (host: KnownHost) => (known = host.relay);
  await c.service.configure({ relay: 'https://relay.example' });
  await until(() => known === 'wss://relay.example');
  await c.service.configure({ relay: '' });
  await until(() => known === '');
  assert.equal(p.link.known.relay, '', 'removing the relay also clears it on the phone');
  await until(() => p.link.state.at === 'ready');
  p.link.close();
  c.service.close();
});

/** What a phone does on the network, in plain UDP. */
const askAt = (port: number, bytes: Uint8Array) =>
  new Promise<Uint8Array | null>((done) => {
    const socket = createSocket('udp4');
    const end = (answer: Uint8Array | null) => (clearTimeout(timer), socket.close(), done(answer));
    const timer = setTimeout(() => end(null), 300);
    socket.on('message', (m) => end(new Uint8Array(m)));
    socket.send(bytes, port, '127.0.0.1');
  });

test('a phone that lost the computer asks for it, and only its own computer answers', async (t) => {
  const c = await computer();
  // Also when a check fails: an open service would keep the whole run from ending.
  t.after(() => c.service.close());
  const p = await paired(c);
  t.after(() => p.link.close());
  const { key, near } = p.link.known;
  const port = Number(near[0].split(':').at(-1));
  const mine = question(fromBase64url(key));
  // A busy computer may take longer for the first one, and a phone asks more than once too.
  let answer: Uint8Array | null = null;
  for (let i = 0; i < 10 && !answer; i++) answer = await askAt(port, mine.bytes);
  assert.ok(answer && mine.isAnswer(answer));
  assert.ok(!question(fromBase64url(key)).isAnswer(answer), 'an answer fits one question');
  assert.equal(await askAt(port, question(newKeys().public).bytes), null, 'another computer is meant');
  assert.equal(await askAt(port, new Uint8Array(38)), null);
  p.link.close();
  // The computer has another address now.
  const lost = phone({ ...p.host, near: [`127.0.0.1:1`] }, p.keys);
  await until(() => lost.link.state.at === 'away');
  lost.link.found(`127.0.0.1:${port}`);
  await until(() => lost.link.state.at === 'ready');
  assert.ok(lost.link.known.near.includes('127.0.0.1:1'), 'the earlier network is not forgotten');
  lost.link.close();
  await c.service.configure({ on: false });
  assert.equal(await askAt(port, mine.bytes), null, 'off is silent');
  assert.equal(answerTo(new Uint8Array(3), newKeys().public), null);
  assert.deepEqual(addressBook(['b', 'c'], ['a', 'b']), ['b', 'c', 'a']);
});

test('where searching phones cannot be heard, Milo keeps a port that phones know and passes over any other', async (t) => {
  let taken = createSocket('udp4');
  t.after(() => taken.close());
  // Taken for searching, and free for connections: another program may have the same number there.
  for (;;) {
    await new Promise<void>((r) => taken.bind(0, r));
    const trial = createServer();
    const free = await new Promise<boolean>((r) => trial.once('error', () => r(false)).listen(taken.address().port, '0.0.0.0', () => r(true)));
    if (free) await new Promise((r) => trial.close(r));
    if (free) break;
    taken.close();
    taken = createSocket('udp4');
  }
  const { port } = taken.address();
  const door = new NearDoor(() => {});
  t.after(() => door.close());
  await door.open(port);
  assert.equal(door.port, port, 'phones have this address');
  const other = new NearDoor(() => {}, () => newKeys().public);
  t.after(() => other.close());
  // The port is in use, so it takes one that is free for both.
  await other.open(port);
  assert.notEqual(other.port, port);
  assert.ok((other as unknown as { finder: unknown }).finder);
});
