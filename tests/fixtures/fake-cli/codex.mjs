// STUB Codex CLI for journeys: speaks the app-server JSON-lines protocol recorded from codex-cli
// 0.172.0 (tests/fixtures/codex/recorded-turn-0.172.0.jsonl). No network, no OpenAI, no models.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import path from 'node:path';
const home = process.env.FAKE_AGY_HOME || process.cwd();
const stateFile = path.join(home, 'codex-state.json');
const read = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : { signedIn: true, log: [] });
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
      case 'account/read': return reply({ account: read().signedIn ? { type: 'chatgpt', email: 'stub@example.invalid', planType: 'plus' } : null, requiresOpenaiAuth: true });
      case 'account/rateLimits/read': return reply({ rateLimits: { primary: { usedPercent: 12, windowDurationMins: 300, resetsAt: 1900000000 }, secondary: null } });
      case 'account/logout': { const s = read(); s.signedIn = false; writeFileSync(stateFile, JSON.stringify(s)); return reply({}); }
      case 'account/login/start': {
        reply({ type: 'chatgpt', authUrl: 'https://auth.openai.com/oauth/authorize?client=stub', loginId: 'login-1' });
        setTimeout(() => { const s = read(); s.signedIn = true; writeFileSync(stateFile, JSON.stringify(s)); out({ method: 'account/login/completed', params: { loginId: 'login-1', success: true } }); }, 300);
        return;
      }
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
        const id = `thread-${threads.size + 1}`;
        threads.set(id, m.params);
        log(`thread/start:${m.params.sandbox}:${m.params.approvalPolicy}:${JSON.stringify(m.params.config)}`);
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
        // Test modes: 'crash' ends the process mid-turn; 'silent' sends nothing more and ignores Stop.
        if (/crash/i.test(text)) { note('item/agentMessage/delta', { itemId: 'msg', delta: 'Starting… ' }); setTimeout(() => process.exit(9), 300); return; }
        if (/silent/i.test(text)) { turn.ignoreStop = true; return; }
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
