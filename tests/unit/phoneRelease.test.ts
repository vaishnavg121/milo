import assert from 'node:assert/strict';
import test from 'node:test';
import { newestPhone } from '../../phone/src/release';

const sha = 'b'.repeat(64);
const key = 'c'.repeat(64);
const release = (build: number | string, change: object = {}, file: object = {}) => ({ tag_name: `phone-v0.1.${build}`, draft: false, body: `Milo for Android.\n\nKey: ${key}\n`, assets: [{ name: 'Milo-phone.apk', size: 7_000_000, digest: `sha256:${sha}`, ...file }], ...change });

test('the phone takes only a newer release of its own app, with a checksum and a key', () => {
  assert.deepEqual(newestPhone([release(9), release(31), release(30)], 12), {
    build: 31, version: '0.1.31', bytes: 7_000_000, sha256: sha, key, url: 'https://github.com/vaishnavg121/milo/releases/download/phone-v0.1.31/Milo-phone.apk',
  });
  assert.equal(newestPhone([release(12), release(11)], 12), null);
  assert.equal(newestPhone([{ ...release(1), tag_name: 'v0.11.0-stage-a.23' }], 0), null, 'the desktop app');
  for (const bad of [release(20, { draft: true }), release(20, { body: null }), release(20, { assets: null }), release(20, {}, { digest: null }), release(20, {}, { name: 'x.apk' }), release('20/../..'), {}, null]) assert.equal(newestPhone([bad], 12), null);
  assert.equal(newestPhone({ message: 'rate limit' }, 12), null);
});
