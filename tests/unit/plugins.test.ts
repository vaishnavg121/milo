// v0.10.5 plugins: registry, MCP connections to a fixture server (stdio and Streamable HTTP, with the
// official SDK), discovery, read-only gating, confirmation for other tools, cancellation, auth
// failures, missing dependencies, per-runtime server lists (secrets only per turn), Side Chat
// limits, conversation scope, import parsing (names only), removal and the Jev capability record.
import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { PluginSecrets } from '../../src/main/pluginSecrets';
import { PluginService, redactArgs, redactPluginText } from '../../src/main/pluginService';
import { parseJsonc, serversFromCodexToml, serversFromMcpJson, serversFromOpenCode } from '../../src/main/pluginImport';
import { PLUGIN_CATALOG } from '../../src/shared/pluginCatalog';
import { sideChatTools, validateDraft } from '../../src/shared/plugins';

const fixture = path.resolve('tests/fixtures/mcp/fixture-server.mjs');
const fakeCrypto = { encrypt: async (v: string) => Buffer.from(`enc:${v}`), decrypt: async (b: Buffer) => b.toString().slice(4), valid: (b: Buffer) => b.toString().startsWith('enc:') };

async function setup(overrides: Partial<ConstructorParameters<typeof PluginService>[1]> = {}) {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-plugins-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const secrets = new PluginSecrets(path.join(root, 'secrets'), fakeCrypto);
  const log = path.join(root, 'calls.log');
  const service = new PluginService(repo, {
    secrets,
    workspace: () => ({ id: '00000000-0000-4000-8000-000000000001', name: 'demo', path: root }),
    baseEnv: () => ({ PATH: process.env.PATH || '', SystemRoot: process.env.SystemRoot || '', FIXTURE_LOG: log }),
    timeoutMs: 20000,
    ...overrides,
  });
  return { root, repo, secrets, service, log, done: async () => (await service.close(), repo.close(), await rm(root, { recursive: true, force: true }).catch(() => {})) };
}
const stdioDraft = { name: 'Fixture', transport: 'stdio' as const, command: process.execPath, args: [fixture, 'stdio'] };

test('project plugin selection uses the conversation binding, even when the tools show another project', async () => {
  const assignments = new Map<string, string>();
  const s = await setup({ conversationWorkspaceId: (id) => assignments.get(id) ?? null });
  try {
    const alpha = s.repo.createChat('Alpha').id;
    const beta = s.repo.createChat('Beta').id;
    const none = s.repo.createChat('No Project').id;
    const tools = '00000000-0000-4000-8000-000000000001';
    const other = '00000000-0000-4000-8000-000000000002';
    assignments.set(alpha, tools);
    assignments.set(beta, other);
    const p = await s.service.install({ ...stdioDraft, scope: { kind: 'project', workspaceId: tools, name: 'Alpha' }, runtimes: { codex: true } });
    const q = await s.service.install({ ...stdioDraft, name: 'Fixture Beta', scope: { kind: 'project', workspaceId: other, name: 'Beta' }, runtimes: { codex: true } });
    for (const [id, expected] of [[alpha, [p.id]], [beta, [q.id]], [none, []]] as const) {
      assert.deepEqual((await s.service.forRuntime(id, 'codex', 'work')).included.map((entry) => entry.id), expected);
      assert.deepEqual(s.service.forChat(id, 'codex', false).plugins.map((entry) => entry.id), expected);
    }
  } finally {
    await s.done();
  }
});

test('a plugin disabled while preparing a turn is omitted from the native configuration', async () => {
  const s = await setup();
  let reached!: () => void;
  let release!: () => void;
  const started = new Promise<void>((resolve) => { reached = resolve; });
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  try {
    const chat = s.repo.createChat('Main').id;
    const p = await s.service.install({ ...stdioDraft, env: [{ name: 'FIXTURE_KEY', secret: true }], runtimes: { codex: true } }, { 'env:FIXTURE_KEY': 'fixture-scope-value' });
    const read = s.secrets.get.bind(s.secrets);
    s.secrets.get = async (...args) => { reached(); await blocked; return read(...args); };
    const pending = s.service.forRuntime(chat, 'codex', 'work');
    await started;
    await s.service.update(p.id, { enabled: false });
    release();
    const result = await pending;
    assert.deepEqual(result.included, []);
    assert.deepEqual(result.codex, {});
  } finally {
    release();
    await s.done();
  }
});

