import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { coverage, judgeSources, partsOf, ranges } from '../../src/main/autoSources';
import type { AutoRun } from '../../src/shared/auto';
import { autoFixture, json, step } from '../support/autoFixture';

/** An invented catalogue. As in real ones, names, rooms and hours come back on many pages. */
const NAMES = ['Mira Holt', 'Jonas Reed', 'Lena Park', 'Omar Quist', 'Tara Voss', 'Ivo Lund', 'Nia Bloom', 'Karl Penn', 'Suri Dale', 'Emil Frost', 'Ada Winter'];
const DAYS = ['M W F', 'T Th S', 'M F', 'T Th', 'W S'];
const row = (page: number, n: number) => ({ code: `ZZ F${100 + ((page * 7 + n) % 60)}`, section: `L${(n % 3) + 1}`, teacher: NAMES[(page * 5 + n * 3) % 11], room: `R10${(page * 3 + n) % 9}`, days: DAYS[(page + n * 2) % 5], hour: ((page * 2 + n) % 9) + 1 });
const pageRows = (page: number) => Array.from({ length: 12 }, (_, n) => row(page, n));
const PAGES = 12;
const text = Array.from({ length: PAGES }, (_, i) => `--- Page ${i + 1} of ${PAGES} ---\nCourse Section Teacher Room Days Hour, Invented College\n${pageRows(i + 1).map((r) => `| ${r.code} | ${r.section} ${r.teacher.toUpperCase()} | ${r.room} | ${r.days} | ${r.hour} |`).join('\n')}`).join('\n\n');
const all = Array.from({ length: PAGES }, (_, i) => i + 1);
const data = (pages: number | number[]) => `const rows = ${JSON.stringify((typeof pages === 'number' ? all.slice(0, pages) : pages).flatMap(pageRows))};\n`;

test('Milo measures which pages of a document are in the product', () => {
  assert.equal(partsOf(text).length, PAGES);
  assert.deepEqual(coverage(text, data(PAGES)), { parts: PAGES, missing: [], unsure: [] });
  const some = coverage(text, data(3))!;
  assert.equal(ranges(some.missing), 'Page 4 to 12');
  assert.equal(ranges(['Page 1', 'Page 2', 'Page 5', 'Sheet: Prices']), 'Page 1 to 2, Page 5, Sheet: Prices');
  // Every single page is noticed, although its names, rooms and hours are all still there.
  for (const gone of all) {
    const c = coverage(text, data(all.filter((p) => p !== gone)))!;
    assert.deepEqual([...c.missing, ...c.unsure], [`Page ${gone}`]);
  }
  // Half of every page, and data in another form: not said to be missing, and never said to be complete.
  const half = `const rows = ${JSON.stringify(all.flatMap((p) => pageRows(p).slice(0, 6)))};`;
  assert.ok(coverage(text, half)!.unsure.length + coverage(text, half)!.missing.length >= PAGES - 2);
  const columns = JSON.stringify({ codes: all.flatMap((p) => pageRows(p).map((r) => r.code)), teachers: all.flatMap((p) => pageRows(p).map((r) => r.teacher)), rooms: all.flatMap((p) => pageRows(p).map((r) => r.room)) });
  assert.equal(coverage(text, columns)!.unsure.length, PAGES);
  assert.equal(coverage(text, 'nothing of it')!.missing.length, PAGES);
  assert.equal(coverage('Hello there', 'x'), null);
});

