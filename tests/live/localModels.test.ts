/**
 * Models on this computer, through the real OpenCode program and a stand-in for Ollama.
 *
 *   MILO_OPENCODE_BIN=… node --import tsx --test tests/live/localModels.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AutoOpenCode } from '../../src/main/autoOpenCode';
import { localModels } from '../../src/main/localModels';
import { OpenCodeConnection } from '../../src/main/opencodeConnection';
import { cliServiceFixture } from '../support/cliServiceFixture';
import { fakeOllama } from '../support/fakeOllama';

const BIN = process.env.MILO_OPENCODE_BIN;

test('OpenCode finds the models of Ollama; they answer one at a time, and one that reads too little is left out', { skip: BIN ? false : 'set MILO_OPENCODE_BIN', timeout: 110_000 }, async () => {
  const f = await cliServiceFixture({});
  for (const name of ['DATA', 'CONFIG', 'STATE', 'CACHE']) process.env[`XDG_${name}_HOME`] = path.join(f.root, 'opencode', name.toLowerCase());
  for (const name of Object.keys(process.env)) if (/(API_KEY|TOKEN|SECRET|ACCESS_KEY|CREDENTIALS)/i.test(name)) delete process.env[name];
  const ollama = await fakeOllama([{ id: 'one:9b' }, { id: 'two:9b' }, { id: 'old:7b', tools: false }, { id: 'embed', chat: false }], { ms: 500 });
  const config = path.join(f.root, 'opencode', 'config', 'opencode');
  const project = path.join(f.root, 'project');
  await mkdir(config, { recursive: true });
  await mkdir(project, { recursive: true });
  // Another address than the usual one, so a real Ollama on this computer is left alone.
  await writeFile(path.join(config, 'opencode.json'), JSON.stringify({ providers: { ollama: { name: 'Ollama', settings: { baseURL: `${ollama.origin}/v1` } } } }));
  const make = () => new AutoOpenCode(f.repo, {
    projects: { get: () => ({ kind: 'folder', available: true, path: project, name: 'project' }) } as never, unattended: () => null,
    connection: () => new OpenCodeConnection(async () => ({ installed: true, version: '2.0.32', compatible: true, executable: BIN! })),
    local: () => localModels({ ollama: ollama.origin, lmstudio: 'http://127.0.0.1:9' }),
  });
  let openCode = make();
  try {
    const models = await openCode.models('any');
    assert.deepEqual(models.map((m) => [m.id, m.contextWindow]).sort(), [['ollama/one:9b', 65_536], ['ollama/two:9b', 65_536]]);
    assert.match(models[0].description!, /^Runs on this computer in Ollama/);
    assert.equal(ollama.state.most, 1);
    await openCode.close();
    ollama.state.context = 4096;
    openCode = make();
    await assert.rejects(openCode.models('any'), /on this computer reads too little at once/);
  } finally {
    await openCode.close();
    await ollama.close();
  }
});
