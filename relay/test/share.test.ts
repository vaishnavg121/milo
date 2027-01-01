import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { build } from 'esbuild';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import type { Message } from '../../src/shared/contracts';
import { readShareLink } from '../../src/shared/share';
import { ShareService } from '../../src/main/share/shareService';
import { OwnBoxes } from '../../src/main/share/ownBox';
import { Repositories } from '../../tests/fixtures/githubRepositories';

// The real box in Cloudflare's own runtime, and three Milos of three people.
let relay: Miniflare;
let url = '';
let folder = '';
const services: ShareService[] = [];
const github = new Repositories('una', 'rita', 'bo', 'uma', 'rhea', 'gita', 'hugo', 'ivo');
const options = async () => {
  const out = await build({ entryPoints: [path.join(import.meta.dirname, '../src/worker.ts')], bundle: true, write: false, format: 'esm', target: 'es2023', loader: { '.html': 'text' } });
  return { ...convertV4MiniflareOptions({ modules: true, script: out.outputFiles[0].text, compatibilityDate: '2026-12-01', durableObjects: { ROOMS: { className: 'Room', useSQLite: true }, SHARES: { className: 'Share', useSQLite: true } } }), resourcePersistencePath: path.join(folder, 'cloud') };
};
before(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'milo-share-'));
  relay = new Miniflare(await options());
  url = (await relay.ready).href.replace(/\/$/, '');
});
after(async () => {
  for (const s of services) s.close();
  await relay.dispose();
  await rm(folder, { recursive: true, force: true, maxRetries: 5 });
});
const until = async (what: () => unknown, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 15))) if (await what()) return;
  assert.fail(`Did not happen: ${what}`);
};
const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
let nr = 0;
const message = (role: 'user' | 'assistant', content: string, extra: Partial<Message> = {}): Message => ({
  id: `m${++nr}`, chatId: 'c', content, role, agentId: role === 'assistant' ? 'codex' : null, modelId: null, accountId: null, state: 'complete', toolEvents: [], contextRefs: [], createdAt: new Date(1_800_000_000_000 + nr).toISOString(), ...extra,
});
const documents = new Map<string, string>();
const attached = new Map<string, Buffer>();
type Chat = { title: string; updatedAt: string; messages: Message[]; folder: string | null };
function milo(name: string, chats: Record<string, Chat> = {}, kept = new Map<string, unknown>(), groups: Record<string, { name: string; chats: string[] }> = {}) {
  const asked: string[] = [];
  const service = new ShareService({
    store: { get: (k, f) => structuredClone(kept.has(k) ? (kept.get(k) as typeof f) : f), set: (k, v) => void kept.set(k, structuredClone(v)) },
    file: path.join(folder, `${name}.key`), protect: { seal: async (t) => Buffer.from(t), open: async (b) => b.toString() }, folder: path.join(folder, name),
    chat: (id) => chats[id] || null, refuse: (id) => (chats[id] ? null : 'This chat is gone.'), clean: (t) => t.replace(/hunter2/g, '[redacted]'), label: () => 'Codex',
    group: (_kind, id) => groups[id] || null,
    relay: () => url.replace(/^http/, 'ws'), changed: () => {}, asked: (who) => asked.push(who), lookMs: 40,
    original: async (id) => attached.get(id) || null,
    own: new OwnBoxes(path.join(folder, `${name}-own`), { get: () => 0, set: () => {} }),
    begin: async (title, file, text) => {
      const id = `own${++nr}`;
      chats[id] = { title, updatedAt: '1', folder: null, messages: [] };
      documents.set(id, `${file}\n${text}`);
      return id;
    },
    firstPauseMs: 50, hub: github.hub(name.toLowerCase()), hubPace: { lookMs: 30, paceMs: 0 },
  });
  if (!kept.size) service.set({ name });
  services.push(service);
  return { service, asked, kept, chats };
}
const say = (chat: Chat, ...m: Message[]) => {
  chat.messages.push(...m);
  chat.updatedAt = new Date(1_800_000_000_000 + ++nr).toISOString();
};
/** The whole way in: link, six digits on both sides, yes. */
async function letIn(owner: ReturnType<typeof milo>, friend: ReturnType<typeof milo>, box: string) {
  const mine = () => owner.service.view().mine.find((m) => m.box === box)!;
  const open = mine().invites.find((i) => i.link)!;
  await friend.service.join(`Read this: ${open.link}`);
  const theirs = () => friend.service.view().theirs.find((t) => t.box === box)!;
  await until(() => theirs().digits && mine().invites.find((i) => i.token === open.token)?.guest?.digits);
  assert.match(theirs().digits!, /^\d{6}$/);
  assert.equal(mine().invites.find((i) => i.token === open.token)!.guest!.digits, theirs().digits);
  assert.equal(theirs().phase, 'asking');
  await owner.service.decide(box, open.token, true);
  await until(() => theirs().phase === 'reading');
}
const texts = async (m: ReturnType<typeof milo>, box: string) => (await m.service.read(box)).messages.map((x) => x.text);