test('rows printed twice, names with a stored line break and empty sheets are measured right', () => {
  const page = (n: number, rows: string[]) => `--- Page ${n} of 4 ---\n${rows.join('\n')}`;
  const line = (r: ReturnType<typeof row>) => `${r.code} ${r.section} ${r.teacher} ${r.room} ${r.days} ${r.hour}`;
  // Pages 2 and 4 hold the same rows, as catalogues with shared classes do.
  const pages = [pageRows(1), pageRows(4), pageRows(8), pageRows(4)];
  const source = pages.map((p, i) => page(i + 1, p.map(line))).join('\n\n');
  const kept = (list: typeof pages) => `const rows = ${JSON.stringify(list.flat().map((r) => ({ ...r, teacher: r.teacher.replace(' ', '\n') })))};`;
  assert.deepEqual(coverage(source, kept(pages)), { parts: 4, missing: [], unsure: [] });
  const lost = coverage(source, kept(pages.slice(0, 3)))!;
  // Which of the two is gone cannot be told, so both are named.
  assert.deepEqual(lost, { parts: 4, missing: [], unsure: ['Page 2', 'Page 4'] });
  const sheet = `## Sheet: Marks\n\n${pageRows(2).map(line).join('\n')}\n\n## Sheet: Notes\n\n(empty)`;
  assert.deepEqual(coverage(sheet, JSON.stringify(pageRows(2))), { parts: 2, missing: [], unsure: [] });
});

test('what an agent only believes does not count as checked', () => {
  const run = { references: [{ name: 'list.pdf', path: 'references/list.pdf', kind: 'pdf', text: 'references/list.pdf.md' }], sourceUse: { 'references/list.pdf': 'all' } } as unknown as AutoRun;
  const good = { 'references/list.pdf': { parts: 12, missing: [], unsure: [] } };
  const lost = { 'references/list.pdf': { parts: 12, missing: ['Page 4', 'Page 5'], unsure: [] } };
  const said = (complete: boolean | null, found = '72 of 72 entries', missing: string[] = []) => [{ file: 'references/list.pdf', use: 'all' as const, complete, found, missing }];
  const state = (...a: Parameters<typeof judgeSources>) => judgeSources(...a).sources[0]?.state;
  assert.equal(state(run, good, said(true), false), 'whole');
  assert.equal(state(run, good, [], false), 'whole');
  assert.equal(state(run, { 'references/list.pdf': { parts: 12, missing: [], unsure: ['Page 3'] } }, [], false), 'unchecked');
  assert.equal(state(run, {}, [], false), 'unchecked');
  assert.equal(state(run, {}, said(true, ''), false), 'unchecked');
  assert.equal(state(run, {}, said(null), false), 'unchecked');
  assert.match(judgeSources(run, good, said(false, '70 of 72', ['two rows of page 9']), false).issues[0], /two rows of page 9/);
  // Measured pages that are missing go back once, whatever the tester says.
  assert.match(judgeSources(run, lost, said(true), false).issues[0], /Page 4 to 5/);
  assert.equal(state(run, lost, said(true), true), 'unchecked');
  assert.equal(state(run, lost, [], true), 'missing');
  assert.deepEqual(judgeSources({ ...run, sourceUse: { 'references/list.pdf': 'guide' } }, lost, [], false), { sources: [], issues: [] });
});

