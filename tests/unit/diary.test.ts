import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import type { ZodType } from 'zod';
import { Repository } from '../../src/main/database';
import { Wait } from '../../src/main/autoService';
import { Diary, tooEarly } from '../../src/main/vault/diary';
import { named, partsOf, they } from '../../src/main/vault/diaryAsk';
import { checkFacts } from '../../src/main/vault/notes.mjs';
import { VaultService } from '../../src/main/vault/service';
import { handmade, type ChatPage, type ProjectPage } from '../../src/main/vault/vaultWriter';
import { mendJson } from '../../src/shared/auto';
import { neverLearns } from '../../src/shared/workModels';
import { madeUpVault, outsideMilo } from '../support/madeUpVault';

const at = (day: number, time: string) => new Date(`2026-12-${String(day).padStart(2, '0')}T${time}:00`);
let n = 0;
const said = (mine: boolean, text: string, when: Date) => ({ id: `msg-${++n}`, role: mine ? 'user' : 'assistant', content: text, state: 'complete', createdAt: when.toISOString(), agentId: mine ? null : 'claude-code', modelId: mine ? null : 'made-up' }) as unknown as ChatPage['messages'][number];
const LONG = 'My oven at home is small, so I can only bake two loaves at once, and I would like to know why the crust gets so thick every single time I try it on a weekday.';
const bread = (day: number): ChatPage => ({
  id: 'bread', title: 'Bread that stays flat', project: 'Bakery', projectId: 'bakery-key', apart: false,
  messages: [
    said(true, `The bread came out flat again. I used 500 g of flour and 7 g of yeast. ${LONG}`, at(day, '18:00')),
    said(false, 'The water was probably too hot: above 55 °C the yeast dies. Take it at 35 °C.', at(day, '18:01')),
    said(true, 'That was it, 35 °C worked. I will bake again on Sunday.', at(day, '18:40')),
  ],
});

type Asked = { title: string; text: string };
const DAY = (text = 'I used 500 g of flour and 7 g of yeast, and the bread came out flat. Claude explained that above 55 °C the yeast dies.', more: object = {}) => ({
  inShort: ['I found out why my bread stays flat'],
  parts: [{ heading: 'Why my bread stayed flat', learned: ['Yeast'], blocks: [{ p: text, from: ['m1'] }, { box: { kind: 'result', text: 'With water at 35 °C it worked.', from: ['m3'] } }] }],
  open: ['Bake again on Sunday'], links: [], ...more,
});
const LEARNED = { inShort: ['Hot water kills yeast'], blocks: [{ p: 'Claude explained that yeast dies above 55 °C.', from: ['m2', 'm1'] }], example: [{ p: 'I baked with water at 35 °C, and it worked.', from: ['m3'] }], links: [] };
/** Every passage goes to “Bread”, or to where the test says. */
const place = (a: Asked, spot: object = { topic: 'Cooking', subtopic: 'Bread' }) => ({ parts: [...a.text.matchAll(/^PASSAGE (\d+)/gm)].map(([, i]) => ({ n: Number(i), ...spot, text: 'My bread came out flat, and cooler water repaired it.', from: ['m1'] })) });
const PROJECT = { state: 'My bakery. The bread rises now.', inShort: ['Water at 35 °C works'], todo: ['Bake again on Sunday'], chart: null, blocks: [{ p: 'At first my bread was flat, and cooler water repaired it.', from: ['m1'] }] };

