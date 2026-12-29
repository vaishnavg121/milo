/**
 * The whole plan first, with the real programs against a stand-in AI service on 127.0.0.1: no account, no plan usage.
 * It proves that each program offers a list of steps when Milo asks for one, and that Milo reads it.
 *
 *   MILO_CLAUDE_BIN=… MILO_CODEX_BIN=… MILO_OPENCODE_BIN=… node --import tsx --test tests/live/planFirst.test.ts
 */
import { test } from 'node:test';
import '../support/localPrograms';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { AgentService } from '../../src/main/agentService';
import { ApprovalMcpServer } from '../../src/main/approvalMcp';
import { ClaudeTurn } from '../../src/main/claudeCodeRunner';
import type { RouteCredential } from '../../src/main/cliRuntimeEnv';
import { CodexAppServer } from '../../src/main/codexAppServer';
import { Repository } from '../../src/main/database';
import { OpenCodeConnection } from '../../src/main/opencodeConnection';
import { planPlugin } from '../../src/main/planPlugin';
import { WorkspaceService } from '../../src/main/workspace';
import { deriveTaskList, replySteps } from '../../src/shared/agentSteps';
import { cliServiceFixture } from '../support/cliServiceFixture';

const CLAUDE = process.env.MILO_CLAUDE_BIN;
const CODEX = process.env.MILO_CODEX_BIN;
const OPENCODE = process.env.MILO_OPENCODE_BIN;
const NOTE = /first write your whole plan with/;
const list = (a: string, b: string) => [{ content: 'Read the file', activeForm: 'Reading the file', status: a }, { content: 'Write the answer', activeForm: 'Writing the answer', status: b }];
const lists = [list('in_progress', 'pending'), list('completed', 'in_progress'), list('completed', 'completed')];

