import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import * as pages from '../../src/main/vault/topicPages';
import { partsIn } from '../../src/main/vault/vaultWriter';

const note = (rel: string) => readFileSync(path.join(import.meta.dirname, '../support/topicVault', rel), 'utf8').replace(/\r\n/g, '\n');
const part = (rel: string) => {
  const got = partsIn(note(rel))!;
  assert.ok(got.whole, `${rel}: its count and hash fit`);
  return got.mine;
};
const HULL = 'Topics/Wooden boats/Hull and varnish.md';
const ALL = ['Start here.md', 'Diary/2031-03.md', 'Projects/The Marigold.md', 'Topics/Wooden boats/Wooden boats.md', HULL];
/** Every line of the page before is still there, in the same order. */
const kept = (before: string, after: string, but: string[] = []) => {
  const now = after.split('\n');
  let at = 0;
  for (const line of before.split('\n')) {
    if (!line.trim() || but.includes(line)) continue;
    const found = now.indexOf(line, at);
    assert.ok(found >= 0, `lost or moved: ${line}`);
    at = found + 1;
  }
};
const passage = (date: string, heading = 'A second look at the brush'): pages.Passage => ({ heading, date, day: `[[Diary/2031-03#x|${{ '2031-03-04': 'Tuesday, 4 March 2031', '2031-03-07': 'Friday, 7 March 2031', '2031-02-01': 'Saturday, 1 February 2031' }[date]}]]`, text: 'I bought a new brush.\n\n### What I chose\n\nA soft one.', open: ['Clean the brush', 'Buy two more sheets of 240 grit paper.'], links: [{ group: 'Repos', name: 'Brushes', url: 'https://example.com/brushes' }, { group: 'Pull requests and issues', name: 'Oar rack', url: 'https://github.com/example/marigold/pull/7', state: 'closed' }], points: [] });

test('pages of the import are taken apart and put together without a change', () => {
  for (const rel of ALL) assert.equal(pages.together(pages.pieces(part(rel))), part(rel));
  const odd = '# A\ntext under it\n\n\n\n```js\n\n# no heading\n\n```\n> box\n>\n> more\n\n````\n```\n````\n## B\n### C';
  assert.equal(pages.together(pages.pieces(odd)), odd);
});

test('a passage goes where its day belongs, with open points and links once, and every old line stays', () => {
  const before = part(HULL);
  const late = pages.addPassage(before, passage('2031-03-07'));
  kept(before, late.part, ['> - [Oar rack for the Marigold](https://github.com/example/marigold/pull/7), merged']);
  const order = (p: string) => pages.passagesOf(p).map((x) => x.name);
  assert.deepEqual(order(late.part), ['Sanding the hull of the Marigold', 'Three thin coats of varnish', 'A second look at the brush']);
  assert.deepEqual(order(pages.addPassage(before, passage('2031-03-04')).part), ['Sanding the hull of the Marigold', 'A second look at the brush', 'Three thin coats of varnish']);
  assert.equal(order(pages.addPassage(before, passage('2031-02-01')).part)[0], 'A second look at the brush');
  assert.match(late.part, /### What I chose 2\n/, 'a small heading that is there already gets a number');
  assert.equal(late.part.match(/Buy two more sheets/g)!.length, 1);
  assert.match(late.part, /on a dry day\.\n> - \[ \] Clean the brush\n\n> \[!quote\] Links/);
  assert.match(late.part, /pull\/7\), closed\n>\n> \*\*Repos\*\*\n> - \[Brushes\]\(https:\/\/example\.com\/brushes\)\n>\n> \*\*Docs and tools\*\*/);
  assert.equal(pages.addPassage(before, passage('2031-03-07', 'Three thin coats of varnish')).name, 'Three thin coats of varnish 2');
});

test('a passage gets new words only when nobody changed it, and a tick elsewhere does not matter', () => {
  const first = pages.addPassage(part(HULL), passage('2031-03-07'));
  const next = { ...passage('2031-03-07', 'Another name'), text: 'I sent the brush back.' };
  const ticked = first.part.replace('- [ ] Varnish the right side', '- [x] Varnish the right side');
  const again = pages.renewPassage(ticked, first.name, first.text, next)!;
  assert.equal(again.name, first.name, 'links go by the heading');
  assert.match(again.part, /I sent the brush back\./);
  assert.ok(!again.part.includes('I bought a new brush'));
  assert.match(again.part, /- \[x\] Varnish the right side/);
  assert.equal(pages.renewPassage(first.part.replace('I bought a new', 'I got a new'), first.name, first.text, next), null);
});

