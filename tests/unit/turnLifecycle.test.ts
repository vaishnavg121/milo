import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  NO_EVENT_NOTICE_MS,
  STOP_CONFIRM_MS,
  idleClock,
  nextTurn,
  noticeText,
  turnNotice,
  type TurnClock,
  type TurnSignal,
} from '../../src/shared/turnLifecycle';
import { cliServiceFixture } from '../support/cliServiceFixture';
import { ExecutionLeases } from '../../src/main/executionLeases';
import { ProjectIntelService } from '../../src/main/projectIntelService';

const run = (signals: TurnSignal[], from: TurnClock = idleClock()) => signals.reduce(nextTurn, from);

test('seeded lifecycle sequences never reopen a terminal turn with late events', () => {
  const count = 256;
  for (let seed = 1; seed <= 32; seed++) {
    let randomState = seed;
    let clock = idleClock();
    for (let at = 1; at <= count; at++) {
      randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
      const inputs: TurnSignal[] = [
        { type: 'start', at }, { type: 'event', at }, { type: 'stop', at }, { type: 'completed' },
        { type: 'interrupted' }, { type: 'failed' }, { type: 'exit' }, { type: 'stop-timeout' },
      ];
      const input = inputs[randomState >>> 29];
      const next = nextTurn(clock, input);
      const key = `seed=${seed} event=${at} ${clock.phase}/${input.type}`;
      const live = clock.phase === 'running' || clock.phase === 'stopping';
      if (!live && input.type !== 'start') assert.equal(next, clock, key);
      if (live && input.type === 'start') assert.equal(next, clock, key);
      if (next.startedAt !== clock.startedAt) {
        assert.equal(input.type, 'start', key);
        assert.equal(next.startedAt, at, key);
        assert.equal(next.stopRequestedAt, null, key);
        assert.equal(next.unconfirmedStop, false, key);
      }
      if (next !== clock && next.unconfirmedStop) {
        assert.equal(input.type, 'stop-timeout', key);
        assert.equal(clock.phase, 'stopping', key);
        assert.equal(next.phase, 'stopped', key);
      }
      clock = next;
    }
  }
});

test('Stop owns the CLI send from the beginning of account preflight', async () => {
  const f = await cliServiceFixture();
  let reached!: () => void;
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => { reached = resolve; });
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  try {
    const read = f.codex.readAccount;
    f.codex.readAccount = async () => { reached(); await blocked; return read(); };
    const chat = f.chat();
    const request = f.service.send('codex', chat, undefined, 'Original draft');
    const cancelled = assert.rejects(request, /cancelled before submission/i);
    await waiting;
    await f.service.stop(chat);
    release();
    await cancelled;
    assert.equal(f.codex.sentTexts.length, 0);
    assert.deepEqual(f.repo.chat(chat).messages, []);
    assert.equal(f.service.busy(chat), null);
    await f.service.send('codex', chat, undefined, 'New draft');
    assert.deepEqual(f.codex.sentTexts, ['New draft']);
  } finally {
    release();
    await f.close();
  }
});

test('a change of conversation mode during CLI preflight refuses the stale send', async () => {
  const f = await cliServiceFixture();
  let reached!: () => void;
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => { reached = resolve; });
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  try {
    const read = f.codex.readAccount;
    f.codex.readAccount = async () => { reached(); await blocked; return read(); };
    const chat = f.chat();
    f.repo.saveSetting(`chat.mode/${chat}`, 'work');
    const request = f.service.send('codex', chat, 'ws', 'Keep this as a draft');
    const refused = assert.rejects(request, /changed before submission/i);
    await waiting;
    f.repo.saveSetting(`chat.mode/${chat}`, 'chat');
    release();
    await refused;
    assert.deepEqual(f.codex.sentTexts, []);
    assert.deepEqual(f.repo.chat(chat).messages, []);
  } finally {
    release();
    await f.close();
  }
});

