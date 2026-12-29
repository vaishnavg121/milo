// Opt-in (MILO_LIVE_MATRIX=1): build docs/MODEL_AVAILABILITY_MATRIX.md from each runtime's own
// model metadata. No inference is sent: OpenCode's catalogue, Codex model/list, Claude Code's
// documented aliases and Cursor's session options. "Live-verified" is taken only from evidence
// files of earlier real runs, per exact model id.
import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { WorkspaceService } from '../../src/main/workspace';
import { AgentService } from '../../src/main/agentService';
import { CliRuntimeService } from '../../src/main/cliRuntimeService';
import { chatCapable } from '../../src/shared/modelOrder';
import type { CliModel, CliRuntimeId } from '../../src/shared/runtimes';

const live = process.env.MILO_LIVE_MATRIX === '1';
const json = (file: string) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);

/** Exact model ids with a real, successful response in saved evidence (never by family or provider). */
function liveEvidence() {
  const verified = new Map<string, string>();
  const codex = json('evidence/local/080/codex-live/restriction-results.json');
  if (codex?.model && codex?.c?.pass) verified.set(`codex:${codex.model}`, '0.8.0 restriction checks (3 turns)');
  const polish = json('evidence/local/082/live/polish-live.json');
  if (polish?.turnComplete?.turn === 'complete' && polish.turnComplete.chip) verified.set(`codex:${polish.turnComplete.chip}`, '0.8.2 live turn and confirmed Stop');
  const claude = json('evidence/local/080/claude-live/restriction-results.json');
  if (claude?.resume?.pass) verified.set('claude-code:haiku', '0.8.1 owner-run checks (4 turns)');
  const cursor = json('evidence/local/090/cursor-live/restriction-results.json');
  if (cursor?.resume?.turn === 'complete') verified.set('cursor:default[]', '0.9.0 live checks (Ask mode, resume)');
  const strategies = json('evidence/local/0100/handoff-live/strategies-results.json');
  if (strategies?.codex?.window?.model && strategies?.maximumAnswer) {
    verified.set(`codex:${strategies.codex.window.model}`, '0.10.0 live handoff run (Work turns, reported 475k window)');
    verified.set('cursor:default[]', '0.10.0 live handoff run (Ask mode, answered from handed-off context)');
  }
  return verified;
}
/** Observed refusals (not guesses): a real request answered "upgrade your plan" for this exact id. */
const PLAN_REFUSED = new Map([['cursor:gpt-5.4-nano[reasoning=medium]', 'Cursor answered "Upgrade your plan to continue" on the Free plan (2026-11-27)']]);

