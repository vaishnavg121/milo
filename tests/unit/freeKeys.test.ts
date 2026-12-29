import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readKeys, shortKey } from '../../src/shared/freeKeys';

const n = (length: number, of = 'a1b2c3d4e5f6') => of.repeat(20).slice(0, length);
const KEYS = {
  nvidia: `nvapi-${n(40)}`, openrouter: `sk-or-v1-${n(64)}`, groq: `gsk_${n(52)}`, google: `AIzaSy${n(33)}`, zai: `${n(32)}.${n(16)}`,
  kilo: `eyJ${n(20)}.eyJ${n(40)}.${n(43)}`, 'cloudflare-workers-ai': `cfut_${n(40)}`,
};
const sorted = (text: string) => Object.fromEntries(readKeys(text).keys.map((k) => [k.service, k.key]));

test('keys on lines of their own are sorted by how they look', () => {
  assert.deepEqual(sorted(Object.values(KEYS).reverse().join('\n')), KEYS);
  assert.deepEqual(readKeys(Object.values(KEYS).join(' ')).unknown, []);
  for (const kind of ['pat', 'bot']) assert.deepEqual(sorted(`kilo_${kind}_${n(40)}`), { kilo: `kilo_${kind}_${n(40)}` }, 'Kilo’s newer keys');
  assert.deepEqual(sorted(`AQ.Ab${n(40)}`), { google: `AQ.Ab${n(40)}` }, 'Google’s newer keys');
});

test('a .env file, names beside keys and names above keys', () => {
  assert.deepEqual(sorted(`GROQ_API_KEY="${KEYS.groq}"\nexport AGNES_API_KEY=${n(48)}\n`), { groq: KEYS.groq, agnes: n(48) });
  assert.deepEqual(sorted(`FreeAI: ${n(30)}\n\nAgnes\n${n(44)}`), { freeai: n(30), agnes: n(44) });
  // How a key looks counts more than the word beside it.
  assert.deepEqual(sorted(`Google ${KEYS.groq}`), { groq: KEYS.groq });
});

test('a key that nothing names is asked about, and nothing is guessed', () => {
  const r = readKeys(`${n(40, 'q7w8e9')}\nhello this is not a key\nhttps://build.nvidia.com/settings/api-keys`);
  assert.deepEqual([r.keys, r.unknown], [[], [n(40, 'q7w8e9')]]);
  // An empty line ends a name's reach.
  assert.equal(readKeys(`Agnes\n\n${n(44)}`).unknown.length, 1);
});

test('Cloudflare’s account number goes with its key', () => {
  const id = '1234567890abcdef1234567890abcdef';
  assert.equal(readKeys(`${id}\n${KEYS['cloudflare-workers-ai']}`).keys[0].account, id);
  assert.deepEqual([readKeys(id).keys, readKeys(id).account], [[], id]);
});

test('keys that cost money or open too much are left out, with the reason', () => {
  const r = readKeys(`sk-ant-api03-${n(40)}\nsk-proj-${n(40)}\ncfk_${n(40)}\nghp_${n(36)}\nsk-ant-api03-${n(41)}`);
  assert.equal(r.keys.length + r.unknown.length, 0);
  assert.equal(r.refused.length, 4);
  assert.doesNotMatch(JSON.stringify(r), /a1b2c3/, 'the key itself is not passed on');
});

test('a key is shown only in part', () => assert.equal(shortKey(KEYS.groq), `gsk_…${KEYS.groq.slice(-3)}`));
