// Several agents at the same time, and what the user can do while they work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { addSettings } from '../../src/main/autoSettings';
import { planRounds, type AutoRun } from '../../src/shared/auto';
import { autoFixture, json, type Turn } from '../support/autoFixture';

const works = json({ works: true, summary: 'ok', issues: [] });
const isPlan = (t: Turn) => /# Now: plan/.test(t.text);
const part = (name: string, extra: object = {}) => ({ title: name, goal: `Build ${name}.`, difficulty: 'normal', files: [`${name}.js`, `${name}.test.js`], after: name === 'base' ? [] : [1], checks: [{ type: 'command', command: 'node --test' }], ...extra });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const titleOf = (t: Turn) => /BUILD (\w+)/.exec(t.text)?.[1] || '';
/** Writes the step's own files where the agent works. */
async function build(where: string, name: string) {
  await writeFile(path.join(where, `${name}.js`), `module.exports = '${name}';\n`);
  await writeFile(path.join(where, `${name}.test.js`), `require('node:test')('${name}', () => require('node:assert').equal(require('./${name}.js'), '${name}'));\n`);
}

async function team(steps: object[], worker: (t: Turn & { where: string }, name: string) => Promise<string>, extra: object = {}) {
  const outer = await mkdtemp(path.join(os.tmpdir(), 'milo-team-'));
  const f = await autoFixture(async (t) => {
    const project = f.projects.get(t.chatId) as { path: string };
    if (t.role === 'tester') return works;
    if (/# Now: look at/.test(t.text)) return json({ verdict: 'good', reason: 'Fine.' });
    if (t.role === 'lead') return isPlan(t) ? json({ summary: 'S', steps, prompt: 'BUILD base' }) : json({ verdict: 'accept', reason: 'Fine.', prompt: `BUILD ${/next step, “(\w+)”/.exec(t.text)?.[1]}`, prompts: Object.fromEntries([...(/These steps can start then[^\n]*/.exec(t.text)?.[0] || '').matchAll(/(\d+)\. “(\w+)”/g)].map((m) => [m[1], `BUILD ${m[2]}`])) });
    const text = await worker({ ...t, where: project.path }, titleOf(t));
    return { text, files: text === 'Nothing to change.' ? [] : ['x'] };
  }, null, { places: path.join(outer, 'places'), ...extra });
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: f.folder });
  for (const [k, v] of [['user.name', 'Test'], ['user.email', 'test@example.com']]) execFileSync('git', ['config', k, v], { cwd: f.folder });
  const close = async () => {
    await f.close();
    await rm(outer, { recursive: true, force: true, maxRetries: 5 });
  };
  return { f, outer, close, log: () => execFileSync('git', ['log', '--format=%s'], { cwd: f.folder, encoding: 'utf8' }).trim().split('\n') };
}

