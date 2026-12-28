import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { assertSafeCursorArguments, cursorEnvironment, cursorModels, cursorVersionKey, resolveCursorLaunch } from '../../src/main/cursorAcp';
import { CliRuntimeService, classifyCursorText, WORK_BLOCKED } from '../../src/main/cliRuntimeService';
import { Repository, migration1, migration2, migration3, migration4 } from '../../src/main/database';
import { schemas } from '../../src/shared/validation';
import { STOP_CONFIRM_MS } from '../../src/shared/turnLifecycle';
import type { CliDetection } from '../../src/shared/runtimes';

test('Cursor discovery: the newest complete version folder, started without a shell', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-cursor-disc-'));
  try {
    const version = async (name: string, complete = true) => {
      const dir = path.join(root, 'versions', name);
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, 'index.js'), '');
      if (complete) await writeFile(path.join(dir, 'node.exe'), '');
    };
    await version('2026.11.20-aaaaaaa');
    await version('2026.11.22-e9042b2');
    await version('2026.11.23-12-00-00-bbbbbbb', false); // newer but incomplete
    await mkdir(path.join(root, 'versions', 'not-a-version'));
    const launch = await resolveCursorLaunch(root);
    assert.deepEqual(launch, { file: path.join(root, 'versions', '2026.11.22-e9042b2', 'node.exe'), args: [path.join(root, 'versions', '2026.11.22-e9042b2', 'index.js')] });
    assert.ok(cursorVersionKey('2026.11.23-12-00-00-bbbbbbb')! > cursorVersionKey('2026.11.22-e9042b2')!);
    assert.equal(cursorVersionKey('2026.11-x'), null);
    assert.equal(await resolveCursorLaunch(path.join(root, 'missing')), null);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('Cursor: arguments that skip approvals are refused; an inherited key never switches the route', () => {
  for (const bad of [['--force'], ['-f'], ['--yolo'], ['--approve-mcps'], ['--trust'], ['--auto-review'], ['--sandbox', 'disabled']])
    assert.throws(() => assertSafeCursorArguments(['index.js', ...bad, 'acp']), /Refusing/);
  assert.deepEqual(assertSafeCursorArguments(['index.js', 'acp']), ['index.js', 'acp']);
  const parent = { PATH: 'C:\\x', CURSOR_API_KEY: 'key_inherited', CURSOR_API_ENDPOINT: 'https://evil.invalid', OPENAI_API_KEY: 'sk-x', NODE_OPTIONS: '--require x' };
  const sub = cursorEnvironment({ route: 'subscription' }, parent);
  assert.equal(sub.CURSOR_API_KEY, undefined);
  assert.equal(sub.CURSOR_API_ENDPOINT, undefined);
  assert.equal(sub.NODE_OPTIONS, undefined);
  assert.equal(sub.OPENAI_API_KEY, undefined);
  assert.equal(sub.PATH, 'C:\\x');
  const key = cursorEnvironment({ route: 'api-key', key: 'key_saved_in_milo' }, parent);
  assert.equal(key.CURSOR_API_KEY, 'key_saved_in_milo');
});

test('Cursor models: exact option values; effort is fixed by Cursor and shown, not invented', () => {
  const models = cursorModels([
    { id: 'mode', type: 'select', options: [{ value: 'agent', name: 'Agent' }] },
    { id: 'model', type: 'select', options: [
      { value: 'default[]', name: 'Auto' },
      { value: 'gpt-5.5[context=272k,reasoning=medium,fast=false]', name: 'gpt-5.5' },
      { value: 'claude-sonnet-5[thinking=true,context=300k,effort=high]', name: 'claude-sonnet-5' },
      { value: 'gemini-4-neon[context=300k,reasoning_effort=high]', name: 'gemini-4-neon' },
      { value: 'composer-2.5[fast=true]', name: 'composer-2.5' },
    ] },
  ], true);
  assert.deepEqual(models.map((m) => [m.id, m.fixedEffort, m.isDefault, m.efforts.length]), [
    ['default[]', null, true, 0],
    ['gpt-5.5[context=272k,reasoning=medium,fast=false]', 'medium', false, 0],
    ['claude-sonnet-5[thinking=true,context=300k,effort=high]', 'high', false, 0],
    ['gemini-4-neon[context=300k,reasoning_effort=high]', 'high', false, 0],
    ['composer-2.5[fast=true]', null, false, 0],
  ]);
  assert.equal(models[0].name, 'Auto (Cursor chooses)');
  assert.ok(models.every((m) => m.images && m.verified));
  // The exact values pass IPC validation; anything that could carry other syntax does not.
  for (const m of models) assert.ok(schemas['cliRuntime.configure'].safeParse({ runtime: 'cursor', chatId: randomUUID(), model: m.id }).success, m.id);
  for (const bad of ['x] --force', 'a[b]c', 'gpt 5', 'm[a=b;c]'])
    assert.ok(!schemas['cliRuntime.configure'].safeParse({ runtime: 'cursor', chatId: randomUUID(), model: bad }).success, bad);
});

