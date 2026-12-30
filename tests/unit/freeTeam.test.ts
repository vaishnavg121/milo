// Free models in Milo mode: limits, failures and silence in the middle of a step, who may see a project, and who works.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FreeRests, limitOf } from '../../src/main/freeRests';
import { AutoScores, hardFolder, judgeHard, noAnswer } from '../../src/main/autoScores';
import type { Evaluate } from '../../src/main/autoRouter';
import { guessWork, privacyOf, rankOf, smallHere } from '../../src/shared/workModels';
import { autoFixture, json, step, type Turn } from '../support/autoFixture';
import type { ConnectionIssue } from '../../src/shared/connections';

const HOUR = 3_600_000;
const DEEPSEEK = 'opencode/deepseek-v4.1-flash-free';
const MUSE = 'opencode/muse-ember-1.1-free';
const GLM = 'zai/glm-4.7-flash';
const KIMI = 'nvidia/moonshotai/kimi-k3.1-pro';
const LOCAL = 'ollama/qwen3.5:9b-32k';
const model = (id: string, privacy?: string) => ({ id, name: id.split('/').at(-1)!, efforts: [], ...(privacy ? { privacy } : {}) });
const issue = (kind: ConnectionIssue['kind'], message = kind as string, resetAt: string | null = null): ConnectionIssue => ({ kind, title: kind, message, status: null, retryAfterSeconds: null, resetAt });
const limit = { outcome: 'error' as const, issue: issue('quota', 'Daily limit reached.', new Date(Date.now() + 5 * HOUR).toISOString()) };
const works = json({ works: true, summary: 'It works.', issues: [] });
const accept = json({ verdict: 'accept', reason: 'Good.' });
const isPlan = (t: Turn) => /# Now: plan/.test(t.text);
const build = (t: Turn, name = 'a') => writeFile(path.join(t.folder, `${name}.test.js`), `require('node:test')('${name}', () => {});`).then(() => 'Built.');
const plan = (...steps: object[]) => json({ summary: 'A tool.', howToRun: 'node x', steps, prompt: 'PROMPT one' });
const usual = (t: Turn, ...steps: object[]) => (t.role === 'tester' ? works : t.role === 'worker' ? build(t) : isPlan(t) ? plan(...(steps.length ? steps : [step('one')])) : accept);
type Fixture = Awaited<ReturnType<typeof autoFixture>>;
const connect = (f: Fixture, ids: (string | ReturnType<typeof model>)[], plans = true) => {
  f.state.accounts.opencode = ['subscription'];
  f.state.signedIn = { codex: plans, 'claude-code': plans, opencode: true };
  f.state.models = (r) => (r === 'opencode' ? ids.map((id) => (typeof id === 'string' ? model(id) : id)) : null);
};
const with_ = async (script: Parameters<typeof autoFixture>[0], use: (f: Fixture) => Promise<void>, jev: Evaluate | null = null, extra: object = {}) => {
  const f = await autoFixture(script, jev, extra);
  try {
    await use(f);
  } finally {
    await f.close();
  }
};
const FREE = { installs: false, free: true, openCode: true };
const log = (f: Fixture) => f.run().log.map((l) => l.text).join('\n');

test('limits are told apart from faults, in the words of the services', () => {
  const now = Date.parse('2026-12-28T10:00:00Z');
  const kind = (text: string, provider = '') => {
    const l = limitOf(text, now, provider);
    return l && [l.kind, l.until && (l.until - now) / 60_000];
  };
  assert.deepEqual(kind('Rate limit reached for model `openai/gpt-oss-120b` on requests per day (RPD): Limit 100, Used 100. Please try again in 14m24s.'), ['quota', 14.4]);
  assert.deepEqual(kind('Rate limit reached on tokens per minute (TPM): Limit 8000. Please try again in 12.5s.'), ['rate-limit', 12.5 / 60]);
  assert.deepEqual(kind('Rate limit exceeded: free-models-per-day. Add 10 credits to unlock 1000 free model requests per day'), ['quota', 14 * 60 + 1]);
  assert.deepEqual(kind('You exceeded your current quota, please check your plan. GenerateRequestsPerDay', 'google'), ['quota', 22 * 60 + 1]);
  assert.deepEqual(kind('You exceeded your current quota. Please retry in 1 seconds.'), ['rate-limit', 1 / 60]);
  assert.deepEqual(kind('FreeUsageLimitError: Rate limit exceeded. Please try again later.'), ['quota', null]);
  assert.deepEqual(kind('429 Too Many Requests'), ['rate-limit', null]);
  assert.deepEqual(kind('Insufficient balance'), ['billing', null]);
  assert.equal(kind('Request too large for model: Limit 8000, Requested 12000, please reduce your message size. rate_limit_exceeded'), null);
  assert.equal(kind('503 Service overloaded'), null);
  assert.equal(kind('The model answered nothing.'), null);
});