test('independent steps are built at the same time in copies, and joined with all checks', async () => {
  let now = 0;
  let most = 0;
  const seen: Record<string, boolean> = {};
  const learned: number[] = [];
  const { f, outer, close, log } = await team([part('base'), part('week'), part('marks'), part('focus', { after: [2, 3] })], async (t, name) => {
    most = Math.max(most, ++now);
    seen[name] = existsSync(path.join(t.where, 'base.js'));
    if (name !== 'base') assert.equal(t.where === f.folder, name === 'focus', `${name} in ${t.where}`);
    // On a busy computer one starts later: each of the two waits until the other is there.
    if (name === 'week' || name === 'marks') for (let i = 0; i < 200 && most < 2; i++) await wait(50);
    // Week goes on until marks is checked and joined, however long that takes here.
    if (name === 'week') for (let i = 0; i < 400 && !learned.includes(2); i++) await wait(50);
    await wait(60);
    await build(t.where, name);
    now--;
    return 'Built.';
  }, { learned: (r: AutoRun) => learned.push(r.steps.filter((s) => s.kind === 'build' && s.status === 'done').length) });
  try {
    f.auto.start(f.chatId, 'x', { installs: false, git: true });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', `${run.note}\n${run.log.map((l) => l.text).join('\n')}`);
    assert.equal(most, 2, 'week and marks together; base first, focus after both');
    assert.deepEqual(seen, { base: false, week: true, marks: true, focus: true });
    // Whichever of the two is done first is joined first.
    const kept = log();
    assert.deepEqual([kept[0], ...kept.slice(1, 3).sort(), kept[3]], ['focus', 'marks', 'week', 'base']);
    for (const name of ['base', 'week', 'marks', 'focus']) assert.ok(existsSync(path.join(f.folder, `${name}.js`)));
    assert.ok(!run.steps.some((s) => s.place) && !existsSync(path.join(outer, 'places', f.chatId.slice(0, 8), run.steps[1].id.slice(0, 8))), 'the copies are gone');
    const both = f.turns.find((t) => t.role === 'lead' && /These steps can start then/.test(t.text))!;
    assert.match(both.text, /2\. “week”, 3\. “marks”/);
    // Week took longer: when it is checked and judged, marks is in its copy already.
    assert.doesNotMatch(f.turns.find((t) => t.role === 'lead' && /judge the step “week”/.test(t.text))!.text, /These were finished after the copy was made/);
    assert.ok(run.steps[1].attempts.at(-1)!.checks.every((c) => c.status === 'passed'));
    assert.deepEqual([...new Set(learned)], [1, 2, 3, 4], 'the project’s memory is kept up to date after every step');
    const judged = f.turns.find((t) => t.role === 'lead' && /judge the step “week”/.test(t.text))!;
    assert.match(judged.text, /New file week\.js:\nmodule\.exports = 'week'/, 'the lead reads what changed without opening the copy');
    assert.deepEqual(run.news!.filter((n) => n.kind === 'done').length, 4);
  } finally {
    await close();
  }
});

test('a step that works on known files and changes nothing is not done', async () => {
  let built = false;
  const { f, close } = await team([part('base'), part('week', { files: ['base.js'], checks: [{ type: 'command', command: 'node --test base.test.js' }] })], async (t, name) => {
    if (!built) await build(t.where, name);
    else return 'Nothing to change.';
    built = true;
    // File times are read a second back, so the next step must not begin at once.
    await wait(1500);
    return 'Built.';
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false, git: true });
    const run = await f.until('finished', 'needs-you', 'paused');
    const log = run.log.map((l) => l.text).join('\n');
    assert.match(log, /“week” goes straight to a fix\. Not every check passed: The step changed the project/);
  } finally {
    await close();
  }
});

test('what the user edits in the project while a step is built is kept, in the same file too', async () => {
  let f!: Awaited<ReturnType<typeof team>>['f'];
  let mixed = '';
  const all = await team([part('base'), part('week', { files: ['week.js', 'week.test.js', 'base.js'] }), part('marks')], async (t, name) => {
    if (/conflict marks/.test(t.text)) {
      mixed = readFileSync(path.join(t.where, 'base.js'), 'utf8');
      await writeFile(path.join(t.where, 'base.js'), "module.exports = 'base'; // user and week\n");
      return 'Both.';
    }
    await build(t.where, name);
    if (name === 'week') {
      await writeFile(path.join(t.where, 'base.js'), "module.exports = 'base'; // week\n");
      await writeFile(path.join(f.folder, 'base.js'), "module.exports = 'base'; // user\n");
    }
    return 'Built.';
  });
  ({ f } = all);
  try {
    f.auto.start(f.chatId, 'x', { installs: false, git: true });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', `${run.note}\n${run.log.map((l) => l.text).join('\n')}`);
    assert.match(mixed, /<<<<<<<[\s\S]*\/\/ user[\s\S]*=======[\s\S]*\/\/ week/);
    assert.equal(readFileSync(path.join(f.folder, 'base.js'), 'utf8'), "module.exports = 'base'; // user and week\n");
    assert.ok(all.log().includes('Changes made beside the steps'));
  } finally {
    await all.close();
  }
});

