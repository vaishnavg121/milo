import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalCard, roomsFor } from '../../src/main/localCard';
import { fakeOllama } from '../support/fakeOllama';
import { fakeStudio, type StudioModel } from '../support/fakeStudio';

const until = async (yes: () => unknown) => {
  for (let i = 0; i < 300 && !yes(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(yes());
};
async function setup(models: StudioModel[], more: { rest?: 'now' | 'five' | 'keep'; serve?: () => Promise<unknown>; saved?: Record<string, unknown>; memory?: number; loadMs?: number } = {}) {
  const store = new Map<string, unknown>(Object.entries({ 'local.rest': more.rest ?? 'now', ...more.saved }));
  const repo = { setting: <T,>(k: string, d: T) => (store.has(k) ? (store.get(k) as T) : d), saveSetting: (k: string, v: unknown) => void store.set(k, v) };
  const studio = await fakeStudio(models, { loadMs: more.loadMs });
  const ollama = await fakeOllama([{ id: 'qwen:9b' }]);
  const make = () => new LocalCard(repo as never, { memory: async () => more.memory ?? 8, origins: { lmstudio: studio.origin, ollama: ollama.origin }, serve: more.serve ?? (async () => { throw Error('no server'); }), restMs: { now: 60, five: 5000 }, tickMs: 10 });
  const card = make();
  return { store, studio, ollama, card, make, close: () => Promise.all([studio.close(), ollama.close()]) };
}

test('a model gets as much to read at once as its size leaves room for, and never too little for an agent', () => {
  assert.deepEqual(roomsFor(4e9, 24, 131_072), [64_000, 32_000, 16_000]);
  assert.deepEqual(roomsFor(5e9, 8, 131_072), [32_000, 16_000]);
  assert.deepEqual(roomsFor(16e9, 8, 131_072), [16_000]);
  assert.deepEqual(roomsFor(4e9, 24, 40_000), [40_000, 32_000, 16_000]);
  assert.deepEqual(roomsFor(4e9, null, 8192), []);
});

test('a model is loaded when it is needed, stays while it works, and leaves the graphics card afterwards', async () => {
  const { studio, card, store, close } = await setup([{ key: 'gemma', name: 'Gemma 4' }]);
  try {
    let working = true;
    const release = await card.hold('lmstudio', 'gemma', () => working);
    assert.deepEqual(studio.state.log, ['load gemma 32000']);
    assert.deepEqual(card.view().loaded, [{ source: 'lmstudio', name: 'Gemma 4', busy: true }]);
    // Much longer than the rest after use, and even when the user asks for the card: work goes first.
    await new Promise((r) => setTimeout(r, 200));
    assert.deepEqual(await card.free(), ['Gemma 4']);
    assert.equal(studio.state.loaded.size, 1);
    // A second use while it is there loads nothing.
    const second = await card.hold('lmstudio', 'gemma');
    release();
    working = false;
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(studio.state.loaded.size, 1);
    second();
    await until(() => !studio.state.loaded.size && !card.view().loaded.length);
    assert.deepEqual(studio.state.log, ['load gemma 32000', 'unload gemma']);
    assert.deepEqual(store.get('local.loaded'), []);
    assert.equal(store.get('local.serve'), true);
  } finally {
    await card.close();
    await close();
  }
});

test('what somebody loaded by hand is used as it is and never taken out', async () => {
  const { studio, card, close } = await setup([{ key: 'gemma' }, { key: 'bonsai' }]);
  try {
    studio.state.loaded.set('gemma', { key: 'gemma', context: 8000 });
    (await card.hold('lmstudio', 'gemma'))();
    // One that Milo loaded, and that somebody loaded again in another way since, belongs to them too.
    (await card.hold('lmstudio', 'bonsai'))();
    studio.state.loaded.set('bonsai', { key: 'bonsai', context: 4096 });
    await until(() => !card.view().loaded.length);
    await card.close();
    assert.deepEqual([...studio.state.loaded.keys()], ['gemma', 'bonsai']);
    assert.deepEqual(studio.state.log, ['load bonsai 32000']);
  } finally {
    await close();
  }
});

test('the next model takes the place of the one at rest, and one at work stays', async () => {
  const { studio, ollama, card, close } = await setup([{ key: 'a' }, { key: 'b' }, { key: 'c' }], { rest: 'keep' });
  try {
    (await card.hold('lmstudio', 'a'))();
    const b = await card.hold('lmstudio', 'b');
    assert.deepEqual([...studio.state.loaded.keys()], ['b']);
    const c = await card.hold('lmstudio', 'c');
    assert.deepEqual([...studio.state.loaded.keys()], ['b', 'c']);
    b(); c();
    // Ollama shares the same card.
    (await card.hold('ollama', 'qwen:9b'))();
    assert.equal(studio.state.loaded.size, 0);
    await fetch(`${ollama.origin}/api/generate`, { method: 'POST', body: JSON.stringify({ model: 'qwen:9b' }) });
    assert.deepEqual(await card.free(), []);
    assert.deepEqual(((await (await fetch(`${ollama.origin}/api/ps`)).json()) as { models: unknown[] }).models, []);
  } finally {
    await card.close();
    await close();
  }
});

test('two steps that need the same model at the same moment load it once', async () => {
  const { studio, card, close } = await setup([{ key: 'a' }], { rest: 'keep', loadMs: 50 });
  try {
    await Promise.all([card.hold('lmstudio', 'a'), card.hold('lmstudio', 'a')]);
    assert.deepEqual(studio.state.log, ['load a 32000']);
  } finally {
    await card.close();
    assert.equal(studio.state.loaded.size, 0);
    await close();
  }
});

test('a card that is too full gets the model with less room, and a clear word when nothing fits', async () => {
  const { studio, card, close } = await setup([{ key: 'big', fits: 20_000 }, { key: 'huge', name: 'Huge', fits: 1 }, { key: 'small', name: 'Small', most: 8192 }], { memory: 24 });
  try {
    await card.hold('lmstudio', 'big');
    assert.deepEqual(studio.state.log, ['load big 64000', 'load big 32000', 'load big 16000']);
    await assert.rejects(card.hold('lmstudio', 'huge'), /LM Studio could not load Huge: Not enough memory/);
    await assert.rejects(card.hold('lmstudio', 'small'), /could not load Small: It reads at most 8192 tokens/);
    await assert.rejects(card.hold('lmstudio', 'gone'), /does not have this model any more/);
    // One that failed holds nothing.
    assert.deepEqual(card.view().loaded.map((m) => m.name), ['big']);
  } finally {
    await card.close();
    await close();
  }
});

test('LM Studio’s server is turned on when it is off, and left alone when the user said so', async () => {
  const later = await fakeStudio([{ key: 'a' }]);
  const { port } = new URL(later.origin);
  await later.close();
  let started: Awaited<ReturnType<typeof fakeStudio>> | null = null;
  const store = new Map<string, unknown>();
  const repo = { setting: <T,>(k: string, d: T) => (store.has(k) ? (store.get(k) as T) : d), saveSetting: (k: string, v: unknown) => void store.set(k, v) };
  const card = new LocalCard(repo as never, { memory: async () => 8, origins: { lmstudio: later.origin }, serve: async () => void (started = await fakeStudio([{ key: 'a' }], { port: Number(port) })) });
  try {
    card.setServes(false);
    await assert.rejects(card.hold('lmstudio', 'a'));
    assert.equal(started, null);
    card.setServes(true);
    await card.hold('lmstudio', 'a');
    assert.deepEqual(started!.state.log, ['load a 32000']);
  } finally {
    await card.close();
    await started!.close();
  }
});

test('what a Milo left behind that ended without closing goes with the next one', async () => {
  const { studio, card, store, make, close } = await setup([{ key: 'a' }], { rest: 'keep' });
  try {
    await card.hold('lmstudio', 'a');
    store.set('local.rest', 'now');
    const next = make();
    await until(() => !studio.state.loaded.size);
    await next.close();
  } finally {
    await card.close();
    await close();
  }
});
