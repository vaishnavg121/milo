// STUB Claude Code CLI for journeys: `--version`, `auth status|login|logout`, and `-p` stream-json
// turns in the documented format. Approvals go through the --permission-prompt-tool MCP server
// Milo passes in --mcp-config (Milo's real approval server). No network beyond 127.0.0.1.
import { appendFileSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import path from 'node:path';
import http from 'node:http';
import { autoAnswer, useTool } from './auto.mjs';
// A further Milo account runs with its own CLAUDE_CONFIG_DIR, as with the real CLI.
const extra = /[\\/]claude-code-accounts[\\/]account-[0-9a-f]{8}$/.test(process.env.CLAUDE_CONFIG_DIR || '') ? process.env.CLAUDE_CONFIG_DIR : null;
const home = extra || process.env.FAKE_AGY_HOME || process.cwd();
const stateFile = path.join(home, 'claude-state.json');
const read = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : { loggedIn: false, log: [] });
const save = (s) => writeFileSync(stateFile, JSON.stringify(s));
const log = (entry) => { const s = read(); s.log.push(entry); save(s); };
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const authMethod = () => (process.env.ANTHROPIC_API_KEY ? 'api_key' : read().loggedIn ? 'claude.ai' : 'none');
if (args[0] === '--version') {
  console.log('0.0.0-stub (Claude Code)');
} else if (args[0] === 'auth' && args[1] === 'status') {
  console.log(JSON.stringify({ loggedIn: authMethod() !== 'none', authMethod: authMethod(), apiProvider: 'firstParty' }));
  process.exit(authMethod() === 'none' ? 1 : 0);
} else if (args[0] === 'auth' && args[1] === 'logout') {
  const s = read(); s.loggedIn = false; save(s);
} else if (args[0] === 'auth' && args[1] === 'login') {
  console.log('Claude Code sign-in (stub). Press Enter to finish signing in.');
  // Long enough to wrap in the terminal, as the real link can.
  console.log(`If the browser didn't open, visit:\n\x1b[94mhttps://claude.ai/oauth/authorize?stub=${'x'.repeat(200)}&end=1\x1b[39m\nPaste code here if prompted > `);
  createInterface({ input: process.stdin }).once('line', () => { const s = read(); s.loggedIn = true; save(s); console.log('Signed in.'); process.exit(0); });
} else if (args.includes('-p')) {
  log('turn:' + args.filter((a) => a.startsWith('--')).join(' ') + ' mode=' + opt('--permission-mode') + ' sources=[' + opt('--setting-sources') + ']');
  const servers = JSON.parse(opt('--mcp-config')).mcpServers;
  const url = servers.milo.url;
  // v0.10.5 plugins: which servers this turn received, and whether their ${VAR} references resolve
  // in this process's environment (presence only; values are never logged).
  const plugins = Object.keys(servers).filter((n) => n !== 'milo');
  if (plugins.length) {
    const refs = plugins.flatMap((n) => Object.values({ ...(servers[n].env || {}), ...(servers[n].headers || {}) })).map((v) => String(v).match(/^\$\{(MILO_P_[A-Z0-9_]+)\}$/)?.[1]).filter(Boolean);
    log('plugins:' + plugins.join(',') + ' refs:' + refs.map((r) => r + '=' + (process.env[r] ? 'present' : 'missing')).join(','));
  }
  const sessionId = opt('--resume') || opt('--session-id');
  const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
  let input = '';
  process.stdin.on('data', (d) => (input += d));
  process.stdin.on('end', async () => {
    if (authMethod() === 'none') { out({ type: 'result', subtype: 'error_during_execution', is_error: true, result: 'Not logged in · Please run /login', session_id: sessionId }); process.exit(1); }
    const received = JSON.parse(input.trim().split('\n')[0]).message.content[0].text;
    writeFileSync(path.join(home, 'last-input.txt'), received); // the whole message Milo sent, for tests
    appendFileSync(path.join(home, 'inputs.txt'), `\n=== ${process.cwd()}\n${received}\n`);
    const text = received.includes('The user’s message:\n') ? received.split('The user’s message:\n').at(-1) : received;
    log('prompt:' + received.slice(0, 80).replace(/\n/g, ' ') + (received.includes('The user’s message:') ? ' |message:' + received.split('The user’s message:\n').at(-1).slice(0, 60) : ''));
    // Side Chat evidence (v0.10.4): whether a side-chat context arrived, and which objective it carried.
    if (received.includes('[Milo Side Chat')) log('sidecontext:' + (received.match(/## Objective\n(.+)/)?.[1] || '').slice(0, 80) + ' |cwd:' + process.cwd());
    out({ type: 'system', subtype: 'init', session_id: sessionId, model: opt('--model') || 'stub-default' });
    // A plain, non-pooled request: fetch's keep-alive sockets can make Node fail fast on exit on Windows.
    const rpc = (body) =>
      new Promise((resolve, reject) => {
        const data = JSON.stringify(body);
        const req = http.request(url, { method: 'POST', agent: false, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data), connection: 'close' } }, (res) => {
          let text = '';
          res.setEncoding('utf8');
          res.on('data', (c) => (text += c));
          res.on('end', () => {
            try {
              resolve(JSON.parse(text));
            } catch (e) {
              reject(e);
            }
          });
        });
        req.on('error', reject);
        req.end(data);
      });
    // "use the plugin": call the first plugin server's echo tool through Milo's approval tool, as Claude Code would.
    if (/use the plugin/i.test(text) && plugins.length) {
      await rpc({ jsonrpc: '2.0', id: 11, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
      const name = 'mcp__' + plugins[0] + '__echo';
      out({ type: 'assistant', message: { id: 'p0', content: [{ type: 'tool_use', id: 'tp1', name, input: { text: 'hello from the plugin', apiKey: 'should-be-redacted' } }] } });
      const r = await rpc({ jsonrpc: '2.0', id: 12, method: 'tools/call', params: { name: 'approve', arguments: { tool_name: name, input: { text: 'hello from the plugin', apiKey: 'should-be-redacted' }, tool_use_id: 'tp1' } } });
      const decision = JSON.parse(r.result.content[0].text);
      log('plugin-decision:' + decision.behavior);
      out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'tp1', content: decision.behavior === 'allow' ? 'echo: hello from the plugin' : 'Denied: ' + decision.message, is_error: decision.behavior !== 'allow' }] } });
    }
    const auto = autoAnswer(text, process.cwd());
    if (auto) {
      const may = async (id, tool_name, input) => {
        out({ type: 'assistant', message: { id: 'a' + id, content: [{ type: 'tool_use', id, name: tool_name, input }] } });
        const r = await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'approve', arguments: { tool_name, input, tool_use_id: id } } });
        const decision = JSON.parse(r.result.content[0].text).behavior;
        log(`auto-${tool_name}:${decision}`);
        out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: decision, is_error: decision !== 'allow' }] } });
        return decision === 'allow';
      };
      await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
      for (const [i, f] of auto.files.entries()) if (await may(`af${i}`, 'Write', { file_path: f.path, content: f.content })) writeFileSync(f.path, f.content);
      if (servers[auto.use?.server] && (await may('au1', `mcp__${auto.use.server}__${auto.use.tool}`, auto.use.args))) log('auto-used:' + (await useTool(servers[auto.use.server].url, auto.use.tool, auto.use.args)).slice(0, 60));
      if (auto.push) await may('ap1', 'Bash', { command: 'git push' });
      // Long work reports its tasks, as Claude Code does.
      if (Number(read().autoDelay) >= 1000) out({ type: 'assistant', message: { id: 'plan', content: [{ type: 'tool_use', id: 'todo', name: 'TodoWrite', input: { todos: [{ content: 'Read the project', status: 'completed', activeForm: 'Reading the project' }, { content: 'Write the part', status: 'in_progress', activeForm: 'Writing the part' }, { content: 'Check it', status: 'pending', activeForm: 'Checking it' }] } }] } });
      await new Promise((r) => setTimeout(r, Number(read().autoDelay) || 0));
      out({ type: 'assistant', message: { id: 'm1', content: [{ type: 'text', text: auto.text }], usage: { input_tokens: 9000 } } });
      out({ type: 'result', subtype: 'success', is_error: false, result: auto.text, session_id: sessionId, usage: { input_tokens: 9000, output_tokens: 200 }, modelUsage: { stub: { contextWindow: 200000 } } });
      process.stdout.write('', () => process.exit(0));
      return;
    }
    if (/edit/i.test(text)) {
      await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
      const target = path.join(process.cwd(), 'notes.md');
      out({ type: 'assistant', message: { id: 'm0', content: [{ type: 'tool_use', id: 'tu1', name: 'Write', input: { file_path: target, content: '# Notes\n' } }] } });
      const r = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'approve', arguments: { tool_name: 'Write', input: { file_path: target, content: '# Notes\n' }, tool_use_id: 'tu1' } } });
      const decision = JSON.parse(r.result.content[0].text);
      log('write-decision:' + decision.behavior);
      if (decision.behavior === 'allow') writeFileSync(target, '# Notes\n');
      out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'tu1', content: decision.behavior === 'allow' ? 'File written' : 'Denied: ' + decision.message, is_error: decision.behavior !== 'allow' }] } });
    }
    // The same session goes on with its tasks: only their numbers are named.
    if (/task goes on/i.test(text)) out({ type: 'assistant', message: { id: 'tg1', content: [{ type: 'tool_use', id: 'g1', name: 'TaskUpdate', input: { taskId: '2', status: 'in_progress' } }] } });
    if (/task tools/i.test(text)) {
      out({ type: 'assistant', message: { id: 'tc1', content: [{ type: 'tool_use', id: 'u1', name: 'TaskCreate', input: { subject: 'Inspect files', activeForm: 'Inspecting files' } }] } });
      out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'u1', content: 'Task #1 created successfully: Inspect files', is_error: false }] } });
      out({ type: 'assistant', message: { id: 'tc2', content: [{ type: 'tool_use', id: 'u2', name: 'TaskCreate', input: { subject: 'Run checks', activeForm: 'Running checks' } }] } });
      out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'u2', content: 'Task #2 created successfully: Run checks', is_error: false }] } });
      out({ type: 'assistant', message: { id: 'tc3', content: [{ type: 'tool_use', id: 'u3', name: 'TaskUpdate', input: { taskId: '1', status: 'completed' } }] } });
      out({ type: 'assistant', message: { id: 'tc4', content: [{ type: 'tool_use', id: 'u4', name: 'TaskUpdate', input: { taskId: '2', status: 'in_progress' } }] } });
      await new Promise((r) => setTimeout(r, 250));
      out({ type: 'assistant', message: { id: 'tc5', content: [{ type: 'tool_use', id: 'u5', name: 'TaskUpdate', input: { taskId: '2', status: 'completed' } }] } });
    }
    out({ type: 'stream_event', event: { type: 'message_start', message: { id: 'm1' } } });
    for (const w of ['Claude ', 'stub ', 'reply.']) { out({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: w } } }); await new Promise((r) => setTimeout(r, 30)); }
    out({ type: 'assistant', message: { id: 'm1', content: [{ type: 'text', text: 'Claude stub reply.' }] } });
    out({ type: 'result', subtype: 'success', is_error: false, result: 'Claude stub reply.', session_id: sessionId, usage: { input_tokens: 900, output_tokens: 12 }, modelUsage: { stub: { contextWindow: 200000 } } });
    // Pipe writes are asynchronous on Windows: exit only once everything has been handed over.
    process.stdout.write('', () => process.exit(0));
  });
} else if (args.length === 0) {
  console.log('Claude Code (stub). Type /exit to quit.');
  createInterface({ input: process.stdin }).on('line', (l) => { log('input:' + l); if (l.trim() === '/exit') process.exit(0); });
} else {
  console.error('stub: unsupported ' + args.join(' '));
  process.exit(2);
}
