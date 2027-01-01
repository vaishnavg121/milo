import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { WorkspaceService } from '../../src/main/workspace';
import { AgentService } from '../../src/main/agentService';
import { ModelCatalogue, classifyProviderError } from '../../src/main/modelCatalogue';
import { OpenCodeConnection } from '../../src/main/opencodeConnection';
import { pluginRules, readableRules, sessionRules } from '../../src/main/agentPolicy';
import { schemas } from '../../src/shared/validation';
import { selectLiveModel } from '../support/liveSelection';
function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'milo041-unit-')),
    repo = new Repository(path.join(root, 'data.sqlite3')),
    work = new WorkspaceService(repo);
  const id = work.select(root).activeId!;
  const native = (id: string, variants: string[] = []) => ({
    id,
    modelID: id,
    providerID: 'nvidia',
    name: id,
    enabled: true,
    status: 'active',
    variants: variants.map((id) => ({ id })),
    capabilities: { tools: true, input: ['text'], output: ['text'] },
    cost: [{ input: 0, output: 0 }],
    headers: { apiKey: 'MUST_NOT_LEAK' },
  });
  let models: any[] = [
    native('a', ['low', 'high']),
    native('b'),
    { ...native('disabled'), enabled: false },
  ];
  let integrations: any[] = [
    {
      id: 'nvidia',
      name: 'NVIDIA',
      methods: [{ type: 'key' }],
      connections: [{ type: 'credential', id: 'cred-test', label: 'Work', method: 'key' }],
    },
    {
      id: 'oauth',
      name: 'OAuth',
      methods: [{ type: 'oauth', id: 'signin', label: 'Subscription sign-in' }],
      connections: [],
    },
    {
      id: 'env',
      name: 'Environment',
      methods: [{ type: 'env', names: ['TEST_KEY'] }],
      connections: [{ type: 'env', name: 'TEST_KEY' }],
    },
    { id: 'disabled', name: 'Disabled', methods: [{ type: 'key' }], connections: [] },
  ];
  const providers: any[] = [
    { id: 'nvidia', name: 'NVIDIA', integrationID: 'nvidia', activation: 'enabled' },
    { id: 'env', name: 'Environment', integrationID: 'env', activation: 'enabled' },
    { id: 'disabled', name: 'Disabled', activation: 'disabled' },
  ];
  const agents: any[] = [
    {
      id: 'build',
      name: 'Build',
      mode: 'primary',
      permissions: [{ action: 'shell', resource: 'dangerous', effect: 'deny' }],
    },
    {
      id: 'plan',
      name: 'Plan',
      mode: 'primary',
      permissions: [{ action: 'edit', resource: '*', effect: 'deny' }],
    },
    {
      id: 'custom',
      name: 'Custom',
      mode: 'all',
      model: { providerID: 'nvidia', id: 'a', variant: 'high' },
      permissions: [],
    },
    { id: 'sub', name: 'Subagent', mode: 'subagent', permissions: [] },
  ];
  const sessions = new Map<string, any>(),
    messages = new Map<string, any[]>(),
    calls: any[] = [],
    auth: any[] = [];
  let fault = '';
  let count = 0;
  const info = (s: any) => ({
    ...s,
    time: { created: 1000, updated: 2000 },
    tokens: { input: 1, output: 1, reasoning: 0, cache: { read: 0, write: 0 } },
    cost: 0,
  });
  const api: any = {
    permission: { list: async () => [], reply: async () => {} },
    location: { get: async () => ({}), reload: async () => {} },
    provider: { list: async () => ({ data: providers }) },
    model: { list: async () => ({ data: models }) },
    agent: { list: async () => ({ data: agents }) },
    integration: { list: async () => ({ data: integrations }) },
    config: {
      get: async () => {
        throw Error('RAW CONFIG MUST NOT BE READ');
      },
    },
    credential: {
      list: async () => {
        throw Error('RAW CREDENTIALS MUST NOT BE READ');
      },
    },
    session: {
      create: async (v: any) => {
        const s = { ...v, id: `remote-${++count}` };
        sessions.set(s.id, s);
        messages.set(s.id, []);
        calls.push(['create', v]);
        return info(s);
      },
      get: async ({ sessionID }: any) => info(sessions.get(sessionID)),
      update: async (v: any) => {
        calls.push(['permissions', v]);
      },
      switchAgent: async (v: any) => {
        sessions.get(v.sessionID).agent = v.agent;
        calls.push(['agent', v]);
      },
      switchModel: async (v: any) => {
        sessions.get(v.sessionID).model = v.model;
        calls.push(['model', v]);
      },
      active: async () => ({}),
      diff: async () => [],
      prompt: async (v: any) => {
        if (fault) throw Error(fault);
        const s = sessions.get(v.sessionID);
        messages.get(v.sessionID)!.push({
          id: `user-${messages.get(v.sessionID)!.length}`,
          type: 'user',
          text: v.text,
          time: { created: 1000 },
        });
        calls.push(['prompt', v]);
        return { id: messages.get(v.sessionID)!.at(-1).id };
      },
      interrupt: async () => ({ interrupted: true }),
      remove: async ({ sessionID }: any) => {
        sessions.delete(sessionID);
      },
    },
    message: {
      list: async ({ sessionID }: any) => ({
        data: [...(messages.get(sessionID) || [])].reverse(),
      }),
    },
    event: {
      subscribe: async function* ({ signal }: any) {
        await new Promise((r) => signal.addEventListener('abort', r, { once: true }));
      },
    },
  };
  class Connection extends OpenCodeConnection {
    online = false;
    override get connected() {
      return this.online;
    }
    override async connect() {
      this.online = true;
      this.installation = {
        installed: true,
        version: '2.0.32',
        compatible: true,
        executable: 'test-opencode.exe',
      };
      return api;
    }
    override async inspect() {
      return this.installation;
    }
    override async close() {
      this.online = false;
    }
  }
  const seed = {
    source: 'official fixture',
    retrievedAt: '2026-11-07',
    models: ['nvidia', 'oauth', 'env', 'disabled'].map((providerId) => ({
      providerId,
      providerName: providerId,
      id: 'broad',
      name: 'Broad model',
      inputCost: 1,
      outputCost: 2,
      tools: true,
      input: ['text'],
      output: ['text'],
    })),
  };
  const service = new AgentService(repo, work, new Connection(), seed, async (...args) => {
    auth.push(args);
  });
  return {
    root,
    repo,
    work,
    id,
    api,
    service,
    calls,
    auth,
    sessions,
    messages,
    seed,
    providers,
    agents,
    getModels: () => models,
    integrations: () => integrations,
    setIntegrations: (v: any[]) => {
      integrations = v;
    },
    setFault: (v: string) => {
      fault = v;
    },
    create: (variantId: string | null = 'low') =>
      service.create({
        workspaceId: id,
        projectId: null,
        providerId: 'nvidia',
        modelId: 'a',
        agentId: 'build',
        variantId,
        title: 'v041 test',
      }),
    close: async () => {
      await service.disconnect();
      repo.close();
      rmSync(root, { recursive: true, force: true });
    },
  };
}
test('readiness separates catalogues, API keys, OAuth, environment, disabled and inference facts', async () => {
  const f = fixture();
  try {
    const state = await f.service.connect(f.id);
    assert.equal(state.catalogue.agents.length, 3);
    assert.ok(
      state.catalogue.agents.some(
        (a) => a.id === 'custom' && a.modelOverride?.variantId === 'high',
      ),
    );
    assert.ok(!JSON.stringify(state).includes('MUST_NOT_LEAK'));
    const all = f.service.searchModels({
      workspaceId: f.id,
      query: '',
      providerId: '',
      filter: 'all',
      offset: 0,
    }).items;
    assert.equal(all.find((m) => m.providerId === 'oauth')?.readiness, 'AUTH_REQUIRED');
    assert.equal(all.find((m) => m.providerId === 'env')?.auth, 'configured');
    assert.equal(
      all.find((m) => m.id === 'disabled' && m.providerId === 'nvidia')?.readiness,
      'DISABLED',
    );
    const ready = f.service.searchModels({
      workspaceId: f.id,
      query: '',
      providerId: '',
      filter: 'ready',
      offset: 0,
    }).items;
    assert.ok(ready.every((m) => m.inProject && m.readiness === 'CONFIGURED'));
    const a = ready.find((m) => m.id === 'a')!;
    assert.deepEqual(a.variants, ['low', 'high']);
    assert.equal(ready.find((m) => m.id === 'b')?.variants.length, 0);
    assert.equal(a.verification, null);
    f.service.favorite(f.id, 'nvidia', 'a', true);
    assert.equal(
      f.service.searchModels({
        workspaceId: f.id,
        query: '',
        providerId: '',
        filter: 'favorites',
        offset: 0,
      }).total,
      1,
    );
  } finally {
    await f.close();
  }
});
test('real typed switching methods preserve remote ID and independently apply mode, model and variant', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.id);
    const s = await f.create();
    await assert.rejects(
      f.service.configure({
        workspaceId: f.id,
        id: s.id,
        providerId: 'nvidia',
        modelId: 'b',
        agentId: 'build',
        variantId: 'high',
      }),
      /Unsupported reasoning/,
    );
    const set = async (modelId: string, agentId: string, variantId: string | null) =>
      f.service.configure({
        workspaceId: f.id,
        id: s.id,
        providerId: 'nvidia',
        modelId,
        agentId,
        variantId,
      });
    await set('a', 'plan', 'low');
    assert.equal(f.sessions.get(s.remoteId).model.variant, 'low');
    await set('b', 'plan', null);
    assert.equal(f.sessions.get(s.remoteId).agent, 'plan');
    await set('a', 'custom', 'high');
    assert.equal(f.sessions.get(s.remoteId).model.variant, 'high');
    assert.equal(f.service.snapshot(f.id).selected?.remoteId, s.remoteId);
    assert.equal(f.calls.filter((c) => c[0] === 'create').length, 1);
    assert.ok(
      f.calls.some(
        (c) =>
          c[0] === 'permissions' &&
          c[1].permissions.some((r: any) => r.action === 'edit' && r.effect === 'deny'),
      ),
    );
    await f.service.disconnect();
    const resumed = await f.service.resume(f.id, s.id);
    assert.equal(resumed.selected?.variantId, 'high');
    assert.equal(resumed.selected?.agentId, 'custom');
    assert.equal(resumed.selected?.modelId, 'a');
  } finally {
    await f.close();
  }
});
test('responses retain actual provider/agent/model/variant attribution after later switches', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.id);
    const s = await f.create('low');
    await f.service.prompt(f.id, s.id, 'First run');
    f.messages.get(s.remoteId)!.push({
      id: 'assistant-first',
      type: 'assistant',
      agent: 'build',
      model: { providerID: 'nvidia', id: 'a', variant: 'low' },
      content: [{ type: 'text', text: 'First actual response' }],
      time: { created: 1100, completed: 1200 },
    });
    await f.service.reconcile(true);
    await f.service.configure({
      workspaceId: f.id,
      id: s.id,
      providerId: 'nvidia',
      modelId: 'a',
      agentId: 'plan',
      variantId: 'high',
    });
    const first = f.repo
      .chat(s.chatId)
      .messages.find((m) => m.content === 'First actual response')!;
    assert.equal(first.execution?.variantId, 'low');
    assert.equal(first.execution?.agentId, 'build');
    assert.equal(first.execution?.providerId, 'nvidia');
    assert.equal(first.execution?.source, 'provider');
    assert.equal(
      f.repo.chat(s.chatId).messages.find((m) => m.role === 'user')?.execution?.variantId,
      'low',
    );
  } finally {
    await f.close();
  }
});
test('native authentication launch, cancellation and refresh do not switch the original session', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.id);
    const s = await f.create();
    await f.service.authenticate(f.id, 'oauth', 'login');
    assert.equal(f.auth[0][2], 'oauth');
    assert.equal(f.sessions.get(s.remoteId).model.id, 'a');
    await f.service.refresh(f.id);
    assert.equal(f.sessions.get(s.remoteId).model.id, 'a');
    await assert.rejects(
      f.service.configure({
        workspaceId: f.id,
        id: s.id,
        providerId: 'oauth',
        modelId: 'broad',
        agentId: 'build',
        variantId: null,
      }),
      /unavailable/,
    );
    f.getModels().push({ ...f.getModels()[0], id: 'broad', providerID: 'oauth', variants: [] });
    f.setIntegrations(
      f.integrations().map((i) =>
        i.id === 'oauth'
          ? {
              ...i,
              connections: [
                {
                  type: 'credential',
                  id: 'oauth-profile-2',
                  label: 'Subscription',
                  method: 'oauth',
                },
              ],
            }
          : i,
      ),
    );
    f.providers.push({ id: 'oauth', name: 'OAuth', integrationID: 'oauth', activation: 'enabled' });
    await f.service.refresh(f.id);
    await f.service.configure({
      workspaceId: f.id,
      id: s.id,
      providerId: 'oauth',
      modelId: 'broad',
      agentId: 'build',
      variantId: null,
    });
    assert.equal(f.service.snapshot(f.id).selected?.providerId, 'oauth');
    assert.equal(f.service.snapshot(f.id).selected?.remoteId, s.remoteId);
  } finally {
    await f.close();
  }
});
test('TLS with valid configured authentication remains a connection error; tests require explicit usage acknowledgement', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.id);
    f.setFault('SELF_SIGNED_CERT_IN_CHAIN');
    const result = await f.service.testConnection({
      workspaceId: f.id,
      providerId: 'nvidia',
      modelId: 'a',
      variantId: 'high',
      acknowledgeUsage: true,
    });
    assert.equal(result.kind, 'tls');
    assert.equal(result.state, 'CONNECTION_ERROR');
    assert.equal(
      f.service
        .searchModels({
          workspaceId: f.id,
          query: 'a',
          providerId: 'nvidia',
          filter: 'all',
          offset: 0,
        })
        .items.find((m) => m.id === 'a')?.auth,
      'configured',
    );
    assert.equal(f.calls[0][1].permissions[0].effect, 'deny');
    assert.equal(f.sessions.size, 0);
    assert.equal(
      schemas['agent.test'].safeParse({
        workspaceId: f.id,
        providerId: 'nvidia',
        modelId: 'a',
        variantId: null,
      }).success,
      false,
    );
    for (const [text, kind] of [
      ['invalid API key', 'credentials'],
      ['insufficient balance', 'quota'],
      ['Model unavailable', 'model'],
      ['ECONNREFUSED', 'network'],
    ] as const)
      assert.equal(classifyProviderError(text).kind, kind);
  } finally {
    await f.close();
  }
});

