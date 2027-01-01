import assert from 'node:assert/strict';
import test from 'node:test';
import { PhoneDesk } from '../../src/main/phone/desk';
import { away, forPhone } from '../../src/main/phone/away';
import { cursorSignInLink } from '../../src/main/signInLink';
import { older } from '../../phone/src/older';

const CHAT = '11111111-1111-4111-8111-111111111111';
function desk(answers: Record<string, unknown> = {}, chat: Record<string, unknown> = {}, settings: Record<string, unknown> = {}) {
  const kept = new Map<string, unknown>(Object.entries(settings));
  const calls: [string, any][] = [];
  const told = { times: 0, moved: [] as string[] };
  const phone = new PhoneDesk({
    desktop: (async (op: string, input: unknown) => {
      calls.push([op, input]);
      const a = answers[op];
      if (a instanceof Error) throw a;
      return a;
    }) as never,
    listen: () => 'v1',
    chat: () => ({ chat: { id: CHAT, title: 'A', pinned: false, projectId: null }, messages: [], runtime: 'codex', ...chat }) as never,
    accounts: () => [],
    working: () => [],
    openCode: () => null,
    setting: { get: <T,>(k: string, f: T) => (kept.has(k) ? (kept.get(k) as T) : f), set: (k, v) => void kept.set(k, v) },
    forget: async (id) => (calls.push(['forget', id]), true),
    attach: async (id, files) => (calls.push(['attach', { id, files }]), []),
    changed: () => void told.times++,
    moved: (id) => void told.moved.push(id),
  });
  return { phone, calls, told };
}

