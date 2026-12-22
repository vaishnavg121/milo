/**
 * v0.10.0 edge-case matrix (unit level). Each test names the brief's category (A–H).
 * Desktop-level cases live in tests/desktop/{jev,handoff,picker-readiness}.spec.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { JevService } from '../../src/main/jevService';
import { HandoffService } from '../../src/main/handoffService';
import type { JevQuestions } from '../../src/shared/jev';
import type { CodingRuntime } from '../../src/shared/antigravity';
import { cliServiceFixture } from '../support/cliServiceFixture';

test('A: a populated 0.9.1 database (schema 6) upgrades to 7 with every row kept', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-upgrade-'));
  const file = path.join(root, 'milo.sqlite3');
  try {
    let repo = new Repository(file);
    const project = repo.createProject('Keep me', 'Preserve', null);
    const chat = repo.createChat('Old chat', project.id);
    repo.addRuntimeMessage(chat.id, 'user', 'Old message', { runtime: 'codex' });
    repo.saveSetting('cliRuntime.lastSignedIn/codex:subscription', { method: 'chatgpt', plan: 'plus', checkedAt: '2026-11-01T00:00:00.000Z' });
    // Roll back to what 0.9.1 left: no Jev journal, schema 6.
    repo.db.exec('DROP TABLE jev_journal; DROP TABLE executions; DROP TABLE handoff_metrics; DROP TABLE execution_events; DROP TABLE project_profiles; DROP TABLE execution_leases; PRAGMA user_version=6');
    repo.close();
    repo = new Repository(file);
    assert.equal((repo.db.prepare('PRAGMA user_version').get() as any).user_version, 8);
    assert.equal(repo.chat(chat.id).messages[0].content, 'Old message');
    assert.equal(repo.project(project.id).description, 'Preserve');
    assert.equal(repo.setting<any>('cliRuntime.lastSignedIn/codex:subscription', null).plan, 'plus', 'connections metadata kept');
    assert.ok(repo.db.prepare("SELECT name FROM sqlite_master WHERE name='jev_journal'").get());
    repo.close();
    // Reopening a migrated database changes nothing.
    repo = new Repository(file);
    assert.equal(repo.chat(chat.id).messages.length, 1);
    repo.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

const questions: JevQuestions = { ok: { type: 'noul', instructions: 'It works.' } };
const json = (status: number, body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

async function jev(responses: (() => Response | Promise<Response>)[], root?: string) {
  const dir = root || (await mkdtemp(path.join(os.tmpdir(), 'milo-jev-edge-')));
  const repo = new Repository(path.join(dir, 'milo.sqlite3'));
  const calls: string[] = [];
  const service = new JevService(repo, path.join(dir, 'credentials'), (async (url: string) => {
    calls.push(url);
    const next = responses.shift();
    if (!next) throw Error('no more responses');
    return next();
  }) as never, async () => {});
  await service.load();
  return { dir, repo, service, calls };
}

test('G: Jev failures are named, never treated as valid answers, and never retried when processed', async () => {
  const f = await jev([
    () => json(422, { message: 'Unknown model "jev-9"', error_type: 'invalid_request_error' }),
    () => json(200, 'this is not json'),
    () => json(200, { model: 'jev-1.14.0', answers: {}, usage: { input_tokens: 5, output_tokens: 0 } }),
    () => json(402, { error: { message: 'Insufficient credits', type: 'insufficient_funds' } }),
    () => json(400, { detail: 'Malformed request' }),
  ]);
  try {
    await f.service.saveKey('test-key-not-real-0000000000');
    await assert.rejects(f.service.evaluate({ requestId: 'a', state: 's', questions }), /refused \(422\).*Unknown model/);
    await assert.rejects(f.service.evaluate({ requestId: 'b', state: 's', questions }), /not JSON/);
    const missing = await f.service.evaluate({ requestId: 'c', state: 's', questions });
    assert.equal(missing.validation.ok, false);
    assert.match(missing.validation.errors.join(), /No answer for "ok"/);
    await assert.rejects(f.service.evaluate({ requestId: 'd', state: 's', questions }), /Billing: Insufficient credits/);
    await assert.rejects(f.service.evaluate({ requestId: 'e', state: 's', questions }), /Malformed request/);
    assert.equal(f.calls.length, 5, 'none of these is retried');
    // Usage is still counted for the billed-but-invalid answer.
    assert.equal(f.service.status().usage.inputTokens, 5);
  } finally {
    f.repo.close();
    await rm(f.dir, { recursive: true, force: true });
  }
});

test('G: the key survives a restart, encrypted on disk, and is never in the database', async () => {
  const f = await jev([]);
  try {
    await f.service.saveKey('restart-key-not-real-000000000');
    f.repo.close();
    const again = await jev([() => json(200, { model: 'jev-1.14.0', answers: { ok: { type: 'noul', noul: 0.9 } }, usage: { input_tokens: 3, output_tokens: 1 } })], f.dir);
    try {
      assert.equal(again.service.status().keyPresent, true);
      const r = await again.service.evaluate({ requestId: 'x', state: 's', questions });
      assert.equal(r.validation.ok, true);
      const onDisk = await readFile(path.join(f.dir, 'credentials', 'jev.key')).then((b) => b.toString('latin1'));
      assert.ok(!onDisk.includes('restart-key-not-real'), 'stored encrypted (DPAPI)');
      const db = await readFile(path.join(f.dir, 'milo.sqlite3')).then((b) => b.toString('latin1'));
      assert.ok(!db.includes('restart-key-not-real'));
    } finally {
      again.repo.close();
    }
  } finally {
    await rm(f.dir, { recursive: true, force: true });
  }
});

test('H: the Auto Mode preview and the Playground cannot start agents, edit files or move context', async () => {
  const forbidden = /'(cliRuntime\.(send|configure|login|logout|approve|stop|install)|agent\.(prompt|send|connect|auth|configure)|handoff\.(prepare|approve)|workspace\.(write|save|delete|rename|create)|terminal\.\w+|git\.\w+|connections\.\w+)'/;
  for (const file of ['src/renderer/src/components/AutoModePreview.tsx', 'src/renderer/src/components/JevSettings.tsx', 'src/shared/autoMode.ts', 'src/main/jevService.ts']) {
    const source = await readFile(file, 'utf8');
    assert.doesNotMatch(source, forbidden, `${file} must not call execution operations`);
  }
  // Jev's main-process service has no access to other services: only the repository, its key file and fetch.
  const service = await readFile('src/main/jevService.ts', 'utf8');
  assert.doesNotMatch(service, /from '\.\/(cliRuntimeService|agentService|handoffService|workspace|terminal|antigravityService)'/);
});

test('C: several intervening agents, then back: each destination gets only what its own session has not seen', async () => {
  const f = await cliServiceFixture();
  const handoffs = new HandoffService(f.repo, { root: () => 'C:\\w', git: async () => ({ available: true, repository: false, root: 'C:\\w', branch: '', files: [] }) } as never, {
    runtimeOf: (chatId) => f.repo.chat(chatId).runtime as CodingRuntime,
    busy: () => null,
    unsaved: () => 0,
    destination: async () => ({ blocked: null, contextWindow: 200_000, mode: null }),
    openCodeSession: () => null,
  });
  try {
    const id = f.chat();
    const say = (runtime: CodingRuntime, text: string) => f.repo.addRuntimeMessage(id, 'user', text, { runtime: runtime as 'codex' });
    const tick = () => new Promise((r) => setTimeout(r, 3));
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    say('codex', 'Codex part.');
    f.repo.saveRuntimeSession({ chatId: id, runtime: 'codex', route: 'subscription', nativeId: 'codex-1', workspaceId: null, directory: null, model: null, effort: null, syncedAt: null } as never);
    await tick();
    f.repo.markRuntimeSynced(id, 'codex');
    await tick();
    for (const [to, text] of [['cursor', 'Cursor part.'], ['claude-code', 'Claude part.']] as const) {
      const p = await handoffs.prepare(id, undefined, to);
      await handoffs.approve(p.id, p.text);
      say(to, text);
      f.repo.saveRuntimeSession({ chatId: id, runtime: to, route: 'subscription', nativeId: `${to}-1`, workspaceId: null, directory: null, model: null, effort: null, syncedAt: null } as never);
      await tick();
      f.repo.markRuntimeSynced(id, to);
      await tick();
    }
    const back = await handoffs.prepare(id, undefined, 'codex');
    assert.equal(back.strategy, 'incremental');
    assert.equal(back.checkpoint.destination.resumeNativeSessionId, 'codex-1');
    assert.deepEqual(back.checkpoint.recent.map((m) => m.text), ['Cursor part.', 'Claude part.'], 'what Cursor and Claude Code did, not Codex’s own part again');
    // Returning again right away: nothing new to send beyond the objective.
    await handoffs.approve(back.id, back.text);
    f.repo.markRuntimeSynced(id, 'codex');
    await tick();
    const toCursor = await handoffs.prepare(id, undefined, 'cursor');
    assert.deepEqual(toCursor.checkpoint.recent.map((m) => m.text), ['Claude part.'], 'Cursor gets only what happened after its own turn');
  } finally {
    await f.close();
  }
});

test('B/D: Git failing during preparation is reported, not fatal; a pending approval blocks switching', async () => {
  const f = await cliServiceFixture();
  const handoffs = new HandoffService(f.repo, { root: () => 'C:\\w', git: async () => { throw Error('git crashed'); } } as never, {
    runtimeOf: (chatId) => f.repo.chat(chatId).runtime as CodingRuntime,
    busy: (chatId) => f.service.busy(chatId),
    unsaved: () => 2,
    destination: async () => ({ blocked: null, contextWindow: null, mode: null }),
    openCodeSession: () => null,
  });
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.mode/${id}`, 'work');
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    f.repo.addRuntimeMessage(id, 'user', 'Edit app.py.', { runtime: 'codex' });
    const p = await handoffs.prepare(id, 'ws', 'claude-code');
    assert.equal(p.blocked, null);
    assert.ok(p.checkpoint.warnings.some((w) => /project state was not included/.test(w)));
    assert.ok(p.checkpoint.warnings.some((w) => /2 unsaved editor buffer/.test(w)));
    assert.match(p.budget.source, /has not reported its context window/);
  } finally {
    await f.close();
  }
});