test('a used-up service rests as a whole, longer each time, over a restart, and starts afresh once it works', () => {
  const store = new Map<string, unknown>();
  const repo = { setting: (k: string, d: unknown) => structuredClone(store.get(k) ?? d), saveSetting: (k: string, v: unknown) => void store.set(k, v) } as never;
  const now = Date.parse('2026-12-28T01:00:00Z');
  const hours = (r: FreeRests, at: number) => (Date.parse(r.until(MUSE, at)!) - at) / HOUR;
  const r = new FreeRests(repo);
  r.rest(DEEPSEEK, issue('quota'), now);
  r.rest(DEEPSEEK, issue('quota'), now + 5000);
  assert.ok(Math.abs(hours(r, now) - 1 / 3) < 0.01, 'the other model of the service rests too, and two agents at once are one refusal');
  assert.equal(r.until(GLM, now), null);
  assert.equal(r.until(MUSE, now + 1.1 * HOUR), null);
  r.rest(MUSE, issue('quota'), now + 1.1 * HOUR);
  assert.equal(hours(new FreeRests(repo), now + 1.1 * HOUR), 1);
  r.tryNow(now + 1.2 * HOUR);
  assert.equal(r.until(MUSE, now + 1.2 * HOUR), null);
  r.works(MUSE, now + HOUR);
  r.rest(MUSE, issue('quota'), now + 1.3 * HOUR);
  assert.equal(hours(r, now + 1.3 * HOUR), 1, 'the user’s own try before its time does not make the rest longer');
  r.rest(MUSE, issue('quota'), now + 2.4 * HOUR);
  assert.equal(hours(r, now + 2.4 * HOUR), 3, 'a turn that began before the refusal proves nothing');
  r.works(MUSE, now + 6 * HOUR);
  r.rest(MUSE, issue('rate-limit'), now + 7 * HOUR);
  assert.ok(Math.abs(hours(r, now + 7 * HOUR) - 2 / 60) < 0.001);
  assert.deepEqual(r.list(now + 7 * HOUR).map((x) => [x.name, x.why]), [['OpenCode', 'Too many requests']]);
});

test('labels, order and kinds of work', () => {
  assert.deepEqual([DEEPSEEK, GLM, KIMI, 'opencode/big-pickle', 'opencode/brand-new-free', 'mine/any'].map((m) => privacyOf(m)), ['private', 'private', 'shared', 'shared', 'shared', 'shared']);
  assert.equal(privacyOf('ollama/any', true), 'here');
  assert.equal(privacyOf('ollama/any'), 'shared', 'a name alone proves nothing');
  assert.deepEqual([rankOf(DEEPSEEK, 'web'), rankOf(MUSE, 'review'), rankOf(KIMI, 'hard'), rankOf(LOCAL, 'small'), rankOf(GLM, 'web')], [0, 0, 0, 3, null]);
  assert.deepEqual(['ollama/qwen3.5:9b-32k', 'ollama/qwen3.8:27b', 'ollama/llama:70b', 'ollama/x'].map(smallHere), [true, false, false, true]);
  const kind = (title: string, files: string[] = [], difficulty = 'normal') => guessWork({ title, files, difficulty });
  assert.deepEqual([kind('Shop', ['index.html', 'a.js']), kind('Cover it', ['tests/a.js', 'b.test.js']), kind('Prices', ['data/p.csv']), kind('Guide', ['README.md']), kind('Rename', ['a.js'], 'easy'), kind('Server', ['server.js']), kind('The start page')], ['web', 'review', 'data', 'writing', 'small', 'backend', 'web']);
});

