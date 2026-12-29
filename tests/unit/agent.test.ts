import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { WorkspaceService } from '../../src/main/workspace';
import { AgentService, normalizeMessages } from '../../src/main/agentService';
import { OpenCodeConnection, detectOpenCode } from '../../src/main/opencodeConnection';
import { sessionRules, safeDetail, providerError } from '../../src/main/agentPolicy';
import { schemas } from '../../src/shared/validation';

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'milo-agent-unit-'));
  const repo = new Repository(path.join(root, 'data.sqlite3')),
    work = new WorkspaceService(repo);
  const workspaceId = work.select(root).activeId!;
  writeFileSync(path.join(root, 'test.ts'), 'export const x = 1;');
  let active = false,
    outcome: string | undefined,
    missing = false;
  let messages: any[] = [],
    pending: any[] = [],
    diff: any[] = [];
  const calls: any[] = [],
    events: any[] = [];
  let chosen:any={};
  const info = () => ({
    ...chosen,
    id: 'remote-1',
    time: { created: 1000, updated: 2000 },
    tokens: { input: 5, output: 7, reasoning: 0, cache: { read: 0, write: 0 } },
    cost: 0,
    outcome,
  });
  const api: any = {
    config: {
      get: async () => [
        {
          type: 'document',
          info: { permissions: [{ action: 'shell', resource: 'blocked-command', effect: 'deny' }] },
        },
      ],
    },
    integration: {list:async()=>({data:[]})},
    location: { get: async () => ({}) },
    provider: {
      list: async () => ({
        data: [
          {
            id: 'free',
            name: 'Free provider',
            activation: 'enabled',
            headers: { secret: 'HIDDEN' },
          },
        ],
      }),
    },
    model: {
      list: async () => ({
        data: [
          {
            id: 'test',
            providerID: 'free',
            name: 'Test model',
            enabled: true,
            cost: [{ input: 0, output: 0 }],
          },
        ],
      }),
    },
    agent: {
      list: async () => ({
        data: [
          {
            id: 'build',
            name: 'Build',
            permissions: [{ action: 'read', resource: 'restricted/*', effect: 'deny' }],
          },
          { id: 'hidden', hidden: true },
        ],
      }),
    },
    session: {
      create: async (input: any) => {
        chosen={agent:input.agent,model:input.model,location:input.location};
        calls.push(['create', input]);
        return info();
      },
      get: async () => {
        if (missing) throw Error('Session not found');
        return info();
      },
      update: async (input: any) => {
        calls.push(['update', input]);
        return info();
      },
      prompt: async (input: any) => {
        calls.push(['prompt', input]);
        active = true;
        messages.push({ id: 'user-1', type: 'user', text: input.text, time: { created: 1000 } });
      },
      active: async () => (active ? { 'remote-1': { type: 'running' } } : {}),
      interrupt: async (input: any) => {
        calls.push(['interrupt', input]);
        active = false;
        pending = [];
        outcome = 'interrupted';
        return { interrupted: true };
      },
      diff: async () => diff,
    },
    message: { list: async () => ({ data: [...messages].reverse() }) },
    permission: {
      list: async () => pending,
      reply: async (input: any) => {
        calls.push(['reply', input]);
        pending = pending.filter((p) => p.id !== input.requestID);
      },
    },
    event: {
      subscribe: async function* ({ signal }: any) {
        while (!signal.aborted) {
          if (events.length) yield events.shift();
          else await new Promise((r) => setTimeout(r, 10));
        }
      },
    },
  };
  class MockConnection extends OpenCodeConnection {
    online = false;
    override get connected() {
      return this.online;
    }
    override async inspect() {
      return (this.installation = { installed: true, version: '2.0.32', compatible: true });
    }
    override async connect() {
      await this.inspect();
      this.online = true;
      return api;
    }
    override async close() {
      this.online = false;
    }
  }
  const connection = new MockConnection(),
    service = new AgentService(repo, work, connection);
  return {
    root,
    repo,
    work,
    workspaceId,
    api,
    service,
    calls,
    events,
    messages: (v: any[]) => {
      messages = v;
    },
    pending: (v: any[]) => {
      pending = v;
    },
    diff: (v: any[]) => {
      diff = v;
    },
    missing: () => {
      missing = true;
    },
    create: () =>
      service.create({
        workspaceId,
        projectId: null,
        providerId: 'free',
        modelId: 'test',
        agentId: 'build',
        title: 'Test agent',
      }),
    close: async () => {
      await service.disconnect();
      repo.close();
      rmSync(root, { recursive: true, force: true });
    },
  };
}

