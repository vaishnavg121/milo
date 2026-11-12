import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as acp from '@agentclientprotocol/sdk';
import { Repository } from '../../src/main/database';
import { WorkspaceService } from '../../src/main/workspace';
import { AntigravityService } from '../../src/main/antigravityService';
import { AntigravityAdapter } from '../../src/main/antigravityAdapter';
import { schemas } from '../../src/shared/validation';
function setup(installed = true) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'milo070-acp-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const work = new WorkspaceService(repo),
    workspaceId = work.select(root).activeId!;
  const chatId = repo.beginChat().id;
  const calls: string[] = [];
  const server = acp
    .agent({ name: 'metadata-fixture' })
    .onRequest('initialize', () => ({
      protocolVersion: 1,
      agentInfo: { name: 'Metadata fixture', version: '1' },
      agentCapabilities: { sessionCapabilities: { resume: {} } },
    }))
    .onRequest('session/new', () => {
      calls.push('new');
      return {
        sessionId: 'native-agy-only',
        configOptions: [
          {
            id: 'model-runtime',
            name: 'Model',
            category: 'model',
            type: 'select',
            currentValue: 'native-model',
            options: [{ value: 'native-model', name: 'Native fixture' }],
          },
        ],
      };
    })
    .onRequest('session/resume', ({ params }) => {
      calls.push(`resume:${params.sessionId}`);
      return {};
    });
  class FixtureAdapter extends AntigravityAdapter {
    override async start() {
      await this.connect(server);
    }
  }
  const service = new AntigravityService(
    repo,
    work,
    async () => ({
      installed,
      compatible: installed,
      path: installed ? path.join(root, 'agy.exe') : null,
      version: installed ? 'fixture' : '',
      error: '',
      checks: [],
    }),
    (cwd, hooks) => new FixtureAdapter(cwd, hooks),
  );
  return {
    root,
    repo,
    work,
    workspaceId,
    chatId,
    service,
    calls,
    close() {
      service.close();
      repo.close();
      rmSync(root, { force: true, recursive: true });
    },
  };
}
test('Antigravity metadata session and runtime persist separately without fabricating messages', async () => {
  const f = setup();
  try {
    f.service.select(f.chatId, 'antigravity');
    const connected = await f.service.connect(f.workspaceId, f.chatId);
    assert.equal(connected.phase, 'connected');
    assert.equal(connected.options[0].values[0].value, 'native-model');
    assert.equal(f.repo.chat(f.chatId).chat.agentSessionId ?? null, null);
    assert.equal(f.repo.chat(f.chatId).antigravitySessionId, 'native-agy-only');
    assert.equal(f.repo.snapshot().chats.length, 0);
    assert.equal(f.repo.chat(f.chatId).messages.length, 0);
    assert.throws(() => f.service.select(f.chatId, 'opencode'), /original runtime/);
    f.service.disconnect(f.chatId);
    const resumed = await f.service.connect(f.workspaceId, f.chatId);
    assert.equal(resumed.phase, 'connected');
    assert.deepEqual(f.calls, ['new', 'resume:native-agy-only']);
    const second = new AntigravityService(f.repo, f.work);
    assert.equal(second.runtime(f.chatId), 'antigravity');
    assert.equal(second.state(f.workspaceId, f.chatId).sessionId, 'native-agy-only');
  } finally {
    f.close();
  }
});
test('missing CLI is truthful and Chat and Work cannot bypass the native execution gate', async () => {
  const f = setup(false);
  try {
    f.service.select(f.chatId, 'antigravity');
    assert.equal((await f.service.connect(f.workspaceId, f.chatId)).phase, 'missing');
    for (const mode of ['chat', 'work']) {
      f.repo.saveSetting(`chat.mode/${f.chatId}`, mode);
      assert.throws(
        () => f.service.prompt(f.workspaceId, f.chatId, 'do work'),
        /execution is unavailable/,
      );
    }
    assert.equal(f.calls.length, 0);
    assert.equal(f.repo.chat(f.chatId).messages.length, 0);
    assert.throws(
      () => f.service.state('00000000-0000-4000-a000-000000000001', f.chatId),
      /workspace/,
    );
    f.service.select(f.chatId, 'opencode');
    assert.throws(() => f.service.state(f.workspaceId, f.chatId), /Choose Antigravity/);
  } finally {
    f.close();
  }
});
test('runtime switching preserves existing notes, projects and their sources', () => {
  const f = setup();
  try {
    const chat = f.repo.createChat('Original notes', null);
    f.repo.saveMessage(chat.id, 'Keep this original note');
    assert.throws(
      () => f.service.select(chat.id, 'antigravity'),
      /history will not be transferred/,
    );
    assert.equal(f.repo.chat(chat.id).messages[0].content, 'Keep this original note');
    f.service.forget(f.chatId);
    assert.equal(f.service.runtime(f.chatId), 'opencode');
  } finally {
    f.close();
  }
});
test('ACP IPC rejects executable, token, raw JSON-RPC, arbitrary session and permission bypass fields', () => {
  const base = {
    workspaceId: '00000000-0000-4000-a000-000000000001',
    chatId: '00000000-0000-4000-a000-000000000002',
  };
  for (const extra of [
    { executable: 'evil.exe' },
    { args: ['--dangerously-skip-permissions'] },
    { token: 'secret' },
    { sessionId: 'foreign' },
    { method: 'terminal/create' },
  ])
    assert.equal(schemas['antigravity.connect'].safeParse({ ...base, ...extra }).success, false);
  assert.equal(
    schemas['antigravity.configure'].safeParse({ ...base, values: { model: 'native\ncommand' } })
      .success,
    false,
  );
  assert.equal(
    schemas['antigravity.permission'].safeParse({
      ...base,
      requestId: 'not-uuid',
      optionId: 'allow',
    }).success,
    false,
  );
  assert.equal(
    schemas['runtime.select'].safeParse({ chatId: base.chatId, runtime: 'jev' }).success,
    false,
  );
});
