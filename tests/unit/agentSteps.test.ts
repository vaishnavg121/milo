import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupSteps, stepsSummary } from '../../src/shared/agentSteps';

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
