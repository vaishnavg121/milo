import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { Repository } from '../../src/main/database';
import { WorkspaceService } from '../../src/main/workspace';
import { AgentService } from '../../src/main/agentService';
import { redactSecrets } from '../../src/main/secretRedaction';
import { selectLiveModel } from '../support/liveSelection';

const enabled = process.env.MILO_RELIABILITY_LIVE === '1';
const work = [
  { text: 'A synthetic study note: the lab code is R7-LIME and the example has 4 sides. Remember both facts. Reply with the lab code alone.', expected: /\bR7-LIME\b/ },
  { text: 'Correction: the example now has 6 sides. What is the lab code and the current number of sides? Reply on one line.', expected: /(?=.*\bR7-LIME\b)(?=.*\b(?:6|six)\b)/is },
  { text: 'What is the current number of sides, then the lab code? Use the facts already established.', expected: /(?=.*\bR7-LIME\b)(?=.*\b(?:6|six)\b)/is },
];

test('authorized OpenCode study continuity through the production adapter and a database reopen', { skip: !enabled, timeout: 230_000 }, async ({ signal }) => {
  assert.equal(process.env.MILO_LIVE_MODEL, 'nvidia/nvidia/nemotron-3.5-lightning-30b-a3b');
  const output = path.resolve('artifacts/runtime-reliability-verification');
  await mkdir(output, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-live-study-'));
  const database = path.join(root, 'milo.sqlite3');
  let repo = new Repository(database);
  let workspace = new WorkspaceService(repo);
  const workspaceId = workspace.select(root).activeId!;
  let adapter = new AgentService(repo, workspace);
  const attempts: { turn: number; status: 'submitted' | 'response' | 'failed'; firstResponseMs?: number; completionMs?: number; properAttribution?: boolean; match?: boolean; usage?: unknown }[] = [];
  const evidence: { environment: string; runtime: string; model: string; version?: string; attempts: typeof attempts; resumed?: boolean; failure?: string; status: 'blocked' | 'failed' | 'passed' } = {
    environment: 'disposable study database', runtime: 'opencode', model: process.env.MILO_LIVE_MODEL, attempts, status: 'blocked',
  };
  const checkpoint = () => writeFile(path.join(output, 'live-opencode-study.json'), JSON.stringify(evidence, null, 2) + '\n');
  try {
    const ready = await adapter.connect(workspaceId);
    evidence.version = ready.version;
    assert.equal(ready.phase, 'ready', ready.error);
    const choice = selectLiveModel(ready.catalogue.models, process.env.MILO_LIVE_MODEL);
    const session = await adapter.create({ workspaceId, projectId: null, providerId: choice.providerId, modelId: choice.modelId, variantId: choice.variantId, agentId: 'plan', interfaceMode: 'chat', title: 'Milo runtime reliability study fixture' });
    for (const [index, turn] of work.entries()) {
      if (index === 2) {
        await adapter.disconnect();
        repo.close();
        repo = new Repository(database);
        workspace = new WorkspaceService(repo);
        adapter = new AgentService(repo, workspace);
        assert.equal((await adapter.connect(workspaceId)).phase, 'ready');
        const resumed = await adapter.resume(workspaceId, session.id);
        evidence.resumed = resumed.selected?.remoteId === session.remoteId && resumed.selected.state === 'idle';
        assert.ok(evidence.resumed, 'The same native session must resume');
      }
      signal.throwIfAborted();
      const previouslySeen = new Set(adapter.snapshot(workspaceId).messages.map((message) => message.id));
      const timing = { turn: index + 1, status: 'submitted' as 'submitted' | 'response' | 'failed', completionMs: 0, firstResponseMs: undefined as number | undefined, properAttribution: false, match: false, usage: undefined as unknown };
      attempts.push(timing);
      evidence.status = 'failed';
      await checkpoint();
      const start = Date.now();
      assert.equal(await adapter.prompt(workspaceId, session.id, turn.text), true);
      let state = adapter.snapshot(workspaceId);
      const newAnswer = () => state.messages.filter((message) => message.role === 'assistant' && !previouslySeen.has(message.id) && message.content.trim()).at(-1);
      while (Date.now() - start < 60_000 && ['running', 'permission', 'stopping'].includes(state.selected?.state ?? '')) {
        await delay(250, undefined, { signal });
        await adapter.reconcile(true);
        state = adapter.snapshot(workspaceId);
        if (timing.firstResponseMs === undefined && newAnswer()) timing.firstResponseMs = Date.now() - start;
      }
      if (state.selected?.state === 'running') await adapter.stop(workspaceId, session.id);
      timing.completionMs = Date.now() - start;
      const answer = newAnswer();
      timing.status = answer ? 'response' : 'failed';
      timing.properAttribution = answer?.execution?.modelId === choice.modelId && answer.execution.providerId === choice.providerId;
      timing.match = Boolean(answer && turn.expected.test(answer.content) && (index === 0 || !/\b(?:4|four)\s+sides\b/i.test(answer.content)));
      await checkpoint();
      assert.equal(state.selected?.state, 'idle', state.selected?.error);
      assert.ok(timing.properAttribution && timing.match, 'Expected study facts and native model attribution');
    }
    evidence.status = 'passed';
  } catch (error) {
    evidence.failure = redactSecrets((error as Error).message).text.slice(0, 380);
    throw new Error(evidence.failure);
  } finally {
    try { await adapter.disconnect(); } finally { repo.close(); await checkpoint(); }
  }
});
