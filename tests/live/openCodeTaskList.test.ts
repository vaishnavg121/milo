/**
 * The task list with the real OpenCode program against a stand-in AI service on 127.0.0.1: no account, no paid model.
 * OpenCode writes one message for each request to its model, so the list has to join them.
 *
 *   MILO_OPENCODE_BIN=… node --import tsx --test tests/live/openCodeTaskList.test.ts
 */
import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AgentService } from '../../src/main/agentService';
import { Repository } from '../../src/main/database';
import { OpenCodeConnection } from '../../src/main/opencodeConnection';
import { WorkspaceService } from '../../src/main/workspace';
import { deriveTaskList, replySteps } from '../../src/shared/agentSteps';

const BIN = process.env.MILO_OPENCODE_BIN;
type Step = { name: string; args: Record<string, unknown> };

test('real OpenCode: one task list for the whole reply, live, finished and stopped', { skip: BIN ? false : 'set MILO_OPENCODE_BIN', timeout: 100_000 }, async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-oc-list-'));
  const project = path.join(root, 'project');
  await mkdir(project);
  await writeFile(path.join(project, 'a.txt'), 'needle\n');
  await writeFile(path.join(project, 'b.txt'), 'needle too\n');

  let plan: Step[] = [];
  let calls = 0;
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw || '{}');
    const chunk = (delta: object, finish_reason: string | null) => `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
    const step = body.tools?.length ? plan.shift() : undefined; // the title request has no tools
    if (body.tools?.length) await new Promise((r) => setTimeout(r, 700)); // a model thinks between its steps
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    if (step) res.write(chunk({ role: 'assistant', tool_calls: [{ index: 0, id: `call-${++calls}`, type: 'function', function: { name: step.name, arguments: JSON.stringify(step.args) } }] }, null) + chunk({}, 'tool_calls'));
    else res.write(chunk({ role: 'assistant', content: 'FINISHED' }, null) + chunk({}, 'stop'));
    res.end('data: [DONE]\n\n');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  await writeFile(path.join(project, 'opencode.json'), JSON.stringify({
    policies: [{ action: 'provider.use', resource: 'milo-fixture', effect: 'allow' }],
    providers: { 'milo-fixture': { name: 'Fixture', package: '@opencode/ai/providers/openai-compatible', settings: { baseURL: `http://127.0.0.1:${port}/v1`, apiKey: 'synthetic' }, models: { m: { modelID: 'm', name: 'M', capabilities: { tools: true, input: ['text'], output: ['text'] }, limit: { context: 200000, output: 512 } } } } },
  }));

  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const workspaces = new WorkspaceService(repo);
  const id = workspaces.select(project).activeId!;
  const agent = new AgentService(repo, workspaces, new OpenCodeConnection(async () => ({ installed: true, version: '2.0.32', compatible: true, executable: BIN! })));
  const until = async (what: string, find: () => unknown) => {
    for (const end = Date.now() + 25_000; Date.now() < end; await new Promise((r) => setTimeout(r, 60))) {
      await agent.reconcile(true);
      if (find()) return;
    }
    throw Error(`Timed out waiting for ${what}: ${JSON.stringify(agent.snapshot(id).selected)}`);
  };
  try {
    repo.updatePreferences({ approvalLevel: 'serious' });
    assert.equal((await agent.connect(id, { providerId: 'milo-fixture', modelId: 'm' })).phase, 'ready');
    const session = await agent.create({ workspaceId: id, projectId: null, providerId: 'milo-fixture', modelId: 'm', agentId: 'build', title: 'List' });
    const read = (name: string): Step => ({ name: 'read', args: { path: path.join(project, name), filePath: path.join(project, name) } });
    const saved = () => {
      const lists = [...replySteps(agent.snapshot(id).messages)].filter(([, r]) => r);
      return lists.map(([, r]) => deriveTaskList(r!.steps, r!));
    };

    // Four requests to the model, so four messages: one list that grows, and no gap between the messages.
    plan = [read('a.txt'), read('b.txt'), { name: 'grep', args: { pattern: 'needle', path: project } }];
    assert.equal(await agent.prompt(id, session.id, 'Look around'), true);
    const seen: string[] = [];
    await until('the end of the reply', () => {
      const s = agent.snapshot(id);
      if (s.selected?.state === 'running') {
        const tasks = agent.live(session.chatId)?.tasks;
        const now = tasks?.map((t) => t.text).join(' | ') || '';
        if (now !== seen.at(-1)) seen.push(now);
      }
      return s.selected?.state === 'idle' && s.messages.some((m) => m.content === 'FINISHED');
    });
    assert.ok(agent.snapshot(id).messages.filter((m) => m.role === 'assistant').length >= 4, 'one message for each request');
    assert.ok(seen.includes('Reads 2 files | Searches the files'), JSON.stringify(seen));
    assert.equal(seen.slice(seen.findIndex(Boolean)).includes(''), false, `the list does not vanish between messages: ${JSON.stringify(seen)}`);
    assert.deepEqual(saved().map((l) => l?.steps.map((t) => [t.text, t.status])), [[['Reads 2 files', 'completed'], ['Searches the files', 'completed']]]);

    // Stopped by the user: said as stopped, not as failed.
    plan = [read('a.txt'), { name: 'shell', args: { command: 'node -e "setTimeout(() => {}, 20000)"', description: 'Wait' } }];
    assert.equal(await agent.prompt(id, session.id, 'Wait'), true);
    await until('the command', () => {
      const card = agent.snapshot(id).permissions[0];
      if (card) void agent.permission(id, session.id, card.id, 'once').catch(() => {});
      return agent.live(session.chatId)?.tasks?.at(-1)?.status === 'in_progress' && agent.live(session.chatId)?.tasks?.length === 2 && !card;
    });
    await agent.stop(id, session.id);
    await until('the stop', () => !['running', 'permission', 'stopping'].includes(agent.snapshot(id).selected!.state));
    assert.deepEqual(saved().at(-1)?.steps.map((t) => t.status), ['completed', 'stopped']);
  } finally {
    await agent.disconnect().catch(() => {});
    repo.close();
    server.closeAllConnections();
    server.close();
  }
});
