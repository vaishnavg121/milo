/**
 * "Connect all" with the real OpenCode program: made-up keys, stand-in answers of the services, and a key store of its own
 * in a throwaway folder. No account, no model, and the user's own OpenCode stays untouched.
 *
 *   MILO_OPENCODE_BIN=… node --import tsx --test tests/live/connectFree.test.ts
 */
import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AgentService } from '../../src/main/agentService';
import { Repository } from '../../src/main/database';
import { handOver } from '../../src/main/freeConnect';
import { OpenCodeConnection } from '../../src/main/opencodeConnection';
import { WorkspaceService } from '../../src/main/workspace';
import { DESCRIBED, FREE_ON, FREE_PLANS, ONLINE_SOURCES, extraProviders, serviceOn, type FreeOn } from '../../src/shared/freeSources';

const BIN = process.env.MILO_OPENCODE_BIN;

test('real OpenCode takes a key for each of the free services, one after another', { skip: BIN ? false : 'set MILO_OPENCODE_BIN', timeout: 240_000 }, async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-connect-'));
  const project = path.join(root, 'project');
  await mkdir(project);
  for (const name of ['DATA', 'CONFIG', 'STATE', 'CACHE']) process.env[`XDG_${name}_HOME`] = path.join(root, 'opencode', name.toLowerCase());
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const workspaces = new WorkspaceService(repo);
  const id = workspaces.select(project).activeId!;
  let on: FreeOn = {};
  // The user's word on the free plans, as the switch in the window gives it.
  repo.saveSetting(FREE_PLANS, ONLINE_SOURCES.filter((s) => s.free === 'plan').map((s) => s.id));
  const agent = new AgentService(repo, workspaces, new OpenCodeConnection(async () => ({ installed: true, version: '2.0.32', compatible: true, executable: BIN! }), { providers: () => extraProviders(on) }));
  try {
    const phase = (await agent.connect(id)).phase;
    assert.ok(['ready', 'setup-required'].includes(phase), phase);
    for (const s of ONLINE_SOURCES) {
      const begin = Date.now();
      const done = await handOver({
        model: () => agent.snapshot(id).catalogue.models.find((m) => m.providerId === s.id && m.free)?.id,
        use: async (service) => {
          if (serviceOn(service, on)) return;
          on = { ...on, [service]: true };
          repo.saveSetting(FREE_ON, on);
          if (DESCRIBED.has(service)) await agent.restart();
        },
        keep: (service, key, fields) => agent.connectKey(id, service, key, fields),
      }, { service: s.id, key: `made-up-${s.id}-0123456789`, account: '1234567890abcdef1234567890abcdef' }, async () => new Response('{}'));
      const seen = agent.snapshot(id).catalogue;
      t.diagnostic(`${s.id}: ${done.state}, sure ${done.sure}, ${seen.providers.find((p) => p.id === s.id)?.auth}, ${seen.models.filter((m) => m.providerId === s.id && m.free).length} free models, ${Date.now() - begin} ms`);
      assert.deepEqual(done, { state: 'connected', sure: true }, s.id);
      assert.equal(seen.providers.find((p) => p.id === s.id)?.auth, 'configured', s.id);
    }
    // All of them are still there after OpenCode started again.
    await agent.restart();
    for (const s of ONLINE_SOURCES) assert.equal(agent.snapshot(id).catalogue.providers.find((p) => p.id === s.id)?.auth, 'configured', `${s.id} after a restart`);
    for (const s of ONLINE_SOURCES) assert.ok(agent.snapshot(id).catalogue.models.some((m) => m.providerId === s.id && m.free), `${s.id} has free models to choose`);
  } finally {
    await agent.disconnect();
    repo.close();
  }
});
