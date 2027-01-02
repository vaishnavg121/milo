// The best result for the least usage: who gets which step, what models are worth, budgets, and short contexts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { autoPlanSchema, autoReviewSchema, joinsParts, readAnswer, type AutoCandidate, type AutoRun } from '../../src/shared/auto';
import { costOf, newest, shortlist, type AutoTask } from '../../src/main/autoRouter';
import { AutoScores, judge, noAnswer } from '../../src/main/autoScores';
import { overBudget, reading, rise, spend } from '../../src/main/autoBudget';
import { outline, projectMap } from '../../src/main/autoMap';
import { autoFixture, json, step, type Turn } from '../support/autoFixture';

const c = (model: string, cost: 0 | 1 | 2 | 3 | 4, points: number | null = null): AutoCandidate => ({ runtime: cost ? 'codex' : 'opencode', route: 'subscription', model, modelName: model, about: '', efforts: ['low', 'high'], tier: cost || 1, usedPercent: null, contextWindow: null, session: null, passed: 0, failed: 0, cost, points, known: '' });
const task = (extra: Partial<AutoTask> = {}): AutoTask => ({ role: 'worker', title: 't', detail: 'd', difficulty: 'normal', problems: [], builtBy: [], costlyLeft: 2, ...extra });
const SPLIT = "function splitBill(total, people, tip) { if (!Number.isInteger(people) || people < 1 || total < 0 || tip < 0) throw new RangeError('no'); const sum = Math.round(total * (100 + tip) / 100), base = Math.floor(sum / people); return Array.from({ length: people }, (_, i) => base + (i < sum - base * people ? 1 : 0)); }\nif (typeof module !== 'undefined') module.exports = { splitBill };\n";
const names = (t: AutoTask, all: AutoCandidate[]) => shortlist(t, all).map((x) => x.model).join(' ');
const team = [c('weak', 0, 30), c('fair', 0, 70), c('good', 0, 88), c('luna', 1), c('terra', 2), c('sol', 3), c('astra', 4)];

test('each step goes to the cheapest models that can do it, and stronger ones take what shapes the result', () => {
  assert.equal(names(task({ difficulty: 'easy' }), team), 'fair good');
  assert.equal(names(task(), team), 'terra good');
  assert.equal(names(task({ difficulty: 'hard' }), team), 'sol');
  assert.equal(names(task({ matters: true }), team), 'terra sol', 'Jev weighs whether the stronger one is worth it');
  assert.equal(names(task({ role: 'lead' }), team), 'terra sol');
  assert.equal(names(task({ role: 'tester' }), team), 'luna terra good');
  // After a fix that did not help: someone stronger, and the costliest only when Sol failed too.
  assert.equal(names(task({ problems: ['a', 'b'], builtBy: ['codex/terra'] }), team), 'sol');
  assert.equal(names(task({ problems: ['a', 'b'], builtBy: ['opencode/good'] }), team), 'luna terra sol');
  assert.equal(names(task({ problems: ['a', 'b'], builtBy: ['codex/sol'] }), team), 'astra');
  assert.doesNotMatch(names(task({ problems: ['a', 'b'], builtBy: ['codex/sol'], costlyLeft: 0 }), team), /astra/);
  // Free models alone: the best of them, and another one after two failures.
  const free = team.slice(0, 3);
  assert.equal(names(task(), free), 'good');
  assert.equal(names(task({ difficulty: 'easy' }), free), 'fair good');
  assert.equal(names(task({ problems: ['a', 'b'], builtBy: ['opencode/good'] }), free), 'fair');
  assert.equal(names(task(), [c('astra', 4)]), 'astra', 'the only one there is');
});

test('what a model costs, and only the newest of a family', () => {
  const cost = (id: string, runtime: 'codex' | 'claude-code' | 'opencode' = 'codex') => costOf(runtime, { id, name: id, isDefault: false });
  assert.deepEqual(['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6-luna'].map((m) => cost(m)), [4, 3, 2, 1]);
  assert.deepEqual(['fable', 'opus', 'sonnet', 'haiku'].map((m) => cost(m, 'claude-code')), [4, 3, 2, 1]);
  assert.equal(cost('nvidia/nemotron-3-ultra', 'opencode'), 0);
  assert.deepEqual(newest(['gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6-sol', 'gpt-6-luna', 'other'].map((id) => ({ id }))).map((m) => m.id), ['gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6-luna', 'other']);
});

