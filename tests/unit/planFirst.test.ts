import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ApprovalMcpServer, CLAUDE_PLAN_TOOL } from '../../src/main/approvalMcp';
import { claudeArguments, CLAUDE_CHAT_TOOLS } from '../../src/main/claudeCodeRunner';
import { withProviders } from '../../src/main/opencodeConnection';
import { planPlugin } from '../../src/main/planPlugin';
import { normalizePlanSteps } from '../../src/shared/agentEvents';
import { PLAN_TOOL, planNote } from '../../src/shared/planNote';

const after = (args: string[], name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

test('Claude Code is asked for its whole plan, with a list it really has', () => {
  const make = (route: 'subscription' | 'api-key', mode: 'chat' | 'work', plan: boolean) =>
    claudeArguments({ route, mode, model: null, effort: null, sessionId: '0d8f8a52-3c1d-4c29-9a4a-1e0f3b1c2d3e', resume: false, mcpConfig: '{}', plan });
  for (const mode of ['chat', 'work'] as const) {
    const own = make('subscription', mode, true);
    assert.match(after(own, '--append-system-prompt')!, /write your whole plan with your TodoWrite tool/);
    assert.equal(own.includes('--allowedTools'), false);
    assert.equal(after(own, '--tools'), mode === 'chat' ? [...CLAUDE_CHAT_TOOLS, 'TodoWrite'].join(',') : undefined);
    // `--bare` has no list, so it gets Milo's, and nothing else is allowed without asking.
    const key = make('api-key', mode, true);
    assert.match(after(key, '--append-system-prompt')!, new RegExp(CLAUDE_PLAN_TOOL));
    assert.equal(after(key, '--allowedTools'), 'mcp__milo__todowrite');
    assert.equal(after(key, '--tools'), mode === 'chat' ? CLAUDE_CHAT_TOOLS.join(',') : undefined);
    // Chat keeps its own note beside it.
    for (const args of [own, key]) assert.equal(/Chat mode in the Milo app/.test(after(args, '--append-system-prompt')!), mode === 'chat');
    const none = make('subscription', mode, false).join(' ');
    assert.doesNotMatch(none, /whole plan|TodoWrite|allowedTools/);
  }
});

test('Milo’s list of steps is there only for a run that needs it, and never asks', async () => {
  const server = new ApprovalMcpServer();
  const asked: string[] = [];
  const handler = async (r: { toolName: string }) => (asked.push(r.toolName), { behavior: 'deny' as const, message: 'no' });
  const call = async (config: string, method: string, params: object = {}) =>
    (await (await fetch(JSON.parse(config).mcpServers.milo.url, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json()) as any;
  try {
    const plain = await server.register(handler);
    const plan = await server.register(handler, true);
    assert.deepEqual((await call(plain.config, 'tools/list')).result.tools.map((t: any) => t.name), ['approve']);
    assert.deepEqual((await call(plan.config, 'tools/list')).result.tools.map((t: any) => t.name), ['approve', PLAN_TOOL]);
    const todos = [{ content: 'One', status: 'in_progress' }];
    assert.match((await call(plan.config, 'tools/call', { name: PLAN_TOOL, arguments: { todos } })).result.content[0].text, /Go on with the next step/);
    assert.equal((await call(plain.config, 'tools/call', { name: PLAN_TOOL, arguments: { todos } })).error.code, -32602);
    assert.deepEqual(asked, []);
  } finally {
    server.close();
  }
});

test('OpenCode’s plugin of Milo: one tool that changes nothing, and the note only where the tool is allowed', async () => {
  const folder = path.join(await mkdtemp(path.join(os.tmpdir(), 'milo-plan-')), 'a folder');
  assert.equal(planPlugin(folder), folder.replace(/\\/g, '/'));
  const file = path.join(folder, 'index.js');
  await writeFile(file, 'broken');
  planPlugin(folder);
  assert.match(await readFile(file, 'utf8'), /milo-plan/, 'a changed file is put right');
  await writeFile(path.join(folder, 'package.json'), '{"type":"module"}');
  const plugin = (await import(pathToFileURL(file).href)).default;
  const tools: any[] = [];
  let hook!: (event: any) => void;
  await plugin.setup({
    tool: { transform: async (f: (e: object) => void) => f({ add: (t: any) => tools.push(t) }) },
    session: { hook: async (name: string, f: typeof hook) => (assert.equal(name, 'context'), void (hook = f)) },
  });
  assert.deepEqual(tools.map((t) => t.name), [PLAN_TOOL]);
  assert.match((await tools[0].execute()).content, /Go on with the next step/);
  const system = (names: string[]) => {
    const event = { tools: Object.fromEntries(names.map((n) => [n, {}])), system: [] as { text: string }[] };
    hook(event);
    return event.system.map((s) => s.text);
  };
  assert.deepEqual(system(['read']), []);
  assert.deepEqual(system(['read', PLAN_TOOL]), [planNote(`the ${PLAN_TOOL} tool`)]);
});

test('Milo’s plugin joins what the user has in OpenCode’s settings', () => {
  assert.deepEqual(JSON.parse(withProviders(undefined, {}, ['C:/plan'])), { providers: {}, plugins: ['C:/plan'] });
  assert.deepEqual(JSON.parse(withProviders('{"plugins":["mine"],"theme":"x"}', { a: {} }, ['C:/plan'])), { plugins: ['C:/plan', 'mine'], theme: 'x', providers: { a: {} } });
  assert.deepEqual(JSON.parse(withProviders('{"plugins":["mine"]}', {})).plugins, ['mine']);
});

test('the note asks for the user’s language and for the truth', () => {
  const note = planNote('x');
  assert.match(note, /in the user's language/);
  assert.match(note, /a step you did not do is not completed/);
  assert.match(note, /A question or a small change needs no list/);
  assert.deepEqual(normalizePlanSteps([{ content: 'A', status: 'cancelled' }]), [{ text: 'A', status: 'skipped' }]);
});