async function make(t: TestContext, facts?: { on: () => boolean; offer: (found: { text: string; subject: string; day: string; note: string }[]) => unknown }) {
  const root = await madeUpVault();
  const home = await mkdtemp(path.join(tmpdir(), 'milo-diary-'));
  const repo = new Repository(':memory:');
  const chats: ChatPage[] = [];
  const projects: ProjectPage[] = [];
  const asked: Asked[] = [];
  const clock = { now: at(10, '12:00') };
  const answers: { of: (a: Asked) => unknown } = { of: (a) => (a.text.includes('You sort passages') ? place(a) : a.text.includes('page in my private notebook') ? LEARNED : a.text.includes('page about one of my projects') ? PROJECT : DAY()) };
  const inside = (since: string, until: string) => chats.filter((c) => c.messages.at(-1)!.createdAt > since && c.messages.at(-1)!.createdAt <= until);
  const vault = new VaultService(repo, {
    file: path.join(home, 'index.sqlite3'), main: (id) => id, auto: () => false, reader: () => ({ kind: 'here', name: 'x' }), accounts: () => [], clean: (s) => s, label: () => 'Claude',
    projects: () => projects, chats: inside, open: async () => {}, changed: () => {}, writeMs: 60_000,
  });
  const diary = new Diary(repo, {
    vault, chats: inside, clean: (s) => s.replace('hunter2', '[removed]'), label: () => 'Claude', room: path.join(home, 'room'), projects: { set: () => {} }, forget: () => {}, changed: () => {}, now: () => clock.now, facts,
    think: (async (_chat: string, options: any, title: string, text: string, schema: ZodType<any>, wrong: (a: any) => string) => {
      assert.deepEqual([options.free, options.share, options.reads, options.picker], [true, false, 'strict', 'milo']);
      asked.push({ title, text });
      let why = '';
      for (let i = 0; i < 2; i++) {
        const got = schema.parse(answers.of(asked.at(-1)!));
        why = wrong(got);
        if (!why) return got;
      }
      throw Error(`No model could answer: ${why}`);
    }) as any,
  });
  vault.diary = diary;
  t.after(async () => {
    await diary.close();
    await vault.close();
    repo.close();
    await rm(root, { recursive: true, force: true });
    await rm(home, { recursive: true, force: true });
  });
  await vault.choose(root);
  const note = (rel: string) => readFile(path.join(root, 'Milo', rel), 'utf8');
  return { root, repo, vault, diary, chats, projects, asked, answers, clock, note };
}
const MONTH = 'Diary/2026-12.md';
const PAGE = 'Topics/Cooking/Bread.md';

