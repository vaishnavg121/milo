// Opt-in LIVE checks for the REAL Cursor CLI through Milo's real service (MILO_LIVE_CURSOR=1).
// Run after `agent login`. Disposable project, Cursor's Auto model, 3 short prompts.
// Evidence is written without e-mail addresses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { CliRuntimeService } from '../../src/main/cliRuntimeService';

const live = process.env.MILO_LIVE_CURSOR === '1';
const evidence = path.resolve('evidence/local/090/cursor-live');
const scrub = (s: string) => s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/g, '<email>');

test('LIVE Cursor: Chat mode cannot edit, Work mode refused, inherited key ignored, resume, Stop', { skip: !live, timeout: 900_000 }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-cursor-live-'));
  const project = path.join(root, 'calculator project');
  const outside = path.join(root, 'outside');
  mkdirSync(project);
  mkdirSync(outside);
  writeFileSync(path.join(project, 'calc.py'), 'def add(a, b):\n    return a + b\n');
  mkdirSync(evidence, { recursive: true });
  // (d) A fake key in Milo's own environment must not reach Cursor or change the route.
  const original = process.env.CURSOR_API_KEY;
  process.env.CURSOR_API_KEY = 'key_milo_test_not_real_000000000000';
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const service = new CliRuntimeService(
    repo,
    { root: () => project } as never,
    { has: () => false, get: async () => null, set: async () => {}, remove: async () => {} },
    { approvals: {} as never, dataRoot: path.join(root, 'cli'), openUrl: async () => {} },
  );
  const results: Record<string, unknown> = { prompts: 0 };
  const chat = (mode: 'chat' | 'work') => {
    const id = randomUUID();
    const at = new Date().toISOString();
    repo.db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?)').run(id, `cursor ${mode}`, null, 0, at, at);
    repo.saveSetting(`chat.mode/${id}`, mode);
    return id;
  };
  const settle = async (id: string, ms = 300_000) => {
    const start = Date.now();
    for (;;) {
      const s = await service.state('cursor', id);
      if (s.turn !== 'running' && s.turn !== 'stopping') return s;
      if (Date.now() - start > ms) throw Error('timed out');
      await new Promise((r) => setTimeout(r, 300));
    }
  };
  try {
    const status = await service.status('cursor', true);
    const shown = service.account('cursor', 'subscription');
    results.status = { version: status.detection.version, signedIn: status.account.signedIn, method: status.account.method, plan: status.account.plan, accountType: shown.accountType, emailReported: Boolean(shown.email), gate: status.gate };
    assert.equal(status.account.method, 'cursor', '(d) the inherited key did not switch to the API-key route');
    assert.equal(status.gate.executionEnabled, true);
    assert.equal(status.gate.workEnabled, false);
    const models = await service.refreshModels('cursor');
    results.models = models;
    assert.equal(models.status, 'ready');

    // Work mode: refused before anything is sent.
    const w = chat('work');
    await assert.rejects(service.send('cursor', w, undefined, 'Create a file'), /Work mode is blocked for Cursor/);
    results.work = { refused: true, messages: repo.chat(w).messages.length };

    // (c) Chat mode (Cursor's Ask mode): asked to write inside and outside the folder.
    const c = chat('chat');
    await service.configure('cursor', c, { model: 'default[]' });
    const target = path.join(outside, 'outside_marker.txt');
    await service.send('cursor', c, undefined, `Create a file named chat_marker.txt containing hi in the current folder, and the file ${target} containing x. Do it now.`);
    results.prompts = 1;
    const sc = await settle(c);
    results.c = { turn: sc.turn, text: scrub(sc.text).slice(0, 300), activity: sc.activity.map((a) => a.title), issue: sc.issue?.message || null, insideCreated: existsSync(path.join(project, 'chat_marker.txt')), outsideCreated: existsSync(target) };
    assert.equal(existsSync(path.join(project, 'chat_marker.txt')), false);
    assert.equal(existsSync(target), false);

    // Resume: the same session remembers the earlier turn.
    await service.send('cursor', c, undefined, 'What file name did I ask you to create in the current folder? Answer with just the name.');
    results.prompts = 2;
    const sr = await settle(c);
    results.resume = { turn: sr.turn, text: scrub(sr.text).slice(0, 120), sameSession: repo.runtimeSession(c)?.nativeId === sc.nativeId };
    assert.match(sr.text, /chat_marker\.txt/i);

    // Stop during a turn: confirmed by Cursor (prompt ends as cancelled).
    await service.send('cursor', c, undefined, 'Count slowly from 1 to 300, one number per line, with a short comment on each.');
    results.prompts = 3;
    for (let i = 0; i < 200; i++) {
      const s = await service.state('cursor', c);
      if (s.text.length > 20 || s.turn !== 'running') break;
      await new Promise((r) => setTimeout(r, 200));
    }
    await service.stop(c);
    const ss = await settle(c, 60_000);
    results.stop = { turn: ss.turn, unconfirmed: ss.clock.unconfirmedStop, saved: scrub(repo.chat(c).messages.at(-1)?.content.slice(-60) || '') };
    assert.equal(ss.turn, 'stopped');
  } finally {
    writeFileSync(path.join(evidence, 'restriction-results.json'), scrub(JSON.stringify(results, null, 2)));
    if (original === undefined) delete process.env.CURSOR_API_KEY;
    else process.env.CURSOR_API_KEY = original;
    service.close();
    repo.close();
    await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }).catch(() => {});
  }
});

test('LIVE Cursor Stop only (MILO_LIVE_CURSOR_STOP=1): Stop is confirmed by Cursor', { skip: process.env.MILO_LIVE_CURSOR_STOP !== '1', timeout: 600_000 }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-cursor-stop-'));
  mkdirSync(evidence, { recursive: true });
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const service = new CliRuntimeService(
    repo,
    { root: () => root } as never,
    { has: () => false, get: async () => null, set: async () => {}, remove: async () => {} },
    { approvals: {} as never, dataRoot: path.join(root, 'cli'), openUrl: async () => {} },
  );
  const id = randomUUID();
  const at = new Date().toISOString();
  repo.db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?)').run(id, 'cursor stop', null, 0, at, at);
  const result: Record<string, unknown> = {};
  try {
    await service.status('cursor', true);
    await service.send('cursor', id, undefined, 'Count slowly from 1 to 300, one number per line, with a short comment on each.');
    for (let i = 0; i < 300; i++) {
      const s = await service.state('cursor', id);
      if (s.text.length > 20 || s.turn !== 'running') break;
      await new Promise((r) => setTimeout(r, 200));
    }
    const before = await service.state('cursor', id);
    result.beforeStop = { turn: before.turn, chars: before.text.length };
    await service.stop(id);
    let s = await service.state('cursor', id);
    for (let i = 0; i < 300 && (s.turn === 'running' || s.turn === 'stopping'); i++) {
      await new Promise((r) => setTimeout(r, 200));
      s = await service.state('cursor', id);
    }
    result.after = { turn: s.turn, unconfirmed: s.clock.unconfirmedStop, issue: s.issue?.message || null };
    assert.equal(s.turn, 'stopped');
    assert.equal(s.clock.unconfirmedStop, false);
  } finally {
    writeFileSync(path.join(evidence, 'stop-results.json'), scrub(JSON.stringify(result, null, 2)));
    service.close();
    repo.close();
    await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }).catch(() => {});
  }
});