test('turn lifecycle: every turn reaches exactly one end state', () => {
  const started = run([{ type: 'start', at: 1000 }]);
  assert.equal(started.phase, 'running');
  assert.equal(run([{ type: 'completed' }], started).phase, 'complete');
  assert.equal(run([{ type: 'failed' }], started).phase, 'error');
  // A process exit while running is a crash; after Stop it is the confirmation.
  assert.equal(run([{ type: 'exit' }], started).phase, 'error');
  assert.equal(run([{ type: 'stop', at: 2000 }, { type: 'exit' }], started).phase, 'stopped');
  // "Completed" after Stop still counts as stopped (the user asked to stop).
  assert.equal(run([{ type: 'stop', at: 2000 }, { type: 'completed' }], started).phase, 'stopped');
  assert.equal(run([{ type: 'stop', at: 2000 }, { type: 'interrupted' }], started).phase, 'stopped');
  const timedOut = run([{ type: 'stop', at: 2000 }, { type: 'stop-timeout' }], started);
  assert.equal(timedOut.phase, 'stopped');
  assert.equal(timedOut.unconfirmedStop, true);
});

test('turn lifecycle: signals after the end, and duplicate stops, change nothing', () => {
  const done = run([{ type: 'start', at: 0 }, { type: 'completed' }]);
  for (const signal of [{ type: 'completed' }, { type: 'failed' }, { type: 'exit' }, { type: 'event', at: 5 }, { type: 'stop', at: 5 }, { type: 'stop-timeout' }] as TurnSignal[])
    assert.equal(nextTurn(done, signal), done, signal.type);
  const stopping = run([{ type: 'start', at: 0 }, { type: 'stop', at: 10 }]);
  assert.equal(nextTurn(stopping, { type: 'stop', at: 20 }), stopping, 'second Stop is ignored');
  assert.equal(nextTurn(stopping, { type: 'start', at: 20 }), stopping, 'no new turn while one is live');
  // stop-timeout only applies while stopping.
  const running = run([{ type: 'start', at: 0 }]);
  assert.equal(nextTurn(running, { type: 'stop-timeout' }), running);
  // A new turn after an end starts clean.
  const again = nextTurn(timedOutClock(), { type: 'start', at: 99 });
  assert.deepEqual(again, { phase: 'running', startedAt: 99, lastEventAt: 99, stopRequestedAt: null, unconfirmedStop: false });
});
const timedOutClock = () => run([{ type: 'start', at: 0 }, { type: 'stop', at: 1 }, { type: 'stop-timeout' }]);

test('turn notice: quiet only after the documented timeout, never while an approval waits', () => {
  for (const runtime of ['opencode', 'antigravity', 'codex', 'claude-code'] as const) {
    const limit = NO_EVENT_NOTICE_MS[runtime];
    assert.ok(limit >= 30_000 && limit <= 120_000, `${runtime} timeout is in a sensible range`);
    assert.ok(STOP_CONFIRM_MS[runtime] >= 5_000 && STOP_CONFIRM_MS[runtime] <= 20_000);
    const clock = run([{ type: 'start', at: 0 }, { type: 'event', at: 1_000 }]);
    assert.equal(turnNotice(runtime, clock, 1_000 + limit - 1).kind, 'working');
    assert.equal(turnNotice(runtime, clock, 1_000 + limit).kind, 'quiet');
    assert.equal(turnNotice(runtime, clock, 1_000 + limit, true).kind, 'working', 'approval pending: silence is expected');
    // Any event resets the quiet timer.
    assert.equal(turnNotice(runtime, nextTurn(clock, { type: 'event', at: limit }), 1_000 + limit).kind, 'working');
  }
  const stopping = run([{ type: 'start', at: 0 }, { type: 'stop', at: 1_000 }]);
  assert.deepEqual(turnNotice('codex', stopping, 4_000), { kind: 'stopping', seconds: 3 });
  assert.equal(turnNotice('codex', timedOutClock(), 9e9).kind, 'unconfirmed-stop');
  assert.equal(turnNotice('codex', idleClock(), 9e9).kind, 'none');
  assert.match(noticeText('Codex', { kind: 'quiet', seconds: 75 }), /^No response from Codex yet \(1m 15s/);
  assert.match(noticeText('Claude Code', { kind: 'unconfirmed-stop' }), /did not confirm it stopped/);
});

// ---------- the service: stand-in runtimes, real lifecycle, real database ----------

const fixture = cliServiceFixture;

test('service: an uncertain Work stop holds the project and does not mark an unseen handoff delivered', async () => {
  let leases!: ExecutionLeases;
  const f = await fixture({ leases: {
    acquire: (...args) => leases.acquire(...args),
    release: (...args) => leases.release(...args),
    persist: (...args) => leases.persist(...args),
  } });
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    leases = new ExecutionLeases(f.repo);
    leases.liveness(['claude-code'], (id) => Boolean(f.service.busy(id)));
    const chat = f.chat();
    const competitor = f.chat();
    for (const id of [chat, competitor]) f.repo.saveSetting(`chat.mode/${id}`, 'work');
    const key = `chat.pendingContext/${chat}/claude-code`;
    const context = { handoffId: 'reviewed-example', text: 'Reviewed project context' };
    f.repo.saveSetting(key, context);
    await f.service.send('claude-code', chat, 'ws', 'Continue');
    assert.match(f.claudes[0].sent!, /Reviewed project context/);
    await f.service.stop(chat);
    mock.timers.tick(STOP_CONFIRM_MS['claude-code']);
    assert.deepEqual(f.repo.setting(key, null), context);
    assert.equal(f.repo.runtimeSession(chat, 'claude-code')?.syncedAt, null);
    assert.equal(leases.holder(ProjectIntelService.key(f.root))?.chatId, chat);
    await assert.rejects(f.service.send('claude-code', competitor, 'ws', 'Start'), /another conversation/);
    f.claudes[0].event({ type: 'text', delta: 'late' });
    f.claudes[0].exit(null, false);
    assert.equal(leases.holder(ProjectIntelService.key(f.root)), null);
    assert.equal(f.assistant(chat).length, 1);
    await f.service.send('claude-code', competitor, 'ws', 'Start');
    assert.equal(f.claudes.length, 2);
  } finally {
    mock.timers.reset();
    await f.close();
  }
});