test('OpenCode reserves a prompt before asynchronous preflight and does not submit a duplicate', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.workspaceId);
    const session = await f.create();
    const get = f.api.session.get;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    f.api.session.get = async () => { await gate; return get(); };
    const first = f.service.prompt(f.workspaceId, session.id, 'first');
    const second = f.service.prompt(f.workspaceId, session.id, 'duplicate');
    const result = Promise.allSettled([first, second]);
    release();
    assert.deepEqual((await result).map((entry) => entry.status), ['fulfilled', 'rejected']);
    assert.equal(f.calls.filter(([kind]) => kind === 'prompt').length, 1);
  } finally { await f.close(); }
});

test('stopping OpenCode during preflight prevents native submission without sending an interrupt', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.workspaceId);
    const session = await f.create();
    const get = f.api.session.get;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    f.api.session.get = async () => { await gate; return get(); };
    const stopped = assert.rejects(f.service.prompt(f.workspaceId, session.id, 'synthetic question'), /Nothing was submitted/);
    assert.equal(f.service.busyFor(session.chatId), true);
    assert.equal(await f.service.stop(f.workspaceId, session.id), true);
    release();
    await stopped;
    assert.equal(f.service.busyFor(session.chatId), false);
    assert.equal(f.calls.filter(([kind]) => kind === 'prompt' || kind === 'interrupt').length, 0);
  } finally { await f.close(); }
});
test('missing executable and incompatible connection have actionable errors', async () => {
  assert.deepEqual(await detectOpenCode(''), { installed: false, version: '', compatible: false });
  const root = mkdtempSync(path.join(tmpdir(), 'milo-agent-detect-'));
  try {
    const c = new OpenCodeConnection(async () => ({
      installed: true,
      version: '1.2.3',
      compatible: false,
      executable: 'unused',
    }));
    await assert.rejects(c.connect(root), /too old for Milo/);
    const absent = new OpenCodeConnection(async () => ({
      installed: false,
      version: '',
      compatible: false,
    }));
    await assert.rejects(absent.connect(root), /not installed/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test('validated IPC cannot request a URL, executable, credentials or auto-approval', () => {
  for (const [op, input] of [
    ['agent.connect', { workspaceId: 'x', url: 'http://remote' }],
    ['agent.permission', { decision: 'allow' }],
    ['agent.prompt', { text: '', command: 'cmd' }],
  ] as [string, unknown][])
    assert.equal((schemas as any)[op].safeParse(input).success, false);
  assert.equal(schemas['agent.detect'].safeParse({ executable: 'cmd.exe' }).success, false);
  const rules = sessionRules([{ action: 'edit', resource: 'deny.ts', effect: 'deny' }]);
  assert.equal(rules.at(-1)?.effect, 'deny');
  assert.ok(rules.some((r) => r.action === 'external_directory' && r.effect === 'deny'));
  assert.ok(rules.some((r) => r.action === 'shell' && r.effect === 'ask'));
  assert.equal(
    providerError({
      type: 'provider.transport',
      message: 'TLS failed',
      headers: { Authorization: 'HIDDEN' },
      response: { body: 'HIDDEN' },
    }),
    'provider.transport: TLS failed',
  );
  assert.equal(safeDetail('password=secret bearer abc'), 'password=[redacted] bearer [redacted]');
});
test('discovery, explicit selection, real SDK methods, stable messages, tools and usage (mock)', async () => {
  const f = fixture();
  try {
    const state = await f.service.connect(f.workspaceId);
    assert.equal(state.phase, 'ready');
    assert.equal(state.catalogue.agents.length, 1);
    assert.ok(!JSON.stringify(state).includes('HIDDEN'));
    await assert.rejects(
      f.service.create({
        workspaceId: f.workspaceId,
        projectId: null,
        providerId: 'paid',
        modelId: 'unknown',
        agentId: 'build',
        title: 'No fallback',
      }),
      /unavailable/,
    );
    const session = await f.create();
    assert.equal(f.calls.filter((c) => c[0] === 'create').length, 1);
    assert.ok(
      f.calls[0][1].permissions.some((r: any) => r.action === 'edit' && r.effect === 'ask'),
    );
    assert.equal(await f.service.prompt(f.workspaceId, session.id, 'Hello'), true);
    f.messages([
      {
        id: 'assistant-1',
        type: 'assistant',
        content: [
          { type: 'text', text: 'Progress' },
          {
            type: 'tool',
            id: 'tool-1',
            name: 'edit',
            state: { status: 'running', input: { path: 'test.ts' } },
          },
        ],
        time: { created: 2000 },
      },
    ]);
    await f.service.reconcile(true);
    const first = f.service.snapshot(f.workspaceId);
    assert.equal(first.messages[0].content, 'Progress');
    assert.equal((first.messages[0].toolEvents[0] as any).target, 'test.ts');
    assert.equal(first.selected?.usage?.input, 5);
    assert.equal(first.selected?.usage?.cost, 0);
    await f.service.reconcile(true);
    assert.equal(f.repo.chat(session.chatId).messages.length, 2); // stable IDs, original user retained
    assert.equal(f.service.snapshot(f.workspaceId).messages[0].id, first.messages[0].id);
    assert.throws(() => f.repo.saveMessage(session.chatId, 'local note'), /OpenCode/);
    assert.equal(await f.service.stop(f.workspaceId, session.id), true);
    assert.equal(f.service.snapshot(f.workspaceId).selected?.state, 'interrupted');
    assert.deepEqual(f.calls.find((c) => c[0] === 'interrupt')[1], {
      sessionID: 'remote-1',
      resume: false,
    });
  } finally {
    await f.close();
  }
});
test('provider approvals once/deny, protected paths, and narrow persistent patterns (mock)', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.workspaceId);
    const session = await f.create();
    const p = {
      id: 'permission-1',
      sessionID: 'remote-1',
      action: 'edit',
      resources: ['test.ts'],
      save: ['*'],
      message: 'Edit',
    };
    f.pending([p]);
    await f.service.reconcile(true);
    assert.equal(f.service.snapshot(f.workspaceId).permissions[0].remember, false);
    await assert.rejects(
      f.service.permission(f.workspaceId, session.id, p.id, 'always'),
      /persistent/,
    );
    await f.service.permission(f.workspaceId, session.id, p.id, 'once');
    assert.equal(f.calls.at(-1)[1].decision, 'once');
    f.pending([{ ...p, resources: ['../outside.txt'] }]);
    await assert.rejects(f.service.permission(f.workspaceId, session.id, p.id, 'once'), /outside/);
    await f.service.permission(f.workspaceId, session.id, p.id, 'reject');
    assert.equal(f.calls.at(-1)[1].decision, 'reject');
    f.pending([{ ...p, save: ['test.ts'] }]);
    await f.service.reconcile(true);
    assert.equal(f.service.snapshot(f.workspaceId).permissions[0].remember, true);
    await f.service.permission(f.workspaceId, session.id, p.id, 'always');
    f.pending([{ ...p, resources: ['.env'] }]);
    await f.service.reconcile(true);
    assert.equal(f.service.snapshot(f.workspaceId).permissions[0].blocked, true);
  } finally {
    await f.close();
  }
});
test('events deduplicate, malformed events are ignored, changes refresh, persisted session resumes (mock)', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.workspaceId);
    const s = await f.create();
    f.events.push(
      null,
      { id: 'bad', type: 'session.text.delta', data: null },
      { id: 'event-1', type: 'tool.called', data: { sessionID: 'remote-1' } },
      { id: 'event-1', type: 'tool.called', data: { sessionID: 'remote-1' } },
    );
    f.diff([
      { file: 'test.ts', additions: 1, deletions: 0, status: 'modified' },
      { file: '../secret', additions: 1, deletions: 0, status: 'modified' },
    ]);
    await new Promise((r) => setTimeout(r, 180));
    await f.service.reconcile(true);
    const state = f.service.snapshot(f.workspaceId);
    assert.equal(state.activity.length, 1);
    assert.equal(state.changes.length, 1);
    assert.ok(state.filesRevision > 0);
    await f.service.disconnect();
    const original = f.repo.chat(s.chatId);
    assert.equal(original.chat.agentSessionId, s.id);
    await f.service.resume(f.workspaceId, s.id);
    assert.equal(f.service.snapshot(f.workspaceId).selected?.remoteId, 'remote-1');
    assert.equal(f.calls.filter((c) => c[0] === 'create').length, 1);
    assert.equal(f.calls.filter((c) => c[0] === 'prompt').length, 0);
    f.missing();
    await f.service.resume(f.workspaceId, s.id);
    assert.equal(f.service.snapshot(f.workspaceId).selected?.state, 'missing');
  } finally {
    await f.close();
  }
});
test('setup, provider failure, delayed abort and unavailable service remain truthful (mock)', async () => {
  const f = fixture();
  try {
    f.api.model.list = async () => ({ data: [] });
    assert.equal((await f.service.connect(f.workspaceId)).phase, 'setup-required');
    f.api.model.list = async () => ({
      data: [{ id: 'test', providerID: 'free', name: 'Free', enabled: true, cost: [] }],
    });
    await f.service.connect(f.workspaceId);
    const s = await f.create();
    f.api.session.prompt = async () => {
      throw Error('Authentication required');
    };
    assert.equal(await f.service.prompt(f.workspaceId, s.id, 'Hi'), false);
    assert.match(f.service.snapshot(f.workspaceId).selected!.error, /authentication/);
    f.api.session.active = async () => ({ 'remote-1': { type: 'running' } });
    f.api.session.interrupt = async () => ({ interrupted: false });
    assert.equal(await f.service.stop(f.workspaceId, s.id), false);
    // 0.8.2: an unconfirmed stop never leaves "Stopping…" up; the run is shown as still
    // active, with the reason, and Stop can be pressed again.
    assert.equal(f.service.snapshot(f.workspaceId).selected!.state, 'running');
    assert.match(f.service.snapshot(f.workspaceId).selected!.error, /still reports this run as active/);
    f.api.session.interrupt = async () => {
      throw Error('timeout');
    };
    assert.equal(await f.service.stop(f.workspaceId, s.id), false);
    assert.match(f.service.snapshot(f.workspaceId).selected!.error, /did not confirm the stop in time/);
    f.api.session.active = async () => ({});
    await f.service.reconcile(true);
    assert.equal(f.service.snapshot(f.workspaceId).selected!.state, 'idle');
    f.api.session.get = async () => {
      throw Error('ECONNREFUSED');
    };
    await f.service.reconcile(true);
    assert.equal(f.service.snapshot(f.workspaceId).phase, 'error');
    assert.equal(f.service.snapshot(f.workspaceId).selected!.state, 'disconnected');
  } finally {
    await f.close();
  }
});
test('managed startup failure cleans only its own failed process', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'milo-agent-server-failure-'));
  const c = new OpenCodeConnection(async () => ({
    installed: true,
    version: '2.0.32',
    compatible: true,
    executable: process.execPath,
  }));
  try {
    await assert.rejects(c.connect(root), /exited before/);
    assert.equal(c.connected, false);
  } finally {
    await c.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('switching the explicitly opened workspace detaches the previous agent history (mock)', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.workspaceId);
    const original = await f.create();
    await f.service.disconnect();
    const next = path.join(f.root, 'another-project');
    mkdirSync(next);
    const id = f.work.select(next).activeId!;
    const state = await f.service.connect(id);
    assert.equal(state.selected, null);
    assert.deepEqual(state.messages, []);
    await assert.rejects(f.service.resume(id, original.id), /original workspace/);
  } finally {
    await f.close();
  }
});

