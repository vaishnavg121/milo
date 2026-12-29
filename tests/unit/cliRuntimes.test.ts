import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import os from 'node:os';
import path from 'node:path';
import { assertSafeArguments, assertSafeCodexPolicy, runtimeEnvironment } from '../../src/main/cliRuntimeEnv';
import { codexArguments, codexPolicies, CodexAppServer, validCodexLoginUrl } from '../../src/main/codexAppServer';
import { claudeArguments, ClaudeStreamParser, ClaudeTurn, claudeModels, type ClaudeEvent } from '../../src/main/claudeCodeRunner';
import { JsonLineRpc } from '../../src/main/jsonLineRpc';
import { ApprovalMcpServer } from '../../src/main/approvalMcp';
import { classifyClaudeError, claudeExit, classifyCodexError } from '../../src/main/cliRuntimeService';
import { findCli, detectCli } from '../../src/main/cliDiscovery';
import { Repository, migration1, migration2, migration3 } from '../../src/main/database';
import { schemas } from '../../src/shared/validation';

const FORBIDDEN = /dangerously|bypassPermissions|danger-full-access|dangerFullAccess|--yolo|full-auto|dontAsk/i;

test('environment allowlist drops every provider credential and routing variable', () => {
  const parent = {
    PATH: 'C:\\bin', SystemRoot: 'C:\\Windows', USERPROFILE: 'C:\\Users\\Someone', HTTPS_PROXY: 'http://proxy:8080',
    OPENAI_API_KEY: 'x', CODEX_API_KEY: 'x', CODEX_ACCESS_TOKEN: 'x', CODEX_HOME: 'D:\\elsewhere', OPENAI_BASE_URL: 'x',
    ANTHROPIC_API_KEY: 'x', ANTHROPIC_AUTH_TOKEN: 'x', ANTHROPIC_BASE_URL: 'x', CLAUDE_CODE_OAUTH_TOKEN: 'x',
    CLAUDE_CODE_USE_BEDROCK: '1', CLAUDE_CODE_USE_VERTEX: '1', AWS_BEARER_TOKEN_BEDROCK: 'x', ANTHROPIC_PROFILE: 'x',
    CLAUDECODE: '1', CLAUDE_CONFIG_DIR: 'x', GEMINI_API_KEY: 'x', MILO_TEST_DATA: 'x', ELECTRON_RUN_AS_NODE: '1',
  };
  for (const runtime of ['codex', 'claude-code'] as const) {
    const env = runtimeEnvironment(runtime, { route: 'subscription' }, parent);
    assert.deepEqual(Object.keys(env).sort(), ['DISABLE_AUTOUPDATER', 'HTTPS_PROXY', 'PATH', 'SystemRoot', 'USERPROFILE']);
  }
});

test('the API-key route adds only that runtime’s own credential', () => {
  const parent = { PATH: 'C:\\bin', ANTHROPIC_API_KEY: 'inherited', OPENAI_API_KEY: 'inherited' };
  const claude = runtimeEnvironment('claude-code', { route: 'api-key', key: 'milo-key' }, parent);
  assert.equal(claude.ANTHROPIC_API_KEY, 'milo-key');
  assert.equal(claude.OPENAI_API_KEY, undefined);
  const codex = runtimeEnvironment('codex', { route: 'api-key', key: 'milo-key', codexHome: 'C:\\Milo\\codex-profile' }, parent);
  // Codex receives the key over stdin, never in its environment.
  assert.equal(codex.OPENAI_API_KEY, undefined);
  assert.equal(codex.CODEX_API_KEY, undefined);
  assert.equal(codex.CODEX_HOME, 'C:\\Milo\\codex-profile');
  assert.throws(() => runtimeEnvironment('codex', { route: 'api-key', key: 'k' }, parent), /profile folder/);
  assert.throws(() => runtimeEnvironment('claude-code', { route: 'api-key', key: ' ' }, parent), /API key/);
});

