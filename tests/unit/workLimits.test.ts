import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { AgentModel } from '../../src/shared/agent';
import type { CodingRuntime } from '../../src/shared/antigravity';
import type { ConnectionIssue } from '../../src/shared/connections';
import { DESCRIBED, FREE_ON, FREE_PLANS, extraProviders, freeKind, ONLINE_SOURCES, serviceOn } from '../../src/shared/freeSources';
import type { CliRateLimit, CliRoute } from '../../src/shared/runtimes';
import { GO_ON, type LimitSetting } from '../../src/shared/workLimits';
import { goodAt } from '../../src/shared/workModels';
import { Repository } from '../../src/main/database';
import { FreeRests } from '../../src/main/freeRests';
import { FreeWatch } from '../../src/main/freeWatch';
import { withProviders } from '../../src/main/opencodeConnection';
import { officialModels, type PublicModel } from '../../src/main/modelCatalogue';
import { WorkLimits } from '../../src/main/workLimits';

const quota = (resetAt: string | null = null): ConnectionIssue => ({ kind: 'quota', title: 'Limit', message: 'Usage limit reached.', status: null, retryAfterSeconds: null, resetAt });
const PRIVATE = 'opencode/deepseek-v4.1-flash-free';

/** A conversation in Work with a stand-in for every agent. What each one is asked to do is kept. */
async function limits(more: { mode?: 'chat' | 'work'; runtime?: CodingRuntime; model?: string; free?: string[]; accounts?: Record<string, { route: CliRoute; signedIn: boolean; limits?: CliRateLimit[] }[]>; toolsFolder?: boolean; toolsBusy?: boolean; refuses?: string[] } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-limits-'));
  const repo = new Repository(path.join(root, 'milo.sqlite3'));
  const chatId = repo.createChat('Work', null).id;
  repo.addRuntimeMessage(chatId, 'user', 'Build the page', { runtime: 'claude-code' });
  const now = { runtime: more.runtime || ('claude-code' as CodingRuntime), model: more.model || '', issue: quota() as ConnectionIssue | null, busy: false, shares: false, toolsFolder: more.toolsFolder !== false };
  const did: string[] = [];
  const told: string[] = [];
  const routes: Record<string, CliRoute> = {};
  const free = (more.free || [PRIVATE]).map((id) => ({ id, name: id.split('/').at(-1)!, efforts: [], defaultEffort: null, verified: true, images: false }));
  const models = [...new Set([...free.map((m) => m.id), ...(more.model ? [more.model] : [])])].map((id) => ({ providerId: id.split('/')[0], id: id.slice(id.indexOf('/') + 1), name: id.split('/').at(-1)!, inProject: true }));
  let session: { id: string; providerId: string; modelId: string; agentId: string } | null = null;
  const use = (id: string) => (session = { id: 'session', agentId: 'build', providerId: id.split('/')[0], modelId: id.slice(id.indexOf('/') + 1) });
  if (more.model) use(more.model);
  const desktop = async (operation: string, input: any) => {
    if (operation === 'cliRuntime.configure') routes[input.runtime] = input.route;
    if (operation === 'cliRuntime.send' || operation === 'agent.prompt') {
      assert.equal(input.text, GO_ON);
      const who = operation === 'agent.prompt' ? 'opencode' : input.runtime;
      if (more.refuses?.includes(who)) throw Error(`${who} did not take it.`);
      did.push(who === 'opencode' ? `opencode ${session!.providerId}/${session!.modelId}` : `${who} ${routes[who] || 'subscription'}`);
      repo.addRuntimeMessage(chatId, 'user', input.text, { runtime: who });
      now.issue = null;
      return true;
    }
    if (operation === 'agent.create' || operation === 'agent.configure') return use(`${input.providerId}/${input.modelId}`);
    if (operation === 'agent.resume') return { selected: session };
    return null;
  };
  const accounts = more.accounts || {};
  const open = () => ({ workspaceId: 'ws', snapshot: { phase: 'ready', reconciled: true, selected: session, catalogue: { models, agents: [{ id: 'build', mode: 'primary' }] } } as never });
  const reopened = () => new WorkLimits(repo, {
    desktop: desktop as never,
    applies: () => (more.mode || 'work') === 'work',
    runtime: () => now.runtime,
    issue: () => now.issue,
    busy: () => now.busy,
    place: async (_chat, asked) => {
      if (more.toolsBusy && !asked) return null;
      now.toolsFolder = true;
      return open();
    },
    openCode: () => (now.toolsFolder ? open() : null),
    free: async (_chat, allow) => free.filter((m) => allow(m.id, false)) as never,
    points: () => null,
    accounts: (runtime) => (accounts[runtime] || []).map((a) => ({ route: a.route })),
    status: async (runtime, route) => {
      const a = accounts[runtime]?.find((x) => x.route === route);
      return { installed: Boolean(a), signedIn: Boolean(a?.signedIn), blocked: '', limits: a?.limits || [] };
    },
    known: (runtime) => ({ ready: Boolean(accounts[runtime]), reason: '' }),
    route: (runtime) => routes[runtime] || 'subscription',
    shares: () => now.shares,
    holdsNotes: () => false,
    share: (_chat, on) => void (now.shares = on),
    switchTo: async (_chat, runtime, why) => {
      now.runtime = runtime;
      repo.addHandoffEvent(chatId, why, { id: 'h', status: 'pending' });
    },
    changed: () => {},
    told: (_chat, title, text) => void told.push(`${title}: ${text}`),
  });
  const service = reopened();
  const set = (choice: LimitSetting['choice'], helpers: LimitSetting['helpers'] = ['free']) => service.set(chatId, { choice, helpers });
  const limit = (issue = quota()) => void (now.issue = issue);
  return { repo, chatId, service, reopened, now, did, told, routes, set, limit, close: async () => (repo.close(), rm(root, { recursive: true, force: true, maxRetries: 5 })) };
}
const events = (repo: Repository, chatId: string) => repo.chat(chatId).messages.filter((m) => m.agentId === 'milo:handoff').map((m) => m.content);

