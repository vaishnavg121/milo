import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { castOf, INK_PLACES, plan, POWERS, SHOTS, type ShotsLayout } from '../../src/main/video/ink';
import { INK_LAYOUT, kindOf, LAYOUTS, layoutSchema, OWN, pageOf, PEOPLE, thingsOf } from '../../src/main/video/layouts';
import { layoutRequest, scriptRequest } from '../../src/main/video/maker';
import { isDeep } from '../../src/shared/videos';

const of = (shots: object[], title = '') => layoutSchema.parse({ scene: { layout: 'shots', title, shots } }).scene as ShotsLayout;
const said = 'One girl guards the last lantern. Tonight the dark comes, and she draws her sword to stop it.'.split(' ').map((text, i) => ({ text, from: 0.3 + i * 0.4 }));

test('a shot begins at its word, one that would stand too long is cut once more, and the sounds belong to what is seen', () => {
  const l = of([{ shot: 'eyes', who: 'shino' }, { shot: 'strike', power: 'fire', on: 'sword' }]);
  const page = pageOf(l, 'tall', 9, said, 'night', () => null);
  const { shots } = page.ink!;
  const strike = shots.find((s) => s.shot === 'strike')!;
  assert.ok(Math.abs(strike.at - said.find((w) => w.text === 'sword')!.from) < 0.5, `the blow falls at ${strike.at}`);
  assert.equal(strike.who, 'shino', 'the same person goes on');
  assert.ok(strike.sword && strike.power === 'fire');
  assert.equal(shots[0].at, 0);
  for (const [i, s] of shots.entries()) assert.ok((shots[i + 1]?.at ?? 9) - s.at <= 3.5, `${s.shot} stands from ${s.at} to ${shots[i + 1]?.at}`);
  assert.ok(new Set(shots.map((s) => `${s.shot} ${s.v}`)).size === shots.length, 'no view comes twice');
  assert.ok(page.sounds.some((c) => c.cue === 'thud' && c.at > strike.at && c.at < strike.at + 1));
  assert.ok(page.sounds.length <= 7 && page.sounds.every((c) => c.at < 9));
});

test('words that come too soon, too late or not at all never make a shot that only flashes', () => {
  const l = of([{ shot: 'stand', who: 'vivi', place: 'snow' }, { shot: 'back', on: 'One' }, { shot: 'portrait', on: 'nothing like this' }, { shot: 'run', on: 'it.' }]);
  for (const seconds of [2, 4, 7.5, 14]) {
    const { shots } = pageOf(l, 'wide', seconds, said, 'night', () => null).ink!;
    shots.forEach((s, i) => assert.ok((shots[i + 1]?.at ?? seconds) - s.at >= 0.85, `${seconds} s: ${JSON.stringify(shots.map((x) => x.at))}`));
    assert.ok(shots.every((s) => s.place === 'snow'), 'the place stays until another one is named');
  }
});

test('what a free model leaves out or gets wrong is filled in, and a thing is drawn large', () => {
  const l = of([{ shot: 'thing', thing: 'full-earth', who: null, face: 'furious', place: 'the moon' }, { shot: 'versus', who: 'shino', on: 'dark' }, { shot: 'think', on: 'sword' }], 'The <last> one');
  assert.deepEqual(thingsOf(l), ['full-earth']);
  assert.match(kindOf(l), /^shots thing full-earth, versus shino, think$/);
  assert.deepEqual(castOf(l).sort(), ['fumiriya', 'shino']);
  const { html, ink } = pageOf(l, 'tall', 8, said, 'night', (n) => (n in OWN ? 'art/earth.svg' : null));
  assert.deepEqual(ink!.pictures, { 'full-earth': 'art/earth.svg' });
  assert.ok(ink!.shots.some((s) => s.think) && ink!.shots.find((s) => s.shot === 'versus')!.other === 'fumiriya');
  assert.ok(html.includes('The &lt;last&gt; one') && html.includes('people-shino.js') && html.includes('people-fumiriya.js') && html.endsWith('<script src="ink.js"></script></body></html>'));
  assert.ok(!of([{ shot: 'stand' }]).shots[0].sword);
  assert.throws(() => of([{ shot: 'explosion' }]));
  assert.equal(of(Array.from({ length: 9 }, () => ({ shot: 'eyes' }))).shots.length, 4);
});

test('the model hears of shots only for a drawn series, and everything it may choose can be drawn', () => {
  const v = (style: string) => ({ idea: 'The last lantern', shape: 'tall', length: 30, kind: 'story', style, pictures: [], scenes: [{ id: 'a', title: 'A', say: 'One girl.', show: 'Her eyes.' }], learned: null, models: { team: 'free' } }) as never;
  const script = scriptRequest(v('drawn'));
  assert.ok(/drawn by hand, with quick cuts/.test(script) && /battle/.test(script) && !/There are no actors and/.test(script));
  assert.ok(!/drawn by hand, with quick cuts/.test(scriptRequest(v('solid'))));
  assert.ok(!LAYOUTS.includes('"shots"'));
  for (const name of Object.keys(PEOPLE)) assert.ok(INK_LAYOUT.includes(name), name);
  const engine = readFileSync(new URL('../../src/scene2d/ink.js', import.meta.url), 'utf8');
  for (const word of [...SHOTS.filter((s) => s !== 'think'), ...INK_PLACES, ...POWERS.filter((p) => p !== 'water' && p !== 'fire')]) assert.match(engine, new RegExp(`\\b${word}\\b`), word);
  const kit = readFileSync(new URL('../../resources/ink.js', import.meta.url), 'utf8');
  assert.ok(kit.length > 400_000 && INK_PLACES.every((p) => kit.includes(p)), 'resources/ink.js is built from it: node scripts/make-solid.mjs ink');
  assert.ok(isDeep('drawn'));
  assert.ok(typeof layoutRequest === 'function');
  // The same plan always gives the same film.
  const l = of([{ shot: 'run' }]);
  assert.deepEqual(plan(l, 10, () => 0, 1), plan(l, 10, () => 0, 1));
});