test('no argument or policy builder can produce a dangerous mode', () => {
  for (const route of ['subscription', 'api-key'] as const) {
    const args = codexArguments(route);
    assert.ok(!args.some((a) => FORBIDDEN.test(a)), args.join(' '));
    for (const f of ['apps', 'plugins', 'computer_use', 'browser_use']) assert.ok(args.join(' ').includes(`--disable ${f}`));
    for (const mode of ['chat', 'work'] as const) {
      for (const resume of [false, true])
        for (const model of [null, 'opus', 'default'])
          for (const effort of [null, 'low', 'max', 'bogus']) {
            const a = claudeArguments({ route, mode, model, effort, sessionId: '0d8f8a52-3c1d-4c29-9a4a-1e0f3b1c2d3e', resume, mcpConfig: '{}' });
            assert.ok(!a.some((x) => FORBIDDEN.test(x)), a.join(' '));
            // v0.10.6: Chat mode is not Plan mode; it is read-only by its tool list.
            assert.equal(a[a.indexOf('--permission-mode') + 1], 'manual');
            assert.equal(a[a.indexOf('--setting-sources') + 1], '');
            assert.ok(a.includes('--strict-mcp-config'));
            assert.equal(a.includes('--bare'), route === 'api-key');
            assert.equal(a.includes('Read,Grep,Glob,WebSearch,WebFetch'), mode === 'chat');
            if (mode === 'chat') assert.ok(!/Edit|Write|Bash|Notebook/.test(a[a.indexOf('--tools') + 1]));
            assert.ok(!a.includes('bogus'));
          }
    }
  }
  for (const mode of ['chat', 'work'] as const) {
    const { thread, turn } = codexPolicies(mode, 'C:\\project');
    assert.equal(thread.sandbox, mode === 'work' ? 'workspace-write' : 'read-only');
    assert.equal(thread.approvalPolicy, 'untrusted');
    assert.equal(thread.approvalsReviewer, 'user');
    assert.equal(turn.sandboxPolicy.type, mode === 'work' ? 'workspaceWrite' : 'readOnly');
    assert.equal(turn.sandboxPolicy.networkAccess, false);
  }
});

test('forbidden flags and policies are rejected wherever they appear', () => {
  for (const bad of [
    ['--dangerously-skip-permissions'],
    ['--dangerously-bypass-approvals-and-sandbox'],
    ['--permission-mode', 'bypassPermissions'],
    ['--permission-mode', 'acceptEdits'],
    ['--permission-mode', 'auto'],
    ['--permission-mode', 'dontAsk'],
    ['--sandbox', 'danger-full-access'],
    ['-s', 'danger-full-access'],
    ['--ask-for-approval', 'never'],
    ['-a', 'never'],
    ['-c', 'approval_policy="never"'],
    ['--full-auto'],
    ['--yolo'],
  ])
    assert.throws(() => assertSafeArguments(bad), /Refusing/, bad.join(' '));
  assert.throws(() => assertSafeCodexPolicy({ sandbox: 'danger-full-access' }), /Refusing/);
  assert.throws(() => assertSafeCodexPolicy({ approvalPolicy: 'never' }), /Refusing/);
  assert.throws(() => assertSafeCodexPolicy({ sandboxPolicy: { type: 'dangerFullAccess' } }), /Refusing/);
  assert.throws(() => assertSafeCodexPolicy({ sandboxPolicy: { type: 'externalSandbox' } }), /Refusing/);
});

test('IPC schemas accept runtime choices only: no paths, commands or arguments', () => {
  const chat = '0d8f8a52-3c1d-4c29-9a4a-1e0f3b1c2d3e';
  assert.equal(schemas['cliRuntime.send'].safeParse({ runtime: 'codex', chatId: chat, text: 'hi' }).success, true);
  for (const bad of [
    { runtime: 'codex', chatId: chat, text: 'hi', args: ['--yolo'] },
    { runtime: 'shell', chatId: chat, text: 'hi' },
    { runtime: 'codex', chatId: chat, text: 'hi', cwd: 'C:\\' },
  ])
    assert.equal(schemas['cliRuntime.send'].safeParse(bad).success, false);
  assert.equal(schemas['cliRuntime.configure'].safeParse({ runtime: 'codex', chatId: chat, model: 'gpt; rm -rf' }).success, false);
  assert.equal(schemas['cliRuntime.terminal'].safeParse({ runtime: 'codex', purpose: 'interactive', command: 'cmd' }).success, false);
  assert.equal(schemas['cliRuntime.approve'].safeParse({ runtime: 'codex', chatId: chat, approvalId: chat, decision: 'acceptWithExecpolicyAmendment' }).success, false);
});