test('Cursor failures reported as text become classified errors; ordinary answers stay answers', () => {
  assert.equal(classifyCursorText('\n\nUpgrade your plan to continue', 0)?.kind, 'billing');
  assert.equal(classifyCursorText('Error: RetriableError: [aborted] read ECONNRESET', 0)?.kind, 'network');
  assert.equal(classifyCursorText('Error: something odd', 0)?.kind, 'runtime');
  assert.equal(classifyCursorText('Error: handling is covered in calc.py', 2), null, 'not after tool use');
  assert.equal(classifyCursorText('OK', 0), null);
  assert.equal(classifyCursorText('x'.repeat(500) + ' upgrade your plan', 0), null, 'long answers are answers');
});

test('migration 5 keeps every runtime session and accepts Cursor', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-mig5-'));
  try {
    const file = path.join(root, 'milo.sqlite3');
    const db = new DatabaseSync(file);
    db.exec(migration1); db.exec(migration2); db.exec(migration3); db.exec(migration4);
    const at = new Date().toISOString();
    db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?)').run('c1', 'Codex chat', null, 0, at, at);
    db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?)').run('c2', 'Cursor chat', null, 0, at, at);
    db.prepare('INSERT INTO runtime_sessions VALUES(?,?,?,?,?,?,?,?,?,?)').run('c1', 'codex', 'subscription', 'thread-1', null, 'C:\\p', 'gpt', 'high', at, at);
    assert.throws(() => db.prepare('INSERT INTO runtime_sessions VALUES(?,?,?,?,?,?,?,?,?,?)').run('c2', 'cursor', 'subscription', 's', null, null, null, null, at, at));
    db.exec('PRAGMA user_version=4');
    db.close();
    const repo = new Repository(file);
    assert.equal((repo.db.prepare('PRAGMA user_version').get() as any).user_version, 9);
    assert.deepEqual({ ...repo.runtimeSession('c1') }, { chatId: 'c1', runtime: 'codex', route: 'subscription', nativeId: 'thread-1', workspaceId: null, directory: 'C:\\p', model: 'gpt', effort: 'high', syncedAt: null, createdAt: at, updatedAt: at });
    repo.saveRuntimeSession({ chatId: 'c2', runtime: 'cursor', route: 'subscription', nativeId: 'cursor-session', workspaceId: null, directory: null, model: 'default[]', effort: null });
    assert.equal(repo.runtimeSession('c2')?.runtime, 'cursor');
    assert.throws(() => repo.db.exec(`INSERT INTO runtime_sessions VALUES('c1x','other','subscription',null,null,null,null,null,'a','b')`));
    repo.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

// ---------- the real service with a STUB Cursor ACP ----------

