import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AgentVersions } from '../../src/main/agentVersions';
import type { AgentCheck, CheckResult } from '../../src/main/agentCheck';
import { StandInModel } from '../../src/main/standInModel';
import { cliServiceFixture } from '../support/cliServiceFixture';

const passed: CheckResult = { state: 'passed', what: '' };
const good: AgentCheck = { chat: passed, work: passed };
const noWork: AgentCheck = { chat: passed, work: { state: 'failed', what: 'it did not ask before changing something' } };
const lost: AgentCheck = { chat: { state: 'unknown', what: 'it took too long' }, work: { state: 'unknown', what: 'it took too long' } };

const memory = () => {
  const kept = new Map<string, unknown>();
  return { setting: <T,>(k: string, d: T) => (kept.get(k) ?? d) as T, saveSetting: (k: string, v: unknown) => void kept.set(k, v), kept };
};
const versions = (repo: ReturnType<typeof memory>, result: AgentCheck | (() => AgentCheck), milo = '1') => {
  const runs: string[] = [];
  return { runs, versions: new AgentVersions(repo, { milo, check: async (agent, _file, version) => { runs.push(`${agent} ${version}`); return typeof result === 'function' ? result() : result; } }) };
};

test('a new version is tried once and then simply works; known ones are not tried', async () => {
  const repo = memory();
  const a = versions(repo, good);
  await Promise.all([a.versions.ensure('claude-code', 'x', '9.9.9'), a.versions.ensure('claude-code', 'x', '9.9.9')]);
  await a.versions.ensure('codex', 'x', '0.172.0');
  await a.versions.ensure('opencode', 'x', '2.0.99');
  await a.versions.ensure('cursor', 'x', '2099.1.1-abc');
  assert.deepEqual(a.runs, ['claude-code 9.9.9']);
  assert.deepEqual(a.versions.limits('claude-code', '9.9.9'), { checking: false, chat: '', work: '' });
  assert.equal(a.versions.view('claude-code', '9.9.9').state, 'ready');
  const again = versions(repo, good);
  await again.versions.ensure('claude-code', 'x', '9.9.9');
  assert.deepEqual(again.runs, [], 'remembered after a restart');
  await again.versions.ensure('claude-code', 'x', '9.9.10');
  const newer = versions(repo, good, '2');
  await newer.versions.ensure('claude-code', 'x', '9.9.10');
  assert.deepEqual([again.runs, newer.runs], [['claude-code 9.9.10'], ['claude-code 9.9.10']], 'the next version, and a new Milo');
});

test('a limit that does not hold stays off, says why, and cannot be allowed', async () => {
  const repo = memory();
  const a = versions(repo, noWork);
  await a.versions.ensure('codex', 'x', '0.200.0');
  const limits = a.versions.limits('codex', '0.200.0');
  assert.equal(limits.chat, '');
  assert.match(limits.work, /^Codex 0\.200\.0 works only in Chat mode in Milo\. Work mode is off because it did not ask before changing something/);
  assert.equal(a.versions.view('codex', '0.200.0').state, 'limited');
  assert.throws(() => a.versions.allow('codex', '0.200.0'));
  await a.versions.ensure('opencode', 'x', '3.0.0');
  assert.match(a.versions.limits('opencode', '3.0.0').chat, /switched off in Milo because it did not ask/);
  const restarted = versions(repo, good);
  await restarted.versions.ensure('codex', 'x', '0.200.0');
  assert.deepEqual(restarted.runs, ['codex 0.200.0'], 'tried again at the next start');
  assert.equal(restarted.versions.limits('codex', '0.200.0').work, '');
});

test('a check that could not be finished can be repeated, or allowed for this version only', async () => {
  const repo = memory();
  let result = lost;
  const a = versions(repo, () => result);
  await a.versions.ensure('claude-code', 'x', '3.0.0');
  assert.match(a.versions.limits('claude-code', '3.0.0').chat, /could not finish its safety check of Claude Code 3\.0\.0: it took too long\./);
  assert.equal(a.versions.view('claude-code', '3.0.0').state, 'unfinished');
  a.versions.allow('claude-code', '3.0.0');
  assert.equal(a.versions.limits('claude-code', '3.0.0').work, '');
  assert.equal(versions(repo, lost).versions.view('claude-code', '3.0.0').state, 'allowed', 'kept after a restart');
  await a.versions.ensure('claude-code', 'x', '3.0.1');
  assert.equal(a.versions.view('claude-code', '3.0.1').state, 'unfinished');
  result = good;
  await a.versions.ensure('claude-code', 'x', '3.0.1', true);
  assert.equal(a.versions.view('claude-code', '3.0.1').state, 'ready');
});

