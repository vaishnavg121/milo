import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Repository } from '../../src/main/database';
import { WorkspaceService } from '../../src/main/workspace';
import { ConnectionProfiles } from '../../src/main/connectionProfiles';
import { connectionIssue, redactConnectionText } from '../../src/main/connectionErrors';
import { AntigravityService } from '../../src/main/antigravityService';
import { AntigravityAdapter } from '../../src/main/antigravityAdapter';
import { RecoveryService } from '../../src/main/recoveryService';
import { LEGACY_CONNECTION } from '../../src/shared/connections';
import { schemas } from '../../src/shared/validation';
function fixture() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'milo072-profiles-')),
    repo = new Repository(path.join(root, 'data.db')),
    work = new WorkspaceService(repo),
    workspaceId = work.select(root).activeId!,
    keys = new Set([LEGACY_CONNECTION]),
    profiles = new ConnectionProfiles(repo, (id) => keys.has(id));
  const clients: any[] = [];
  class Native extends AntigravityAdapter {
    cancelled = false;
    closed = false;
    override async start() {
      this.initialized = {
        protocolVersion: 1,
        authMethods: [{ id: 'gemini-api-key', name: 'Gemini API key' }],
      };
      return;
    }
    override async authenticate() {}
    override async session(id?: string) {
      this.sessionId = id || randomUUID();
      this.options = [
        {
          id: 'model',
          category: 'model',
          name: 'Model',
          currentValue: 'fixture',
          values: [{ value: 'fixture', name: 'Synthetic model' }],
        },
      ];
      return this.sessionId;
    }
    override async configure(v: Record<string, string>) {
      for (const [id, value] of Object.entries(v)) {
        const o = this.options.find((o) => o.id === id);
        if (!o?.values.some((v) => v.value === value)) throw Error('not offered');
        o.currentValue = value;
      }
    }
    override async cancel() {
      this.cancelled = true;
    }
    override close() {
      this.closed = true;
    }
  }
  const service = new AntigravityService(
    repo,
    work,
    async () => ({
      installed: true,
      path: path.join(root, 'agy.exe'),
      version: 'fixture',
      compatible: true,
      isolationSupported: true,
      error: '',
      checks: [],
    }),
    (cwd, hooks, _profile, env) => {
      const client = new Native(cwd, hooks);
      clients.push({ client, env });
      return client;
    },
    {
      profileRoot: path.join(root, 'profiles'),
      profiles,
      environmentFor: (id) => (keys.has(id) ? { GEMINI_API_KEY: 'synthetic-' + id } : {}),
    },
  );
  return {
    root,
    repo,
    work,
    workspaceId,
    keys,
    profiles,
    clients,
    service,
    close() {
      service.close();
      repo.close();
      rmSync(root, { recursive: true, force: true });
    },
  };
}
test('connection profiles preserve defaults, exact native choices and credential generations across database restart', () => {
  const f = fixture();
  try {
    const p = f.profiles.add('Work API');
    f.profiles.verified(p.id, [
      {
        id: 'model',
        name: 'Model',
        category: 'model',
        currentValue: 'a',
        values: [{ value: 'a', name: 'A' }],
      },
    ]);
    f.profiles.update(p.id, { makeDefault: true, defaults: { model: 'a' }, name: 'Renamed API' });
    assert.throws(() => f.profiles.update(p.id, { defaults: { model: 'invented' } }), /actual/);
    const again = new ConnectionProfiles(f.repo, (id) => f.keys.has(id));
    assert.equal(again.defaultId(), p.id);
    assert.equal(again.get(p.id).name, 'Renamed API');
    again.credentialsChanged(p.id);
    assert.equal(again.get(p.id).verifiedAt, null);
    assert.equal(again.get(p.id).credentialVersion, 1);
    again.remove(p.id);
    assert.throws(() => again.get(p.id), /removed/);
    assert.equal(again.defaultId(), LEGACY_CONNECTION);
  } finally {
    f.close();
  }
});
test('two conversations use isolated native sessions and one cancellation does not close the other', async () => {
  const f = fixture();
  try {
    const a = f.repo.createChat('A'),
      b = f.repo.createChat('B');
    for (const c of [a, b]) f.service.select(c.id, 'antigravity');
    const [sa, sb] = await Promise.all([
      f.service.connect(f.workspaceId, a.id),
      f.service.connect(f.workspaceId, b.id),
    ]);
    assert.notEqual(sa.sessionId, sb.sessionId);
    await f.service.cancel(f.workspaceId, a.id);
    assert(f.clients.find((v) => v.client.sessionId === sa.sessionId).client.cancelled);
    assert.equal(f.clients.find((v) => v.client.sessionId === sb.sessionId).client.closed, false);
    assert.equal(f.service.state(f.workspaceId, b.id).turn, 'idle');
    assert.equal(f.clients[0].env.GEMINI_API_KEY, f.clients[1].env.GEMINI_API_KEY);
    assert.throws(() => f.service.prompt(f.workspaceId, a.id, 'no'), /unavailable/);
  } finally {
    f.close();
  }
});
test('native configuration failures are classified and redacted before crossing IPC', async () => {
  const f = fixture();
  try {
    const chat = f.repo.createChat('Configuration error');
    f.service.select(chat.id, 'antigravity');
    await f.service.connect(f.workspaceId, chat.id);
    f.clients[0].client.configure = async () => {
      throw Error('HTTP 401 api_key=SYNTHETIC-PRIVATE-VALUE');
    };
    await assert.rejects(
      f.service.configure(f.workspaceId, chat.id, { model: 'fixture' }),
      (error) => {
        assert(error instanceof Error);
        assert(!error.message.includes('SYNTHETIC-PRIVATE-VALUE'));
        assert(error.message.includes('[redacted]'));
        return true;
      },
    );
    assert.equal(f.service.state(f.workspaceId, chat.id).issue?.kind, 'authentication');
  } finally {
    f.close();
  }
});