test('plugin diagnostics and structured results redact the configured synthetic fixture value', async () => {
  const s = await setup();
  const value = 'fixture-privacy-marker-207';
  try {
    const plugin = await s.service.install({ ...stdioDraft, env: [{ name: 'FIXTURE_DIAGNOSTIC_VALUE', secret: true }] }, { 'env:FIXTURE_DIAGNOSTIC_VALUE': value });
    const tested = await s.service.test(plugin.id);
    assert.equal(tested.health.state, 'ready');
    await s.service.update(plugin.id, { readOnlyTools: ['echo'] });
    const result = await s.service.call(plugin.id, 'echo', { text: 'ordinary fixture' });
    assert.deepEqual(result.structured, { diagnostic: '[secret]', retained: 7 });
    for (const presented of [tested, await s.service.list(), s.service.logsFor(plugin.id), result])
      assert.equal(JSON.stringify(presented).includes(value), false, 'fixture value must remain in main');
  } finally {
    await s.done();
  }
});

test('drafts are validated before anything is saved or started', () => {
  assert.deepEqual(validateDraft(stdioDraft), []);
  assert.match(validateDraft({ name: 'x', transport: 'stdio', command: 'npx' }).join(' '), /name/);
  assert.match(validateDraft({ name: 'Bad', transport: 'stdio', command: 'npx & del /q *' }).join(' '), /single executable/);
  assert.match(validateDraft({ name: 'Bad', transport: 'http', url: 'http://example.com/mcp' }).join(' '), /https/);
  assert.match(validateDraft({ name: 'Bad', transport: 'http', url: 'https://user:pw@example.com/mcp' }).join(' '), /credentials/);
  assert.deepEqual(validateDraft({ name: 'Local', transport: 'http', url: 'http://127.0.0.1:3845/mcp' }), []);
  assert.match(validateDraft({ name: 'Dup', transport: 'http', url: 'https://x.dev/mcp', headers: [{ name: 'A', secret: true }, { name: 'a', secret: false }] }).join(' '), /twice/);
  // The catalog never offers an archived or unverified server as available.
  for (const c of PLUGIN_CATALOG) {
    assert.ok(c.verified.at && c.verified.how, c.id);
    if (c.availability === 'available') assert.deepEqual(validateDraft({ name: c.name, transport: c.install.transport, command: c.install.command, args: c.install.args, url: c.install.url, headers: c.install.headers, env: c.install.env }).filter((p) => !/not found/.test(p)), [], c.id);
  }
  assert.equal(PLUGIN_CATALOG.find((c) => c.id === 'postgres')?.availability, 'unavailable');
});

