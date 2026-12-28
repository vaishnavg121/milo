/**
 * Context switching with the real Claude Code and Codex programs against a stand-in AI service on
 * 127.0.0.1: no account, no plan usage, nothing leaves the computer. It proves what the programs do
 * with a package Milo sends: its size, reading the conversation record, and a deleted session.
 *
 *   MILO_CLAUDE_BIN=… MILO_CODEX_BIN=… node --import tsx --test tests/live/contextWire.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { readsOnly } from '../../src/main/approvalPolicy';
import { ApprovalMcpServer } from '../../src/main/approvalMcp';
import { AttachmentService } from '../../src/main/attachments';
import { ClaudeTurn } from '../../src/main/claudeCodeRunner';
import { CodexAppServer } from '../../src/main/codexAppServer';
import { ContextArchive } from '../../src/main/contextArchive';
import { HandoffService } from '../../src/main/handoffService';
import type { CodingRuntime } from '../../src/shared/antigravity';
import { cliServiceFixture } from '../support/cliServiceFixture';

const CLAUDE = process.env.MILO_CLAUDE_BIN;
const CODEX = process.env.MILO_CODEX_BIN;
type Reply = { tool: string; input: Record<string, unknown> } | { text: string };

/** Answers model calls from `script` in order; every request body is kept. */
async function service(kind: 'anthropic' | 'openai', script: Reply[]) {
  const requests: { body: any; raw: string }[] = [];
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    if (req.method !== 'POST' || !/\/(messages|responses)(\?|$)/.test(req.url || '')) return void res.writeHead(req.method === 'POST' ? 200 : 404, { 'content-type': 'application/json' }).end('{}');
    const body = JSON.parse(raw);
    // Claude Code also makes small helper calls without tools (a title, a quota check).
    const main = Array.isArray(body.tools) && body.tools.length > 0;
    const reply: Reply = main ? script[Math.min(requests.length, script.length - 1)] : { text: 'ok' };
    if (main) requests.push({ body, raw });
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    const id = `id_${requests.length}_${Date.now()}`;
    if (kind === 'anthropic') {
      send('message_start', { message: { id, type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } });
      if ('tool' in reply) {
        send('content_block_start', { index: 0, content_block: { type: 'tool_use', id: `toolu_${requests.length}`, name: reply.tool, input: {} } });
        send('content_block_delta', { index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(reply.input) } });
      } else {
        send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
        send('content_block_delta', { index: 0, delta: { type: 'text_delta', text: reply.text } });
      }
      send('content_block_stop', { index: 0 });
      send('message_delta', { delta: { stop_reason: 'tool' in reply ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 5 } });
      send('message_stop', {});
    } else {
      send('response.created', { response: { id } });
      const item = 'tool' in reply
        ? { type: 'function_call', id: `fc_${id}`, call_id: `call_${id}`, name: reply.tool, arguments: JSON.stringify(reply.input) }
        : { type: 'message', id: `msg_${id}`, role: 'assistant', content: [{ type: 'output_text', text: reply.text }] };
      send('response.output_item.done', { output_index: 0, item });
      send('response.completed', { response: { id, usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15 } } });
    }
    res.end();
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return { requests, url: `http://127.0.0.1:${(server.address() as { port: number }).port}`, close: () => (server.closeAllConnections(), server.close()) };
}

const until = async (done: () => boolean, ms = 45_000) => {
  for (const end = Date.now() + ms; !done(); await new Promise((r) => setTimeout(r, 50))) if (Date.now() > end) throw Error('timed out');
};
/** About `chars` characters of conversation, with a marker in every reply. */
const history = (count: number, words: number) =>
  Array.from({ length: count }, (_, i) => [['user', `Question ${i}: ${'why '.repeat(words)}`], ['assistant', `Answer ${i} MARK-${i}. ${'because '.repeat(words)}`]] as [string, string][]).flat();