test('service: a refused Codex interrupt holds Work until the matching native turn ends', async () => {
  let leases!: ExecutionLeases;
  const f = await fixture({ leases: {
    acquire: (...args) => leases.acquire(...args),
    release: (...args) => leases.release(...args),
    persist: (...args) => leases.persist(...args),
  } });
  try {
    leases = new ExecutionLeases(f.repo);
    leases.liveness(['codex'], (id) => Boolean(f.service.busy(id)));
    const chat = f.chat();
    f.repo.saveSetting(`chat.mode/${chat}`, 'work');
    await f.service.send('codex', chat, 'ws', 'Continue');
    f.codex.interruptRefused = true;
    await f.service.stop(chat);
    const workspaceKey = ProjectIntelService.key(f.root);
    assert.equal(leases.holder(workspaceKey)?.chatId, chat);
    await assert.rejects(f.service.send('codex', chat, 'ws', 'Restart'), /has not confirmed it stopped/);
    f.codex.events!.notification('turn/completed', { turn: { id: 'stale-turn', status: 'completed' } });
    assert.equal(leases.holder(workspaceKey)?.chatId, chat);
    f.codex.events!.notification('turn/completed', { turn: { id: 'turn-1', status: 'interrupted' } });
    assert.equal(leases.holder(workspaceKey), null);
    assert.equal(f.assistant(chat).length, 1);
  } finally {
    await f.close();
  }
});

test('service: Stop during CLI preparation cannot submit after its asynchronous setup resolves', async () => {
  let registered!: () => void;
  const registering = new Promise<void>((resolve) => { registered = resolve; });
  let unblock!: () => void;
  const blocked = new Promise<void>((resolve) => { unblock = resolve; });
  let releases = 0;
  const f = await fixture({ approvals: {
    register: async () => {
      registered();
      await blocked;
      return { config: '{}', release: () => { releases++; } };
    },
  } as never });
  try {
    const chat = f.chat();
    const send = f.service.send('claude-code', chat, undefined, 'Continue');
    await registering;
    await f.service.stop(chat);
    unblock();
    const state = await send;
    assert.equal(f.claudes.length, 0, 'Stopped startup must never spawn the turn');
    assert.equal(state.turn, 'stopped');
    assert.equal(state.clock.unconfirmedStop, false);
    assert.equal(releases, 1);
    assert.equal(f.repo.runtimeSession(chat, 'claude-code'), null);
  } finally {
    unblock();
    await f.close();
  }
});