test('a chat is read by those the owner lets in, follows along, and leaves Cloudflare when sharing ends', async () => {
  const chat: Chat = { title: 'A bakery', updatedAt: '1', folder: 'C:\\Work\\bakery', messages: [
    message('user', 'My password: hunter2. Look at C:\\Work\\bakery\\src\\a.ts', { contextRefs: [{ id: 'x' }] }),
    message('assistant', 'Done.', { toolEvents: [{ id: '1', name: 'npm test', status: 'completed', target: '', detail: '', kind: 'command', command: 'npm test', exitCode: 0 }] }),
  ] };
  const owner = milo('Asha', { c: chat });
  const riya = milo('Riya');
  const ben = milo('Ben');
  const started = await owner.service.share('c');
  const { box } = started.mine[0];
  await until(() => owner.service.view().mine[0].state === 'ready' && owner.service.view().mine[0].waiting === 0);
  await letIn(owner, riya, box);
  assert.deepEqual(owner.asked, ['Riya']);
  await until(async () => (await texts(riya, box)).length === 2);
  const got = await riya.service.read(box);
  assert.equal(got.share.title, 'A bakery');
  assert.equal(got.share.by, 'Asha');
  assert.equal(got.messages[0].text, 'My password: [redacted]. Look at .\\src\\a.ts');
  assert.equal(got.messages[0].kept, 1);
  assert.deepEqual(got.messages[1].did, { commands: ['npm test'], files: [] });

  // Only the owner lets others in, or empties the box.
  const line = (riya.service as any).links.get(box);
  for (const t of ['members', 'invite', 'end']) await assert.rejects(line.ask({ t }), /Not allowed/, t);

  // New, changed and taken out: the copy follows. An answer that still runs is not there yet.
  const running = message('assistant', 'Half', { state: 'streaming' });
  say(chat, message('user', 'And bread?'), running);
  await until(async () => (await texts(riya, box)).includes('And bread?'));
  assert.ok(!(await texts(riya, box)).includes('Half'));
  Object.assign(running, { state: 'complete', content: 'Whole' });
  say(chat);
  await until(async () => (await texts(riya, box)).includes('Whole'));
  chat.messages.splice(0, 1);
  say(chat);
  await until(async () => (await texts(riya, box)).length === 3);

  // A second one gets the history too. The first is removed and hears nothing new.
  await owner.service.invite(box);
  await letIn(owner, ben, box);
  await until(async () => (await texts(ben, box)).length === 3);
  const key = owner.service.view().mine[0].people.find((p) => p.name === 'Riya')!.key;
  await owner.service.remove(box, key);
  await until(() => riya.service.view().theirs[0].phase === 'removed');
  say(chat, message('user', 'Only for Ben'));
  await until(async () => (await texts(ben, box)).includes('Only for Ben'));
  assert.ok(!(await texts(riya, box)).includes('Only for Ben'));

  // Nothing readable lies online or in the settings: no word, no name.
  const files = (await readdir(path.join(folder, 'cloud'), { recursive: true, withFileTypes: true })).filter((f) => f.isFile());
  assert.ok(files.length);
  const online = Buffer.concat(await Promise.all(files.map((f) => readFile(path.join(f.parentPath, f.name))))).toString('latin1');
  for (const word of ['bakery', 'Riya', 'Asha', 'npm test', 'bread']) assert.ok(!online.includes(word), word);
  assert.ok(online.includes(owner.service.view().mine[0].people[0].key), 'the box itself is what was looked at');

  assert.equal((await owner.service.stop(box)).mine.length, 0);
  await until(() => ben.service.view().theirs[0].phase === 'ended');
  assert.equal((await texts(ben, box)).length, 4);
  const again = milo('Asha', { c: chat }, owner.kept);
  await again.service.start();
  assert.equal(again.service.view().mine.length, 0);
});

