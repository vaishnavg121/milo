import assert from 'node:assert/strict';
import test from 'node:test';
import { take } from '../../phone/src/tidings';
import { Repository } from '../../src/main/database';
import { Tells } from '../../src/main/telling';
import { quietAt, tellsOn } from '../../src/shared/tells';

const NONE = { news: [], asks: [], due: [] };
function make() {
  const repo = new Repository(':memory:');
  const at = { now: new Date(2027, 0, 4, 12, 0), watching: false, idle: 0, waiting: [] as string[] };
  const tells = new Tells(repo, { watching: () => at.watching, idle: () => at.idle, waiting: () => at.waiting, now: () => at.now });
  return { repo, at, tells };
}

test('each kind is told where the user wants it, and nothing while they look at Milo', () => {
  const { repo, at, tells } = make();
  assert.equal(tells.take({ kind: 'finished', title: 'Codex is done', text: 'Essay' }), true);
  assert.deepEqual(tells.forPhone(NONE).more, []);
  repo.updatePreferences({ tells: { computer: { finished: false }, phone: { finished: true } } });
  assert.equal(tells.take({ kind: 'finished', title: 'Codex is done', text: 'Essay' }), false);
  assert.equal(tells.forPhone(NONE).more!.length, 1);
  at.watching = true;
  assert.equal(tells.take({ kind: 'videos', title: 'The film is done', text: '' }), false);
  assert.equal(tells.forPhone(NONE).more!.length, 1);
  // Milo is in front, but nobody has been at the computer for a while.
  at.idle = 600;
  tells.take({ kind: 'videos', title: 'The film is done', text: '' });
  assert.equal(tells.forPhone(NONE).more!.length, 2);
  repo.close();
});

test('who switched notifications off before keeps them off on the computer', () => {
  assert.equal(tellsOn({ notifications: false }, 'computer', 'asks'), false);
  assert.equal(tellsOn({ notifications: false, tells: { computer: { asks: true } } }, 'computer', 'asks'), true);
  assert.equal(tellsOn({}, 'computer', 'limits'), false);
});

test('quiet hours let only questions through, over midnight too, and the phone hears the rest afterwards', () => {
  const { repo, at, tells } = make();
  const p = { tells: { quiet: { from: '23:00', to: '07:00' } } };
  assert.deepEqual([22, 23, 3, 7].map((h) => quietAt(p, new Date(2027, 0, 4, h, 0))), [false, true, true, false]);
  repo.updatePreferences(p);
  at.now = new Date(2027, 0, 4, 23, 30);
  at.waiting = ['c1'];
  assert.equal(tells.take({ kind: 'videos', title: 'The film is done', text: '' }), false);
  assert.equal(tells.take({ kind: 'asks', title: 'Codex asks', text: '', chatId: 'c1', asks: true }), true);
  const night = tells.forPhone(NONE);
  assert.deepEqual([night.more!.map((n) => n.tell), night.asks], [['asks'], ['c1']]);
  const first = take({ told: [], asks: [], due: [], silent: false }, night, true);
  assert.deepEqual(first.show.map((n) => n.title), ['Codex asks']);
  // Answered on the computer: gone from the phone. In the morning comes the rest.
  at.waiting = [];
  at.now = new Date(2027, 0, 5, 7, 30);
  const morning = take(first.kept, tells.forPhone(NONE), false);
  assert.deepEqual([morning.gone.length, morning.show.map((n) => n.title)], [1, ['Milo has news for you']]);
  repo.close();
});

test('routines that were switched off for the phone do not all come at once when they are on again', () => {
  const { repo, at, tells } = make();
  const routines = { ...NONE, news: [{ id: 'r', at: new Date(2027, 0, 4, 11, 0).toISOString(), kind: 'ready' as const, title: 'Done', text: '' }] };
  assert.equal(tells.forPhone(routines).news.length, 1);
  repo.updatePreferences({ tells: { phone: { routines: false } } });
  assert.equal(tells.forPhone(routines).news.length, 0);
  repo.updatePreferences({ tells: { phone: { routines: true } } });
  tells.changed(false);
  assert.equal(tells.forPhone(routines).news.length, 0);
  assert.equal(tells.forPhone({ ...routines, news: [{ ...routines.news[0], at: new Date(at.now.getTime() + 1000).toISOString() }] }).news.length, 1);
  repo.close();
});

test('a limit is told once when it is near, and once when it is back', () => {
  const { repo, at, tells } = make();
  const read = (usedPercent: number, runtime: 'codex' | 'claude-code' = 'codex') => tells.limits([{ runtime, route: 'subscription', name: null, plan: null, limits: [{ label: '5-hour limit', usedPercent, resetsAt: new Date(2027, 0, 4, 15, 0).toISOString() }] }], () => 'Codex').map((n) => n.title);
  assert.deepEqual(read(60), []);
  assert.deepEqual(read(92), ['Codex is nearly used up']);
  assert.deepEqual(read(97), []);
  assert.deepEqual(read(3), ['Codex is back']);
  assert.deepEqual(read(100), ['Codex is at its limit']);
  // Nothing new is said by the service, but its time has come.
  at.now = new Date(2027, 0, 4, 15, 1);
  assert.deepEqual(tells.limits([{ runtime: 'codex', route: 'subscription', name: null, plan: null, limits: [] }], () => 'Codex').map((n) => n.title), ['Codex is back']);
  repo.close();
});
