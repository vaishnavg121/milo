/**
 * A model on this computer in Work mode: the real OpenCode program and a stand-in for Ollama. It writes a file and
 * runs a command after the user's approval, a copy that reads more is found, and too little room is told.
 *
 *   MILO_OPENCODE_BIN=… node --import tsx --test tests/live/localWork.test.ts
 */
import { test } from 'node:test';
import { standIns } from '../support/localPrograms';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AgentService } from '../../src/main/agentService';
import { Repository } from '../../src/main/database';
import { localModels } from '../../src/main/localModels';
import { LocalSetup } from '../../src/main/localSetup';
import { OpenCodeConnection } from '../../src/main/opencodeConnection';
import { WorkspaceService } from '../../src/main/workspace';
import { AutoOpenCode } from '../../src/main/autoOpenCode';
import { LocalCard } from '../../src/main/localCard';
import { fakeOllama } from '../support/fakeOllama';
import { fakeStudio } from '../support/fakeStudio';

const BIN = process.env.MILO_OPENCODE_BIN;

test('a local model works with files and commands in Work mode', { skip: BIN ? false : 'set MILO_OPENCODE_BIN', timeout: 110_000 }, async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-local-work-'));
  for (const name of ['DATA', 'CONFIG', 'STATE', 'CACHE']) process.env[`XDG_${name}_HOME`] = path.join(root, 'opencode', name.toLowerCase());
  for (const name of Object.keys(process.env)) if (/(API_KEY|TOKEN|SECRET|ACCESS_KEY|CREDENTIALS)/i.test(name)) delete process.env[name];
  const project = path.join(root, 'project');
  await mkdir(project);
  const ollama = await fakeOllama([{ id: 'coder:14b' }], {
    context: 4096,
    script: [
      { name: 'write', arguments: { path: 'hello.txt', content: 'hello from here\n' } },
      { name: 'shell', arguments: { command: 'cp hello.txt copy.txt', description: 'Copy the file' } },
    ],
  });
  standIns({ ollama: ollama.origin });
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

test('a model of LM Studio is loaded for a message, and leaves the graphics card after it', { skip: BIN ? false : 'set MILO_OPENCODE_BIN', timeout: 110_000 }, async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-local-studio-'));
  for (const name of Object.keys(process.env)) if (/(API_KEY|TOKEN|SECRET|ACCESS_KEY|CREDENTIALS)/i.test(name)) delete process.env[name];
  for (const name of ['DATA', 'CONFIG', 'STATE', 'CACHE']) process.env[`XDG_${name}_HOME`] = path.join(root, 'opencode', name.toLowerCase());
  const project = path.join(root, 'project');
  await mkdir(project);
  const studio = await fakeStudio([{ key: 'maker/gemma', name: 'Gemma 4' }, { key: 'maker/huge', name: 'Huge', fits: 1 }], { loadMs: 400 });
  standIns({ lmstudio: studio.origin });
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const workspaces = new WorkspaceService(repo);
  const id = workspaces.select(project).activeId!;
  const connection = () => new OpenCodeConnection(async () => ({ installed: true, version: '2.0.32', compatible: true, executable: BIN! }));
  const local = () => localModels({ ollama: 'http://127.0.0.1:9', lmstudio: studio.origin });
  const card = new LocalCard(repo, { memory: async () => 8, origins: { lmstudio: studio.origin }, restMs: { five: 300 }, tickMs: 50 });
  const agent = new AgentService(repo, workspaces, connection());
  agent.localModels = local;
  agent.card = card;
  const until = async (what: string, done: () => boolean) => {
    for (const end = Date.now() + 25_000; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) {
      await agent.reconcile(true);
      if (done()) return;
    }
    throw Error(`Timed out waiting for ${what}: ${JSON.stringify(agent.snapshot(id).selected)} ${studio.state.log}`);
  };
  const auto = new AutoOpenCode(repo, { projects: { get: () => ({ kind: 'folder', available: true, path: project, name: 'project' }) } as never, unattended: () => null, connection, local, card: () => card });
  try {
    await agent.connect(id);
    await new Promise((r) => setTimeout(r, 1000));
    await agent.connect(id);
    // Listed although nothing is loaded.
    const session = await agent.create({ workspaceId: id, projectId: null, providerId: 'lmstudio', modelId: 'maker/gemma', agentId: 'build', title: 'Work' });
    const sent = agent.prompt(id, session.id, 'Say OK');
    await until('the word about loading', () => /Loading Gemma 4 on this computer/.test(agent.snapshot(id).selected?.error || ''));
    assert.equal(studio.state.asked.length, 0);
    assert.equal(await sent, true);
    await until('the answer', () => agent.snapshot(id).selected?.state === 'idle');
    assert.equal(agent.snapshot(id).selected!.error, '');
    assert.deepEqual(studio.state.log[0], 'load maker/gemma 32000');
    await until('the free card', () => studio.state.log.at(-1) === 'unload maker/gemma');

    // Stop while it is still loading: nothing is sent, and it goes again.
    const before = studio.state.asked.length;
    const again = agent.prompt(id, session.id, 'Say OK');
    await until('the second word about loading', () => /Loading Gemma 4/.test(agent.snapshot(id).selected?.error || ''));
    assert.equal(await agent.stop(id, session.id), true);
    assert.equal(await again, false);
    assert.deepEqual([agent.snapshot(id).selected!.state, agent.snapshot(id).selected!.error], ['idle', 'Stopped before anything was sent.']);
    await new Promise((r) => setTimeout(r, 1000));
    assert.equal(studio.state.loaded.size, 0);
    assert.equal(studio.state.asked.length, before);

    const huge = await agent.create({ workspaceId: id, projectId: null, providerId: 'lmstudio', modelId: 'maker/huge', agentId: 'build', title: 'Huge' });
    const asked = studio.state.asked.length;
    assert.equal(await agent.prompt(id, huge.id, 'Say OK'), false);
    assert.match(agent.snapshot(id).selected!.error!, /LM Studio could not load Huge: Not enough memory to load the model\. Nothing was sent\./);
    assert.equal(studio.state.asked.length, asked);

    // Milo mode asks each model for a sign of life. The one that does not fit is left out.
    const models = await auto.models('any');
    assert.deepEqual(models.map((m) => [m.id, m.contextWindow]), [['lmstudio/maker/gemma', 32_000]]);
    await until('the free card after Milo mode', () => !studio.state.loaded.size);
  } finally {
    await auto.close();
    await agent.disconnect();
    await card.close();
    await studio.close();
  }
});
