import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { get } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { AttachmentService } from '../../src/main/attachments';
import { AutoPreview } from '../../src/main/autoPreview';
import { openGit, saveStep } from '../../src/main/autoGit';
import { autoFixture, json, step, type Turn } from '../support/autoFixture';

const passing = "require('node:test')('ok', () => {});\n";
const talk = (message: string, more: object = {}) => json({ message, questions: [], ready: false, ...more });
const plan = (title = 'the page', more: object = {}) => json({ summary: 'A page.', design: 'Accent #aa3311.', features: ['Shows a page'], acceptance: ['It opens'], steps: [step(title)], prompt: `build ${title}`, ...more });
const tested = json({ works: true, summary: 'Fine.', issues: [] });

test('discuss first: talk, files, plan, changes, and nothing is built before the yes', async () => {
  let plans = 0;
  const f = await autoFixture(async (t: Turn) => {
    if (t.role === 'tester') return tested;
    if (t.role === 'worker') {
      await writeFile(path.join(t.folder, 'a.test.js'), passing);
      return 'Built.';
    }
    if (/# Now: start the talk/.test(t.text)) return talk('Nice idea.', { questions: [{ question: 'Dark or light?', options: ['Dark', 'Light'] }] });
    if (/# Now: answer the user/.test(t.text)) return talk('Dark it is.');
    if (/# Now: (plan|change)/.test(t.text)) return plan(++plans === 1 ? 'first idea' : 'second idea', plans === 1 ? {} : { message: 'Changed.' });
    if (/# Now: look at/.test(t.text)) return json({ verdict: 'good', reason: 'Good.' });
    return json({ verdict: 'accept', reason: 'Good.' });
  }, null, {});
  try {
    const files = new AttachmentService(f.repo, path.join(f.root, 'blobs'));
    (f.auto as any).deps.attachments = files;
    const image = await files.pasteImage(f.chatId, 'image/png', Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]).toString('base64'));
    f.auto.start(f.chatId, 'Make a page', { installs: false, discuss: true }, await f.auto.attach(f.chatId, [image.id]));
    await f.until('needs-you');
    assert.equal(f.run().awaiting, 'reply');
    assert.deepEqual(f.run().questions, [{ question: 'Dark or light?', options: ['Dark', 'Light'] }]);
    assert.ok(existsSync(path.join(f.folder, 'references', 'Pasted image.png')));
    assert.match(f.turns[0].text, /references\/Pasted image\.png/);
    assert.equal(files.list(f.chatId).length, 0, 'the file left the message box');

    f.auto.say(f.chatId, 'Dark, please');
    await f.until('needs-you');
    assert.match(f.turns[1].text, /Dark, please/);
    // Stopping while it is the user's turn, and coming back, asks no agent anything.
    await f.auto.stop(f.chatId);
    f.auto.resume(f.chatId);
    assert.equal(f.run().awaiting, 'reply');
    assert.equal(f.turns.length, 2);

    f.auto.next(f.chatId);
    await f.until('needs-you');
    assert.equal(f.run().awaiting, 'approval');
    assert.deepEqual(f.run().steps.map((s) => [s.title, s.status]), [['first idea', 'waiting']]);
    f.auto.say(f.chatId, 'Another idea');
    await f.until('needs-you');
    assert.deepEqual(f.run().steps.map((s) => s.title), ['second idea']);
    assert.match(f.turns.at(-1)!.text, /# Now: change the plan/);
    assert.ok(f.turns.every((t) => t.role === 'lead'), 'nobody has built anything');

    f.auto.next(f.chatId);
    await f.until('finished');
    const worker = f.turns.find((t) => t.role === 'worker')!;
    assert.match(worker.text, /Accent #aa3311/);
    assert.match(worker.text, /references\/Pasted image\.png/);
    assert.match(f.turns.find((t) => t.role === 'tester')!.text, /It opens/);
    assert.throws(() => f.auto.next(f.chatId), /nothing to approve/);
    // Feedback on the finished product starts the next round at once.
    f.auto.say(f.chatId, 'Bigger title');
    await f.until('working');
    assert.notEqual(f.run().phase, 'finish');
    await f.auto.stop(f.chatId);
  } finally {
    await f.close();
  }
});

test('“show me the plan” in words is enough, and a lead that forgets the format is still heard', async () => {
  const f = await autoFixture((t) => (/# Now: start/.test(t.text) ? 'Tell me more about the colours.' : /# Now: answer/.test(t.text) ? talk('Here it comes.', { ready: true }) : plan()));
  try {
    f.auto.start(f.chatId, 'x', { installs: false, discuss: true });
    await f.until('needs-you');
    assert.match(f.said().at(-1)!, /Tell me more about the colours/);
    f.auto.say(f.chatId, 'Show me the plan');
    await f.until('needs-you');
    assert.equal(f.run().awaiting, 'approval');
  } finally {
    await f.close();
  }
});

test('a page gets a polish round from the lead, with pictures, and each step is saved in Git', async () => {
  let looks = 0;
  const shown: boolean[] = [];
  const f = await autoFixture(async (t) => {
    if (t.role === 'tester') return tested;
    if (t.role === 'worker') {
      await writeFile(path.join(t.folder, 'index.html'), `<h1>${t.text.length}</h1>`);
      await writeFile(path.join(t.folder, 'a.test.js'), passing);
      await writeFile(path.join(t.folder, '.env'), 'KEY=1');
      return 'Built.';
    }
    if (/# Now: plan/.test(t.text)) return plan();
    if (/# Now: look at/.test(t.text)) return json(++looks === 1 ? { verdict: 'improve', reason: 'Flat.', title: 'More depth', prompt: 'Add a shadow.' } : { verdict: 'good', reason: 'Lovely.' });
    return json({ verdict: 'accept', reason: 'Good.' });
  }, null, { look: async () => ({ text: 'Pictures: .milo/desktop.png', pictures: [], faults: [] }), show: async (_c: string, _p: string, open: boolean) => (shown.push(open), true) });
  try {
    execFileSync('git', ['init', '-q'], { cwd: f.folder });
    for (const [k, v] of [['user.name', 'Ada'], ['user.email', 'ada@example.com']]) execFileSync('git', ['config', k, v], { cwd: f.folder });
    f.auto.start(f.chatId, 'x', { installs: false, git: true });
    await f.until('finished');
    assert.deepEqual(f.run().steps.map((s) => s.title), ['the page', 'More depth', 'Test the finished prototype']);
    // The look at the whole and the step it adds are one stretch, after the building.
    assert.deepEqual(f.run().way!.map((w) => w.part), ['plan', 'build', 'polish', 'test']);
    assert.deepEqual(f.run().steps.slice(0, 2).map((s) => s.part), ['build', 'polish']);
    assert.match(f.turns.find((t) => /# Now: look at/.test(t.text))!.text, /desktop\.png/);
    assert.ok(shown.length && !shown.includes(true), 'the browser is only refreshed, never opened by the run');
    const log = execFileSync('git', ['log', '--format=%an|%s|%b'], { cwd: f.folder, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
    assert.deepEqual(log, ['Ada|More depth|', 'Ada|the page|', 'Ada|Start of the project|']);
    assert.doesNotMatch(execFileSync('git', ['ls-files'], { cwd: f.folder, encoding: 'utf8' }), /\.env/);
    assert.ok(f.run().steps[0].commit);
  } finally {
    await f.close();
  }
});

test('free models only: they lead too, read-only, and no plan is used', async () => {
  let refusedBuilder: unknown;
  const f: Awaited<ReturnType<typeof autoFixture>> = await autoFixture(async (t) => {
    const rules = f.auto.unattended(t.chatId)!;
    if (t.role === 'lead') assert.equal(rules.readOnly, true);
    else refusedBuilder = rules.readOnly;
    if (t.role === 'tester') return tested;
    if (t.role === 'worker') return writeFile(path.join(t.folder, 'a.test.js'), passing).then(() => 'Built.');
    return /# Now: plan/.test(t.text) ? plan() : json({ verdict: 'accept', reason: 'Good.' });
  });
  try {
    f.state.accounts.opencode = ['subscription'];
    f.state.signedIn.opencode = true;
    f.state.models = (r) => (r === 'opencode' ? [{ id: 'free/a', name: 'Free A', efforts: [] }] : null);
    f.auto.start(f.chatId, 'x', { installs: false, free: true });
    await f.until('finished');
    assert.ok(f.turns.every((t) => t.runtime === 'opencode'));
    assert.match(f.turns[0].text, /free models/);
    assert.equal(refusedBuilder, undefined);
  } finally {
    await f.close();
  }
});

test('Git: a branch of its own, nothing over unsaved work, and off inside a larger project', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-git-'));
  const git = (...a: string[]) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
  try {
    git('init', '-q');
    git('config', 'user.name', 'Ada');
    git('config', 'user.email', 'ada@example.com');
    await writeFile(path.join(root, 'a.txt'), '1');
    assert.match((await openGit(root)).note, /not committed/);
    git('add', '.');
    git('commit', '-qm', 'mine');
    const mine = git('symbolic-ref', '--short', 'HEAD');
    await mkdir(path.join(root, 'sub'));
    assert.match((await openGit(path.join(root, 'sub'))).note, /larger/);
    // A hook that an agent could have written never runs.
    await writeFile(path.join(root, '.git', 'hooks', 'pre-commit'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    const state = await openGit(root);
    assert.match(state.branch, /^milo\/auto-/);
    await writeFile(path.join(root, 'b.txt'), '2');
    await writeFile(path.join(root, 'c.txt'), 'not mine');
    assert.ok(await saveStep(root, state, ['b.txt', '../x', '.env'], 'Add b'));
    assert.equal(await saveStep(root, state, ['b.txt'], 'Again'), null);
    assert.match(git('status', '--porcelain'), /\?\? c\.txt/);
    assert.equal(git('log', '--format=%s', mine), 'mine');
    git('switch', '-q', mine);
    await assert.rejects(saveStep(root, state, ['c.txt'], 'x'), /another branch/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('the project’s page is served to this computer only, and nothing hidden or outside', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-page-'));
  const server = new AutoPreview();
  const ask = (url: string, headers = {}) => new Promise<[number, string]>((resolve, reject) => get(url, { headers }, (r) => { let b = ''; r.on('data', (c) => (b += c)).on('end', () => resolve([r.statusCode!, b])); }).on('error', reject));
  try {
    await mkdir(path.join(root, 'site'));
    await writeFile(path.join(root, 'private.txt'), 'secret');
    await writeFile(path.join(root, 'site', 'index.html'), 'hello');
    await writeFile(path.join(root, 'site', '.env'), 'secret');
    if (process.platform !== 'win32') await symlink(path.join(root, 'private.txt'), path.join(root, 'site', 'link.txt'));
    const url = await server.open(path.join(root, 'site', 'index.html'));
    const base = url.replace('/index.html', '');
    assert.deepEqual(await ask(url), [200, 'hello']);
    assert.deepEqual(await ask(base), [200, 'hello']);
    for (const p of ['/.env', '/..%2fprivate.txt', '/%2e%2e/private.txt', '/link.txt', '/none']) assert.equal((await ask(base + p))[0], 404, p);
    assert.equal((await ask(url, { host: 'evil.example' }))[0], 403);
    assert.equal(await server.open(path.join(root, 'site', 'index.html')), url);
  } finally {
    server.close();
    await rm(root, { recursive: true, force: true });
  }
});

test('attached files are copied next to the project, never over something', async () => {
  const f = await autoFixture(() => '');
  try {
    const files = new AttachmentService(f.repo, path.join(f.root, 'blobs'));
    const source = path.join(f.root, 'notes.md');
    await writeFile(source, 'new');
    await mkdir(path.join(f.folder, 'references'));
    await writeFile(path.join(f.folder, 'references', 'notes.md'), 'old');
    const [item] = await files.importPaths(f.chatId, [source]);
    assert.deepEqual((await files.copyInto(f.chatId, [item.id], f.folder)).files, [{ name: 'notes.md', path: 'references/notes-2.md', kind: 'text' }]);
    assert.equal(await readFile(path.join(f.folder, 'references', 'notes.md'), 'utf8'), 'old');
    assert.equal((await files.copyInto(f.chatId, [item.id], f.folder)).files[0].path, 'references/notes-2.md');
  } finally {
    await f.close();
  }
});

test('a finished product is not held up when nobody finishes the look at the whole', async () => {
  let asked = 0;
  const f = await autoFixture(async (t) => {
    if (t.role === 'tester') return tested;
    if (t.role === 'worker') {
      await writeFile(path.join(t.folder, 'index.html'), '<h1>x</h1>');
      await writeFile(path.join(t.folder, 'a.test.js'), passing);
      return 'Built.';
    }
    if (/# Now: plan/.test(t.text)) return plan();
    if (/# Now: look at/.test(t.text)) return { outcome: 'error', issue: { kind: ++asked && 'unavailable', title: '', message: 'silent', status: null, retryAfterSeconds: null, resetAt: null } } as never;
    return json({ verdict: 'accept', reason: 'Good.' });
  }, null, { look: async () => ({ text: 'x', pictures: [], faults: [] }) });
  try {
    f.auto.start(f.chatId, 'x', { installs: false });
    await f.until('finished', 'needs-you', 'paused');
    assert.equal(f.run().status, 'finished', f.run().note);
    assert.equal(asked, 2);
    assert.match(f.run().log.map((l) => l.text).join('\n'), /goes on without it/);
  } finally {
    await f.close();
  }
});

test('the lead works through the user’s files while planning, and the builders get what it found', async () => {
  const f = await autoFixture(async (t: Turn) => {
    if (t.role === 'tester') return tested;
    if (t.role === 'worker') {
      await writeFile(path.join(t.folder, 'a.test.js'), passing);
      return 'Built.';
    }
    if (/# Now: start the talk/.test(t.text)) return talk('Your timetable has 300 courses.', { findings: '300 courses; midsem on 14/03.' });
    if (/# Now: (plan|change)/.test(t.text)) return plan('the page', { findings: '300 courses; midsem on 14/03; compre on 05/05.' });
    if (/# Now: look at/.test(t.text)) return json({ verdict: 'good', reason: 'Good.' });
    return json({ verdict: 'accept', reason: 'Good.' });
  }, null, {});
  try {
    const files = new AttachmentService(f.repo, path.join(f.root, 'blobs'));
    (f.auto as any).deps.attachments = files;
    const given = await files.importPaths(f.chatId, [path.resolve('tests/fixtures/files/timetable.pdf')]);
    f.auto.start(f.chatId, 'A timetable app', { installs: false, discuss: true }, await f.auto.attach(f.chatId, given.map((g) => g.id)));
    await f.until('needs-you');
    // It is told where the text is, and to work with it before the plan.
    assert.match(f.turns[0].text, /references\/timetable\.pdf \(pdf, 14 pages\); its text, read by Milo: references\/timetable\.pdf\.md; pictures of its pages: /);
    assert.match(f.turns[0].text, /The work on the user’s files starts now/);
    const findings = path.join(f.folder, 'references', 'findings.md');
    assert.match(await readFile(findings, 'utf8'), /300 courses; midsem on 14\/03\.\n$/);
    f.auto.next(f.chatId);
    await f.until('needs-you');
    assert.match(await readFile(findings, 'utf8'), /compre on 05\/05/, 'kept up to date with the plan');
    assert.equal(f.run().awaiting, 'approval');
    assert.ok(f.turns.every((t) => t.role === 'lead'), 'nothing is built before the yes');
    f.auto.next(f.chatId);
    await f.until('finished');
    assert.match(f.turns.find((t) => t.role === 'worker')!.text, /references\/findings\.md \(findings, read this first\)/);
  } finally {
    await f.close();
  }
});
