import assert from 'node:assert/strict';
import test from 'node:test';
import type { AutoRun, AutoStep } from '../../src/shared/auto';
import { spell, standOf, timeIn, timeOn, waitFor, whyWaits } from '../../src/shared/autoProgress';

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