test('the first message to a new version waits for its check, and is refused with the reason if it fails', async () => {
  for (const [result, wanted] of [[good, null], [noWork, /Work mode is off because/]] as const) {
    let end!: () => void;
    const f = await cliServiceFixture({ executionOverride: false });
    const shown: string[] = [];
    const v = new AgentVersions(f.repo, { check: () => new Promise((resolve) => (end = () => resolve(result))), changed: (a) => void shown.push(a) });
    (f.service as { versions: AgentVersions }).versions = v;
    try {
      const chat = f.chat();
      f.repo.saveSetting(`chat.mode/${chat}`, 'work');
      const sent = f.service.send('claude-code', chat, 'ws', 'Hello').then(() => null, (e: Error) => e.message);
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(f.claudes.length, 0, 'nothing is sent while Milo tries the version');
      assert.equal(f.service.gate('claude-code').executionEnabled, true, 'and nobody is told that it is blocked');
      end();
      const refused = await sent;
      if (wanted) assert.match(refused!, wanted);
      else assert.equal(refused, null);
      assert.equal(f.claudes.length, wanted ? 0 : 1);
      assert.deepEqual(shown, ['claude-code']);
    } finally {
      await f.close();
    }
  }
});

test('the stand-in service speaks to all three kinds of agent and keeps their answers', async () => {
  const call = (names: string[]) => (names.includes('write') ? { name: 'write', args: { a: 1 } } : null);
  const ask = async (steps: ConstructorParameters<typeof StandInModel>[0], route: string, first: object, second: object) => {
    const model = new StandInModel(steps);
    const url = await model.start();
    const post = async (body: object) => (await fetch(`${url}/v1/${route}`, { method: 'POST', body: JSON.stringify({ model: 'm', stream: true, ...body }) })).text();
    try {
      const one = await post(first);
      const two = await post(second);
      return { one, two, result: model.results.get(0)?.text, finished: model.finished };
    } finally {
      model.close();
    }
  };
  const claude = await ask([call], 'messages', { tools: [{ name: 'write' }], messages: [] }, { tools: [{ name: 'write' }], messages: [{ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call_milo_0', content: 'no' }] }] });
  assert.match(claude.one, /"tool_use","id":"call_milo_0","name":"write"/);
  assert.match(claude.two, /end_turn/);
  const open = await ask([call], 'chat/completions', { tools: [{ function: { name: 'write' } }] }, { tools: [{ function: { name: 'write' } }], messages: [{ role: 'tool', tool_call_id: 'call_milo_0', content: 'no' }] });
  assert.match(open.one, /"finish_reason":"tool_calls"/);
  const answer = { input: [{ type: 'function_call_output', call_id: 'call_milo_0', output: 'no' }] };
  const codex = await ask([call], 'responses', { tools: [{ type: 'function', name: 'write' }] }, { tools: [{ type: 'function', name: 'write' }], ...answer });
  assert.match(codex.one, /"function_call".*"name":"write"/);
  // Newer Codex models: the tools stand in the conversation, behind one that runs JavaScript.
  const script = { type: 'additional_tools', tools: [{ type: 'namespace', name: 'functions', tools: [{ type: 'custom', name: 'exec', description: 'declare const tools: { write(args: {}): Promise<unknown>; };' }] }] };
  const nested = await ask([call], 'responses', { input: [script] }, { input: [script, { type: 'custom_tool_call_output', call_id: 'call_milo_0', output: 'no' }] });
  assert.match(nested.one, /"custom_tool_call".*"name":"exec","input":"text\(await tools\.write\(/);
  for (const r of [claude, open, codex, nested]) assert.deepEqual([r.result, r.finished], ['no', true]);
  const renamed = new StandInModel([call]);
  const url = await renamed.start();
  await fetch(`${url}/v1/messages`, { method: 'POST', body: JSON.stringify({ tools: [{ name: 'other' }], messages: [] }) }).then((r) => r.text());
  renamed.close();
  assert.deepEqual([renamed.missing, renamed.finished], ['step 1', false]);
});
