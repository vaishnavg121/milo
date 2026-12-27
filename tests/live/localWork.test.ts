/**
 * A model on this computer in Work mode: the real OpenCode program and a stand-in for Ollama. It writes a file and
 * runs a command after the user's approval, a copy that reads more is found, and too little room is told.
 *
 *   MILO_OPENCODE_BIN=… node --import tsx --test tests/live/localWork.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AgentService } from '../../src/main/agentService';
import { Repository } from '../../src/main/database';
import { localModels } from '../../src/main/localModels';
import { LocalSetup } from '../../src/main/localSetup';
import { OpenCodeConnection } from '../../src/main/opencodeConnection';
import { WorkspaceService } from '../../src/main/workspace';
import { fakeOllama } from '../support/fakeOllama';

const BIN = process.env.MILO_OPENCODE_BIN;

test('a local model works with files and commands in Work mode', { skip: BIN ? false : 'set MILO_OPENCODE_BIN', timeout: 110_000 }, async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-local-work-'));
  for (const name of ['DATA', 'CONFIG', 'STATE', 'CACHE']) process.env[`XDG_${name}_HOME`] = path.join(root, 'opencode', name.toLowerCase());
  for (const name of Object.keys(process.env)) if (/(API_KEY|TOKEN|SECRET|ACCESS_KEY|CREDENTIALS)/i.test(name)) delete process.env[name];
  const project = path.join(root, 'project');
  const config = path.join(root, 'opencode', 'config', 'opencode');
  await Promise.all([mkdir(project), mkdir(config, { recursive: true })]);
  const ollama = await fakeOllama([{ id: 'coder:14b' }], {
    context: 4096,
    script: [
      { name: 'write', arguments: { path: 'hello.txt', content: 'hello from here\n' } },
      { name: 'shell', arguments: { command: 'cp hello.txt copy.txt', description: 'Copy the file' } },
    ],
  });
  // Another address than the usual one, so a real Ollama on this computer is left alone.
  await writeFile(path.join(config, 'opencode.json'), JSON.stringify({ providers: { ollama: { name: 'Ollama', settings: { baseURL: `${ollama.origin}/v1` } } } }));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const workspaces = new WorkspaceService(repo);
  const id = workspaces.select(project).activeId!;
  const agent = new AgentService(repo, workspaces, new OpenCodeConnection(async () => ({ installed: true, version: '2.0.32', compatible: true, executable: BIN! })));
  agent.localModels = () => localModels({ ollama: ollama.origin, lmstudio: 'http://127.0.0.1:9' });
  const asked: string[] = [];
  const until = async (what: string, done: () => boolean) => {
    for (const end = Date.now() + 25_000; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) {
      await agent.reconcile(true);
      const { permissions, selected } = agent.snapshot(id);
      for (const p of permissions) {
        asked.push(p.action);
        await agent.permission(id, selected!.id, p.id, 'once');
      }
      if (done()) return;
    }
    const { selected, messages } = agent.snapshot(id);
    throw Error(`Timed out waiting for ${what}: ${JSON.stringify({ state: selected?.state, error: selected?.error, messages })}`);
  };
  const free = () => agent.modelCatalogue.search({ query: '', providerId: 'ollama', filter: 'free', offset: 0 }).items;
  try {
    repo.updatePreferences({ approvalLevel: 'ask' });
    await agent.connect(id);
    await new Promise((r) => setTimeout(r, 1000));
    await agent.connect(id);
    assert.deepEqual(free().map((m) => [m.id, m.free]), [['coder:14b', 'here']]);
    let added = '';
    const setup = new LocalSetup({ origin: ollama.origin, memory: async () => 8, changed: (model) => void (added = model) });
    await setup.room('coder:14b');
    await agent.expectModel('ollama', added);
    assert.deepEqual(free().map((m) => m.id).sort(), ['coder:14b', 'coder:14b-32k']);

    const good = await agent.create({ workspaceId: id, projectId: null, providerId: 'ollama', modelId: 'coder:14b-32k', agentId: 'build', title: 'Work' });
    assert.equal(await agent.prompt(id, good.id, 'Write hello.txt and copy it'), true);
    await until('the work', () => agent.snapshot(id).selected?.state === 'idle');
    assert.equal(await readFile(path.join(project, 'copy.txt'), 'utf8'), 'hello from here\n');
    assert.equal(asked.length, 2, `asked: ${asked.join(', ')}`);
    assert.equal(agent.snapshot(id).selected!.error, '');

    const small = await agent.create({ workspaceId: id, projectId: null, providerId: 'ollama', modelId: 'coder:14b', agentId: 'build', title: 'Small' });
    assert.equal(await agent.prompt(id, small.id, 'Go on'), true);
    await until('the hint', () => /reads only 4,096 tokens/.test(agent.snapshot(id).selected?.error || ''));
    await until('the end', () => agent.snapshot(id).selected?.state === 'idle');
    assert.match(agent.snapshot(id).selected!.error!, /reads only 4,096 tokens/);
  } finally {
    await agent.disconnect();
    await ollama.close();
  }
});