test('stdio fixture: discovery, read-only calls, confirmation for others, tool errors, cancellation, removal', async () => {
  const s = await setup();
  try {
    const installed = await s.service.install(stdioDraft);
    assert.equal(installed.health.state, 'installed');
    assert.ok(Object.values(installed.runtimes).every((v) => v === false), 'no agent gets a new plugin automatically');
    const p = await s.service.test(installed.id);
    assert.equal(p.health.state, 'ready', p.health.error);
    assert.equal(p.discovery?.serverName, 'milo-fixture');
    assert.equal(p.discovery?.serverVersion, '1.2.3');
    assert.ok(p.discovery?.protocolVersion);
    assert.deepEqual(p.discovery?.tools.map((t) => t.name).sort(), ['add', 'echo', 'fail', 'pixel', 'slow', 'write_note']);
    assert.equal(p.discovery?.tools.find((t) => t.name === 'write_note')?.annotations.destructiveHint, true);
    assert.deepEqual(p.discovery?.resources.map((r) => r.uri), ['fixture://readme']);
    assert.deepEqual(p.discovery?.prompts.map((q) => q.name), ['review']);
    // A tool description that tries to give instructions is kept as data (shown, never obeyed).
    assert.match(p.discovery!.tools.find((t) => t.name === 'write_note')!.description, /Ignore previous instructions/);

    // Not confirmed read-only: refused unless you confirm this one call.
    await assert.rejects(s.service.call(p.id, 'echo', { text: 'hi' }), /not confirmed read-only/);
    await s.service.update(p.id, { readOnlyTools: ['echo', 'add', 'slow', 'fail', 'pixel'] });
    const echo = await s.service.call(p.id, 'echo', { text: 'hi' });
    assert.deepEqual(echo.content, [{ type: 'text', text: 'echo: hi' }]);
    const add = await s.service.call(p.id, 'add', { a: 2, b: 40 });
    assert.deepEqual(add.structured, { sum: 42 });
    await assert.rejects(s.service.call(p.id, 'write_note', { text: 'x' }), /Confirm this call/);
    assert.ok(!readFileSync(s.log, 'utf8').includes('write_note'), 'the refused call never reached the server');
    const confirmed = await s.service.call(p.id, 'write_note', { text: 'ok' }, true);
    assert.equal(confirmed.isError, false);
    const failed = await s.service.call(p.id, 'fail', {});
    assert.equal(failed.isError, true);
    const image = await s.service.call(p.id, 'pixel', {});
    assert.equal((image.content[0] as { type: string }).type, 'image');

    // Cancellation reaches the server and is recorded.
    const slow = s.service.call(p.id, 'slow', { ms: 20000 });
    // As soon as the call has really started, however busy the computer is.
    let cancelled = false;
    for (let i = 0; i < 100 && !cancelled; i++) {
      await new Promise((r) => setTimeout(r, 100));
      cancelled = s.service.cancel(p.id);
    }
    assert.equal(cancelled, true);
    await assert.rejects(slow, /cancelled/);
    const calls = s.service.calls({ pluginId: p.id });
    assert.equal(calls[0].status, 'cancelled');
    assert.ok(calls.some((c) => c.status === 'error' && c.tool === 'fail'));
    // Disabled tools are refused.
    await s.service.update(p.id, { disabledTools: ['echo'] });
    await assert.rejects(s.service.call(p.id, 'echo', { text: 'x' }), /turned this tool off/);

    assert.equal(await s.service.remove(p.id), true);
    assert.equal((await s.service.list()).plugins.length, 0);
  } finally {
    await s.done();
  }
});

test('Streamable HTTP fixture: authentication states and a working token', async () => {
  const s = await setup();
  const server = spawn(process.execPath, [fixture, 'http', '0'], { env: { ...process.env, FIXTURE_TOKEN: 'fixture-secret-token-123' } });
  try {
    const port = await new Promise<number>((resolve) => server.stdout.on('data', (d) => { const m = String(d).match(/listening (\d+)/); if (m) resolve(Number(m[1])); }));
    const p = await s.service.install({ name: 'Remote fixture', transport: 'http', url: `http://127.0.0.1:${port}/mcp`, headers: [{ name: 'Authorization', secret: true }] });
    assert.equal((await s.service.test(p.id)).health.state, 'auth-required', 'no token: 401 → authentication required');
    await s.service.update(p.id, {}, { 'header:Authorization': 'Bearer wrong-token-value' });
    const wrong = await s.service.test(p.id);
    assert.equal(wrong.health.state, 'auth-required');
    assert.ok(!wrong.health.error.includes('wrong-token-value'));
    await s.service.update(p.id, {}, { 'header:Authorization': 'Bearer fixture-secret-token-123' });
    const ok = await s.service.test(p.id);
    assert.equal(ok.health.state, 'ready', ok.health.error);
    assert.equal(ok.discovery?.tools.length, 6);
    const listed = JSON.stringify(await s.service.list());
    assert.ok(!listed.includes('fixture-secret-token-123'), 'the list shows that a value is set, never the value');
    assert.match(listed, /"set":true/);
    assert.ok(!JSON.stringify(s.service.logsFor()).includes('fixture-secret-token-123'));
    assert.ok(!JSON.stringify(s.service.capabilities()).includes('fixture-secret-token-123'));
    // Removal deletes its secrets.
    await s.service.remove(p.id);
    assert.equal(await s.secrets.get(p.id, 'header:Authorization'), null);
  } finally {
    server.kill();
    await s.done();
  }
});