test('it starts by asking, so nothing goes on by itself, and Chat never does', async () => {
  const a = await limits();
  assert.equal(a.service.setting(a.chatId).choice, 'ask');
  assert.equal(a.service.takes(a.chatId), false);
  assert.equal(await a.service.takeOver(a.chatId), false);
  assert.deepEqual(a.did, []);
  // The button is the user's own word.
  assert.equal(await a.service.takeOver(a.chatId, true), true);
  assert.deepEqual(a.did, [`opencode ${PRIVATE}`]);
  await a.close();

  const chat = await limits({ mode: 'chat' });
  chat.set('free');
  assert.equal(chat.service.takes(chat.chatId), false);
  assert.equal(await chat.service.takeOver(chat.chatId, true), false);
  assert.deepEqual(chat.did, []);
  assert.equal(chat.service.view(chat.chatId).limited?.who, 'Claude Code');
  await chat.close();
});

test('after a restart the conversation still says that its agent is at its limit, until it is over or something new was sent', async () => {
  const reset = new Date(Date.now() + 3_600_000).toISOString();
  const a = await limits();
  a.limit(quota(reset));
  assert.equal(a.service.view(a.chatId).limited?.until, reset);
  // In the same run the agent's own word counts: it says that nothing is wrong any more.
  a.now.issue = null;
  assert.equal(a.service.view(a.chatId).limited, null);
  assert.deepEqual(a.reopened().view(a.chatId).limited, { who: 'Claude Code', until: reset });
  a.now.runtime = 'codex';
  assert.equal(a.reopened().view(a.chatId).limited, null);
  a.now.runtime = 'claude-code';
  a.limit(quota(reset));
  a.reopened().view(a.chatId);
  a.now.issue = null;
  a.repo.addRuntimeMessage(a.chatId, 'user', 'And now?', { runtime: 'claude-code' });
  assert.equal(a.reopened().view(a.chatId).limited, null);
  a.limit(quota(new Date(Date.now() - 1000).toISOString()));
  a.reopened().view(a.chatId);
  a.now.issue = null;
  assert.equal(a.reopened().view(a.chatId).limited, null);
  await a.close();
});

test('only a limit hands over: any other failure stays with the user', async () => {
  const a = await limits();
  a.set('free');
  a.limit({ ...quota(), kind: 'network' });
  assert.equal(a.service.takes(a.chatId), false);
  a.limit();
  assert.equal(a.service.takes(a.chatId), true);
  a.now.busy = true;
  assert.equal(a.service.takes(a.chatId), false);
  await a.close();
});

test('the best allowed free model goes on, the conversation says who and why, and Milo offers to go back', async () => {
  const reset = new Date(Date.now() + 3_600_000).toISOString();
  const a = await limits({ free: ['nvidia/moonshotai/kimi-k3.1-pro', 'opencode/hy4-flash-free', PRIVATE] });
  a.set('free');
  a.limit(quota(reset));
  assert.equal(await a.service.takeOver(a.chatId), true);
  assert.deepEqual(a.did, [`opencode ${PRIVATE}`]);
  assert.match(events(a.repo, a.chatId)[0], /^Claude Code reached its limit\. deepseek-v4\.1-flash-free in OpenCode goes on$/);
  assert.equal(a.told.length, 1);
  assert.deepEqual(a.service.view(a.chatId).back, { who: 'Claude Code', until: reset });
  const back = await a.service.goBack(a.chatId, false);
  assert.equal(a.now.runtime, 'claude-code');
  assert.equal(back.back, null);
  // Going back only switches.
  assert.equal(a.did.length, 1);
  await a.close();
});

