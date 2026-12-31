// STUB Codex CLI for journeys: speaks the app-server JSON-lines protocol recorded from codex-cli
// 0.172.0 (tests/fixtures/codex/recorded-turn-0.172.0.jsonl). No network, no OpenAI, no models.
import { appendFileSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { autoAnswer, useTool } from './auto.mjs';
/** A real PNG (gradient), built here so the fixture needs no binary files. */
function makePng(w, h) {
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = table[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = (x * 255) / w; raw[o + 1] = 120; raw[o + 2] = (y * 255) / h; }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// A further Milo account runs with its own CODEX_HOME: its sign-in and log stay in that folder, as with the real CLI.
const extra = /[\\/]codex-accounts[\\/]account-[0-9a-f]{8}$/.test(process.env.CODEX_HOME || '') ? process.env.CODEX_HOME : null;
const home = extra || process.env.FAKE_AGY_HOME || process.cwd();
const stateFile = path.join(home, 'codex-state.json');
const read = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : { signedIn: !extra, log: [] });
const log = (entry) => { const s = read(); s.log.push(entry); writeFileSync(stateFile, JSON.stringify(s)); };
const args = process.argv.slice(2);
if (args[0] === '--version') {
  console.log('codex-cli 0.0.0-stub');
} else if (args[0] === 'app-server') {
  log('app-server:' + args.slice(1).join(' '));
  const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
  const waiting = new Map();
  let serverId = 0, turnSeq = 0;
  const ask = (method, params) => new Promise((resolve) => { const id = `s${++serverId}`; waiting.set(id, resolve); out({ id, method, params }); });
  const threads = new Map();
  const turns = new Map();
  const rl = createInterface({ input: process.stdin });
  rl.on('line', async (line) => {
    const m = JSON.parse(line);
    if (m.id !== undefined && !m.method) { waiting.get(m.id)?.(m.result); waiting.delete(m.id); return; }
    const reply = (result) => out({ id: m.id, result });
    switch (m.method) {
      case 'initialize': return reply({ userAgent: 'stub' });
      case 'initialized': return;
      case 'mcpServerStatus/list': return reply({ data: [{ name: 'user-configured-server' }] });
      case 'account/read': return reply({ account: read().signedIn ? { type: 'chatgpt', email: extra ? 'second@example.invalid' : 'stub@example.invalid', planType: 'plus' } : null, requiresOpenaiAuth: true });
      case 'windowsSandbox/readiness': return reply({ status: !extra || args.includes('windows.sandbox="unelevated"') ? 'ready' : 'notConfigured' });
      case 'account/rateLimits/read': return reply({ rateLimits: { primary: { usedPercent: 12, windowDurationMins: 300, resetsAt: 1900000000 }, secondary: null } });
      case 'account/logout': { const s = read(); s.signedIn = false; writeFileSync(stateFile, JSON.stringify(s)); return reply({}); }
      case 'account/login/start': {
        reply({ type: 'chatgpt', authUrl: 'https://auth.openai.com/oauth/authorize?client=stub', loginId: 'login-1' });
        // Test mode: the person never finishes in the browser.
        if (extra && existsSync(path.join(extra, '..', 'hold-login'))) return;
        setTimeout(() => { const s = read(); s.signedIn = true; writeFileSync(stateFile, JSON.stringify(s)); out({ method: 'account/login/completed', params: { loginId: 'login-1', success: true } }); }, 300);
        return;
      }
      case 'account/login/cancel': return reply({ status: 'canceled' });
      case 'model/list': {
        // Test mode: a journey sets modelsFailOnce to see the picker's error and Retry.
        const st = read();
        if (st.modelsFailOnce) { st.modelsFailOnce = false; writeFileSync(stateFile, JSON.stringify(st)); return out({ id: m.id, error: { code: -32000, message: 'stub: model list unavailable' } }); }
        return reply({ data: [
          { id: 'stub-model', model: 'stub-model', displayName: 'Stub Model', isDefault: true, hidden: false, defaultReasoningEffort: 'low', supportedReasoningEfforts: [{ reasoningEffort: 'low' }, { reasoningEffort: 'high' }], inputModalities: ['text'] },
          { id: 'stub-fast', model: 'stub-fast', displayName: 'Stub Fast', isDefault: false, hidden: false, defaultReasoningEffort: 'low', supportedReasoningEfforts: [{ reasoningEffort: 'low' }], inputModalities: ['text'] },
        ] });
      }
      case 'thread/start': {
        // Like the real one, it never gives the same id again after a restart.
        const id = `thread-${process.pid}-${Date.now().toString(36)}-${threads.size + 1}`;
        threads.set(id, m.params);
        log(`thread/start:${m.params.sandbox}:${m.params.approvalPolicy}:${JSON.stringify(m.params.config)}`);
        if (m.params.ephemeral) log('ephemeral');
        log(`cwd:${m.params.cwd}`);
        return reply({ thread: { id } });
      }
      case 'thread/resume':
        threads.set(m.params.threadId, m.params);
        log(`thread/resume:${m.params.threadId}`);
        return reply({});
      case 'turn/interrupt': {
        const t = turns.get(m.params.turnId);
        if (t) t.interrupted = true;
        log('turn/interrupt');
        return reply({});
      }
      case 'turn/start': {
        const threadId = m.params.threadId;
        const turnId = `turn-${++turnSeq}`;
        const received = m.params.input[0].text;
        writeFileSync(path.join(home, 'last-input.txt'), received); // the whole message Milo sent, for tests
        appendFileSync(path.join(home, 'inputs.txt'), `\n=== ${process.cwd()}\n${received}\n`);
        const text = received.includes('The user’s message:\n') ? received.split('The user’s message:\n').at(-1) : received;
        const cwd = threads.get(threadId)?.cwd;
        const turn = { interrupted: false };
        turns.set(turnId, turn);
        log(`turn/start:${m.params.model}:${m.params.effort}:${m.params.sandboxPolicy.type}`);
        log('prompt:' + received.slice(0, 80).replace(/\n/g, ' ') + (received.includes('The user’s message:') ? ' |message:' + received.split('The user’s message:\n').at(-1).slice(0, 60) : ''));
        reply({ turn: { id: turnId, items: [], status: 'inProgress' } });
        const note = (method, params) => out({ method, params: { threadId, turnId, ...params } });
        const say = async (words) => { for (const w of words) { if (turn.interrupted) return; note('item/agentMessage/delta', { itemId: 'msg', delta: w }); await new Promise((r) => setTimeout(r, 40)); } };
        note('turn/started', { turn: { id: turnId } });
        const auto = autoAnswer(text, cwd);
        if (auto) {
          for (const [i, f] of auto.files.entries()) {
            const change = { path: f.path, kind: { type: existsSync(f.path) ? 'update' : 'add' }, diff: f.content.replace(/^/gm, '+') };
            note('item/started', { item: { type: 'fileChange', id: `af${i}`, status: 'inProgress', changes: [change] } });
            const answer = await ask('item/fileChange/requestApproval', { threadId, turnId, itemId: `af${i}`, startedAtMs: Date.now() });
            log('auto-file:' + answer?.decision);
            if (answer?.decision === 'accept') writeFileSync(f.path, f.content);
            note('item/completed', { item: { type: 'fileChange', id: `af${i}`, status: answer?.decision === 'accept' ? 'completed' : 'declined', changes: [change] } });
          }
          const plugin = threads.get(threadId)?.config?.mcp_servers?.[auto.use?.server];
          if (plugin) {
            const answer = await ask('mcpServer/elicitation/request', { threadId, turnId, serverName: auto.use.server, toolName: auto.use.tool, mode: 'form', message: `Allow ${auto.use.tool}?` });
            log('auto-plugin:' + answer?.action);
            if (answer?.action === 'accept') log('auto-used:' + (await useTool(plugin.url, auto.use.tool, auto.use.args)).slice(0, 60));
          }
          if (auto.push) {
            const answer = await ask('item/commandExecution/requestApproval', { threadId, turnId, itemId: 'ap1', command: 'git push', cwd, reason: 'Publish', startedAtMs: Date.now() });
            log('auto-push:' + answer?.decision);
          }
          // Long work reports its plan, as Codex does.
          if (Number(read().autoDelay) >= 1000) note('turn/plan/updated', { plan: [{ step: 'Read the project', status: 'completed' }, { step: 'Write the part', status: 'inProgress' }, { step: 'Check it', status: 'pending' }] });
          for (let left = Number(read().autoDelay) || 0; left > 0 && !turn.interrupted; left -= 100) await new Promise((r) => setTimeout(r, Math.min(left, 100)));
          if (turn.interrupted) return note('turn/completed', { turn: { id: turnId, items: [], status: 'interrupted' } });
          note('thread/tokenUsage/updated', { tokenUsage: { last: { inputTokens: 9000, outputTokens: 200 }, total: { totalTokens: 9200 }, modelContextWindow: 100000 } });
          await say([auto.text]);
          note('turn/completed', { turn: { id: turnId, items: [], status: turn.interrupted ? 'interrupted' : 'completed' } });
          return;
        }
        // Test modes: 'crash' ends the process mid-turn; 'silent' sends nothing more and ignores Stop.
        if (/crash/i.test(text)) { note('item/agentMessage/delta', { itemId: 'msg', delta: 'Starting… ' }); setTimeout(() => process.exit(9), 300); return; }
        if (/silent/i.test(text)) { turn.ignoreStop = true; return; }
        if (/task plan/i.test(text)) {
          const wait = (ms) => new Promise((r) => setTimeout(r, ms));
          note('turn/plan/updated', { plan: [
            { step: 'Read the files', status: 'completed' },
            { step: 'Update the task list', status: 'inProgress' },
            { step: 'Run the tests', status: 'pending' },
            { step: 'Check the layout', status: 'pending' },
          ] });
          await wait(1200);
          if (turn.interrupted) return note('turn/completed', { turn: { id: turnId, items: [], status: 'interrupted' } });
          note('turn/plan/updated', { plan: [
            { step: 'Read the files', status: 'completed' },
            { step: 'Update the task list', status: 'completed' },
            { step: 'Run the unit tests', status: 'inProgress' },
          ] });
          await wait(1200);
          if (turn.interrupted) return note('turn/completed', { turn: { id: turnId, items: [], status: 'interrupted' } });
          note('turn/plan/updated', { plan: [
            { step: 'Read the files', status: 'completed' },
            { step: 'Update the task list', status: 'completed' },
            { step: 'Run the unit tests', status: 'completed' },
          ] });
          await say(['All planned tasks finished cleanly.']);
          return note('turn/completed', { turn: { id: turnId, items: [], status: 'completed' } });
        }
        if (/task stop/i.test(text)) {
          note('turn/plan/updated', { plan: [
            { step: 'Inspect code', status: 'completed' },
            { step: 'Edit component', status: 'inProgress' },
            { step: 'Verify tests', status: 'pending' },
          ] });
          for (let i = 0; i < 60 && !turn.interrupted; i++) await new Promise((r) => setTimeout(r, 100));
          return note('turn/completed', { turn: { id: turnId, items: [], status: 'interrupted' } });
        }
        // Test mode: its plan is used up in the middle of the work.
        if (/use up the plan/i.test(text)) {
          await say(['I started with ', 'the page.']);
          return note('turn/completed', { turn: { id: turnId, items: [], status: 'failed', error: { message: 'You have reached your usage limit.', codexErrorInfo: 'usageLimitExceeded' } } });
        }
        if (/task fail/i.test(text)) {
          note('turn/plan/updated', { plan: [
            { step: 'Inspect code', status: 'completed' },
            { step: 'Run failing step', status: 'inProgress' },
            { step: 'Verify tests', status: 'pending' },
          ] });
          await new Promise((r) => setTimeout(r, 200));
          return note('turn/completed', { turn: { id: turnId, items: [], status: 'failed', error: { message: 'Stub failure during step 2.' } } });
        }
        if (/task actions/i.test(text)) {
          note('item/completed', { item: { type: 'commandExecution', id: 'a1', command: 'cat src/a.ts', cwd, status: 'completed', exitCode: 0, aggregatedOutput: 'ok' } });
          note('item/completed', { item: { type: 'commandExecution', id: 'a2', command: 'cat src/b.ts', cwd, status: 'completed', exitCode: 0, aggregatedOutput: 'ok' } });
          note('item/completed', { item: { type: 'commandExecution', id: 'a3', command: 'npm test', cwd, status: 'completed', exitCode: 0, aggregatedOutput: 'pass' } });
          await say(['Checked two files and ran the tests.']);
          return note('turn/completed', { turn: { id: turnId, items: [], status: 'completed' } });
        }
        if (/edit/i.test(text)) {
          const change = { path: path.join(cwd, 'calc.py'), kind: { type: 'add' }, diff: '+def add(a, b):\n+    return a + b\n' };
          note('item/started', { item: { type: 'fileChange', id: 'fc1', status: 'inProgress', changes: [change] } });
          const answer = await ask('item/fileChange/requestApproval', { threadId, turnId, itemId: 'fc1', startedAtMs: Date.now() });
          log('fileChange-decision:' + answer?.decision);
          if (answer?.decision === 'accept' || answer?.decision === 'acceptForSession') writeFileSync(path.join(cwd, 'calc.py'), 'def add(a, b):\n    return a + b\n');
          note('item/completed', { item: { type: 'fileChange', id: 'fc1', status: answer?.decision === 'decline' ? 'declined' : 'completed', changes: [change] } });
          note('turn/diff/updated', { diff: '--- /dev/null\n+++ calc.py\n@@ -0,0 +1,2 @@\n+def add(a, b):\n+    return a + b\n' });
        }
        if (/run tests/i.test(text)) {
          note('item/started', { item: { type: 'commandExecution', id: 'cmd1', command: 'python -m unittest', cwd, status: 'inProgress' } });
          const answer = await ask('item/commandExecution/requestApproval', { threadId, turnId, itemId: 'cmd1', command: 'python -m unittest', cwd, reason: 'Run the tests', startedAtMs: Date.now() });
          log('command-decision:' + answer?.decision);
          note('item/completed', { item: { type: 'commandExecution', id: 'cmd1', command: 'python -m unittest', cwd, status: answer?.decision === 'decline' ? 'declined' : 'completed', exitCode: answer?.decision === 'decline' ? null : 0, aggregatedOutput: answer?.decision === 'decline' ? '' : 'Ran 1 test\nOK' } });
        }
        if (/rich reply/i.test(text)) {
          // Deterministic rich output through documented item types (fixture, not a live agent).
          const png = makePng(240, 120);
          writeFileSync(path.join(cwd, 'screenshot.png'), png);
          note('turn/plan/updated', { plan: [{ step: 'Read the failing test', status: 'completed' }, { step: 'Fix the parser', status: 'inProgress' }, { step: 'Run the suite', status: 'pending' }] });
          note('item/completed', { item: { type: 'commandExecution', id: 'cmdr', command: 'npm test', cwd, status: 'failed', exitCode: 1, aggregatedOutput: '\u001b[31mFAIL\u001b[0m parser.test.js\n  expected 3, received 2\n\u001b[32m1 passed\u001b[0m, \u001b[31m1 failed\u001b[0m' } });
          note('item/completed', { item: { type: 'fileChange', id: 'fcr', status: 'completed', changes: [{ path: path.join(cwd, 'parser.js'), kind: { type: 'update' }, diff: '@@ -1,3 +1,3 @@\n-const n = 2;\n+const n = 3;\n export default n;' }] } });
          note('item/completed', { item: { type: 'imageView', id: 'imgr', path: path.join(cwd, 'screenshot.png') } });
          const md = [
            '## Summary', '', 'The parser now **handles** nested *lists*. Remaining:', '',
            '- [x] Read the failing test', '- [ ] Run the suite', '  - nested item', '',
            '| Case | Before | After |', '| --- | --- | --- |', '| empty | 0 | 0 |', '| nested | 2 | 3 |', '',
            '```js parser.js', 'export function parse(input) {', '  return input.split(",").map(Number);', '}', '```', '',
            'Inline math $a^2 + b^2 = c^2$ and a block:', '', '$$', '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}', '$$', '',
            '```mermaid', 'flowchart LR', '  A[Input] --> B[Parser] --> C[Result]', '```', '',
            '```mermaid', 'pie title Test results', '  "passed" : 1', '  "failed" : 1', '```', '',
            '```mermaid', 'this is not a diagram', '```', '',
            '<script>alert(1)</script> <b>raw html stays text</b>', '',
            '![Screenshot](screenshot.png) ![Remote](https://example.invalid/x.png)', '',
            '> A blockquote for context.',
          ].join('\n');
          for (const chunk of md.match(/[\s\S]{1,40}/g)) { if (turn.interrupted) break; note('item/agentMessage/delta', { itemId: 'msg', delta: chunk }); await new Promise((r) => setTimeout(r, 5)); }
          note('turn/completed', { turn: { id: turnId, items: [], status: 'completed' } });
          return;
        }
        if (/ask me/i.test(text)) {
          // Codex's documented structured question (item/tool/requestUserInput).
          const answer = await ask('item/tool/requestUserInput', { threadId, turnId, itemId: 'ui1', isBlocking: true, questions: [
            { id: 'db', header: 'Database', question: 'Which database should the app use?', isOther: true, isSecret: false, options: [{ label: 'SQLite', description: 'File-based, no server.' }, { label: 'PostgreSQL', description: 'Server database.' }] },
          ] });
          log('user-input:' + JSON.stringify(answer));
          await say(['Using ', String(answer?.answers?.db?.answers?.[0] || 'nothing'), '. ']);
        }
        await say(/slow/i.test(text) ? Array.from({ length: 200 }, (_, i) => `word${i} `) : ['Done', ' with ', 'the ', 'request.']);
        note('thread/tokenUsage/updated', { tokenUsage: { last: { inputTokens: 1200, outputTokens: 40, totalTokens: 1240, cachedInputTokens: 0, reasoningOutputTokens: 0 }, total: { inputTokens: 1200, outputTokens: 40, totalTokens: 1240, cachedInputTokens: 0, reasoningOutputTokens: 0 }, modelContextWindow: 200000 } });
        note('turn/completed', { turn: { id: turnId, items: [], status: turn.interrupted ? 'interrupted' : 'completed' } });
        return;
      }
      default:
        out({ id: m.id, error: { code: -32601, message: 'stub: unsupported ' + m.method } });
    }
  });
  process.stdin.on('end', () => process.exit(0));
} else if (args.length === 0) {
  console.log('Codex CLI (stub). Type /exit to quit.');
  createInterface({ input: process.stdin }).on('line', (l) => { log('input:' + l); if (l.trim() === '/exit') process.exit(0); });
} else {
  console.error('stub: unsupported ' + args.join(' '));
  process.exit(2);
}
