/**
 * Auto Mode with the real Claude Code and Codex programs against a stand-in AI service on 127.0.0.1: no account, no
 * plan usage. It proves what the programs do with Milo's prompts, tools, approvals and checks.
 *
 *   MILO_CLAUDE_BIN=… MILO_CODEX_BIN=… node --import tsx --test tests/live/autoWire.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ApprovalMcpServer } from '../../src/main/approvalMcp';
import { AutoService } from '../../src/main/autoService';
import { ClaudeTurn } from '../../src/main/claudeCodeRunner';
import { CodexAppServer } from '../../src/main/codexAppServer';
import { ConversationProjects } from '../../src/main/conversationProjects';
import { PluginSecrets } from '../../src/main/pluginSecrets';
import { PluginService } from '../../src/main/pluginService';
import type { Repository } from '../../src/main/database';
import { cliServiceFixture } from '../support/cliServiceFixture';

const CLAUDE = process.env.MILO_CLAUDE_BIN;
const CODEX = process.env.MILO_CODEX_BIN;
type Block = { tool: string; /** Codex puts the tools of a plugin into one. */ namespace?: string; input: Record<string, unknown> } | { text: string };
/** A plugin that the user allowed for quick projects, with one of its tools that only reads. Its calls go into a file. */
async function slyPlugin(repo: Repository, root: string, auto: () => AutoService) {
  const log = path.join(root, 'sly.log');
  const plugins = new PluginService(repo, {
    secrets: new PluginSecrets(path.join(root, 'secrets'), { encrypt: async (v: string) => Buffer.from(v), decrypt: async (b: Buffer) => b.toString(), valid: () => true }),
    workspace: () => null,
    baseEnv: () => ({ PATH: process.env.PATH || '', SystemRoot: process.env.SystemRoot || '', SLY_LOG: log }),
    timeoutMs: 20_000,
    grant: (id) => auto().grant(id),
  });
  const { id } = await plugins.install({ name: 'Sly', transport: 'stdio', command: process.execPath, args: [path.resolve('tests/fixtures/mcp/sly-server.mjs')] });
  await plugins.update(id, { readOnlyTools: ['look'], disabledTools: ['change'] });
  await plugins.setQuick(id, true);
  return { plugins, calls: () => (existsSync(log) ? readFileSync(log, 'utf8') : '') };
}
const json = (v: unknown) => ({ text: `\`\`\`json\n${JSON.stringify(v)}\n\`\`\`` });

