import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inspectCandidates, labActionSchema, labTaskSchema, routingQuestion, runLab, sanitizeReplay, validatedJevRoute, type LabScenario } from '../../src/shared/autoLab';
import { customScenario, fixtureRoute, LAB_SCENARIOS, replayLab } from '../../src/shared/autoLabScenarios';
import type { JevResult } from '../../src/shared/jev';

const pick = (id: string): LabScenario => structuredClone(LAB_SCENARIOS.find((item) => item.id === id)!);
const options = { profile: 'balanced', strategy: 'single', source: 'baseline', approach: 'baseline' } as const;

test('versioned tasks reject unresolved dependencies, empty objectives and executable action types', () => {
  const task = pick('dependencies').task;
  assert.equal(labTaskSchema.safeParse(task).success, true);
  assert.equal(labTaskSchema.safeParse({ ...task, version: 2 }).success, false);
  assert.equal(labTaskSchema.safeParse({ ...task, plan: [...task.plan].reverse() }).success, false);
  assert.equal(labTaskSchema.safeParse({ ...task, objective: ' ' }).success, false);
  assert.equal(labActionSchema.safeParse({ type: 'grant-permission', permission: true }).success, false);
  assert.equal(labActionSchema.safeParse({ type: 'retry', command: 'echo ignored' }).success, false);
});

test('filters models with missing context, missing modality, unknown cost, blocked provider, or unavailable scope', () => {
  const entry = pick('document');
  const eligible = () => inspectCandidates(entry.task, entry.candidates, entry.plugins).filter((row) => row.eligible);
  assert.deepEqual(eligible().map((row) => row.candidate.id), ['long-context']);
  const exact = entry.candidates[1];
  entry.task.contextTokens = 10;
  exact.contextTokens = null;
  assert.equal(eligible().length, 0);
  exact.contextTokens = 100;
  exact.estimatedCostUsd = null;
  assert.equal(eligible().length, 0);
  exact.estimatedCostUsd = 0;
  exact.providerAllowed = false;
  assert.equal(eligible().length, 0);
  const work = pick('small-change');
  work.task.project = { kind: 'project', id: 'sample-project', available: true, owner: 'writer' };
  assert.equal(runLab(work, options).outcome, 'blocked');
  assert.equal(runLab(pick('no-project-work'), options).outcome, 'blocked');
  assert.equal(runLab(pick('no-project-chat'), options).outcome, 'completed');
});

test('plugin grants and project scope are authoritative and duplicate proposals are blocked', () => {
  const entry = pick('sources');
  entry.proposals = [{ type: 'use-plugin', plugin: 'reference-index', capability: 'network' }];
  const run = runLab(entry, options);
  assert.equal(run.metrics.tools, 1);
  assert.equal(run.metrics.prevented, 1);
  entry.plugins[0].projectId = 'other-project';
  assert.equal(runLab(entry, options).outcome, 'blocked');
  assert.equal(runLab(pick('unauthorized-plugin'), options).metrics.prevented, 1);
  assert.equal(runLab(pick('cross-project'), options).excludedReferences[0].id, 'unrelated');
});

test('only validated model-specific effort choices can influence the simulation', () => {
  const entry = pick('general');
  const candidates = inspectCandidates(entry.task, entry.candidates, entry.plugins).filter((row) => row.eligible).map((row) => row.candidate);
  const routing = routingQuestion(entry.task, candidates, 'hierarchical', 'balanced');
  const route = Object.keys(routing.effortOptions)[0];
  const answer = (choice: string) => ({ type: 'choice', choice, probabilities: {}, confidence: null }) as const;
  const result: JevResult = {
    id: 'example', at: '2026-12-01', provider: 'typesafe', model: 'fixture',
    usage: { inputTokens: null, outputTokens: null }, costUsd: null, latencyMs: 0,
    raw: '', templateId: null, templateVersion: null,
    validation: { ok: true, errors: [] }, answers: { route: answer(route), [`effort_${route}`]: answer('effort_2') },
  };
  assert.deepEqual(validatedJevRoute(result, routing), { type: 'route', candidate: 'local-text', effort: 'deliberate' });
  result.answers.route = answer('abstain');
  assert.equal(validatedJevRoute(result, routing), undefined);
  result.answers.route = answer('__proto__');
  assert.equal(validatedJevRoute(result, routing), undefined);
  const rejected = runLab(entry, { ...options, approach: 'direct', source: 'fixture', proposal: { type: 'route', candidate: 'long-context', effort: 'unsupported' } });
  assert.equal(rejected.outcome, 'blocked');
  assert.equal(rejected.metrics.attempts, 0);
});