test('model availability matrix (metadata only)', { skip: !live, timeout: 600_000 }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-matrix-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const verified = liveEvidence();
  const rows: string[] = [];
  const summary: string[] = [];
  const cell = (s: unknown) => String(s ?? '').replace(/\|/g, '\\|');
  try {
    // OpenCode: its own catalogue for a disposable workspace.
    const work = new WorkspaceService(repo);
    const id = work.select(root).activeId!;
    const agent = new AgentService(repo, work);
    try {
      const state = await agent.connect(id);
      const models = state.catalogue.models.filter((m) => m.inProject || m.connected);
      const chat = models.filter(chatCapable);
      summary.push(`| OpenCode | ${state.catalogue.providers.filter((p) => p.connected).map((p) => p.id).join(', ') || 'none'} | ${models.length} configured (${chat.length} chat/coding, ${models.length - chat.length} specialised, not offered for coding) | reasoning variants per model, from OpenCode | free NVIDIA model live-tested by \`pnpm test:opencode\` |`);
      for (const m of chat.sort((a, b) => a.providerId.localeCompare(b.providerId) || a.id.localeCompare(b.id)))
        rows.push(`| OpenCode | ${cell(m.providerId)} | \`${cell(m.id)}\` | ${cell(m.variants.join(', ') || 'default')} | ${m.contextLimit ? `${Math.round(m.contextLimit / 1000)}k` : 'unknown'} | ${m.readiness === 'VERIFIED' || m.verification?.state === 'VERIFIED' ? 'live-verified' : m.readiness === 'CONFIGURED' ? 'configured · selectable' : m.readiness === 'AUTH_REQUIRED' ? 'needs provider sign-in' : m.readiness.toLowerCase()} | ${m.inputCost === 0 && m.outputCost === 0 ? 'free' : m.inputCost === null ? 'cost unknown' : 'paid'} |`);
    } catch (e) {
      summary.push(`| OpenCode | — | not listed: ${cell((e as Error).message)} | | |`);
    } finally {
      await agent.disconnect?.().catch?.(() => {});
    }

    // CLI runtimes, through Milo's real service.
    const service = new CliRuntimeService(
      repo,
      { root: () => root } as never,
      { has: () => false, get: async () => null, set: async () => {}, remove: async () => {} },
      { approvals: {} as never, dataRoot: path.join(root, 'cli'), openUrl: async () => {} },
    );
    try {
      for (const runtime of ['codex', 'claude-code', 'cursor'] as CliRuntimeId[]) {
        const status = await service.status(runtime, true);
        let models: CliModel[] = [];
        let error = '';
        if (status.account.signedIn) {
          const r = await service.refreshModels(runtime);
          error = r.error;
          models = await service.models(runtime, 'subscription').catch(() => []);
        }
        const account = service.account(runtime, 'subscription');
        summary.push(
          `| ${runtime === 'codex' ? 'Codex' : runtime === 'cursor' ? 'Cursor' : 'Claude Code'} ${status.detection.version} | ${cell(account.accountType || account.state)} | ${models.length} ${runtime === 'claude-code' ? 'documented aliases' : 'reported'}${error ? ` (${cell(error)})` : ''} | ${runtime === 'cursor' ? 'fixed per model by Cursor' : runtime === 'codex' ? 'per model, from model/list' : 'documented levels'} | ${status.gate.executionEnabled ? (status.gate.workEnabled ? 'Chat and Work' : 'Chat only') : 'blocked'} |`,
        );
        for (const m of models) {
          const key = `${runtime}:${m.id}`;
          const state = verified.has(key) ? `live-verified (${verified.get(key)})` : PLAN_REFUSED.has(key) ? `selectable · plan-restricted: ${PLAN_REFUSED.get(key)}` : m.verified ? 'reported · selectable' : 'documented alias · selectable (not verified yet)';
          rows.push(`| ${runtime === 'codex' ? 'Codex' : runtime === 'cursor' ? 'Cursor' : 'Claude Code'} | ${runtime === 'codex' ? 'OpenAI' : runtime === 'cursor' ? 'Cursor (routes to its providers)' : 'Anthropic'} | \`${cell(m.id)}\`${m.isDefault ? ' (default)' : ''} | ${cell(m.fixedEffort ? `${m.fixedEffort} (fixed)` : m.efforts.join(', ') || 'default')} | unknown | ${state} | ${runtime === 'cursor' && !m.isDefault ? 'may need a paid Cursor plan' : 'subscription'} |`);
        }
      }
    } finally {
      service.close();
    }
    summary.push('| Antigravity | — | not listed: coding with Antigravity stays gated; its models appear after connecting a Gemini API key or Enterprise route | from ACP | blocked |');
    assert.ok(rows.length > 0);
    const doc = `# Model availability matrix

Generated by \`tests/live/modelMatrix.test.ts\` on ${new Date().toLocaleDateString('en-CA')} from each runtime's own metadata (no inference sent).

States:
- **live-verified:** this exact model id answered a real request in a recorded run (evidence named in the row).
- **reported · selectable:** the runtime listed it for this account, and Milo can select it.
- **plan-restricted:** a real request was refused by the provider for the account's plan.
- **documented alias:** Claude Code exposes aliases rather than a live catalogue.

Only chat and coding models are listed for OpenCode; embedding, image and reranking models are counted, but not offered for coding.

## Runtimes

| Runtime | Account / providers | Models | Thinking effort | Milo can run it |
| --- | --- | --- | --- | --- |
${summary.join('\n')}

## Models

| Runtime | Provider | Model id | Thinking effort | Context | State | Billing |
| --- | --- | --- | --- | --- | --- | --- |
${rows.join('\n')}
`;
    writeFileSync('docs/MODEL_AVAILABILITY_MATRIX.md', doc);
  } finally {
    repo.close();
    await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }).catch(() => {});
  }
});