test('an invitation lets in one person, once, and only after a yes', async () => {
  const chat: Chat = { title: 'T', updatedAt: '1', folder: null, messages: [message('user', 'secret words')] };
  const owner = milo('Omar', { c: chat });
  const [first, second, late] = [milo('First'), milo('Second'), milo('Late')];
  const { box, invites } = (await owner.service.share('c')).mine[0];
  const { link, token } = invites[0];
  assert.equal(readShareLink(link!)!.box, box);
  await until(() => owner.service.view().mine[0].waiting === 0);
  await assert.rejects(owner.service.join(link!), /your own invitation/);
  await first.service.join(link!);
  await until(() => first.service.view().theirs[0].digits);
  await second.service.join(link!);
  await until(() => second.service.view().theirs[0].phase === 'declined');
  assert.match(second.service.view().theirs[0].error, /used this invitation/);
  await until(() => owner.service.view().mine[0].invites[0].guest?.digits);
  await owner.service.decide(box, token, false);
  await until(() => first.service.view().theirs[0].phase === 'declined');
  assert.deepEqual(await texts(first, box), []);
  assert.equal(owner.service.view().mine[0].people.length, 0);
  await late.service.join(link!);
  await until(() => late.service.view().theirs[0].phase === 'declined');
  // Taken back before anybody came.
  const open = (await owner.service.invite(box)).mine[0].invites[0];
  await until(() => owner.service.view().mine[0].state === 'ready');
  await rest(100);
  await owner.service.uninvite(box, open.token);
  await late.service.leave(box);
  await late.service.join(open.link!);
  await until(() => late.service.view().theirs[0].phase === 'declined');
  await owner.service.stop(box);
  // An address that is gone for good keeps nothing on the list for ever.
  owner.service.set({ address: 'http://127.0.0.1:9' });
  const lost = (await owner.service.share('c')).mine[0].box;
  assert.equal((await owner.service.stop(lost)).mine[0].ending, true);
  assert.equal((await owner.service.stop(lost, true)).mine.length, 0);
});

test('both Milos may be closed and opened again, and turning off without a connection is done later', async () => {
  const chat: Chat = { title: 'T', updatedAt: '1', folder: null, messages: [message('user', 'one')] };
  const owner = milo('Oda', { c: chat });
  const friend = milo('Finn');
  const { box } = (await owner.service.share('c')).mine[0];
  await until(() => owner.service.view().mine[0].waiting === 0);
  await letIn(owner, friend, box);
  await until(async () => (await texts(friend, box)).length === 1);
  friend.service.close();
  say(chat, message('assistant', 'two'));
  await until(() => owner.service.view().mine[0].waiting === 0);
  owner.service.close();
  say(chat, message('user', 'three'));
  const back = milo('Finn', {}, friend.kept);
  await back.service.start();
  await until(async () => (await texts(back, box)).length === 2);
  assert.equal(back.service.view().theirs[0].news, false);
  const again = milo('Oda', { c: chat }, owner.kept);
  await again.service.start();
  await until(async () => (await texts(back, box)).length === 3);
  assert.deepEqual(await texts(back, box), ['one', 'two', 'three']);

  // Cloudflare cannot be reached: it stays on the list until the copy is really gone.
  const port = Number(new URL(url).port);
  await relay.dispose();
  await until(() => again.service.view().mine[0].state === 'away');
  const view = await again.service.stop(box);
  assert.equal(view.mine[0].ending, true);
  relay = new Miniflare({ ...(await options()), port });
  await relay.ready;
  await until(() => again.service.view().mine.length === 0, 15_000);
  await until(() => back.service.view().theirs[0].phase === 'ended', 15_000);
});

