// Opt-in LIVE test of v0.10.0 handoff strategies (MILO_LIVE_HANDOFF=1): real Codex and real Cursor,
// Milo's real services, a disposable Git project (never Milo's own repository). About 7 short prompts.
//   1. Maximum: Codex implements with an early requirement and a later correction -> Cursor (Chat)
//      must know the objective, the correction, the files and the reported tests from the context.
//   4. Custom: a message with a code word is excluded -> Cursor must not know it.
//   5. Interrupted: a Codex turn is stopped -> the handoff lists it as possibly incomplete.
//   6. Smaller budget: Smart with a padded conversation keeps the early constraint.
//   3. Incremental: back to Codex in its own thread with only what changed since.
// Approvals: only file changes inside the project and Python commands are approved.
// Claude Code is not used here (this test may run inside a Claude Code session).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { CliRuntimeService } from '../../src/main/cliRuntimeService';
import { HandoffService } from '../../src/main/handoffService';
import type { CodingRuntime } from '../../src/shared/antigravity';

const live = process.env.MILO_LIVE_HANDOFF === '1';
const evidence = path.resolve('evidence/local/0100/handoff-live');
const scrub = (s: string) => s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/g, '<email>');

test('LIVE v0.10 strategies: Maximum, Custom, interrupted, smaller budget, Incremental (Codex + Cursor)', { skip: !live, timeout: 2_400_000 }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-strategies-live-'));
  const project = path.join(root, 'inventory');
  mkdirSync(project);
  writeFileSync(path.join(project, 'README.md'), '# Inventory\n');
  const git = (...args: string[]) => execFileSync('git', ['-C', project, ...args], { encoding: 'utf8' });
  git('init', '-q');
  git('-c', 'user.name=Milo test', '-c', 'user.email=test@example.invalid', 'add', '.');
  git('-c', 'user.name=Milo test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'start');
  mkdirSync(evidence, { recursive: true });
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const workspace = {
    root: () => project,
    git: async () => ({
      available: true,
      repository: true,
      root: project,
      branch: git('rev-parse', '--abbrev-ref', 'HEAD').trim(),
      files: git('status', '--porcelain').split('\n').filter(Boolean).map((l) => ({ status: l.slice(0, 2).trim(), path: l.slice(3) })),
    }),
  };
  const service = new CliRuntimeService(
    repo,
    workspace as never,
    { has: () => false, get: async () => null, set: async () => {}, remove: async () => {} },
    { approvals: {} as never, dataRoot: path.join(root, 'cli'), openUrl: async () => {} },
  );
  const handoffs = new HandoffService(repo, workspace as never, {
    runtimeOf: (chatId) => repo.chat(chatId).runtime as CodingRuntime,
    busy: (chatId) => service.busy(chatId),
    unsaved: () => 0,
    destination: async (runtime, chatId) => {
      const s = await service.status(runtime as 'codex', false);
      const w = service.contextWindow(chatId, runtime as 'codex');
      return { blocked: s.gate.executionEnabled ? null : s.gate.reason, contextWindow: w?.tokens ?? null, windowSource: w?.source, mode: s.gate.workEnabled ? null : 'chat' };
    },
    openCodeSession: () => null,
  });
  const results: Record<string, any> = { prompts: 0, approvals: [] as string[] };
  const id = randomUUID();
  const at = new Date().toISOString();
  repo.db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?)').run(id, 'strategies live', null, 0, at, at);
  repo.saveSetting(`chat.runtime/${id}`, 'codex');
  repo.saveSetting(`chat.mode/${id}`, 'work');
  const wait = async (runtime: 'codex' | 'cursor', stopAfterMs?: number) => {
    const started = Date.now();
    let stopped = false;
    for (let i = 0; i < 2400; i++) {
      const s = await service.state(runtime, id);
      for (const a of s.approvals) {
        const safe = a.kind === 'file' ? a.paths.every((p) => p.toLowerCase().startsWith(project.toLowerCase())) : /\b(python|pytest|py)\b/i.test(a.title);
        results.approvals.push(`${runtime}:${safe ? 'approved' : 'declined'}:${a.title.slice(0, 80)}`);
        await service.approve(runtime, id, a.id, safe ? 'accept' : 'decline');
      }
      if (stopAfterMs && !stopped && Date.now() - started > stopAfterMs && s.turn === 'running') {
        stopped = true;
        await service.stop(id);
      }
      if (s.turn !== 'running' && s.turn !== 'stopping') return s;
      await new Promise((r) => setTimeout(r, 500));
    }
    throw Error('turn did not finish');
  };
  const turn = async (runtime: 'codex' | 'cursor', text: string, stopAfterMs?: number) => {
    await service.send(runtime, id, 'ws', text);
    results.prompts++;
    return wait(runtime, stopAfterMs);
  };
  const handoff = async (to: 'codex' | 'cursor', options: Parameters<HandoffService['prepare']>[3] = {}) => {
    const p = await handoffs.prepare(id, 'ws', to, options);
    assert.equal(p.blocked, null, String(p.blocked));
    await handoffs.approve(p.id, p.text);
    return p;
  };
  try {
    await service.status('codex', true);
    await service.status('cursor', true);
    const models = await service.models('codex', 'subscription');
    const m = models.find((x) => x.isDefault) || models[0];
    await service.configure('codex', id, { model: m.id, ...(m.efforts.includes('low') ? { effort: 'low' } : {}) });
    await service.configure('cursor', id, { model: 'default[]' });

    // 1. Codex: early requirement, then a correction.
    const c1 = await turn('codex', 'Create inventory.py with a function add_item(stock: dict, name: str, qty: int) -> dict that returns a new dict (never mutate the input). Quantities must never go negative: raise ValueError. Add test_inventory.py with unittest and run: python -m unittest -q. Do not modify README.md.');
    assert.equal(c1.turn, 'complete');
    const c2 = await turn('codex', 'Correction: names must be stored lower-case (so "Apple" and "apple" are the same item). Update the code and tests, run them again, and keep it short.');
    assert.equal(c2.turn, 'complete');
    results.codex = { files: existsSync(path.join(project, 'inventory.py')), window: service.contextWindow(id, 'codex') };

    // Maximum (default) to Cursor in Chat mode.
    repo.saveSetting(`chat.mode/${id}`, 'chat');
    const max = await handoff('cursor');
    results.maximum = { strategy: max.strategy, budget: max.budget, estimate: max.estimate.tokens, compression: max.checkpoint.compression, evidence: max.checkpoint.evidence.length, constraints: max.checkpoint.constraints };
    assert.equal(max.strategy, 'maximum');
    const r1 = await turn('cursor', 'Answer from the handoff context only, without reading files: (1) the objective, (2) the correction the user made later, (3) which files exist, (4) what the last test run reported. One line each.');
    results.maximumAnswer = scrub(r1.text).slice(0, 1200);
    results.maximumIssue = r1.issue ? scrub(`${r1.issue.kind}: ${r1.issue.title}: ${r1.issue.message}`).slice(0, 400) : null;
    assert.equal(r1.turn, 'complete', String(results.maximumIssue));
    assert.match(r1.text, /lower[- ]?case/i, 'the later correction survived');
    assert.match(r1.text, /inventory\.py/i);

    // 4. Custom: exclude a message that holds a code word.
    repo.addRuntimeMessage(id, 'user', 'For the record, the code word is PERIWINKLE-42.', { runtime: 'cursor' });
    const secretId = repo.chat(id).messages.filter((x) => x.role === 'user').at(-1)!.id;
    repo.saveSetting(`chat.mode/${id}`, 'work');
    const allIds = repo.chat(id).messages.filter((x) => x.role === 'user' || x.role === 'assistant').map((x) => x.id);
    // Back to Codex, Custom: everything except the code-word message (sync layer off, so the whole conversation is offered).
    const custom = await handoff('codex', { strategy: 'custom', layers: ['objective', 'history', 'checkpoint', 'project'], messageIds: allIds.filter((x) => x !== secretId) });
    results.custom = { included: custom.checkpoint.recent.length, excludedSent: custom.text.includes('PERIWINKLE'), warnings: custom.checkpoint.warnings };
    assert.equal(custom.text.includes('PERIWINKLE'), false, 'excluded material is not sent');
    const c3 = await turn('codex', 'Without reading any file: do you know a code word from this conversation? Answer "yes: <word>" or "no". Do not change files.');
    results.customAnswer = scrub(c3.text).slice(0, 300);
    assert.doesNotMatch(c3.text, /PERIWINKLE/i);

    // 5. Interrupted turn, then a handoff that lists it.
    const stopped = await turn('codex', 'Add a remove_item function with tests, then run the tests. Take your time and explain each step.', 4000);
    results.interrupted = { turn: stopped.turn, saved: scrub(repo.chat(id).messages.filter((x) => x.role === 'assistant').at(-1)?.content.slice(-160) || '') };
    assert.match(stopped.turn, /stopped|complete/);
    repo.saveSetting(`chat.mode/${id}`, 'chat');
    // 6. Smaller budget: Smart with padding, early constraint must survive.
    for (let i = 0; i < 40; i++) repo.addRuntimeMessage(id, 'assistant', `Log ${i}: ${'polling inventory sync… '.repeat(30)}`, { runtime: 'codex' });
    const smart = await handoff('cursor', { strategy: 'smart' });
    results.smart = { estimate: smart.estimate.tokens, budget: smart.budget.tokens, compression: smart.checkpoint.compression, uncertain: smart.checkpoint.uncertain, neverNegative: smart.checkpoint.constraints.some((c) => /never go negative/i.test(c)) };
    if (stopped.turn === 'stopped') assert.ok(smart.checkpoint.uncertain.length > 0, 'a stopped turn is listed as possibly incomplete');
    assert.ok(smart.estimate.tokens <= smart.budget.tokens);
    const r2 = await turn('cursor', 'From the handoff context only: which rule about quantities did the user set at the start, and was any turn interrupted? Two short lines.');
    results.smartAnswer = scrub(r2.text).slice(0, 600);
    assert.match(r2.text, /negative/i);

    // 3. Incremental back to Codex: its own thread, only what changed since.
    repo.saveSetting(`chat.mode/${id}`, 'work');
    const back = await handoffs.prepare(id, 'ws', 'codex');
    results.incremental = { strategy: back.strategy, suggested: back.suggested, resume: back.checkpoint.destination.resumeNativeSessionId === repo.runtimeSession(id, 'codex')?.nativeId, recent: back.checkpoint.recent.length, estimate: back.estimate.tokens };
    assert.equal(back.suggested, 'incremental');
    await handoffs.approve(back.id, back.text);
    const threadBefore = repo.runtimeSession(id, 'codex')?.nativeId;
    const c4 = await turn('codex', 'In one sentence: what did the reviewer (Cursor) say most recently? Do not change files.');
    results.incrementalAnswer = scrub(c4.text).slice(0, 400);
    results.sameThread = repo.runtimeSession(id, 'codex')?.nativeId === threadBefore;
    assert.equal(results.sameThread, true);
    results.readmeUntouched = git('status', '--porcelain', 'README.md').trim() === '';
    results.handoffHistory = repo.setting(`handoff.history/${id}`, []);
  } finally {
    writeFileSync(path.join(evidence, 'strategies-results.json'), scrub(JSON.stringify(results, null, 2)));
    service.close();
    repo.close();
    await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }).catch(() => {});
  }
});