test('discovery retries transient empty projections before exposing setup-required (mock)', async () => {
  const f = fixture();
  try {
    const normal = f.api.model.list;
    let calls = 0;
    f.api.model.list = async () => (++calls < 3 ? { data: [] } : normal());
    assert.equal((await f.service.connect(f.workspaceId)).phase, 'ready');
    assert.equal(calls, 3);
  } finally {
    await f.close();
  }
});

test('a task that starts while the models are read again waits for it instead of failing (mock)', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.workspaceId);
    const normal = f.api.model.list;
    f.api.model.list = async () => (await new Promise((r) => setTimeout(r, 60)), normal());
    const again = () => void f.service.connect(f.workspaceId);
    again();
    await f.create();
    again();
    const id = f.service.snapshot(f.workspaceId).selected!.id;
    await f.service.resume(f.workspaceId, id);
    again();
    assert.equal(await f.service.prompt(f.workspaceId, id, 'Go'), true);
    assert.equal(f.calls.filter((c) => c[0] === 'prompt').length, 1);
  } finally {
    await f.close();
  }
});

test('a conversation switched to OpenCode keeps its history and sends the reviewed context once (mock)', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.workspaceId);
    const chat = f.repo.createChat('Existing work');
    f.repo.addRuntimeMessage(chat.id, 'user', 'Add a parser.', { runtime: 'codex' });
    f.repo.addRuntimeMessage(chat.id, 'assistant', 'Added the parser.', { runtime: 'codex' });
    const create = () =>
      f.service.create({ workspaceId: f.workspaceId, projectId: null, providerId: 'free', modelId: 'test', agentId: 'build', title: 'OpenCode', chatId: chat.id });
    // Not handed to OpenCode, or handed on to someone else since: refused before anything starts.
    await assert.rejects(create(), /switched to OpenCode/);
    f.repo.saveSetting(`handoff.history/${chat.id}`, [{ id: 'h1', to: 'opencode' }, { id: 'h2', to: 'codex' }]);
    await assert.rejects(create(), /switched to OpenCode/);
    assert.equal(f.calls.filter(([kind]) => kind === 'create').length, 0);

    f.repo.saveSetting(`handoff.history/${chat.id}`, [{ id: 'h3', to: 'opencode', status: 'pending' }]);
    f.repo.saveSetting(`chat.pendingContext/${chat.id}/opencode`, { handoffId: 'h3', text: '[Milo context handoff: you (OpenCode) are continuing a conversation that started with Codex.]\nA parser was added.' });
    const session = await create();
    assert.equal(session.chatId, chat.id);
    const prompt = f.api.session.prompt;
    f.api.session.prompt = async (input: any) => { await prompt(input); return { id: 'user-1' }; };
    assert.equal(await f.service.prompt(f.workspaceId, session.id, 'Now test it.'), true);
    const sent = f.calls.find(([kind]) => kind === 'prompt')![1].text as string;
    assert.match(sent, /A parser was added\./);
    assert.match(sent, /Now test it\./);
    assert.equal(f.repo.setting(`chat.pendingContext/${chat.id}/opencode`, 'unset'), null);
    const messages = f.repo.chat(chat.id).messages.map((m) => m.content);
    assert.deepEqual([...messages].sort(), ['Add a parser.', 'Added the parser.', 'Now test it.'], 'earlier messages stay; the new one is shown as typed, without the context');
    // One OpenCode session per conversation.
    await f.service.disconnect();
    await f.service.connect(f.workspaceId);
    await assert.rejects(create(), /empty conversation/);
  } finally {
    await f.close();
  }
});