test('a private project gives nothing to a service that may learn from it', async () => {
  const a = await limits({ free: ['nvidia/moonshotai/kimi-k3.1-pro'] });
  a.set('free');
  assert.equal(await a.service.takeOver(a.chatId), false);
  assert.match(a.service.view(a.chatId).note, /this project is private/);
  a.service.share(a.chatId, true);
  assert.equal(await a.service.takeOver(a.chatId), true);
  assert.deepEqual(a.did, ['opencode nvidia/moonshotai/kimi-k3.1-pro']);
  await a.close();
});

test('the ticked agents take over in their order, only with a plan that has something left', async () => {
  const full: CliRateLimit[] = [{ label: '5 hours', usedPercent: 100, resetsAt: new Date(Date.now() + 3_600_000).toISOString(), reached: true } as never];
  const a = await limits({ accounts: { codex: [{ route: 'subscription', signedIn: true, limits: full }, { route: 'account:second' as CliRoute, signedIn: true }], cursor: [{ route: 'subscription', signedIn: true }] } });
  a.set('agents', ['codex', 'cursor', 'free']);
  assert.equal(await a.service.takeOver(a.chatId), true);
  // Codex is at its limit too: its second account is not taken instead.
  assert.deepEqual(a.did, ['cursor subscription']);
  await a.close();
});

test('never the agent itself with another account, and never a key that costs money', async () => {
  const a = await limits({ accounts: { 'claude-code': [{ route: 'subscription', signedIn: true }, { route: 'account:second' as CliRoute, signedIn: true }], codex: [{ route: 'api-key', signedIn: true }] } });
  a.set('agents', ['claude-code', 'codex']);
  assert.equal(await a.service.takeOver(a.chatId), false);
  assert.deepEqual(a.did, []);
  const { note } = a.service.view(a.chatId);
  assert.match(note, /Claude Code itself is at its limit/);
  assert.match(note, /Codex is not signed in to a plan/);
  await a.close();
});

test('a conversation that would use a key gets the plan first', async () => {
  const a = await limits({ accounts: { codex: [{ route: 'subscription', signedIn: true }] } });
  a.routes.codex = 'api-key';
  a.set('agents', ['codex']);
  assert.equal(await a.service.takeOver(a.chatId), true);
  assert.deepEqual(a.did, ['codex subscription']);
  await a.close();
});

test('a free model at its limit is followed by one of another service, and nobody has the same message twice', async () => {
  const a = await limits({ runtime: 'opencode', model: PRIVATE, free: [PRIVATE, 'opencode/hy4-flash-free', 'zai/glm-4.7-flash'], accounts: { codex: [{ route: 'subscription', signedIn: true }] } });
  a.set('agents', ['free', 'codex']);
  assert.equal(await a.service.takeOver(a.chatId), true);
  // The limit counts for the whole service.
  assert.deepEqual(a.did, ['opencode zai/glm-4.7-flash']);
  assert.ok(new FreeRests(a.repo).until(PRIVATE));
  a.limit();
  assert.equal(await a.service.takeOver(a.chatId), true);
  assert.deepEqual(a.did.slice(1), ['codex subscription']);
  a.limit();
  assert.equal(await a.service.takeOver(a.chatId), false);
  // The one to go back to is the one that the user chose.
  assert.match(a.service.view(a.chatId).back!.who, /deepseek/);
  await a.close();
});

test('stopping while Milo looks for the next one ends it', async () => {
  const a = await limits();
  a.set('free');
  const going = a.service.takeOver(a.chatId);
  assert.match(a.service.view(a.chatId).switching!, /reached its limit/);
  a.service.cancel(a.chatId);
  assert.equal(await going, false);
  assert.deepEqual(a.did, []);
  await a.close();
});

test('a free model opens the project in the tools itself, and asks about work there only when the user pressed the button', async () => {
  const a = await limits({ toolsFolder: false });
  a.set('free');
  assert.equal(await a.service.takeOver(a.chatId), true);
  assert.deepEqual(a.did, [`opencode ${PRIVATE}`]);
  await a.close();
  const b = await limits({ toolsFolder: false, toolsBusy: true });
  b.set('free');
  assert.equal(await b.service.takeOver(b.chatId), false);
  assert.match(b.service.view(b.chatId).note, /another one with work in it is open there/);
  assert.equal(await b.service.takeOver(b.chatId, true), true);
  await b.close();
});

test('without its folder open in the tools OpenCode is passed over, and the next one is asked', async () => {
  const a = await limits({ toolsFolder: false, toolsBusy: true, accounts: { codex: [{ route: 'subscription', signedIn: true }] } });
  a.set('agents', ['free', 'codex']);
  assert.equal(await a.service.takeOver(a.chatId), true);
  assert.deepEqual(a.did, ['codex subscription']);
  await a.close();
});