test('scores: the tiny test first, then real steps; plan models are tested once', () => {
  const kept = new Map<string, unknown>();
  const scores = new AutoScores({ setting: (k: string, d: unknown) => kept.get(k) ?? d, saveSetting: (k: string, v: unknown) => void kept.set(k, v) } as never);
  assert.equal(scores.points('codex', 'sol'), null);
  assert.ok(scores.due('codex', 'sol'));
  scores.tested('codex', 'sol', { ...noAnswer(''), points: 80, at: 0 });
  assert.ok(!scores.due('codex', 'sol'), 'also years later');
  scores.tested('opencode', 'a/b', { ...noAnswer(''), points: 80, at: 0 });
  assert.ok(scores.due('opencode', 'a/b'));
  scores.tested('opencode', 'silent', noAnswer('silent'));
  assert.ok(!scores.due('opencode', 'silent') && scores.due('opencode', 'silent', Date.now() + 25 * 3600_000), 'tomorrow it gets another chance');
  scores.tested('opencode', 'a/c', { ...noAnswer(''), points: 100, seconds: 30 });
  scores.tested('opencode', 'a/c', noAnswer('too slow today'));
  assert.equal(scores.points('opencode', 'a/c'), 75, 'silence today does not wipe out what it once showed');
  scores.tested('opencode', 'a/c', { ...noAnswer(''), points: 25, seconds: 30 });
  assert.equal(scores.points('opencode', 'a/c'), 50);
  for (let i = 0; i < 4; i++) scores.worked('codex', 'sol', false, 'normal');
  assert.ok(scores.points('codex', 'sol')! < 50, 'real failures weigh more than a good test');
  assert.match(scores.words('codex', 'sol'), /80 of 100[\s\S]*0% passed/);
});

