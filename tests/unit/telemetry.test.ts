import assert from 'node:assert/strict';
import test from 'node:test';
import { commandKind, median, outcomeEvidence, performanceGroups, type ExecutionRecord } from '../../src/shared/telemetry';

test('command kinds come from the command text only; unknown commands stay "other"', () => {
  assert.equal(commandKind('pnpm test'), 'test');
  assert.equal(commandKind('pnpm run test:unit'), 'test');
  assert.equal(commandKind('python -m pytest -q tests/'), 'test');
  assert.equal(commandKind('node --import tsx --test tests/unit/a.test.ts'), 'test');
  assert.equal(commandKind('cargo test --all'), 'test');
  assert.equal(commandKind('go test ./...'), 'test');
  assert.equal(commandKind('npx tsc --noEmit'), 'typecheck');
  assert.equal(commandKind('mypy src'), 'typecheck');
  assert.equal(commandKind('pnpm build'), 'build');
  assert.equal(commandKind('eslint .'), 'lint');
  assert.equal(commandKind('ruff check .'), 'lint');
  assert.equal(commandKind('git status'), 'other');
  assert.equal(commandKind('echo tests pass'), 'other');
  assert.equal(commandKind('cat test.txt'), 'other');
});

const cmd = (command: string, exitCode: number | null) => ({ kind: 'command', title: `Run: ${command}`, command, exitCode });
const file = { kind: 'file', title: 'Edited a.py', paths: ['a.py'] };

test('verified only with a reported check that exited 0 after the last change', () => {
  assert.equal(outcomeEvidence([file, cmd('pytest', 0)], 'complete').status, 'verified');
  assert.equal(outcomeEvidence([cmd('pytest', 0), file], 'complete').status, 'unverified');
  assert.match(outcomeEvidence([cmd('pytest', 0), file], 'complete').reason, /before the last file change/);
  assert.equal(outcomeEvidence([file, cmd('pytest', 1)], 'complete').status, 'failed-check');
  assert.equal(outcomeEvidence([file, cmd('pytest', null)], 'complete').status, 'unverified');
  assert.match(outcomeEvidence([file, cmd('pytest', null)], 'complete').reason, /exit codes/);
  assert.equal(outcomeEvidence([file, cmd('git diff', 0)], 'complete').status, 'unverified');
  assert.equal(outcomeEvidence([file], 'complete').status, 'unverified');
  assert.equal(outcomeEvidence([], 'complete').status, 'not-applicable');
  // A failing check followed by a fix and a passing check: the last state is what counts.
  assert.equal(outcomeEvidence([file, cmd('pytest', 1), file, cmd('pytest', 0)], 'complete').status, 'verified');
  // Stopped or failed turns are never verified, even with passing checks.
  assert.equal(outcomeEvidence([file, cmd('pytest', 0)], 'stopped').status, 'unverified');
  assert.equal(outcomeEvidence([file, cmd('pytest', 0)], 'error').status, 'unverified');
});

test('assistant text claiming success is not evidence (only activity is read)', () => {
  const e = outcomeEvidence([{ kind: 'reasoning', title: 'All tests pass', text: 'pytest: 10 passed' } as any, file], 'complete');
  assert.equal(e.status, 'unverified');
  assert.equal(e.checks.length, 0);
});

test('median and grouping report counts with sample sizes, no scores', () => {
  assert.equal(median([]), null);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 3);
  const base = (over: Partial<ExecutionRecord>): ExecutionRecord => ({
    id: Math.random().toString(36), schema: 1, chatId: 'c', workspaceId: 'w', runtime: 'codex', model: 'm', effort: null, mode: 'work', route: 'subscription',
    startedAt: '2026-11-28T00:00:00.000Z', endedAt: '2026-11-28T00:00:01.000Z', durationMs: 1000, firstEventMs: 100, outcome: 'complete', errorKind: null,
    tools: { total: 0, failed: 0 }, commands: { total: 0, failed: 0 }, filesChanged: 0, approvals: { asked: 1, approved: 1, declined: 0 }, questions: 0, waiting: { permissionMs: 0, inputMs: 0 }, unavailable: { toolDurationMs: null, cost: null },
    tokens: null, handoffId: null, evidence: { status: 'verified', reason: '', checks: [] }, ...over,
  });
  const groups = performanceGroups([
    base({}),
    base({ durationMs: 3000, outcome: 'error', evidence: { status: 'unverified', reason: '', checks: [] }, tokens: { input: 10, output: 5, contextWindow: null, source: 'codex' } }),
    base({ runtime: 'claude-code', model: null }),
  ]);
  assert.equal(groups.length, 2);
  const codex = groups.find((g) => g.runtime === 'codex')!;
  assert.equal(codex.runs, 2);
  assert.equal(codex.outcomes.complete, 1);
  assert.equal(codex.outcomes.error, 1);
  assert.equal(codex.verified, 1);
  assert.equal(codex.unverified, 1);
  assert.equal(codex.medianDurationMs, 2000);
  assert.deepEqual(codex.tokens, { input: 10, output: 5, reportedRuns: 1 });
  assert.ok(!('score' in codex) && !('rank' in codex));
});

test('files changed counts named paths only (a whole-turn diff entry is not a file)', async () => {
  const { Repository } = await import('../../src/main/database');
  const { TelemetryService } = await import('../../src/main/telemetryService');
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const dir = await mkdtemp(path.join(tmpdir(), 'milo-files-'));
  const repo = new Repository(path.join(dir, 'm.db'));
  try {
    const t = new TelemetryService(repo, (s) => s);
    const r = t.record({
      chatId: repo.createChat('c').id, workspaceId: null, runtime: 'codex', model: null, effort: null, mode: 'work', route: null, startedAt: 0, endedAt: 1, firstEventAt: null, outcome: 'complete', errorKind: null,
      activity: [{ kind: 'file', title: 'calc.py', paths: ['calc.py'] }, { kind: 'file', title: 'test_calc.py', paths: ['test_calc.py'] }, { kind: 'file', title: 'All changes in this turn' }],
      approvals: { asked: 0, approved: 0, declined: 0 }, questions: 0, usage: null, handoffId: null,
    })!;
    assert.equal(r.filesChanged, 2);
  } finally {
    repo.close();
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});
