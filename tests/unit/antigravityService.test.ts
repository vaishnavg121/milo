import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as acp from '@agentclientprotocol/sdk';
import { Repository } from '../../src/main/database';
import { WorkspaceService } from '../../src/main/workspace';
import { AntigravityService } from '../../src/main/antigravityService';
import { AntigravityAdapter } from '../../src/main/antigravityAdapter';
import { schemas } from '../../src/shared/validation';
import { ConnectionProfiles } from '../../src/main/connectionProfiles';
import { LEGACY_CONNECTION } from '../../src/shared/connections';
function setup(
  installed = true,
  keyPresent = true,
  isolationSupported = true,
  scenario?: {
    noModels?: boolean;
    beforeSession?: () => Promise<void>;
  },
) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'milo070-acp-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const work = new WorkspaceService(repo),
    workspaceId = work.select(root).activeId!;
  const chatId = repo.beginChat().id;
  const calls: string[] = [];
  let selectedModel = 'native-model',
    selectedThinking = 'low';
  const options = (): acp.SessionConfigOption[] => [
    {
      id: 'model-runtime',
      name: 'Model',
      category: 'model',
      type: 'select',
      currentValue: selectedModel,
      options: [
        { value: 'native-model', name: 'Native fixture' },
        { value: 'native-model-b', name: 'Native fixture B' },
      ],
    },
    {
      id: 'thinking-runtime',
      name: 'Thinking',
      category: 'thought_level',
      type: 'select',
      currentValue: selectedThinking,
      options: (selectedModel === 'native-model-b'
        ? ['low', 'medium', 'high']
        : ['low', 'high']
      ).map((value) => ({ value, name: value })),
    },
  ];
  const server = acp
    .agent({ name: 'metadata-fixture' })
    .onRequest('initialize', () => ({
      protocolVersion: 1,
      agentInfo: { name: 'Metadata fixture', version: '1' },
      authMethods: [
        { id: 'gemini-api-key', name: 'Gemini API key' },
        { id: 'oauth-personal', name: 'Consumer login' },
      ],
      agentCapabilities: { sessionCapabilities: { resume: {} } },
    }))
    .onRequest('authenticate', ({ params }) => {
      assert.equal(params.methodId, 'gemini-api-key');
      return {};
    })
    .onRequest('session/new', async () => {
      calls.push('new');
      await scenario?.beforeSession?.();
      return {
        sessionId: 'native-agy-only',
        configOptions: scenario?.noModels ? [] : options(),
      };
    })
    .onRequest('session/resume', ({ params }) => {
      calls.push(`resume:${params.sessionId}`);
      selectedModel = 'native-model';
      selectedThinking = 'low';
      return { configOptions: options() };
    })
    .onRequest('session/set_config_option', ({ params }) => {
      calls.push(`configure:${params.configId}:${params.value}`);
      if (params.configId === 'model-runtime' && typeof params.value === 'string')
        selectedModel = params.value;
      if (params.configId === 'thinking-runtime' && typeof params.value === 'string')
        selectedThinking = params.value;
      return { configOptions: options() };
    });
  class FixtureAdapter extends AntigravityAdapter {
    override async start() {
      await this.connect(server);
    }
  }
  const profiles = scenario ? new ConnectionProfiles(repo, () => keyPresent) : undefined;
  const service = new AntigravityService(
    repo,
    work,
    async () => ({
      installed,
      isolationSupported,
      compatible: installed,
      path: installed ? path.join(root, 'agy.exe') : null,
      version: installed ? 'fixture' : '',
      error: '',
      checks: [],
    }),
    (cwd, hooks, geminiDir, environment, authentication) =>
      new FixtureAdapter(cwd, hooks, undefined, geminiDir ? { geminiDir, environment, authentication: authentication || 'gemini-api-key' } : undefined),
    {
      profileRoot: path.join(root, 'profile'),
      environment: keyPresent ? { GEMINI_API_KEY: 'synthetic-fixture-key' } : {},
      profiles,
    },
  );
  return {
    root,
    repo,
    work,
    workspaceId,
    chatId,
    service,
    calls,
    profiles,
    close() {
      service.close();
      repo.close();
      rmSync(root, { force: true, recursive: true });
    },
  };
}

test('an acknowledged API key with an empty model catalogue remains a discovery error', async () => {
  const f = setup(true, true, true, { noModels: true });
  try {
    const result = await f.service.inspect(f.workspaceId);
    assert.equal(result.protocolVersion, 1);
    assert.equal(result.authentication, 'acknowledged');
    assert.deepEqual(result.options, []);
    assert.match(result.error, /offered no models/);
    assert.equal(f.profiles!.get(LEGACY_CONNECTION).verifiedAt, null);
    f.service.select(f.chatId, 'antigravity');
    const connection = await f.service.connect(f.workspaceId, f.chatId);
    assert.equal(connection.phase, 'error');
    assert.equal(connection.sessionId, null);
    assert.equal(connection.executionSupported, false);
  } finally {
    f.close();
  }
});