test('tests that the final tester changed are saved before others repair what it found', async () => {
  const outer = await mkdtemp(path.join(os.tmpdir(), 'milo-team-'));
  let tests = 0;
  const seen: string[] = [];
  const f = await autoFixture(async (t) => {
    const where = (f.projects.get(t.chatId) as { path: string }).path;
    const file = path.join(where, 'base.test.js');
    if (t.role === 'tester') {
      if (++tests > 1) return works;
      await writeFile(file, `${readFileSync(file, 'utf8')}// more cases\n`);
      return { text: json({ works: false, summary: 'No.', issues: [{ title: 'Broken', detail: 'x', severity: 'blocker' }] }), files: ['base.test.js'] };
    }
    if (/# Now: look at/.test(t.text)) return json({ verdict: 'good', reason: 'Fine.' });
    if (t.role === 'lead') {
      if (!isPlan(t)) return json({ verdict: 'accept', reason: 'Fine.', prompt: 'BUILD x', prompts: { 1: 'BUILD week', 2: 'BUILD marks' } });
      const repairs = [part('week', { after: [], files: ['week.js', 'week.test.js', 'base.test.js'] }), part('marks', { after: [] })];
      return json({ summary: 'S', steps: tests ? repairs : [part('base')], prompt: tests ? 'BUILD week' : 'BUILD base' });
    }
    const name = /(?:BUILD |Build )(\w+)/.exec(t.text)?.[1] || 'base';
    if (tests) seen.push(readFileSync(file, 'utf8'));
    await build(where, name);
    if (name === 'week') await writeFile(file, `${readFileSync(file, 'utf8')}// week\n`);
    return { text: 'Built.', files: [`${name}.js`] };
  }, null, { places: path.join(outer, 'places') });
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: f.folder });
  for (const [k, v] of [['user.name', 'Test'], ['user.email', 'test@example.com']]) execFileSync('git', ['config', k, v], { cwd: f.folder });
  try {
    f.auto.start(f.chatId, 'x', { installs: false, git: true });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', `${run.note}\n${run.log.map((l) => l.text).join('\n')}`);
    assert.ok(seen.length && seen.every((s) => /more cases/.test(s)), 'who repairs starts from the new tests');
    assert.match(readFileSync(path.join(f.folder, 'base.test.js'), 'utf8'), /more cases\n\/\/ week/);
  } finally {
    await f.close();
    await rm(outer, { recursive: true, force: true, maxRetries: 5 });
  }
});

test('steps that own the same file are never built at the same time', async () => {
  let now = 0;
  const { f, close } = await team([part('base'), part('week', { files: ['views/'] }), part('marks', { files: ['views/marks.js'] })], async (t, name) => {
    assert.equal(++now, 1);
    await wait(40);
    await build(t.where, name);
    now--;
    return 'Built.';
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false, git: true });
    assert.equal((await f.until('finished', 'needs-you', 'paused')).status, 'finished');
  } finally {
    await close();
  }
});

test('two steps that changed the same lines after all: the second one brings both together', async () => {
  let asked = '';
  const { f, close } = await team([part('base'), part('week'), part('marks')], async (t, name) => {
    if (/conflict marks/.test(t.text)) {
      asked = readFileSync(path.join(t.where, 'base.js'), 'utf8');
      await writeFile(path.join(t.where, 'base.js'), "module.exports = 'base'; // week and marks\n");
      return 'Both.';
    }
    if (name !== 'base') await writeFile(path.join(t.where, 'base.js'), `module.exports = 'base'; // ${name}\n`);
    await wait(name === 'week' ? 300 : 30);
    await build(t.where, name);
    return 'Built.';
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false, git: true });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', `${run.note}\n${run.log.map((l) => l.text).join('\n')}`);
    // Either may be joined first.
    assert.match(asked, /<<<<<<<[\s\S]*\/\/ (marks[\s\S]*=======[\s\S]*\/\/ week|week[\s\S]*=======[\s\S]*\/\/ marks)/);
    assert.equal(readFileSync(path.join(f.folder, 'base.js'), 'utf8'), "module.exports = 'base'; // week and marks\n");
  } finally {
    await close();
  }
});