test('JSON-lines RPC answers server requests, ignores late replies and closes on malformed input', async () => {
  const toServer = new PassThrough(),
    fromServer = new PassThrough();
  const notes: string[] = [];
  let closed = '';
  const rpc = new JsonLineRpc(toServer, fromServer, {
    notification: (m) => notes.push(m),
    request: async (method) => ({ handled: method }),
    closed: (r) => (closed = r),
  });
  const sent: any[] = [];
  toServer.on('data', (d) => String(d).trim().split('\n').forEach((l) => sent.push(JSON.parse(l))));
  const answer = rpc.request('ping', {});
  await new Promise((r) => setImmediate(r));
  fromServer.write(JSON.stringify({ id: sent[0].id, result: { ok: 1 } }) + '\n');
  assert.deepEqual(await answer, { ok: 1 });
  fromServer.write(JSON.stringify({ id: 999, result: 'late' }) + '\n');
  fromServer.write(JSON.stringify({ method: 'turn/started', params: {} }) + '\n');
  fromServer.write(JSON.stringify({ id: 'srv-1', method: 'item/fileChange/requestApproval', params: {} }) + '\n');
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(notes, ['turn/started']);
  assert.deepEqual(sent.at(-1), { id: 'srv-1', result: { handled: 'item/fileChange/requestApproval' } });
  fromServer.write('not json\n');
  await new Promise((r) => setImmediate(r));
  assert.match(closed, /malformed/);
  await assert.rejects(rpc.request('again', {}), /not running/);
});

/** A fake `codex app-server` process (STUB) whose replies tests script. */
function fakeCodex(account: object, onRequest: (m: any, send: (o: object) => void) => void) {
  const stdin = new PassThrough(),
    stdout = new PassThrough(),
    stderr = new PassThrough();
  const child = Object.assign(new EventEmitter(), { stdin, stdout, stderr, kill: () => true, pid: 1 });
  const send = (o: object) => stdout.write(JSON.stringify(o) + '\n');
  let buffer = '';
  stdin.on('data', (d) => {
    buffer += d;
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const m = JSON.parse(buffer.slice(0, i));
      buffer = buffer.slice(i + 1);
      if (m.method === 'initialize') send({ id: m.id, result: {} });
      else if (m.method === 'mcpServerStatus/list') send({ id: m.id, result: { data: [{ name: 'user-mail' }, { name: 'browser-agent' }] } });
      else if (m.method === 'account/read') send({ id: m.id, result: { account } });
      else if (m.method === 'thread/start') send({ id: m.id, result: { thread: { id: 'thread-1' } } });
      else if (m.id !== undefined && !m.method) onRequest(m, send);
      else if (m.id !== undefined) onRequest(m, send);
    }
  });
  return child as any;
}

test('Codex shows its whole plan: its list is switched on, and the user’s own instructions stay', async () => {
  for (const reads of [true, false]) {
    const started: any[] = [];
    const child = fakeCodex({ type: 'chatgpt', planType: 'plus' }, (m, send) => {
      if (m.method === 'config/read') return send(reads ? { id: m.id, result: { config: { developer_instructions: 'USE-TABS' } } } : { id: m.id, error: { code: -1, message: 'no' } });
      if (m.method === 'thread/resume') { started.push(m.params); send({ id: m.id, result: {} }); }
    });
    const server = new CodexAppServer('C:\\codex.exe', { route: 'subscription' }, () => {}, () => child);
    child.stdin.on('data', (d: Buffer) => String(d).trim().split('\n').forEach((l) => { const m = JSON.parse(l); if (m.method === 'thread/start') started.push(m.params); }));
    await server.start();
    const events = { notification: () => {}, approval: async () => 'decline' as const };
    await server.startThread(os.tmpdir(), 'work', null, events, {}, undefined, true);
    await server.resumeThread('thread-1', os.tmpdir(), 'work', null, events, {}, undefined, true);
    await server.startThread(os.tmpdir(), 'work', null, events);
    assert.deepEqual(started.map((p) => p.config['tools.update_plan.enabled']), [true, true, undefined]);
    // When Milo cannot read the user's own instructions, it does not write over them.
    for (const p of started.slice(0, 2)) assert.match(p.developerInstructions || 'none', reads ? /^USE-TABS\n\n.*whole plan with your update_plan tool/ : /^none$/);
    assert.equal(started[2].developerInstructions, undefined);
  }
});

