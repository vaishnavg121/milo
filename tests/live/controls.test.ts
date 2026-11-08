import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { WorkspaceService } from '../../src/main/workspace';
import { AgentService } from '../../src/main/agentService';
import { selectLiveModel } from '../support/liveSelection';

test(
  'explicit approved NVIDIA model completes real Plan inference',
  {
    timeout: 120000,
    skip: process.env.MILO_LIVE_ZERO_PRICE !== '1',
  },
  async () => {
    // Separate from ordinary tests: no catalogue-order selection, error-as-success,
    // prompt replay or substituted provider. Requires explicit per-run authorization.
    assert.ok(process.env.MILO_LIVE_MODEL, 'MILO_LIVE_MODEL must name the authorized model');
    const root = await mkdtemp(path.join(tmpdir(), 'milo051-live-'));
    const repo = new Repository(path.join(root, 'milo.sqlite3'));
    const work = new WorkspaceService(repo),
      workspaceId = work.select(root).activeId!;
    const agent = new AgentService(repo, work);
    const events: { at: string; type: string; serverAt?: number }[] = [];
    try {
      const connected = await agent.connect(workspaceId);
      assert.equal(connected.phase, 'ready');
      const choice = selectLiveModel(connected.catalogue.models, process.env.MILO_LIVE_MODEL);
      const session = await agent.create({
        workspaceId,
        projectId: null,
        providerId: choice.providerId,
        modelId: choice.modelId,
        variantId: choice.variantId,
        agentId: 'plan',
        interfaceMode: 'chat',
        title: 'Milo explicit live baseline',
      });
      const start = Date.now();
      assert.equal(await agent.prompt(workspaceId, session.id, 'Reply with exactly OK.'), true);
      let firstResponseMs: number | null = null,
        final = agent.snapshot(workspaceId);
      const seen = new Set<string>();
      while (Date.now() - start < 90000) {
        await agent.reconcile(true);
        final = agent.snapshot(workspaceId);
        if (
          firstResponseMs === null &&
          final.messages.some((m) => m.role === 'assistant' && m.content.trim())
        )
          firstResponseMs = Date.now() - start;
        for (const e of final.activity)
          if (!seen.has(e.id)) {
            seen.add(e.id);
            events.push({ at: new Date().toISOString(), type: e.type, serverAt: e.at });
          }
        if (!['running', 'permission', 'stopping'].includes(final.selected!.state)) break;
        await new Promise((r) => setTimeout(r, 200));
      }
      const answer = final.messages.filter((m) => m.role === 'assistant').at(-1);
      const evidence = {
        cli: connected.version,
        directory: root,
        sessionID: session.remoteId,
        providerId: choice.providerId,
        modelId: choice.modelId,
        variantId: choice.variantId,
        agentId: 'plan',
        start: new Date(start).toISOString(),
        firstResponseMs,
        completionMs: Date.now() - start,
        state: final.selected!.state,
        error: final.selected!.error,
        response: answer?.content,
        execution: answer?.execution,
        events,
        promptSubmissions: 1,
        tlsBypass: false,
      };
      await mkdir('evidence/v0.5.1', { recursive: true });
      await writeFile('evidence/v0.5.1/explicit-live.json', JSON.stringify(evidence, null, 2));
      assert.equal(final.selected!.state, 'idle', 'Live inference must actually finish');
      assert.ok(answer, 'A missing response is not success');
      assert.ok(answer.content.trim(), 'A timeout or empty response is not success');
      assert.equal(answer.execution?.providerId, choice.providerId);
      assert.equal(answer.execution?.modelId, choice.modelId);
      assert.equal(answer.execution?.variantId, choice.variantId);
      assert.equal(answer.execution?.agentId, 'plan');
    } finally {
      await agent.disconnect();
      repo.close();
      // Retain this owned disposable fixture for investigation; never touch user projects.
    }
  },
);
