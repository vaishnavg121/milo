import assert from 'node:assert/strict';
import test from 'node:test';
import { PhoneDesk } from '../../src/main/phone/desk';

const CHAT = '11111111-1111-4111-8111-111111111111';
function desk(answers: Record<string, unknown> = {}, chat: Record<string, unknown> = {}) {
  const kept = new Map<string, unknown>();
  const calls: [string, any][] = [];
  const told = { times: 0 };
  const phone = new PhoneDesk({
    desktop: (async (op: string, input: unknown) => {
      calls.push([op, input]);
      const a = answers[op];
      if (a instanceof Error) throw a;
      return a;
    }) as never,
    chat: () => ({ chat: { id: CHAT, title: 'A', pinned: false, projectId: null }, messages: [], runtime: 'codex', ...chat }) as never,
    accounts: () => [],
    working: () => [],
    openCode: () => null,
    setting: { get: <T,>(k: string, f: T) => (kept.has(k) ? (kept.get(k) as T) : f), set: (k, v) => void kept.set(k, v) },
    forget: async (id) => (calls.push(['forget', id]), true),
    changed: () => void told.times++,
  });
  return { phone, calls, told };
}

test('a phone cannot reach the terminal, settings, sign-ins or GitHub', async () => {
  for (const op of ['terminal.create', 'preferences.save', 'project.chooseFolder', 'cliRuntime.login', 'project.remove', 'github.push', 'auto.preview', 'phone.remove', 'chat.remove', 'workspace.read', 'workspace.write', 'constructor', '__proto__', '']) {
    const { phone, calls } = desk();
    await assert.rejects(phone.answer(op, undefined), /only be done on your computer/, op);
    assert.equal(calls.length, 0);
    assert.equal(phone.every(op), null);
  }
});
test('what comes with an allowed operation is checked', async () => {
  const { phone, calls } = desk();
  await assert.rejects(phone.answer('phone.send', { chatId: 'x', text: 'hi' }), /Invalid input/);
  await assert.rejects(phone.answer('phone.send', { chatId: CHAT, text: 'hi', approvalLevel: 'full' }), /Invalid input/);
  await assert.rejects(phone.answer('phone.approve', { chatId: CHAT, approvalId: 'a', decision: 'always' }), /Invalid input/);
  assert.equal(calls.length, 0);
});
test('a project from the phone never installs packages or goes to GitHub', async () => {
  const { phone, calls } = desk({ 'auto.start': {} });
  await phone.answer('auto.start', { chatId: CHAT, statement: 'A tip calculator', options: { installs: true, findSkills: true, openCode: false, discuss: true, free: false, git: true, github: 'public', budget: 15, agents: 2 }, attachments: [] });
  const { options } = calls[0][1];
  assert.equal(options.installs, false);
  assert.equal(options.git, true);
  assert.equal('github' in options, false);
});
test('only project folders Milo already knows can be chosen', async () => {
  const { phone, calls } = desk({ 'project.choices': { projects: [{ path: 'C:\\known' }], folders: [], unlinked: [] }, 'project.setForChat': {} });
  await assert.rejects(phone.answer('project.setForChat', { chatId: CHAT, target: { kind: 'path', path: 'C:\\other' } }), /on your computer first/);
  await phone.answer('project.setForChat', { chatId: CHAT, target: { kind: 'path', path: 'C:\\known' } });
  assert.deepEqual(calls.map(([op]) => op), ['project.choices', 'project.choices', 'project.setForChat']);
});
test('folders, activity and private settings are not sent', async () => {
  const { phone } = desk({ snapshot: { chats: [], projects: [{ id: 'p', name: 'P', directory: 'C:\\secret' }], activity: [{ text: 'secret' }], preferences: { theme: 'dark', jevKey: 'secret' } } });
  const got = JSON.stringify(await phone.answer('snapshot', undefined));
  assert.match(got, /"theme":"dark"/);
  assert.doesNotMatch(got, /secret/);
});
test('faults inside the computer are not described', async () => {
  const { phone } = desk({ 'auto.stop': new Error('ENOENT: C:\\data\\milo.db') });
  await assert.rejects(phone.answer('auto.stop', { chatId: CHAT }), /^Error: Your computer could not do this/);
});
test('a message goes to the conversation’s own agent, and the window is told', async () => {
  const { phone, calls, told } = desk({ 'cliRuntime.send': {} });
  await phone.answer('phone.send', { chatId: CHAT, text: ' hello ' });
  assert.deepEqual(calls, [['cliRuntime.send', { runtime: 'codex', chatId: CHAT, text: 'hello' }]]);
  assert.equal(told.times, 1);
  await assert.rejects(desk({}, { runtime: 'antigravity' }).phone.answer('phone.send', { chatId: CHAT, text: 'hi' }), /on your computer only/);
  await assert.rejects(desk({}, { runtime: 'opencode' }).phone.answer('phone.send', { chatId: CHAT, text: 'hi' }), /Open this conversation’s project/);
});

