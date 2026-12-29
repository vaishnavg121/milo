import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { Repository } from '../../src/main/database';
import { WorkspaceService } from '../../src/main/workspace';
import { AgentService } from '../../src/main/agentService';
import { redactSecrets } from '../../src/main/secretRedaction';
import type { AgentSession } from '../../src/shared/agent';
import { selectLiveModel } from '../support/liveSelection';

const enabled = process.env.MILO_RELIABILITY_LIVE === '1';
const approvedModel = 'nvidia/nvidia/nemotron-3.5-lightning-30b-a3b';
const artifactPath = () => path.resolve(process.env.MILO_RELIABILITY_OUTPUT || 'artifacts/runtime-reliability-verification');
const work = [
  { text: 'A synthetic study note: the lab code is R7-LIME and the example has 4 sides. Remember both facts. Reply with the lab code alone.', expected: /\bR7-LIME\b/ },
  { text: 'Correction: the example now has 6 sides. What is the lab code and the current number of sides? Reply on one line.', expected: /(?=.*\bR7-LIME\b)(?=.*\b(?:6|six)\b)/is },
  { text: 'What is the current number of sides, then the lab code? Use the facts already established.', expected: /(?=.*\bR7-LIME\b)(?=.*\b(?:6|six)\b)/is },
];

test('authorized OpenCode study continuity through the production adapter and a database reopen', { skip: !enabled, timeout: 230_000 }, async ({ signal }) => {
  assert.equal(process.env.MILO_LIVE_MODEL, approvedModel);
  const output = artifactPath();
  await mkdir(output, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-live-study-'));
  const database = path.join(root, 'milo.sqlite3');
  let repo = new Repository(database);
  let workspace = new WorkspaceService(repo);
  const workspaceId = workspace.select(root).activeId!;
  let adapter = new AgentService(repo, workspace);
  type Attempt = { turn: number; status: 'submitted' | 'response' | 'failed'; firstResponseMs?: number; completionMs?: number; properAttribution?: boolean; match?: boolean; cumulativeUsage?: AgentSession['usage'] };
  const attempts: Attempt[] = [];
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
      const timing: Attempt = { turn: index + 1, status: 'submitted', properAttribution: false, match: false };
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
      timing.cumulativeUsage = state.selected?.usage ?? null;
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

test('authorized OpenCode calculator writes one file with a scoped permission decision', { skip: !enabled || process.env.MILO_RELIABILITY_WORK !== '1', timeout: 120_000 }, async ({ signal }) => {
  assert.equal(process.env.MILO_LIVE_MODEL, approvedModel);
  const output = artifactPath();
  await mkdir(output, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-live-calculator-'));
  const project = path.join(root, 'project');
  await mkdir(project);
  execFileSync('git', ['init', '-q', '--template=', project]);
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const workspace = new WorkspaceService(repo);
  const workspaceId = workspace.select(project).activeId!;
  const adapter = new AgentService(repo, workspace);
  const calculator = path.join(project, 'calculator.py');
  const evidence = { model: approvedModel, status: 'blocked', requests: 0, editApprovals: 0, denials: 0, calculatorCreated: false, assertionsPassed: 0, onlyExpectedFile: false, completionMs: null as number | null, cumulativeUsage: null as AgentSession['usage'], failure: null as string | null };
  try {
    const ready = await adapter.connect(workspaceId);
    assert.equal(ready.phase, 'ready', ready.error);
    const choice = selectLiveModel(ready.catalogue.models, approvedModel);
    const session = await adapter.create({ workspaceId, projectId: null, providerId: choice.providerId, modelId: choice.modelId, variantId: choice.variantId, agentId: 'build', interfaceMode: 'work', title: 'Disposable Milo calculator fixture' });
    const start = Date.now();
    evidence.requests++;
    assert.equal(await adapter.prompt(workspaceId, session.id, 'In this empty disposable repository, use a file edit tool to create only calculator.py. Define just two plain Python functions: add(a, b), returning a + b, and subtract(a, b), returning a - b. Do not use a shell, read other files, or make any other changes. After writing the one file, reply DONE.'), true);
    const handled = new Set<string>();
    let state = adapter.snapshot(workspaceId);
    while (Date.now() - start < 55_000 && ['running', 'permission', 'stopping'].includes(state.selected?.state ?? '')) {
      for (const request of state.permissions) {
        if (handled.has(request.id)) continue;
        handled.add(request.id);
        const expected = request.action === 'edit' && !request.blocked && request.resources.length === 1 && path.resolve(project, request.resources[0]) === calculator;
        const allow = expected && evidence.editApprovals === 0;
        await adapter.permission(workspaceId, session.id, request.id, allow ? 'once' : 'reject');
        if (allow) evidence.editApprovals++;
        else evidence.denials++;
      }
      await delay(250, undefined, { signal });
      await adapter.reconcile(true);
      state = adapter.snapshot(workspaceId);
    }
    if (['running', 'permission', 'stopping'].includes(state.selected?.state ?? '')) await adapter.stop(workspaceId, session.id);
    evidence.completionMs = Date.now() - start;
    evidence.cumulativeUsage = state.selected?.usage ?? null;
    assert.equal(state.selected?.state, 'idle', state.selected?.error);
    assert.equal(evidence.editApprovals, 1, 'The provider must have requested the scoped edit');
    const source = await readFile(calculator, 'utf8');
    evidence.calculatorCreated = true;
    const gitStatus = execFileSync('git', ['-C', project, 'status', '--porcelain', '--untracked-files=all'], { encoding: 'utf8' });
    evidence.onlyExpectedFile = gitStatus.trim() === '?? calculator.py';
    assert.ok(evidence.onlyExpectedFile, gitStatus);
    // Validate the generated source shape before evaluating it. The probe executes only two arithmetic functions.
    const verify = `import ast, sys
source = sys.stdin.read()
expected = ast.parse('def add(a, b): return a + b\\ndef subtract(a, b): return a - b')
assert ast.dump(ast.parse(source)) == ast.dump(expected)
scope = {}
exec(compile(source, 'calculator.py', 'exec'), scope)
assert scope['add'](2, 3) == 5
assert scope['add'](-2, 2) == 0
assert scope['subtract'](2, 3) == -1
assert scope['subtract'](2, -3) == 5`;
    execFileSync('python', ['-I', '-c', verify], { cwd: project, input: source, timeout: 10_000, windowsHide: true });
    evidence.assertionsPassed = 4;
    evidence.status = 'passed';
  } catch (error) {
    evidence.status = evidence.requests ? 'failed' : 'blocked';
    evidence.failure = redactSecrets((error as Error).message).text.slice(0, 256);
    throw new Error(evidence.failure);
  } finally {
    try { await adapter.disconnect(); } finally {
      repo.close();
      await writeFile(path.join(output, 'live-opencode-calculator.json'), JSON.stringify(evidence, null, 2) + '\n');
    }
  }
});