test('a score belongs to a kind of work, and the list is only the start', async () => {
  await with_(() => '', async (f) => {
    const s = new AutoScores(f.repo);
    const test = { ...noAnswer(''), points: 80 };
    s.tested('opencode', DEEPSEEK, test);
    s.tested('opencode', 'free/other', test);
    assert.equal(s.points('opencode', DEEPSEEK), 80);
    assert.ok(s.points('opencode', DEEPSEEK, 'web')! > 80 && s.points('opencode', 'free/other', 'web') === 80);
    for (let i = 0; i < 4; i++) s.worked('opencode', DEEPSEEK, false, 'normal', 'web');
    for (let i = 0; i < 4; i++) s.worked('opencode', DEEPSEEK, true, 'normal', 'data');
    const web = s.points('opencode', DEEPSEEK, 'web')!;
    const data = s.points('opencode', DEEPSEEK, 'data')!;
    assert.ok(web < 60 && data > 80, `${web} ${data}`);
    assert.match(s.words('opencode', DEEPSEEK, 'web'), /Work of this kind \(web pages and design\): 0% passed/);
    s.did('opencode', 'free/other', true, 'review');
    assert.equal(s.points('opencode', 'free/other'), 80, 'a test says nothing about building');
    assert.equal(s.hardDue('free/other'), true);
    s.hardTested('free/other', { ...test, points: 20 });
    assert.equal(s.hardDue('free/other'), false);
    assert.equal(s.points('opencode', 'free/other'), 50);
  });
});