test('the tiny task is measured by Milo, not by what the model says', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-judge-'));
  const good = `function splitBill(total, people, tip) { if (!Number.isInteger(people) || people < 1 || total < 0 || tip < 0) throw new RangeError('no'); const sum = Math.round(total * (100 + tip) / 100), base = Math.floor(sum / people); return Array.from({ length: people }, (_, i) => base + (i < sum - base * people ? 1 : 0)); }\nif (typeof module !== 'undefined') module.exports = { splitBill };`;
  const look = async () => ({ text: '', pictures: [], faults: [] as string[] });
  const said = json({ done: true, files: ['split.js', 'index.html'], note: 'x' });
  const at = async (name: string, files: Record<string, string>) => {
    const folder = path.join(root, name);
    await mkdir(folder);
    for (const [f, text] of Object.entries(files)) await writeFile(path.join(folder, f), text);
    return folder;
  };
  try {
    const best = await judge(await at('best', { 'split.js': good, 'index.html': '<p>x' }), said, 41.6, { look });
    assert.deepEqual([best.points, best.logic, best.page, best.tools, best.answer, best.seconds, best.note], [100, 45, 25, 15, 15, 42, '']);
    const half = await judge(await at('half', { 'split.js': good.replace('throw new RangeError', 'return ['  + '0]; if (0) throw new RangeError'), 'index.html': '<p>x' }), 'Done! {"done":true,"files":[]}', 9, { look: async () => ({ text: '', pictures: [], faults: ['a', 'b'] }) });
    assert.ok(half.logic < 45 && half.logic > 20 && half.page === 9 && half.answer === 9, JSON.stringify(half));
    const none = await judge(await at('none', {}), 'I have written both files.', 5, { look });
    assert.equal(none.points, 0);
    assert.match(none.note, /no file was written/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('what a project used is the rise of the limits, also when one starts again in between', () => {
  const at = (week: number, short: number, reset = 'a') => reading([{ label: '7-day limit', usedPercent: week, resetsAt: 'w' }, { label: '5-hour limit', usedPercent: short, resetsAt: reset }]);
  assert.deepEqual(rise(at(10, 40), at(12, 47)), { week: 2, short: 7 });
  assert.deepEqual(rise(at(10, 90), at(12, 5, 'b')), { week: 2, short: 5 });
  assert.deepEqual(rise({}, at(12, 5)), { week: null, short: null }, 'seen for the first time');
  const run = { options: { budget: 10 } } as AutoRun;
  assert.ok(!overBudget(run, 'codex'));
  for (let i = 0; i < 3; i++) spend(run, 'codex', 3, 1000);
  assert.deepEqual(run.spent!.codex, { week: 9, turns: 3, tokens: 3000, known: true });
  assert.ok(overBudget(run, 'codex'), 'one more turn would go over');
  assert.ok(!overBudget({ ...run, options: { ...run.options, budget: 0 } }, 'codex'));
});

test('the map names what is in each file, and stays short', async () => {
  assert.deepEqual(outline('a.js', 'export function one() {}\nconst two = 2;\n  const inner = 1;\nexport default class Three {}'), ['one', 'two', 'Three']);
  assert.deepEqual(outline('a.html', '<main id="app"><p id=\'x\'>'), ['#app', '#x']);
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-map-'));
  try {
    for (let i = 0; i < 60; i++) await writeFile(path.join(root, `file-${i}.js`), Array.from({ length: 50 }, (_, n) => `function name${i}_${n}() {}`).join('\n'));
    const map = await projectMap(root);
    assert.ok(map.length <= 5000 && map.includes('file-59.js') && map.includes('file-0.js (50 lines): name0_0'), String(map.length));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('a clear decision is not refused over parts it does not need', () => {
  const read = (v: object) => readAnswer(JSON.stringify(v), autoReviewSchema);
  const accepted = read({ verdict: 'Accepted', reason: 'Good.', prompt: '', steps: [], checks: [], assumptions: [], ask: { reason: '', question: '' }, howToRun: null });
  assert.ok(accepted.ok && accepted.value.verdict === 'accept' && !accepted.value.steps && !accepted.value.ask, JSON.stringify(accepted));
  assert.ok(read({ verdict: 'accept', steps: [{ title: 'half' }] }).ok);
  const replan = read({ verdict: 'replan', steps: [{ title: 'half' }] });
  assert.ok(!replan.ok && /steps/.test(replan.error), 'what it does need is still checked');
  const plan = readAnswer(JSON.stringify({ summary: 's', steps: [{ ...step('a'), files: ['./a.js'], after: 'none', matters: 'yes' }], features: 'one', acceptance: [] }), autoPlanSchema);
  assert.ok(plan.ok && plan.value.features!.length === 1 && plan.value.steps![0].files![0] === './a.js' && !plan.value.steps![0].after);
});

const works = json({ works: true, summary: 'ok', issues: [] });
const pass = (t: Turn) => writeFile(path.join(t.folder, 'a.test.js'), "require('node:test')('a', () => {});").then(() => 'Done.');
const lead = (t: Turn, ...steps: string[]) => (/# Now: plan/.test(t.text) ? json({ summary: 'S', steps: steps.map((s) => step(s)), prompt: 'PROMPT' }) : json({ verdict: 'accept', reason: 'ok' }));

test('a step that changes nothing in the product is not done, whatever anyone says', async () => {
  const f = await autoFixture((t) => (t.role === 'lead' ? lead(t, 'one') : t.role === 'tester' ? works : pass(t).then(() => ({ text: 'All done.', files: ['a.test.js', 'notes.md'] }))));
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'needs-you');
    assert.match(run.note, /Its agents changed nothing in the project/);
    const workers = f.turns.filter((t) => t.role === 'worker');
    assert.match(workers[1].text, /PROMPT[\s\S]*No file of the product was changed/, 'the whole task goes to the next one');
    assert.notEqual(workers[1].model, workers[0].model);
  } finally {
    await f.close();
  }
});

test('nobody judges their own work, and before the budget is gone the user is asked', async () => {
  let week = 20;
  const f = await autoFixture((t) => {
    week += 3;
    f.state.limits['codex:subscription'] = [{ label: '7-day limit', usedPercent: week, resetsAt: null }];
    return t.role === 'lead' ? lead(t, 'one', 'two', 'three', 'four') : t.role === 'tester' ? works : pass(t);
  });
  try {
    f.state.signedIn['claude-code'] = false;
    f.state.limits['codex:subscription'] = [{ label: '7-day limit', usedPercent: week, resetsAt: null }];
    f.auto.start(f.chatId, 'x', { installs: false, budget: 15, agents: 1 });
    const run = await f.until('needs-you', 'finished', 'paused');
    assert.equal(run.awaiting, 'budget', run.note);
    assert.ok(run.spent!.codex!.week <= 15 && run.spent!.codex!.week >= 9, JSON.stringify(run.spent));
    assert.ok(run.steps.some((s) => s.status === 'done') && run.steps.some((s) => s.status === 'waiting'), 'what is done stays, the rest waits');
    f.auto.say(f.chatId, 'Make it blue.');
    assert.equal(f.run().awaiting, 'budget', 'words do not spend anything');
    f.auto.budget(f.chatId, 100);
    const done = await f.until('finished', 'needs-you', 'paused');
    assert.equal(done.status, 'finished', done.note);
    assert.equal(done.steps.filter((s) => s.kind === 'build' && s.status === 'done').length, 4);
    assert.ok(f.turns.some((t) => t.role === 'lead' && /Make it blue/.test(t.text)));
    for (const s of done.steps.filter((x) => x.kind === 'build')) assert.notEqual(s.attempts.at(-1)!.pick.model, done.lead!.model);
  } finally {
    await f.close();
  }
});

test('models are tried once on the tiny task, the costliest never, and the free ones beside the project', async () => {
  const tryouts = await mkdtemp(path.join(os.tmpdir(), 'milo-tryouts-'));
  const asked: string[] = [];
  const f = await autoFixture((t) => (/Build a very small web page/.test(t.text) ? `${asked.push(t.model) && ''}no` : t.role === 'lead' ? lead(t, 'one') : t.role === 'tester' ? works : pass(t)), null, { tryouts });
  try {
    f.state.models = (r) => (r === 'codex' ? ['gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6-luna'].map((id) => ({ id, name: id, efforts: ['low'] })) : [{ id: 'sonnet', name: 'Sonnet', efforts: [] }]);
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.deepEqual(asked.sort(), ['gpt-6-luna', 'gpt-6.2-sol', 'sonnet']);
    assert.ok(run.log.some((l) => /Small test: Codex gpt-6\.2-sol \(low\) got 0 of 100/.test(l.text)), run.log.map((l) => l.text).join('\n'));
    assert.ok(!existsSync(path.join(f.folder, 'plan-1')), 'nothing of it is in the project');
    f.auto.say(f.chatId, 'Again.');
    await f.until('finished', 'needs-you', 'paused');
    assert.equal(asked.length, 3);
  } finally {
    await f.close();
    await rm(tryouts, { recursive: true, force: true, maxRetries: 10 });
  }
});

test('in Discuss first nobody but the primary agent works before the yes to the plan', async () => {
  const tryouts = await mkdtemp(path.join(os.tmpdir(), 'milo-tryouts-'));
  const roles: string[] = [];
  const f = await autoFixture((t) => {
    const tried = /Build a very small web page/.test(t.text);
    roles.push(tried ? 'tryout' : t.role);
    if (tried) return 'no';
    if (/# Now: (start the talk|answer the user)/.test(t.text)) return json({ message: 'I would make it calm.', questions: [{ question: 'Who uses it?', options: ['Friends'] }], ready: false });
    if (/# Now: (plan|give the plan)/.test(t.text)) return json({ summary: 'S', design: 'Blue #2244aa.', features: ['Shows a page'], acceptance: ['It opens'], steps: [step('one')], prompt: 'PROMPT' });
    if (/look at the whole product/.test(t.text)) return json({ verdict: 'good', reason: 'Fine.' });
    return t.role === 'lead' ? lead(t, 'one') : t.role === 'tester' ? works : pass(t);
  }, null, { tryouts });
  try {
    f.auto.start(f.chatId, 'x', { installs: false, discuss: true });
    assert.equal((await f.until('needs-you')).awaiting, 'reply');
    f.auto.say(f.chatId, 'Friends. And make it blue.');
    await new Promise((r) => setTimeout(r, 20));
    assert.equal((await f.until('needs-you')).awaiting, 'reply', 'an answer goes on with the talk');
    f.auto.next(f.chatId);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal((await f.until('needs-you')).awaiting, 'approval');
    assert.deepEqual([...new Set(roles)], ['lead']);
    f.auto.next(f.chatId);
    await new Promise((r) => setTimeout(r, 20));
    const run = await f.until('finished', 'paused', 'needs-you');
    assert.equal(run.status, 'finished', run.note);
    assert.ok(roles.includes('tryout') && roles.indexOf('tryout') < roles.indexOf('worker'), 'the small tests come before the first step');
  } finally {
    await f.close();
    await rm(tryouts, { recursive: true, force: true, maxRetries: 10 });
  }
});

test('work starts when two good free models are known; the others are tested beside it and say why they failed', async () => {
  const tryouts = await mkdtemp(path.join(os.tmpdir(), 'milo-tryouts-'));
  const f = await autoFixture((t) => (t.role === 'lead' ? lead(t, 'one') : t.role === 'tester' ? works : pass(t)), null, { tryouts });
  try {
    f.state.accounts.opencode = ['subscription'];
    f.state.signedIn = { codex: false, 'claude-code': false, opencode: true };
    f.state.models = (r) => (r === 'opencode' ? ['x/one', 'x/two', 'x/slow', 'x/busy'].map((id) => ({ id, name: id, efforts: [] })) : []);
    let last = () => {};
    f.state.tryout = async (base, _text, _due, _stop, each) => {
      const one = async (id: string, good: boolean, error = '') => {
        const folder = path.join(base, id);
        await mkdir(folder, { recursive: true });
        if (good) {
          await writeFile(path.join(folder, 'split.js'), SPLIT);
          await writeFile(path.join(folder, 'index.html'), '<p>x</p>');
        }
        each({ model: `x/${id}`, name: id, folder, text: '```json\n{"done":true,"files":[]}\n```', seconds: 3, error });
      };
      await one('one', true);
      await one('two', true);
      each({ model: 'x/busy', name: 'busy', folder: path.join(base, 'busy'), text: '', seconds: 3, error: 'This model is currently experiencing high demand.' });
      await new Promise<void>((r) => (last = r));
      await one('slow', false, 'Tools that failed: write: Permission denied');
    };
    f.auto.start(f.chatId, 'x', { installs: false, free: true, openCode: true });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', `${run.note}\n${run.log.map((l) => l.text).join('\n')}`);
    assert.ok(run.log.some((l) => /busy is not tested now: its service has too much to do/.test(l.text)));
    assert.ok(!run.log.some((l) => /slow got/.test(l.text)), 'nobody waited for the slow one');
    last();
    for (let i = 0; i < 300 && !f.run().log.some((l) => /slow got/.test(l.text)); i++) await new Promise((r) => setTimeout(r, 10));
    assert.match(f.run().log.map((l) => l.text).join('\n'), /slow got 15 of 100 points \(no file was written\. Tools that failed: write: Permission denied\)/);
  } finally {
    await f.close();
    await rm(tryouts, { recursive: true, force: true, maxRetries: 10 });
  }
});

test('good free models from an earlier project lead at once, before any small test is done', async () => {
  const tryouts = await mkdtemp(path.join(os.tmpdir(), 'milo-tryouts-'));
  const f = await autoFixture((t) => (t.role === 'lead' ? lead(t, 'one') : t.role === 'tester' ? works : pass(t)), null, { tryouts });
  try {
    f.state.accounts.opencode = ['subscription'];
    f.state.signedIn = { codex: false, 'claude-code': false, opencode: true };
    f.state.models = (r) => (r === 'opencode' ? ['x/one', 'x/two', 'x/new'].map((id) => ({ id, name: id, efforts: [] })) : []);
    const test = { at: Date.now(), points: 90, logic: 90, page: 90, tools: 90, answer: 90, seconds: 5, note: '' };
    f.repo.saveSetting('auto.scores', { 'opencode/x/one': { test }, 'opencode/x/two': { test } });
    let last = () => {};
    f.state.tryout = async () => void (await new Promise<void>((r) => (last = r)));
    f.auto.start(f.chatId, 'x', { installs: false, free: true, openCode: true, share: true });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', `${run.note}\n${run.log.map((l) => l.text).join('\n')}`);
    last();
  } finally {
    await f.close();
    await rm(tryouts, { recursive: true, force: true, maxRetries: 10 });
  }
});

test('free models that plan a website without Milo’s scene are asked once, and their answer counts', async () => {
  const fonts = { scene: false, fonts: ['fraunces'], at: 'kit' };
  for (const [before, second] of [[null, fonts], [fonts, fonts], [null, null]]) {
    const tryouts = await mkdtemp(path.join(os.tmpdir(), 'milo-tryouts-'));
    const plan = (kit?: object | null) => json({ summary: 'S', steps: [step('one')], prompt: 'PROMPT', ...(kit ? { kit } : {}) });
    let asked = 0;
    const f = await autoFixture((t) => {
      if (t.role === 'tester') return works;
      if (t.role !== 'lead') return pass(t);
      if (/the plan has no 3D scene/.test(t.text)) return asked++, plan(second);
      return /# Now: plan/.test(t.text) ? plan(before) : json({ verdict: 'accept', reason: 'ok' });
    }, null, { tryouts, siteKit: path.resolve('resources/sitekit') });
    try {
      f.state.accounts.opencode = ['subscription'];
      f.state.signedIn = { codex: false, 'claude-code': false, opencode: true };
      f.state.models = (r) => (r === 'opencode' ? ['x/one', 'x/two'].map((id) => ({ id, name: id, efforts: [] })) : []);
      const test = { at: Date.now(), points: 90, logic: 90, page: 90, tools: 90, answer: 90, seconds: 5, note: '' };
      f.repo.saveSetting('auto.scores', { 'opencode/x/one': { test }, 'opencode/x/two': { test } });
      f.auto.start(f.chatId, 'A website for a festival by the sea', { installs: false, free: true, openCode: true, share: true });
      const run = await f.until('finished', 'needs-you', 'paused');
      assert.equal(asked, 1, run.log.map((l) => l.text).join('\n'));
      assert.deepEqual(run.kit, second || undefined);
      assert.equal(existsSync(path.join(f.folder, 'kit/fonts.css')), Boolean(second));
    } finally {
      await f.close();
      await rm(tryouts, { recursive: true, force: true, maxRetries: 10 });
    }
  }
});

test('a builder that goes on changing finished files is ended, and the checks decide', async () => {
  const f = await autoFixture(async (t) => {
    if (t.role === 'lead') return lead(t, 'one');
    if (t.role === 'tester') return works;
    await writeFile(path.join(f.folder, 'work.js'), '// done\n');
    return await new Promise<never>(() => {});
  }, null, { enoughMinutes: 0.005 });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', `${run.note}\n${run.log.map((l) => l.text).join('\n')}`);
    assert.equal(run.steps[0].attempts.length, 1);
    assert.match(run.log.map((l) => l.text).join('\n'), /had written its files and went on changing them/);
  } finally {
    await f.close();
  }
});

test('when every free model failed the small test, the run goes on with one that answered', async () => {
  const f = await autoFixture((t) => (t.role === 'lead' ? lead(t, 'one') : t.role === 'tester' ? works : pass(t)));
  try {
    f.state.accounts.opencode = ['subscription'];
    f.state.signedIn = { codex: false, 'claude-code': false, opencode: true };
    f.state.models = (r) => (r === 'opencode' ? ['x/silent', 'x/weak', 'x/proven'].map((id) => ({ id, name: id, efforts: [] })) : []);
    const scores = new AutoScores(f.repo);
    scores.tested('opencode', 'x/silent', noAnswer('silent'));
    scores.tested('opencode', 'x/weak', { ...noAnswer('wrote nothing'), seconds: 20 });
    f.auto.start(f.chatId, 'x', { installs: false, free: true, openCode: true });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.ok(f.turns.every((t) => t.model === 'x/proven'), 'zeros wait while someone else is there');
    // A real step that went well counts more than the small test.
    scores.tested('opencode', 'x/proven', noAnswer('cut off'));
    f.auto.say(f.chatId, 'Again.');
    assert.equal((await f.until('finished', 'needs-you', 'paused')).status, 'finished');
    assert.ok(f.turns.every((t) => t.model === 'x/proven'));
    f.state.models = (r) => (r === 'opencode' ? ['x/silent', 'x/weak'].map((id) => ({ id, name: id, efforts: [] })) : []);
    const before = f.turns.length;
    f.auto.say(f.chatId, 'And again.');
    const last = await f.until('finished', 'needs-you', 'paused');
    assert.ok(!/No agent can/.test(last.note), last.note);
    assert.ok(f.turns.slice(before).some((t) => t.model === 'x/weak'));
  } finally {
    await f.close();
  }
});

test('bringing parts together is for a plan model, and so is a step that free models began twice in vain', () => {
  const steps = [{ id: 'a', after: [] }, { id: 'b', after: ['a'] }, { id: 'c', after: ['a'] }, { id: 'd', after: ['b', 'c'] }, { id: 'e', after: ['a', 'b'] }];
  assert.deepEqual(steps.filter((s) => joinsParts(steps, s)).map((s) => s.id), ['d'], 'b needed a, so e joins nothing');
  const all = [c('small', 0, 90), c('mini', 1), c('sonnet', 2), c('sol', 3)];
  assert.equal(names(task({ difficulty: 'easy' }), all), 'small');
  assert.equal(names(task({ difficulty: 'easy', joins: true }), all), 'sonnet');
  assert.equal(names(task({ difficulty: 'easy', stuck: true }), all), 'mini');
  assert.equal(names(task({ joins: true, stuck: true }), [c('small', 0, 90)]), 'small', 'free models alone still do it');
});

test('Codex reports the sum of a whole conversation: each turn counts only what it added', async () => {
  const sums = new Map<string, number>();
  const f = await autoFixture((t: Turn) => {
    if (t.role === 'lead') sums.set(t.chatId, (sums.get(t.chatId) || 0) + 1000);
    const usage = { inputTokens: null, outputTokens: null, totalTokens: sums.get(t.chatId) ?? null, contextTokens: null, contextWindow: null };
    const text = /# Now: plan/.test(t.text) ? json({ summary: 'S', steps: [step('A', 'node -e 0')], prompt: 'Go' }) : t.role === 'lead' ? json(/# Now: look at/.test(t.text) ? { verdict: 'good', reason: 'Fine.' } : { verdict: 'accept', reason: 'Fine.' }) : t.role === 'tester' ? json({ works: true, summary: 'Fine.', issues: [] }) : 'Built.';
    return { text, usage };
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.ok(Math.max(...sums.values()) >= 2000, 'one conversation had several turns');
    assert.equal(Object.values(run.spent!).reduce((n, s) => n + s!.tokens, 0), [...sums.values()].reduce((n, s) => n + s, 0));
  } finally {
    await f.close();
  }
});

test('a small test that ended by itself is done once more, alone; one bad step says little about an untested model', async () => {
  const tryouts = await mkdtemp(path.join(os.tmpdir(), 'milo-tryouts-'));
  const asked: string[] = [];
  const crash = { kind: 'runtime' as const, title: 'Claude Code error', message: 'Claude Code stopped before it answered: out of memory', status: null, retryAfterSeconds: null, resetAt: null };
  let crashes = 0;
  const f = await autoFixture((t) => {
    if (/Build a very small web page/.test(t.text)) return asked.push(t.model) && t.model === 'sonnet' && asked.filter((m) => m === 'sonnet').length === 1 ? { outcome: 'error', issue: crash, files: ['x'] } : 'Nothing.';
    if (/are not in the folder/.test(t.text)) return 'Still nothing.';
    // A builder whose program ends before it did anything gets another try that does not count against it.
    if (t.role === 'worker' && !crashes++) return { outcome: 'error', issue: crash, files: [] };
    return t.role === 'lead' ? lead(t, 'one') : t.role === 'tester' ? works : pass(t);
  }, null, { tryouts });
  try {
    f.state.models = (r) => (r === 'codex' ? [{ id: 'gpt-6.2-sol', name: 'Sol', efforts: ['low'] }] : [{ id: 'sonnet', name: 'Sonnet', efforts: [] }]);
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.deepEqual(asked.sort(), ['gpt-6.2-sol', 'sonnet', 'sonnet']);
    const log = run.log.map((l) => l.text).join('\n');
    assert.match(log, /Sonnet did not finish its small test\. Claude Code stopped before it answered: out of memory Milo tries it once more/);
    assert.match(log, /Small test: Claude Code Sonnet got 0 of 100/);
    assert.deepEqual(run.steps[0].attempts.map((a) => a.interrupted), [true, false]);
    const scores = new AutoScores(f.repo);
    scores.worked('claude-code', 'opus', false, 'normal');
    assert.equal(scores.points('claude-code', 'opus'), 64);
    assert.match(scores.words('claude-code', 'opus'), /Not tested by Milo yet, which says nothing against it\. Too few real steps/);
    const later = Date.now() + 25 * 60 * 60_000;
    assert.ok(scores.due('codex', 'gpt-6.2-sol', later) && !scores.due('codex', 'gpt-6.2-sol'), 'a bad result is tested again on another day');
    scores.tested('codex', 'gpt-6.2-sol', noAnswer('again'));
    assert.ok(!scores.due('codex', 'gpt-6.2-sol', later), 'but only once');
  } finally {
    await f.close();
    await rm(tryouts, { recursive: true, force: true, maxRetries: 10 });
  }
});

test('Continue after a failed step measures again: what is right by now is not judged by the old result', async () => {
  const fixed = "require('node:test')('a', () => require('node:assert').ok(require('node:fs').existsSync(__dirname + '/right.txt')));";
  const f = await autoFixture(async (t) => {
    if (t.role === 'lead') return lead(t, 'one');
    if (t.role === 'tester') return works;
    await writeFile(path.join(t.folder, 'a.js'), `// ${f.turns.length}\n`);
    await writeFile(path.join(t.folder, 'a.test.js'), fixed);
    return { text: 'Done.', files: ['a.js', 'a.test.js'] };
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    assert.equal((await f.until('finished', 'needs-you', 'paused')).status, 'needs-you');
    const before = f.turns.filter((t) => t.role === 'worker').length;
    await writeFile(path.join(f.folder, 'right.txt'), 'yes');
    f.auto.resume(f.chatId);
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', `${run.note}\n${run.log.map((l) => l.text).join('\n')}`);
    assert.equal(f.turns.filter((t) => t.role === 'worker').length, before, 'nobody had to build it again');
  } finally {
    await f.close();
  }
});

test('a new plan that lists a finished step again does not stop at it, although nothing is left to change', async () => {
  let replanned = false;
  let again = 0;
  const owned = (title: string) => ({ ...step(title), files: [`${title}.js`, 'a.test.js'] });
  const f = await autoFixture(async (t) => {
    if (t.role === 'tester') return works;
    if (t.role === 'lead') {
      if (/# Now: plan/.test(t.text)) return json({ summary: 'S', steps: [owned('one'), owned('two')], prompt: 'BUILD one' });
      if (/judge the step “two”/.test(t.text) && !replanned) {
        replanned = true;
        // File times are read a second back, so the next step must not begin at once.
        await new Promise((r) => setTimeout(r, 1500));
        return json({ verdict: 'replan', reason: 'One first.', steps: [owned('one'), owned('two')], prompt: 'BUILD one' });
      }
      return json({ verdict: 'accept', reason: 'ok', prompt: 'BUILD two' });
    }
    if (replanned && /BUILD one/.test(t.text)) {
      again++;
      return { text: 'It is there already.', files: [] };
    }
    const name = /BUILD (\w+)/.exec(t.text)?.[1] || 'two';
    await writeFile(path.join(t.folder, `${name}.js`), `// ${f.turns.length}\n`);
    await pass(t);
    return { text: 'Done.', files: [`${name}.js`, 'a.test.js'] };
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', `${run.note}\n${run.log.map((l) => l.text).join('\n')}`);
    assert.equal(again, 1, 'it was listed again, and asked once');
  } finally {
    await f.close();
  }
});
