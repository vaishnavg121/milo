// Sharing a chat: what may leave the computer, and the locks. The way through a real box is in relay/test/share.test.ts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { pieceOf, withoutFolders } from '../../src/main/share/pieces';
import { digitsOf, epochKey, identityOf, inviteCode, lockFor, openEntry, openKnock, sealEntry, sealKnock, unlock } from '../../src/main/share/seal';
import type { Message } from '../../src/shared/contracts';
import { LONGEST_MESSAGE, readShareLink, shareContent, shareLink } from '../../src/shared/share';

const HOME = 'C:\\Users\\Jane Doe';
const PROJECT = 'C:\\Users\\Jane Doe\\Documents\\bakery';
test('folders of the computer do not go along, file names do', () => {
  const of = (s: string) => withoutFolders(s, PROJECT, HOME);
  assert.equal(of('See C:\\Users\\Jane Doe\\Documents\\bakery\\src\\a.ts'), 'See .\\src\\a.ts');
  assert.equal(of('See c:/users/jane doe/documents/bakery/src/a.ts:12'), 'See ./src/a.ts:12');
  assert.equal(of('Saved C:\\Users\\Jane Doe\\Desktop\\plan.pdf.'), 'Saved …/plan.pdf.');
  assert.equal(of('D:\\work\\clients\\secret\\b.txt'), '…/b.txt');
  assert.equal(of('/c/Users/jane/x/y.sh and /home/jane/notes.md'), '…/y.sh and …/notes.md');
  for (const same of ['https://example.com/home/page/x', 'npm run a:b', 'src/a.ts', 'At 10:30 a/b', 'https://a.b/Users/x']) assert.equal(of(same), same);
  assert.equal(of('file:///C:/Users/Jane%20Doe/a.html'), '…/a.html');
  for (const said of ['C:\\Users\\Jane Doe', 'cd "C:\\Users\\Jane Doe\\Documents\\bakery"']) assert.doesNotMatch(of(said), /Jane|Doe|Users/);
});
const message = (extra: Partial<Message>): Message => ({ id: 'm', chatId: 'c', content: 'x', role: 'user', agentId: null, modelId: null, accountId: null, state: 'complete', toolEvents: [], contextRefs: [], createdAt: '2027-01-01T00:00:00.000Z', ...extra });
const deps = { clean: (s: string) => s.replace(/hunter2/g, '[redacted]'), label: () => 'Codex', folder: PROJECT };
test('only finished messages of people and agents are shared, short, clean and within the limit', () => {
  assert.equal(pieceOf(message({ role: 'system' }), deps), null);
  assert.equal(pieceOf(message({ state: 'streaming', role: 'assistant' }), deps), null);
  assert.equal(pieceOf(message({ content: ' ' }), deps), null);
  const p = pieceOf(message({ role: 'assistant', content: 'hunter2', toolEvents: [{ id: '1', name: 'c', status: 'completed', target: '', detail: 'the whole output', kind: 'command', command: `echo hunter2 > ${PROJECT}\\a.txt` }] }), deps)!;
  assert.deepEqual([p.text, p.did, p.by], ['[redacted]', { commands: ['echo [redacted] > .\\a.txt'], files: [] }, 'Codex']);
  assert.ok(!JSON.stringify(p).includes('whole output'));
  const long = pieceOf(message({ content: '\u0001'.repeat(LONGEST_MESSAGE * 2) }), deps)!;
  assert.ok(Buffer.byteLength(JSON.stringify(long)) < 700_000);
  assert.ok(shareContent.safeParse(long).success);
});
test('a piece opens only with the key of its epoch, at its place, and as its writer made it', () => {
  const [me, friend, other] = [1, 2, 3].map(() => identityOf(new Uint8Array(randomBytes(32))));
  const box = 'a'.repeat(40);
  const key = epochKey(me, box, 1);
  const e = sealEntry(me, box, 1, 1, key, { t: 'about' });
  assert.deepEqual(openEntry(box, e, key), { t: 'about' });
  assert.throws(() => openEntry(box, e, epochKey(me, box, 2)));
  for (const wrong of [{ seq: 2 }, { epoch: 2 }, { writer: other.sign }, { sealed: `${e.sealed.slice(0, -2)}AA` }]) assert.throws(() => openEntry(box, { ...e, ...wrong }, key));
  assert.throws(() => openEntry('b'.repeat(40), e, key));
  const lock = lockFor(me, friend.lock, box, 1, key);
  assert.deepEqual(unlock(friend, me.lock, box, lock), key);
  assert.throws(() => unlock(other, me.lock, box, lock));
  assert.throws(() => unlock(friend, other.lock, box, lock));
  assert.throws(() => unlock(friend, me.lock, box, { ...lock, epoch: 2 }));
});
test('an invitation carries what is needed, and the digits change with everything in them', () => {
  const [me, friend] = [1, 2].map(() => identityOf(new Uint8Array(randomBytes(32))));
  const box = 'c'.repeat(40);
  const code = inviteCode(me, box, 1);
  assert.notEqual(code, inviteCode(me, box, 2));
  const l = { name: 'Asha', address: 'wss://x.example.dev', box, sign: me.sign, lock: me.lock, code };
  assert.deepEqual(readShareLink(`Hi! ${shareLink(l)} bye`), l);
  assert.equal(readShareLink(shareLink({ ...l, address: 'ws://x.example.dev' })), null, 'never without TLS');
  assert.equal(readShareLink(shareLink({ ...l, name: 'A\u202Eb\nc' }))!.name, 'A b c');
  assert.equal(readShareLink('milo://pair#abc'), null);
  assert.deepEqual(openKnock(code, box, 'ask', sealKnock(code, box, 'ask', { a: 1 })), { a: 1 });
  assert.throws(() => openKnock(code, box, 'answer', sealKnock(code, box, 'ask', {})));
  const d = digitsOf(box, me, friend, 'n1', 'n2');
  assert.match(d, /^\d{6}$/);
  assert.equal(new Set([d, digitsOf(box, friend, me, 'n1', 'n2'), digitsOf(box, me, friend, 'n2', 'n1'), digitsOf('d'.repeat(40), me, friend, 'n1', 'n2')]).size, 4);
});
