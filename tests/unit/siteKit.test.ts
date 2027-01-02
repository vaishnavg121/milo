import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { isWebsite, oneHand, kitGuide, kitOffer, putKit, readKit, SITE_FONTS, kitNote, twoScenes } from '../../src/main/siteKit';

const SOURCE = path.resolve('resources/sitekit');

test('a website is told from a tool', () => {
  for (const yes of ['A website for a bakery', 'Build me a landing page for my lamp', 'my portfolio', 'A page about the festival in June', 'an event page']) assert.ok(isWebsite(yes), yes);
  for (const no of ['A dashboard for sales', 'A script that renames files', 'A web app to track habits', 'An admin site for orders, a dashboard']) assert.ok(!isWebsite(no), no);
});

test('only fonts that there are, and only a folder inside the project', () => {
  assert.deepEqual(readKit({ scene: true, fonts: ['Archivo', 'comic-sans', 'hanken grotesk'], at: './public/kit/' }), { scene: true, fonts: ['archivo', 'hanken-grotesk'], at: 'public/kit' });
  for (const at of ['../kit', 'C:\\kit', '/kit', 'a/../../kit', 'src']) assert.equal(readKit({ scene: true, at })!.at, 'kit', at);
  assert.equal(readKit({ scene: false, fonts: ['nothing'] }), null);
  assert.equal(readKit(null), null);
});

test('every font has its files and its licence', () => {
  for (const f of SITE_FONTS) {
    for (const style of f.italic ? ['normal', 'italic'] : ['normal']) assert.equal(readFileSync(path.join(SOURCE, 'fonts', `${f.id}-${style}.woff2`)).subarray(0, 4).toString(), 'wOF2', f.id);
    assert.match(readFileSync(path.join(SOURCE, 'fonts', `${f.id}.txt`), 'utf8'), /SIL Open Font License/i);
    assert.ok(kitOffer().includes(f.id));
  }
  assert.equal(readdirSync(path.join(SOURCE, 'fonts')).filter((f) => f.endsWith('.txt')).length, SITE_FONTS.length);
});

test('the parts go into the project, and nothing of the user’s is overwritten', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'milo-kit-'));
  try {
    const files = await putKit(root, SOURCE, { scene: true, fonts: ['archivo', 'newsreader'], at: 'public/kit' });
    for (const f of files) assert.ok(existsSync(path.join(root, f)), f);
    const css = readFileSync(path.join(root, 'public/kit/fonts.css'), 'utf8');
    for (const [, url] of css.matchAll(/url\((.*?)\)/g)) assert.ok(existsSync(path.join(root, 'public/kit', url)), url);
    assert.match(css, /font-stretch: 62% 125%/);
    assert.match(readFileSync(path.join(root, 'public/kit/fonts/LICENSES.txt'), 'utf8'), /Newsreader/);
    const other = path.join(root, 'other');
    await putKit(root, SOURCE, { scene: true, fonts: [], at: 'kit' });
    writeFileSync(other, 'a file');
    await assert.rejects(putKit(root, SOURCE, { scene: true, fonts: [], at: 'other/kit' }), /not a folder/);
    assert.equal(readFileSync(other, 'utf8'), 'a file');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a builder hears only about what is there', () => {
  const both = kitGuide({ scene: true, fonts: ['archivo'], at: 'public/kit' });
  assert.match(both, /href="kit\/site3d\.css"/);
  assert.match(both, /kit\/fonts\.css.*Archivo/);
  assert.doesNotMatch(both, /KIT\b|Newsreader/);
  assert.doesNotMatch(kitGuide({ scene: false, fonts: ['gloock'], at: 'kit' }), /site3d/);
});

test('nobody builds a second scene beside Milo’s, and whoever judges knows whose it is', () => {
  const step = (prompt: string, files = ['index.html']) => ({ title: 'The page', goal: 'It stands', prompt, files });
  const kit = { scene: true };
  assert.match(twoScenes({ kit, steps: [step('Load kit/three/three.min.js and animate it.')] }), /Choose one/);
  assert.match(twoScenes({ kit, steps: [step('Build it', ['index.html', 'kit/three/ScrollTrigger.min.js'])] }), /Choose one/);
  assert.match(twoScenes({ kit, steps: [], prompt: 'Use GSAP for the camera.' }), /Choose one/);
  assert.equal(twoScenes({ kit, steps: [step('Write no three.js of your own. Build the page with site3d.')] }), '');
  assert.equal(twoScenes({ kit: { scene: false }, steps: [step('Use three.js')] }), '');
  assert.equal(twoScenes({ steps: [step('Use three.js')] }), '');
  assert.match(twoScenes({ kit: { scene: false }, steps: [step('Use three.js')] }, true), /page without any 3D[^]*index\.html, style\.css and scene\.js together/);
  assert.match(kitNote({ scene: true, fonts: ['fraunces'], at: 'kit' }), /Milo itself put the folder "kit"/);
  assert.doesNotMatch(kitNote({ scene: false, fonts: ['fraunces'], at: 'kit' }), /site3d/);
  assert.equal(kitNote(undefined), '');
});

test('the page and its scene are one step, and the rest of the plan stays', () => {
  const step = (title: string, files: string[], after: number[]) => ({ title, goal: `Make ${title}.`, files, after, difficulty: 'easy' as const, checks: [{ type: 'file' as const, path: files[0] }] });
  const plan = { prompt: 'Make the words.', prompts: { 2: 'Make the page.\n```html\n<p>\n```', 4: 'Make the form.' }, steps: [step('words', ['words.js'], []), step('page', ['index.html', 'style.css', 'kit/fonts/a.woff2'], []), step('scene', ['kit/scene.js'], [1, 2]), step('form', ['form.js'], [2]), step('end', ['style.css'], [3, 4])] };
  assert.ok(oneHand(plan));
  assert.deepEqual(plan.steps.map((s) => s.title), ['words', 'The page with its scene', 'form', 'end']);
  assert.deepEqual(plan.steps.map((s) => s.after), [[], [1], [2], [2, 3]]);
  assert.deepEqual(plan.steps[1].files, ['index.html', 'style.css', 'scene.js']);
  assert.equal(plan.prompt, 'Make the words.');
  assert.deepEqual(Object.keys(plan.prompts), ['2', '3']);
  assert.match((plan.prompts as Record<string, string>)['2'], /^Make the page, its styles[^]*Make scene\.[^]*no longer holds:\nMake the page\.\n\(a draft/);
  assert.deepEqual(plan.steps[1].checks, [{ type: 'file', path: 'index.html' }, { type: 'file', path: 'scene.js' }]);
  assert.equal((plan.prompts as Record<string, string>)['3'], 'Make the form.');
  assert.ok(!oneHand(plan));
});
