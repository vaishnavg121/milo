// What the phone tells of routines while Milo is closed there.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readPlace } from '../../phone/src/homeScreen';
import { notice, readKept, silence, take, type NewsKept } from '../../phone/src/tidings';
import type { RoutineNews } from '../../src/shared/routines';

const R = '33333333-3333-4333-8333-333333333333';
const news = (id: string, more: Partial<RoutineNews> = {}): RoutineNews => ({ id, at: '2027-01-04T07:00:00.000Z', kind: 'ready', routineId: R, title: 'Salary report is ready', text: 'You earn too little.', ...more });
const kept = (more: Partial<NewsKept> = {}): NewsKept => ({ told: [], asks: [], due: [], silent: false, ...more });

test('phone notifications: nothing old when they are switched on, and everything new once', () => {
  const first = take(null, { news: [news('a')], asks: [], due: [] }, false);
  assert.deepEqual([first.show, first.kept.told], [[], ['a']]);
  const next = take(first.kept, { news: [news('a'), news('b')], asks: [], due: [] }, false);
  assert.deepEqual(next.show.map((n) => n.id), ['b']);
  assert.deepEqual(take(next.kept, { news: [news('a'), news('b')], asks: [], due: [] }, false).show, []);
});
test('phone notifications: a locked phone shows no word of it, unless the user wants that', () => {
  for (const [kind, title] of [['ready', 'Your routine is done'], ['failed', 'A routine did not work'], ['asks', 'Milo needs you']] as const) {
    const plain = notice(news('a', { kind }), false);
    assert.equal(plain.title, title);
    assert.doesNotMatch(JSON.stringify(plain), /Salary|earn/);
  }
  assert.equal(notice(news('a'), true).text, 'You earn too little.');
  assert.deepEqual(readPlace(notice(news('a'), false).go), { page: 'routines', id: R });
  // One about several routines has none to open.
  assert.deepEqual(readPlace(notice(news('a', { routineId: undefined }), false).go), { page: 'routines' });
});
test('phone notifications: a question that was answered on the computer goes away', () => {
  const asked = take(kept(), { news: [news('q', { kind: 'asks', ask: 'x' })], asks: ['x'], due: [] }, false);
  assert.deepEqual([asked.show.length, asked.gone, asked.kept.asks], [1, [], [{ id: 'q', ask: 'x' }]]);
  const later = take(asked.kept, { news: [], asks: [], due: [] }, false);
  assert.deepEqual([later.show, later.gone, later.kept.asks], [[], ['q'], []]);
});
test('phone notifications: a computer that stays silent is told of once, an hour after the result was due', () => {
  const due = [{ id: R, at: '2027-01-04T07:00:00.000Z' }];
  const at = (time: string) => Date.parse(`2027-01-04T${time}:00.000Z`);
  assert.equal(silence(kept({ due }), at('07:50')), null);
  const said = silence(kept({ due }), at('08:10'))!;
  assert.match(said.show[0].title, /has not reported/);
  assert.equal(silence(said.kept, at('12:00')), null);
  assert.equal(silence(kept(), at('12:00')), null, 'no routine, no worry');
  assert.equal(silence(null, at('12:00')), null);
  // It answers again: the notification goes, and the next silence counts anew.
  const back = take(said.kept, { news: [], asks: [], due }, false);
  assert.deepEqual([back.gone, back.kept.silent], [['silent'], false]);
});
test('phone notifications: damaged notes on the phone count as none', () => {
  for (const text of [undefined, null, '', '{', '[]', '{"told":1}']) assert.equal(readKept(text), null);
  assert.deepEqual(readKept(JSON.stringify(kept())), kept());
});