async function cursorFixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-cursor-svc-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const calls: string[] = [];
  const stub = { signedIn: true, promptReply: 'OK' as string | null, replies: [] as string[], plans: [] as unknown[][], stopReason: 'end_turn', loadFails: false };
  let closed: (reason: string) => void = () => {};
  const sessions = new Map<string, { update: (u: any) => void; permission: (p: any) => Promise<string | null> }>();
  let finishPrompt: ((reason: string) => void) | null = null;
  const options = [{ id: 'model', type: 'select', options: [{ value: 'default[]', name: 'Auto' }, { value: 'gpt-5.5[reasoning=medium]', name: 'gpt-5.5' }] }];
  const acp = {
    stopped: false,
    images: true,
    start: async () => calls.push('start'),
    hasSession: (id: string) => sessions.has(id),
    newSession: async (cwd: string, events: any) => {
      const id = `s${sessions.size + 1}`;
      sessions.set(id, events);
      calls.push(`new:${path.basename(cwd)}`);
      return { sessionId: id, configOptions: options };
    },
    loadSession: async (id: string, _cwd: string, events: any) => {
      calls.push(`load:${id}`);
      if (stub.loadFails) throw Error('gone');
      sessions.set(id, events);
      return { sessionId: id, configOptions: options };
    },
    forget: (id: string) => sessions.delete(id),
    setOption: async (id: string, key: string, value: string) => {
      calls.push(`set:${key}=${value}`);
      return options;
    },
    prompt: (id: string, text: string) =>
      new Promise<string>((resolve) => {
        calls.push(`prompt:${text}`);
        finishPrompt = resolve;
        const events = sessions.get(id)!;
        void (async () => {
          const choice = await events.permission({ sessionId: id, toolCall: { title: 'rm -rf x', kind: 'execute' }, options: [{ optionId: 'allow-once', kind: 'allow_once' }, { optionId: 'reject-once', kind: 'reject_once' }] });
          calls.push(`permission:${choice}`);
          const answer = stub.replies.length ? stub.replies.shift()! : stub.promptReply;
          for (const entries of stub.plans.splice(0)) events.update({ sessionUpdate: 'plan', entries });
          if (answer !== null) {
            events.update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: answer } });
            resolve(stub.stopReason);
          }
        })();
      }),
    cancel: (id: string) => {
      calls.push(`cancel:${id}`);
      finishPrompt?.('cancelled');
    },
    close: (reason: string) => closed(reason),
  };
  const statusJson = () => JSON.stringify(stub.signedIn ? { status: 'authenticated', isAuthenticated: true, userInfo: { email: 'person@example.invalid' } } : { status: 'unauthenticated', isAuthenticated: false });
  const service = new CliRuntimeService(
    repo,
    { root: () => root } as never,
    { has: () => false, get: async () => null, set: async () => {}, remove: async () => {} },
    {
      approvals: {} as never,
      dataRoot: path.join(root, 'cli'),
      openUrl: async () => {},
      makeCursor: (_launch, _cred, onClosed) => {
        closed = onClosed;
        sessions.clear(); // A new process knows no sessions until they are loaded.
        return acp as never;
      },
      runCursor: async (args) => {
        calls.push(`cli:${args.join(' ')}`);
        if (args[0] === 'logout') stub.signedIn = false;
        return args[0] === 'about' ? JSON.stringify({ subscriptionTier: 'Free' }) : statusJson();
      },
    },
  );
  service.detect = async () => {
    const detection: CliDetection = { installed: true, path: 'C:\\stub\\cursor-agent.cmd', version: '2026.11.22-e9042b2', error: '', source: 'default', configuredPath: null, launch: { file: 'C:\\stub\\node.exe', args: ['C:\\stub\\index.js'] } };
    (service as any).detections.set('cursor', detection);
    return detection;
  };
  const chat = (mode: 'chat' | 'work' = 'chat') => {
    const id = randomUUID();
    const at = new Date().toISOString();
    repo.db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?)').run(id, 'cursor', null, 0, at, at);
    repo.saveSetting(`chat.mode/${id}`, mode);
    return id;
  };
  const settle = async (id: string) => {
    // Longer than Milo's own wait before a retry, whatever the timer resolution of the system.
    for (const end = performance.now() + 10_000; performance.now() < end; ) {
      const s = await service.state('cursor', id);
      if (s.turn !== 'running' && s.turn !== 'stopping') return s;
      await new Promise((r) => setTimeout(r, 5));
    }
    throw Error('turn did not settle');
  };
  return { service, repo, calls, stub, chat, settle, crash: (r: string) => closed(r), close: async () => { service.close(); repo.close(); await rm(root, { recursive: true, force: true }).catch(() => {}); } };
}

test('Cursor status: only the CLI\u2019s own status and about output; plan and email as reported', async () => {
  const f = await cursorFixture();
  try {
    const { account, gate } = await f.service.status('cursor', true);
    assert.deepEqual([account.signedIn, account.method, account.plan, account.email], [true, 'cursor', 'Free', 'person@example.invalid']);
    assert.equal(f.service.account('cursor', 'subscription').accountType, 'Cursor Free');
    assert.deepEqual([gate.executionEnabled, gate.workEnabled], [true, false]);
    assert.equal(gate.workReason, WORK_BLOCKED.cursor);
    assert.ok(f.calls.includes('cli:status --format json'));
  } finally {
    await f.close();
  }
});