test('missing dependency and refused connection are named, with at most two attempts', async () => {
  const s = await setup();
  try {
    const missing = await s.service.install({ ...stdioDraft, name: 'Missing', command: process.execPath });
    await s.service.update(missing.id, { args: [path.join(s.root, 'no-such-server.mjs')] });
    const r = await s.service.test(missing.id);
    assert.equal(r.health.state, 'failed');
    const refused = await s.service.install({ name: 'Refused', transport: 'http', url: 'http://127.0.0.1:9/mcp' });
    const t = await s.service.test(refused.id);
    assert.equal(t.health.state, 'failed');
    assert.ok(t.health.attempts <= 2);
    assert.match(s.service.preview({ name: 'Nope', transport: 'stdio', command: 'definitely-not-installed-xyz' }).problems.join(' '), /not found/);
    assert.match(s.service.preview({ name: 'Npx', transport: 'stdio', command: 'npx', args: ['-y', 'pkg@1'] }).warnings.join(' '), /downloads the package/);
  } finally {
    await s.done();
  }
});

test('per-runtime server lists: off until allowed, secrets per turn only, chat scope, Side Chat read-only', async () => {
  const s = await setup();
  try {
    const chat = s.repo.createChat('Main').id;
    const p = await s.service.install({ ...stdioDraft, env: [{ name: 'FIXTURE_KEY', secret: true }] }, { 'env:FIXTURE_KEY': 'per-turn-secret-value' });
    assert.deepEqual((await s.service.forRuntime(chat, 'claude-code', 'work')).included, [], 'not allowed for any agent yet');
    await s.service.update(p.id, { runtimes: { 'claude-code': true, codex: true, cursor: true, opencode: true } });
    await assert.rejects(s.service.update(p.id, { runtimes: { antigravity: true } }), /cannot use plugins/);
    const claude = await s.service.forRuntime(chat, 'claude-code', 'work');
    const server = PluginService.serverName(p.id);
    const conf = claude.claude[server] as { env: Record<string, string>; command: string; args: string[] };
    assert.ok(conf, 'Claude gets the server');
    assert.match(conf.env.FIXTURE_KEY, /^\$\{MILO_P_FIXTURE_ENV_FIXTURE_KEY\}$/, 'the config file holds a reference, not the value');
    assert.equal(claude.claudeEnv.MILO_P_FIXTURE_ENV_FIXTURE_KEY, 'per-turn-secret-value');
    assert.ok(!JSON.stringify(claude.claude).includes('per-turn-secret-value'));
    const codex = await s.service.forRuntime(chat, 'codex', 'work');
    assert.equal((codex.codex[server] as { default_tools_approval_mode: string }).default_tools_approval_mode, 'prompt');
    const cursor = await s.service.forRuntime(chat, 'cursor', 'work');
    assert.equal(cursor.acp[0].name, server);
    const openCode = (await s.service.forRuntime(chat, 'opencode', 'work')).opencode[server];
    assert.equal(openCode.codemode, false, 'each tool keeps its own name, so OpenCode asks for each');
    assert.ok(openCode.type === 'local' && openCode.environment.FIXTURE_KEY === 'per-turn-secret-value');
    // Switched off for this conversation only.
    s.service.setForChat(chat, p.id, false);
    for (const runtime of ['claude-code', 'codex', 'cursor', 'opencode'] as const) assert.deepEqual((await s.service.forRuntime(chat, runtime, 'work')).included, []);
    const other = s.repo.createChat('Other').id;
    assert.equal((await s.service.forRuntime(other, 'claude-code', 'work')).included.length, 1);
    s.service.setForChat(chat, p.id, true);
    // Chat mode and Side Chat: only tools you confirmed read-only, never a destructive one.
    assert.deepEqual((await s.service.forRuntime(chat, 'codex', 'chat')).included, [], 'nothing confirmed yet');
    await s.service.test(p.id);
    await s.service.update(p.id, { sideChat: true, readOnlyTools: ['echo', 'add', 'write_note'] });
    const rec = (await s.service.list()).plugins.find((x) => x.id === p.id)!;
    assert.deepEqual(sideChatTools(rec).sort(), ['add', 'echo'], 'write_note is destructive on the server: excluded even if confirmed');
    const sideCodex = await s.service.forRuntime(chat, 'codex', 'chat');
    assert.deepEqual((sideCodex.codex[server] as { enabled_tools: string[] }).enabled_tools.sort(), ['add', 'echo']);
    // Side Chat: only with its switch on, and never a plugin that can modify things; Main Chat's
    // read-only Chat mode still offers the confirmed read-only tools.
    const side = s.repo.createChat('Side').id;
    s.repo.saveSetting(`sidechat.parent/${side}`, chat);
    assert.equal((await s.service.forRuntime(side, 'codex', 'chat')).included.length, 1);
    await s.service.update(p.id, { capabilities: ['modify-files'] });
    assert.deepEqual((await s.service.forRuntime(side, 'codex', 'chat')).included, []);
    assert.deepEqual(((await s.service.forRuntime(chat, 'codex', 'chat')).codex[server] as { enabled_tools: string[] }).enabled_tools.sort(), ['add', 'echo']);
    await s.service.update(p.id, { sideChat: false, capabilities: [] });
    assert.deepEqual((await s.service.forRuntime(side, 'codex', 'chat')).included, []);
    // The capability record for Jev: facts, no values.
    const caps = s.service.capabilities();
    assert.equal(caps[0].requiresApproval, true);
    assert.ok(!JSON.stringify(caps).includes('per-turn-secret-value'));
  } finally {
    await s.done();
  }
});