async function world(url: string, tokens: number) {
  let handoffs!: HandoffService;
  const approvals = new ApprovalMcpServer();
  const home = await mkdtemp(path.join(os.tmpdir(), 'milo-wire-home-'));
  const f = await cliServiceFixture({
    approvals,
    recover: (...a) => handoffs.recover(...a),
    makeClaudeTurn: (_exe, credential, options, cwd, onEvent, onExit) =>
      new ClaudeTurn(CLAUDE!, credential, options, cwd, onEvent, onExit, (file, args, env, dir) =>
        spawn(file, args, { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'], env: { ...env, HOME: home, USERPROFILE: home, ANTHROPIC_API_KEY: 'sk-ant-stand-in', ANTHROPIC_BASE_URL: url, NO_PROXY: '127.0.0.1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' } })),
  });
  const archive = new ContextArchive(path.join(f.root, 'elsewhere', 'records'));
  const project = path.join(f.root, 'project');
  await mkdir(project, { recursive: true });
  (f.service as any).root = () => ({ root: project, workspaceId: 'ws' });
  handoffs = new HandoffService(f.repo, { root: () => project, git: async () => ({ available: true, repository: false, root: project, branch: '', files: [] }) } as never, {
    runtimeOf: (id) => f.repo.chat(id).runtime as CodingRuntime,
    busy: (id) => f.service.busy(id),
    unsaved: () => 0,
    destination: async () => ({ blocked: null, contextWindow: tokens, windowSource: 'test', mode: null }),
    openCodeSession: () => null,
    archive,
  });
  const chat = (messages: [string, string][], runtime: string) => {
    const id = f.chat();
    f.repo.saveSetting(`chat.runtime/${id}`, runtime);
    for (const [role, text] of messages) f.repo.addRuntimeMessage(id, role as 'user', text, { runtime } as never);
    return id;
  };
  return { f, handoffs, project, archive, home, chat, close: async () => (approvals.close(), await f.close()) };
}

for (const mode of ['chat', 'work'] as const)
  test(`Claude Code (${mode}): takes the package, then reads an old answer from the record without asking`, { skip: !CLAUDE, timeout: 100_000 }, async () => {
    const script: Reply[] = [{ text: '' }];
    const api = await service('anthropic', script);
    const w = await world(api.url, 60_000);
    try {
      const id = w.chat(history(150, 200), 'codex');
      w.f.repo.saveSetting(`chat.mode/${id}`, mode);
      const p = await w.handoffs.prepare(id, 'ws', 'claude-code');
      assert.ok(!p.text.includes('MARK-3.'), 'an early answer does not fit');
      const record = p.checkpoint.record!.file;
      await w.handoffs.approve(p.id);
      script.splice(0, 1, mode === 'chat' ? { tool: 'Grep', input: { pattern: 'MARK-3\\.', path: record, output_mode: 'content', '-n': true } } : { tool: 'Bash', input: { command: `grep -n 'MARK-3[.]' "${record}"`, description: 'Search the record' } }, { tool: 'Read', input: { file_path: record, offset: 1, limit: 40 } }, { text: 'Found it.' });
      await w.f.service.send('claude-code', id, 'ws', 'What was answer 3?');
      await until(() => w.f.service.busy(id) === null);
      const last = w.f.repo.chat(id).messages.at(-1)!;
      assert.equal(last.content, 'Found it.', JSON.stringify(last.toolEvents));
      assert.ok(api.requests[0].raw.includes('MARK-149.'));
      const results = (n: number) => JSON.stringify(api.requests[n]?.body.messages.slice(1) ?? 'no request');
      assert.match(results(1), /MARK-3\./, results(1).slice(-1500));
      assert.match(results(2), /=== #1 · User/, results(2).slice(-1500));
      assert.doesNotMatch(api.requests[0].raw, /Co-Authored-By: Claude|Generated with \[Claude Code/i, 'no attribution lines are asked for');
      assert.equal((await w.f.service.state('claude-code', id)).approvals.length, 0);
    } finally {
      await w.close();
      api.close();
    }
  });

for (const mode of ['chat', 'work'] as const)
  test(`Claude Code (${mode}): searches a long PDF and looks at its pages and at a picture, without asking`, { skip: !CLAUDE, timeout: 100_000 }, async () => {
    const script: Reply[] = [{ text: '' }];
    const api = await service('anthropic', script);
    const w = await world(api.url, 200_000);
    try {
      const id = w.chat([], 'claude-code');
      w.f.repo.saveSetting(`chat.mode/${id}`, mode);
      const attachments = new AttachmentService(w.f.repo, path.join(w.f.root, 'attachments'));
      const given = await attachments.importPaths(id, ['timetable.pdf', 'scan.png'].map((n) => path.resolve('tests/fixtures/files', n)));
      const { files } = await attachments.forAgent(id, given.map((g) => g.id));
      const copy = files.find((x) => x.endsWith('text.md'))!;
      script.splice(0, 1, mode === 'chat' ? { tool: 'Grep', input: { pattern: 'Course 299', path: copy, output_mode: 'content' } } : { tool: 'Bash', input: { command: `grep -n 'Course 299' "${copy}"`, description: 'Search the text' } }, { tool: 'Read', input: { file_path: path.join(path.dirname(copy), 'page-014.jpg') } }, { tool: 'Read', input: { file_path: files.find((x) => x.endsWith('.png'))! } }, { text: 'Seen.' });
      await w.f.service.send('claude-code', id, 'ws', 'When is course 299?', async (can) => {
        const p = await attachments.forAgent(id, given.map((g) => g.id), can);
        return { ...p, saved: (message) => attachments.sentWith(id, message, p.refs) };
      });
      await until(() => w.f.service.busy(id) === null);
      const last = w.f.repo.chat(id).messages.at(-1)!;
      assert.equal(last.content, 'Seen.', JSON.stringify(last.toolEvents));
      const results = (n: number) => JSON.stringify(api.requests[n]?.body.messages.at(-1) ?? 'no request');
      assert.match(results(1), /CS F270/, results(1).slice(-1500));
      for (const n of [2, 3]) assert.match(results(n), /"type":"image"/, results(n).slice(0, 1500));
    } finally {
      await w.close();
      api.close();
    }
  });

test('Claude Code: 860,000 characters arrive whole, and a session it deleted starts again with the conversation', { skip: !CLAUDE, timeout: 100_000 }, async () => {
  const api = await service('anthropic', [{ text: 'Ready.' }]);
  const w = await world(api.url, 1_000_000);
  try {
    const id = w.chat(history(220, 310), 'codex');
    const p = await w.handoffs.prepare(id, 'ws', 'claude-code', { strategy: 'maximum' });
    assert.ok(p.text.length > 800_000 && p.checkpoint.compression.shortened === 0, String(p.text.length));
    await w.handoffs.approve(p.id);
    await w.f.service.send('claude-code', id, 'ws', 'Go on.');
    await until(() => w.f.service.busy(id) === null);
    assert.equal(w.f.repo.chat(id).messages.at(-1)!.content, 'Ready.');
    for (const i of [0, 110, 219]) assert.ok(api.requests[0].raw.includes(`MARK-${i}.`), String(i));

    const small = w.chat([['user', 'The project is called Heron.'], ['assistant', 'Noted.']], 'claude-code');
    w.f.repo.saveRuntimeSession({ chatId: small, runtime: 'claude-code', route: 'subscription', nativeId: '11111111-1111-4111-8111-111111111111', workspaceId: 'ws', directory: w.project, model: null, effort: null } as never);
    await w.f.service.send('claude-code', small, 'ws', 'What is it called?');
    await until(() => w.f.service.busy(small) === null);
    assert.equal(w.f.repo.chat(small).messages.at(-1)!.content, 'Ready.');
    assert.match(api.requests.at(-1)!.raw, /Milo context recovery[\s\S]*called Heron/);
  } finally {
    await w.close();
    api.close();
  }
});

test('Codex: a full package is accepted, and the record can be read from its read-only sandbox', { skip: !CODEX, timeout: 100_000 }, async () => {
  const script: Reply[] = [{ text: 'Ready.' }];
  const api = await service('openai', script);
  const w = await world(api.url, 60_000);
  const home = path.join(w.home, 'codex');
  await mkdir(home, { recursive: true });
  await writeFile(path.join(home, 'config.toml'), `model = "gpt-5.6"\nmodel_provider = "stand-in"\n[model_providers.stand-in]\nname = "Stand-in"\nbase_url = "${api.url}/v1"\nwire_api = "responses"\nrequires_openai_auth = false\n`);
  const server = new CodexAppServer(CODEX!, { route: 'subscription' }, () => {}, (file, args, env) =>
    spawn(file, args, { cwd: os.tmpdir(), stdio: ['pipe', 'pipe', 'pipe'], env: { ...env, HOME: w.home, USERPROFILE: w.home, CODEX_HOME: home, NO_PROXY: '127.0.0.1' } }));
  try {
    await server.start();
    const turns: any[] = [];
    const items: any[] = [];
    const asked: any[] = [];
    const allowed = new Set<string>();
    const events = {
      notification: (method: string, params: any) => {
        if (method === 'turn/completed') turns.push(params.turn);
        if (method === 'item/completed') items.push(params.item);
      },
      approval: async (request: any) => (readsOnly(allowed, String(request.params.command), 'unknown') ? ('accept' as const) : (asked.push(request), 'decline' as const)),
      question: async () => null,
    };
    const thread = await server.startThread(w.project, 'chat', null, events as never);
    // The largest package Milo sends (900,000 characters) plus the user's own message.
    await server.startTurn(thread, `${'word '.repeat(180_000)}THE-END`, 'chat', null, null);
    await until(() => turns.length === 1);
    assert.equal(turns[0].status, 'completed', JSON.stringify(turns[0].error));
    assert.ok(api.requests[0].raw.includes('THE-END'));

    const id = w.chat(history(150, 200), 'claude-code');
    const p = await w.handoffs.prepare(id, 'ws', 'codex');
    const record = p.checkpoint.record!.file;
    allowed.add(path.resolve(record).toLowerCase());
    await w.handoffs.approve(p.id);
    const shell = (api.requests[0].body.tools as any[]).map((t) => t.name).filter(Boolean);
    const tool = ['exec_command', 'shell_command', 'shell'].find((t) => shell.includes(t))!;
    assert.ok(tool, shell.join(', '));
    const command = process.platform === 'win32' ? `Select-String -Path "${record}" -Pattern "MARK-3\\."` : `grep -n -F MARK-3. ${record}`;
    script.splice(0, 1);
    while (script.length < api.requests.length) script.push({ text: '' });
    script.push({ tool, input: tool === 'exec_command' ? { cmd: command } : tool === 'shell' ? { command: ['bash', '-lc', command] } : { command } }, { text: 'Found it.' });
    const second = await server.startThread(w.project, 'chat', null, events as never);
    await server.startTurn(second, `${p.text}\n\nWhat was answer 3?`, 'chat', null, null);
    await until(() => turns.length === 2);
    const ran = items.find((i) => i.type === 'commandExecution');
    assert.equal(asked.length, 0, JSON.stringify(asked));
    assert.match(String(ran?.aggregatedOutput), /MARK-3\./, JSON.stringify(ran));
    // A picture of the message reaches the model as a picture.
    const third = await server.startThread(w.project, 'chat', null, events as never);
    script.push(...Array.from({ length: Math.max(0, api.requests.length + 1 - script.length) }, () => ({ text: 'Seen.' })));
    await server.startTurn(third, 'What does it say?', 'chat', null, null, [path.resolve('tests/fixtures/files/scan.png')]);
    await until(() => turns.length === 3);
    assert.match(api.requests.at(-1)!.raw, /"type":"input_image","image_url":"data:image\/png;base64,/);
  } finally {
    server.close();
    await w.close();
    api.close();
  }
});