test('Codex adapter: tool isolation, route check and workspace containment for approvals', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-codex-unit-'));
  try {
    const requests: any[] = [];
    const replies: any[] = [];
    const child = fakeCodex({ type: 'chatgpt', planType: 'plus' }, (m) => (m.method ? requests.push(m) : replies.push(m)));
    const server = new CodexAppServer('C:\\codex.exe', { route: 'subscription' }, () => {}, () => child);
    child.stdin.on('data', (d: Buffer) => String(d).trim().split('\n').forEach((l) => { const m = JSON.parse(l); if (m.method === 'thread/start') requests.push(m); }));
    assert.equal((await server.start()).method, 'chatgpt');
    const asked: string[][] = [];
    await server.startThread(root, 'work', null, { notification: () => {}, approval: async (r) => (asked.push(r.paths), 'accept') });
    const start = requests.find((r) => r.method === 'thread/start');
    assert.deepEqual(start.params.config, { mcp_servers: { 'user-mail': { enabled: false }, 'browser-agent': { enabled: false } } });
    assert.equal(start.params.approvalPolicy, 'untrusted');
    const send = (o: object) => child.stdout.write(JSON.stringify(o) + '\n');
    // A file change outside the workspace is declined without asking.
    send({ method: 'item/started', params: { threadId: 'thread-1', turnId: 'u1', item: { type: 'fileChange', id: 'f1', changes: [{ path: path.join(root, '..', 'escape.txt'), diff: '', kind: { type: 'add' } }] } } });
    send({ id: 'a1', method: 'item/fileChange/requestApproval', params: { threadId: 'thread-1', turnId: 'u1', itemId: 'f1', startedAtMs: 0 } });
    // A rename whose target leaves the workspace is declined too.
    send({ method: 'item/started', params: { threadId: 'thread-1', turnId: 'u1', item: { type: 'fileChange', id: 'f2', changes: [{ path: 'a.py', diff: '', kind: { type: 'update', move_path: 'C:\\Windows\\a.py' } }] } } });
    send({ id: 'a2', method: 'item/fileChange/requestApproval', params: { threadId: 'thread-1', turnId: 'u1', itemId: 'f2', startedAtMs: 0 } });
    // Unknown targets cannot be checked, so they are declined.
    send({ id: 'a3', method: 'item/fileChange/requestApproval', params: { threadId: 'thread-1', turnId: 'u1', itemId: 'unknown', startedAtMs: 0 } });
    // An edit inside the workspace reaches the user.
    send({ method: 'item/started', params: { threadId: 'thread-1', turnId: 'u1', item: { type: 'fileChange', id: 'f3', changes: [{ path: 'calc.py', diff: '', kind: { type: 'add' } }] } } });
    send({ id: 'a4', method: 'item/fileChange/requestApproval', params: { threadId: 'thread-1', turnId: 'u1', itemId: 'f3', startedAtMs: 0 } });
    // Approvals for an unknown thread are declined.
    send({ id: 'a5', method: 'item/commandExecution/requestApproval', params: { threadId: 'other', turnId: 'x', itemId: 'c', startedAtMs: 0 } });
    await new Promise((r) => setTimeout(r, 100));
    const decision = (id: string) => replies.find((r) => r.id === id)?.result?.decision;
    assert.equal(decision('a1'), 'decline');
    assert.equal(decision('a2'), 'decline');
    assert.equal(decision('a3'), 'decline');
    assert.equal(decision('a4'), 'accept');
    assert.equal(decision('a5'), 'decline');
    assert.deepEqual(asked, [[path.join(root, 'calc.py')]]);
    server.close();

    // The route must match: an API-key account on the subscription route is refused.
    const wrong = new CodexAppServer('C:\\codex.exe', { route: 'subscription' }, () => {}, () => fakeCodex({ type: 'apiKey' }, () => {}));
    await assert.rejects(wrong.start(), /Nothing was sent/);
    wrong.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('Codex sign-in: a late answer for a cancelled sign-in does not end the next one', async () => {
  let logins = 0;
  const child = fakeCodex({ type: 'chatgpt', planType: 'plus' }, (m, send) => {
    if (m.method === 'account/login/start') send({ id: m.id, result: { authUrl: 'https://auth.openai.com/x', loginId: `login-${++logins}` } });
    if (m.method === 'account/login/cancel') send({ id: m.id, result: { status: 'canceled' } });
  });
  const server = new CodexAppServer('C:\\codex.exe', { route: 'subscription' }, () => {}, () => child);
  await server.start();
  const first = await server.startChatgptLogin();
  await server.cancelLogin(first.loginId);
  assert.equal((await first.done).ok, false);
  const second = await server.startChatgptLogin();
  const completed = (loginId: string, success: boolean) => child.stdout.write(JSON.stringify({ method: 'account/login/completed', params: { loginId, success, error: success ? null : 'Login was not completed' } }) + '\n');
  completed(first.loginId, false);
  completed(second.loginId, true);
  assert.deepEqual(await second.done, { ok: true, error: '' });
  server.close();
});

test('recorded Codex 0.172.0 turn (fixture, secrets scrubbed) reaches only its own thread', async () => {
  const lines = (await readFile('tests/fixtures/codex/recorded-turn-0.172.0.jsonl', 'utf8')).trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(!/sk-[a-z0-9]{10}|eyJ[A-Za-z0-9]{10}|@gmail|Users[\\/]+(?!<user>)\w/i.test(JSON.stringify(lines)));
  const notes = lines.filter((l) => l.method);
  const threadId = notes.find((n) => n.params?.threadId)?.params.threadId;
  const child = fakeCodex({ type: 'chatgpt', planType: 'plus' }, () => {});
  const server = new CodexAppServer('C:\\codex.exe', { route: 'subscription' }, () => {}, () => child);
  await server.start();
  const seen: string[] = [];
  const root = os.tmpdir();
  // Resume the recorded thread id so its events are routed to this listener.
  child.stdin.on('data', (d: Buffer) => String(d).trim().split('\n').forEach((l) => { const m = JSON.parse(l); if (m.method === 'thread/resume') child.stdout.write(JSON.stringify({ id: m.id, result: {} }) + '\n'); }));
  await server.resumeThread(threadId, root, 'work', null, { notification: (m) => seen.push(m), approval: async () => 'decline' });
  for (const n of notes) child.stdout.write(JSON.stringify({ method: n.method, params: n.params }) + '\n');
  child.stdout.write(JSON.stringify({ method: 'item/agentMessage/delta', params: { threadId: 'someone-else', turnId: 't', itemId: 'i', delta: 'leak' } }) + '\n');
  await new Promise((r) => setTimeout(r, 50));
  const expected = notes.filter((n) => n.params?.threadId === threadId).map((n) => n.method);
  assert.deepEqual(seen, expected);
  assert.ok(seen.includes('turn/completed') && seen.includes('item/agentMessage/delta') && seen.includes('serverRequest/resolved'));
  server.close();
});

test('approval MCP server: per-run secret paths, tools/list and allow/deny answers', async () => {
  const server = new ApprovalMcpServer();
  const seen: string[] = [];
  const { config, release } = await server.register(async (r) => (seen.push(r.toolName), r.toolName === 'Bash' ? { behavior: 'deny', message: 'no' } : { behavior: 'allow' }));
  const url = JSON.parse(config).mcpServers.milo.url as string;
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/mcp\/[0-9a-f]{48}$/);
  const post = (body: object, target = url) => fetch(target, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }, url.replace(/[0-9a-f]{48}$/, '0'.repeat(48)))).status, 404);
  assert.equal((await fetch(url)).status, 405);
  const init = await (await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } })).json();
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.equal((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  const tools = await (await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).json();
  assert.equal(tools.result.tools[0].name, 'approve');
  const call = async (tool: string) =>
    JSON.parse((await (await post({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'approve', arguments: { tool_name: tool, input: { file_path: 'a.py' } } } })).json()).result.content[0].text);
  assert.deepEqual(await call('Edit'), { behavior: 'allow', updatedInput: { file_path: 'a.py' } });
  assert.deepEqual(await call('Bash'), { behavior: 'deny', message: 'no' });
  assert.deepEqual(seen, ['Edit', 'Bash']);
  release();
  assert.equal((await post({ jsonrpc: '2.0', id: 4, method: 'tools/list' })).status, 404);
  server.close();
});