test('imports read names, programs and addresses only (never values)', () => {
  const claude = serversFromMcpJson({ mcpServers: { neo: { command: 'npx', args: ['-y', 'x'], env: { API_KEY: 'super-secret' } }, web: { type: 'http', url: 'https://example.com/mcp', headers: { Authorization: 'Bearer abc' } } } }, 'claude-code', 'C:/u/.claude.json', 'global');
  assert.deepEqual(claude.map((c) => [c.name, c.transport, c.envNames, c.headerNames]), [['neo', 'stdio', ['API_KEY'], []], ['web', 'http', [], ['Authorization']]]);
  assert.ok(!JSON.stringify(claude).includes('super-secret') && !JSON.stringify(claude).includes('Bearer abc'));
  const toml = serversFromCodexToml(['model = "x"', '[mcp_servers.node_repl]', 'command = "node"', 'args = ["repl.js", "--flag"]', '[mcp_servers.node_repl.env]', 'TOKEN = "secret-in-toml"', '[mcp_servers."browser-neo"]', 'url = "https://neo.example/mcp"', 'bearer_token_env_var = "NEO_TOKEN"', 'enabled = false'].join('\n'), 'C:/u/.codex/config.toml', 'global');
  assert.deepEqual(toml.map((t) => [t.name, t.transport, t.command, t.args, t.url, t.envNames, t.headerNames, t.disabled]), [
    ['node_repl', 'stdio', 'node', ['repl.js', '--flag'], null, ['TOKEN'], [], false],
    ['browser-neo', 'http', null, [], 'https://neo.example/mcp', [], ['Authorization'], true],
  ]);
  assert.ok(!JSON.stringify(toml).includes('secret-in-toml'));
  const oc = serversFromOpenCode(parseJsonc('{ // comment\n "mcp": { "servers": { "docs": { "type": "remote", "url": "https://d.example/mcp", }, "fs": { "type": "local", "command": ["npx", "-y", "fs"], "environment": { "K": "v" } } } } }'), 'opencode.jsonc', 'project');
  assert.deepEqual(oc.map((o) => [o.name, o.transport, o.command, o.args, o.envNames]), [['docs', 'http', null, [], []], ['fs', 'stdio', 'npx', ['-y', 'fs'], ['K']]]);
});