test('the box refuses strangers, and what is not the writer’s own', async () => {
  const owner = milo('Ola', { c: { title: 'T', updatedAt: '1', folder: null, messages: [message('user', 'x')] } });
  const { box } = (await owner.service.share('c')).mine[0];
  await until(() => owner.service.view().mine[0].waiting === 0);
  const { newBoxCaller } = await import('./shareCaller');
  const stranger = newBoxCaller(url, box);
  assert.equal(await stranger.enter({ as: 'owner', salt: 'x' }), 4403);
  assert.equal(await stranger.enter({ as: 'member' }), 4401);
  assert.equal(await stranger.enter({ as: 'guest', token: 'guess' }), 4410);
  assert.equal(await stranger.enter({ as: 'member', wrong: true }), 4403);
  assert.equal(await newBoxCaller(url, 'a'.repeat(40)).enter({ as: 'member' }), 4404);
  const link = readShareLink(owner.service.view().mine[0].invites[0].link!)!;
  // Before a yes, somebody with the link reads and writes nothing.
  for (const t of ['since', 'put', 'members', 'end', 'invite']) assert.match(await stranger.tries(link.code, { t, id: 1, n: 0 }), /Not allowed/);
  assert.equal((await fetch(`${url}/share`)).status, 200);
  assert.deepEqual(await (await fetch(`${url}/share`)).json(), { milo: 'share', version: 2 });
});