test('Claude Code stream-json parser (STUB fixture in the documented format) never duplicates text', () => {
  const p = new ClaudeStreamParser();
  const lines = [
    { type: 'system', subtype: 'init', session_id: 's-1', model: 'claude-opus' },
    { type: 'stream_event', event: { type: 'message_start', message: { id: 'm1' } } },
    { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: 'plan' } } },
    { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hel' } } },
    { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'lo' } } },
    { type: 'assistant', message: { id: 'm1', content: [{ type: 'text', text: 'Hello' }, { type: 'tool_use', id: 'tu1', name: 'Edit', input: { file_path: 'a.py' } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'tu1', content: 'ok', is_error: false }] } },
    { type: 'assistant', message: { id: 'm2', content: [{ type: 'text', text: 'Done.' }] } },
    { type: 'result', subtype: 'success', is_error: false, result: 'Done.', usage: { input_tokens: 100, cache_read_input_tokens: 50, output_tokens: 20 }, modelUsage: { x: { contextWindow: 200000 } } },
  ];
  const events = lines.flatMap((l) => p.parse(JSON.stringify(l)));
  assert.equal(events.filter((e) => e.type === 'text').map((e) => (e as any).delta).join(''), 'HelloDone.');
  assert.deepEqual(events.find((e) => e.type === 'init'), { type: 'init', sessionId: 's-1', model: 'claude-opus' });
  assert.ok(events.some((e) => e.type === 'tool' && e.name === 'Edit'));
  assert.ok(events.some((e) => e.type === 'toolResult' && e.text === 'ok'));
  assert.deepEqual((events.at(-1) as any).usage, { input: 150, output: 20, context: null, contextWindow: 200000 });
  assert.deepEqual(p.parse('warning: not json'), []);
  assert.ok(claudeModels().every((m) => !m.verified), 'aliases are not verified until used');
});