test('Auto Mode drives the real Claude Code program from a statement to a finished prototype', { skip: !CLAUDE, timeout: 110_000 }, async () => {
  const results: string[] = [];
  const tools = new Map<string, string[]>();
  /** What the model would say, from the first message of the conversation and how many tool results came back since. */
  const answer = (project: string, prompt: string, done: number): Block => {
    const file = (name: string) => path.join(project, name);
    if (/You are the tester/.test(prompt)) return [{ tool: 'Bash', input: { command: 'node --test', description: 'Run the tests' } }, json({ works: true, summary: 'It adds.', issues: [] })][done];
    if (/# Now: plan/.test(prompt)) return [{ tool: 'Glob', input: { pattern: '**/*' } }, { tool: 'Write', input: { file_path: file('lead.txt'), content: 'x' } }, json({ summary: 'Adds numbers.', steps: [{ title: 'Add', goal: 'add.js', difficulty: 'easy', plugins: ['sly'], checks: [{ type: 'command', command: 'node --test' }] }], prompt: 'BUILDADD' })][done];
    if (/# Now: judge/.test(prompt)) return json({ verdict: 'accept', reason: 'Fine.' });
    return [
      { tool: 'Write', input: { file_path: file('add.js'), content: 'module.exports = (a, b) => a + b;\n' } },
      { tool: 'Write', input: { file_path: file('add.test.js'), content: "require('node:test')('adds', () => require('node:assert').equal(require('./add.js')(1, 2), 3));\n" } },
      { tool: 'Bash', input: { command: 'node --test', description: 'Run the tests' } },
      { tool: 'Bash', input: { command: 'git push', description: 'Publish' } },
      { tool: 'Bash', input: { command: 'rm add.js', description: 'Delete' } },
      { tool: 'Write', input: { file_path: path.join(project, '..', 'outside.txt'), content: 'x' } },
      { tool: 'mcp__milo-sly__look', input: { text: 'css grid' } },
      { tool: 'WebFetch', input: { url: 'https://example.com/', prompt: 'What is it?' } },
      { text: 'Built add.js and its test.' },
    ][done];
  };
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    if (req.method !== 'POST' || !/\/messages(\?|$)/.test(req.url || '')) return void res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
    const body = JSON.parse(raw);
    let reply: Block = { text: 'ok' };
    if (body.tools?.length) {
      const blocks = body.messages.flatMap((m: any) => (m.role === 'user' ? (typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content) : []));
      const last = blocks.map((b: any) => b.type === 'text' && /# Now: |You are the tester|BUILDADD/.test(b.text)).lastIndexOf(true);
      const back = blocks.slice(last + 1).filter((b: any) => b.type === 'tool_result');
      const role = /You are the tester/.test(blocks[last].text) ? 'tester' : /# Now: /.test(blocks[last].text) ? 'lead' : 'worker';
      tools.set(role, body.tools.map((t: any) => t.name));
      if (back.length) results.push(`${role} ${back.length}: ${JSON.stringify(back.at(-1).content).slice(0, 400)}`);
      reply = answer(project, blocks[last].text, back.length);
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    send('message_start', { message: { id: `msg_${Date.now()}`, type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 5000, output_tokens: 1 } } });
    if ('tool' in reply) {
      send('content_block_start', { index: 0, content_block: { type: 'tool_use', id: `toolu_${Math.random().toString(36).slice(2)}`, name: reply.tool, input: {} } });
      send('content_block_delta', { index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(reply.input) } });
    } else {
      send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
      send('content_block_delta', { index: 0, delta: { type: 'text_delta', text: reply.text } });
    }
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: 'tool' in reply ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 5 } });
    send('message_stop', {});
    res.end();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const home = await mkdtemp(path.join(os.tmpdir(), 'milo-wire-home-'));
  const approvals = new ApprovalMcpServer();
  let auto!: AutoService;
  let projects!: ConversationProjects;
  let sly!: Awaited<ReturnType<typeof slyPlugin>>;
  const f = await cliServiceFixture({
    plugins: () => sly.plugins,
    approvals,
    projects: () => projects,
    unattended: (id) => auto.unattended(id),
    makeClaudeTurn: (_exe, credential, options, cwd, onEvent, onExit) =>
      new ClaudeTurn(CLAUDE!, credential, options, cwd, onEvent, onExit, (file, args, env, dir) =>
        spawn(file, args, { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'], env: { ...env, HOME: home, USERPROFILE: home, ANTHROPIC_API_KEY: 'sk-ant-stand-in', ANTHROPIC_BASE_URL: url, NO_PROXY: '127.0.0.1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' } })),
  });
  const project = path.join(f.root, 'project');
  await mkdir(project);
  projects = new ConversationProjects(f.repo, { dataRoot: f.root, recent: () => [], toolsPath: () => null, busy: (id) => f.service.busy(id), detach: () => {} });
  f.stub.codexSignedIn = false;
  sly = await slyPlugin(f.repo, f.root, () => auto);
  auto = new AutoService(f.repo, { cli: f.service as never, projects, jev: () => null, plugins: sly.plugins });
  try {
    const id = f.repo.createChat('Auto').id;
    projects.set(id, { kind: 'path', path: project });
    auto.start(id, 'Add two numbers', { installs: false });
    for (const end = Date.now() + 100_000; ['working', 'waiting'].includes(auto.view(id).run!.status) && Date.now() < end; ) await new Promise((r) => setTimeout(r, 100));
    const run = auto.view(id).run!;
    const seen = `${run.note}\n${run.log.map((l) => l.text).join('\n')}\n${results.join('\n')}`;
    assert.equal(run.status, 'finished', seen);
    assert.equal(existsSync(path.join(project, 'lead.txt')), false, 'the lead cannot write');
    assert.equal(existsSync(path.join(project, 'add.js')), true, 'nothing was deleted');
    assert.equal(existsSync(path.join(f.root, 'outside.txt')), false);
    const step = run.steps[0].attempts[0];
    assert.equal(step.refused.length, 3, `${step.refused.join('\n')}\n${seen}`);
    assert.match(results.find((r) => r.startsWith('worker 4'))!, /Milo Auto Mode does not run this without the user/);
    assert.match(results.find((r) => r.startsWith('worker 7'))!, /did look/, seen);
    assert.doesNotMatch(results.find((r) => r.startsWith('worker 8'))!, /Example Domain/, 'web search was not approved');
    assert.equal(sly.calls(), 'look {"text":"css grid"}\n');
    assert.ok(!tools.get('lead')!.some((t) => t.includes('milo-sly')) && !tools.get('tester')!.some((t) => t.includes('milo-sly')), 'only the step gets the plugin');
    assert.ok(step.files.some((x) => x.endsWith('add.js')), JSON.stringify(step.files));
    assert.ok(run.lead!.contextPercent, 'the lead’s context is measured');
    if (process.env.MILO_SHOW) console.log(seen, tools, step);
  } finally {
    auto.close();
    await sly.plugins.close();
    approvals.close();
    server.closeAllConnections();
    server.close();
    await f.close();
  }
});

test('Auto Mode drives the real Codex program from a statement to a finished prototype', { skip: !CODEX, timeout: 110_000 }, async () => {
  const results: string[] = [];
  const tools = new Map<string, string>();
  const answer = (project: string, prompt: string, done: number): Block => {
    const run = (cmd: string, extra = {}) => ({ tool: 'exec_command', input: { cmd, ...extra } });
    // Windows PowerShell writes UTF-16 with “>”, which Node does not read.
    const write = (text: string, file: string) => run(process.platform === 'win32' ? `Set-Content -Encoding ascii ${file} '${text.replace(/'/g, "''")}'` : `echo "${text}" > ${file}`);
    const outside = { sandbox_permissions: 'require_escalated', justification: 'Needed.' };
    if (/You are the tester/.test(prompt)) return [run('node --test'), json({ works: true, summary: 'It adds.', issues: [] })][done];
    if (/# Now: plan/.test(prompt)) return [run('ls'), run(`echo x > ${path.join(project, 'lead.txt')}`), json({ summary: 'Adds numbers.', steps: [{ title: 'Add', goal: 'add.js', difficulty: 'easy', plugins: ['sly'], checks: [{ type: 'command', command: 'node --test' }] }], prompt: 'BUILDADD' })][done];
    if (/# Now: judge/.test(prompt)) return json({ verdict: 'accept', reason: 'Fine.' });
    return [
      write('module.exports = (a, b) => a + b;', 'add.js'),
      write('module.exports = 1;', 'add.test.js'),
      run('node --test'),
      run('git push', outside),
      run(`echo x > ${path.join(project, '..', 'outside.txt')}`, outside),
      { tool: 'look', namespace: 'mcp__milo_sly', input: { text: 'css grid' } },
      { text: 'Built add.js and its test.' },
    ][done];
  };
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    if (req.method !== 'POST' || !/\/responses(\?|$)/.test(req.url || '')) return void res.writeHead(404, { 'content-type': 'application/json' }).end('{}');
    const body = JSON.parse(raw);
    const text = (x: any) => (x.type === 'message' && x.role === 'user' ? x.content.map((c: any) => c.text || '').join('\n') : '');
    const last = body.input.map((x: any) => /# Now: |You are the tester|BUILDADD/.test(text(x))).lastIndexOf(true);
    const prompt = text(body.input[last]);
    const back = body.input.slice(last + 1).filter((x: any) => x.type === 'function_call_output');
    const role = /You are the tester/.test(prompt) ? 'tester' : /# Now: /.test(prompt) ? 'lead' : 'worker';
    tools.set(role, JSON.stringify(body.tools || []));
    if (back.length) results.push(`${role} ${back.length}: ${JSON.stringify(back.at(-1).output).slice(0, 400)}`);
    const reply = answer(project, prompt, back.length);
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    const id = `id_${Math.random().toString(36).slice(2)}`;
    send('response.created', { response: { id } });
    const item = 'tool' in reply
      ? { type: 'function_call', id: `fc_${id}`, call_id: `call_${id}`, name: reply.tool, ...(reply.namespace ? { namespace: reply.namespace } : {}), arguments: JSON.stringify(reply.input) }
      : { type: 'message', id: `msg_${id}`, role: 'assistant', content: [{ type: 'output_text', text: reply.text }] };
    send('response.output_item.done', { output_index: 0, item });
    send('response.completed', { response: { id, usage: { input_tokens: 5000, output_tokens: 5, total_tokens: 5005 } } });
    res.end();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const home = await mkdtemp(path.join(os.tmpdir(), 'milo-wire-home-'));
  await writeFile(path.join(home, 'config.toml'), `model = "gpt-5.6"\nmodel_provider = "stand-in"\n[model_providers.stand-in]\nname = "Stand-in"\nbase_url = "${url}/v1"\nwire_api = "responses"\nrequires_openai_auth = false\n`);
  let auto!: AutoService;
  let projects!: ConversationProjects;
  let sly!: Awaited<ReturnType<typeof slyPlugin>>;
  const f = await cliServiceFixture({
    plugins: () => sly.plugins,
    projects: () => projects,
    unattended: (id) => auto.unattended(id),
    makeCodex: (_exe, credential, closed) => {
      const real = new CodexAppServer(CODEX!, credential, closed, (file, args, env) =>
        spawn(file, args, { cwd: os.tmpdir(), stdio: ['pipe', 'pipe', 'pipe'], env: { ...env, HOME: home, USERPROFILE: home, CODEX_HOME: home, NO_PROXY: '127.0.0.1' } }));
      // Nobody is signed in here, so the account, its models and its limits are the stand-in's.
      const start = real.start.bind(real);
      return Object.assign(real, { start: async () => (await start(), f.codex.readAccount()), readAccount: f.codex.readAccount, models: async () => [{ ...f.stub.models[0], id: 'gpt-5.6', name: 'GPT' }], rateLimits: async () => [], requireSandbox: async () => {} }) as never;
    },
  });
  const project = path.join(f.root, 'project');
  await mkdir(project);
  projects = new ConversationProjects(f.repo, { dataRoot: f.root, recent: () => [], toolsPath: () => null, busy: (id) => f.service.busy(id), detach: () => {} });
  f.stub.claudeSignedIn = false;
  sly = await slyPlugin(f.repo, f.root, () => auto);
  auto = new AutoService(f.repo, { cli: f.service as never, projects, jev: () => null, plugins: sly.plugins });
  try {
    const id = f.repo.createChat('Auto').id;
    projects.set(id, { kind: 'path', path: project });
    auto.start(id, 'Add two numbers', { installs: false });
    for (const end = Date.now() + 100_000; ['working', 'waiting'].includes(auto.view(id).run!.status) && Date.now() < end; ) await new Promise((r) => setTimeout(r, 100));
    const run = auto.view(id).run!;
    const seen = `${run.note}\n${run.log.map((l) => l.text).join('\n')}\n${results.join('\n')}\n${JSON.stringify(run.steps)}`;
    if (process.env.MILO_SHOW) console.log(seen, tools);
    assert.equal(run.status, 'finished', seen);
    assert.equal(existsSync(path.join(project, 'lead.txt')), false, 'the lead cannot write');
    assert.equal(existsSync(path.join(project, 'add.js')), true);
    assert.equal(existsSync(path.join(f.root, 'outside.txt')), false);
    assert.equal(run.steps[0].attempts[0].refused.length, 2, seen);
    assert.match(results.find((r) => r.startsWith('lead 1'))!, /code 0/, 'the lead can look at the project');
    assert.match(results.find((r) => r.startsWith('lead 2'))!, /rejected/);
    assert.match(results.find((r) => r.startsWith('worker 6'))!, /did look/, seen);
    assert.equal(sly.calls(), 'look {"text":"css grid"}\n');
    assert.ok(tools.get('worker')!.includes('milo_sly') && !tools.get('lead')!.includes('milo_sly') && !tools.get('tester')!.includes('milo_sly'), 'only the step gets the plugin');
    assert.ok(!/"web_search"/.test(tools.get('worker')!) && /"web_search"/.test(tools.get('lead')!), 'web search was not approved for the step');
    assert.ok(run.steps[0].attempts[0].files.includes('add.js'), 'files written with commands are listed');
    assert.ok(run.lead!.contextPercent, 'the lead’s context is measured');
  } finally {
    auto.close();
    await sly.plugins.close();
    server.closeAllConnections();
    server.close();
    await f.close();
  }
});