test('Cursor Chat turn: Ask mode, chosen model, permissions declined, saved once; resume reopens the session', async () => {
  const f = await cursorFixture();
  try {
    const id = f.chat('chat');
    await f.service.status('cursor', true);
    await f.service.configure('cursor', id, { model: 'gpt-5.5[reasoning=medium]' });
    await f.service.send('cursor', id, undefined, 'Hi');
    const s = await f.settle(id);
    assert.equal(s.turn, 'complete');
    assert.equal(s.text, 'OK');
    assert.ok(f.calls.includes('set:mode=ask'), 'Chat mode runs in Cursor\u2019s read-only Ask mode');
    assert.ok(f.calls.includes('set:model=gpt-5.5[reasoning=medium]'));
    assert.ok(f.calls.includes('permission:reject-once'), 'every permission is declined in Chat mode');
    assert.ok(s.activity.some((a) => a.title === 'Declined in Chat mode: rm -rf x'));
    assert.deepEqual(f.repo.chat(id).messages.map((m) => [m.role, m.content, m.agentId]), [['user', 'Hi', 'cursor'], ['assistant', 'OK', 'cursor']]);
    assert.equal(f.repo.runtimeSession(id)?.runtime, 'cursor');

    // After a restart (new process), the same conversation reopens its Cursor session.
    (f.service as any).cursorServers.clear();
    const sessions = (f.service as any).runs;
    sessions.delete(`${id}:cursor`);
    f.calls.length = 0;
    await f.service.send('cursor', id, undefined, 'Again');
    await f.settle(id);
    assert.ok(f.calls.includes(`load:${f.repo.runtimeSession(id)?.nativeId}`));
  } finally {
    await f.close();
  }
});

test('Cursor: a dropped connection to its service is retried once in Ask mode, never twice', async () => {
  const f = await cursorFixture();
  try {
    const id = f.chat('chat');
    await f.service.status('cursor', true);
    f.stub.replies.push('Error: RetriableError: [aborted] read ECONNRESET');
    await f.service.send('cursor', id, undefined, 'Hi');
    const s = await f.settle(id);
    assert.equal(s.turn, 'complete');
    assert.equal(s.text, 'OK');
    assert.equal(f.calls.filter((c) => c.startsWith('prompt:')).length, 2);
    assert.ok(s.activity.some((a) => a.title === 'Retried once'));
    // Twice in a row: one retry only, then the failure is shown.
    f.calls.length = 0;
    f.stub.replies.push('Error: RetriableError: [aborted] read ECONNRESET', 'Error: RetriableError: [aborted] read ECONNRESET');
    await f.service.send('cursor', id, undefined, 'Again');
    const t = await f.settle(id);
    assert.equal(t.turn, 'error');
    assert.equal(f.calls.filter((c) => c.startsWith('prompt:')).length, 2);
    assert.equal(t.issue?.kind, 'network');
  } finally {
    await f.close();
  }
});

test('Cursor Work mode is refused before anything is sent', async () => {
  const f = await cursorFixture();
  try {
    const id = f.chat('work');
    await f.service.status('cursor', true);
    await assert.rejects(f.service.send('cursor', id, undefined, 'Edit files'), /Work mode is blocked for Cursor/);
    assert.equal(f.repo.chat(id).messages.length, 0);
    assert.ok(!f.calls.some((c) => c.startsWith('prompt:')));
  } finally {
    await f.close();
  }
});

test('Cursor Stop, crash and plan limit each end the turn properly', async () => {
  const f = await cursorFixture();
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await f.service.status('cursor', true);
    // Stop: session/cancel, confirmed by the prompt ending as "cancelled".
    f.stub.promptReply = null;
    const a = f.chat();
    await f.service.send('cursor', a, undefined, 'Long task');
    await new Promise((r) => setImmediate(r));
    await f.service.stop(a);
    mock.timers.tick(1);
    await new Promise((r) => setImmediate(r));
    const sa = await f.service.state('cursor', a);
    assert.equal(sa.turn, 'stopped');
    assert.equal(sa.clock.unconfirmedStop, false);
    assert.ok(f.calls.some((c) => c.startsWith('cancel:')));

    // Crash: the ACP process ends mid-turn.
    const b = f.chat();
    await f.service.send('cursor', b, undefined, 'Another');
    await new Promise((r) => setImmediate(r));
    f.crash('The Cursor process ended.');
    const sb = await f.service.state('cursor', b);
    assert.equal(sb.turn, 'error');
    assert.equal(sb.issue?.title, 'Cursor stopped unexpectedly');
    mock.timers.tick(STOP_CONFIRM_MS.cursor);
  } finally {
    mock.timers.reset();
    await f.close();
  }
  // Plan limit reported as text.
  const g = await cursorFixture();
  try {
    await g.service.status('cursor', true);
    g.stub.promptReply = '\n\nUpgrade your plan to continue';
    const c = g.chat();
    await g.service.send('cursor', c, undefined, 'Hi');
    const sc = await g.settle(c);
    assert.equal(sc.turn, 'error');
    assert.equal(sc.issue?.kind, 'billing');
    assert.match(sc.issue!.message, /Choose Auto/);
  } finally {
    await g.close();
  }
});