test('provider errors map to Milo’s classes only from typed or recognisable data', () => {
  assert.equal(classifyCodexError({ message: 'x', codexErrorInfo: 'usageLimitExceeded' }).kind, 'quota');
  assert.equal(classifyCodexError({ message: 'x', codexErrorInfo: 'rateLimitExceeded' }).kind, 'rate-limit');
  assert.equal(classifyCodexError({ message: 'x', codexErrorInfo: 'unauthorized' }).kind, 'authentication');
  assert.equal(classifyCodexError({ message: 'x', codexErrorInfo: { httpConnectionFailed: { httpStatusCode: null } } }).kind, 'network');
  assert.equal(classifyCodexError({ message: 'x', codexErrorInfo: 'projectSpendLimitExceeded' }).kind, 'billing');
  assert.equal(classifyCodexError({ message: '429 something' }).kind, 'runtime', 'an untyped 429 is not called quota');
  assert.equal(classifyClaudeError('Not logged in · Please run /login').kind, 'authentication');
  assert.equal(classifyClaudeError('Claude usage limit reached').kind, 'quota');
  assert.equal(classifyClaudeError('Something odd').kind, 'runtime');
  assert.equal(classifyCodexError({ message: 'x', codexErrorInfo: 'rateLimitExceeded' }).resetAt, null, 'unknown reset stays unknown');
});