test('the user guides one agent, changes another one’s model, and pauses a step, while the rest goes on', async () => {
  const heard: string[] = [];
  const models: string[] = [];
  const { f, close } = await team([part('base'), part('week'), part('marks')], async (t, name) => {
    if (/The user interrupts/.test(t.text)) {
      heard.push(t.text);
      await build(t.where, 'week');
      return 'Followed.';
    }
    if (name === 'marks') models.push(t.model);
    if (name !== 'base') await wait(name === 'marks' && models.length > 1 ? 10 : 5000);
    await build(t.where, name);
    return 'Built.';
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false, git: true });
    const live = async (name: string) => {
      for (let i = 0; i < 500; i++) {
        const l = f.auto.view(f.chatId).live.find((x) => x.stepId && f.run().steps.find((s) => s.id === x.stepId)?.title === name);
        if (l) return l;
        await wait(10);
      }
      throw Error(`${name} never worked: ${f.run().log.map((l) => l.text).join('\n')}`);
    };
    const week = await live('week');
    const marks = await live('marks');
    const choices = await f.auto.models(f.chatId, marks.stepId);
    const other = choices.find((c) => c.model !== marks.model)!;
    await f.auto.model(f.chatId, marks.stepId, { ...other, effort: null });
    await f.auto.guide(f.chatId, week.chatId, 'Make Monday the first day.');
    await f.auto.step(f.chatId, week.stepId!, 'hold').catch(() => {});
    for (let i = 0; i < 300 && f.run().status === 'working'; i++) await wait(20);
    const rests = f.run();
    if (rests.status === 'needs-you') {
      assert.equal(rests.awaiting, 'held', rests.note);
      assert.equal(rests.steps[2].status, 'done', 'the other one went on');
      await f.auto.step(f.chatId, week.stepId!, 'go');
    }
    await wait(50);
    const again = await live('week').catch(() => null);
    if (again) await f.auto.guide(f.chatId, again.chatId, 'Make Monday the first day.');
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.ok(heard.length && /Make Monday the first day/.test(heard[0]));
    assert.equal(models[1], other.model);
    assert.equal(run.steps[2].attempts.at(-1)!.pick.why, 'Chosen by you.');
    assert.ok(f.turns.some((t) => t.role === 'lead' && /told the agent of “week” directly: Make Monday/.test(t.text)));
  } finally {
    await close();
  }
});

test('the user takes a step over and hands it back: Milo checks it like any other work', async () => {
  const { f, close } = await team([part('base'), part('week')], async (t, name) => {
    if (name === 'week') await wait(5000);
    await build(t.where, name);
    return 'Built.';
  });
  try {
    f.auto.start(f.chatId, 'x', { installs: false, git: true });
    for (let i = 0; i < 500 && !f.auto.view(f.chatId).live.some((l) => l.stepId === f.run().steps[1]?.id && l.role === 'worker'); i++) await wait(10);
    const step = f.run().steps[1];
    await f.auto.step(f.chatId, step.id, 'take');
    assert.equal((await f.until('needs-you')).awaiting, 'held');
    await build(f.folder, 'week');
    await f.auto.step(f.chatId, step.id, 'back');
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.ok(f.turns.some((t) => t.role === 'lead' && /Done by the user themselves/.test(t.text)));
  } finally {
    await close();
  }
});