test('service: a completed turn is saved once, however many end signals arrive', async () => {
  const f = await fixture();
  try {
    const id = f.chat();
    const s = await f.service.send('claude-code', id, undefined, 'Hi');
    assert.equal(s.turn, 'running');
    assert.equal(s.notice.kind, 'working');
    const turn = f.claudes[0];
    turn.event({ type: 'text', delta: 'Hello' });
    turn.event({ type: 'result', ok: true, error: '', usage: { input: 1, output: 1, contextWindow: 100 } });
    turn.exit(0, true);
    turn.exit(0, true);
    const after = await f.service.state('claude-code', id);
    assert.equal(after.turn, 'complete');
    assert.equal(after.notice.kind, 'none');
    assert.deepEqual(f.assistant(id).map((m) => m.content), ['Hello']);
  } finally {
    await f.close();
  }
});

test('service: a crash or exit without a result always ends the turn with a classified error', async () => {
  const f = await fixture();
  try {
    const id = f.chat();
    await f.service.send('claude-code', id, undefined, 'Hi');
    f.claudes[0].event({ type: 'text', delta: 'partial' });
    f.claudes[0].exit(3, false);
    const s = await f.service.state('claude-code', id);
    assert.equal(s.turn, 'error');
    assert.equal(s.issue?.kind, 'runtime');
    assert.match(s.issue!.message, /stopped before it answered.*\(code 3\)/);
    assert.equal(f.assistant(id)[0].state, 'error');

    // Codex: the app-server process ending mid-turn.
    const c = f.chat();
    await f.service.send('codex', c, undefined, 'Hi');
    f.codex.events!.notification('item/agentMessage/delta', { itemId: 'i', delta: 'half', turnId: 'turn-1' });
    f.crashCodex('The Codex process ended.');
    const cs = await f.service.state('codex', c);
    assert.equal(cs.turn, 'error');
    assert.equal(cs.issue?.title, 'Codex stopped unexpectedly');
    assert.deepEqual(f.assistant(c).map((m) => [m.content, m.state]), [['half\n\n_Codex stopped unexpectedly: The Codex process ended. Your conversation is saved; send again to continue._', 'error']]);
  } finally {
    await f.close();
  }
});

test('service: Stop ends the turn only when confirmed, or after the timeout with an honest note', async () => {
  const f = await fixture();
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    // Confirmed: the process exits after Stop.
    const a = f.chat();
    await f.service.send('claude-code', a, undefined, 'Hi');
    await f.service.stop(a);
    assert.equal((await f.service.state('claude-code', a)).turn, 'stopping');
    await f.service.stop(a); // A second click does nothing.
    f.claudes[0].exit(null, false);
    assert.equal((await f.service.state('claude-code', a)).turn, 'stopped');
    assert.match(f.assistant(a)[0].content, /_Stopped by you\._$/);

    // Not confirmed: nothing arrives for STOP_CONFIRM_MS.
    const b = f.chat();
    await f.service.send('claude-code', b, undefined, 'Hi');
    await f.service.stop(b);
    mock.timers.tick(STOP_CONFIRM_MS['claude-code'] - 1);
    assert.equal((await f.service.state('claude-code', b)).turn, 'stopping');
    mock.timers.tick(1);
    const s = await f.service.state('claude-code', b);
    assert.equal(s.turn, 'stopped');
    assert.equal(s.notice.kind, 'unconfirmed-stop');
    assert.match(f.assistant(b)[0].content, /did not confirm it stopped/);
    // Late output and a late exit are ignored: nothing changes, nothing is saved twice.
    f.claudes[1].event({ type: 'text', delta: 'late' });
    f.claudes[1].exit(0, true);
    assert.equal((await f.service.state('claude-code', b)).text, '');
    assert.equal(f.assistant(b).length, 1);

    // Codex refusing the interrupt: the turn ends at once, labelled as unconfirmed; later events for that turn are ignored.
    const c = f.chat();
    await f.service.send('codex', c, undefined, 'Hi');
    f.codex.interruptRefused = true;
    await f.service.stop(c);
    const cs = await f.service.state('codex', c);
    assert.equal(cs.turn, 'stopped');
    assert.equal(cs.clock.unconfirmedStop, true);
    f.codex.events!.notification('turn/completed', { turnId: 'turn-1', turn: { status: 'completed' } });
    assert.equal(f.assistant(c).length, 1);
  } finally {
    mock.timers.reset();
    await f.close();
  }
});