test('successful inference is recorded separately from auth, retains last verified time and invalidates current readiness after profile changes', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.id);
    const original = f.api.session.prompt;
    f.api.session.prompt = async (v: any) => {
      const result = await original(v);
      const s = f.sessions.get(v.sessionID);
      f.messages.get(v.sessionID)!.push({
        id: 'verified',
        type: 'assistant',
        agent: s.agent,
        model: s.model,
        content: [{ type: 'text', text: 'OK' }],
        time: { created: 2000, completed: 3000 },
      });
      return result;
    };
    const result = await f.service.testConnection({
      workspaceId: f.id,
      providerId: 'nvidia',
      modelId: 'a',
      variantId: 'high',
      acknowledgeUsage: true,
    });
    assert.equal(result.state, 'VERIFIED');
    assert.equal(result.lastVerifiedAt, result.at);
    f.service.modelCatalogue.saveVerification(f.id, 'nvidia', 'a', {
      state: 'CONNECTION_ERROR',
      kind: 'tls',
      at: '2026-11-07T00:00:00Z',
      variantId: 'high',
      error: 'TLS',
    });
    assert.equal(
      f.service.modelCatalogue.verification(f.id, 'nvidia', 'a')?.lastVerifiedAt,
      result.at,
    );
    // A used-up limit comes back by itself: the model can still be chosen. One that is gone cannot.
    const ready = (kind: 'quota' | 'model') => {
      f.service.modelCatalogue.saveVerification(f.id, 'nvidia', 'a', { state: 'UNAVAILABLE', kind, at: '2026-11-07T00:00:00Z', variantId: null, error: kind });
      return f.service.modelCatalogue.get('nvidia', 'a')?.readiness;
    };
    assert.deepEqual([ready('model'), ready('quota')], ['UNAVAILABLE', 'CONFIGURED']);
    f.setIntegrations(
      f.integrations().map((i) =>
        i.id === 'nvidia'
          ? {
              ...i,
              connections: [
                { type: 'credential', id: 'new-profile', label: 'Other account', method: 'key' },
              ],
            }
          : i,
      ),
    );
    await f.service.refresh(f.id);
    assert.equal(
      f.service
        .searchModels({
          workspaceId: f.id,
          query: 'a',
          providerId: 'nvidia',
          filter: 'all',
          offset: 0,
        })
        .items.find((m) => m.id === 'a')?.readiness,
      'CONFIGURED',
    );
  } finally {
    await f.close();
  }
});
test('ordered native grants remain approval requests and Plan does not acquire a blanket shell ban', () => {
  const rules = sessionRules([
    { action: 'shell', resource: '*', effect: 'deny' },
    { action: 'shell', resource: 'git status', effect: 'allow' },
  ]);
  const effective = rules
    .filter(
      (r) =>
        (r.action === 'shell' || r.action === '*') &&
        (r.resource === '*' || r.resource === 'git status'),
    )
    .at(-1);
  assert.equal(effective?.effect, 'ask');
  assert.ok(rules.every((r) => r.effect !== 'allow'));
  assert.equal(rules.at(-1)?.effect, 'deny');
});
test('official broader catalogue refresh is bounded, credential-free and retains the previous snapshot on failure', async () => {
  const f = fixture();
  try {
    const cat = new ModelCatalogue(f.repo, f.seed);
    let called = '';
    await cat.refreshOfficial(async (url, init) => {
      called = String(url);
      assert.equal(init?.redirect, 'error');
      return new Response(
        JSON.stringify({
          oauth: {
            id: 'oauth',
            name: 'OAuth',
            headers: { secret: 'NO_LEAK' },
            models: {
              new: {
                id: 'new',
                name: 'New',
                headers: { Authorization: 'NO_LEAK' },
                cost: { input: 1, output: 2 },
                modalities: { input: ['text'], output: ['text'] },
                tool_call: true,
              },
            },
          },
        }),
      );
    });
    assert.equal(called, 'https://models.dev/api.json');
    assert.ok(
      !JSON.stringify(f.repo.setting('agent.publicCatalogueCache', {})).includes('NO_LEAK'),
    );
    const before = f.repo.setting('agent.publicCatalogueCache', {});
    await assert.rejects(cat.refreshOfficial(async () => new Response('invalid json')));
    assert.deepEqual(f.repo.setting('agent.publicCatalogueCache', {}), before);
  } finally {
    await f.close();
  }
});