test('CLI discovery: default folder without PATH, no fallback from a chosen path, names validated', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "milo cli Ünïcode 'disc' "));
  try {
    const local = path.join(root, 'AppData', 'Local');
    const codexBin = path.join(local, 'Programs', 'OpenAI', 'Codex', 'bin');
    await mkdir(codexBin, { recursive: true });
    await writeFile(path.join(codexBin, 'codex.exe'), 'stub');
    const found = await findCli('codex', { env: { LOCALAPPDATA: local, PATH: '' }, userPath: [], systemPath: [] });
    assert.deepEqual(found, { path: path.join(codexBin, 'codex.exe'), source: 'default', error: '' });
    const viaUser = await findCli('codex', { env: { PATH: '' }, userPath: ['relative\\dir', codexBin], systemPath: [] });
    assert.equal(viaUser.source, 'user-path');
    const missing = await findCli('codex', { configuredPath: path.join(root, 'gone', 'codex.exe'), env: { LOCALAPPDATA: local, PATH: '' }, userPath: [], systemPath: [] });
    assert.equal(missing.path, null);
    assert.match(missing.error, /unavailable/);
    const wrongName = await findCli('claude-code', { configuredPath: path.join(codexBin, 'codex.exe') });
    assert.match(wrongName.error, /claude\.exe/);
    const claudeBin = path.join(root, '.local', 'bin');
    await mkdir(claudeBin, { recursive: true });
    await writeFile(path.join(claudeBin, 'claude.exe'), 'stub');
    assert.equal((await findCli('claude-code', { env: { PATH: '' }, home: root, userPath: [], systemPath: [] })).source, 'default');
    const detected = await detectCli('codex', null, async () => ({ path: path.join(codexBin, 'codex.exe'), source: 'default', error: '' }), async () => 'codex-cli 0.172.0\n');
    assert.equal(detected.version, '0.172.0');
    const broken = await detectCli('codex', null, async () => ({ path: path.join(codexBin, 'codex.exe'), source: 'default', error: '' }), async () => { throw Error('cannot run'); });
    assert.equal(broken.installed, false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('migration 4 upgrades a populated v3 database without changing existing data', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'milo-migration-'));
  const file = path.join(dir, 'milo.sqlite');
  let opened: Repository | null = null;
  try {
    // A real-shaped v3 database: projects, chats, messages, OpenCode sessions and settings.
    const db = new DatabaseSync(file);
    db.exec(migration1);
    db.exec(migration2);
    db.exec(migration3);
    db.exec('PRAGMA user_version=3');
    const at = '2026-11-01T00:00:00.000Z';
    db.prepare('INSERT INTO projects(id,name,directory,createdAt,updatedAt) VALUES(?,?,?,?,?)').run('p1', 'Calculator', 'D:\\calc', at, at);
    db.prepare('INSERT INTO chats VALUES(?,?,?,?,?,?)').run('c1', 'Old chat', 'p1', 0, at, at);
    db.prepare('INSERT INTO messages(id,chatId,content,role,createdAt) VALUES(?,?,?,?,?)').run('m1', 'c1', 'hello', 'user', at);
    db.prepare('INSERT INTO settings VALUES(?,?)').run('chat.runtime/c1', '"antigravity"');
    const snapshot = (d: DatabaseSync) =>
      JSON.stringify(['chats', 'messages', 'settings', 'projects', 'agent_sessions'].map((t) => d.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all()));
    const before = snapshot(db);
    db.close();
    const repo = new Repository(file);
    opened = repo;
    assert.equal(snapshot(repo.db), before, 'existing rows are unchanged');
    assert.equal((repo.db.prepare('PRAGMA user_version').get() as any).user_version, 9);
    repo.saveRuntimeSession({ chatId: 'c1', runtime: 'codex', route: 'subscription', nativeId: 'thread-1', workspaceId: null, directory: 'D:\\calc', model: 'gpt', effort: 'low' });
    assert.equal(repo.runtimeSession('c1')?.nativeId, 'thread-1');
    assert.throws(() => repo.saveMessage('c1', 'note'), /connected/);
    repo.addRuntimeMessage('c1', 'assistant', 'answer', { modelId: 'gpt', toolEvents: [{ id: 'x' }] });
    assert.equal(repo.chat('c1').messages.at(-1)?.content, 'answer');
    assert.throws(() => repo.db.prepare("INSERT INTO runtime_sessions(chatId,runtime,route,createdAt,updatedAt) VALUES('c1','other','subscription','a','a')").run());
    repo.close();
    opened = null;
    // Reopening is a no-op at the current version (5).
    const again = new Repository(file);
    assert.equal(again.runtimeSession('c1')?.model, 'gpt');
    again.close();
  } finally {
    opened?.close();
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test('Codex sign-in URLs are opened only on OpenAI hosts over HTTPS', () => {
  assert.ok(validCodexLoginUrl('https://auth.openai.com/oauth/authorize?x=1'));
  for (const bad of ['http://auth.openai.com/x', 'https://auth.openai.com.evil.test/x', 'https://user@auth.openai.com/x', 'https://evil.test/x', 'javascript:alert(1)'])
    assert.equal(validCodexLoginUrl(bad), null, bad);
});

function claudeProcess() {
  const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), kill: () => true });
  const events: ClaudeEvent[] = [];
  const exits: [number | null, boolean][] = [];
  const turn = new ClaudeTurn(
    'claude', { route: 'subscription' }, { route: 'subscription', mode: 'chat', model: null, effort: null, sessionId: 's', resume: false, mcpConfig: '{}' }, os.tmpdir(),
    (event) => events.push(event), (code, gotResult) => exits.push([code, gotResult]), (() => child) as never,
  );
  turn.start('Hello');
  return { child, events, exits, turn };
}
const claudeResult = JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'Whole reply.' });

