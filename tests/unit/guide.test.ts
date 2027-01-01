// “Ask Milo”: every feature has a card, every card leads somewhere, and an answer can only name what is there.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cardsFor, Guide, guideRequest, guideSchema, wrongGuide, type GuideState } from '../../src/main/guide';
import { MEDIA_TOOLS } from '../../src/main/media/service';
import { settingsRegistry, settingsSections } from '../../src/renderer/src/settingsRegistry';
import { GUIDE, GUIDE_NEEDS } from '../../src/shared/guide';
import { ASKED } from '../fixtures/askMilo';

const all: GuideState = Object.fromEntries(Object.keys(GUIDE_NEEDS).map((k) => [k, true])) as GuideState;

test('every page, setting and tool has a card, and no card names one that is gone', () => {
  const covered = GUIDE.flatMap((c) => c.covers || []);
  const labels = settingsRegistry.map((s) => s.label);
  const tools = MEDIA_TOOLS.map((t) => t.name).filter((n) => /^(make|edit)_/.test(n));
  assert.deepEqual([...labels, ...tools].filter((l) => !covered.includes(l)), [], 'without a card');
  assert.deepEqual(covered.filter((l) => ![...labels, ...tools].includes(l)), [], 'named, but not there');
  assert.equal(new Set(covered).size, covered.length, 'one card each');
  const state = readFileSync('src/renderer/src/state.tsx', 'utf8');
  const pages = [.../page: ((?:'\w+' \| )+'\w+') \}/.exec(state)![1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
  const reached = GUIDE.flatMap((c) => ('page' in c.go ? [c.go.page as string] : 'videos' in c.go ? ['videos'] : 'settings' in c.go ? ['settings'] : []));
  assert.deepEqual(pages.filter((p) => !['home', 'agents'].includes(p) && !reached.includes(p)), []);
  for (const c of GUIDE) {
    if (!('settings' in c.go)) continue;
    const { settings, target } = c.go;
    assert.ok(settingsSections.some(([id]) => id === settings), c.id);
    if (target) assert.ok(settingsRegistry.some((s) => s.section === settings && s.selector === target), `${c.id}: ${target}`);
  }
  assert.equal(new Set(GUIDE.map((c) => c.id)).size, GUIDE.length);
});
test('the card that fits is among those the model reads in full', () => {
  const lost = ASKED.filter(([q, id]) => id && !cardsFor(q).some((c) => c.id === id)).map(([q, id]) => `${q} -> ${id}, got ${cardsFor(q).map((c) => c.id)}`);
  assert.deepEqual(lost, []);
  assert.deepEqual(cardsFor('zzz qqq'), []);
});
test('an answer with an invented feature or number is refused', () => {
  const ok = { can: 'yes' as const, text: 'Milo cuts your talk to the best parts.', ways: [{ id: 'edit-recording', why: 'It is a recording of yours.' }] };
  assert.equal(wrongGuide(ok, 'a reel'), '');
  assert.match(wrongGuide({ ...ok, ways: [{ id: 'tiktok', why: 'It posts it.' }] }, 'a reel'), /nothing called tiktok/);
  assert.match(wrongGuide({ ...ok, ways: [] }, 'a reel'), /no way/);
  assert.match(wrongGuide({ ...ok, text: 'It takes 7 minutes.' }, 'a reel'), /number 7/);
  assert.equal(wrongGuide({ ...ok, text: 'Your 45 minutes become a reel.' }, 'my 45 minute talk'), '');
  assert.equal(wrongGuide({ can: 'no', text: 'Milo cannot order food.', ways: [] }, 'pizza'), '');
  assert.equal(guideSchema.safeParse({ ...ok, extra: 1 }).success, false);
});
test('what is missing goes to the model in words, and nothing personal does', () => {
  const text = guideRequest('Cut the pauses out of my podcast', { ...all, ffmpeg: false, listen: false });
  assert.match(text, /edit-recording: Edit my recording\nCuts a film[^#]+Missing on this computer: FFmpeg\nWould make it better, not there: the download for voice typing/);
  assert.ok(text.length < 14_000, String(text.length));
});
test('only free models that do not learn are asked, and without them the cards stand for themselves', async () => {
  const asked: unknown[] = [];
  let closed = 0;
  const make = (think: () => Promise<never> | Promise<object>, open = true, state = all) => new Guide({
    open: () => open,
    think: async (_chat, options, _title, _text, schema, wrong) => {
      asked.push(options);
      const a = schema.parse(await think());
      assert.equal(wrong(a), '');
      return a;
    },
    state: async () => state, room: () => ({ chatId: 'c', done: () => closed++ }),
  });
  const good = await make(async () => ({ can: 'yes', text: 'Milo cuts your talk to the best parts.', ways: [{ id: 'edit-recording', why: 'It is yours.' }] }), true, { ...all, ffmpeg: false }).ask('1', 'a reel from my talk');
  assert.deepEqual([good.ways[0].id, good.ways[0].missing, good.ways[0].why, good.ways[0].go], ['edit-recording', ['FFmpeg'], 'It is yours.', { videos: 'edit' }]);
  assert.deepEqual(asked, [{ installs: false, free: true, openCode: true, share: false, reads: 'strict', picker: 'milo', agents: 1, quick: true }]);
  const none = await make(async () => { throw Error('all rest'); }).ask('2', 'a reel from my talk');
  assert.equal(none.text, null);
  assert.ok(none.ways.some((w) => w.id === 'edit-recording'));
  assert.equal(closed, 2);
  await make(async () => ({}), false).ask('3', 'a reel');
  assert.equal(asked.length, 2);
});

test('nobody waits for a model that does not end, and the fitting cards are there without one', async () => {
  let closed = 0;
  const guide = new Guide({ open: () => true, think: () => new Promise<never>(() => {}), state: async () => all, room: () => ({ chatId: 'c', done: () => closed++ }), patience: 40 });
  const near = await guide.cards('1', 'a reel from my talk');
  assert.ok(near.text === null && near.ways.some((w) => w.id === 'edit-recording'));
  const began = Date.now();
  const late = await guide.ask('2', 'a reel from my talk');
  assert.deepEqual([late.text, late.ways], [null, near.ways]);
  assert.ok(Date.now() - began < 1000);
  // A newer question ends the older one at once.
  const slow = new Guide({ open: () => true, think: () => new Promise<never>(() => {}), state: async () => all, room: () => ({ chatId: 'c', done: () => closed++ }), patience: 60_000 });
  const first = slow.ask('3', 'a reel from my talk');
  await new Promise((r) => setTimeout(r, 5));
  void slow.ask('4', 'a website');
  assert.equal((await first).text, null);
  slow.close();
  // Its hidden conversation stays until the model is really done with it.
  assert.equal(closed, 0);
});