test('profile binding never falls back to another credential, and replacing a key cannot rebind a saved session', async () => {
  const f = fixture();
  try {
    const p = f.profiles.add('Second key'),
      chat = f.repo.createChat('Bound');
    f.service.select(chat.id, 'antigravity');
    f.service.bind(chat.id, p.id);
    assert.equal((await f.service.connect(f.workspaceId, chat.id)).phase, 'setup-required');
    assert.equal(f.clients.length, 0);
    f.keys.add(p.id);
    const first = await f.service.connect(f.workspaceId, chat.id);
    assert.equal(f.clients[0].env.GEMINI_API_KEY, 'synthetic-' + p.id);
    assert.throws(() => f.service.bind(chat.id, LEGACY_CONNECTION), /keeps/);
    f.profiles.credentialsChanged(p.id);
    assert.equal((await f.service.connect(f.workspaceId, chat.id)).phase, 'setup-required');
    assert.equal(f.repo.chat(chat.id).antigravitySessionId, first.sessionId);
    assert.equal(f.clients.length, 1);
    f.profiles.remove(p.id);
    assert.throws(() => f.service.state(f.workspaceId, chat.id), /removed/);
    assert.equal(f.repo.chat(chat.id).antigravitySessionId, first.sessionId);
  } finally {
    f.close();
  }
});
test('provider signals distinguish generic 429, quota, billing, auth, unavailable and unknown usage', () => {
  for (const [error, kind] of [
    [{ status: 429, message: 'Slow down' }, 'rate-limit'],
    [{ status: 429, message: 'Quota exceeded for project' }, 'quota'],
    [{ message: 'credits exhausted' }, 'billing'],
    [{ code: -32000, message: 'Authentication required' }, 'authentication'],
    [{ status: 503, message: 'High demand' }, 'unavailable'],
    [{ status: 403, message: 'Forbidden' }, 'permission'],
    [{ message: 'ECONNRESET' }, 'network'],
    [{ message: 'unrecognized failure' }, 'unknown'],
  ] as const) {
    const r = connectionIssue(error);
    assert.equal(r.kind, kind);
    assert.equal(r.retryAfterSeconds, null);
    assert.equal(r.resetAt, null);
  }
  const r = connectionIssue({
    status: 429,
    message: 'rate limited',
    data: { retryAfterSeconds: 7.25, resetAt: '2026-11-22T08:00:00Z' },
  });
  assert.equal(r.retryAfterSeconds, 7.25);
  assert.equal(r.resetAt, '2026-11-22T08:00:00.000Z');
  assert(
    !redactConnectionText('api_key=secret Bearer token https://example.com/?key=private').includes(
      'private',
    ),
  );
  assert(!redactConnectionText('api_key=secret').includes('secret'));
});
test('reviewed continuation rejects changed files/drafts, missing approval and dirty buffers without losing original work', async () => {
  const f = fixture();
  try {
    const c = f.repo.beginChat();
    f.service.select(c.id, 'antigravity');
    f.repo.saveSetting('chat.draft/' + c.id, 'Keep the calculator task');
    let dirty = 0;
    const recovery = new RecoveryService(
      f.repo,
      f.work,
      f.service,
      f.profiles,
      redactConnectionText,
      () => dirty,
    );
    const one = await recovery.prepare(f.workspaceId, c.id);
    await assert.rejects(recovery.accept(one.id, 'opencode', undefined, false), /approve/);
    f.repo.saveSetting('chat.draft/' + c.id, 'Changed request');
    await assert.rejects(recovery.accept(one.id, 'opencode', undefined, true), /changed/);
    dirty = 1;
    const two = await recovery.prepare(f.workspaceId, c.id);
    await assert.rejects(recovery.accept(two.id, 'opencode', undefined, true), /Unsaved|unsaved/);
    dirty = 0;
    const three = await recovery.prepare(f.workspaceId, c.id);
    const result = await recovery.accept(three.id, 'opencode', undefined, true);
    assert.notEqual(result.chatId, c.id);
    assert(result.draft.includes('Changed request'));
    assert.equal(f.repo.chat(c.id).draft, 'Changed request');
    assert.equal(f.service.runtime(c.id), 'antigravity');
    assert.equal(f.service.runtime(result.chatId), 'opencode');
    assert(f.repo.snapshot().chats.some((v) => v.id === c.id));
    assert.equal(f.repo.chat(result.chatId).messages.length, 0);
    await assert.rejects(recovery.accept(three.id, 'opencode', undefined, true), /expired/);
  } finally {
    f.close();
  }
});
test('new connection and continuation IPC reject credentials, raw launch arguments and forged fields', () => {
  assert.equal(schemas['connections.add'].safeParse({ name: 'API', key: 'secret' }).success, false);
  assert.equal(
    schemas['connections.bind'].safeParse({ chatId: randomUUID(), profileId: '../key' }).success,
    false,
  );
  assert.equal(
    schemas['antigravity.install'].safeParse({ action: 'start', url: 'https://evil.test' }).success,
    false,
  );
  assert.equal(
    schemas['recovery.accept'].safeParse({
      id: randomUUID(),
      runtime: 'opencode',
      approved: true,
      command: 'rm',
    }).success,
    false,
  );
});
