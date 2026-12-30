// Copies of a project for agents that work at the same time: what gets joined, and what is never touched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { canCopy, catchUp, closePlace, dropReports, joinPlace, openPlace, refreshPlace } from '../../src/main/autoPlaces';

test('two copies are joined one after the other; the same lines changed twice go back with marks', async () => {
  const outer = await mkdtemp(path.join(os.tmpdir(), 'milo-places-'));
  const root = path.join(outer, 'project');
  await mkdir(path.join(root, 'node_modules', 'lib'), { recursive: true });
  const run = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();
  const put = (folder: string, name: string, text: string) => writeFile(path.join(folder, name), text);
  const read = (folder: string, name: string) => readFileSync(path.join(folder, name), 'utf8');
  try {
    run(root, 'init', '-q', '-b', 'main');
    run(root, 'config', 'user.name', 'Test');
    run(root, 'config', 'user.email', 'test@example.com');
    const state = { on: true, note: '', branch: 'main' };
    assert.match(await canCopy(root, state), /Nothing is saved/);
    assert.match(await canCopy(root, { on: false, note: '', branch: '' }), /one after another/);
    await put(root, 'node_modules/lib/index.js', 'kept');
    await put(root, '.gitignore', 'node_modules\n.env\n');
    await put(root, 'app.js', 'one\ntwo\nthree\n');
    run(root, 'add', '-A');
    run(root, 'commit', '-qm', 'base');
    // The tester's report is an answer, not a file of the project. Anything else stays, also a report from before.
    await put(root, 'report.json', '{"works":true,"summary":"Fine.","issues":[]}');
    await put(root, 'data.json', '{"works":[]}');
    await dropReports(root, Date.now() + 60_000);
    assert.ok(existsSync(path.join(root, 'report.json')));
    await dropReports(root, Date.now() - 60_000);
    assert.deepEqual([existsSync(path.join(root, 'report.json')), existsSync(path.join(root, 'data.json'))], [false, true]);
    await rm(path.join(root, 'data.json'));
    await put(root, 'loose.txt', 'not saved yet');
    await put(root, '.env', 'KEY=1');
    assert.equal(await canCopy(root, state), '');
    const [a, b, c] = ['a', 'b', 'c'].map((n) => path.join(outer, 'places', n));
    for (const p of [a, b, c]) await openPlace(root, state, p);
    assert.equal(read(a, 'loose.txt'), 'not saved yet');
    assert.equal(read(a, 'node_modules/lib/index.js'), 'kept');
    assert.equal(read(a, '.env'), 'KEY=1');
    await put(a, 'a.js', 'A');
    await put(b, 'b.js', 'B');
    await put(b, 'app.js', 'one\ntwo b\nthree\n');
    await put(c, 'app.js', 'one\ntwo c\nthree\n');
    assert.ok(!existsSync(path.join(root, 'a.js')), 'nobody sees unfinished work');

    // An agent may not delete what it only tried. Emptied and named like a trial, it does not reach the project.
    await put(a, 'probe.mjs', '');
    await put(a, 'styles.css', '');
    const first = await refreshPlace(root, a, ['a.js', '.env', 'probe.mjs', 'styles.css'], 'Step A');
    assert.ok(first.ok && first.commit);
    await joinPlace(root, state, first.commit);
    assert.equal(read(root, 'a.js'), 'A');
    assert.deepEqual([existsSync(path.join(root, 'probe.mjs')), existsSync(path.join(root, 'styles.css'))], [false, true]);
    // The project went on: B gets what is new, with its own work on top, as often as it is asked.
    assert.deepEqual(await catchUp(root, b, ['b.js', 'app.js'], 'Step B'), { ok: false, why: 'moved' });
    assert.equal(await catchUp(root, b, ['b.js', 'app.js'], 'Step B'), null);
    assert.deepEqual([read(b, 'a.js'), read(b, 'b.js'), read(b, 'app.js')], ['A', 'B', 'one\ntwo b\nthree\n']);
    const second = await refreshPlace(root, b, ['b.js', 'app.js'], 'Step B');
    assert.ok(second.ok && second.commit);
    await joinPlace(root, state, second.commit);
    const clash = await refreshPlace(root, c, ['app.js'], 'Step C');
    assert.deepEqual(clash, { ok: false, why: 'conflict', files: ['app.js'] });
    assert.match(read(c, 'app.js'), /<<<<<<<[\s\S]*two b[\s\S]*two c/);
    await put(c, 'app.js', 'one\ntwo b and c\nthree\n');
    const third = await refreshPlace(root, c, ['app.js'], 'Step C');
    assert.ok(third.ok && third.commit);
    await joinPlace(root, state, third.commit);
    assert.equal(read(root, 'app.js'), 'one\ntwo b and c\nthree\n');
    const same = await refreshPlace(root, c, ['app.js'], 'Nothing new');
    assert.ok(same.ok === true || same.why === 'moved');
    assert.ok(!run(root, 'log', '--name-only', '--format=').includes('.env'), 'secrets are never saved');
    assert.deepEqual(run(root, 'log', '--format=%s').split('\n'), ['Step C', 'Step B', 'Step A', 'Files of the project', 'base']);
    for (const p of [a, b, c]) await closePlace(root, p);
    assert.ok(!existsSync(a) && read(root, 'node_modules/lib/index.js') === 'kept', 'shared packages survive');
    assert.equal(run(root, 'worktree', 'list').split('\n').length, 1);
    assert.equal(run(root, 'status', '--porcelain'), '');
  } finally {
    await rm(outer, { recursive: true, force: true, maxRetries: 5 });
  }
});
