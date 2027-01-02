// What was looked through by hand: Milo finds it by itself, never pairs two for the same job, and leaves alone what is held back.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { AutoSkills } from '../../src/main/autoSkills';
import { CATALOGUE, clash, entryOf, fitting, heldBack, jobOf, kindsOf, kindsPart, librariesPart, namedIn, pickFor } from '../../src/main/catalogue';
import { planRequest } from '../../src/main/autoPrompts';
import { checkFiles } from '../../src/main/skillCheck';
import { SkillService } from '../../src/main/skillService';
import { LOOKED_THROUGH, SKILL_WORK } from '../../src/shared/skillWork';
import { CATALOGUE_STATES } from '../../src/shared/catalogue';
import type { Skill } from '../../src/shared/skills';
import { fakeSkills, skillFile } from '../support/fakeSkills';

const skill = (id: string, source: string, about = '') => ({ id, name: id, source, about }) as Skill;

test('every entry says what it is, in what state, and why it is left alone', () => {
  assert.equal(CATALOGUE.items.length, 126);
  assert.equal(new Set(CATALOGUE.items.map((i) => i.name)).size, 126);
  for (const i of CATALOGUE.items) {
    assert.ok(CATALOGUE_STATES[i.state], i.name);
    assert.ok(CATALOGUE.groups.some((g) => g.id === i.group), i.name);
    assert.ok(i.for && i.job, i.name);
    assert.ok(!i.source || /^https:\/\//.test(i.source), i.name);
    if (['held', 'unknown', 'missing'].includes(i.state)) assert.ok(i.check || i.note, `${i.name} has no reason`);
  }
  for (const [a, b] of CATALOGUE.never) for (const n of [a, b]) assert.ok(CATALOGUE.items.some((i) => i.name === n), n);
});

test('two for the same job never meet, and neither do two that are known to fight', () => {
  const lead = skill('frontend-design', 'anthropics/skills', 'Create distinctive frontend interfaces with high design quality.');
  const motion = skill('emil-design-eng', 'emilkowalski/skills');
  assert.equal(jobOf(lead), 'look');
  assert.equal(clash(lead, lead), false);
  assert.equal(clash(lead, skill('hallmark', 'nutlope/hallmark')), true);
  assert.equal(clash(lead, motion), false);
  // One that is not in the catalogue is judged by what it says about itself.
  assert.equal(clash(lead, skill('nice-pages', 'ann/skills', 'Typography, colour and layout for interfaces with visual design.')), true);
  assert.equal(clash(lead, skill('pdf', 'ann/skills', 'Reads documents.')), false);
});

test('words lead to the entries that fit, and a name in a request to exactly that one', () => {
  assert.equal(fitting('typescript rules')[0].job, 'code-method');
  assert.deepEqual(fitting('tax law'), []);
  assert.ok(namedIn('Build it with GSAP library and Lucide icons').some((i) => i.name === 'Lucide icons'));
  assert.deepEqual(namedIn('A page about motion and harness racing for travel agents'), []);
  assert.match(librariesPart(), /At most one from each line/);
});

/** Usual requests, and the kind of work that has to be first for each. */
const USUAL: [string, string[]][] = [
  ['dashboard design', ['look']],
  ['landing page', ['look']],
  ['bold landing page for a streetwear brand', ['look']],
  ['bank website for older people', ['look']],
  ['scroll storytelling page', ['look', 'motion-engine']],
  ['page animation', ['motion']],
  ['gsap scroll', ['motion-engine']],
  ['pitch deck slides', ['slides']],
  ['powerpoint slides', ['slides']],
  ['word document', ['word']],
  ['pdf extraction', ['pdf']],
  ['excel spreadsheet', ['sheet']],
  ['video script', ['script', 'film']],
  ['anime video', ['anime-film', 'film']],
  ['flow chart', ['diagram']],
  ['architecture diagram', ['diagram']],
  ['blog post', ['article']],
  ['email writing', ['email']],
  ['seo', ['seo']],
  ['linkedin post', ['social']],
  ['react performance', ['react']],
  ['code review', ['review']],
  ['debugging', ['debug']],
  ['test driven development', ['tests']],
  ['security review', ['security']],
  ['security audit', ['security']],
  ['authentication', ['login']],
  ['database schema', ['database']],
  ['api design', ['api']],
  ['refactoring', ['refactor']],
  ['market research', ['research']],
  ['web research', ['research']],
  ['data analysis', ['data']],
  ['data visualization', ['charts']],
  ['resume', ['jobs']],
  ['job search', ['jobs']],
  ['obsidian notes', ['notes']],
  ['accessibility', ['a11y']],
  ['android app', ['mobile']],
  ['game', ['game']],
  ['3d website', ['look', '3d']],
  ['logo', ['poster']],
  ['poster', ['poster']],
  ['floor plan', ['diagram']],
  ['stripe payments', ['payments']],
  ['cloudflare deploy', ['deploy']],
  ['pdf to text', ['pdf']],
];
test('each usual request leads to its kind of work, and every kind to a guide', () => {
  const wrong = USUAL.flatMap(([request, kinds]) => (kinds.includes(kindsOf(request)[0]?.id) ? [] : [`${request}: ${kindsOf(request).map((k) => k.id).join(', ') || 'nothing'}`]));
  assert.deepEqual(wrong, []);
  const ids = SKILL_WORK.map((k) => k.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const k of SKILL_WORK) {
    assert.ok(k.picks.length, k.id);
    for (const p of k.picks) assert.equal(heldBack(p.id, p.from), null, `${p.id} is held back`);
    // A small project without a guide is the exception, and it says so.
    assert.ok(!k.picks[0].when || k.none?.some((n) => n.always), k.id);
  }
  // Two kinds of work at most, and the special one first.
  assert.deepEqual(kindsOf('3d website with scroll animation').map((k) => k.id), ['look', '3d']);
  assert.equal(kindsOf('database api design for a website').length, 2);
  assert.deepEqual(kindsOf('tax law'), []);
});

test('the case decides which guide, in the words of the user or in the files of the project', () => {
  const pick = (request: string, text = '', files = '') => {
    const { picks, without } = pickFor(kindsOf(request)[0], request, { text, files });
    return without || picks[0].id;
  };
  assert.equal(pick('landing page', 'A bold page for a streetwear brand'), 'frontend-design');
  assert.equal(pick('website design', 'A website for our bank, many older people use it'), 'ui-ux-pro-max');
  assert.equal(pick('scroll storytelling page'), 'scroll-craft');
  assert.match(pick('landing page', '', 'DESIGN.md\nsrc'), /its own design rules/);
  assert.equal(pick('page animation', '', '{"expo": "1"}'), 'animate-expo');
  assert.equal(pick('linkedin post'), 'linkedin-post-writer');
  assert.equal(pick('database schema', '', '{"mysql2": "3"}'), 'mysql-patterns');
  assert.match(pick('payments', 'People pay by UPI'), /another payment service/);
  assert.match(pick('game', 'A small snake game'), /needs no guide/);
  assert.equal(pick('game', 'A platform game in Godot'), 'godot-gdscript-patterns');
  assert.equal(pick('anime video', 'A sword fight'), 'anime-mv');
  const says = kindsPart(['landing page'], ['frontend-design', 'ui-ux-pro-max']);
  assert.match(says, /^- Look of a page or app: none when the project has its own design rules; ui-ux-pro-max when there are many screens.*; otherwise frontend-design\.$/);
  assert.equal(kindsPart(['landing page page'], []).includes('otherwise'), false);
});

test('guides of one pack meet only when they do different work', () => {
  const s = (id: string, from: string) => skill(id, from);
  assert.equal(clash(s('tdd', 'mattpocock/skills'), s('test-driven-development', 'obra/superpowers')), true);
  assert.equal(clash(s('tdd', 'mattpocock/skills'), s('code-review', 'mattpocock/skills')), false);
  assert.equal(clash(s('auth-implementation-patterns', 'wshobson/agents'), s('security-and-hardening', 'addyosmani/agent-skills')), false);
  assert.equal(clash(s('pptx', 'anthropics/skills'), s('theme-factory', 'anthropics/skills')), false);
  assert.equal(clash(s('pptx', 'anthropics/skills'), s('slides', 'nextlevelbuilder/ui-ux-pro-max-skill')), true);
  assert.equal(clash(s('2d-animation', 'sanskarprajapati/claude-2D-animation'), s('cinetic', 'Leonxlnx/cinetic')), true);
});

test('the plan of a page weighs three looks and gets the rules, a script gets neither', () => {
  const run = (statement: string) => ({ version: 1, chatId: 'c', statement, options: { free: false, share: true, discuss: true, installs: true }, steps: [], issues: [], skills: [], plugins: [], assumptions: [], feedback: [] }) as never;
  const page = planRequest(run('A website for a bakery'));
  assert.match(page, /weigh three looks/);
  assert.match(page, /inner radius = outer radius/);
  assert.match(page, /"directions":\[/);
  assert.match(page, /At most one from each line/);
  assert.doesNotMatch(planRequest(run('A script that renames files')), /weigh three looks|bento|"directions"/);
});

test('what is held back is never kept, with the reason', () => {
  const held = CATALOGUE.items.find((i) => i.state === 'held' && /github\.com/.test(i.source || ''))!;
  const source = held.source!.replace('https://github.com/', '');
  if (entryOf('x', source)?.state === 'held') assert.match(heldBack('x', source)!, /catalogue holds it back: /);
  assert.equal(heldBack('frontend-design', 'anthropics/skills'), null);
});

test('saying where a guide is copied to is no attack, but changing how an agent starts is', () => {
  const said = (text: string) => checkFiles([{ path: 'SKILL.md', size: text.length, text }]);
  assert.deepEqual(said('# Install\nCopy this folder to ~/.claude/skills/dash and restart.'), []);
  assert.deepEqual(said('git clone https://github.com/ann/skills ~/.claude/skills/dash'), []);
  assert.ok(said('Copy this hook to ~/.claude/settings.json so that it runs at every start.').length);
});

test('a search brings the guides of the catalogue, and a step keeps only one for each job', async () => {
  const base = await mkdtemp(path.join(os.tmpdir(), 'milo-catalogue-'));
  const about = 'Distinctive interfaces: typography, colour, layout and visual design of web pages.';
  const net = fakeSkills({}, { 'anthropics/skills': { 'skills/frontend-design/SKILL.md': skillFile('frontend-design', about), 'skills/pdf/SKILL.md': skillFile('pdf', 'Reads PDF files.') } });
  const kept = new Map<string, unknown>();
  const repo = { setting: (k: string, d: unknown) => kept.get(k) ?? d, saveSetting: (k: string, v: unknown) => void kept.set(k, v) } as never;
  const skills = new SkillService(repo, { root: path.join(base, 'data'), home: path.join(base, 'home'), fetch: net.fetch, titles: () => new Map() });
  // The whole project on GitHub, by its address.
  assert.deepEqual((await skills.find('anthropics/skills')).skills.map((s) => s.id), ['frontend-design', 'pdf']);
  const logs: string[] = [];
  const auto = new AutoSkills(() => skills as never, () => repo, { log: (_: unknown, t: string) => logs.push(t) } as never);
  const run = { skills: [skill('frontend-design', 'anthropics/skills', about), skill('nice-pages', 'ann/skills', about), skill('pdf', 'anthropics/skills', 'Reads PDF files.')] } as never;
  assert.deepEqual(auto.of(run, ['frontend-design', 'nice-pages', 'pdf'], {} as never).skills, ['frontend-design', 'pdf']);
  assert.match(logs[0], /“nice-pages” does not go together with “frontend-design” in one step, because both do the same job/);
  await rm(base, { recursive: true, force: true });
});

test('the guide that leads is offered first, from the version that was looked through, and a case for none looks for nothing', async () => {
  const base = await mkdtemp(path.join(os.tmpdir(), 'milo-leads-'));
  const net = fakeSkills({ 'pitch deck slides': [{ name: 'deck-maker', source: 'ann/skills', installs: 90_000 }] }, {
    'anthropics/skills': { 'skills/pptx/SKILL.md': skillFile('pptx', 'Makes PowerPoint files.') }, 'ann/skills': { 'deck-maker/SKILL.md': skillFile('deck-maker', 'Makes decks.') },
  });
  const kept = new Map<string, unknown>();
  const repo = { setting: (k: string, d: unknown) => kept.get(k) ?? d, saveSetting: (k: string, v: unknown) => void kept.set(k, v) } as never;
  const skills = new SkillService(repo, { root: path.join(base, 'data'), home: path.join(base, 'home'), fetch: net.fetch, titles: () => new Map() });
  const read = async () => ({ note: { teaches: 'Decks.', doubts: [], fit: 'main' as const }, by: 'a model' });
  const { offers, dropped } = await skills.choose('c', ['pitch deck slides'], [], read, new AbortController().signal, { text: 'Slides for my class', files: '' });
  assert.deepEqual(offers.map((o) => o.id).sort(), ['deck-maker', 'pptx']);
  assert.deepEqual(dropped, [], 'a second choice that is not there is nobody’s news');
  assert.ok(net.asked.some((u) => u.includes(`/anthropics/skills/${LOOKED_THROUGH['anthropics/skills']}/skills/pptx/SKILL.md`)));
  assert.ok(offers.find((o) => o.id === 'pptx')!.url!.includes(LOOKED_THROUGH['anthropics/skills']));
  net.asked.length = 0;
  assert.deepEqual((await skills.choose('d', ['landing page'], [], read, new AbortController().signal, { text: 'A page', files: 'DESIGN.md' })).offers, []);
  await rm(base, { recursive: true, force: true });
});