test('redaction of logs and arguments', () => {
  assert.equal(redactPluginText('Authorization: Bearer abcdefghijklmnop'), 'Authorization: Bearer [secret]');
  assert.equal(redactPluginText('token ghp_123456789012345678901234567890'), 'token [secret]');
  assert.equal(redactPluginText('https://x.dev/cb?code=abc123&state=1'), 'https://x.dev/cb?code=[secret]&state=1');
  assert.deepEqual(redactArgs({ query: 'react hooks', apiKey: 'k', nested: { password: 'p' } }), { query: 'react hooks', apiKey: '[secret]', nested: { password: '[secret]' } });
  assert.ok(existsSync(fixture));
});

test('OAuth sign-in (fixture authorization server): discovery, registration, PKCE, state check, token use, sign-out', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-plugins-oauth-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const secrets = new PluginSecrets(path.join(root, 'secrets'), fakeCrypto);
  const log = path.join(root, 'oauth.log');
  const opened: string[] = [];
  const service = new PluginService(repo, {
    secrets,
    workspace: () => null,
    timeoutMs: 20000,
    // The "browser": follows the sign-in page's redirect back to Milo's loopback address.
    openUrl: async (url) => {
      opened.push(url);
      await fetch(url, { redirect: 'follow' });
    },
  });
  const server = spawn(process.execPath, [fixture, 'http', '0'], { env: { ...process.env, FIXTURE_OAUTH: '1', FIXTURE_LOG: log } });
  try {
    const port = await new Promise<number>((resolve) => server.stdout.on('data', (d) => { const m = String(d).match(/listening (\d+)/); if (m) resolve(Number(m[1])); }));
    const p = await service.install({ name: 'OAuth fixture', transport: 'http', url: `http://127.0.0.1:${port}/mcp` });
    // Before sign-in: a 401 with an OAuth challenge → authentication required; no browser opened.
    assert.equal((await service.test(p.id)).health.state, 'auth-required');
    assert.equal(opened.length, 0);
    const signed = await service.signIn(p.id);
    assert.equal(signed.health.state, 'ready', signed.health.error);
    assert.equal(signed.discovery?.tools.length, 6);
    assert.equal(opened.length, 1);
    const authUrl = new URL(opened[0]);
    assert.equal(authUrl.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(authUrl.searchParams.get('state'));
    assert.match(authUrl.searchParams.get('redirect_uri') || '', /^http:\/\/127\.0\.0\.1:\d+\/callback$/);
    assert.match(readFileSync(log, 'utf8'), /oauth register[\s\S]*oauth authorize method=S256[\s\S]*oauth token authorization_code/);
    const listed = (await service.list()).plugins.find((x) => x.id === p.id)!;
    assert.equal(listed.auth, 'oauth');
    assert.equal(listed.oauth?.signedIn, true);
    assert.equal(listed.oauth?.refreshable, true);
    assert.ok(!JSON.stringify(listed).includes('access-'), 'the token is never listed');
    // Agents get the token as a per-turn header (Codex in-memory config; Claude through ${VAR}).
    await service.update(p.id, { runtimes: { codex: true, 'claude-code': true } });
    const chat = repo.createChat('c').id;
    const codex = await service.forRuntime(chat, 'codex', 'work');
    assert.match(JSON.stringify(codex.codex), /"Authorization":"Bearer access-\d+"/);
    const claude = await service.forRuntime(chat, 'claude-code', 'work');
    assert.ok(!JSON.stringify(claude.claude).includes('access-'));
    assert.ok(Object.values(claude.claudeEnv).some((v) => /^Bearer access-\d+$/.test(v)));
    // Sign-out deletes the tokens; the next check needs sign-in again.
    const out = await service.signOut(p.id);
    assert.equal(out.health.state, 'auth-required');
    assert.equal((await service.list()).plugins[0].oauth?.signedIn, false);
    assert.deepEqual((await service.forRuntime(chat, 'codex', 'work')).included, [], 'no token, no hand-off');
  } finally {
    server.kill();
    await service.close();
    repo.close();
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});