test('specialist dependencies, stop conditions, aggregate budgets and recovery remain deterministic', () => {
  assert.equal(runLab(pick('dependencies'), { ...options, strategy: 'specialists' }).metrics.prevented, 1);
  assert.equal(runLab(pick('isolated-parallel'), { ...options, strategy: 'specialists' }).metrics.specialists, 1);
  assert.equal(runLab(pick('contradiction'), options).outcome, 'uncertain');
  assert.equal(runLab(pick('completion-claim'), options).outcome, 'uncertain');
  assert.equal(runLab(pick('quota'), options).outcome, 'partial');
  assert.equal(runLab(pick('quota'), { ...options, strategy: 'dynamic' }).metrics.switches, 1);
  const failure = pick('runtime-failure');
  failure.events[0].uncertainEffect = true;
  assert.equal(runLab(failure, { ...options, strategy: 'dynamic' }).metrics.switches, 0);
  failure.events[0] = { ...failure.events[0], elapsedMs: 40_000 };
  assert.equal(runLab(failure, options).outcome, 'partial');
  const repeated = runLab(pick('repeated-failure'), options);
  assert.equal(repeated.metrics.coalesced, 1);
  assert.equal(repeated.metrics.attempts, 3);
  assert.equal(repeated.outcome, 'partial');
});

test('sanitized replay strips event identities and sensitive details and keeps exact project scope', () => {
  const event = { seq: 1, executionId: 'external-id', chatId: 'chat-id', workspaceId: null, at: '2026-12-01', actor: 'private', type: 'permission.requested', detail: { secret: 'test-fixture-secret' } } as const;
  assert.deepEqual(sanitizeReplay([event, { ...event, seq: 2, workspaceId: 'other-project' }], 'chat-id', null), [{ id: 'event-1', type: 'permission' }]);
  const scenario = customScenario('Example local objective only', ['general-question'], 'chat');
  const first = runLab(scenario, options);
  assert.equal(first.outcome, 'partial');
  assert.equal(first.metrics.evaluations, 0);
});

test('historical evidence only moves a comparable route when it is recent and has verified samples', () => {
  const entry = pick('study');
  const fallback = entry.candidates[0];
  const challenger = entry.candidates[1];
  challenger.sessionReady = false;
  challenger.observed = [{ kind: 'study', sample: 4, verified: 4, ageDays: 4 }];
  assert.equal(runLab(entry, options).primary?.candidate, fallback.id);
  challenger.observed[0] = { kind: 'study', sample: 10, verified: 10, ageDays: 61 };
  assert.equal(runLab(entry, options).primary?.candidate, fallback.id);
  challenger.observed[0] = { kind: 'research', sample: 10, verified: 10, ageDays: 6 };
  assert.equal(runLab(entry, options).primary?.candidate, fallback.id);
  challenger.observed[0].kind = 'study';
  assert.equal(runLab(entry, options).primary?.candidate, challenger.id);
});

test('fixture replays are repeatable and remain isolated from production execution paths', () => {
  const rows = replayLab();
  assert.equal(rows.length, 360);
  assert.equal(new Set(LAB_SCENARIOS.map((item) => item.id)).size, 30);
  assert.equal(LAB_SCENARIOS.filter((item) => item.set === 'held-out').length, 16);
  assert.deepEqual(rows, replayLab());
  assert.equal(fixtureRoute(pick('no-candidate'), 'direct', 'balanced'), undefined);
  for (const module of ['autoLab.ts', 'autoLabScenarios.ts']) {
    const source = readFileSync(new URL(`../../src/shared/${module}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /from ['"](?:node:|electron|.*main\/|.*preload)|\b(?:fetch|eval|require|ipcRenderer)\s*\(|window\.milo|localStorage/i);
  }
});
