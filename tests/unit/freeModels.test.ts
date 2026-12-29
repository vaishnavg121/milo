import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { freeModels } from '../../src/main/autoOpenCode';
import { localModels } from '../../src/main/localModels';
import { graphicsMemory, LocalSetup } from '../../src/main/localSetup';
import { freeKind, localPicks } from '../../src/shared/freeSources';
import { ModelCatalogue } from '../../src/main/modelCatalogue';
import { fakeOllama } from '../support/fakeOllama';

const model = (providerId: string, id: string, extra = {}) => ({ id, name: id, providerId, inProject: true, connected: true, inputCost: 1, outputCost: 1, readiness: 'CONFIGURED', capabilities: { tools: true, input: ['text'], output: ['text'] }, favorite: false, recentAt: null, contextLimit: 100_000, ...extra }) as never;
const free = { inputCost: 0, outputCost: 0 };

test('a service whose key could cost money counts as free only after the user said so', () => {
  const models = [model('google', 'gemini'), model('groq', 'gpt-oss'), model('mistral', 'large'), model('groq', 'env-only', { connected: null })];
  const ids = (plans: string[]) => freeModels(models, plans).map((m) => m.id);
  assert.deepEqual(ids([]), []);
  assert.deepEqual(ids(['groq']), ['gpt-oss']);
  // Milo knows no free plan of this service, whatever was saved.
  assert.deepEqual(ids(['mistral']), []);
});

test('only a few models are tried where a free plan counts requests, and two on this computer', () => {
  const many = (provider: string, extra: object) => Array.from({ length: 6 }, (_, i) => model(provider, `${provider}-${i}:free`, extra));
  const local = { connected: null, inputCost: null, outputCost: null, local: true };
  const ids = freeModels([...many('openrouter', free), ...many('nvidia', free), ...many('ollama', local), model('ollama', 'liked', { ...local, favorite: true })]).map((m) => m.id);
  const count = (p: string) => ids.filter((x) => x.startsWith(p)).length;
  assert.deepEqual([count('openrouter'), count('nvidia'), count('ollama')], [3, 6, 1]);
  assert.ok(ids.includes('liked'));
});

test('a used-up limit does not hide a model for good, and a private project’s few places go to models that it may use', () => {
  const gone = (kind: string) => ({ ...free, readiness: 'UNAVAILABLE', verification: { kind } });
  assert.deepEqual(freeModels([model('nvidia', 'limited', gone('quota')), model('nvidia', 'broken', gone('unavailable'))]).map((m) => m.id), ['limited']);
  // OpenRouter gets three places. The ones that a project may not use must not take them.
  const all = ['a', 'b', 'c', 'd', 'e'].map((id) => model('openrouter', `${id}:free`, { ...free, favorite: id < 'd' }));
  assert.deepEqual(freeModels(all, [], (id) => /[de]:free$/.test(id)).map((m) => m.id), ['d:free', 'e:free']);
});

test('Milo knows a local model from one that runs in a cloud or behind another server', () => {
  const store = new Map<string, unknown>();
  const repo = { setting: (k: string, d: unknown) => store.get(k) ?? d, saveSetting: (k: string, v: unknown) => void store.set(k, v) };
  const catalogue = new ModelCatalogue(repo as never, { source: '', retrievedAt: '', models: [] });
  const native = (providerID: string, id: string, baseURL: string) => ({ id, modelID: id, providerID, name: id, settings: { baseURL }, capabilities: { tools: true, input: ['text'], output: ['text'] }, variants: [], cost: [], status: 'active', enabled: true, limit: { context: 9, output: 9 } });
  const built = catalogue.build('w', ['ollama', 'lmstudio', 'proxy'].map((id) => ({ id, name: id, activation: 'enabled' })) as never, [
    native('ollama', 'qwen3.5:9b', 'http://127.0.0.1:11434/v1'), native('ollama', 'gpt-oss:120b-cloud', 'http://127.0.0.1:11434/v1'), native('ollama', 'far', 'http://10.0.0.5:11434/v1'),
    native('lmstudio', 'gemma', 'http://localhost:1234/v1'), native('proxy', 'paid', 'http://127.0.0.1:4000/v1'),
  ] as never, [], []);
  assert.deepEqual(built.models.filter((m) => m.local).map((m) => m.id).sort(), ['gemma', 'qwen3.5:9b']);
});

test('local programs tell their models, tools and real context; one that is not there is no error', async () => {
  const ollama = await fakeOllama([{ id: 'qwen3.5:9b' }, { id: 'old:7b', tools: false }, { id: 'embed', chat: false }, { id: 'big:120b-cloud' }], { context: 4096 });
  const studio = http.createServer((_, res) => void res.end(JSON.stringify({ models: [
    { type: 'llm', key: 'gemma', display_name: 'Gemma 4', loaded_instances: [{ config: { context_length: 32_000 } }], max_context_length: 128_000, capabilities: { trained_for_tool_use: true } }, { type: 'embedding', key: 'e' },
  ] })));
  await new Promise<void>((r) => studio.listen(0, '127.0.0.1', r));
  const lmstudio = `http://127.0.0.1:${(studio.address() as { port: number }).port}`;
  try {
    let [a, b] = await localModels({ ollama: ollama.origin, lmstudio });
    assert.deepEqual(a, { id: 'ollama', running: true, models: [{ id: 'qwen3.5:9b', name: 'qwen3.5:9b', tools: true, context: null, room: 32_000 }, { id: 'old:7b', name: 'old:7b', tools: false, context: null }] });
    assert.deepEqual(b.models, [{ id: 'gemma', name: 'Gemma 4', tools: true, context: 32_000 }]);
    await fetch(`${ollama.origin}/v1/chat/completions`, { method: 'POST', body: JSON.stringify({ model: 'qwen3.5:9b', messages: [] }) }).then((r) => r.text());
    [a, b] = await localModels({ ollama: ollama.origin, lmstudio: 'http://127.0.0.1:9' }, () => false);
    assert.equal(a.models[0].context, 4096);
    assert.deepEqual(b, { id: 'lmstudio', running: false, models: [] });
    // Installed, but closed or with its server off.
    assert.equal((await localModels({ ollama: ollama.origin, lmstudio: 'http://127.0.0.1:9' }, () => true))[1].why, 'off');
  } finally {
    await ollama.close();
    studio.close();
  }
});

