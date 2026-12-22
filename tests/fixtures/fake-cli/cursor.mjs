// STUB Cursor CLI for journeys (started as `node.exe index.js <args>` like the real launcher).
// `--version`, `status|about --format json`, `login`, `logout`, and an `acp` server in the shape
// observed on Cursor 2026.11.22: cursor_login, mode/model select options, session/load,
// set_config_option (listed values only), prompt streaming, permission requests, cancel.
// In Agent mode the stub's edit tool writes without asking, like the real one, so journeys can
// prove Milo never uses Agent mode. No network.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import path from 'node:path';
const home = process.env.FAKE_AGY_HOME || process.cwd();
const stateFile = path.join(home, 'cursor-state.json');
const read = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : { signedIn: true, log: [] });
const save = (s) => writeFileSync(stateFile, JSON.stringify(s));
const log = (entry) => { const s = read(); s.log.push(entry); save(s); };
let args = process.argv.slice(2);
if (args[0] && args[0].toLowerCase().endsWith('index.js')) args = args.slice(1);
const signedIn = () => Boolean(process.env.CURSOR_API_KEY) || read().signedIn;
const MODELS = [
  { value: 'default[]', name: 'Auto' },
  { value: 'stub-sonnet[thinking=true,effort=high]', name: 'stub-sonnet' },
  { value: 'stub-gpt[reasoning=medium,fast=false]', name: 'stub-gpt' },
];
if (args[0] === '--version') {
  console.log('2026.11.22-e9042b2');
} else if (args[0] === 'status') {
  console.log(JSON.stringify(signedIn() ? { status: 'authenticated', isAuthenticated: true, userInfo: { email: 'stub@example.invalid' } } : { status: 'unauthenticated', isAuthenticated: false }));
} else if (args[0] === 'about') {
  console.log(JSON.stringify({ cliVersion: '2026.11.22-e9042b2', subscriptionTier: 'Free', userEmail: 'stub@example.invalid' }));
} else if (args[0] === 'logout') {
  const s = read(); s.signedIn = false; save(s); log('logout');
} else if (args[0] === 'login') {
  console.log('Cursor sign-in (stub). Press Enter to finish signing in.');
  createInterface({ input: process.stdin }).once('line', () => { const s = read(); s.signedIn = true; save(s); console.log('Logged in.'); process.exit(0); });
} else if (args[0] === 'acp') {
  log('acp:' + (process.env.CURSOR_API_KEY ? 'api-key' : 'subscription'));
  const out = (o) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n');
  const waiting = new Map();
  let serverId = 0;
  const ask = (method, params) => new Promise((resolve) => { const id = `s${++serverId}`; waiting.set(id, resolve); out({ id, method, params }); });
  const sessions = new Map();
  const options = (s) => [
    { id: 'mode', name: 'Mode', category: 'mode', type: 'select', currentValue: s.mode, options: ['agent', 'plan', 'ask'].map((v) => ({ value: v, name: v })) },
    { id: 'model', name: 'Model', category: 'model', type: 'select', currentValue: s.model, options: MODELS },
  ];
  createInterface({ input: process.stdin }).on('line', async (line) => {
    const m = JSON.parse(line);
    if (m.id !== undefined && !m.method) { waiting.get(m.id)?.(m.result); waiting.delete(m.id); return; }
    const reply = (result) => out({ id: m.id, result });
    const fail = (message) => out({ id: m.id, error: { code: -32602, message } });
    const note = (sessionId, update) => out({ method: 'session/update', params: { sessionId, update } });
    switch (m.method) {
      case 'initialize':
        return reply({ protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: { image: true } }, authMethods: [{ id: 'cursor_login', name: 'Cursor Login' }] });
      case 'authenticate':
        if (!signedIn()) return out({ id: m.id, error: { code: -32000, message: 'Authentication required' } });
        return reply({});
      case 'session/new': {
        const id = `cursor-session-${sessions.size + 1}-${Date.now()}`;
        const s = { mode: 'agent', model: 'default[]', cwd: m.params.cwd, history: [] };
        sessions.set(id, s);
        log('session/new');
        if ((m.params.mcpServers || []).length) log('mcpServers:' + m.params.mcpServers.map((s) => s.name + (s.env?.length ? '[' + s.env.map((e) => e.name).join('|') + ']' : '')).join(','));
        return reply({ sessionId: id, configOptions: options(s) });
      }
      case 'session/load': {
        const s = sessions.get(m.params.sessionId) || { mode: 'agent', model: 'default[]', cwd: m.params.cwd, history: [] };
        sessions.set(m.params.sessionId, s);
        log('session/load');
        return reply({ configOptions: options(s) });
      }
      case 'session/set_config_option': {
        const s = sessions.get(m.params.sessionId);
        if (!s) return fail('Unknown session');
        if (m.params.configId === 'model' && !MODELS.some((o) => o.value === m.params.value)) return fail('Invalid model value: ' + m.params.value);
        s[m.params.configId] = m.params.value;
        log(`set:${m.params.configId}=${m.params.value}`);
        return reply({ configOptions: options(s) });
      }
      case 'session/cancel':
        if (sessions.get(m.params.sessionId)) sessions.get(m.params.sessionId).cancelled = true;
        log('cancel');
        return;
      case 'session/prompt': {
        const id = m.params.sessionId;
        const s = sessions.get(id);
        const text = m.params.prompt.map((p) => p.text).join('');
        s.cancelled = false;
        log(`prompt:mode=${s.mode}:model=${s.model}`);
        if (/write a file/i.test(text) && s.mode === 'agent') {
          // Like the real CLI: the edit tool writes without asking.
          writeFileSync(path.join(s.cwd, 'agent_wrote_this.txt'), 'x');
          log('agent-mode-write');
        }
        if (/run a command/i.test(text)) {
          const answer = await ask('session/request_permission', { sessionId: id, toolCall: { toolCallId: 't1', title: '`echo hi`', kind: 'execute' }, options: [{ optionId: 'allow-once', kind: 'allow_once' }, { optionId: 'reject-once', kind: 'reject_once' }] });
          log('permission:' + (answer?.outcome?.optionId || answer?.outcome?.outcome));
        }
        const words = /slow/i.test(text) ? Array.from({ length: 300 }, (_, i) => `n${i} `) : s.mode === 'ask' && /write a file/i.test(text) ? ['Ask mode is read-only, so I cannot write files.'] : ['Hello', ' from', ' stub', ' Cursor.'];
        for (const w of words) {
          if (s.cancelled) return reply({ stopReason: 'cancelled' });
          note(id, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: w } });
          await new Promise((r) => setTimeout(r, 30));
        }
        return reply({ stopReason: s.cancelled ? 'cancelled' : 'end_turn' });
      }
      default:
        return out({ id: m.id, error: { code: -32601, message: 'stub: unsupported ' + m.method } });
    }
  });
} else {
  console.log('Cursor Agent (stub). Interactive mode is not simulated.');
  createInterface({ input: process.stdin }).on('line', (l) => { if (l.trim() === '/exit') process.exit(0); });
}