test(
  'late model metadata is discarded after replacing the API key',
  { timeout: 3000 },
  async () => {
    let resume!: () => void;
    let entered!: () => void;
    const blocked = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const reachedSession = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const f = setup(true, true, true, {
      beforeSession: () => {
        entered();
        return blocked;
      },
    });
    try {
      const verify = f.service.inspect(f.workspaceId);
      await reachedSession;
      assert.deepEqual(f.calls, ['new']);
      f.profiles!.credentialsChanged(LEGACY_CONNECTION);
      resume();
      const response = await verify;
      assert.equal(response.authentication, 'missing');
      assert.deepEqual(response.options, []);
      assert.match(response.error, /connection changed during verification/);
      assert.deepEqual(f.profiles!.get(LEGACY_CONNECTION).options, []);
      assert.equal(f.profiles!.get(LEGACY_CONNECTION).issue, null);
    } finally {
      resume();
      f.close();
    }
  },
);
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

test('missing API key or isolated-profile support blocks native connection without consumer fallback', async () => {
  for (const [key, isolation] of [
    [false, true],
    [true, false],
  ]) {
    const f = setup(true, key, isolation);
    try {
      f.service.select(f.chatId, 'antigravity');
      const state = await f.service.connect(f.workspaceId, f.chatId);
      assert.equal(state.phase, 'setup-required');
      assert.match(state.error, key ? /separate connection profile/ : /Add a Gemini API key/);
      assert.equal(state.executionSupported, false);
      assert.equal(state.detection.consumerSignInEnabled, false);
      assert.equal(f.calls.length, 0);
      assert.equal(f.repo.chat(f.chatId).antigravitySessionId, null);
    } finally {
      f.close();
    }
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
  assert.equal(
    schemas['antigravity.executable'].safeParse({ action: 'choose', path: 'untrusted.exe' })
      .success,
    false,
  );
});

test('consumer authentication is rejected in main and an untagged legacy session is not rebound', async () => {
  const f = setup();
  try {
    await assert.rejects(
      f.service.authenticate(f.workspaceId, f.chatId, 'oauth-personal'),
      /Personal Google sign-in/,
    );
    f.service.select(f.chatId, 'antigravity');
    f.repo.saveSetting(`antigravity.session/${f.chatId}`, {
      workspaceId: f.workspaceId,
      directory: f.root,
      remoteId: 'legacy-native-id',
    });
    const state = await f.service.connect(f.workspaceId, f.chatId);
    assert.equal(state.phase, 'setup-required');
    assert.match(state.error, /different sign-in route/);
    assert.equal(f.calls.length, 0);
    assert.equal(f.repo.chat(f.chatId).antigravitySessionId, 'legacy-native-id');
  } finally {
    f.close();
  }
});

test('configured executable persists in native settings and invalid choices do not replace it', async () => {
  const f = setup();
  try {
    const file = path.join(f.root, process.platform === 'win32' ? 'agy.exe' : 'agy');
    writeFileSync(file, 'Synthetic path fixture; never executed');
    const detected = await f.service.setExecutable(file);
    assert.equal(detected.configuredPath, file);
    assert.equal(f.repo.setting('antigravity.executable', null), file);
    await assert.rejects(f.service.setExecutable(path.join(f.root, 'missing.exe')));
    assert.equal(f.repo.setting('antigravity.executable', null), file);
    await f.service.setExecutable(null);
    assert.equal(f.repo.setting('antigravity.executable', 'not-cleared'), null);
  } finally {
    f.close();
  }
});

test('resume restores selected model before dynamic thinking and fails closed on unavailable saved choices', async () => {
  const f = setup();
  try {
    f.service.select(f.chatId, 'antigravity');
    const first = await f.service.connect(f.workspaceId, f.chatId);
    await f.service.configure(f.workspaceId, f.chatId, { 'model-runtime': 'native-model-b' });
    await f.service.configure(f.workspaceId, f.chatId, { 'thinking-runtime': 'medium' });
    f.service.disconnect(f.chatId);
    const resumed = await f.service.connect(f.workspaceId, f.chatId);
    assert.equal(resumed.phase, 'connected');
    assert.equal(f.service.manualModel(f.workspaceId), 'native-model-b');
    assert.equal(resumed.sessionId, first.sessionId);
    assert.equal(
      resumed.options.find((o) => o.category === 'model')?.currentValue,
      'native-model-b',
    );
    assert.equal(
      resumed.options.find((o) => o.category === 'thought_level')?.currentValue,
      'medium',
    );
    const key = `antigravity.session/${f.chatId}`;
    const saved = f.repo.setting<any>(key, null);
    saved.values['model-runtime'] = 'no-longer-offered';
    f.repo.saveSetting(key, saved);
    f.service.disconnect(f.chatId);
    const failed = await f.service.connect(f.workspaceId, f.chatId);
    assert.equal(failed.phase, 'error');
    assert.match(failed.error, /No default was accepted/);
    assert.equal(f.repo.setting<any>(key, null).values['model-runtime'], 'no-longer-offered');
    assert.equal(f.repo.chat(f.chatId).antigravitySessionId, first.sessionId);
    assert.equal(failed.executionSupported, false);
  } finally {
    f.close();
  }
});

test('Settings inspection reads native metadata without rebinding a conversation', async () => {
  const f = setup();
  try {
    const before = f.repo.chat(f.chatId);
    const result = await f.service.inspect(f.workspaceId);
    assert.equal(result.authentication, 'acknowledged');
    assert.equal(result.protocolVersion, 1);
    assert.equal(result.options[0].currentValue, 'native-model');
    assert.equal(f.service.runtime(f.chatId), 'opencode');
    assert.deepEqual(f.repo.chat(f.chatId), before);
    assert.equal(result.executionSupported, false);
  } finally {
    f.close();
  }
});