test('a sign-in holds up only the step that needs it, and its values reach nobody but the project', async () => {
  const opened: string[] = [];
  const news: string[] = [];
  const login = { service: 'Supabase', url: 'https://supabase.com/dashboard', why: 'It keeps the marks.', values: [{ name: 'SUPABASE_KEY', about: 'API settings' }] };
  const { f, close, log } = await team([part('base'), part('sync', { login }), part('week')], async (t, name) => (await build(t.where, name), 'Built.'), { signIn: (url: string) => opened.push(url), news: (_c: string, n: { kind: string; title: string }) => news.push(`${n.kind} ${n.title}`) });
  try {
    f.auto.start(f.chatId, 'x', { installs: false, git: true });
    const rests = await f.until('needs-you', 'finished', 'paused');
    assert.equal(rests.awaiting, 'login', rests.note);
    assert.deepEqual(rests.steps.map((s) => s.status), ['done', 'waiting', 'done']);
    assert.ok(news.includes('login Supabase needs your sign-in'));
    const { id } = rests.logins![0];
    await f.auto.login(f.chatId, id, 'open');
    assert.deepEqual(opened, ['https://supabase.com/dashboard']);
    await assert.rejects(f.auto.login(f.chatId, id, 'done'), /Still missing: SUPABASE_KEY/);
    await f.auto.login(f.chatId, id, 'done', { SUPABASE_KEY: 'very-private-value' });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.match(readFileSync(path.join(f.folder, '.env'), 'utf8'), /^SUPABASE_KEY=very-private-value$/m);
    assert.ok(!JSON.stringify([run, f.turns, f.said()]).includes('very-private-value'));
    assert.match(f.turns.find((t) => t.role === 'worker' && /BUILD sync|This step: sync/.test(t.text))!.text, /holds SUPABASE_KEY\. You cannot read it/);
    assert.ok(!execFileSync('git', ['log', '--name-only', '--format='], { cwd: f.folder, encoding: 'utf8' }).split('\n').includes('.env'), log().join());
  } finally {
    await close();
  }
});

