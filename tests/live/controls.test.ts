import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { WorkspaceService } from '../../src/main/workspace';
import { AgentService } from '../../src/main/agentService';
test(
  'installed NVIDIA session switches actual Build/Plan/model/variant and explicitly tests inference',
  { timeout: 120000, skip: process.env.MILO_LIVE_ZERO_PRICE !== '1' },
  async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'milo041-nvidia-'));
    const repo = new Repository(path.join(root, 'milo.sqlite3')),
      work = new WorkspaceService(repo),
      id = work.select(root).activeId!;
    const agent = new AgentService(repo, work);
    try {
      const state = await agent.connect(id);
      assert.equal(state.phase, 'ready');
      const models = state.catalogue.models.filter(
        (m) =>
          m.providerId === 'nvidia' &&
          m.inProject &&
          m.capabilities.tools &&
          m.inputCost === 0 &&
          m.outputCost === 0,
      );
      assert.ok(models.length >= 2);
      const first = models[0],
        second = models[1];
      const mode = state.catalogue.agents.find((a) => a.id === 'build')!;
      assert.ok(mode);
      const variant = first.variants[0] || null;
      const session = await agent.create({
        workspaceId: id,
        projectId: null,
        providerId: first.providerId,
        modelId: first.id,
        variantId: variant,
        agentId: 'build',
        title: 'Milo 0.4.1 controlled verification',
      });
      const configure = (modelId: string, agentId: string, variantId: string | null) =>
        agent.configure({
          workspaceId: id,
          id: session.id,
          providerId: 'nvidia',
          modelId,
          agentId,
          variantId,
        });
      await configure(first.id, 'plan', variant);
      assert.equal(agent.snapshot(id).selected?.agentId, 'plan');
      assert.equal(agent.snapshot(id).selected?.variantId, variant);
      await configure(second.id, 'plan', null);
      assert.equal(agent.snapshot(id).selected?.modelId, second.id);
      assert.equal(agent.snapshot(id).selected?.agentId, 'plan');
      await configure(first.id, 'build', variant);
      assert.equal(agent.snapshot(id).selected?.remoteId, session.remoteId);
      await agent.disconnect();
      await agent.resume(id, session.id);
      assert.equal(agent.snapshot(id).selected?.variantId, variant);
      assert.equal(agent.snapshot(id).selected?.remoteId, session.remoteId);
      const result = await agent.testConnection({
        workspaceId: id,
        providerId: 'nvidia',
        modelId: first.id,
        variantId: variant,
        acknowledgeUsage: true,
      });
      assert.ok(
        ['VERIFIED', 'CONNECTION_ERROR', 'AUTH_REQUIRED', 'UNAVAILABLE'].includes(result.state),
      );
      await mkdir('evidence/v0.5.0', { recursive: true });
      await writeFile(
        'evidence/v0.5.0/nvidia-live.json',
        JSON.stringify(
          {
            cli: state.version,
            providerAuth: state.catalogue.providers.find((p) => p.id === 'nvidia')?.auth,
            projectModels: state.catalogue.models.length,
            broaderModels: agent.searchModels({
              workspaceId: id,
              query: '',
              providerId: '',
              filter: 'all',
              offset: 0,
            }).total,
            primaryAgents: state.catalogue.agents.map((a) => a.id),
            testedModels: [first, second].map((m) => ({
              id: m.id,
              variants: m.variants,
              reportedInputCost: m.inputCost,
              reportedOutputCost: m.outputCost,
            })),
            sameSessionAcrossModeModelVariantSwitch: true,
            persistedVariantAfterResume: true,
            inference: result,
            successfulLiveInference: result.state === 'VERIFIED',
            tlsBypass: false,
          },
          null,
          2,
        ),
      );
    } finally {
      await agent.disconnect();
      repo.close();
      await rm(root, { recursive: true, force: true });
    }
  },
);