/** A service that answers each request that has tools with `answer`, and the others with a word. */
async function service(answer: (body: any, url: string, res: http.ServerResponse) => void) {
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    if (req.method !== 'POST' || !/\/(messages|responses|chat\/completions)(\?|$)/.test(req.url || '')) return void res.writeHead(404, { 'content-type': 'application/json' }).end('{}');
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    answer(JSON.parse(raw), req.url!, res);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}`, close: () => (server.closeAllConnections(), server.close()) };
}

for (const [route, mode] of [['subscription', 'work'], ['subscription', 'chat'], ['api-key', 'work'], ['api-key', 'chat']] as const)
  test(`real Claude Code shows its plan first (${route}, ${mode})`, { skip: !CLAUDE, timeout: 90_000 }, async () => {
    const left = [...lists];
    const offered: string[][] = [];
    let noted = false;
    const s = await service((body, _url, res) => {
      const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
      if (body.tools?.length) {
        offered.push(body.tools.map((t: any) => t.name));
        noted ||= NOTE.test(JSON.stringify(body.system));
      }
      const todos = body.tools?.length ? left.shift() : undefined;
      send('message_start', { message: { id: `msg_${Date.now()}`, type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 50, output_tokens: 1 } } });
      send('content_block_start', { index: 0, content_block: todos ? { type: 'tool_use', id: `toolu_${left.length}`, name: route === 'api-key' ? 'mcp__milo__todowrite' : 'TodoWrite', input: {} } : { type: 'text', text: '' } });
      send('content_block_delta', { index: 0, delta: todos ? { type: 'input_json_delta', partial_json: JSON.stringify({ todos }) } : { type: 'text_delta', text: 'FINISHED' } });
      send('content_block_stop', { index: 0 });
      send('message_delta', { delta: { stop_reason: todos ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 5 } });
      send('message_stop', {});
      res.end();
    });
    const home = await mkdtemp(path.join(os.tmpdir(), 'milo-plan-home-'));
    const approvals = new ApprovalMcpServer();
    const f = await cliServiceFixture({
      approvals,
      makeClaudeTurn: (_exe, _credential, options, cwd, onEvent, onExit) =>
        new ClaudeTurn(CLAUDE!, { route: 'subscription' } as RouteCredential, { ...options, route }, cwd, onEvent, onExit, (file, args, env, dir) =>
          spawn(file, args, { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'], env: { ...env, HOME: home, USERPROFILE: home, ANTHROPIC_API_KEY: 'sk-ant-stand-in', ANTHROPIC_BASE_URL: s.url, NO_PROXY: '127.0.0.1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' } })),
    });
    // The service is asked for Milo's list only with an API key; the account here is a stand-in's.
    const register = approvals.register.bind(approvals);
    approvals.register = (handler) => register(handler, route === 'api-key');
    try {
      const project = path.join(f.root, 'project');
      await mkdir(project);
      (f.service as any).root = () => ({ root: project, workspaceId: 'ws' });
      const chatId = f.chat();
      f.repo.saveSetting(`chat.mode/${chatId}`, mode);
      await f.service.sendAndWait('claude-code', chatId, 'Do it');
      const saved = f.repo.chat(chatId).messages.at(-1)!;
      assert.match(saved.content, /FINISHED/, JSON.stringify([saved, offered]));
      const steps = (saved.toolEvents?.find((a: any) => a.kind === 'plan') as any)?.steps;
      assert.deepEqual(steps?.map((x: any) => [x.text, x.status]), [['Read the file', 'completed'], ['Write the answer', 'completed']], JSON.stringify(offered));
      assert.ok(noted, 'the note reached the model');
      assert.equal(saved.toolEvents?.some((a: any) => a.kind !== 'plan' && /todo/i.test(`${a.name} ${a.title}`)), false, 'no row for the tool itself');
      if (route === 'api-key') assert.ok(offered[0].includes('mcp__milo__todowrite'), offered[0].join());
      else assert.ok(offered[0].includes('TodoWrite') || offered[0].includes('ToolSearch'), offered[0].join());
      assert.equal(offered[0].some((n) => /^mcp__milo__todowrite$/.test(n)), route === 'api-key');
    } finally {
      approvals.close();
      await f.close();
      s.close();
    }
  });

test('real Codex gets the note beside the user’s own instructions, and its plan is shown', { skip: !CODEX, timeout: 90_000 }, async () => {
  const left = [...lists];
  const seen: any[] = [];
  const s = await service((body, _url, res) => {
    const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    const todos = left.shift();
    seen.push(body);
    const id = `id_${left.length}_${seen.length}`;
    send('response.created', { response: { id } });
    send('response.output_item.done', { output_index: 0, item: todos
      ? { type: 'function_call', id: `fc_${id}`, call_id: `call_${id}`, name: 'update_plan', arguments: JSON.stringify({ plan: todos.map((t) => ({ step: t.content, status: t.status })) }) }
      : { type: 'message', id: `msg_${id}`, role: 'assistant', content: [{ type: 'output_text', text: 'FINISHED' }] } });
    send('response.completed', { response: { id, usage: { input_tokens: 50, output_tokens: 5, total_tokens: 55 } } });
    res.end();
  });
  const home = await mkdtemp(path.join(os.tmpdir(), 'milo-plan-home-'));
  await writeFile(path.join(home, 'config.toml'), `model = "gpt-5.6"\nmodel_provider = "stand-in"\ndeveloper_instructions = "ALWAYS-USE-TABS"\n[model_providers.stand-in]\nname = "Stand-in"\nbase_url = "${s.url}/v1"\nwire_api = "responses"\nrequires_openai_auth = false\n[tools.web_search]\ncontext_size = "high"\n`);
  let running!: CodexAppServer;
  const f = await cliServiceFixture({
    makeCodex: (_exe, credential, closed) => {
      const real = new CodexAppServer(CODEX!, credential, closed, (file, args, env) =>
        spawn(file, args, { cwd: os.tmpdir(), stdio: ['pipe', 'pipe', 'pipe'], env: { ...env, HOME: home, USERPROFILE: home, CODEX_HOME: home, NO_PROXY: '127.0.0.1' } }));
      running = real;
      const start = real.start.bind(real);
      return Object.assign(real, { start: async () => (await start(), f.codex.readAccount()), readAccount: f.codex.readAccount, models: async () => [{ ...f.stub.models[0], id: 'gpt-5.6', name: 'GPT' }], rateLimits: async () => [], requireSandbox: async () => {} }) as never;
    },
  });
  try {
    const project = path.join(f.root, 'project');
    await mkdir(project);
    (f.service as any).root = () => ({ root: project, workspaceId: 'ws' });
    const chatId = f.chat();
    f.repo.saveSetting(`chat.mode/${chatId}`, 'chat');
    await f.service.sendAndWait('codex', chatId, 'Do it');
    const saved = f.repo.chat(chatId).messages.at(-1)!;
    const all = JSON.stringify(seen[0]?.input || '') + String(seen[0]?.instructions || '');
    assert.match(all, NOTE);
    assert.match(all, /ALWAYS-USE-TABS/);
    assert.match(JSON.stringify(seen[0].tools.map((t: any) => t.name || t.type)), /update_plan/);
    assert.deepEqual((saved.toolEvents?.find((a: any) => a.kind === 'plan') as any)?.steps?.map((x: any) => [x.text, x.status]), [['Read the file', 'completed'], ['Write the answer', 'completed']], JSON.stringify(saved));
    assert.match(JSON.stringify(seen[0].tools.find((t: any) => t.type === 'web_search')), /high/, 'the user’s other settings for tools stay');
    // An older conversation that is opened again gets both too.
    running.forget(f.repo.runtimeSession(chatId, 'codex')!.nativeId!);
    seen.length = 0;
    await f.service.sendAndWait('codex', chatId, 'Go on');
    assert.match(JSON.stringify(seen[0].tools.map((t: any) => t.name || t.type)), /update_plan/);
    assert.match(JSON.stringify(seen[0].input) + String(seen[0].instructions), NOTE);
  } finally {
    await f.close();
    s.close();
  }
});

test('real OpenCode gets a list of steps from Milo in Work, and none in Chat', { skip: !OPENCODE, timeout: 90_000 }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-plan-oc-'));
  const project = path.join(root, 'project');
  await mkdir(project);
  let left = [...lists];
  const seen: { tools: string[]; noted: boolean }[] = [];
  const s = await service((body, _url, res) => {
    const chunk = (delta: object, finish_reason: string | null) => `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
    const title = /title/i.test(JSON.stringify(body.messages[0])) && !body.tools?.length && !/Do it/.test(JSON.stringify(body.messages.at(-1)));
    if (!title) seen.push({ tools: (body.tools || []).map((t: any) => t.function.name), noted: NOTE.test(JSON.stringify(body.messages)) });
    const todos = body.tools?.length ? left.shift() : undefined;
    res.write(todos
      ? chunk({ role: 'assistant', tool_calls: [{ index: 0, id: `c${left.length}`, type: 'function', function: { name: 'todowrite', arguments: JSON.stringify({ todos }) } }] }, null) + chunk({}, 'tool_calls')
      : chunk({ role: 'assistant', content: 'FINISHED' }, null) + chunk({}, 'stop'));
    res.end('data: [DONE]\n\n');
  });
  await writeFile(path.join(project, 'opencode.json'), JSON.stringify({
    policies: [{ action: 'provider.use', resource: 'milo-fixture', effect: 'allow' }],
    providers: { 'milo-fixture': { name: 'Fixture', package: '@opencode/ai/providers/openai-compatible', settings: { baseURL: `${s.url}/v1`, apiKey: 'synthetic' }, models: { m: { modelID: 'm', name: 'M', capabilities: { tools: true, input: ['text'], output: ['text'] }, limit: { context: 200000, output: 512 } } } } },
  }));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const workspaces = new WorkspaceService(repo);
  const id = workspaces.select(project).activeId!;
  const agent = new AgentService(repo, workspaces, new OpenCodeConnection(async () => ({ installed: true, version: '2.0.32', compatible: true, executable: OPENCODE! }), { plan: () => planPlugin(path.join(root, 'plan of Milo')) }));
  try {
    assert.equal((await agent.connect(id, { providerId: 'milo-fixture', modelId: 'm' })).phase, 'ready');
    for (const mode of ['work', 'chat'] as const) {
      left = [...lists];
      seen.length = 0;
      const session = await agent.create({ workspaceId: id, projectId: null, providerId: 'milo-fixture', modelId: 'm', agentId: 'build', title: 'Plan', interfaceMode: mode });
      assert.equal(await agent.prompt(id, session.id, 'Do it'), true);
      for (const end = Date.now() + 25_000; Date.now() < end; await new Promise((r) => setTimeout(r, 60))) {
        await agent.reconcile(true);
        assert.equal(agent.snapshot(id).permissions.length, 0, 'the list needs no approval');
        if (agent.snapshot(id).selected?.state === 'idle' && agent.snapshot(id).messages.some((m) => m.content === 'FINISHED')) break;
      }
      const shown = [...replySteps(agent.snapshot(id).messages)].flatMap(([, r]) => (r ? [deriveTaskList(r.steps, r)] : [])).at(-1);
      if (mode === 'work') {
        assert.ok(seen[0].tools.includes('todowrite') && seen[0].noted, JSON.stringify(seen));
        assert.deepEqual([shown?.source, shown?.steps.map((x) => [x.text, x.status])], ['plan', [['Read the file', 'completed'], ['Write the answer', 'completed']]]);
      } else assert.ok(seen.every((x) => !x.tools.includes('todowrite') && !x.noted), JSON.stringify(seen));
    }
  } finally {
    await agent.disconnect().catch(() => {});
    repo.close();
    s.close();
  }
});
