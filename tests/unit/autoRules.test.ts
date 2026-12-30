import test from 'node:test';
import assert from 'node:assert/strict';
import { AutoRouter, type AutoTask } from '../../src/main/autoRouter';
import type { AutoCandidate } from '../../src/shared/auto';

/** Choices for people without a Jev key: Milo's own rules, from the same facts. */
const router = new AutoRouter(() => null);
const task = (more: Partial<AutoTask> = {}): AutoTask => ({ role: 'worker', title: 'x', detail: '', difficulty: 'normal', problems: [], builtBy: [], ...more });
const one = (runtime: AutoCandidate['runtime'], model: string, cost: AutoCandidate['cost'], more: Partial<AutoCandidate> = {}): AutoCandidate => ({
  runtime, route: 'subscription', model, modelName: model, about: '', known: '', efforts: ['low', 'high'], tier: 2, cost, points: null, usedPercent: 20, contextWindow: null, session: null, passed: 0, failed: 0, turnsHere: 0, ...more,
} as AutoCandidate);
const sol = (m = {}) => one('codex', 'sol', 3, { points: 95, ...m });
const terra = (m = {}) => one('codex', 'terra', 2, { points: 92, ...m });
const opus = (m = {}) => one('claude-code', 'opus', 3, { points: 97, ...m });
const sonnet = (m = {}) => one('claude-code', 'sonnet', 2, { points: 95, ...m });
const free = (m = {}) => one('opencode', 'lightning', 0, { points: 90, usedPercent: null, ...m });
const weak = (m = {}) => one('opencode', 'tiny', 0, { points: 45, usedPercent: null, ...m });
const picks = async (t: AutoTask, all: AutoCandidate[]) => (await router.pick(t, all)).model;

test('without Jev: free and cheap models do plain work, strong ones what matters', async () => {
  const all = [sol(), terra(), opus(), sonnet(), free(), weak()];
  assert.equal(await picks(task({ difficulty: 'easy' }), all), 'lightning');
  assert.equal(await picks(task(), all), 'lightning');
  assert.equal(await picks(task(), [sol(), terra(), opus(), sonnet(), weak()]), 'sonnet');
  assert.ok(['sol', 'opus'].includes(await picks(task({ role: 'lead' }), all)));
  assert.ok(['sol', 'opus'].includes(await picks(task({ matters: true }), all)));
  assert.ok(['sol', 'opus'].includes(await picks(task({ difficulty: 'hard' }), all)));
});

test('a small project is planned with less thinking', async () => {
  const levels = { efforts: ['low', 'medium', 'high', 'xhigh'] };
  assert.equal((await router.pick(task({ role: 'lead', difficulty: 'hard' }), [sol(levels)])).effort, 'high');
  assert.equal((await router.pick(task({ role: 'lead', difficulty: 'hard', small: true }), [sol(levels)])).effort, 'medium');
  assert.equal((await router.pick(task({ role: 'lead', difficulty: 'hard', small: true }), [sol()])).effort, null, 'it has no such level');
  assert.equal((await router.pick(task({ difficulty: 'hard' }), [sol(levels)])).effort, 'high', 'hard work itself is as before');
});

test('without Jev: work goes where more of the plan is left, and is spread over the plans', async () => {
  assert.equal(await picks(task({ role: 'lead' }), [sol({ usedPercent: 90 }), opus({ usedPercent: 10 })]), 'opus');
  assert.equal(await picks(task({ role: 'lead' }), [sol({ usedPercent: 10 }), opus({ usedPercent: 90 })]), 'sol');
  assert.equal(await picks(task(), [terra({ turnsHere: 0 }), sonnet({ turnsHere: 8 })]), 'terra');
  assert.equal(await picks(task(), [terra({ turnsHere: 8 }), sonnet({ turnsHere: 0 })]), 'sonnet');
});

test('without Jev: bad results count, and a test is done by someone else', async () => {
  assert.equal(await picks(task(), [terra(), sonnet({ points: 50 })]), 'terra');
  assert.equal(await picks(task(), [terra(), sonnet({ failed: 2 })]), 'terra');
  assert.equal(await picks(task({ role: 'tester', builtBy: ['claude-code/sonnet'] }), [terra(), sonnet()]), 'terra');
  // Whoever knows the work goes on with it, unless its context is nearly full.
  assert.equal(await picks(task(), [terra({ session: { contextPercent: 20 } }), sonnet()]), 'terra');
  assert.equal(await picks(task(), [terra({ session: { contextPercent: 85 } }), sonnet()]), 'sonnet');
});

test('without Jev: the reason says why, and does not ask for a key', async () => {
  const pick = await router.pick(task({ role: 'lead' }), [sol(), opus({ usedPercent: 60 })]);
  assert.equal(pick.why, 'Milo’s choice among 2 options: 95 of 100 test points, high cost, 20% of its plan used.');
  const failing = new AutoRouter(() => async () => { throw Error('offline'); });
  assert.match((await failing.pick(task({ role: 'lead' }), [sol(), opus()])).why, /^Milo’s choice among 2 options: .*Jev did not answer: offline$/);
});