test('stale visible configuration and moved remote sessions cannot submit or approve', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.id);
    const selected = await f.create();
    const remote = f.sessions.get(selected.remoteId);
    remote.model.variant = 'high';
    await assert.rejects(
      () =>
        f.service.prompt(f.id, selected.id, 'must not send', {
          providerId: 'nvidia',
          modelId: 'a',
          agentId: 'build',
          variantId: 'low',
        }),
      /configuration changed/,
    );
    assert.equal(f.calls.filter((c) => c[0] === 'prompt').length, 0);
    remote.location = { directory: path.join(f.root, 'elsewhere') };
    await assert.rejects(
      () => f.service.prompt(f.id, selected.id, 'must not send'),
      /outside its original workspace/,
    );
    await assert.rejects(
      () =>
        f.service.configure({
          workspaceId: f.id,
          id: selected.id,
          providerId: 'nvidia',
          modelId: 'a',
          agentId: 'plan',
          variantId: 'high',
        }),
      /outside its original workspace/,
    );
    assert.equal(f.calls.filter((c) => c[0] === 'agent').length, 0);
    assert.equal(f.calls.filter((c) => c[0] === 'prompt').length, 0);
  } finally {
    await f.close();
  }
});

test('substituted backend model is rejected before any connection-test inference', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.id);
    const create = f.api.session.create;
    f.api.session.create = async (v: any) => {
      const result = await create(v);
      f.sessions.get(result.id).model.id = 'unexpected-paid-model';
      return result;
    };
    await assert.rejects(() => f.create(), /no replacement model was selected/);
    assert.equal(f.sessions.size, 0);
    assert.equal(f.calls.filter((c) => c[0] === 'prompt').length, 0);
  } finally {
    await f.close();
  }
});