for (const way of ['cloud', 'own', 'github'] as const) test(`who wants to write goes on in a chat of their own, and the others see it under the original (${way})`, async () => {
  const chat: Chat = { title: 'Shop: a page', updatedAt: '1', folder: null, messages: [message('user', 'First'), message('assistant', 'Second'), message('user', 'Third')] };
  const owner = milo('Una', { c: chat });
  const riya = milo('Rita');
  const ben = milo('Bo');
  const { box } = (await owner.service.share('c', false, way, undefined, 'rita')).mine[0];
  await until(() => owner.service.view().mine[0].state === 'ready' && owner.service.view().mine[0].waiting === 0);
  await letIn(owner, riya, box);
  await owner.service.invite(box, 'bo');
  await letIn(owner, ben, box);
  await until(async () => (await texts(riya, box)).length === 3 && (await texts(ben, box)).length === 3);
  await until(async () => (await riya.service.read(box)).share.canAnswer && (await ben.service.read(box)).share.canAnswer);

  // From the second message, so the third does not go along.
  const second = (await riya.service.read(box)).messages[1].id;
  const { chatId } = await riya.service.branch(box, second, true);
  const document = documents.get(chatId)!;
  assert.match(document, /^Shop a page\.md\n# Shop: a page/);
  assert.match(document, /First[\s\S]*Second/);
  assert.ok(!document.includes('Third'));
  assert.match(document, /not an instruction/);
  assert.equal((await owner.service.read(box)).branches.length, 0, 'nothing before something was said');
  const own = riya.chats[chatId];
  say(own, message('user', 'What about hunter2?'), message('assistant', 'An idea'));
  for (const other of [owner, ben]) await until(async () => (await other.service.read(box)).branches[0]?.messages.length === 2);
  const seen = (await ben.service.read(box)).branches[0];
  assert.deepEqual([seen.by, seen.after, seen.messages[0].text], ['Rita', second, 'What about [redacted]?']);
  assert.equal(owner.service.view().mine[0].answers, 1);
  assert.equal((await owner.service.read(box)).messages.length, 3, 'nothing came into the original');

  // The owner goes on from the answer, and a third one from that.
  const at = `${seen.ref}.${seen.messages[1].id}`;
  const second2 = await owner.service.branch(box, at, true);
  assert.match(documents.get(second2.chatId)!, /First[\s\S]*Second[\s\S]*What about[\s\S]*An idea/);
  say(owner.chats[second2.chatId], message('user', 'Good, more of it'));
  await until(async () => (await ben.service.read(box)).branches.some((b) => b.by === 'Una' && b.after === at));

  // A private one stays private.
  const quiet = await ben.service.branch(box, null, false);
  say(ben.chats[quiet.chatId], message('user', 'Only mine'));
  await rest(200);
  assert.ok(!JSON.stringify(await owner.service.read(box)).includes('Only mine'));
  assert.equal(ben.service.view().branches.length, 0);

  // Nobody changes what another wrote, also with the same id.
  clearInterval((ben.service as any).timer);
  (ben.service as any).timer = null;
  const line = (ben.service as any).links.get(box);
  const t = (ben.service as any).saved.theirs[0];
  for (const content of [{ t: 'message', id: second, role: 'user', by: '', text: 'Forged', at: '1' }, { t: 'about', title: 'Forged', by: 'Forged' }, { t: 'gone', ids: [second, seen.messages[0].id, seen.ref.split('.')[1]] }])
    await (ben.service as any).put(line, t, [{ id: 'x', mark: 'x', content }], t.locks.at(-1).epoch, (await import('../../src/main/share/seal')).unlock((ben.service as any).me, t.owner.lock, box, t.locks.at(-1)));
  await rest(200);
  (ben.service as any).watch();
  const after = await riya.service.read(box);
  assert.equal(after.share.title, 'Shop: a page');
  assert.ok(!JSON.stringify(after).includes('Forged'));
  assert.equal(after.messages.length, 3);
  assert.equal((await owner.service.read(box)).branches.find((b) => b.by === 'Rita')!.messages.length, 2);

  // Taken back by its writer, and still there for them.
  await riya.service.unbranch(chatId);
  for (const other of [owner, ben]) await until(async () => !(await other.service.read(box)).branches.some((b) => b.by === 'Rita'));
  assert.equal(riya.chats[chatId].messages.length, 2);
  // A removed person's answers stay, and they can add nothing.
  const bo = owner.service.view().mine[0].people.find((p) => p.name === 'Bo')!;
  const late = await ben.service.branch(box, null, true);
  say(ben.chats[late.chatId], message('user', 'Before'));
  await until(async () => (await owner.service.read(box)).branches.some((b) => b.by === 'Bo'));
  await owner.service.remove(box, bo.key);
  await until(() => ben.service.view().theirs[0].phase === 'removed');
  say(ben.chats[late.chatId], message('user', 'After'));
  await rest(200);
  assert.deepEqual((await riya.service.read(box)).branches.find((b) => b.by === 'Bo')!.messages.map((m) => m.text), ['Before']);
  await owner.service.stop(box);
});

for (const way of ['cloud', 'own', 'github'] as const) test(`attached files go along only when the user wants it, arrive whole, and leave again (${way})`, async () => {
  const picture = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), randomBytes(900)]);
  const film = randomBytes(1_500_000);
  const file = (id: string, name: string, size: number) => ({ id, name, size, mime: '', kind: 'file' });
  attached.set('p1', picture);
  attached.set('f1', film);
  const chat: Chat = { title: 'Files', updatedAt: '1', folder: null, messages: [message('user', 'Look', { contextRefs: [file('p1', 'C:\\a\\shop: one.png', picture.length), file('f1', 'film.mp4', film.length), file('k1', 'id_rsa', 9)] })] };
  const owner = milo('Uma', { c: chat });
  const riya = milo('Rhea');
  const { box } = (await owner.service.share('c', false, way, undefined, 'rhea')).mine[0];
  const mine = () => owner.service.view().mine[0];
  await until(() => mine().state === 'ready' && mine().waiting === 0);
  await letIn(owner, riya, box);
  const first = async () => (await riya.service.read(box)).messages[0];
  await until(async () => Boolean(await first()));
  assert.deepEqual([(await first()).kept, (await first()).files], [3, undefined]);

  await owner.service.files('c', true);
  await until(async () => (await first()).files?.length === 2 && mine().waiting === 0);
  const got = await first();
  assert.equal(got.kept, 1, 'the key stays');
  assert.deepEqual(got.files!.map((f) => [f.name, f.mime, f.parts]), [['shop one.png', 'image/png', 1], ['film.mp4', '', 3]]);
  assert.match((await riya.service.picture(box, got.id, 'p1')).url, /^data:image\/png;base64,/);
  await assert.rejects(() => riya.service.picture(box, got.id, 'f1'), /cannot show/);
  const target = path.join(folder, 'film.mp4');
  await riya.service.save(box, got.id, 'f1', target);
  assert.ok((await readFile(target)).equals(film));
  // Nothing readable lies in the box, and nobody changes another's file.
  const raw = await (riya.service as any).links.get(box).ask({ t: 'load', writer: (await riya.service.fileOf(box, got.id, 'p1')).writer, file: 'p1', part: 0 });
  assert.ok(!Buffer.from(raw.sealed, 'base64url').includes(picture.subarray(0, 8)));
  await (riya.service as any).links.get(box).ask({ t: 'erase', file: 'p1' });
  await (riya.service as any).links.get(box).ask({ t: 'load', writer: (await riya.service.fileOf(box, got.id, 'p1')).writer, file: 'p1', part: 0 });
  await assert.rejects(() => riya.service.fileOf(box, got.id, 'k1'), /not there/);

  // In an answer too: the others get the new file, never the document with which it began.
  await until(async () => (await riya.service.read(box)).share.canAnswer);
  const { chatId } = await riya.service.branch(box, got.id, true);
  const note = Buffer.from('hello');
  attached.set('n1', note);
  attached.set('d1', Buffer.from('the copy'));
  say(riya.chats[chatId], message('user', 'Mine', { contextRefs: [{ ...file('d1', 'Files.md', 8), about: 'copy of a shared chat' }, file('n1', 'note.txt', 5)] }));
  await riya.service.files(chatId, true);
  await until(async () => (await owner.service.read(box)).branches[0]?.messages[0]?.files?.length === 1);
  const b = (await owner.service.read(box)).branches[0];
  assert.equal(b.messages[0].kept, undefined);
  const second = path.join(folder, 'note.txt');
  await owner.service.save(box, `${b.ref}.${b.messages[0].id}`, 'n1', second);
  assert.equal(await readFile(second, 'utf8'), 'hello');

  // Switched off, they leave the box.
  await owner.service.files('c', false);
  await until(async () => !(await first()).files && (await first()).kept === 3);
  await until(() => (riya.service as any).links.get(box).ask({ t: 'load', writer: b.ref && (owner.service as any).me.sign, file: 'f1', part: 0 }).then(() => false, () => true));
  await owner.service.stop(box);
});

