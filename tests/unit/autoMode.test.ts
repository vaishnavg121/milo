import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RUNTIME_CAPABILITIES, TASK_KINDS, cliFacts, eligibleCandidates, requirementsFor, type RuntimeFacts } from '../../src/shared/autoMode';
import type { AccountStatus } from '../../src/shared/accounts';

const account = (runtime: AccountStatus['runtime'], state: AccountStatus['state'], extra: Partial<AccountStatus> = {}): AccountStatus => ({
  runtime, route: 'subscription', state, installed: true, version: '1', accountType: null, email: null, checkedAt: null, error: '', keyPresent: false, runtimeBlocked: '', busy: null, ...extra,
});
const model = { id: 'm', name: 'M', efforts: [], defaultEffort: null, verified: true, images: false };

test('Auto Mode eligibility is deterministic and lists every reason', () => {
  const facts: RuntimeFacts[] = cliFacts(
    [account('codex', 'signed-in'), account('claude-code', 'signed-out'), account('cursor', 'signed-in'), account('antigravity', 'signed-in', { runtimeBlocked: 'Restrictions not verified for 1.2.' })],
    [{ runtime: 'codex', models: [model], ready: true }, { runtime: 'cursor', models: [model], ready: true }],
  );
  const work = eligibleCandidates({ needsWork: true, needsImages: false, minContextTokens: null, excluded: [] }, facts);
  assert.deepEqual(work.map((c) => c.runtime), ['codex', 'claude-code', 'cursor', 'opencode', 'antigravity'], 'fixed order');
  assert.deepEqual(work.filter((c) => c.eligible).map((c) => c.runtime), ['codex']);
  assert.match(work[1].reasons.join(), /Not connected/);
  assert.match(work[2].reasons.join(), /Chat mode only/);
  assert.match(work[3].reasons.join(), /no status/);
  assert.match(work[4].reasons.join(' '), /Restrictions not verified.*Chat mode only/);
  assert.deepEqual(eligibleCandidates({ needsWork: true, needsImages: false, minContextTokens: null, excluded: [] }, facts), work, 'same input, same answer');

  const chat = eligibleCandidates({ needsWork: false, needsImages: false, minContextTokens: null, excluded: ['codex'] }, facts);
  assert.deepEqual(chat.filter((c) => c.eligible).map((c) => c.runtime), ['cursor']);
  assert.match(chat[0].reasons.join(), /Excluded by you/);
  const images = eligibleCandidates({ needsWork: false, needsImages: true, minContextTokens: null, excluded: [] }, facts);
  assert.match(images.find((c) => c.runtime === 'cursor')!.reasons.join(), /images/);
  const small = eligibleCandidates({ needsWork: false, needsImages: false, minContextTokens: 100_000, excluded: [] }, facts.map((f) => ({ ...f, contextTokens: 32_000 })));
  assert.match(small[0].reasons.join(), /below 100,000/);
  const none = eligibleCandidates({ needsWork: false, needsImages: false, minContextTokens: null, excluded: [] }, cliFacts([account('codex', 'signed-in')], [{ runtime: 'codex', models: [], ready: true }]));
  assert.match(none[0].reasons.join(), /No models/);
  assert.equal(RUNTIME_CAPABILITIES.cursor.work, false, 'Cursor stays Chat only');
});

test('Jev is not a coding runtime candidate', () => {
  assert.ok(!Object.keys(RUNTIME_CAPABILITIES).some((k) => /jev|typesafe/i.test(k)));
});

test('plugin capabilities (v0.10.5): a task that needs one is eligible only where a ready, signed-in plugin is allowed', async () => {
  const { eligibleCandidates, pluginsFor } = await import('../../src/shared/autoMode');
  const ready = { installed: true, connected: true, executionBlocked: '', workBlocked: '', models: [{ id: 'm', name: 'M', images: true, verified: true }], contextTokens: 200000 };
  const facts = (['codex', 'claude-code', 'cursor'] as const).map((runtime) => ({ runtime, ...ready }));
  const plugins = [
    { id: 'docs', name: 'Docs', trust: 'official' as const, capabilities: ['documentation' as const, 'network' as const], runtimes: ['codex' as const], tools: [], authReady: true, health: 'ready' as const, scope: 'global' as const, requiresApproval: true, sideChatTools: [], calls: { total: 0, failed: 0, medianMs: null } },
    { id: 'gh', name: 'GitHub', trust: 'official' as const, capabilities: ['read-repositories' as const], runtimes: ['claude-code' as const, 'codex' as const], tools: [], authReady: false, health: 'auth-required' as const, scope: 'global' as const, requiresApproval: true, sideChatTools: [], calls: { total: 0, failed: 0, medianMs: null } },
  ];
  const task = { needsWork: false, needsImages: false, minContextTokens: null, excluded: [], needsCapabilities: ['documentation' as const] };
  const r = eligibleCandidates(task, facts, plugins);
  assert.equal(r.find((c) => c.runtime === 'codex')?.eligible, true);
  assert.match(r.find((c) => c.runtime === 'claude-code')!.reasons.join(' '), /No ready plugin to look up documentation is allowed for Claude Code/);
  // A plugin that needs sign-in does not count; the same input always gives the same answer.
  assert.deepEqual(pluginsFor('read-repositories', 'codex', plugins), []);
  assert.deepEqual(eligibleCandidates(task, facts, plugins), r);
  // Without plugin needs nothing changes for existing callers.
  assert.equal(eligibleCandidates({ ...task, needsCapabilities: [] }, facts).filter((c) => c.eligible).length, 3);
});

test('v0.10.6 task kinds: general tasks need no project or Work mode; project work needs a project; nothing is picked or granted', () => {
  assert.deepEqual(Object.keys(TASK_KINDS), ['general-question', 'study', 'research', 'document', 'finance', 'coding', 'project-work', 'tool-use']);
  const base = { needsImages: false, minContextTokens: null, excluded: [] };
  const study = requirementsFor('study', { ...base, project: { kind: 'none' } });
  assert.equal(study.needsWork, false);
  const facts: RuntimeFacts[] = (['codex', 'claude-code', 'cursor', 'opencode'] as const).map((runtime) => ({ runtime, installed: true, connected: true, executionBlocked: null, workBlocked: null, models: ['m'], contextTokens: null }) as unknown as RuntimeFacts);
  const general = eligibleCandidates(study, facts);
  assert.ok(general.find((c) => c.runtime === 'codex')!.eligible, 'a study question runs without a project');
  assert.match(general.find((c) => c.runtime === 'opencode')!.reasons.join(' '), /needs a project folder/);
  const work = eligibleCandidates(requirementsFor('project-work', { ...base, project: { kind: 'none' } }), facts);
  assert.ok(work.every((c) => !c.eligible));
  assert.match(work.find((c) => c.runtime === 'codex')!.reasons.join(' '), /Choose a project/);
});