test('at night every conversation is copied and told, with pages for the project and the subject, and the links lead somewhere', async (t) => {
  const a = await make(t);
  const outside = await outsideMilo(a.root);
  a.diary.set({ on: true });
  a.chats.push(bread(10), { ...bread(10), id: 'old', title: 'From before', messages: [said(true, LONG.repeat(3), at(8, '10:00'))] });
  a.clock.now = at(10, '23:29');
  await a.diary.tick();
  assert.equal(a.asked.length, 0, 'not before its time');
  a.clock.now = at(10, '23:31');
  await a.diary.tick();
  const page = await a.note(PAGE), month = await a.note(MONTH), hub = await a.note('Topics/Cooking/Cooking.md'), start = await a.note('Start here.md');
  assert.match(page, /^---\ntitle: "Bread"\ntype: "topic"\nprivate: true\nmade-by: "AI, from my own chats"\nmilo-text: "\d+-[0-9a-f]{20}"\n---\n\[\[Milo\/Topics\/Cooking\/Cooking\|Cooking\]\]\n\n> \[!example\] In short\n> - I found out why my bread stays flat/);
  assert.match(page, /## Why my bread stayed flat\n\n\*\[\[Milo\/Diary\/2026-12#Thursday, 10 December 2026\|Thursday, 10 December 2026\]\]\*\n\nI used 500 g of flour .*\(\[\[Milo\/Chats\/2026\/2026-12-10 Bread that stays flat#\^m-[0-9a-f]{10}\|chat\]\]\)/);
  assert.match(page, /## What I learned\n\n### Yeast\n\n> \[!example\] In short\n> - Hot water kills yeast[\s\S]*#### From my own work[\s\S]*\n1 passage: \[\[Milo\/Diary\/2026-12#Thursday, 10 December 2026\|10 Dec 2026\]\]/);
  assert.match(page, /> \[!quote\] Still open\n> - \[ \] Bake again on Sunday\n\n## My notes\n/);
  assert.match(month, /title: "December 2026"\ntype: "diary"\ndate: 2026-12-01\n[\s\S]*---\n# December 2026\n\n## Thursday, 10 December 2026\n\n> \[!example\] In short\n> - I found out why my bread stays flat\n\n### Why my bread stayed flat\n\nMy bread came out flat, and cooler water repaired it\.\n\nMore: \[\[Milo\/Topics\/Cooking\/Bread#Why my bread stayed flat\|Cooking, Bread\]\]\n\n> \[!quote\] Still open\n> - \[ \] Bake again on Sunday\n\nProjects and subjects: \[\[Milo\/Topics\/Cooking\/Cooking#Bakery\|Bakery\]\] · \[\[Milo\/Topics\/Cooking\/Bread#Yeast\|Yeast\]\]\n/);
  assert.match(hub, /> - 1 entry in 1 page, 10 Dec 2026\.\n[\s\S]*## Smaller projects\n\n### Bakery\n\n> \[!example\] In short\n> My bakery\. The bread rises now\./);
  assert.match(start, /sorted into 1 topic\. [\s\S]*has 1 day, [\s\S]*- \[\[Milo\/Topics\/Cooking\/Cooking\|Cooking\]\]: Bread\n\n## Diary\n\n- \*\*2026:\*\* \[\[Milo\/Diary\/2026-12\|December\]\]/);
  for (const text of [page, month, hub, start]) for (const [, to, spot] of text.matchAll(/\[\[([^|\]#]+)(?:#([^|\]]+))?\|/g)) {
    const there = await readFile(path.join(a.root, `${to}.md`), 'utf8');
    if (spot) assert.ok(spot[0] === '^' ? there.includes(spot) : there.split('\n').some((l) => l.replace(/^#+ /, '') === spot && l[0] === '#'), `${to}#${spot}`);
  }
  await assert.rejects(a.note('Chats/2026/2026-12-08 From before.md'), 'only from the day it was switched on');
  assert.deepEqual(await outsideMilo(a.root), outside);
  assert.equal(a.diary.view().days[0].state, 'written');
  const calls = a.asked.length;
  await a.diary.tick();
  a.clock.now = at(11, '23:40');
  await a.diary.tick();
  assert.equal(a.asked.length, calls, 'nothing new, nothing asked');
});

test('at a limit the copy is there at once, and the day is written as soon as a model is back', async (t) => {
  const a = await make(t);
  a.diary.set({ on: true });
  a.chats.push(bread(10));
  const usual = a.answers.of;
  a.answers.of = () => { throw new Wait('At its limit', at(11, '03:00').toISOString()); };
  a.clock.now = at(10, '23:31');
  await a.diary.tick();
  assert.match(await a.note('Chats/2026/2026-12-10 Bread that stays flat.md'), /That was it, 35 °C worked/);
  await assert.rejects(a.note(PAGE));
  assert.deepEqual(a.diary.view().days.map((d) => [d.state, d.until]), [['waiting', at(11, '03:00').toISOString()]]);
  a.answers.of = usual;
  a.clock.now = at(11, '02:59');
  await a.diary.tick();
  await assert.rejects(a.note(PAGE));
  a.clock.now = at(11, '03:01');
  await a.diary.tick();
  assert.match(await a.note(PAGE), /500 g of flour/);
  assert.equal(a.diary.view().days[0].state, 'written');
});

test('when Milo was off, the missed days are written at the next start, and what was said after the hour comes in later', async (t) => {
  const a = await make(t);
  a.diary.set({ on: true });
  a.chats.push(bread(10));
  a.clock.now = at(13, '09:00');
  await a.diary.tick();
  assert.match(await a.note(PAGE), /flat/);
  a.chats[0].messages.push(said(true, `One more thing about it, late in the night. ${LONG}`, at(13, '23:50')));
  a.clock.now = at(13, '23:55');
  a.answers.of = (x) => (x.text.includes('late in the night') ? DAY('I asked one more thing late in the night, about my small oven and the crust.', { parts: [{ heading: 'The crust', blocks: [{ p: 'I asked about my small oven and the crust.', from: ['m1'] }] }], open: [] }) : x.text.includes('You sort passages') ? place(x) : PROJECT);
  await a.diary.tick();
  const later = await a.note(MONTH);
  assert.ok(later.indexOf('## Sunday, 13 December 2026') > later.indexOf('## Thursday, 10 December 2026'));
  assert.match(await a.note(PAGE), /late in the night|small oven and the crust/);
  assert.match(await a.note('Topics/Cooking/Cooking.md'), /> - 2 entries in 1 page, 10 Dec 2026 to 13 Dec 2026\./);
});

test('invented numbers and deeds that nobody did are sent back, and a day without a good answer keeps only the copy', async (t) => {
  const a = await make(t);
  a.diary.set({ on: true });
  a.chats.push(bread(10));
  a.answers.of = () => DAY('I used 750 g of flour and 7 g of yeast.');
  for (const time of ['23:31', '23:59']) { a.clock.now = at(10, time); await a.diary.tick(); }
  await assert.rejects(a.note(PAGE));
  const [d] = a.diary.view().days;
  assert.equal(d.state, 'waiting');
  assert.equal(d.why, 'No answer was good enough yet.');
  a.clock.now = at(11, '12:00'); await a.diary.tick();
  a.clock.now = at(11, '18:00'); await a.diary.tick();
  assert.equal(a.asked.length, 3, 'three tries, then it holds up nothing');
  assert.match(await a.note('Chats/2026/2026-12-10 Bread that stays flat.md'), /flat again/);
});

test('ticks, own lines, own notes and a moved page stay when Milo writes the page again', async (t) => {
  const a = await make(t);
  a.diary.set({ on: true });
  a.chats.push(bread(10));
  a.clock.now = at(10, '23:31');
  await a.diary.tick();
  const file = path.join(a.root, 'Milo', PAGE);
  const mine = (await readFile(file, 'utf8')).replace('- [ ] Bake again on Sunday', '- [x] Bake again on Sunday').replace('## Why my bread stayed flat\n', '## Why my bread stayed flat\n\nMy own remark in the middle.\n').replace('## My notes\n', '## My notes\n\nGrandmother does it without yeast.\n');
  await writeFile(file, mine);
  a.chats.push({ ...bread(10), id: 'soup', title: 'Soup', project: null, projectId: null, messages: [said(true, `The soup was too salty. ${LONG} ${LONG}`, at(10, '23:45'))] });
  const usual = a.answers.of;
  a.answers.of = (x) => (x.text.includes('You sort passages') ? place(x, { topic: 1, subtopic: 1 }) : x.text.includes('salty') ? { inShort: ['The soup was too salty'], parts: [{ heading: 'Soup', blocks: [{ p: 'I found my soup too salty.', from: ['m1'] }] }] } : usual(x));
  a.clock.now = at(11, '23:31');
  await a.diary.tick();
  const now = await readFile(file, 'utf8');
  assert.match(now, /I found my soup too salty/);
  assert.match(now, /- \[x\] Bake again on Sunday/);
  assert.match(now, /Grandmother does it without yeast\./);
  assert.match(now, /## Why my bread stayed flat\n\nMy own remark in the middle\.\n/, 'own words stay where they are');
  assert.equal(now.match(/My own remark/g)!.length, 1);
  assert.equal(now.match(/Bake again on Sunday/g)!.length, 1);
});

test('a conversation that went on the same day renews its passage under the same heading', async (t) => {
  const a = await make(t);
  a.diary.set({ on: true });
  a.chats.push(bread(10));
  a.clock.now = at(10, '20:00');
  a.diary.writeNow();
  while (a.diary.view().running) await new Promise((r) => setTimeout(r, 20));
  assert.match(await a.note(PAGE), /500 g of flour/);
  a.chats[0].messages.push(said(true, 'I baked once more, and it was perfect.', at(10, '21:00')));
  const usual = a.answers.of;
  a.answers.of = (x) => (/You write my private diary/.test(x.text) ? { ...DAY('I used 500 g of flour and 7 g of yeast, above 55 °C the yeast dies, and the second bread was perfect.'), parts: [{ heading: 'Another heading', blocks: [{ p: 'I used 500 g of flour and 7 g of yeast, above 55 °C the yeast dies, and the second bread was perfect.', from: ['m1'] }, { p: 'At 35 °C it worked.', from: ['m3'] }] }] } : usual(x));
  a.diary.writeNow();
  while (a.diary.view().running) await new Promise((r) => setTimeout(r, 20));
  const page = await a.note(PAGE), month = await a.note(MONTH);
  assert.match(page, /## Why my bread stayed flat\n[\s\S]*the second bread was perfect/);
  assert.ok(!page.includes('Another heading') && !page.includes('came out flat.'));
  assert.equal(month.match(/^### /gm)!.length, 1);
  assert.match(await a.note('Topics/Cooking/Cooking.md'), /> - 1 entry in 1 page/);
});

const topicVault = async (root: string) => cp(path.join(import.meta.dirname, '../support/topicVault'), root, { recursive: true });
test('with the switch Milo goes on in the notes of the import, and not one of their lines is lost', async (t) => {
  const a = await make(t);
  await topicVault(a.root);
  const top = (rel: string) => readFile(path.join(a.root, rel), 'utf8').then((s) => s.replace(/\r\n/g, '\n'));
  const START = 'Start here.md', HULL = 'Topics/Wooden boats/Hull and varnish.md';
  const start = await top(START);
  await writeFile(path.join(a.root, START), start.replace(/milo-text.*\n/, ''));
  assert.equal(a.diary.view().imported, 'changing');
  assert.throws(() => a.diary.set({ there: true }), /still being changed/);
  await writeFile(path.join(a.root, START), start);
  assert.equal(a.diary.view().imported, 'ready');
  const before = new Map(await Promise.all([HULL, START, 'Diary/2031-03.md', 'Projects/The Marigold.md', 'Topics/Wooden boats/Wooden boats.md'].map(async (r) => [r, await top(r)] as const)));
  a.diary.set({ on: true, there: true });
  a.chats.push({ ...bread(10), project: 'The Marigold', projectId: 'boat-key' });
  const usual = a.answers.of;
  a.answers.of = (x) => (x.text.includes('You sort passages') ? place(x, { topic: 1, subtopic: 1 }) : usual(x));
  a.clock.now = at(10, '23:31');
  await a.diary.tick();
  assert.equal(a.diary.view().days[0].state, 'written');
  const hull = await top(HULL);
  for (const line of before.get(HULL)!.split('\n')) if (!line.startsWith('milo-text')) assert.ok(hull.split('\n').includes(line), line);
  assert.match(hull, /\[\[Diary\/2026-12#Thursday, 10 December 2026\|/);
  // Its day is older than those of the import, so it stands before them.
  assert.ok(hull.indexOf('## Why my bread') < hull.indexOf('## Sanding the hull'));
  const month = await top('Diary/2026-12.md');
  assert.match(month, /---\n\[\[Diary\/2031-03\|March 2031\]\] →\n\n# December 2026/);
  assert.match(await top('Diary/2031-03.md'), /---\n← \[\[Diary\/2026-12\|December 2026\]\]\n\n# March 2031/);
  const boat = await top('Projects/The Marigold.md');
  assert.match(boat, /How it stood then:\n\nThe left side is finished\./);
  assert.match(boat, /## Thursday, 10 December 2026\n[\s\S]*## Tuesday, 4 March 2031/);
  assert.match(await top(START), /The Marigold\]\]: 5 passages, last on 10 Dec 2026/);
  await assert.rejects(a.note(PAGE), 'nothing in Milo’s own folder but the copies of the chats');
  // A page that Milo cannot tell is never doubled: the passage waits.
  await writeFile(path.join(a.root, HULL), hull.replace(/milo-text.*\n/, ''));
  a.chats.push({ ...bread(11), id: 'two' });
  a.answers.of = (x) => (x.text.includes('You sort passages') ? place(x, { topic: 'Wooden boats', subtopic: 'Hull and varnish' }) : usual(x));
  a.clock.now = at(11, '23:31');
  await a.diary.tick();
  const [d] = a.diary.view().days;
  assert.equal(d.state, 'part');
  assert.match(d.why, /“Topics\/Wooden boats\/Hull and varnish” in your vault is not one/);
  assert.equal(await top(HULL), hull.replace(/milo-text.*\n/, ''));
});

test('a project with eight passages gets its own page, and the old heading leads there', async (t) => {
  const a = await make(t);
  a.diary.set({ on: true });
  for (let d = 10; d < 18; d++) {
    a.chats.push({ ...bread(d), id: `bread${d}` });
    a.clock.now = at(d, '23:31');
    await a.diary.tick();
  }
  const own = await a.note('Projects/Bakery story.md').catch(() => a.note('Projects/Bakery.md'));
  assert.equal(own.match(/^## \w+, \d+ December 2026$/gm)!.length, 8);
  assert.match(await a.note('Topics/Cooking/Cooking.md'), /## Projects\n\n- \[\[Milo\/Projects\/Bakery[^\n]*\n\n## Smaller projects\n\n### Bakery\n\nIt has its own page now: /);
  assert.match(await a.note('Start here.md'), /Bakery\]\]: 8 passages, last on 17 Dec 2026/);
  assert.match(await a.note(PAGE), /\n8 passages: /);
});

test('facts for agents are looked for only while they are switched on, and only in the user’s own words', async (t) => {
  const facts = { is: false, got: [] as { text: string; subject: string; day: string; note: string }[], on: () => facts.is, offer: (f: { text: string; subject: string; day: string; note: string }[]) => void facts.got.push(...f) };
  const a = await make(t, facts);
  const usual = a.answers.of;
  let tries = 0;
  a.answers.of = (q) => (q.title === 'Looks for facts' ? { facts: [{ text: tries++ ? 'Likes short answers in plain words' : 'The user is a baker', from: 'm1' }] } : usual(q));
  a.diary.set({ on: true });
  a.chats.push(bread(10));
  a.clock.now = at(10, '23:31');
  await a.diary.tick();
  assert.ok(!a.asked.some((q) => q.title === 'Looks for facts'));
  facts.is = true;
  a.chats[0] = { ...bread(11), id: 'bread2' };
  a.clock.now = at(11, '23:31');
  await a.diary.tick();
  const asked = a.asked.filter((q) => q.title === 'Looks for facts');
  assert.equal(asked.length, 1);
  assert.match(asked[0].text, /The bread came out flat again/);
  assert.doesNotMatch(asked[0].text, /above 55/, 'what an assistant said is not read for facts');
  assert.deepEqual(facts.got, [{ text: 'Likes short answers in plain words', subject: 'Cooking', day: '2026-12-11', note: facts.got[0].note }]);
  assert.match(facts.got[0].note, /Topics\/Cooking\/Bread/);
});

test('pieces, names of messages and what counts as the user’s hand', () => {
  const long = Array.from({ length: 40 }, (_, i) => ({ id: `i${i}`, you: i % 2 === 0, who: 'Claude', at: '10:00', text: `${i} ${'word '.repeat(200)}` }));
  const parts = partsOf({ id: 'c', title: 'T', project: null }, [...long, { id: 'z', you: false, who: 'Claude', at: '11:00', text: 'x'.repeat(30_000) }]);
  assert.ok(parts.length > 4 && parts.every((p) => p.messages.reduce((s, m) => s + m.text.length, 0) <= 12_100));
  assert.equal(parts.flatMap((p) => p.messages).map((m) => m.text).join('').replace(/\s/g, '').length, [...long.map((m) => m.text), 'x'.repeat(30_000)].join('').replace(/\s/g, '').length, 'nothing is lost');
  assert.deepEqual(named({ from: 'M2', chart: { arrows: [{ from: 'm1', to: 'b' }] }, x: [{ from: ['[m1]', 'm9'] }] }, [{ id: 'aa', you: true, text: '' }, { id: 'bb', you: false, text: '' }]), { from: ['bb'], chart: { arrows: [{ from: 'm1', to: 'b' }] }, x: [{ from: ['aa', 'm9'] }] });
  assert.deepEqual(handmade('> - [x] a\nb\nmine', '> - [ ] a\nb', '> - [ ] a\nc'), { body: '> - [x] a\nc', own: ['mine'] });
  assert.deepEqual(['groq/x', 'opencode/deepseek-v4.1-flash-free', 'opencode/mimo-v2.6-flash-free', 'zai/glm-4.7-flash', 'nvidia/x', 'opencode/big-pickle'].map(neverLearns), [true, true, false, false, false, false]);
});

test('a guessed “he” becomes “they”, and a chat about an app may speak of its users', () => {
  assert.equal(they('He also recommended it, and he was sure. I told him that his plan, he’s calm, is what she has.'), 'They also recommended it, and they were sure. I told them that their plan, they’re calm, is what they have.');
  assert.equal(they('The other theme, here and there.'), 'The other theme, here and there.');
  const said = [{ id: 'a', you: true, text: 'my app asks for location' }, { id: 'b', you: false, text: 'Ask after the user opens the map.' }];
  const wrong = (p: string) => checkFacts({ parts: [{ blocks: [{ p, from: ['a'] }] }] }, said).problems.filter((x) => x.startsWith('Never write'));
  assert.equal(wrong('Claude suggested asking me first, before the user opens the map.').length, 0);
  assert.equal(wrong('The user asked about my app.').length, 1);
});

test('two brackets that changed places are put right', () => {
  const row = '{"blocks":[{"table":{"head":["Way","Good"],"rows":[["a","b"],["c","d"]}],"from":["m2"]},{"p":"x","from":["m1"]}]}';
  assert.deepEqual(JSON.parse(mendJson(row)), { blocks: [{ table: { head: ['Way', 'Good'], rows: [['a', 'b'], ['c', 'd']] }, from: ['m2'] }, { p: 'x', from: ['m1'] }] });
});

test('a promise is not told as done', () => {
  const page = { state: 'It works, meeting the beta deadline.', inShort: ['Beta delivered'] };
  assert.equal(tooEarly(page, 'I promised Ravi the beta by Sunday.').length, 2);
  assert.equal(tooEarly({ inShort: ['Released version 0.4.0'] }, 'I released it today').length, 0);
});

test('copied passages go back to the model, and names of messages do not stand in a page', () => {
  const said = 'You can open the system page with that setting, and the shop allows the direct request only for a few kinds of apps, so the settings page is safer for you.';
  const chat = [{ id: 'a', you: true, text: 'What about the battery?' }, { id: 'b', you: false, text: said }];
  const day = (p: string) => ({ parts: [{ heading: 'Battery', blocks: [{ p, from: ['b'] }] }] });
  assert.match(checkFacts(day(`I read: ${said}`), chat).problems.join('\n'), /copied from the chat/);
  assert.deepEqual(checkFacts(day('Claude told me to open the settings page, because the shop allows the direct request only for a few kinds of apps.'), chat).problems, []);
  const messages = chat.map((m, i) => ({ ...m, at: `2026-12-30T10:0${i}:00Z` })) as unknown as Parameters<typeof named>[1];
  assert.equal(named({ p: 'Claude suggested it (m2, m4).' }, messages).p, 'Claude suggested it.');
});
