import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { HandoffService, type HandoffDeps } from '../../src/main/handoffService';
import { redactSecrets, sensitivePath } from '../../src/main/secretRedaction';
import { HANDOFF_MARKER, withoutContext } from '../../src/shared/handoff';
import type { CodingRuntime } from '../../src/shared/antigravity';
import { cliServiceFixture } from '../support/cliServiceFixture';

/** The real CLI service and handoff service on one database, with STUB runtimes and Git. */
async function setup(options: { files?: { path: string; status: string }[]; scope?: HandoffDeps['projectScope']; destination?: HandoffDeps['destination'] } = {}) {
  const f = await cliServiceFixture();
  const git = { files: options.files ?? [{ path: 'calc.py', status: 'M' }, { path: 'test_calc.py', status: '??' }, { path: '.env', status: 'M' }] };
  let unsaved = 0;
  const workspace = {
    root: () => 'C:\\work\\calc',
    git: async () => ({ available: true, repository: true, root: 'C:\\work\\calc', branch: 'main', files: git.files }),
  };
  const handoffs = new HandoffService(f.repo, workspace as never, {
    runtimeOf: (chatId) => f.repo.chat(chatId).runtime as CodingRuntime,
    busy: (chatId) => f.service.busy(chatId),
    unsaved: () => unsaved,
    destination: options.destination ?? (async (runtime) =>
      runtime === 'antigravity'
        ? { blocked: 'Coding with Antigravity is not available yet in Milo.', contextWindow: null, mode: null }
        : { blocked: null, contextWindow: null, mode: runtime === 'cursor' ? 'chat' : null }),
    openCodeSession: () => null,
    projectScope: options.scope,
    gitHead: async () => 'abc1234 Add calculator',
  });
  return { f, handoffs, git, setUnsaved: (n: number) => (unsaved = n) };
}

test('cancelled handoff approval leaves runtime, queue, and history unchanged', async () => {
  let reached!: () => void;
  let release!: () => void;
  const started = new Promise<void>((resolve) => { reached = resolve; });
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  let pause = false;
  const { f, handoffs } = await setup({ destination: async () => {
    if (pause) { reached(); await blocked; }
    return { blocked: null, contextWindow: null, mode: null };
  } });
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    const preview = await handoffs.prepare(id, undefined, 'claude-code');
    pause = true;
    const approving = handoffs.approve(preview.id, preview.text);
    const refused = assert.rejects(approving, /cancelled/i);
    await started;
    await assert.rejects(handoffs.approve(preview.id, preview.text));
    handoffs.cancel(preview.id);
    release();
    await refused;
    assert.equal(f.repo.chat(id).runtime, 'codex');
    assert.equal(HandoffService.consume(f.repo, id, 'claude-code'), null);
    assert.deepEqual(f.repo.chat(id).messages, []);
  } finally { release(); await f.close(); }
});

test('handoff approval rolls back the switch and context queue if writing its history fails', async () => {
  const { f, handoffs } = await setup();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    const preview = await handoffs.prepare(id, undefined, 'claude-code');
    f.repo.addHandoffEvent = () => { throw Error('fixture history write failed'); };
    await assert.rejects(handoffs.approve(preview.id, preview.text), /fixture history write failed/);
    assert.equal(f.repo.chat(id).runtime, 'codex');
    assert.equal(HandoffService.consume(f.repo, id, 'claude-code'), null);
    assert.deepEqual(f.repo.setting(`handoff.history/${id}`, []), []);
  } finally { await f.close(); }
});

test('a changed destination context window invalidates a reviewed handoff', async () => {
  let window = 100_000;
  const { f, handoffs } = await setup({ destination: async () => ({ blocked: null, contextWindow: window, mode: null }) });
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    const preview = await handoffs.prepare(id, undefined, 'claude-code');
    window = 4_000;
    await assert.rejects(handoffs.approve(preview.id, preview.text), /changed after this preview/i);
    assert.equal(f.repo.chat(id).runtime, 'codex');
    assert.equal(HandoffService.consume(f.repo, id, 'claude-code'), null);
  } finally { await f.close(); }
});