test('TLS cause codes and quota errors remain distinct from credential rejection', () => {
  assert.equal(
    classifyProviderError(
      new Error('fetch failed', { cause: { code: 'SELF_SIGNED_CERT_IN_CHAIN' } }),
    ).kind,
    'tls',
  );
  assert.equal(
    classifyProviderError('Authentication accepted but insufficient billing quota').kind,
    'quota',
  );
  assert.equal(
    classifyProviderError('network timeout; authentication status unknown').kind,
    'network',
  );
  assert.equal(classifyProviderError('401 invalid API key').kind, 'credentials');
});

test('connection-test cancellation before submission preserves the original session and verification', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.id);
    const selected = await f.create();
    const pending = f.service.testConnection({
      workspaceId: f.id,
      providerId: 'nvidia',
      modelId: 'a',
      variantId: 'high',
      acknowledgeUsage: true,
    });
    assert.equal(f.service.cancelConnectionTest(f.id), true);
    const result = await pending;
    assert.equal(result.kind, 'cancelled');
    assert.equal(f.calls.filter((c) => c[0] === 'prompt').length, 0);
    assert.equal(f.service.snapshot(f.id).selected?.remoteId, selected.remoteId);
    assert.equal(
      f.service.snapshot(f.id).catalogue.models.find((m) => m.id === 'a')?.verification,
      null,
    );
    assert.equal(f.sessions.size, 1);
  } finally {
    await f.close();
  }
});