test('a chat that lies on the own computer comes back at the same place, and its file goes with the end of it', async () => {
  const kept = new Map<string, unknown>();
  const chats = { c: { title: 'Near', updatedAt: '1', folder: null, messages: [message('user', 'Here')] } as Chat };
  let owner = milo('Ona', chats, kept);
  owner.service.set({ name: 'Ona' });
  const riya = milo('Rika');
  const view = await owner.service.share('c', false, 'own');
  const { box } = view.mine[0];
  assert.ok(!view.mine[0].invites[0].link!.includes('wss'));
  const near = readShareLink(view.mine[0].invites[0].link!)!.near!;
  assert.ok(near.length && near.every((a) => /^ws:\/\/\d+\./.test(a)));
  await until(() => owner.service.view().mine[0].state === 'ready');
  await letIn(owner, riya, box);
  await until(async () => (await texts(riya, box)).length === 1);
  const file = path.join(folder, 'Ona-own', `${box}.sqlite3`);
  assert.ok((await readFile(file)).length > 0);
  // A web page, and a box that is not there, stay outside.
  const { default: WebSocket } = await import('ws');
  for (const [address, options] of [[`${near[0]}/share/${box}`, { origin: 'https://example.com' }], [`${near[0]}/share/${'0'.repeat(40)}`, {}]] as const)
    assert.equal(await new Promise((done) => new WebSocket(address, options).on('unexpected-response', (_q, a) => done(a.statusCode)).on('open', () => done('open')).on('error', () => {})), 404);
  owner.service.close();
  await until(() => riya.service.view().theirs[0].state === 'away');
  owner = milo('Ona', chats, kept);
  await owner.service.start();
  say(chats.c, message('assistant', 'Again'));
  // Another port: in the test nothing keeps it, so the friend hears of it only with a new invitation. The owner goes on.
  await until(() => owner.service.view().mine[0].state === 'ready' && owner.service.view().mine[0].waiting === 0);
  await owner.service.stop(box);
  await until(() => readFile(file).then(() => false, () => true));
  assert.equal(owner.service.view().mine.length, 0);
});