test('a subject of the import keeps its words and gets the day, and a new one stands before the passages', () => {
  const before = part(HULL);
  const day = '[[Diary/2031-03#Friday, 7 March 2031|7 Mar 2031]]';
  const old = pages.addSubject(before, 'why varnish wrinkles', 'Other words.', null, day);
  kept(before, old.part, ['1 passage: [[Diary/2031-03#Wednesday, 5 March 2031|5 Mar 2031]]']);
  assert.match(old.part, /\n2 passages: \[\[Diary\/2031-03#Wednesday, 5 March 2031\|5 Mar 2031\]\] · \[\[Diary\/2031-03#Friday/);
  assert.ok(!old.part.includes('Other words'));
  assert.equal(pages.addSubject(old.part, 'Why varnish wrinkles', null, null, day).part, old.part, 'a day counts once');
  const fresh = pages.addSubject(before, 'Brushes', 'Soft hair holds more.', null, day);
  kept(before, fresh.part);
  assert.ok(fresh.part.indexOf('### Brushes') < fresh.part.indexOf('## Sanding the hull') && fresh.part.indexOf('### Brushes') > fresh.part.indexOf('### Why varnish'));
  const again = pages.addSubject(fresh.part, 'Brushes', 'Soft hair holds more paint.', fresh.text, day);
  assert.match(again.part, /holds more paint\.\n\n1 passage: /);
});

test('a day joins the month in its place, and its own words are renewed', () => {
  const before = part('Diary/2031-03.md');
  const day = (text: string, more: Partial<pages.DayText> = {}): pages.DayText => ({ passages: [{ id: 'a#b', heading: 'The brush', text }], points: ['I have a brush.'], open: ['Clean the brush'], mine: ['[[Projects/The Marigold|The Marigold]]'], waits: '', ...more });
  const first = pages.setDay(before, '2031-03-07', day('I bought a brush.\n\nMore: [[x|y]]', { waits: '> [!quote] Not written yet\n> Soup' }), null);
  kept(before, first);
  assert.deepEqual(pages.daysOf(first), ['2031-03-04', '2031-03-05', '2031-03-07']);
  const second = pages.setDay(first, '2031-03-07', day('I sent it back.\n\nMore: [[x|y]]', { points: ['The brush went back.'] }), day('I bought a brush.\n\nMore: [[x|y]]', { waits: '> [!quote] Not written yet\n> Soup' }));
  assert.ok(!second.includes('I bought a brush') && !second.includes('Not written yet') && !second.includes('I have a brush.'));
  assert.match(second, /## Friday, 7 March 2031\n\n> \[!example\] In short\n> - The brush went back\.\n\n### The brush\n\nI sent it back\.\n\nMore: \[\[x\|y\]\]\n\n> \[!quote\] Still open\n> - \[ \] Clean the brush\n\nProjects and subjects: \[\[Projects\/The Marigold\|The Marigold\]\]$/);
  const same = pages.setDay(before, '2031-03-05', day('I bought a brush.'), null);
  kept(before, same, ['Projects and subjects: [[Projects/The Marigold|The Marigold]] · [[Topics/Wooden boats/Hull and varnish#Why varnish wrinkles|Why varnish wrinkles]]']);
  assert.equal(same.match(/Projects and subjects:/g)!.length, 2);
  const linked = pages.setMonthLinks(before, '[[Diary/2031-02|February 2031]]', null);
  assert.match(linked, /^← \[\[Diary\/2031-02\|February 2031\]\]\n\n# March 2031/);
  assert.match(pages.setMonthLinks(linked, '[[Diary/2031-02|February 2031]]', '[[Diary/2031-04|April 2031]]'), /^← \[\[Diary\/2031-02\|February 2031\]\] · \[\[Diary\/2031-04\|April 2031\]\] →\n\n# March/);
});

const project = (date: string, more: Partial<pages.ProjectText> = {}): pages.ProjectText => ({ state: 'Both sides are finished.', points: ['The boat is dry.'], topics: ['[[Topics/Wooden boats/Hull and varnish|Hull and varnish]]'], todo: ['Paint the name'], chart: '', day: { date, text: 'I varnished the right side.', more: ['[[x#y|y]]'], whole: '[[Diary/2031-03#z|7 Mar 2031]]' }, links: [], pages: [], ...more });
test('a project page says how things stand now, and the words of the import about then are kept', () => {
  const before = part('Projects/The Marigold.md');
  assert.deepEqual(pages.projectNow(before, null), { state: 'The left side is finished.\n\n- My rowing boat gets a new coat and new oars.', todo: ['Varnish the right side.'], passages: 4 });
  const one = pages.setProject(before, null, project('2031-03-07'), null);
  assert.match(one.part, /^> \[!example\] In short\n> Both sides are finished\./);
  assert.match(one.part, /How it stood then:\n\nThe left side is finished\.\n\n- My rowing boat gets a new coat and new oars\.\n\nMore: /);
  assert.match(one.part, /- \[ \] Varnish the right side\.\n> - \[ \] Paint the name/, 'open points that are not Milo’s stay');
  assert.match(one.part, /## Friday, 7 March 2031\n\nI varnished the right side\.\n\nMore: \[\[x#y\|y\]\]\n\nThe whole day: \[\[Diary\/2031-03#z\|7 Mar 2031\]\]\n\n> \[!quote\] Links/);
  kept(before.split('\n').slice(before.split('\n').findIndex((l) => l.startsWith('Main topics'))).join('\n'), one.part);
  const two = pages.setProject(one.part, null, project('2031-03-07', { state: 'The name is on it.', todo: [], day: { ...project('2031-03-07').day, text: 'I painted the name too.' } }), one.was);
  assert.equal(two.part.match(/How it stood then/g)!.length, 1);
  assert.ok(!two.part.includes('Paint the name') && !two.part.includes('I varnished the right side') && two.part.includes('I painted the name too.'));
});

test('a small project on a topic’s page grows and gets its own page, and its heading stays for old links', () => {
  const before = part('Topics/Wooden boats/Wooden boats.md');
  const one = pages.setProject(before, 'Paper lantern', project('2031-03-07'), null);
  kept(before, one.part, ['> - I planned a small paper lantern for the boat shed.', '> Only planned so far.']);
  assert.match(one.part, /#### Friday, 7 March 2031\n\nI varnished/);
  const fresh = pages.addSmallProject(one.part, 'Boat shed');
  const two = pages.setProject(fresh.part, 'Boat shed', project('2031-03-07'), null);
  assert.ok(two.part.indexOf('### Boat shed') > two.part.indexOf('### Paper lantern') && two.part.lastIndexOf('#### Friday') > two.part.indexOf('### Boat shed'));
  const taken = pages.takeProject(two.part, 'Paper lantern', '[[Projects/Paper lantern|Paper lantern]]')!;
  assert.match(taken.part, /### Paper lantern\n\nIt has its own page now: \[\[Projects\/Paper lantern\|Paper lantern\]\]\n\n### Boat shed/);
  assert.match(taken.text, /^> \[!example\] In short[\s\S]*\n## Tuesday, 4 March 2031\n[\s\S]*\n## Friday, 7 March 2031\n/);
});

test('counts, lists and the first page follow', () => {
  const hub = pages.setHub(part('Topics/Wooden boats/Wooden boats.md'), [{ link: '[[Topics/Wooden boats/Hull and varnish|Hull and varnish]]', span: { count: 3, from: '2031-03-04', to: '2031-03-07' } }, { link: '[[Topics/Wooden boats/Sails|Sails]]', span: { count: 1, from: '2031-03-07', to: '2031-03-07' } }], ['[[Projects/The Marigold|The Marigold]]']);
  assert.match(hub, /> - 4 entries in 2 pages, 4 Mar 2031 to 7 Mar 2031\./);
  assert.match(hub, /Hull and varnish\]\]: 3 entries, 4 Mar 2031 to 7 Mar 2031\n- \[\[Topics\/Wooden boats\/Oars and rowing.*\n- \[\[Topics\/Wooden boats\/Sails\|Sails\]\]: 1 entry, 7 Mar 2031\n/);
  const start = pages.setStart(part('Start here.md'), { topics: 2, days: 3, projects: 1 }, [{ link: '[[Topics/Cooking/Cooking|Cooking]]', subtopics: ['Bread'] }], [{ year: '2031', month: '2031-02', link: '[[Diary/2031-02|February]]' }, { year: '2032', month: '2032-01', link: '[[Diary/2032-01|January]]' }], [{ link: '[[Projects/The Marigold|The Marigold]]', count: 5, last: '2031-03-07' }]);
  assert.match(start, /sorted into 2 topics\. Every passage/);
  assert.match(start, /My short diary has 3 days, one page/);
  assert.match(start, /- \*\*2032:\*\* \[\[Diary\/2032-01\|January\]\]\n- \*\*2031:\*\* \[\[Diary\/2031-02\|February\]\] · \[\[Diary\/2031-03\|March\]\]/);
  assert.match(start, /The Marigold\]\]: 5 passages, last on 7 Mar 2031$/);
  const empty = pages.setStart(pages.newStart(), { topics: 1, days: 1, projects: 0 }, [{ link: '[[a|A]]', subtopics: ['b'] }], [{ year: '2031', month: '2031-02', link: '[[Diary/2031-02|February]]' }], []);
  assert.equal(empty, '> [!example] In short\n> - My notes are sorted into 1 topic. Every passage stands there in full.\n> - My short diary has 1 day, one page for each month.\n\n## Topics\n\n- [[a|A]]: b\n\n## Diary\n\n- **2031:** [[Diary/2031-02|February]]');
});