test('requested Configure & Select refresh crosses strict IPC without accepting URLs or credentials', () => {
  const workspaceId = '11111111-1111-4111-a111-111111111111';
  assert.equal(
    schemas['agent.refresh'].safeParse({
      workspaceId,
      requested: { providerId: 'oauth', modelId: 'requested-model' },
    }).success,
    true,
  );
  assert.equal(
    schemas['agent.refresh'].safeParse({
      workspaceId,
      requested: { providerId: 'oauth', modelId: 'requested-model', apiKey: 'forbidden' },
    }).success,
    false,
  );
  assert.equal(
    schemas['agent.refresh'].safeParse({ workspaceId, url: 'http://other-service' }).success,
    false,
  );
});

test('full public audit covers every discoverable model and refuses paid or unknown-price batches', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.id);
    const audit = f.service.audit(f.id);
    assert.ok(audit.models.length > 3);
    assert.ok(audit.models.every((m) => m.id && m.providerId && Array.isArray(m.variants)));
    assert.equal(JSON.stringify(audit).includes('MUST_NOT_LEAK'), false);
    await assert.rejects(
      () =>
        f.service.verifyBatch({
          workspaceId: f.id,
          models: [{ providerId: 'oauth', modelId: 'broad' }],
          timeoutMs: 1000,
          budgetMs: 1000,
          acknowledgeUsage: true,
        }),
      /zero input/,
    );
    assert.equal(f.calls.filter((c) => c[0] === 'prompt').length, 0);
  } finally {
    await f.close();
  }
});

test('Chat and Work are backend permission modes independent of primary agent and remote identity', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.id);
    const selected = await f.create();
    await f.service.interfaceMode(f.id, selected.id, 'chat');
    assert.deepEqual(
      f.calls
        .filter((c) => c[0] === 'permissions')
        .at(-1)[1]
        .permissions.at(-1),
      { action: '*', resource: '*', effect: 'deny' },
    );
    await f.service.prompt(f.id, selected.id, 'Explain only');
    assert.equal(
      f.calls
        .filter((c) => c[0] === 'permissions')
        .at(-1)[1]
        .permissions.at(-1).effect,
      'deny',
    );
    await f.service.interfaceMode(f.id, selected.id, 'work');
    assert.equal(f.service.snapshot(f.id).selected?.remoteId, selected.remoteId);
    assert.equal(f.service.snapshot(f.id).selected?.agentId, 'build');
  } finally {
    await f.close();
  }
});

test('authorized zero-price audit batches run sequentially and record successful attribution/latency', async () => {
  const f = fixture();
  let active = 0,
    max = 0;
  try {
    await f.service.connect(f.id);
    const original = f.api.session.prompt;
    f.api.session.prompt = async (v: any) => {
      active++;
      max = Math.max(max, active);
      const response = await original(v);
      await new Promise((r) => setTimeout(r, 5));
      const session = f.sessions.get(v.sessionID);
      f.messages.get(v.sessionID)!.push({
        id: 'assistant-' + v.sessionID,
        type: 'assistant',
        agent: session.agent,
        model: session.model,
        time: { created: Date.now(), completed: Date.now() },
        content: [{ type: 'text', text: 'OK' }],
        tokens: { input: 1, output: 1, reasoning: 0 },
        cost: 0,
      });
      active--;
      return response;
    };
    const result = await f.service.verifyBatch({
      workspaceId: f.id,
      models: [
        { providerId: 'nvidia', modelId: 'a' },
        { providerId: 'nvidia', modelId: 'b' },
      ],
      timeoutMs: 1000,
      budgetMs: 3000,
      acknowledgeUsage: true,
    });
    assert.equal(max, 1);
    assert.equal(result.length, 2);
    assert.ok(
      result.every(
        (r) => r.state === 'VERIFIED' && r.completionMs !== null && r.firstResponseMs !== null,
      ),
    );
    await assert.rejects(
      () =>
        f.service.verifyBatch({
          workspaceId: f.id,
          models: [
            { providerId: 'nvidia', modelId: 'a' },
            { providerId: 'nvidia', modelId: 'a' },
          ],
          timeoutMs: 1000,
          budgetMs: 3000,
          acknowledgeUsage: true,
        }),
      /Duplicate/,
    );
  } finally {
    await f.close();
  }
});