test('settings: values are replaced, quoted where needed, and kept out of Git first', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-env-'));
  try {
    await writeFile(path.join(root, '.env'), '# mine\nA=1\nB=2');
    await addSettings(root, [['B', 'two words "x"'], ['C', 'https://x.example/a?b=1']]);
    assert.equal(readFileSync(path.join(root, '.env'), 'utf8'), '# mine\nA=1\nB="two words \\"x\\""\nC="https://x.example/a?b=1"\n');
    assert.equal(readFileSync(path.join(root, '.gitignore'), 'utf8'), '.env\n');
    assert.ok(await addSettings.has(root, ['A', 'C']));
    assert.ok(!(await addSettings.has(root, ['D'])));
    await assert.rejects(addSettings(root, [['A', 'x\nEVIL=1']]));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('a plan in which most agents would only wait is questioned once, and its contract reaches every agent', async () => {
  const chain = [part('base'), part('week', { after: [1] }), part('marks', { after: [2] }), part('focus', { after: [3] })];
  const wide = [part('base'), part('week', { after: [] }), part('marks', { after: [] }), part('focus', { after: [1, 2, 3] })];
  let now = 0;
  let most = 0;
  let plans = 0;
  const outer = await mkdtemp(path.join(os.tmpdir(), 'milo-team-'));
  const f = await autoFixture(async (t) => {
    const where = (f.projects.get(t.chatId) as { path: string }).path;
    if (t.role === 'tester') return works;
    if (t.role === 'lead' && /take 4 rounds, one waiting for the other/.test(t.text)) return json({ summary: 'S', steps: wide, contract: 'week() gives {"day":"Mon"}', prompt: 'BUILD base', prompts: { 2: 'BUILD week', 3: 'BUILD marks' } });
    if (isPlan(t)) {
      plans++;
      return json({ summary: 'S', steps: chain, prompt: 'BUILD base' });
    }
    if (t.role === 'lead') return json({ verdict: 'accept', reason: 'Fine.', prompt: 'BUILD focus' });
    most = Math.max(most, ++now);
    for (let i = 0; i < 200 && most < 3; i++) await wait(50);
    await build(where, titleOf(t));
    now--;
    return { text: 'Built.', files: ['x'] };
  }, null, { places: path.join(outer, 'places') });
  try {
    f.auto.start(f.chatId, 'x', { installs: false, git: true });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', `${run.note}\n${run.log.map((l) => l.text).join('\n')}`);
    assert.equal(most, 3);
    assert.equal(plans, 1);
    const workers = f.turns.filter((t) => t.role === 'worker');
    assert.ok(workers.length === 4 && workers.every((t) => t.text.includes('week() gives {"day":"Mon"}')));
    assert.match(f.repo.chat(f.chatId).messages.map((m) => m.content).join('\n'), /Up to 3 agents work at the same time: 4 steps in 2 rounds/);
  } finally {
    await f.close();
    await rm(outer, { recursive: true, force: true, maxRetries: 5 });
  }
});

test('rounds of a plan, and files that another step is still to write are no fault of the page', async () => {
  assert.deepEqual(planRounds([{}, {}, {}], 3), { rounds: 3, together: 1 });
  assert.deepEqual(planRounds([{ after: [] }, { after: [1] }, { after: [1, 2] }, { after: [1, 2, 3] }, { after: [1, 2, 3] }, { after: [2, 3, 5] }], 4), { rounds: 5, together: 2 });
  assert.deepEqual(planRounds([{ after: [] }, { after: [] }, { after: [] }], 2), { rounds: 2, together: 2 });
  const { f, close } = await team([part('base', { files: ['base.js', 'base.test.js', 'index.html'] }), part('week')], async (t, name) => {
    await build(t.where, name);
    if (name === 'base') await writeFile(path.join(t.where, 'index.html'), '<script src="week.js"></script>');
    return 'Built.';
  }, { look: async (root: string) => {
    const faults = existsSync(path.join(root, 'week.js')) ? [] : ['Not loaded: week.js'];
    return { text: faults.map((x) => `- ${x}`).join('\n') || 'none', pictures: [], faults };
  } });
  try {
    f.auto.start(f.chatId, 'x', { installs: false, git: true });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.equal(run.steps[0].attempts.length, 1, 'the foundation is not sent back for a file of the next step');
    assert.match(f.turns.find((t) => t.role === 'lead' && /judge the step “base”/.test(t.text))!.text, /week\.js \(another step writes it, so this is no fault yet\)/);
  } finally {
    await close();
  }
});

test('a file that another step finished meanwhile is no fault of a page whose copy is older', async () => {
  let looking = false;
  const { f, close } = await team([part('base', { files: ['base.js', 'base.test.js', 'index.html'] }), part('week', { after: [] })], async (t, name) => {
    if (name === 'base') await writeFile(path.join(t.where, 'index.html'), '<script src="week.js"></script>');
    // The other step is accepted between the checks of this one and Milo's look at its page.
    else for (let i = 0; i < 400 && !looking; i++) await wait(25);
    await build(t.where, name || 'week');
    return 'Built.';
  }, { look: async (root: string) => {
    if (!looking) {
      looking = true;
      for (let i = 0; i < 400 && f.run().steps[1].status !== 'done'; i++) await wait(25);
    }
    const faults = existsSync(path.join(root, 'week.js')) ? [] : ['Not loaded: week.js'];
    return { text: faults.map((x) => `- ${x}`).join('\n') || 'none', pictures: [], faults };
  } });
  try {
    f.auto.start(f.chatId, 'x', { installs: false, git: true });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.equal(run.steps.find((s) => s.title === 'base')!.attempts.length, 1);
    assert.match(f.turns.find((t) => t.role === 'lead' && /judge the step “base”/.test(t.text))!.text, /week\.js \(another step writes it, so this is no fault yet\)/);
  } finally {
    await close();
  }
});

test('the page that the user looks at loads again once its files are quiet, also in the middle of a step', async () => {
  const quiet: number[] = [];
  let changed = 0;
  const { f, close } = await team([part('base', { files: ['base.js', 'base.test.js', 'index.html'] })], async (t, name) => {
    await writeFile(path.join(t.where, 'index.html'), '<h1>Half</h1>');
    changed = Date.now();
    for (let i = 0; i < 200 && !quiet.length; i++) await wait(50);
    await build(t.where, name);
    return 'Built.';
  }, { followMs: 200, look: async () => ({ text: 'x', pictures: [], faults: [] }), show: async (_c: string, _p: string, open: boolean, still?: boolean) => (still && !open && quiet.push(Date.now()), true) });
  try {
    f.auto.start(f.chatId, 'x', { installs: false, git: true });
    const run = await f.until('finished', 'needs-you', 'paused');
    assert.equal(run.status, 'finished', run.note);
    assert.ok(quiet.length >= 1 && quiet[0] - changed >= 2000, `${quiet[0] - changed}`);
  } finally {
    await close();
  }
});