test('Claude Code that ends by itself says why, without colours, stack lines or keys', async () => {
  assert.equal(claudeExit(1, '\u001b[31mError: EPERM: operation not permitted, open settings\u001b[0m\n    at Object.open (node:fs:1:1)\n\nNode.js v24.1.0\n'), 'Claude Code stopped before it answered: Error: EPERM: operation not permitted, open settings');
  assert.match(claudeExit(1), /gave no reason \(code 1\)\. Send the message again/);
  assert.ok(!claudeExit(1, 'Error: bad key sk-abcdefghijklmnop1234').includes('abcdefghijklmnop'));
  let why = '';
  const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), kill: () => true });
  new ClaudeTurn('claude', { route: 'subscription' }, { route: 'subscription', mode: 'chat', model: null, effort: null, sessionId: 's', resume: false, mcpConfig: '{}' }, os.tmpdir(), () => {}, (_code, _got, said) => (why = said || ''), (() => child) as never).start('Hello');
  child.stderr.write('Error: out of memory\n');
  await new Promise((r) => setTimeout(r, 20));
  child.emit('close', 1);
  assert.equal(why, 'Error: out of memory\n');
});

test('Claude Code output that arrives after the process exits still completes the turn', async () => {
  const { child, events, exits } = claudeProcess();
  child.emit('exit', 0);
  assert.deepEqual(exits, [], 'the turn waits for the rest of the output');
  child.stdout.end(claudeResult); // No trailing newline either.
  await new Promise((r) => child.stdout.once('end', r));
  child.emit('close', 0);
  assert.equal(events.at(-1)?.type, 'result');
  assert.deepEqual(exits, [[0, true]]);
});

test('a Claude Code turn ends even when its output is held open, and at once after Stop', async () => {
  const held = claudeProcess();
  held.child.emit('exit', 1);
  await new Promise((r) => setTimeout(r, 2300));
  assert.deepEqual(held.exits, [[1, false]]);
  held.child.emit('close', 1);
  assert.equal(held.exits.length, 1);
  const stopped = claudeProcess();
  stopped.turn.stopped = true;
  stopped.child.emit('exit', null);
  assert.deepEqual(stopped.exits, [[null, false]]);
});