test('connecting an empty chat preserves identity, project and draft and rejects existing notes before remote creation', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.id);
    const project = f.repo.createProject('Existing project', '', null),
      chat = f.repo.createChat('Existing draft', project.id);
    f.repo.saveSetting(`chat.draft/${chat.id}`, 'Keep this draft');
    const input = {
      workspaceId: f.id,
      projectId: null,
      providerId: 'nvidia',
      modelId: 'a',
      agentId: 'build',
      variantId: 'low',
      title: 'Connected draft',
      interfaceMode: 'chat' as const,
      chatId: chat.id,
    };
    const session = await f.service.create(input);
    assert.equal(session.chatId, chat.id);
    assert.equal(session.projectId, project.id);
    assert.equal(f.repo.chat(chat.id).chat.projectId, project.id);
    assert.equal(f.repo.chat(chat.id).draft, 'Keep this draft');
    assert.equal(f.calls.filter((c) => c[0] === 'create').length, 1);
    const local = f.repo.createChat();
    f.repo.saveMessage(local.id, 'Preserve existing notes');
    await assert.rejects(
      () => f.service.create({ ...input, chatId: local.id }),
      /empty conversation/,
    );
    assert.equal(f.calls.filter((c) => c[0] === 'create').length, 1);
  } finally {
    await f.close();
  }
});

test('completed ordinary run failures update public model health without changing authentication or replaying prompts', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.id);
    const session = await f.create();
    const original = f.api.session.get,
      when = Date.now();
    f.api.session.get = async (v: any) => ({
      ...(await original(v)),
      outcome: 'failed',
      time: { created: when - 10, updated: when },
    });
    f.messages.get(session.remoteId)!.push({
      id: 'failed-assistant',
      type: 'assistant',
      agent: 'build',
      model: { providerID: 'nvidia', id: 'a', variant: 'low' },
      time: { created: when - 10, completed: when },
      content: [],
      error: { type: 'provider.transport', message: 'ECONNRESET' },
    });
    await f.service.reconcile(true);
    const model = f.service.snapshot(f.id).catalogue.models.find((m) => m.id === 'a')!;
    assert.equal(model.readiness, 'CONNECTION_ERROR');
    assert.equal(model.verification?.kind, 'network');
    assert.equal(model.auth, 'configured');
    assert.equal(f.calls.filter((c) => c[0] === 'prompt').length, 0);
    const at = model.verification?.at;
    await f.service.reconcile(true);
    assert.equal(
      f.service.snapshot(f.id).catalogue.models.find((m) => m.id === 'a')?.verification?.at,
      at,
    );
  } finally {
    await f.close();
  }
});

test('a sign of life is not waited for when nobody is there, such as a local program that is off', async () => {
  const f = fixture();
  try {
    f.api.event.subscribe = async function* ({ signal }: any) {
      for (const told = new Set<string>(); !signal.aborted; await new Promise((r) => setTimeout(r, 20)))
        for (const s of f.sessions.values())
          if (!told.has(s.id) && told.add(s.id)) yield { id: `evt-${s.id}`, type: 'session.retry.scheduled', data: { sessionID: s.id, error: { type: 'provider.transport', message: 'ConnectionRefused: Unable to connect. Is the computer able to access the url?' } } };
    };
    await f.service.connect(f.id);
    const began = Date.now();
    const refused: string[] = [];
    assert.equal((await f.service.answering(f.id, [{ providerId: 'nvidia', id: 'a' }], 20_000, (m) => refused.push(m))).size, 0);
    assert.ok(Date.now() - began < 5000, 'OpenCode itself tries for more than a minute');
    assert.deepEqual(refused, [], 'that is no limit');
  } finally {
    await f.close();
  }
});

test('connection verification waits for native retry recovery without replaying the prompt', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.id);
    f.api.event.subscribe = async function* ({ signal }: any) {
      const session = [...f.sessions.values()].at(-1)!;
      yield {
        type: 'session.retry.scheduled',
        data: { sessionID: session.id, error: { message: 'Transient provider transport error' } },
      };
      await new Promise((r) => setTimeout(r, 30));
      if (!signal.aborted)
        f.messages.get(session.id)!.push({
          id: 'recovered-assistant',
          type: 'assistant',
          agent: session.agent,
          model: session.model,
          time: { created: Date.now(), completed: Date.now() },
          content: [{ type: 'text', text: 'OK' }],
        });
      if (!signal.aborted)
        await new Promise((r) => signal.addEventListener('abort', r, { once: true }));
    };
    const result = await f.service.testConnection({
      workspaceId: f.id,
      providerId: 'nvidia',
      modelId: 'a',
      variantId: null,
      acknowledgeUsage: true,
      timeoutMs: 1500,
    });
    assert.equal(result.state, 'VERIFIED');
    assert.equal(result.retryCount, 1);
    assert.equal(f.calls.filter((c) => c[0] === 'prompt').length, 1);
  } finally {
    await f.close();
  }
});