test('a conversation is deleted from the phone only while nobody works in it', async () => {
  const { phone, calls } = desk();
  assert.equal(await phone.answer('phone.forget', { chatId: CHAT }), true);
  assert.deepEqual(calls, [['forget', CHAT]]);
  (phone as any).deps.working = () => [{ chatId: CHAT, state: 'asks' }];
  await assert.rejects(phone.answer('phone.forget', { chatId: CHAT }), /Stop it first/);
  assert.equal(calls.length, 1);
});

test('model previews disclose only choices and never select or configure a runtime', async () => {
  const state = {
    runtime: 'codex', account: { verified: true, signedIn: true }, detection: { installed: true },
    gate: { executionEnabled: true }, models: [{ id: 'plain', name: 'Plain', efforts: ['low'] }],
    rateLimits: [{ label: 'Day', usedPercent: 30 }, { label: 'Week', usedPercent: null }],
    clock: { startedAt: null }, approvals: [], questions: [], usage: { contextTokens: 0, contextWindow: 100 },
    model: 'plain', text: 'private', turn: 'idle',
  };
  const { phone, calls, told } = desk({ 'cliRuntime.state': state, 'project.forChat': { kind: 'none' } });
  const preview = { chatId: CHAT, runtime: 'codex' };
  await assert.rejects(phone.answer('phone.catalog', { ...preview, route: 'api-key' }), /Invalid input/);
  await assert.rejects(phone.answer('phone.catalog', { ...preview, runtime: 'antigravity' }), /Invalid input/);
  const choices = await phone.answer('phone.catalog', preview) as any;
  assert.deepEqual(Object.keys(choices).sort(), ['models', 'reason']);
  assert.equal(choices.models[0].name, 'Plain');
  assert.deepEqual(calls, [['cliRuntime.state', preview]]);
  assert.equal(told.times, 0);
  const read = async () => (await phone.answer('phone.chat', { chatId: CHAT }) as any).agent;
  const agent = await read();
  assert.equal(agent.contextPercent, 0);
  assert.deepEqual(agent.limits, [{ label: 'Day', left: 70 }]);
  Object.assign(state, { route: 'api-key', usage: null });
  assert.deepEqual((await read()).limits, []);
  assert.equal((await read()).contextPercent, null);
});

test('widgets read the contribution calendar, never the account, and cannot change the computer layout', async () => {
  const { phone, calls, told } = desk({ 'github.graph': { login: 'private', total: 8, weeks: [] }, 'home.agents': [] });
  await assert.rejects(phone.answer('phone.contributions', { login: 'someone' }), /Invalid input/);
  await assert.rejects(phone.answer('preferences.update', { homeWidgets: [] }));
  assert.deepEqual(await phone.answer('phone.contributions', undefined), { total: 8, weeks: [] });
  assert.deepEqual(await phone.answer('home.agents', undefined), []);
  assert.deepEqual(calls.map(([op]) => op), ['github.graph', 'home.agents']);
  assert.equal(told.times, 0);
});

test('only saved signed-in choices and plan guides are offered on the phone', async () => {
  const state = { agents: [{ runtime: 'codex', accounts: [{ route: 'subscription', signedIn: false }] }], run: { skills: [], steps: [] } };
  const { phone, calls } = desk({ 'auto.state': state, 'auto.account': {} });
  const choice = { chatId: CHAT, runtime: 'codex', route: 'subscription' };
  await assert.rejects(phone.answer('auto.account', choice), /Sign in/);
  await assert.rejects(phone.answer('auto.account', { ...choice, route: 'api-key' }), /Invalid input/);
  await assert.rejects(phone.answer('auto.skill', { chatId: CHAT, id: 'layout', scripts: true }), /scripts/);
  await assert.rejects(phone.answer('auto.plugin', { chatId: CHAT, id: 'playwright', add: true }), /on your computer/);
  await assert.rejects(phone.answer('plugins.install', { draft: {} }), Error);
  await assert.rejects(phone.answer('auto.account', { ...choice, token: 'example' }), /Invalid input/);
  await assert.rejects(phone.answer('skills.text', { chatId: CHAT, id: 'layout' }), /plan/);
  await assert.rejects(phone.answer('auto.login', { chatId: CHAT, loginId: CHAT, action: 'open' }), /on your computer/);
  assert.equal(calls.filter(([op]) => op !== 'auto.state').length, 0);
  state.agents[0].accounts[0].signedIn = true;
  await phone.answer('auto.account', choice);
  assert.deepEqual(calls.at(-1), ['auto.account', choice]);
  const { phone: plan } = desk({ 'auto.state': { run: { skills: [{ id: 'layout' }], steps: [{ skills: ['layout'] }] } }, 'skills.text': { text: 'Use spacing' } });
  assert.deepEqual(await plan.answer('skills.text', { chatId: CHAT, id: 'layout' }), { text: 'Use spacing' });
});

test('connection checks cannot set addresses or reconfigure access', async () => {
  const { phone, calls } = desk();
  assert.equal(await phone.answer('phone.check', { mobile: false }), true);
  await assert.rejects(phone.answer('phone.check', { mobile: true, way: 'relay' }), /Invalid input/);
  for (const op of ['phone.configure', 'phone.deploy', 'phone.windows', 'phone.confirm', 'phone.remove'])
    await assert.rejects(phone.answer(op, {}), /on your computer/);
  assert.equal(calls.length, 0);
});