test('handoff and Side Chat use the conversation project, and project changes invalidate a reviewed preview', async () => {
  const scope: ReturnType<NonNullable<HandoffDeps['projectScope']>> = { key: 'none' };
  const { f, handoffs } = await setup({ scope: () => ({ ...scope }) });
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.mode/${id}`, 'work');
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    const noProject = await handoffs.prepare(id, 'unrelated-active-project', 'claude-code');
    assert.equal(noProject.checkpoint.git, null);
    assert.equal((await handoffs.sideContext(id, 'unrelated-active-project', 'claude-code', null)).checkpoint.git, null);
    scope.key = 'folder:alpha';
    scope.workspaceId = 'alpha';
    const alpha = await handoffs.prepare(id, 'unrelated-active-project', 'claude-code');
    assert.ok(alpha.checkpoint.git);
    scope.key = 'folder:beta';
    await assert.rejects(handoffs.approve(alpha.id, alpha.text), /changed after this preview/);
    assert.equal(HandoffService.consume(f.repo, id, 'claude-code'), null);
    const beta = await handoffs.prepare(id, 'alpha', 'claude-code');
    await handoffs.approve(beta.id, beta.text);
    HandoffService.invalidateProjectContext(f.repo, id);
    assert.equal(HandoffService.consume(f.repo, id, 'claude-code'), null);
    assert.equal(f.repo.setting<{ status: string }[]>(`handoff.history/${id}`, []).at(-1)?.status, 'discarded');
  } finally { await f.close(); }
});

test('a replacement native session does not inherit the old conversation sync boundary', async () => {
  const { f } = await setup();
  try {
    const chatId = f.chat();
    const binding = { chatId, runtime: 'codex', route: 'subscription', nativeId: 'native-alpha', workspaceId: 'alpha', directory: 'C:\\alpha', model: null, effort: null } as const;
    f.repo.saveRuntimeSession(binding);
    f.repo.markRuntimeSynced(chatId, 'codex', '2026-12-01T00:00:00.000Z');
    f.repo.saveRuntimeSession({ ...binding, effort: 'supported-effort' });
    assert.ok(f.repo.runtimeSession(chatId, 'codex')?.syncedAt);
    f.repo.saveRuntimeSession({ ...binding, nativeId: 'native-beta' });
    assert.equal(f.repo.runtimeSession(chatId, 'codex')?.syncedAt, null);
  } finally { await f.close(); }
});

/** A finished Codex turn in a Work-mode conversation. */
async function codexTurn(f: Awaited<ReturnType<typeof cliServiceFixture>>, id: string, text: string, answer: string) {
  await f.service.send('codex', id, 'ws', text);
  f.codex.events!.notification('item/agentMessage/delta', { itemId: `m-${text.length}`, delta: answer, turnId: 'turn-1' });
  f.codex.events!.notification('item/completed', { item: { type: 'commandExecution', id: `c-${text.length}`, command: 'python -m pytest', status: 'completed', exitCode: 0, aggregatedOutput: '3 passed' }, turnId: 'turn-1' });
  f.codex.events!.notification('turn/completed', { turnId: 'turn-1', turn: { status: 'completed' } });
}

test('checkpoint: recorded facts, the user’s instructions verbatim, secrets redacted, sensitive files named only', async () => {
  const { f, handoffs } = await setup();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.mode/${id}`, 'work');
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    (f.service as any).root = () => ({ root: 'C:\\work\\calc', workspaceId: 'ws' });
    await codexTurn(f, id, 'Build a calculator. Do not modify the database layer. Always run the tests before you finish. My key is sk-abcdefghijklmnopqrstuvwx1234.', 'Created calc.py and tests; 3 passed.');
    const p = await handoffs.prepare(id, 'ws', 'claude-code');
    assert.equal(p.blocked, null);
    const c = p.checkpoint;
    assert.equal(c.schemaVersion, 2);
    assert.equal(p.strategy, 'maximum', 'Maximum is the default for a new destination session');
    assert.equal(c.source.runtime, 'codex');
    assert.equal(c.destination.runtime, 'claude-code');
    assert.equal(c.destination.resumeNativeSessionId, null);
    assert.ok(c.constraints.includes('Do not modify the database layer.'));
    assert.ok(c.constraints.includes('Always run the tests before you finish.'));
    assert.ok(c.toolActivity.some((t) => /python -m pytest/.test(t.name)));
    assert.deepEqual(c.git?.files.find((x) => x.path === '.env'), { path: '.env', status: 'M', sensitive: true });
    assert.equal(c.git?.head, 'abc1234 Add calculator');
    assert.ok(c.redactions >= 1);
    assert.ok(!p.text.includes('sk-abcdefghijklmnopqrstuvwx1234'), 'the key never leaves Milo');
    assert.match(p.text, /\(sensitive file: contents never shared\)/);
    assert.match(p.text, /## How to continue[\s\S]*Do not repeat commits, migrations/);
    assert.equal(p.estimate.method, 'estimate: characters ÷ 4');
    assert.ok(p.estimate.tokens > 0 && p.estimate.tokens < p.estimate.budgetTokens);
  } finally {
    await f.close();
  }
});