test('live baseline selection requires the approved identity and refuses catalogue-order, paid and unknown fallbacks', async () => {
  const f = fixture();
  try {
    const state = await f.service.connect(f.id),
      models = state.catalogue.models;
    assert.throws(() => selectLiveModel(models, undefined), /MILO_LIVE_MODEL/);
    const choice = selectLiveModel(models, 'nvidia/b');
    assert.equal(choice.model.id, 'b');
    assert.equal(choice.variantId, null);
    assert.equal(selectLiveModel(models, 'nvidia/a#high').variantId, 'high');
    assert.throws(() => selectLiveModel(models, 'nvidia/absent'), /exact approved/);
    assert.throws(() => selectLiveModel(models, 'nvidia/disabled'), /configured and enabled/);
    assert.throws(() => selectLiveModel(models, 'nvidia/a#invented'), /Unsupported/);
    assert.throws(() => selectLiveModel(models, 'google/b'), /authorized NVIDIA/);
    for (const price of [null, 1]) {
      const changed = models.map((m) => (m.id === 'b' ? { ...m, inputCost: price } : m));
      assert.throws(() => selectLiveModel(changed, 'nvidia/b'), /paid or unknown/);
    }
    assert.equal(f.calls.filter((c) => c[0] === 'prompt').length, 0);
  } finally {
    await f.close();
  }
});

test('connection-test deadline reports an observation budget without inventing a provider failure', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.id);
    const result = await f.service.testConnection({
      workspaceId: f.id,
      providerId: 'nvidia',
      modelId: 'b',
      variantId: null,
      acknowledgeUsage: true,
      timeoutMs: 1000,
    });
    assert.equal(result.state, 'CONNECTION_ERROR');
    assert.equal(result.diagnostic, 'request_timeout');
    assert.match(result.error, /budget elapsed.*outcome was not established/);
    assert.equal(f.calls.filter((c) => c[0] === 'prompt').length, 1);
    assert.equal(f.sessions.size, 0);
    assert.equal(
      f.service.snapshot(f.id).catalogue.models.find((m) => m.id === 'b')?.auth,
      'configured',
    );
  } finally {
    await f.close();
  }
});

test('picker sign-in: an API key goes to OpenCode’s own store; browser sign-in starts, polls and completes; nothing is kept by Milo', async () => {
  const f = fixture();
  try {
    await f.service.connect(f.id);
    const keys: any[] = [];
    const attempts: any[] = [];
    let status = 'pending';
    f.api.integration = {
      ...f.api.integration,
      connect: { key: async (input: any) => void keys.push(input) },
      oauth: {
        connect: async (input: any) => (attempts.push(['connect', input]), { data: { attemptID: 'att-1', url: 'https://auth.example.invalid/start', instructions: 'Approve in the browser.', mode: 'auto', time: { created: 0, expires: 1 } } }),
        status: async () => ({ data: { status, time: { created: 0, expires: 1 } } }),
        complete: async (input: any) => void attempts.push(['complete', input]),
        cancel: async (input: any) => void attempts.push(['cancel', input]),
      },
    };
    // API key: handed to OpenCode for its integration, then the catalogue is refreshed.
    await f.service.connectKey(f.id, 'nvidia', 'test-key-not-real-000');
    assert.equal(keys.length, 1);
    assert.equal(keys[0].integrationID, 'nvidia');
    assert.equal(keys[0].key, 'test-key-not-real-000');
    assert.ok(!f.repo.db.prepare("SELECT value FROM settings").all().some((r: any) => String(r.value).includes('test-key-not-real-000')), 'Milo stores no key');
    await assert.rejects(f.service.connectKey(f.id, 'env', 'x'.repeat(10)), /does not take an API key|offers no sign-in/);
    // Browser sign-in: only https addresses are opened.
    f.providers.push({ id: 'oauth', name: 'OAuth', integrationID: 'oauth', activation: 'enabled' });
    await f.service.refresh(f.id);
    const opened: string[] = [];
    const started = await f.service.oauth({ workspaceId: f.id, providerId: 'oauth', action: 'start', methodId: 'signin' }, async (u) => void opened.push(u));
    assert.deepEqual(opened, ['https://auth.example.invalid/start']);
    assert.equal(started.mode, 'auto');
    assert.equal((await f.service.oauth({ workspaceId: f.id, providerId: 'oauth', action: 'status', attemptId: 'att-1' }, async () => {})).status, 'pending');
    status = 'complete';
    assert.equal((await f.service.oauth({ workspaceId: f.id, providerId: 'oauth', action: 'status', attemptId: 'att-1' }, async () => {})).status, 'complete');
    await assert.rejects(f.service.oauth({ workspaceId: f.id, providerId: 'oauth', action: 'status', attemptId: 'att-1' }, async () => {}), /not active any more/, 'a finished attempt cannot be reused');
    await assert.rejects(f.service.oauth({ workspaceId: f.id, providerId: 'oauth', action: 'start', methodId: 'nope' }, async () => {}), /no such sign-in method/);
    // A non-https address is never opened.
    f.api.integration.oauth.connect = async () => ({ data: { attemptID: 'att-2', url: 'file:///C:/evil', instructions: '', mode: 'auto', time: { created: 0, expires: 1 } } });
    await assert.rejects(f.service.oauth({ workspaceId: f.id, providerId: 'oauth', action: 'start', methodId: 'signin' }, async (u) => void opened.push(u)), /not https/);
    assert.equal(opened.length, 1);
  } finally {
    await f.close();
  }
});

