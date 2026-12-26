import assert from 'node:assert/strict';
import test from 'node:test';
import type { AutoRun, AutoStep } from '../../src/shared/auto';
import { doneIn, partNow, spell, standOf, timeIn, timeOn, trailOf, waitFor, wayOf, whyWaits } from '../../src/shared/autoProgress';

const T = Date.parse('2026-12-26T08:00:00Z');
const at = (min: number) => new Date(T + min * 60_000).toISOString();
const step = (id: string, status: AutoStep['status'], more: Partial<AutoStep> = {}) => ({ id, title: id.toUpperCase(), kind: 'build', status, attempts: [], ...more }) as unknown as AutoStep;
const run = (steps: AutoStep[], more: Partial<AutoRun> = {}) => ({ steps, options: { installs: false }, status: 'working', startedAt: at(0), updatedAt: at(50), ...more }) as unknown as AutoRun;

test('progress counts real steps only', () => {
  assert.equal(standOf(run([])), '');
  assert.equal(standOf(run([step('a', 'done'), step('b', 'working'), step('c', 'waiting')])), 'Step 2 of 3');
  assert.equal(standOf(run([step('a', 'done'), step('b', 'working'), step('c', 'working')])), 'Steps 2 and 3 of 3');
  assert.equal(standOf(run([step('a', 'done'), step('x', 'replaced'), step('c', 'waiting')])), '1 of 2 steps done');
  assert.equal(standOf(run([step('a', 'done'), step('b', 'done')])), 'All 2 steps done');
});
test('times run from the first work on a step, and stop when it is done', () => {
  const attempts = [{ startedAt: at(5), endedAt: at(9) }, { startedAt: at(10), endedAt: at(20) }] as AutoStep['attempts'];
  assert.equal(timeOn(step('a', 'waiting')), null);
  assert.equal(timeOn(step('a', 'done', { attempts }), T + 99 * 60_000), 15 * 60_000);
  assert.equal(timeOn(step('a', 'working', { attempts }), T + 25 * 60_000), 20 * 60_000);
  assert.equal(timeIn(run([]), T + 30 * 60_000), 30 * 60_000);
  assert.equal(timeIn(run([], { status: 'finished' }), T + 90 * 60_000), 50 * 60_000);
  // With a clock only the work counts, whatever the hours in between.
  const clock = { ms: 7 * 60_000, since: at(100) };
  assert.equal(timeIn(run([], { clock }), T + 105 * 60_000), 12 * 60_000);
  assert.equal(timeIn(run([], { status: 'paused', clock: { ...clock, since: null } }), T + 900 * 60_000), 7 * 60_000);
  assert.equal(timeOn(step('a', 'working', { attempts, clock }), T + 101 * 60_000), 8 * 60_000);
  assert.deepEqual([42_000, 185_000, 3_840_000].map(spell), ['42 s', '3 min 5 s', '1 h 4 min']);
});
test('every waiting step says what it waits for', () => {
  const a = step('a', 'working');
  assert.equal(whyWaits(run([a, step('b', 'waiting')]), step('b', 'waiting', { after: ['a'] })), 'needs “A” first');
  const old = step('c', 'waiting');
  assert.equal(whyWaits(run([a, old]), old), 'needs “A” first');
  const free = step('d', 'waiting', { after: [] });
  assert.equal(whyWaits(run([a, free]), free), 'starts after “A”, to keep their files apart');
  assert.equal(whyWaits(run([a, free], { options: { installs: false, agents: 1 } }), free), 'starts when an agent is free');
  assert.equal(whyWaits(run([a]), step('e', 'waiting', { held: true })), 'was paused by you');
  const login = step('f', 'waiting', { login: 'l' });
  assert.equal(whyWaits(run([a, login], { logins: [{ id: 'l', service: 'Supabase', url: '', why: '', values: [], state: 'open' }] }), login), 'needs your sign-in to Supabase');
  assert.equal(waitFor(run([a, old]), a), '“C” needs it first.');
  assert.equal(waitFor(run([a, free]), a), '');
});
test('the way so far only grows, and a repair is no building', () => {
  const did = (from: number, to: number | null) => [{ startedAt: at(from), endedAt: to === null ? null : at(to) }] as AutoStep['attempts'];
  const steps = [step('a', 'done', { attempts: did(5, 10) }), step('b', 'done', { attempts: did(10, 20) }), step('t', 'done', { kind: 'test', attempts: did(20, 25) }), step('r', 'working', { attempts: did(30, null) }), step('q', 'waiting')];
  // A project of an earlier version: Milo works it out from the steps.
  const old = run(steps, { phase: 'work', finalRounds: 1 } as Partial<AutoRun>);
  assert.deepEqual(wayOf(old).map((s) => s.part), ['plan', 'build', 'test', 'repair']);
  assert.equal(partNow(old), 'repair');
  assert.equal(standOf(old), 'Repair 1 of 2');
  assert.equal(doneIn(old, wayOf(old)[1]), 2);
  const trail = (r: AutoRun) => trailOf(r).map((t) => `${t.part} ${t.state}`).join(', ');
  assert.equal(trail(old), 'plan done, build done, repair now, test next', 'a repair stands there only when there is one');
  assert.equal(trail(run([], { phase: 'plan' } as Partial<AutoRun>)), 'plan now, build next, polish next, test next');
  assert.equal(trail(run(steps.slice(0, 3), { status: 'finished', phase: 'finish' } as Partial<AutoRun>)), 'plan done, build done, test done');
  // What the run itself recorded comes first.
  const way = [{ part: 'build', from: at(5), to: at(20) }, { part: 'polish', from: at(20) }] as AutoRun['way'];
  const now = run([steps[0], step('p', 'working', { part: 'polish', attempts: did(21, null) })], { phase: 'work', way } as Partial<AutoRun>);
  assert.deepEqual(wayOf(now).slice(-2), way);
  assert.equal(wayOf({ ...now, startedAt: at(5) }), way);
  assert.deepEqual(wayOf(now)[0], { part: 'plan', from: at(0), to: at(5) }, 'the time before is kept for a project of an earlier version');
  assert.equal(standOf(now), 'Improvement 1 of 1');
});