test('the harder test: nothing done is nothing, a real solution gets everything, half of it half', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-hard-'));
  const said = '```json\n{"done":true,"files":["cart.js"],"note":"x"}\n```';
  const change = async (folder: string, file: string, from: string, to: string) => {
    const text = await readFile(path.join(folder, file), 'utf8');
    assert.ok(text.includes(from), `${file}: ${from}`);
    await writeFile(path.join(folder, file), text.replace(from, to));
  };
  const make = async (name: string) => {
    const folder = path.join(root, name);
    await mkdir(folder);
    await hardFolder(folder);
    return folder;
  };
  try {
    const none = await judgeHard(await make('none'), said, 5, {});
    assert.deepEqual([none.points, none.note], [0, 'changed nothing']);
    const half = await make('half');
    await change(half, 'cart.js', 'line.count = count', 'line.count += count');
    const some = await judgeHard(half, said, 5, {});
    const all = await make('all');
    await change(all, 'cart.js', 'line.count = count', 'line.count += count');
    await change(all, 'order.js', 'function total(cart)', 'function total(cart, code)');
    await change(all, 'order.js', 'const discount = 0;', `const { priceOf } = require('./prices.js');\n  const c = (code || '').toUpperCase();\n  if (c && !['TEN', 'PENS3'].includes(c)) throw new RangeError('Unknown code');\n  const pens = cart.find((l) => l.id === 'pen')?.count || 0;\n  const discount = c === 'TEN' ? Math.round(goods / 10) : c === 'PENS3' ? Math.floor(pens / 3) * priceOf('pen') : 0;`);
    await change(all, 'order.js', 'goods > FREE_FROM', 'goods - discount >= FREE_FROM');
    await change(all, 'receipt.js', "return [...lines,", "if (sums.discount) lines.push('Discount  -' + money(sums.discount));\n  return [...lines,");
    const whole = await judgeHard(all, said, 5, {});
    assert.deepEqual([whole.points, whole.note], [100, '']);
    assert.ok(some.points > 15 && some.points < 50, `${some.points} ${some.note}`);
    await writeFile(path.join(all, 'extra.js'), '');
    const extra = await judgeHard(all, 'done', 5, {});
    assert.ok(extra.points < whole.points && /other files/.test(extra.note));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('a limit, a failure and silence in the middle of a step: the next model goes on in the same files', async () => {
  const turns: string[] = [];
  let limits = 0;
  await with_(async (t) => {
    if (t.role !== 'worker') return usual(t);
    turns.push(t.model);
    if (t.model.startsWith('opencode/')) {
      limits++;
      await writeFile(path.join(t.folder, 'half.js'), '// half\n');
      return limit;
    }
    if (t.model === GLM) return { outcome: 'error', issue: issue('unavailable', 'OpenCode’s model did not answer any more.') };
    assert.match(t.text, /was stopped half way by a used-up limit[\s\S]*Changed: [^\n]*half\.js[\s\S]*started and was interrupted[\s\S]*did not answer any more/);
    return build(t);
  }, async (f) => {
    connect(f, [DEEPSEEK, MUSE, GLM, 'free/last'], false);
    f.auto.start(f.chatId, 'x', FREE);
    const run = await f.until('finished', 'needs-you', 'paused', 'waiting');
    assert.equal(run.status, 'finished', log(f));
    assert.equal(limits, 1, 'every model of the used-up service rests');
    assert.deepEqual(turns.slice(-1), ['free/last']);
    const [first] = run.steps[0].attempts;
    assert.deepEqual([first.limit, first.interrupted], [true, true]);
    assert.ok(first.files.some((x) => /half\.js/.test(x)));
    const scores = new AutoScores(f.repo);
    assert.ok(!scores.get('opencode', first.pick.model).all, 'a limit is no fault of the model');
    assert.ok(scores.get('opencode', GLM).all, 'silence is');
    assert.equal(f.auto.view(f.chatId).resting![0].name, 'OpenCode');
  });
});

test('nine services that stop one after the other do not stop the project', async () => {
  const ids = Array.from({ length: 9 }, (_, i) => `s${i}/m`);
  await with_((t) => (t.role === 'worker' && t.model !== 's8/m' ? limit : usual(t)), async (f) => {
    connect(f, ids.map((id) => model(id, 'private')), false);
    // The lead keeps out of the way of the count.
    f.auto.start(f.chatId, 'x', { ...FREE, share: true });
    const run = await f.until('finished', 'needs-you', 'paused', 'waiting');
    assert.equal(run.status, 'finished', log(f));
    assert.ok(run.steps[0].attempts.filter((a) => a.limit).length >= 7);
  });
});

test('Free only: when every service is used up, Milo waits with a time, never takes a plan, and goes on by itself', async () => {
  let open = false;
  await with_((t) => (open || t.role !== 'worker' ? usual(t) : limit), async (f) => {
    connect(f, [DEEPSEEK, GLM]);
    f.auto.start(f.chatId, 'x', FREE);
    const run = await f.until('waiting', 'needs-you', 'paused', 'finished');
    assert.equal(run.status, 'waiting', log(f));
    assert.match(run.note, /Every free service that this project may use is at its limit[\s\S]*goes on by itself/);
    assert.doesNotMatch(run.note, /under Controls/);
    assert.ok(Date.parse(run.until!) - Date.now() > 4 * HOUR);
    assert.ok(f.turns.every((t) => t.runtime === 'opencode'), 'Codex and Claude are signed in, and are not used');
    open = true;
    f.auto.resume(f.chatId);
    assert.equal((await f.until('finished', 'needs-you', 'paused')).status, 'finished', log(f));
    assert.ok(f.turns.every((t) => t.runtime === 'opencode'));
  });
});

test('Free only and private: the wait says that the user could allow more services', async () => {
  await with_((t) => (t.role !== 'worker' ? usual(t) : limit), async (f) => {
    connect(f, [DEEPSEEK, GLM, KIMI]);
    f.auto.start(f.chatId, 'x', FREE);
    const run = await f.until('waiting', 'needs-you', 'paused', 'finished');
    assert.equal(run.status, 'waiting', log(f));
    assert.match(run.note, /goes on by itself[\s\S]*only do it when you allow them under Controls/);
  });
});

test('Free only: the user’s click lets Codex and Claude go on for this project', async () => {
  await with_((t) => (t.runtime === 'opencode' && t.role === 'worker' ? limit : usual(t)), async (f) => {
    connect(f, [DEEPSEEK]);
    f.auto.start(f.chatId, 'x', FREE);
    assert.equal((await f.until('waiting', 'needs-you', 'finished')).status, 'waiting');
    f.auto.choose(f.chatId, { team: 'helped' });
    assert.equal((await f.until('finished', 'needs-you', 'paused')).status, 'finished', log(f));
    assert.ok(f.turns.some((t) => t.runtime !== 'opencode'));
    assert.deepEqual(f.auto.view(f.chatId).choices, { team: 'helped', share: false, picker: 'milo' });
  });
});

test('Free only: a small model on this computer goes on with what it can, and hard steps wait', async () => {
  let planned = false;
  await with_((t) => {
    if (isPlan(t)) planned = true;
    if (planned && !isPlan(t) && t.model === DEEPSEEK) return limit;
    return usual(t, { ...step('easy one', 'node --test', 'easy'), files: ['a.test.js'], after: [] }, { ...step('hard one', 'node --test', 'hard'), files: ['b.js'], after: [] });
  }, async (f) => {
    connect(f, [model(DEEPSEEK), model(LOCAL, 'here')], false);
    f.auto.start(f.chatId, 'x', { ...FREE, agents: 1 });
    const run = await f.until('waiting', 'needs-you', 'paused', 'finished');
    assert.equal(run.status, 'waiting', log(f));
    assert.deepEqual(run.steps.map((s) => [s.title, s.status === 'done']), [['easy one', true], ['hard one', false]]);
    assert.ok(f.turns.filter((t) => t.model === LOCAL).length >= 2, 'it also judged the easy step');
    assert.ok(!f.turns.some((t) => t.model === LOCAL && isPlan(t)));
  });
});

test('a private project never reaches a service behind the switch, also not one chosen before', async () => {
  await with_((t) => usual(t), async (f) => {
    connect(f, [KIMI, 'opencode/big-pickle', 'opencode/brand-new-free'], false);
    f.auto.start(f.chatId, 'x', FREE);
    const run = await f.until('needs-you', 'finished', 'waiting');
    assert.equal(run.status, 'needs-you');
    assert.match(run.note, /may learn from what they are given, and this project is private/);
    assert.equal(f.turns.length, 0);
    // The user's switch is enough to go on.
    f.auto.choose(f.chatId, { share: true });
    assert.equal((await f.until('finished', 'needs-you')).status, 'finished', log(f));
    assert.ok(f.turns.length > 0 && f.turns.every((t) => privacyOf(t.model) === 'shared'));
    // Private again: what led and answered before gets nothing more.
    connect(f, [KIMI, DEEPSEEK], false);
    f.auto.choose(f.chatId, { share: false });
    const before = f.turns.length;
    f.auto.say(f.chatId, 'Now change the colour.');
    await new Promise((r) => setTimeout(r, 50));
    assert.equal((await f.until('finished', 'needs-you')).status, 'finished', log(f));
    assert.ok(f.turns.length > before && f.turns.slice(before).every((t) => t.model === DEEPSEEK));
  });
});

test('switching to private ends a turn of a shared service at once', async () => {
  let started = () => {};
  const at = new Promise<void>((r) => (started = r));
  await with_((t) => {
    if (t.role === 'worker' && t.model === KIMI) {
      started();
      return new Promise(() => {});
    }
    return usual(t);
  }, async (f) => {
    connect(f, [KIMI, DEEPSEEK], false);
    f.auto.start(f.chatId, 'x', { ...FREE, share: true });
    for (const end = Date.now() + 10_000; !f.run().steps.length && Date.now() < end; ) await new Promise((r) => setTimeout(r, 5));
    await f.auto.model(f.chatId, f.run().steps[0].id, { runtime: 'opencode', route: 'subscription', model: KIMI, effort: null });
    await at;
    f.auto.choose(f.chatId, { share: false });
    const before = f.turns.length;
    assert.equal((await f.until('finished', 'needs-you', 'waiting')).status, 'finished', log(f));
    assert.ok(f.turns.slice(before).every((t) => t.model === DEEPSEEK));
  });
});

test('all six combinations of models and picker', async () => {
  for (const team of ['free', 'helped', 'paid'] as const)
    for (const picker of ['jev', 'milo'] as const) {
      let asked = 0;
      const evaluate: Evaluate = async () => {
        asked++;
        throw Error('stand-in');
      };
      await with_((t) => usual(t, step('easy one', 'node --test', 'easy')), async (f) => {
        connect(f, [DEEPSEEK, GLM]);
        const scores = new AutoScores(f.repo);
        for (const m of [DEEPSEEK, GLM]) scores.tested('opencode', m, { ...noAnswer(''), points: 90 });
        f.auto.start(f.chatId, 'x', { installs: false, free: team === 'free', openCode: team !== 'paid', picker });
        const run = await f.until('finished', 'needs-you', 'paused', 'waiting');
        const seen = `${team} ${picker}: ${log(f)}`;
        assert.equal(run.status, 'finished', seen);
        assert.equal(asked > 0, picker === 'jev', seen);
        const free = f.turns.map((t) => t.runtime === 'opencode');
        if (team === 'free') assert.ok(free.every(Boolean), seen);
        if (team === 'paid') assert.ok(!free.some(Boolean), seen);
        if (team === 'helped') assert.ok(!free[0] && f.turns.some((t, i) => t.role === 'worker' && free[i]), seen);
        assert.deepEqual(f.auto.view(f.chatId).choices, { team, share: false, picker });
        // Kept for the folder, not for others.
        const again = f.repo.createChat('Again').id;
        f.projects.set(again, { kind: 'path', path: f.folder });
        assert.deepEqual(f.auto.view(again).choices, { team, share: false, picker });
        f.projects.set(again, { kind: 'path', path: f.root });
        assert.equal(f.auto.view(again).choices, null);
      }, evaluate, { picker: { usual: () => (picker === 'jev' ? 'milo' : 'jev'), choose: () => {} } });
    }
});

test('Paid helped by free: at the limit of the plans free models build and judge, and hard steps are looked at again', async () => {
  let full = false;
  const again: string[] = [];
  await with_((t) => {
    if (t.runtime === 'opencode') return usual(t);
    if (isPlan(t)) {
      full = true;
      return plan(step('hard one', 'node --test', 'hard'), step('easy one', 'node --test', 'easy'));
    }
    if (/accepted this step while Codex and Claude had no room/.test(t.text)) again.push(t.text);
    return usual(t);
  }, async (f) => {
    connect(f, [DEEPSEEK, GLM]);
    const limits = () => (full ? [{ usedPercent: 100, resetsAt: new Date(Date.now() + 2 * HOUR).toISOString(), reached: true }] : []);
    for (const r of ['codex', 'claude-code']) Object.defineProperty(f.state.limits, `${r}:subscription`, { get: limits, enumerable: true });
    f.auto.start(f.chatId, 'x', { installs: false, openCode: true });
    const run = await f.until('waiting', 'needs-you', 'paused', 'finished');
    assert.equal(run.status, 'waiting', log(f));
    assert.match(run.note, /Codex and Claude have no room[\s\S]*let a free model lead/);
    assert.ok(f.turns.slice(1).every((t) => t.runtime === 'opencode'));
    assert.deepEqual(run.steps.map((s) => s.attempts.length > 0), [true, true], 'the planned steps went on, the hard one too');
    assert.equal(run.lead?.standIn, true);
    full = false;
    f.auto.resume(f.chatId);
    const done = await f.until('finished', 'needs-you', 'paused');
    assert.equal(done.status, 'finished', log(f));
    assert.equal(again.length, 1, 'only the hard one');
    assert.match(again[0], /hard one/);
    assert.ok(done.lead!.runtime !== 'opencode' && f.turns[0].chatId === done.lead!.chatId, 'the first lead goes on in its own conversation');
  });
});

test('Paid helped by free: the user may let a free model lead meanwhile', async () => {
  await with_((t) => usual(t), async (f) => {
    connect(f, [DEEPSEEK, GLM]);
    for (const r of ['codex', 'claude-code']) f.state.limits[`${r}:subscription`] = [{ usedPercent: 100, resetsAt: new Date(Date.now() + 2 * HOUR).toISOString(), reached: true }] as never;
    f.auto.start(f.chatId, 'x', { installs: false, openCode: true });
    assert.equal((await f.until('waiting', 'needs-you', 'finished')).status, 'waiting', log(f));
    assert.equal(f.turns.length, 0, 'planning waits');
    f.auto.choose(f.chatId, { freeLead: true });
    assert.equal((await f.until('finished', 'needs-you', 'waiting')).status, 'finished', log(f));
    assert.ok(f.turns.every((t) => t.runtime === 'opencode'));
  });
});

test('Paid only: Milo waits for the reset, and goes on with free models at the user’s click', async () => {
  await with_((t) => usual(t), async (f) => {
    connect(f, [DEEPSEEK]);
    for (const r of ['codex', 'claude-code']) f.state.limits[`${r}:subscription`] = [{ usedPercent: 100, resetsAt: new Date(Date.now() + 2 * HOUR).toISOString(), reached: true }] as never;
    f.auto.start(f.chatId, 'x', { installs: false });
    assert.equal((await f.until('waiting', 'needs-you', 'finished')).status, 'waiting');
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(f.turns.length, 0);
    f.auto.choose(f.chatId, { team: 'free' });
    assert.equal((await f.until('finished', 'needs-you', 'waiting')).status, 'finished', log(f));
    assert.ok(f.turns.every((t) => t.runtime === 'opencode'));
  });
});