test('handoff to a picked model: its own window counts, and its name stands in the conversation', async () => {
  const asked: (string | undefined)[] = [];
  const { f, handoffs } = await setup({ destination: async (_runtime, _chat, model) => {
    asked.push(model);
    return { blocked: null, contextWindow: model ? 128_000 : null, mode: null, ...(model ? { model: 'Free One' } : {}) };
  } });
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    await codexTurn(f, id, 'Build a calculator.', 'Done.');
    const p = await handoffs.prepare(id, undefined, 'opencode', { model: 'free/one' });
    assert.equal(p.budget.contextWindow, 128_000);
    await handoffs.approve(p.id);
    assert.deepEqual(asked, ['free/one', 'free/one']);
    assert.equal(f.repo.chat(id).messages.at(-1)!.content, 'Switched from Codex to Free One in OpenCode');
  } finally {
    await f.close();
  }
});

test('handoff: same conversation, destination’s own session, context goes with the next message only', async () => {
  const { f, handoffs } = await setup();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.mode/${id}`, 'work');
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    (f.service as any).root = () => ({ root: 'C:\\work\\calc', workspaceId: 'ws' });
    await codexTurn(f, id, 'Build a calculator with tests.', 'Done: calc.py and test_calc.py, 3 passed.');
    const p = await handoffs.prepare(id, 'ws', 'claude-code');
    const result = await handoffs.approve(p.id, p.text + '\nExtra note from the user.');
    assert.equal(result.runtime, 'claude-code');
    assert.equal(f.repo.chat(id).runtime, 'claude-code', 'the conversation continues with Claude Code');
    const event = f.repo.chat(id).messages.at(-1)!;
    assert.deepEqual([event.role, event.agentId, event.content], ['system', 'milo:handoff', 'Switched from Codex to Claude Code']);
    assert.equal(f.claudes.length, 0, 'approving starts nothing');

    // The next message carries the context; the saved message is the user's own words.
    await f.service.send('claude-code', id, 'ws', 'Please review it.');
    const sent = f.claudes[0].sent!;
    assert.ok(sent.startsWith('[Milo context handoff: you (Claude Code) are continuing'));
    assert.ok(sent.endsWith(`${HANDOFF_MARKER}Please review it.`));
    assert.ok(sent.includes('Extra note from the user.'), 'the user’s edit is what was sent');
    assert.equal(f.repo.chat(id).messages.filter((m) => m.role === 'user').at(-1)!.content, 'Please review it.');
    // Sent is not accepted: the context stays queued until Claude Code accepts the turn.
    assert.notEqual(f.repo.setting(`chat.pendingContext/${id}/claude-code`, null), null, 'not yet accepted');
    f.claudes[0].event({ type: 'result', ok: true, error: '', usage: { input: 1, output: 1, contextWindow: null } });
    f.claudes[0].exit(0, true);
    assert.equal(f.repo.setting(`chat.pendingContext/${id}/claude-code`, null), null, 'delivered once, after acceptance');
    assert.match(String((f.repo.chat(id).messages.find((m) => m.agentId === 'milo:handoff')!.toolEvents[0] as any).status), /delivered/);
    // A second message carries no context again.
    await f.service.send('claude-code', id, 'ws', 'Thanks.');
    assert.equal(f.claudes[1].sent, 'Thanks.');
    // Both native sessions are kept.
    assert.equal(f.repo.runtimeSession(id, 'codex')?.nativeId, 'thread-1');
    assert.ok(f.repo.runtimeSession(id, 'claude-code')?.nativeId);
    assert.deepEqual(withoutContext(sent), { message: 'Please review it.', hadContext: true });
  } finally {
    await f.close();
  }
});

test('returning to an earlier agent: its own session resumes with only what changed since', async () => {
  const { f, handoffs } = await setup();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.mode/${id}`, 'work');
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    (f.service as any).root = () => ({ root: 'C:\\work\\calc', workspaceId: 'ws' });
    await codexTurn(f, id, 'Build a calculator with tests.', 'Done.');
    const codexSeen = f.repo.runtimeSession(id, 'codex')!.syncedAt!;
    assert.ok(codexSeen, 'the Codex session’s sync marker is set after its turn');
    await new Promise((r) => setTimeout(r, 5));
    const toClaude = await handoffs.prepare(id, 'ws', 'claude-code');
    await handoffs.approve(toClaude.id, toClaude.text);
    await f.service.send('claude-code', id, 'ws', 'Review and fix division by zero.');
    f.claudes[0].event({ type: 'text', delta: 'Fixed divide() to raise ZeroDivisionError.' });
    f.claudes[0].event({ type: 'result', ok: true, error: '', usage: { input: 1, output: 1, contextWindow: null } });
    f.claudes[0].exit(0, true);

    const back = await handoffs.prepare(id, 'ws', 'codex');
    assert.equal(back.incremental, true);
    assert.equal(back.checkpoint.destination.resumeNativeSessionId, 'thread-1');
    assert.equal(back.checkpoint.destination.since, codexSeen);
    assert.ok(back.checkpoint.recent.every((m) => m.at > codexSeen), 'only what Codex has not seen');
    assert.ok(back.checkpoint.recent.some((m) => /ZeroDivisionError/.test(m.text)));
    assert.ok(!back.checkpoint.recent.some((m) => m.text === 'Build a calculator with tests.'), 'nothing repeated');
    assert.match(back.text, /^\[Milo context update for Codex/);
    await handoffs.approve(back.id, back.text);
    const threads = f.codex.threadsStarted;
    await f.service.send('codex', id, 'ws', 'Re-run the tests.');
    assert.equal(f.codex.threadsStarted, threads, 'the earlier Codex thread is resumed, not replaced');
    assert.match(f.codex.sentTexts.at(-1)!, /^\[Milo context update for Codex[\s\S]*ZeroDivisionError[\s\S]*The user’s message:\nRe-run the tests\.$/);
    // Regression: Codex's thread still reports to the same turn record after the round trip,
    // so its completion ends this turn (it used to go to a replaced record and hang).
    f.codex.events!.notification('item/agentMessage/delta', { itemId: 'back', delta: 'All 4 tests pass.', turnId: 'turn-1' });
    f.codex.events!.notification('turn/completed', { turnId: 'turn-1', turn: { status: 'completed' } });
    const done = await f.service.state('codex', id);
    assert.equal(done.turn, 'complete');
    assert.equal(f.repo.chat(id).messages.at(-1)!.content, 'All 4 tests pass.');
  } finally {
    await f.close();
  }
});

