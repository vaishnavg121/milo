import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AutoOpenCode } from '../../src/main/autoOpenCode';
import { cliServiceFixture } from '../support/cliServiceFixture';

const model = (providerId: string, id: string, more = {}) => ({
  providerId, id, name: id, inProject: true, connected: true, readiness: 'CONFIGURED', favorite: false, recentAt: null, contextLimit: 200_000, variants: [],
  capabilities: { tools: true, input: ['text'], output: ['text'] }, cost: { input: 0, output: 0 }, prices: [], ...more,
});

test('while another agent could start, free models do not hold it up, and none of this computer is loaded to ask it', async () => {
  const f = await cliServiceFixture({});
  const online = model('nvidia', 'nvidia/nemotron-3-super'), slow = model('nvidia', 'z-ai/slow'), here = model('ollama', 'big:9b', { local: true });
  const asked: string[] = [];
  let slowMs = 400, early = false;
  const agent = {
    snapshot: () => ({ catalogue: { models: [online, slow, here], providers: [{ id: 'nvidia', name: 'NVIDIA' }, { id: 'ollama', name: 'Ollama' }] } }),
    connect: async () => agent.snapshot(),
    disconnect: async () => {},
    answering: async (_w: string, some: { providerId: string; id: string }[], _ms?: number, _refused?: unknown, heard?: (key: string) => void) => {
      if (early) heard?.('nvidia/nvidia/nemotron-3-super');
      asked.push(...some.map((m) => m.id));
      await new Promise((r) => setTimeout(r, slowMs));
      return new Map(some.filter((m) => m.id !== 'z-ai/slow').map((m) => [`${m.providerId}/${m.id}`, 100]));
    },
  };
  f.repo.saveSetting('free.plans', ['nvidia']);
  const make = () => {
    const openCode = new AutoOpenCode(f.repo, { projects: {} as never, unattended: () => null, local: async () => [], waits: { quiet: 1, silent: 1, lead: 1, think: 1, patience: 100 } });
    Object.assign(openCode as unknown as object, { slot: () => ({ folder: 'x', workspaceId: 'x', agent, running: null, used: 0 }), connect: async () => agent, free: (all: object[]) => all });
    return openCode;
  };
  try {
    const openCode = make();
    const started = Date.now();
    assert.deepEqual(await openCode.models('c', undefined, () => 1, 6, true), [], 'nobody has answered yet');
    assert.ok(Date.now() - started < 350, 'it did not wait for the answers');
    await new Promise((r) => setTimeout(r, 500));
    assert.deepEqual((await openCode.models('c', undefined, () => 1, 6, true)).map((m) => m.id), ['nvidia/nvidia/nemotron-3-super'], 'whoever answered meanwhile is there');
    assert.deepEqual(asked.sort(), ['nvidia/nemotron-3-super', 'z-ai/slow'], 'each is asked once, and nothing here');
    // One slow service does not hide the others: who has answered by now can start.
    early = true;
    assert.deepEqual((await make().models('c', undefined, () => 1, 6, true)).map((m) => m.id), ['nvidia/nvidia/nemotron-3-super'], 'the quick one is there before the slow one is done');
    // Alone, the free models are what there is: everyone is asked, also here.
    slowMs = 1;
    early = false;
    const alone = await make().models('c', undefined, () => 1, 6);
    assert.deepEqual(alone.map((m) => m.id).sort(), ['nvidia/nvidia/nemotron-3-super', 'ollama/big:9b']);
  } finally {
    await f.close();
  }
});