test('installation state: "not checked yet" is never reported as "not installed" (the Settings-redirect root cause)', async () => {
  const { AgentService } = await import('../../src/main/agentService');
  const { OpenCodeConnection } = await import('../../src/main/opencodeConnection');
  const make = (installed: boolean) => {
    const root = mkdtempSync(path.join(tmpdir(), 'milo-install-'));
    const repo = new Repository(path.join(root, 'data.sqlite3'));
    const work = new WorkspaceService(repo);
    const id = work.select(root).activeId!;
    let calls = 0;
    const connection = new OpenCodeConnection(async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 20));
      return installed ? { installed: true, version: '2.0.32', compatible: true, executable: 'opencode.exe' } : { installed: false, version: '', compatible: false };
    });
    const service = new AgentService(repo, work, connection as never, { providers: [], models: [] } as never, async () => {});
    return { service, id, calls: () => calls, close: () => (repo.close(), rmSync(root, { recursive: true, force: true })) };
  };
  const present = make(true);
  try {
    assert.equal(present.service.snapshot(present.id).installed, null, 'unknown before the first check');
    present.service.snapshot(present.id);
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(present.calls(), 1, 'one background check, shared');
    assert.equal(present.service.snapshot(present.id).installed, true);
  } finally {
    present.close();
  }
  const absent = make(false);
  try {
    assert.equal(absent.service.snapshot(absent.id).installed, null);
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(absent.service.snapshot(absent.id).installed, false, 'false only after a real check');
  } finally {
    absent.close();
  }
});

test('plugin rules offer only this conversation’s tools, and records are readable without opening their folder', () => {
  const offered = [{ server: 'milo-notes', readOnly: null, disabled: ['write_note'] }];
  assert.deepEqual(pluginRules(offered, 'work'), [
    { action: 'milo-notes_*', resource: '*', effect: 'ask' },
    { action: 'milo-notes_write_note', resource: '*', effect: 'deny' },
  ]);
  assert.deepEqual(pluginRules([{ server: 'milo-notes', readOnly: ['add'], disabled: [] }], 'chat'), [{ action: 'milo-notes_add', resource: '*', effect: 'allow' }]);
  assert.deepEqual(pluginRules([{ server: 'milo-notes', readOnly: null, disabled: [] }], 'chat'), [], 'Chat mode never offers unconfirmed tools');
  const rules = readableRules(['C:\\Users\\me\\records\\chat\\for-opencode.md']);
  assert.ok(rules.some((r) => r.action === 'read' && r.resource === 'C:/Users/me/records/chat/for-opencode.md'));
  assert.ok(rules.some((r) => r.action === 'external_directory' && r.resource === 'C:/Users/me/records/chat/*'));
  assert.ok(rules.filter((r) => r.action === 'read').every((r) => !r.resource.includes('*')));
});

test('an answer that ends while Milo reads the conversation is not lost', async () => {
  const f = await fixture();
  try {
    await f.service.connect(f.id);
    const session = await f.create();
    const remote = [...f.sessions.keys()][0];
    let works = true;
    f.api.session.active = async () => (works ? { [remote]: {} } : {});
    await f.service.prompt(f.id, session.id, 'Plan it.');
    await f.service.reconcile(true);
    assert.equal(f.service.snapshot(f.id).selected?.state, 'running');
    const said = { id: 'answer', type: 'assistant', agent: 'build', model: { providerID: 'nvidia', id: 'a' }, content: [] as object[], time: { created: 2000 } as object };
    f.messages.get(remote)!.push(said);
    // The messages were read already when its text is stored and it ends.
    f.api.session.active = async () => {
      if (works) f.messages.set(remote, f.messages.get(remote)!.map((m) => (m === said ? { ...said, content: [{ type: 'text', text: 'THE PLAN' }], time: { created: 2000, completed: 3000 } } : m)));
      works = false;
      return {};
    };
    await f.service.reconcile(true);
    const s = f.service.snapshot(f.id);
    assert.deepEqual([s.selected?.state, s.messages.at(-1)?.content], ['idle', 'THE PLAN']);
  } finally {
    await f.close();
  }
});

test('a service that may learn gets none of Milo’s notes, and no conversation that already holds them', async () => {
  const f = await fixture();
  try {
    await f.service.connect(f.id);
    const session = await f.create();
    const chatId = f.repo.db.prepare('SELECT chatId FROM agent_sessions').get()!.chatId as string;
    const asked: boolean[] = [];
    (f.service as any).remind = async (_c: string, _w: string, _q: string | null, _t: string, learns: boolean) => (asked.push(learns), null);
    f.repo.saveSetting(`chat.readableFiles/${chatId}`, ['C:\\r\\memory.md', 'C:\\r\\context.md']);
    // NVIDIA's free models may learn.
    await f.service.prompt(f.id, session.id, 'Hello');
    assert.deepEqual(asked, [true]);
    const rules = JSON.stringify(f.calls.filter((c) => c[0] === 'permissions').at(-1));
    assert.ok(rules.includes('context.md') && !rules.includes('memory.md'), rules);
    await f.service.stop?.(f.id, session.id).catch(() => {});
    (f.service as any).selected.state = 'idle';
    f.repo.saveSetting(`chat.notesIn/${chatId}`, true);
    const before = f.calls.filter((c) => c[0] === 'prompt').length;
    await assert.rejects(() => f.service.prompt(f.id, session.id, 'And now?'), /already holds Milo’s notes.*Nothing was sent/);
    f.repo.saveSetting(`chat.notesIn/${chatId}`, false);
    // A chat that goes on from a shared one holds other people's words.
    f.repo.saveSetting(`chat.fromShare/${chatId}`, true);
    await assert.rejects(() => f.service.prompt(f.id, session.id, 'And now?'), /shared with other people.*Nothing was sent/);
    assert.equal(f.calls.filter((c) => c[0] === 'prompt').length, before);
  } finally {
    await f.close();
  }
});