test('Cursor sign-out: its own logout command, verified by a fresh status read', async () => {
  const f = await cursorFixture();
  try {
    await f.service.status('cursor', true);
    const account = await f.service.logout('cursor');
    assert.equal(account.signedIn, false);
    assert.ok(f.calls.includes('cli:logout'));
    assert.equal(f.service.account('cursor', 'subscription').state, 'signed-out');
  } finally {
    await f.close();
  }
});

test('a newer Cursor version works in Chat mode, and is stopped and switched off if it changes a file', async () => {
  const f = await cursorFixture();
  const detection = { installed: true, path: 'C:\\stub\\cursor-agent.cmd', version: '2027.1.9-abcdef0', error: '', source: 'default' as const, configuredPath: null, launch: { file: 'C:\\stub\\node.exe', args: ['C:\\stub\\index.js'] } };
  f.service.detect = async () => {
    (f.service as any).detections.set('cursor', detection);
    return detection;
  };
  try {
    f.stub.promptReply = null;
    const id = f.chat();
    await f.service.send('cursor', id, undefined, 'Look around');
    const run = (f.service as any).runs.get(`${id}:cursor`);
    for (let i = 0; i < 200 && !run.cursorTurn; i++) await new Promise((r) => setTimeout(r, 5));
    const see = (u: object) => (f.service as any).cursorUpdate(run, u);
    see({ sessionUpdate: 'tool_call', toolCallId: 'a', kind: 'read', title: 'Read', status: 'completed' });
    see({ sessionUpdate: 'tool_call', toolCallId: 'b', kind: 'edit', title: 'Edit', status: 'failed' });
    assert.equal(f.service.gate('cursor').executionEnabled, true);
    see({ sessionUpdate: 'tool_call', toolCallId: 'c', kind: 'edit', title: 'Edit', status: 'in_progress' });
    see({ sessionUpdate: 'tool_call_update', toolCallId: 'c', status: 'completed' });
    assert.equal((await f.settle(id)).turn, 'stopped');
    assert.match(f.service.gate('cursor').reason, /^Cursor 2027\.1\.9-abcdef0 is switched off in Milo because it changed a file in Chat mode/);
    await assert.rejects(f.service.send('cursor', f.chat(), undefined, 'Again'), /switched off in Milo/);
  } finally {
    await f.close();
  }
});

test('Cursor: its plan is one task list that changes in place and is saved with the reply', async () => {
  const f = await cursorFixture();
  try {
    const id = f.chat('chat');
    await f.service.status('cursor', true);
    const plan = (a: string, b: string) => [{ content: 'Look around', status: a, priority: 'high' }, { content: 'Explain it', status: b, priority: 'high' }];
    f.stub.plans = [plan('in_progress', 'pending'), plan('completed', 'in_progress')];
    f.stub.promptReply = null;
    await f.service.send('cursor', id, undefined, 'How does it work?');
    for (const end = performance.now() + 5000; f.service.live(id)?.tasks?.[1].status !== 'in_progress' && performance.now() < end; ) await new Promise((r) => setTimeout(r, 5));
    const live = f.service.live(id)!;
    assert.equal(live.taskSource, 'plan');
    assert.deepEqual(live.tasks?.map((t) => [t.text, t.status]), [['Look around', 'completed'], ['Explain it', 'in_progress']]);
    f.stub.promptReply = 'OK';
    await f.service.stop(id, 'Stopped by you.');
    await f.settle(id);
    const saved = (f.repo.chat(id).messages.at(-1)!.toolEvents as any[]).filter((t) => t.kind === 'plan');
    assert.equal(saved.length, 1);
    assert.deepEqual(saved[0].steps.map((s: any) => s.status), ['completed', 'stopped']);
  } finally {
    await f.close();
  }
});
