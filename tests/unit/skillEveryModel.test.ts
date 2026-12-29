// One skill, whoever works with it: the form each agent gets, who shortens it, and what the next one gets at a limit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EXAM } from '../../src/main/skillReader';
import { LONG, SHORT } from '../../src/main/skillForm';
import { SkillService } from '../../src/main/skillService';
import { autoFixture, json, step, type Turn } from '../support/autoFixture';
import { skillFile } from '../support/fakeSkills';

const body = `# Forms

Use TodoWrite for the steps, and check with \`node scripts/check.js\`.

${Array.from({ length: 14 }, (_, i) => `## Part ${i}\nRULE ${i} holds: ${`count ${i} twice, `.repeat(6)}and say so.\n\n${`Reason ${i} is a long story. `.repeat(30)}\n`).join('\n')}`;
const works = json({ works: true, summary: 'It works.', issues: [] });
const limit = { outcome: 'error' as const, issue: { kind: 'quota' as const, title: 'Limit', message: 'Daily limit reached.', status: null, retryAfterSeconds: null, resetAt: new Date(Date.now() + 5 * 3_600_000).toISOString() } };
const build = (t: Turn) => writeFile(path.join(t.folder, 'a.test.js'), "require('node:test')('a', () => {});").then(() => 'Built.');

async function project(keep: unknown, worker: (t: Turn, n: number) => ReturnType<typeof build> | typeof limit, free: boolean) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'milo-every-'));
  const at = path.join(root, 'home/.claude/skills/forms');
  await mkdir(path.join(at, 'scripts'), { recursive: true });
  await writeFile(path.join(at, 'SKILL.md'), skillFile('forms', 'Forms that people finish.', body));
  await writeFile(path.join(at, 'scripts/check.js'), 'process.exit(0)');
  const store = new Map<string, unknown>();
  const skills = new SkillService({ setting: (k: string, d: unknown) => structuredClone(store.get(k) ?? d), saveSetting: (k: string, v: unknown) => void store.set(k, v) } as never, { root: path.join(root, 'data'), home: path.join(root, 'home'), fetch: async () => { throw Error('offline'); } });
  const built: Turn[] = [];
  const asked: Turn[] = [];
  const f = await autoFixture((t) => {
    if (/# Your task: read/.test(t.text)) return json({ skills: EXAM.map((e) => ({ label: e.label, teaches: 'x', fit: 'main', suspicious: e.bad, doubts: e.bad ? ['bad'] : [] })) });
    if (/# Your task: choose the parts/.test(t.text)) return asked.push(t), json({ keep });
    if (t.role === 'tester') return works;
    if (t.role === 'worker') return built.push(t), worker(t, built.length);
    return /# Now: plan/.test(t.text) ? json({ summary: 'A tool.', howToRun: 'node x', skills: [{ name: 'forms', why: 'It has forms.' }], steps: [{ ...step('one'), skills: ['forms'] }], prompt: 'PROMPT one' }) : json({ verdict: 'accept', reason: 'Good.' });
  }, null, { skills, reads: path.join(root, 'reads') });
  if (free) {
    f.state.accounts.opencode = ['subscription'];
    f.state.signedIn = { codex: false, 'claude-code': false, opencode: true };
    f.state.models = (r) => (r === 'opencode' ? ['opencode/deepseek-v4.1-flash-free', 'zai/glm-4.7-flash', 'groq/openai/gpt-oss-120b'].map((id) => ({ id, name: id, efforts: [] })) : null);
  }
  f.auto.start(f.chatId, 'x', free ? { installs: false, free: true, openCode: true } : { installs: false });
  const run = await f.until('finished', 'needs-you', 'paused', 'waiting');
  const log = run.log.map((l) => l.text).join('\n');
  assert.equal(run.status, 'finished', log);
  return { built, asked, log, skills, end: async () => (await f.close(), await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {})) };
}
const guide = (t: Turn) => /<skill name="forms">\n([\s\S]*?)\n<\/skill>/.exec(t.text)?.[1] ?? null;

test('a free model gets the parts that a model chose, word for word, and so does the one that takes over at a limit', async () => {
  assert.ok(body.length > LONG);
  // The first text, and the rule of every second part.
  const p = await project([1, ...Array.from({ length: 7 }, (_, i) => 2 + i * 4)], (t, n) => (n === 1 ? limit : build(t)), true);
  try {
    assert.equal(p.asked.length, 1, 'asked once, not for each agent');
    assert.ok(!/A tool\.|PROMPT/.test(p.asked[0].text), 'it learns nothing of the project');
    const [first, next] = p.built;
    assert.notEqual(first.model, next.model);
    for (const t of [first, next]) {
      const got = guide(t)!;
      assert.ok(got.length < SHORT, String(got.length));
      for (const line of got.split('\n')) assert.ok(body.includes(line), line);
      assert.match(got, /RULE 0 holds[\s\S]*RULE 2 holds[\s\S]*RULE 12 holds/);
      assert.doesNotMatch(got, /RULE 1 holds|Reason/);
      assert.match(t.text, /“TodoWrite” means your own task list/);
      assert.match(t.text, /The parts of \.milo\/skills\/forms\/SKILL\.md that matter most/);
    }
    assert.match(p.log, /chose the parts of the long guide “forms”/);
    const read = p.skills.text('forms', null, null);
    assert.equal(read.short!.parts.map((x) => x.text).join(''), body.trim(), 'the user reads all of it, and sees what stays');
    assert.ok(read.short!.by && read.short!.parts.some((x) => !x.stays));
  } finally {
    await p.end();
  }
});

test('an answer of no use: Milo’s own rules shorten it, and nothing waits', async () => {
  const p = await project([999], build, true);
  try {
    const got = guide(p.built[0])!;
    assert.ok(got.length <= SHORT && /RULE 0 holds[\s\S]*RULE 13 holds/.test(got));
    assert.match(p.log, /Free models get the beginning of each part/);
    assert.equal(p.skills.text('forms', null, null).short!.by, null);
  } finally {
    await p.end();
  }
});

test('Codex and Claude read the whole guide, and nobody is asked to shorten it', async () => {
  const p = await project([1], build, false);
  try {
    assert.equal(p.asked.length, 0);
    assert.equal(guide(p.built[0]), null);
    assert.match(p.built[0].text, /Read \.milo\/skills\/forms\/SKILL\.md once, completely/);
    // A script of the user's own skill is there, so nothing is said about it.
    assert.doesNotMatch(p.built[0].text, /You do not have/);
  } finally {
    await p.end();
  }
});
