import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { freeModels } from '../../src/main/autoOpenCode';
import { localModels } from '../../src/main/localModels';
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
  const many = (provider: string, extra: object) => Array.from({ length: 6 }, (_, i) => model(provider, `${provider}-${i}`, extra));
  const local = { connected: null, inputCost: null, outputCost: null, local: true };
  const ids = freeModels([...many('openrouter', free), ...many('nvidia', free), ...many('ollama', local), model('ollama', 'liked', { ...local, favorite: true })]).map((m) => m.id);
  const count = (p: string) => ids.filter((x) => x.startsWith(p)).length;
  assert.deepEqual([count('openrouter'), count('nvidia'), count('ollama')], [3, 6, 1]);
  assert.ok(ids.includes('liked'));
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
    assert.deepEqual(a, { id: 'ollama', running: true, models: [{ id: 'qwen3.5:9b', name: 'qwen3.5:9b', tools: true, context: null }, { id: 'old:7b', name: 'old:7b', tools: false, context: null }] });
    assert.deepEqual(b.models, [{ id: 'gemma', name: 'Gemma 4', tools: true, context: 32_000 }]);
    await fetch(`${ollama.origin}/v1/chat/completions`, { method: 'POST', body: JSON.stringify({ model: 'qwen3.5:9b', messages: [] }) }).then((r) => r.text());
    [a, b] = await localModels({ ollama: ollama.origin, lmstudio: 'http://127.0.0.1:9' });
    assert.equal(a.models[0].context, 4096);
    assert.deepEqual(b, { id: 'lmstudio', running: false, models: [] });
  } finally {
    await ollama.close();
    studio.close();
  }
});