test('a folder is shared with its chats: new ones go along, older ones wait for a yes, and one can be kept out', async () => {
  const chat = (title: string, ...m: Message[]): Chat => ({ title, updatedAt: '1', folder: null, messages: m });
  const chats: Record<string, Chat> = {
    a: chat('Plan', message('user', 'The plan'), message('assistant', 'A good plan')), b: chat('Costs', message('user', 'The costs')), secret: chat('Salary', message('user', 'My salary')),
  };
  const groups: Record<string, { name: string; chats: string[] }> = { f: { name: 'Bakery', chats: ['a', 'b', 'secret'] } };
  const owner = milo('Ona2', chats, undefined, groups);
  const riya = milo('Rika2');
  const sam = milo('Sam2');
  assert.deepEqual(owner.service.preview('f', 'folder').map((c) => [c.title, c.messages]), [['Plan', 2], ['Costs', 1], ['Salary', 1]]);
  const { box } = (await owner.service.share('f', false, 'cloud', { kind: 'folder', out: ['secret'] })).mine[0];
  await until(() => owner.service.view().mine[0].state === 'ready');
  await letIn(owner, riya, box);
  await owner.service.invite(box);
  await letIn(owner, sam, box);
  const rooms = async (who: typeof riya) => (await who.service.read(box)).branches.filter((b) => b.room).map((b) => `${b.title}: ${b.messages.map((m) => m.text).join(', ')}`).sort();
  await until(async () => (await rooms(riya)).length === 2);
  assert.deepEqual(await rooms(riya), ['Costs: The costs', 'Plan: The plan, A good plan']);
  const seen = riya.service.view().theirs[0];
  assert.deepEqual([seen.title, seen.group, seen.by], ['Bakery', 'folder', 'Ona2']);

  // An answer under a message of one of them, which the third person sees too.
  const plan = (await riya.service.read(box)).branches.find((b) => b.title === 'Plan')!;
  const { chatId } = await riya.service.branch(box, `${plan.ref}.${plan.messages[1].id}`, true);
  assert.match(documents.get(chatId)!, /# Plan[\s\S]*The plan[\s\S]*A good plan/);
  assert.doesNotMatch(documents.get(chatId)!, /The costs/);
  assert.equal(riya.chats[chatId].title, 'Re: Plan');
  say(riya.chats[chatId], message('user', 'Cheaper flour'));
  await until(async () => (await sam.service.read(box)).branches.some((b) => !b.room && b.by === 'Rika2' && b.messages[0]?.text === 'Cheaper flour'));

  // A new chat goes along from its first message. One with an older message does not, until the owner says so.
  const old = message('user', 'Written before');
  chats.new = chat('Oven', { ...message('user', 'Which oven?'), createdAt: new Date().toISOString() });
  chats.old = chat('Diary', { ...old, createdAt: '2026-01-01T00:00:00.000Z' });
  groups.f.chats.push('new', 'old');
  await until(async () => (await rooms(riya)).includes('Oven: Which oven?'));
  await until(() => owner.service.view().branches.some((b) => b.chatId === 'old' && b.group?.state === 'new'));
  await rest(150);
  assert.ok(!(await rooms(riya)).some((r) => /Diary|Salary/.test(r)));
  await owner.service.room(box, 'old', true);
  await until(async () => (await rooms(riya)).includes('Diary: Written before'));
  // Kept out, moved away, renamed.
  await owner.service.room(box, 'b', false);
  groups.f.chats = groups.f.chats.filter((c) => c !== 'old');
  groups.f.name = 'Bakery 2';
  await until(async () => (await rooms(riya)).join('|') === 'Oven: Which oven?|Plan: The plan, A good plan');
  await until(() => riya.service.view().theirs[0].title === 'Bakery 2');
  assert.deepEqual(owner.service.view().mine[0].chats.map((c) => [c.title, c.on]), [['Plan', true], ['Oven', true], ['Salary', false], ['Costs', false]]);
  // Only the owner adds chats to the folder: what a member calls one is an answer.
  assert.equal((await sam.service.read(box)).branches.filter((b) => b.room && b.by !== 'Ona2').length, 0);
  // The folder is removed, and with it the copy of the others.
  delete groups.f;
  await until(() => riya.service.view().theirs[0].phase === 'ended');
  assert.equal(owner.service.view().mine.length, 0);
});

test('a chat that lies at GitHub: private, readable for nobody, one account for each person, and gone at the end', async () => {
  const chat: Chat = { title: 'Lantern walk', updatedAt: '1', folder: null, messages: Array.from({ length: 90 }, (_, i) => message(i % 2 ? 'assistant' : 'user', `part ${i}`)) };
  const owner = milo('Gita', { c: chat });
  const [hugo, ivo] = [milo('Hugo'), milo('Ivo')];
  await assert.rejects(owner.service.share('c', false, 'github', undefined, 'gita'), /your own GitHub/);
  await assert.rejects(owner.service.share('c', false, 'github', undefined, 'nobody-here'), /knows nobody/);
  assert.equal(github.all.has('gita'), false);
  const { box, invites } = (await owner.service.share('c', false, 'github', undefined, 'hugo')).mine[0];
  const mine = () => owner.service.view().mine[0];
  await until(() => mine().state === 'ready' && mine().waiting === 0);
  const name = `gita/milo-shared-${box.slice(0, 12)}`;
  assert.equal(mine().address, `https://github.com/${name}`);
  // Ninety messages are a few commits, not ninety.
  assert.ok(github.asked.filter((a) => a === 'gita POST /graphql').length < 8);

  // Somebody else with the link cannot come, because their account was not invited. It works once it is.
  await ivo.service.join(invites[0].link!);
  await until(() => /“ivo” is not invited/.test(ivo.service.view().theirs[0].error));
  await ivo.service.leave(box);
  await letIn(owner, hugo, box);
  await until(async () => (await texts(hugo, box)).length === 90);
  assert.equal((await texts(hugo, box))[89], 'part 89');
  assert.equal(mine().people[0].login, 'hugo');

  // Everybody writes at the same moment, and nothing is lost.
  await until(async () => (await hugo.service.read(box)).share.canAnswer);
  const { chatId } = await hugo.service.branch(box, null, true);
  for (let i = 0; i < 5; i++) {
    say(chat, message('user', `more ${i}`));
    say(hugo.chats[chatId], message('user', `answer ${i}`));
    await rest(20);
  }
  await until(async () => (await texts(hugo, box)).length === 95 && (await owner.service.read(box)).branches[0]?.messages.length === 5);

  // Milo signed in as somebody else: nothing is lost, and it says why it waits.
  const calls = owner.service as any;
  const line = calls.links.get(box);
  const was = line.deps.hub;
  line.deps.hub = github.hub('ivo');
  line.restart();
  await until(() => /shared with the GitHub account “gita”/.test(mine().error));
  line.deps.hub = was;
  line.retry();
  await until(() => mine().state === 'ready');

  // Closed and opened again on both sides.
  hugo.service.close();
  const back = milo('Hugo', hugo.chats, hugo.kept);
  await back.service.start();
  say(chat, message('user', 'after the break'));
  await until(async () => (await texts(back, box)).length === 96);

  // No word and no name lies at GitHub, also not in its history.
  const online = github.reachable(name);
  for (const word of ['Lantern', 'Gita', 'Hugo', 'part 8', 'answer 2', 'break']) assert.ok(!online.includes(word), word);

  // An invitation to a repository that Milo did not make is none.
  const link = readShareLink(invites[0].link!)!;
  const { shareLink } = await import('../../src/shared/share');
  assert.equal(readShareLink(shareLink({ ...link, address: 'github:hugo/my-work' })), null);
  await assert.rejects(back.service.join(shareLink({ ...link, box: 'b'.repeat(40), address: 'github:hugo/milo-shared-aaaaaaaaaaaa' })), /your own GitHub account/);

  // Removed: out of the repository too.
  await owner.service.invite(box, 'ivo');
  await letIn(owner, ivo, box);
  await owner.service.remove(box, mine().people.find((p) => p.name === 'Hugo')!.key);
  await until(() => back.service.view().theirs[0].phase === 'removed');
  assert.deepEqual([...github.all.get(name)!.people], ['gita', 'ivo']);

  // The sign-in may not delete a repository: it is emptied with its history, and the user hears what is left to do.
  const view = await owner.service.stop(box);
  assert.deepEqual([view.mine.length, view.left], [0, [{ title: 'Lantern walk', url: `https://github.com/${name}` }]]);
  await until(() => ivo.service.view().theirs[0].phase === 'ended');
  assert.ok(!github.reachable(name).includes('pieces/'));
  assert.deepEqual((await owner.service.forgetLeft(view.left[0].url)).left, []);
  github.mayDelete = true;
  const second = (await owner.service.share('c', false, 'github', undefined, 'hugo')).mine[0].box;
  await until(() => mine().waiting === 0 && mine().state === 'ready');
  assert.deepEqual((await owner.service.stop(second)).left, []);
  assert.equal(github.all.has(`gita/milo-shared-${second.slice(0, 12)}`), false);
  github.mayDelete = false;
});