test('each conversation can differ from the usual choice', async () => {
  const a = await limits();
  a.service.set(null, { choice: 'free', helpers: ['free'] });
  assert.equal(a.service.setting(a.chatId).choice, 'free');
  a.set('ask');
  assert.equal(a.service.setting(a.chatId).choice, 'ask');
  assert.equal(a.service.view(a.chatId).own, true);
  assert.equal(a.service.set(a.chatId, null).setting.choice, 'free');
  await a.close();
});

// ---------- services ----------

const model = (id: string, more: Partial<AgentModel> = {}) => ({ providerId: id.split('/')[0], id: id.slice(id.indexOf('/') + 1), name: id, inputCost: 0, outputCost: 0, connected: true, inProject: true, ...more }) as AgentModel;

test('new services start switched off, and off means that nothing of them is free', () => {
  assert.deepEqual(ONLINE_SOURCES.filter((s) => s.startsOff).map((s) => s.id), ['agnes', 'freeai']);
  assert.equal(serviceOn('agnes', {}), false);
  assert.equal(serviceOn('nvidia', {}), true);
  assert.equal(freeKind(model('agnes/agnes-3.0-flash'), []), null);
  assert.equal(freeKind(model('agnes/agnes-3.0-flash'), [], { agnes: true }), 'free');
  assert.equal(freeKind(model('nvidia/x'), [], { nvidia: false }), null);
  // A free plan that is switched off is not used either.
  assert.equal(freeKind(model('groq/x', { inputCost: 1 }), ['groq'], { groq: false }), null);
});

test('OpenCode hears of FreeAI only while it is on, and it counts only with its key', () => {
  assert.equal(extraProviders({}), null);
  assert.deepEqual(Object.keys(extraProviders({ freeai: true })!), [...DESCRIBED]);
  assert.equal(freeKind(model('freeai/auto/coding:free', { connected: false }), [], { freeai: true }), null);
  assert.equal(freeKind(model('freeai/auto/coding:free'), [], { freeai: true }), 'free');
  // What the user has in that setting stays.
  const own = JSON.parse(withProviders('{"theme":"x","providers":{"mine":{}}}', { freeai: {} }));
  assert.deepEqual([own.theme, Object.keys(own.providers).sort()], ['x', ['freeai', 'mine']]);
  assert.equal(withProviders('{ // a comment', { freeai: {} }), '{ // a comment');
});

test('a free model says what it is good at', () => {
  assert.match(goodAt(PRIVATE), /^Good at: .*\.$/);
  assert.equal(goodAt('nvidia/unknown'), '');
});

test('the daily look tells once which free models are gone or cost money', async () => {
  const kept = new Map<string, unknown>([[FREE_PLANS, ['groq']], [FREE_ON, { zai: false }]]);
  const repo = { setting: (k: string, or: unknown) => structuredClone(kept.has(k) ? kept.get(k) : or), saveSetting: (k: string, v: unknown) => void kept.set(k, v) } as never;
  const pub = (id: string, cost = 0, more = {}): PublicModel => ({ providerId: id.split('/')[0], providerName: '', id: id.slice(id.indexOf('/') + 1), name: id, inputCost: cost, outputCost: cost, tools: true, input: [], output: [], ...more });
  let list: PublicModel[] = [pub('nvidia/a'), pub('nvidia/b'), pub('nvidia/c'), pub('groq/d', 1)];
  const told: number[] = [];
  const watch = new FreeWatch(repo, { list: async () => list, tell: (n) => void told.push(n.length) });
  watch.seen(['nvidia/a', 'nvidia/b', 'nvidia/c', 'ownservice/x-free'].map((id) => model(id)).concat(model('groq/d', { inputCost: 1 }), model('zai/off')));
  await watch.look();
  assert.deepEqual(told, []);
  assert.ok(watch.looked);
  list = [pub('nvidia/a', 2), pub('nvidia/b', 0, { deprecated: true }), pub('nvidia/c'), pub('groq/d', 1)];
  await watch.look();
  await watch.look();
  assert.deepEqual(told, [2]);
  assert.deepEqual(watch.news.map((n) => [n.model, n.what, n.service]), [['nvidia/a', 'paid', 'NVIDIA'], ['nvidia/b', 'gone', 'NVIDIA']]);
  watch.read();
  assert.deepEqual(watch.news, []);
});

test('the public list marks models that are about to go', async () => {
  const found = await officialModels(async () => new Response(JSON.stringify({ nvidia: { id: 'nvidia', name: 'NVIDIA', models: { a: { id: 'a', name: 'A', status: 'deprecated' }, b: { id: 'b', name: 'B' } } } })));
  assert.deepEqual(found.map((m) => [m.id, m.deprecated]), [['a', true], ['b', undefined]]);
});
