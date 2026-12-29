import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deriveTaskList, groupSteps, stepsSummary, TURN_DIFF } from '../../src/shared/agentSteps';

test('routine steps that follow each other fold together; plans, answers and images stay visible', () => {
  const steps = [
    { kind: 'command', exitCode: 1, status: 'failed' },
    { kind: 'command', exitCode: 0, status: 'completed' },
    { kind: 'question', status: 'answered' },
    { kind: 'file', paths: ['a.ts'], status: 'completed' },
    { kind: 'plan' },
    { kind: 'tool' },
    { kind: 'reasoning' },
    {},
  ];
  const groups = groupSteps(steps);
  assert.deepEqual(groups.map((g) => [g.steps.length, g.folded]), [[2, true], [1, false], [1, false], [1, false], [3, true]]);
  assert.deepEqual(groups.flatMap((g) => g.steps), steps, 'nothing is dropped or reordered');
  assert.equal(groupSteps([]).length, 0);
});

test('the folded line counts steps, changed files and failures', () => {
  assert.equal(
    stepsSummary([
      { kind: 'command', exitCode: 1, status: 'failed' },
      { kind: 'command', exitCode: 0, status: 'completed' },
      { kind: 'tool', status: 'error' },
      { kind: 'file', paths: ['a.ts', 'b.ts'] },
      { kind: 'file', paths: ['a.ts'] },
    ]),
    '5 steps · 2 files changed · 2 failed',
  );
  assert.equal(stepsSummary([{ kind: 'command', exitCode: 0 }, { kind: 'tool', status: 'completed' }]), '2 steps');
});

test('the time of a finished answer counts from its first step, not from when it was saved', () => {
  const step = (id: string, at: number) => ({ id, kind: 'command', name: id, status: 'completed', startedAt: at, endedAt: at + 500 }) as never;
  assert.equal(deriveTaskList([step('ls', 1000), step('rg a', 5000)], { startedAt: 9000 })?.elapsedMs, 4500);
});

test('all changes together at the end are not a step of their own', () => {
  const steps = [{ id: 'a', kind: 'file', name: 'lamps.html', paths: ['lamps.html'] }, { id: 'turn-diff', kind: 'file', name: TURN_DIFF }] as never[];
  assert.equal(stepsSummary(steps), '1 step · 1 file changed');
});