test('safety: no switch mid-turn, stale previews refused, Chat mode shares no project state, blocked destinations share nothing', async () => {
  const { f, handoffs, git, setUnsaved } = await setup();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.mode/${id}`, 'work');
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    (f.service as any).root = () => ({ root: 'C:\\work\\calc', workspaceId: 'ws' });
    await f.service.send('codex', id, 'ws', 'Long task.');
    const mid = await handoffs.prepare(id, 'ws', 'claude-code');
    assert.match(String(mid.blocked), /still working/);
    f.codex.events!.notification('turn/completed', { turnId: 'turn-1', turn: { status: 'completed' } });

    // Something changed after the preview: approval is refused, a fresh review is needed.
    const p = await handoffs.prepare(id, 'ws', 'claude-code');
    git.files = [...git.files, { path: 'new_file.py', status: '??' }];
    await assert.rejects(handoffs.approve(p.id, p.text), /changed after this preview/);
    assert.equal(f.repo.chat(id).runtime, 'codex', 'nothing switched');
    setUnsaved(2);
    assert.ok((await handoffs.prepare(id, 'ws', 'claude-code')).checkpoint.warnings.some((w) => /2 unsaved editor buffer/.test(w)));
    setUnsaved(0);

    assert.match(String((await handoffs.prepare(id, 'ws', 'antigravity')).blocked), /not available yet/);
    assert.ok((await handoffs.prepare(id, 'ws', 'cursor')).checkpoint.warnings.some((w) => /Chat mode only/.test(w)));
    assert.match(String((await handoffs.prepare(id, 'ws', 'codex')).blocked), /already handles/);

    f.repo.saveSetting(`chat.mode/${id}`, 'chat');
    const chat = await handoffs.prepare(id, 'ws', 'claude-code');
    assert.equal(chat.checkpoint.git, null, 'Chat mode shares no project details');
    assert.ok(!chat.text.includes('calc.py'));
  } finally {
    await f.close();
  }
});

test('context packing: long conversations keep instructions and recent work within budget, and say what was left out', async () => {
  const { f, handoffs } = await setup();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    f.repo.saveSetting('handoff.budgetTokens', 2500);
    f.repo.addRuntimeMessage(id, 'user', 'Build a parser. Never use regular expressions for parsing.', { runtime: 'codex' });
    for (let i = 0; i < 60; i++) {
      f.repo.addRuntimeMessage(id, 'user', `Step ${i}: ${'detail '.repeat(40)}`, { runtime: 'codex' });
      f.repo.addRuntimeMessage(id, 'assistant', `Done step ${i}. ${'output '.repeat(60)}`, { runtime: 'codex' });
    }
    const p = await handoffs.prepare(id, undefined, 'claude-code', { strategy: 'smart' });
    assert.ok(p.estimate.tokens <= p.estimate.budgetTokens + 500, `${p.estimate.tokens} within ~budget ${p.estimate.budgetTokens}`);
    assert.ok(p.checkpoint.constraints.includes('Never use regular expressions for parsing.'), 'old instructions survive');
    assert.equal(p.checkpoint.objective.first, 'Build a parser. Never use regular expressions for parsing.');
    assert.ok(p.checkpoint.recent.at(-1)!.text.startsWith('Done step 59.'), 'the newest work is kept');
    assert.ok(p.omitted.some((o) => /earlier message\(s\) are not sent in full/.test(o)));
    assert.ok(p.checkpoint.earlier.length > 0 || p.checkpoint.compression.shortened > 0, 'older work is shortened or listed, not silently dropped');
  } finally {
    await f.close();
  }
});

test('secret redaction and sensitive paths', () => {
  const sample = [
    'sk-ant-abcdefghijklmnopqrstuvwxyz0123',
    'ghp_abcdefghijklmnopqrstuvwxyz0123456789',
    'AKIAABCDEFGHIJKLMNOP',
    'password = hunter2hunter2',
    'Authorization: Bearer abcdefghijklmnopqrstuvwxyz.123',
    '-----BEGIN RSA PRIVATE KEY-----\nMIIabc\n-----END RSA PRIVATE KEY-----',
    'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop',
  ].join('\n');
  const { text, count } = redactSecrets(sample);
  assert.equal(count, 7);
  for (const secret of ['abcdefghijklmnopqrstuvwxyz0123', 'hunter2', 'AKIAABCDEFGHIJKLMNOP', 'MIIabc', 'eyJhbGci']) assert.ok(!text.includes(secret), secret);
  assert.match(text, /password = \[redacted\]/);
  assert.equal(redactSecrets('Use calc.py and run pytest.').count, 0);
  for (const p of ['.env', 'config/.env.local', 'id_rsa', 'certs/server.pem', 'credentials.json', 'secrets.yaml']) assert.ok(sensitivePath(p), p);
  for (const p of ['calc.py', 'environment.md', 'src/keyboard.ts']) assert.ok(!sensitivePath(p), p);
});

test('all 80 directed pair and strategy cells validate scope, corrections and the approval queue', async () => {
  const runtimes: CodingRuntime[] = ['opencode', 'antigravity', 'codex', 'claude-code', 'cursor'];
  const { f, handoffs } = await setup();
  const results: { id: string; from: CodingRuntime; to: CodingRuntime; strategy: string; expected: string; actual: string; result: string; environment: string; live: boolean; preparedTokens: number }[] = [];
  try {
    for (const from of runtimes)
      for (const to of runtimes) {
        if (from === to) continue;
        for (const strategy of ['maximum', 'smart', 'incremental', 'custom'] as const) {
        const id = f.chat();
        f.repo.saveSetting(`chat.runtime/${id}`, from);
        f.repo.saveSetting(`chat.activeRuntime/${id}`, from);
        f.repo.addRuntimeMessage(id, 'user', `Task for ${from}. Do not delete anything.`, { runtime: 'codex' });
        f.repo.addRuntimeMessage(id, 'user', 'Actually use the ALPHA-CORRECTION fixture value.', { runtime: 'codex' });
        const messageIds = f.repo.chat(id).messages.map((m) => m.id);
        const p = await handoffs.prepare(id, undefined, to, { strategy, ...(strategy === 'custom' ? { messageIds } : {}) });
        const cell = { id: `${from}:${to}:${strategy}`, from, to, strategy, environment: 'disposable production HandoffService and SQLite with fixture runtime gates', live: false, preparedTokens: p.estimate.tokens };
        if (to === 'antigravity') {
          assert.match(String(p.blocked), /not available yet/, `${from}->${to}`);
          assert.equal(f.repo.setting(`chat.pendingContext/${id}/${to}`, null), null);
          results.push({ ...cell, expected: 'Destination stays gated; no payload queued', actual: 'Destination blocked, queue empty', result: 'blocked' });
          continue;
        }
        assert.equal(p.blocked, null, `${from}->${to}`);
        assert.match(p.text, /ALPHA-CORRECTION/);
        assert.ok(p.checkpoint.constraints.includes('Do not delete anything.'), `${from}->${to} keeps the instruction`);
        await handoffs.approve(p.id, p.text);
        assert.equal(f.repo.chat(id).runtime, to, `${from}->${to} active runtime`);
        assert.ok(HandoffService.consume(f.repo, id, to)?.includes('Task for'), `${from}->${to} queued once for ${to}`);
        assert.equal(HandoffService.consume(f.repo, id, from), null);
        results.push({ ...cell, expected: 'Approved payload only queued for destination', actual: 'Correction present, destination queue set, source queue empty', result: 'passed' });
        }
      }
    assert.equal(results.length, 80);
    assert.equal(results.filter((row) => row.result === 'passed').length, 64);
    if (process.env.MILO_RELIABILITY_ARTIFACTS === '1') {
      const folder = path.resolve('artifacts/runtime-reliability-verification');
      await mkdir(folder, { recursive: true });
      await writeFile(path.join(folder, 'fixture-switching-matrix.json'), JSON.stringify({ version: 1, coverage: 'context preparation and approval queue only', results }, null, 2) + '\n');
    }
  } finally {
    await f.close();
  }
});

test('text attached from the other conversation is handed over; other attachments are only listed', async () => {
  const { f, handoffs } = await setup();
  try {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, 'codex');
    const message = f.repo.addRuntimeMessage(id, 'user', 'Apply this.', { runtime: 'codex' });
    const refs = [
      { id: 'a', name: 'From Side Chat (Claude Code)', kind: 'text', size: 9, mime: 'text/plain', preview: 'Cap the retries at 3.\nKey: sk-ant-api03-' + 'a'.repeat(40) },
      { id: 'b', name: 'paper.pdf', kind: 'pdf', size: 9, mime: 'application/pdf' },
    ];
    f.repo.db.prepare('UPDATE messages SET contextRefs=? WHERE id=?').run(JSON.stringify(refs), message.id);
    const preview = await handoffs.prepare(id, undefined, 'claude-code');
    assert.match(preview.text, /From Side Chat \(Claude Code\):\n> Cap the retries at 3\.\n> Key: /);
    assert.ok(!preview.text.includes('sk-ant-api03-aaaa'));
    assert.match(preview.text, /## Attachments kept in Milo \(not sent\)\n- paper\.pdf \(pdf\)/);
    assert.ok(preview.checkpoint.warnings.some((w) => /^1 attachment\(s\) stay in Milo/.test(w)));
  } finally {
    await f.close();
  }
});