test('the approval level answers safe OpenCode requests, and only those (mock)', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.workspaceId);
    const session = await f.create();
    const request = (id: string, action: string, resources: string[], metadata?: object) => ({ id, sessionID: 'remote-1', action, resources, metadata, message: 'Asks' });
    const settle = async (level: 'ask' | 'commands' | 'serious') => {
      f.calls.length = 0;
      f.repo.updatePreferences({ approvalLevel: level });
      f.pending([
        request('edit', 'edit', ['test.ts']), request('test', 'shell', ['node --test']), request('delete', 'shell', ['rm test.ts']),
        request('secret', 'edit', ['.env']), request('pattern', 'shell', ['git *']),
        request('look', 'read', ['.']), request('words', 'grep', ['lamp']), request('hidden', 'read', ['.env']),
        request('folder', 'edit', ['new/deep/page.ts']), request('missing', 'read', ['nowhere/page.ts']),
      ]);
      await f.service.reconcile(true);
      await f.service.reconcile(true);
      return {
        answered: f.calls.filter((c) => c[0] === 'reply').map((c) => `${c[1].requestID}:${c[1].decision}`),
        waiting: f.service.snapshot(f.workspaceId).permissions,
      };
    };
    assert.deepEqual((await settle('ask')).answered, ['look:once', 'words:once', 'missing:once']);
    // A new file may come with its folder: until a.48 it was refused as a file outside the project.
    assert.deepEqual((await settle('commands')).answered, ['edit:once', 'look:once', 'words:once', 'folder:once', 'missing:once']);
    const serious = await settle('serious');
    assert.deepEqual(serious.answered, ['edit:once', 'test:once', 'look:once', 'words:once', 'folder:once', 'missing:once']);
    assert.deepEqual(serious.waiting.map((p) => p.id), ['delete', 'secret', 'pattern', 'hidden']);
    assert.match(serious.waiting[0].message!, /deletes/);
    assert.equal(serious.waiting[1].blocked, true);
    // Chat mode never lets a tool through, whatever the level.
    f.repo.saveSetting(`agent.uiMode/${session.id}`, 'chat');
    assert.deepEqual((await settle('serious')).answered, []);
  } finally {
    await f.close();
  }
});

test('an agent beside others may work in a copy of its project, and nowhere else (mock)', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.workspaceId);
    const elsewhere = path.join(f.root, 'the-project');
    const project = f.repo.createProject('Planner', '', elsewhere);
    const chat = f.repo.createChat('Step', project.id);
    const create = () => f.service.create({ workspaceId: f.workspaceId, projectId: project.id, providerId: 'free', modelId: 'test', agentId: 'build', title: 'Step', chatId: chat.id });
    await assert.rejects(create(), /points to another directory/);
    f.repo.saveSetting(`project.home/${chat.id}`, path.join(f.root, 'another-project'));
    await assert.rejects(create(), /points to another directory/);
    f.repo.saveSetting(`project.home/${chat.id}`, elsewhere);
    assert.equal((await create()).chatId, chat.id);
  } finally {
    await f.close();
  }
});