test('a phone cannot reach the terminal or GitHub, and settings only by their own way', async () => {
  for (const op of ['terminal.create', 'preferences.save', 'project.chooseFolder', 'cliRuntime.login', 'project.remove', 'github.push', 'auto.preview', 'phone.remove', 'chat.remove', 'share.start', 'share.invite', 'share.join', 'share.decide', 'share.files', 'share.stop', 'share.save', 'workspace.read', 'workspace.write', 'constructor', '__proto__', '']) {
    const { phone, calls } = desk();
    await assert.rejects(phone.answer(op, undefined), /only be done on your computer/, op);
    assert.equal(calls.length, 0);
    assert.equal(phone.every(op), null);
  }
});
test('settings go through one door, checked like the window, and only while the user leaves it open', async () => {
  const { phone, calls, told } = desk({ 'preferences.update': true, 'jev.status': { ready: false }, 'media.listen': new Uint8Array([1, 2, 3]) });
  const manage = (op: string, input?: unknown, answers?: number[]) => phone.answer('phone.manage', { op, input, answers });
  assert.deepEqual(await manage('preferences.update', { notifications: false }), { value: true, pages: [] });
  assert.deepEqual(calls.at(-1), ['preferences.update', { notifications: false }]);
  assert.equal(told.times, 1);
  await manage('jev.status');
  assert.equal(told.times, 1, 'looking changes nothing');
  await assert.rejects(manage('preferences.update', { nothing: 1 }), /Invalid input/);
  const before = calls.length;
  for (const op of ['terminal.start', 'terminal.input', 'workspace.write', 'workspace.delete', 'phone.configure', 'phone.confirm', 'phone.remove', 'window.control', 'preview.action', 'github.push', 'project.chooseFolder', 'app.openFolder', 'link.open'])
    await assert.rejects(manage(op), /only be done on your computer/, op);
  await assert.rejects(manage('cliRuntime.terminal', { runtime: 'codex', purpose: 'interactive' }), /terminal stays on your computer/);
  assert.equal(calls.length, before);
  await phone.answer('phone.pushes', undefined);
  const shut = desk({ 'preferences.update': true }, {}, { 'phone.manages': false });
  await assert.rejects(shut.phone.answer('phone.manage', { op: 'preferences.update', input: { notifications: false } }), /does not let phones change its settings/);
  await assert.rejects(shut.phone.answer('phone.code', { code: 'abcdefgh123' }), /does not let phones/);
  await assert.rejects(shut.phone.answer('phone.codex', { begin: true }), /does not let phones/);
  assert.equal(shut.calls.length, 0);
});
test('a question of the computer is asked on the phone, and pages open where the user is', async () => {
  const seen: string[] = [];
  const real = {
    dialog: { showMessageBox: async () => (seen.push('box'), { response: 0 }), showOpenDialog: async () => ({}), showSaveDialog: async () => ({}) },
    shell: { openExternal: async (url: string) => void seen.push(url), openPath: async () => '' },
    clipboard: { writeText: async (t: string) => void seen.push(t) },
  };
  const { dialog: box, shell, clipboard } = forPhone(real.dialog, real.shell, real.clipboard) as any;
  let removed = 0;
  const remove = async () => {
    if ((await box.showMessageBox(null, { title: 'Remove it?', message: 'Gone', buttons: ['Keep', 'Remove'], cancelId: 0, type: 'warning' })).response !== 1) return false;
    removed++;
    await shell.openExternal('https://example.com/a');
    await clipboard.writeText('https://example.com/b');
    return true;
  };
  const first = await away([], remove);
  assert.ok('asks' in first && first.asks.title === 'Remove it?' && first.asks.serious);
  assert.equal(removed, 0, 'nothing happens before the answer');
  assert.deepEqual(await away([0], remove), { value: false, pages: [] });
  assert.deepEqual(await away([1], remove), { value: true, pages: ['https://example.com/a', 'https://example.com/b'] });
  assert.deepEqual(seen, []);
  await assert.rejects(away([], () => box.showOpenDialog({})), /Choose this on your computer/);
  const back = 'https://example.com/oauth?redirect_uri=http%3A%2F%2F127.0.0.1%3A8123%2Fcallback';
  assert.deepEqual(await away([], () => shell.openExternal(back)), { value: undefined, pages: [], there: true });
  assert.deepEqual(seen, [back], 'a sign-in that ends on the computer opens there');
  assert.equal((await box.showMessageBox({})).response, 0);
  assert.equal(seen.at(-1), 'box', 'the computer itself is asked as before');
});
test('Cursor’s link is only taken from Cursor', () => {
  const said = (url: string) => `Waiting\r\nOpen a browser and navigate to this link: ${url}\r\n`;
  assert.equal(cursorSignInLink(said('https://cursor.com/loginDeepControl?challenge=a&uuid=b')), 'https://cursor.com/loginDeepControl?challenge=a&uuid=b');
  for (const bad of ['https://cursor.com.evil.com/loginDeepControl?a=b', 'http://cursor.com/loginDeepControl', 'https://cursor.com/other']) assert.equal(cursorSignInLink(said(bad)), null);
});
test('the phone speaks and the computer writes: sound arrives as it was, and settings stay out of reach', async () => {
  const { phone, calls, told } = desk({ 'voice.audio': { text: 'hello', cut: 1 } });
  assert.equal(await phone.answer('phone.listen', undefined), 'v1');
  const pcm = new Uint8Array([1, 0, 255, 127]);
  assert.deepEqual(await phone.answer('phone.hear', { id: CHAT, base64: Buffer.from(pcm).toString('base64'), cut: 1 }), { text: 'hello', cut: 1 });
  assert.deepEqual(calls.at(-1), ['voice.audio', { id: CHAT, pcm, cut: 1 }]);
  await assert.rejects(phone.answer('phone.hear', { id: CHAT, base64: 'not sound!', cut: 1 }), /Invalid input/);
  for (const op of ['voice.start', 'voice.audio', 'voice.online', 'voice.groq', 'voice.download', 'voice.remove']) await assert.rejects(phone.answer(op, undefined), /only be done on your computer/, op);
  assert.equal(told.times, 0);
});
test('a computer that is too old for something is named as the reason, and other faults keep their words', async () => {
  const { phone } = desk();
  const refused = await phone.answer('something.newer', undefined).then(() => null, (e: Error) => e);
  assert.match(older(refused!).message, /needs a newer Milo on your computer/);
  assert.match(older(refused!, true).message, /writes down what you say, and its Milo is too old/);
  assert.equal(older(new Error('The microphone was disconnected.'), true).message, 'The microphone was disconnected.');
});
test('the window follows when the phone gives a conversation to another agent', async () => {
  const { phone, calls, told } = desk({ 'runtime.select': 'codex' });
  await phone.answer('phone.switch', { chatId: CHAT, runtime: 'codex' });
  assert.deepEqual(calls.at(-1), ['runtime.select', { chatId: CHAT, runtime: 'codex' }]);
  assert.deepEqual(told.moved, [CHAT]);
});
test('what comes with an allowed operation is checked', async () => {
  const { phone, calls } = desk();
  await assert.rejects(phone.answer('phone.send', { chatId: 'x', text: 'hi' }), /Invalid input/);
  await assert.rejects(phone.answer('phone.send', { chatId: CHAT, text: 'hi', approvalLevel: 'full' }), /Invalid input/);
  await assert.rejects(phone.answer('phone.approve', { chatId: CHAT, approvalId: 'a', decision: 'always' }), /Invalid input/);
  assert.equal(calls.length, 0);
});
test('a file of any type comes in parts, whole and in order, or not at all', async () => {
  const { phone, calls } = desk();
  const file = '22222222-2222-4222-8222-222222222222';
  const data = Buffer.from('any bytes \0 at all');
  const part = (from: number, to: number, more: object = {}) => phone.answer('phone.attach', { chatId: CHAT, file, name: 'tool.exe', size: data.length, at: from, base64: data.subarray(from, to).toString('base64'), ...more });
  assert.equal(await part(0, 6), false);
  assert.equal(await part(6, 12), false);
  assert.equal(await part(6, 12), false, 'sent again after a lost connection: there once');
  assert.equal(await part(12, 99), true);
  assert.deepEqual([calls[0][0], calls[0][1].id, calls[0][1].files[0].name, Buffer.from(calls[0][1].files[0].data).equals(data)], ['attach', CHAT, 'tool.exe', true]);
  assert.equal(await part(12, 99), true, 'the last one again: still there once');
  assert.equal(calls.length, 1);
  const other = (from: number, to: number, more: object = {}) => part(from, to, { file: '44444444-4444-4444-8444-444444444444', ...more });
  await other(0, 6);
  await assert.rejects(other(9, 12), /did not arrive completely/);
  await assert.rejects(other(6, 12), /did not arrive completely/, 'it is forgotten after that');
  await other(0, 6);
  await assert.rejects(other(6, 12, { chatId: '33333333-3333-4333-8333-333333333333' }), /did not arrive completely/, 'not into another conversation');
  await assert.rejects(other(0, 6, { size: 3 }), /did not arrive completely/);
  await assert.rejects(part(0, 6, { size: 200 * 1024 * 1024 }), /Invalid input/);
  await assert.rejects(part(0, 6, { base64: 'x'.repeat(1024 * 1024) }), /Invalid input/);
  assert.equal(await phone.answer('phone.attach', { chatId: CHAT, file: '55555555-5555-4555-8555-555555555555', name: 'empty', size: 0, at: 0, base64: '' }), true);
  for (const n of [3, 4, 6]) await part(0, 6, { file: `${n}2222222-2222-4222-8222-222222222222` });
  await assert.rejects(part(0, 6, { file: '92222222-2222-4222-8222-222222222222' }), /still taking your other files/);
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
    rateLimits: [{ label: 'Day', usedPercent: 30, resetsAt: '2027-01-01T08:00:00.000Z' }, { label: 'Week', usedPercent: null, resetsAt: null }],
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
  assert.deepEqual(agent.limits, [{ label: 'Day', left: 70, resetsAt: '2027-01-01T08:00:00.000Z' }]);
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

test('the phone sees the signed-in accounts by name, chooses one, and never the API key', async () => {
  const state = {
    runtime: 'codex', route: 'subscription', account: { checked: true, signedIn: true }, detection: { installed: true }, gate: { executionEnabled: true },
    models: [{ id: 'plain', name: 'Plain', efforts: [] }], rateLimits: [], clock: { startedAt: null }, approvals: [], questions: [], usage: null, model: 'plain', text: '', turn: 'idle',
  };
  const { phone, calls } = desk({
    'cliRuntime.status': { account: { signedIn: true }, detection: { installed: true }, gate: { executionEnabled: true } }, 'cliRuntime.state': state, 'cliRuntime.configure': {},
    'cliRuntime.offer': { signedIn: true, error: '', models: [{ id: 'other', name: 'Other', efforts: ['low'], description: 'private' }] },
  });
  const COLLEGE = 'account-0123abcd';
  (phone as any).deps.accounts = () => [
    { runtime: 'codex', route: 'subscription', name: null, accountType: 'ChatGPT Plus', state: 'signed-in', email: 'someone@example.invalid' },
    { runtime: 'codex', route: COLLEGE, name: 'College', accountType: 'ChatGPT Pro', state: 'signed-in', email: 'second@example.invalid' },
    { runtime: 'codex', route: 'account-99999999', name: 'Old', accountType: null, state: 'signed-out', email: null },
    { runtime: 'codex', route: 'api-key', name: null, accountType: 'OpenAI API key', state: 'signed-in', keyPresent: true, email: null },
  ];
  const agents = await phone.answer('phone.agents', undefined) as any[];
  assert.deepEqual(agents.find((a) => a.runtime === 'codex').accounts, [{ route: 'subscription', name: 'ChatGPT Plus', about: '' }, { route: COLLEGE, name: 'College', about: 'ChatGPT Pro' }]);
  assert.doesNotMatch(JSON.stringify(agents), /example\.invalid/);
  const at = { chatId: CHAT, runtime: 'codex' };
  assert.equal((await phone.answer('phone.catalog', { ...at, route: 'subscription' }) as any).models[0].id, 'plain', 'its own account needs no further question');
  assert.deepEqual(await phone.answer('phone.catalog', { ...at, route: COLLEGE }), { models: [{ id: 'other', name: 'Other', efforts: ['low'], isDefault: undefined }], reason: '' });
  await phone.answer('phone.choose', { chatId: CHAT, model: 'other', effort: 'low', route: COLLEGE });
  assert.deepEqual(calls.at(-1), ['cliRuntime.configure', { runtime: 'codex', chatId: CHAT, model: 'other', effort: 'low', route: COLLEGE }]);
  calls.length = 0;
  for (const route of ['account-99999999', 'account-77777777']) {
    await assert.rejects(phone.answer('phone.choose', { chatId: CHAT, model: 'other', effort: null, route }), /signed out/);
    await assert.rejects(phone.answer('phone.catalog', { ...at, route }), /signed out/);
  }
  await assert.rejects(phone.answer('phone.choose', { chatId: CHAT, model: 'other', effort: null, route: 'api-key' }), /Invalid input/);
  assert.equal(calls.length, 0);
});

test('free models start from the phone only when nothing on the computer has to close', async () => {
  const { phone, calls } = desk({ 'agent.place': 'w1', 'agent.connect': { phase: 'ready' } }, { runtime: 'opencode' });
  const deps = (phone as any).deps;
  const catalog = () => phone.answer('phone.catalog', { chatId: CHAT, runtime: 'opencode' }) as Promise<any>;
  assert.equal((await catalog()).startable, true);
  await phone.answer('phone.free', { chatId: CHAT });
  assert.deepEqual(calls, [['agent.place', { chatId: CHAT, quiet: true }], ['agent.connect', { workspaceId: 'w1' }]]);
  calls.length = 0;
  // Another folder with unsaved work is open there: the phone leaves it alone.
  deps.toolsFree = () => false;
  assert.equal('startable' in (await catalog()), false);
  await phone.answer('phone.free', { chatId: CHAT });
  assert.equal(calls.length, 0);
  // Its own folder is open, and OpenCode only has to start.
  deps.openCode = () => ({ workspaceId: 'w2', snapshot: { phase: 'disconnected', installed: true, catalogue: { models: [], providers: [] }, permissions: [], activity: [], messages: [] } });
  await phone.answer('phone.free', { chatId: CHAT });
  assert.deepEqual(calls, [['agent.connect', { workspaceId: 'w2' }]]);
});

test('a phone reads and switches the skills on the computer, and decides nothing else about them', async () => {
  const skills = [{ id: 'layout', on: true }, { id: 'odd', on: false, doubts: ['It asks for keys.'] }];
  const view = { skills, folders: [{ path: 'C:/Users/ann/skills', count: 2 }], quick: true, news: [], looked: null };
  const { phone } = desk({ 'skills.view': view, 'skills.set': view, 'skills.text': { text: 'Use spacing' } });
  assert.deepEqual(await phone.answer('skills.view', {}), { ...view, folders: [] });
  assert.deepEqual(await phone.answer('skills.set', { id: 'layout', on: false }), { ...view, folders: [] });
  assert.deepEqual(await phone.answer('skills.text', { chatId: null, id: 'layout' }), { text: 'Use spacing' });
  await assert.rejects(phone.answer('skills.text', { chatId: null, id: 'other' }), /not there/);
  await assert.rejects(phone.answer('skills.set', { id: 'odd', on: true }), /at your computer/);
  await phone.answer('skills.set', { id: 'odd', on: false });
  for (const [op, input] of [['skills.find', { words: 'design' }], ['skills.keep', { id: 'layout', hash: 'a'.repeat(64) }], ['skills.update', { id: 'layout', hash: 'a'.repeat(64) }], ['skills.remove', { id: 'layout' }], ['skills.quick', { on: true }], ['skills.use', { chatId: CHAT, id: 'layout', hash: null, scripts: true }]] as const)
    await assert.rejects(phone.answer(op, input), /only be done on your computer/);
});
test('routines on the phone: names instead of folders, and folders and Windows stay with the computer', async () => {
  const run = { id: 'x', chatId: CHAT, slot: '', status: 'done', startedAt: '', note: '', files: ['news.md'], text: 'a'.repeat(1500) };
  const view = {
    routines: [{ id: CHAT, name: 'News', folder: 'C:\\Users\\someone\\Routines\\News', sources: ['C:\\Users\\someone\\My notes', '/home/someone/more/'], deliver: 'D:\\Results', runs: Array(30).fill(run) }],
    asks: [], startsWithWindows: true, posts: Array(30).fill({ state: 'posted' }), accounts: [], money: { most: 0, spent: 0 },
  };
  const { phone, calls, told } = desk({ 'routines.view': view, 'routines.decide': view, 'routines.read': 'The news.' });
  const seen = (await phone.answer('routines.view', undefined)) as any;
  assert.doesNotMatch(JSON.stringify(seen), /someone|Results\\/);
  assert.deepEqual([seen.away, seen.startsWithWindows, seen.routines[0].folder, seen.routines[0].sources, seen.routines[0].deliver], [true, null, null, ['My notes', 'more'], 'Results']);
  assert.deepEqual([seen.routines[0].runs.length, seen.routines[0].runs[0].text.length], [20, 300]);
  assert.equal(await phone.answer('routines.read', { id: CHAT, run: CHAT, file: 'news.md' }), 'The news.');
  assert.equal(told.times, 0, 'reading changes nothing');
  assert.equal(((await phone.answer('routines.decide', { ask: CHAT, value: 'again' })) as any).away, true);
  assert.equal(told.times, 1);
  assert.equal(seen.posts.length, 20);
  for (const op of ['posts.connect', 'posts.disconnect', 'posts.money', 'posts.console']) await assert.rejects(phone.answer(op, { place: 'x', most: 5 }), /only be done on your computer/, op);
  for (const op of ['routines.source', 'routines.deliver', 'routines.open', 'routines.windows']) await assert.rejects(phone.answer(op, { id: CHAT, on: true }), /only be done on your computer/, op);
  assert.equal(calls.length, 3);
  assert.deepEqual(await phone.answer('phone.news', undefined), { news: [], asks: [], due: [] });
});
test('a phone reads what is shared and answers, without the invitations, and lets nothing more out', async () => {
  const box = 'a'.repeat(40);
  const { phone, calls } = desk({ 'share.view': { name: 'Asha', address: 'https://x', theirs: [], branches: [], mine: [{ box, address: 'https://x', invites: [{ token: 't', link: 'milo://share#secret' }], people: [] }] }, 'share.read': { messages: [] }, 'share.branch': { chatId: CHAT } });
  const view = await phone.answer('share.view', undefined);
  assert.doesNotMatch(JSON.stringify(view), /secret|https/);
  assert.ok(phone.every('share.view'));
  assert.deepEqual(await phone.answer('share.branch', { box, after: null, back: true }), { chatId: CHAT });
  await assert.rejects(phone.answer('share.room', { box, chatId: CHAT, on: true }), /on your computer/);
  assert.ok(!calls.some(([op]) => op === 'share.room'));
});
