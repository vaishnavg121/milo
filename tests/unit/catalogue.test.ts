// What was looked through by hand: Milo finds it by itself, never pairs two for the same job, and leaves alone what is held back.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { AutoSkills } from '../../src/main/autoSkills';
import { CATALOGUE, clash, entryOf, fitting, heldBack, jobOf, librariesPart, namedIn } from '../../src/main/catalogue';
import { planRequest } from '../../src/main/autoPrompts';
import { checkFiles } from '../../src/main/skillCheck';
import { SkillService } from '../../src/main/skillService';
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
  assert.equal(fitting('web design')[0].name, 'frontend-design');
  assert.equal(fitting('motion design')[0].job, 'look');
  assert.deepEqual(fitting('tax law'), []);
  assert.ok(namedIn('Build it with GSAP library and Lucide icons').some((i) => i.name === 'Lucide icons'));
  assert.deepEqual(namedIn('A page about motion and harness racing for travel agents'), []);
  assert.match(librariesPart(), /At most one from each line/);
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
