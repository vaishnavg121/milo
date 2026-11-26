// Opt-in LIVE cross-runtime test (MILO_LIVE_HANDOFF=1): one Milo conversation, real Codex and
// real Cursor, Milo's real services, a disposable Git project. 3 short prompts:
// Codex implements a calculator with tests (Work mode) -> handoff to Cursor (Chat/Ask mode review)
// -> back to Codex (its own thread, incremental update). Approvals: only file changes inside the
// disposable project and Python test commands are approved; anything else is declined.
// Claude Code is not used here (this test may run inside a Claude Code session).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { CliRuntimeService } from '../../src/main/cliRuntimeService';
import { HandoffService } from '../../src/main/handoffService';
import type { CodingRuntime } from '../../src/shared/antigravity';

const live = process.env.MILO_LIVE_HANDOFF === '1';
const evidence = path.resolve('evidence/local/091/handoff-live');
const scrub = (s: string) => s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/g, '<email>');

test('LIVE handoff: Codex -> Cursor -> Codex in one conversation', { skip: !live, timeout: 1_800_000 }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-handoff-live-'));
  const project = path.join(root, 'calculator');
  mkdirSync(project);
  writeFileSync(path.join(project, 'README.md'), '# Calculator\n');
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
    destination: async (runtime) => {
      const s = await service.status(runtime as 'codex', false);
      return { blocked: s.gate.executionEnabled ? null : s.gate.reason, contextWindow: null, mode: s.gate.workEnabled ? null : 'chat' };
    },
    openCodeSession: () => null,
  });
  const results: Record<string, unknown> = { prompts: 0, approvals: [] as string[] };
  const id = randomUUID();
  const at = new Date().toISOString();
  repo.db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?)').run(id, 'handoff live', null, 0, at, at);
  repo.saveSetting(`chat.runtime/${id}`, 'codex');
  repo.saveSetting(`chat.mode/${id}`, 'work');
  const turn = async (runtime: 'codex' | 'cursor', text: string) => {
    await service.send(runtime, id, 'ws', text);
    results.prompts = Number(results.prompts) + 1;
    for (let i = 0; i < 2400; i++) {
      const s = await service.state(runtime, id);
      for (const a of s.approvals) {
        const safe = a.kind === 'file' ? a.paths.every((p) => p.toLowerCase().startsWith(project.toLowerCase())) : /\b(python|pytest|py)\b/i.test(a.title);
        (results.approvals as string[]).push(`${runtime}:${safe ? 'approved' : 'declined'}:${a.title.slice(0, 80)}`);
        await service.approve(runtime, id, a.id, safe ? 'accept' : 'decline');
      }
      if (s.turn !== 'running' && s.turn !== 'stopping') return s;
      await new Promise((r) => setTimeout(r, 500));
    }
    throw Error('turn did not finish');
  };
  try {
    // 1. Codex implements (Work mode, cheapest listed effort).
    await service.status('codex', true);
    const models = await service.models('codex', 'subscription');
    const m = models.find((x) => x.isDefault) || models[0];
    await service.configure('codex', id, { model: m.id, ...(m.efforts.includes('low') ? { effort: 'low' } : {}) });
    const c1 = await turn('codex', 'Create calc.py with add, subtract, multiply and divide (divide raises ValueError on division by zero) and test_calc.py using unittest, then run: python -m unittest -q. Keep it short. Do not modify README.md.');
    results.codex1 = { turn: c1.turn, text: scrub(c1.text).slice(-300), files: readdirSync(project).filter((f) => !f.startsWith('.')) };
    assert.equal(c1.turn, 'complete');
    assert.ok(existsSync(path.join(project, 'calc.py')));

    // 2. Hand off to Cursor (Chat/Ask mode: review only).
    repo.saveSetting(`chat.mode/${id}`, 'chat');
    const toCursor = await handoffs.prepare(id, 'ws', 'cursor');
    assert.equal(toCursor.blocked, null);
    results.toCursor = { estimate: toCursor.estimate, constraints: toCursor.checkpoint.constraints, git: toCursor.checkpoint.git, tools: toCursor.checkpoint.toolActivity.length, mode: toCursor.checkpoint.mode };
    await handoffs.approve(toCursor.id, toCursor.text);
    await service.configure('cursor', id, { model: 'default[]' });
    const r = await turn('cursor', 'Review calc.py and test_calc.py in the current folder. List at most two concrete problems, or say there are none. Do not suggest creating files that already exist.');
    results.cursor = { turn: r.turn, text: scrub(r.text).slice(0, 800), issue: r.issue?.message || null };
    assert.equal(r.turn, 'complete');

    // 3. Back to Codex: its own thread, only what changed since.
    repo.saveSetting(`chat.mode/${id}`, 'work');
    const back = await handoffs.prepare(id, 'ws', 'codex');
    results.back = { incremental: back.incremental, resume: back.checkpoint.destination.resumeNativeSessionId === repo.runtimeSession(id, 'codex')?.nativeId, recent: back.checkpoint.recent.length, estimate: back.estimate };
    assert.equal(back.incremental, true);
    await handoffs.approve(back.id, back.text);
    const c2 = await turn('codex', 'In one or two sentences: what did the reviewer say, and is any change needed? Do not change files.');
    results.codex2 = { turn: c2.turn, text: scrub(c2.text).slice(0, 600), sameThread: repo.runtimeSession(id, 'codex')?.nativeId === c1.nativeId };
    assert.equal(c2.turn, 'complete');
    results.readmeUntouched = git('status', '--porcelain', 'README.md').trim() === '';
  } finally {
    writeFileSync(path.join(evidence, 'handoff-results.json'), scrub(JSON.stringify(results, null, 2)));
    service.close();
    repo.close();
    await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }).catch(() => {});
  }
});
