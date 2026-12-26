import test from 'node:test';
import assert from 'node:assert/strict';
import { hexToBytes as hex, bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { answerPhone, callHost, newKeys } from '../../src/shared/phoneChannel';
import { diff, patched } from '../../src/shared/phonePatch';

test('the handshake gives the published results for Noise_IK_25519_ChaChaPoly_SHA256', () => {
  // From the cacophony test vectors (github.com/haskell-cryptography/cacophony).
  const prologue = hex('4a6f686e2047616c74');
  const host = newKeys(hex('4a3acbfdb163dec651dfa3194dece676d437029c62a408b4c5ea9114246e4893'));
  assert.equal(bytesToHex(host.public), '31e0303fd6418d2f8c0e78b91f22e8caed0fbe48656dcf4767e4834f701b8f62');
  const phone = newKeys(hex('e61ef9919cde45dd5f82166404bd08e38bceb5dfdfded0a34c8df7ed542214d1'));
  const call = callHost(phone, host.public, { prologue, ephemeral: newKeys(hex('893e28b9dc6ca8d611ab664754b8ceb7bac5117349a4439a6b0569da977c464a')), payload: hex('4c756477696720766f6e204d69736573') });
  assert.equal(bytesToHex(call.first), 'ca35def5ae56cec33dc2036731ab14896bc4c75dbb07a61f879f8e3afa4c7944718da798efbcd91528520204f904b9bd6c7413dccdc214d951e15253e39987f18146e8cd0873654207148333479d4d16c289f0294b29960a72f48e0b7bba2e89083169825e59642148d492020664ccf7');
  const answer = answerPhone(host, call.first, { prologue, ephemeral: newKeys(hex('bbdb4cdbd309f1a1f2e1456967fe288cadd6f712d65dc7b7793d5e63da6b375b')), payload: hex('4d757272617920526f746862617264') });
  assert.equal(bytesToHex(answer.answer), '95ebc60d2b1fa672c1f46a8aa265ef51bfe38e7ccb39ec5be34069f1448088435361e70b2ed446e6c9ec387d1d6b3b840f194e373979d241b203c4acafccf5');
  const done = call.finish(answer.answer);
  assert.equal(bytesToHex(done.hash), '0b0f68fb0c27e03ce9b97565995ed4838cc0581b762ef72b062f6a546419fad7');
  assert.equal(bytesToHex(answer.hash), bytesToHex(done.hash));
  assert.equal(bytesToHex(answer.phone), bytesToHex(phone.public));
});

function connected() {
  const host = newKeys(), phone = newKeys();
  const call = callHost(phone, host.public);
  const answer = answerPhone(host, call.first);
  return { host, phone, call, atHost: answer.secure, atPhone: call.finish(answer.answer).secure };
}
const LIMIT = 1e7;

test('messages of every length arrive whole, in both directions', () => {
  const { atHost, atPhone } = connected();
  assert.equal(atHost.check, atPhone.check);
  assert.match(atHost.check, /^\d{6}$/);
  for (const n of [0, 1, 59_999, 60_000, 60_001, 200_000]) {
    const message = new Uint8Array(n).fill(7);
    for (const [from, to] of [[atPhone, atHost], [atHost, atPhone]] as const) {
      const pieces = from.seal(message);
      const got = pieces.map((p) => to.open(p, LIMIT));
      assert.ok(got.slice(0, -1).every((g) => g === null));
      assert.deepEqual(got.at(-1), message);
    }
  }
});

test('changed, repeated, reordered and oversized messages are refused', () => {
  const say = (s: string) => utf8ToBytes(s);
  let c = connected();
  const [a] = c.atPhone.seal(say('one'));
  a[3] ^= 1;
  assert.throws(() => c.atHost.open(a, LIMIT));
  c = connected();
  const [b] = c.atPhone.seal(say('one'));
  assert.ok(c.atHost.open(b, LIMIT));
  assert.throws(() => c.atHost.open(b, LIMIT));
  c = connected();
  c.atPhone.seal(say('one'));
  const [second] = c.atPhone.seal(say('two'));
  assert.throws(() => c.atHost.open(second, LIMIT));
  c = connected();
  const pieces = c.atPhone.seal(new Uint8Array(100_000));
  c.atHost.open(pieces[0], 70_000);
  assert.throws(() => c.atHost.open(pieces[1], 70_000), /too large/);
});

test('another computer cannot answer for the one in the QR code, and a repeated call opens nothing', () => {
  const { phone, host, call } = connected();
  assert.throws(() => answerPhone(newKeys(), call.first));
  const other = callHost(phone, host.public);
  const forged = answerPhone(host, call.first).answer;
  assert.throws(() => other.finish(forged));
  // Whoever repeats a recorded call gets an answer it cannot use: no message of theirs can be read.
  const replayed = answerPhone(host, call.first);
  assert.throws(() => replayed.secure.open(new Uint8Array(40), LIMIT));
});

test('changes are small and give the same state', () => {
  const before = { text: 'A long enough beginning of an answer', messages: [{ id: 'a', n: 1 }, { id: 'b', n: 2 }], gone: 1, list: [1, 2], nothing: null as unknown };
  const cases: unknown[] = [
    { ...before },
    { ...before, text: `${before.text}, and more` },
    { ...before, text: 'New' },
    { ...before, messages: [...before.messages, { id: 'c', n: 3 }] },
    { ...before, messages: [{ id: 'b', n: 5 }, { id: 'a', n: 1 }] },
    { ...before, messages: [] },
    { text: 'x', list: [], nothing: { id: 'z' } },
    null, [], 'text', 4,
  ];
  for (const after of cases) {
    const patch = diff(before, after);
    if (patch === null) assert.deepEqual(before, after);
    else assert.deepEqual(patched(before, JSON.parse(JSON.stringify(patch))), after);
  }
  assert.equal(diff(before, structuredClone(before)), null);
  assert.deepEqual(diff(before, { ...before, text: `${before.text}!` }), ['o', { text: ['+', '!'] }, []]);
  assert.deepEqual(diff([{ id: 'a' }], [{ id: 'a' }, { id: 'b' }]), ['l', [0, { new: { id: 'b' } }]]);
});