test('a price of 0 is trusted only where it means free', () => {
  const kind = (provider: string, id: string, extra = {}) => freeKind(model(provider, id, { ...free, ...extra }) as never, []);
  assert.deepEqual([kind('nvidia', 'nemotron'), kind('zai', 'glm-4.7-flash'), kind('kilo', 'x/y:free'), kind('openrouter', 'openrouter/free'), kind('opencode', 'big-pickle')], Array(5).fill('free'));
  // A subscription, a router that passes on to paid models, and a server the user set up without prices.
  assert.deepEqual([kind('zai-coding-plan', 'glm-5'), kind('kilo', 'openrouter/auto'), kind('openrouter', 'lyria-3'), kind('mine', 'proxy'), kind('zai', 'glm-5', { inputCost: 1 })], Array(5).fill(null));
  assert.equal(freeKind(model('ollama', 'x', { local: true, inputCost: null }) as never, []), 'here');
});

test('the copy that reads more stands for its original', () => {
  const local = { local: true, inputCost: null };
  assert.deepEqual(freeModels([model('ollama', 'qwen3.5:9b', local), model('ollama', 'qwen3.5:9b-32k', local), model('ollama', 'other:7b', local)]).map((m) => m.id), ['qwen3.5:9b-32k', 'other:7b']);
});

test('the models offered fit the graphics card', () => {
  const ids = (memory: number | null) => localPicks(memory).map((p) => p.id);
  assert.deepEqual(ids(null), ['qwen3.5:4b', 'qwen3.5:9b']);
  assert.deepEqual(ids(4), []);
  assert.deepEqual(ids(8), ['qwen3.5:9b', 'qwen3.5:4b']);
  assert.deepEqual(ids(24), ['qwen3.8:27b', 'qwen3.5:9b-q8_0']);
});

test('the graphics memory comes from the driver, or else from Windows', async () => {
  assert.equal(await graphicsMemory(async (file) => (file === 'nvidia-smi' ? '8188\r\n' : ''), 'win32'), 8);
  const registry = '    HardwareInformation.qwMemorySize    REG_QWORD    0x20000000\r\n    HardwareInformation.qwMemorySize    REG_QWORD    0x3ff000000\r\n';
  assert.equal(await graphicsMemory(async (file) => (file === 'nvidia-smi' ? '' : registry), 'win32'), 16);
  assert.equal(await graphicsMemory(async () => '', 'win32'), null);
});

test('a model is downloaded and set up for agents; stopping, errors and a full drive are told', async () => {
  const ollama = await fakeOllama([{ id: 'old:7b', most: 8192 }, { id: 'coder:14b' }]);
  let space = 100e9;
  let changed = 0;
  const setup = new LocalSetup({ origin: ollama.origin, changed: () => void changed++, memory: async () => 8, space: async () => space });
  const settled = async () => {
    while (setup.download?.state === 'loading') await new Promise((r) => setTimeout(r, 10));
    return setup.download!;
  };
  const seen = async () => (await localModels({ ollama: ollama.origin, lmstudio: 'http://127.0.0.1:9' }))[0].models;
  try {
    await assert.rejects(setup.start('huge:400b'), /does not know this model/);
    space = 12e9;
    await assert.rejects(setup.start('qwen3.5:9b'), /not enough free space.*You have 12 GB/);
    space = 100e9;
    ollama.state.hold = true;
    const both = await Promise.allSettled([setup.start('qwen3.5:9b'), setup.start('qwen3.5:4b')]);
    assert.deepEqual(both.map((b) => b.status), ['fulfilled', 'rejected']);
    while (setup.download?.part !== 0.5) await new Promise((r) => setTimeout(r, 10));
    setup.cancel();
    assert.equal((await settled()).state, 'stopped');
    ollama.state.hold = false;
    ollama.state.broken = 'requires a newer version of Ollama';
    await setup.start('qwen3.5:9b');
    assert.deepEqual([(await settled()).state, setup.download!.error], ['failed', 'Ollama said: requires a newer version of Ollama']);
    assert.equal(changed, 0);
    ollama.state.broken = '';
    await setup.start('qwen3.5:9b');
    assert.equal((await settled()).state, 'done');
    assert.equal(changed, 1);
    let models = await seen();
    assert.equal(models.find((m) => m.id === 'qwen3.5:9b-32k')?.context, 32_000);
    // It already has its copy, and the old one was never made for enough.
    assert.deepEqual(models.filter((m) => m.room).map((m) => [m.id, m.room]), [['coder:14b', 32_000]]);
    await setup.room('coder:14b');
    models = await seen();
    assert.equal(models.find((m) => m.id === 'coder:14b-32k')?.context, 32_000);
    assert.equal(models.some((m) => m.room), false);
    await assert.rejects(setup.room('old:7b'), /cannot read enough/);
  } finally {
    await ollama.close();
  }
  await assert.rejects(setup.room('coder:14b'), /does not answer/);
  await setup.start('qwen3.5:4b');
  assert.match((await settled()).error, /Ollama does not answer/);
});
