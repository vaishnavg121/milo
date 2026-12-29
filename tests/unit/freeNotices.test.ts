import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dateFromService, dateInKey, KeyDates } from '../../src/main/keyDates';
import { markOf, TERMS, TermsWatch } from '../../src/main/termsWatch';
import { ONLINE_SOURCES } from '../../src/shared/freeSources';

const DAY = 24 * 60 * 60_000;
const store = () => {
  const kept: Record<string, unknown> = {};
  return { kept, setting: <T,>(key: string, other: T) => (kept[key] === undefined ? other : structuredClone(kept[key])) as T, saveSetting: (key: string, value: unknown) => void (kept[key] = structuredClone(value)) } as any;
};
const jwt = (inside: object) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(inside)).toString('base64url')}.signature_0123456789`;
const says = (answers: Record<string, unknown>) => async (url: string) => (url in answers ? new Response(JSON.stringify(answers[url])) : new Response('{}', { status: 401 }));
const nobody = says({});

test('a key that carries its date is read, and Kilo’s old key counts 30 days from the day it was made', () => {
  assert.equal(dateInKey('kilo', jwt({ exp: 1_800_000_000 })), new Date(1_800_000_000_000).toISOString());
  assert.equal(dateInKey('kilo', jwt({ iat: 1_800_000_000 })), new Date(1_800_000_000_000 + 30 * DAY).toISOString());
  assert.equal(dateInKey('groq', jwt({ iat: 1_800_000_000 })), null);
  assert.deepEqual([dateInKey('kilo', 'kilo_pat_abc'), dateInKey('kilo', 'eyJx.broken.y')], [null, null]);
});

test('OpenRouter and Cloudflare tell when a key ends', async () => {
  const router = 'https://openrouter.ai/api/v1/key';
  assert.equal(await dateFromService({ service: 'openrouter', key: 'k' }, says({ [router]: { data: { expires_at: '2027-02-01T00:00:00Z' } } })), '2027-02-01T00:00:00.000Z');
  assert.equal(await dateFromService({ service: 'openrouter', key: 'k' }, says({ [router]: { data: { expires_at: null } } })), null, 'never');
  assert.equal(await dateFromService({ service: 'openrouter', key: 'k' }, says({ [router]: { data: {} } })), undefined);
  const account = 'https://api.cloudflare.com/client/v4/accounts/abc/tokens/verify';
  assert.equal(await dateFromService({ service: 'cloudflare-workers-ai', key: 'k', account: 'abc' }, says({ [account]: { result: { status: 'active', expires_on: '2027-03-01T00:00:00Z' } } })), '2027-03-01T00:00:00.000Z');
  assert.equal(await dateFromService({ service: 'groq', key: 'k' }, async () => { throw Error('nobody asks Groq'); }), undefined);
});

test('Milo reminds 7 days and 1 day before the end and when it is over, once each, and never keeps the key', async () => {
  const repo = store();
  const told: string[][] = [];
  const dates = new KeyDates(repo, { fetch: nobody, tell: (words) => void told.push(words) });
  const now = Date.now();
  const key = jwt({ exp: Math.floor((now + 30 * DAY) / 1000) });
  await dates.connected('kilo', key);
  assert.doesNotMatch(JSON.stringify(repo.kept), /eyJ|signature/);
  assert.deepEqual(dates.notices(now), []);
  const at = (left: number) => now + (30 - left) * DAY;
  dates.look(at(6.5));
  dates.look(at(6));
  assert.deepEqual(told, [['Your Kilo Gateway key runs out in 7 days']]);
  assert.equal(dates.notices(at(6))[0].stage, 7);
  dates.later('kilo', at(6));
  assert.deepEqual(dates.notices(at(5)), [], 'put away until the next stage');
  dates.look(at(0.5));
  assert.equal(dates.notices(at(0.5))[0].stage, 1);
  dates.look(at(-1));
  assert.deepEqual(told.slice(1), [['Your Kilo Gateway key runs out within a day'], ['Your Kilo Gateway key has run out']]);
  // A new key, of which nothing is known, ends all of it.
  await dates.connected('kilo', 'kilo_pat_abcdefghijk');
  assert.deepEqual([dates.all(), dates.notices(at(-1))], [[], []]);
});

test('the user can say the day, also for a key that was there before', () => {
  const dates = new KeyDates(store(), { fetch: nobody, tell: () => {} });
  dates.set('kilo', '2027-01-20');
  assert.equal(dates.all()[0].from, 'user');
  assert.equal(new Date(dates.all()[0].ends!).getDate(), 20, 'the whole day counts, where the user is');
  dates.set('kilo', null);
  assert.deepEqual(dates.all(), [{ service: 'kilo', ends: null, from: 'user' }]);
  dates.set('kilo', undefined);
  assert.deepEqual(dates.all(), []);
});

test('a key that is refused while an agent works is told once, until it works again', () => {
  const told: string[][] = [];
  const dates = new KeyDates(store(), { fetch: nobody, tell: (words) => void told.push(words) });
  dates.refused('groq');
  dates.refused('groq');
  dates.refused('opencode');
  assert.deepEqual(told, [['Groq does not accept your key any more']]);
  assert.equal(dates.notices()[0].stage, 'refused');
  dates.later('groq');
  assert.deepEqual(dates.notices(), []);
  dates.works('groq');
  dates.refused('groq');
  assert.equal(told.length, 2);
});

test('the day of a page counts, not its other words', () => {
  const page = (day: string, more = '') => `<html><script>var a="Last updated: May 1, 2020"</script><p>Terms</p><b>Last Updated:</b> <i>${day}</i>${more}</html>`;
  assert.equal(markOf(page('August 31, 2026'), 'date'), '2026-08-31');
  assert.equal(markOf(page('August 31, 2026', '<p>visitor 42</p>'), 'date'), '2026-08-31');
  assert.equal(markOf('Last updated 26 December 2026', 'date'), '2026-12-26');
  assert.equal(markOf('Effective Date: [April 1, 2026]', 'date'), '2026-04-01');
  assert.equal(markOf('<p>Please wait</p>', 'date'), null);
  assert.equal(markOf(`<!doctype html>${'x '.repeat(600)}`, 'text'), null, 'an error page is not the text');
  const text = 'Words of the rules. '.repeat(40);
  assert.equal(markOf(text, 'text'), markOf(text.replaceAll('. ', '.\n\n'), 'text'));
});

test('changed rules are told once, for services in use only', async () => {
  const repo = store();
  const told: string[][] = [];
  let day = 'June 1, 2026';
  const asked: string[] = [];
  const watch = new TermsWatch(repo, { fetch: async (url) => (asked.push(url), new Response(`Last updated: ${day}`)), used: () => ['kilo'], tell: (news) => void told.push(news.map((n) => n.what)) });
  await watch.look();
  assert.deepEqual([told, asked.length], [[], 2], 'the first look only remembers');
  assert.ok(asked.every((url) => url.startsWith('https://kilo.ai/')));
  day = 'June 9, 2026';
  await watch.look();
  await watch.look();
  assert.deepEqual(told, [['terms', 'privacy']]);
  assert.equal(watch.news.length, 2);
  day = 'June 1, 2026';
  await watch.look();
  assert.equal(told.length, 1, 'an older copy of the page is no news');
  watch.read('kilo');
  assert.deepEqual(watch.news, []);
});

test('every service has a page with its rules that Milo can watch', () => {
  for (const s of ONLINE_SOURCES) assert.ok(TERMS.some((t) => t.service === s.id), s.id);
  assert.ok(TERMS.every((t) => t.url.startsWith('https://')));
});

test('for a key that was there before, Milo asks once when it runs out', async () => {
  const dates = new KeyDates(store(), { fetch: nobody, tell: () => assert.fail('a question is no news') });
  const now = Date.now();
  const asked = () => dates.notices(now, ['kilo', 'groq', 'openrouter']).map((n) => [n.service, n.stage]);
  assert.deepEqual(asked(), [['kilo', 'ask']], 'only where keys usually end');
  dates.look(now);
  dates.later('kilo', now);
  assert.deepEqual(asked(), []);
  await dates.connected('kilo', 'kilo_pat_abcdefghijk');
  assert.deepEqual(asked(), [['kilo', 'ask']], 'a new key is a new question');
  dates.set('kilo', '2030-01-20');
  assert.deepEqual(asked(), []);
});