/** A project from a document. `pages`: how many of them each try of the builder takes over. */
async function project(pages: number[], tester: (n: number) => object, keepText = true) {
  let built = 0;
  let tested = 0;
  const f = await autoFixture(async (turn) => {
    if (/# Now: (plan|change)/.test(turn.text))
      return json({ summary: 'The catalogue as a page.', features: ['Search every course'], acceptance: ['All 144 rows are there'], sources: [{ file: 'references/list.pdf', use: 'all' }], howToRun: 'Open index.html.', steps: [{ ...step('Catalogue'), checks: [{ type: 'file', path: 'data.js' }] }], prompt: 'Take over the catalogue.' });
    if (/# Now: judge/.test(turn.text)) return json({ verdict: 'accept', reason: 'Good.' });
    if (turn.role === 'tester') return json({ works: true, summary: 'I used it.', checked: ['All 144 rows are there: yes'], ...tester(++tested) });
    if (turn.role === 'worker') {
      await writeFile(path.join(f.folder, 'data.js'), data(pages[Math.min(built++, pages.length - 1)]));
      return 'Done.';
    }
    return json({ verdict: 'good', reason: 'Fine.' });
  }, null, { attachments: {
    read: async () => text,
    sentWith: () => {},
    copyInto: async (_c: string, _i: string[], root: string) => {
      await mkdir(path.join(root, 'references'));
      await writeFile(path.join(root, 'references', 'list.pdf'), 'pdf');
      if (keepText) await writeFile(path.join(root, 'references', 'list.pdf.md'), text);
      return { files: [{ name: 'list.pdf', path: 'references/list.pdf', kind: 'pdf', ...(keepText ? { text: 'references/list.pdf.md' } : {}) }], refs: [] };
    },
  } });
  const given = await f.auto.attach(f.chatId, ['a']);
  f.auto.start(f.chatId, 'Make a page of this catalogue.', { installs: false }, given);
  return f;
}
const counted = { sources: [{ file: 'references/list.pdf', use: 'all', complete: true, found: '144 rows in both', missing: [] }] };

test('pages that are missing are repaired before a project is ready, and the summary says what was checked', async () => {
  const f = await project([3, PAGES], () => ({ ...counted, next: ['A list by department'] }));
  try {
    const run = await f.until('finished', 'needs-you');
    assert.equal(run.status, 'finished');
    assert.equal(run.finalRounds, 2);
    assert.match(f.turns.filter((t) => /# Now: plan what is left/.test(t.text))[0].text, /Missing: Page 4 to 12/);
    assert.match(f.turns.find((t) => t.role === 'tester')!.text, /hardly any of the rows[^\n]*Page 4 to 12/);
    assert.match(f.turns.find((t) => t.role === 'worker')!.text, /EVERYTHING in it belongs in the product/);
    assert.deepEqual([run.recap!.title, run.recap!.complete, run.recap!.ideas], ['Ready to try', true, ['A list by department']]);
    assert.match(f.said().at(-1)!, /^\*\*The prototype is ready[\s\S]*all 12 pages: 144 rows in both[\s\S]*Could come next/);
    assert.match(run.recap!.full, /Checked by Milo/);
    assert.doesNotMatch(f.said().at(-1)!, /Checked by Milo/);
  } finally {
    await f.close();
  }
});

test('a project whose document stays incomplete is not called ready', async () => {
  const f = await project([3], () => ({}));
  try {
    const run = await f.until('finished', 'needs-you');
    assert.deepEqual([run.recap!.title, run.recap!.complete], ['Built, but parts are missing', false]);
    assert.match(f.said().at(-1)!, /^\*\*Built, but parts are missing\.\*\*[^\n]*\n\n\*\*Not everything in list\.pdf/);
    assert.deepEqual(run.recap!.open, [{ text: 'Add what is missing from list.pdf', kind: 'problem' }]);
    assert.doesNotMatch(f.said().at(-1)!, /Known problems/);
    // Ticked in the summary: the work starts at once, without a talk about it.
    const before = f.turns.length;
    f.auto.say(f.chatId, 'Please do this:\n- Add what is missing from list.pdf');
    assert.equal(f.run().status, 'working');
    await f.until('finished', 'needs-you');
    assert.match(f.turns[before].text, /# Now: plan[\s\S]*|Add what is missing/);
    assert.ok(f.turns.slice(before).every((t) => !/# Now: answer the user/.test(t.text)));
  } finally {
    await f.close();
  }
});

test('a document from an older project is read now, and the tester is asked again when it left it out', async () => {
  const f = await project([PAGES], (n) => (n === 1 ? {} : counted), false);
  try {
    const run = await f.until('finished', 'needs-you');
    assert.equal(run.references![0].text, 'references/list.pdf.md');
    assert.equal(await readFile(path.join(f.folder, 'references', 'list.pdf.md'), 'utf8'), text);
    assert.match(f.turns.filter((t) => /that was not a full test yet/.test(t.text))[0].text, /references\/list\.pdf/);
    assert.equal(run.sources![0].state, 'whole');
  } finally {
    await f.close();
  }
});
