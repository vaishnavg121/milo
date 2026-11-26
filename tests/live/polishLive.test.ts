// Opt-in LIVE checks for the 0.8.2 polish pass (MILO_LIVE_POLISH=1), on the real installed CLIs.
// Codex: account status, model list, 2 short prompts (one completed, one stopped). Claude Code:
// status read only (`claude auth status`); no Claude Code turn runs from here, because this check
// may itself run inside a Claude Code session. No sign-out or account change is attempted.
// Evidence is written without e-mail addresses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { CliRuntimeService } from '../../src/main/cliRuntimeService';
import { ApprovalMcpServer } from '../../src/main/approvalMcp';
import { accountSummary, type AccountStatus } from '../../src/shared/accounts';

const live = process.env.MILO_LIVE_POLISH === '1';
const evidence = path.resolve('evidence/local/082/live');
const scrub = (s: string) => s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/g, '<email>');

test('LIVE polish checks: status reads, model lists, Codex turn lifecycle (2 prompts)', { skip: !live, timeout: 900_000 }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-polish-live-'));
  const project = path.join(root, 'project');
  mkdirSync(project);
  mkdirSync(evidence, { recursive: true });
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const approvals = new ApprovalMcpServer();
  const published: AccountStatus[] = [];
  const service = new CliRuntimeService(
    repo,
    { root: () => project } as never,
    { has: () => false, get: async () => null, set: async () => {}, remove: async () => {} },
    { approvals, dataRoot: path.join(root, 'cli'), openUrl: async () => {}, publish: (s) => published.push(s) },
  );
  const results: Record<string, unknown> = { prompts: 0 };
  const chat = () => {
    const id = randomUUID();
    const at = new Date().toISOString();
    repo.db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?)').run(id, 'polish live', null, 0, at, at);
    return id;
  };
  const until = async (id: string, done: (s: Awaited<ReturnType<typeof service.state>>) => boolean, ms = 300_000) => {
    const start = Date.now();
    for (;;) {
      const s = await service.state('codex', id);
      if (done(s)) return s;
      if (Date.now() - start > ms) throw Error('timed out');
      await new Promise((r) => setTimeout(r, 300));
    }
  };
  try {
    // Status reads through each CLI's documented interface.
    for (const runtime of ['codex', 'claude-code'] as const) {
      const status = await service.status(runtime, true);
      const shown = service.account(runtime, 'subscription');
      results[runtime] = {
        version: status.detection.version,
        executionEnabled: status.gate.executionEnabled,
        state: shown.state,
        accountType: shown.accountType,
        emailReported: Boolean(shown.email),
        summary: scrub(accountSummary(shown)),
        busyStates: [...new Set(published.filter((p) => p.runtime === runtime).map((p) => p.busy))],
      };
      assert.equal(shown.state, 'signed-in', `${runtime} should be signed in for these checks`);
    }
    // Model lists.
    const codexModels = await service.refreshModels('codex');
    const listed = await service.models('codex', 'subscription');
    results.codexModels = { ...codexModels, defaults: listed.filter((m) => m.isDefault).map((m) => m.id), efforts: Object.fromEntries(listed.map((m) => [m.id, m.efforts])) };
    assert.equal(codexModels.status, 'ready');
    assert.ok(codexModels.count > 0);
    results.claudeModels = (await service.models('claude-code', 'subscription')).map((m) => `${m.id}${m.verified ? '' : ' (not verified yet)'}`);

    // Prompt 1: an ordinary short turn ends as complete, with no notice left behind.
    const a = chat();
    const fallback = listed.find((m) => m.isDefault) || listed[0];
    await service.configure('codex', a, { model: fallback.id, ...(fallback.efforts.includes('low') ? { effort: 'low' } : {}) });
    await service.send('codex', a, undefined, 'Reply with exactly the word OK.');
    results.prompts = 1;
    const doneA = await until(a, (s) => s.turn !== 'running' && s.turn !== 'stopping');
    results.turnComplete = { turn: doneA.turn, notice: doneA.notice.kind, text: doneA.text.slice(0, 40), chip: doneA.model };
    assert.equal(doneA.turn, 'complete');
    assert.equal(doneA.notice.kind, 'none');

    // Prompt 2: Stop during a turn is confirmed by Codex (not the unconfirmed fallback).
    const b = chat();
    await service.configure('codex', b, { model: fallback.id });
    await service.send('codex', b, undefined, 'Count slowly from 1 to 200, one number per line.');
    results.prompts = 2;
    await until(b, (s) => s.text.length > 0 || s.turn !== 'running', 120_000);
    await service.stop(b);
    const doneB = await until(b, (s) => s.turn !== 'running' && s.turn !== 'stopping', 60_000);
    results.turnStopped = { turn: doneB.turn, unconfirmed: doneB.clock.unconfirmedStop, notice: doneB.notice.kind, saved: repo.chat(b).messages.at(-1)?.content.slice(-40) };
    assert.equal(doneB.turn, 'stopped');
    assert.equal(doneB.clock.unconfirmedStop, false, 'Codex confirmed the stop');
  } finally {
    writeFileSync(path.join(evidence, 'polish-live.json'), scrub(JSON.stringify(results, null, 2)));
    service.close();
    approvals.close();
    repo.close();
    await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }).catch(() => {});
  }
});
