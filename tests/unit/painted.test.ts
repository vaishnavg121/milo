import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flashing, MOST_FLASHES, paintedBody, type Painted } from '../../src/main/video/paint';
import { bordered, castRequest, castSchema, lookedSchema, movedBy, paintedLayout, promptOf, soundsOf, times, wrongShots } from '../../src/main/video/painted';
import { layoutSchema, pageOf } from '../../src/main/video/layouts';
import type { Video } from '../../src/shared/videos';

const shot = (more: object = {}) => ({ view: 'face', picture: 'Close-up of a face in the snow at night', ...more });
const shots = (...some: object[]) => paintedLayout.parse({ layout: 'painted', shots: some.map(shot) }).shots;
const painted = (from: number, hit: Painted['hit'] = 'none'): Painted => ({ image: 'data:image/png;base64,AA', near: null, width: 768, height: 1344, from, camera: 'in', hit });

test('a person is described with the same words in each picture, and only once in it', () => {
  const cast = { manner: 'battle', place: 'a cedar forest in the snow', people: [{ name: 'Aki', who: 'a young swordswoman', head: 'long black hair and a white scarf', clothes: 'an indigo coat and grey trousers' }] };
  const said = promptOf(cast, { view: 'half', picture: 'Aki runs. Snow lies on Aki’s sleeve, and the shakinghands of AKI hold a blade.' });
  assert.equal(said.match(/long black hair and a white scarf/g)?.length, 1);
  assert.match(said, /shakinghands/, 'a name inside of a word stays');
  assert.doesNotMatch(said, /\bAki\b/i);
  assert.match(said, /cedar forest/);
  assert.match(said, /No text/);
  assert.match(said, /^solo, upper body/);
  // Who describes trousers gets a whole person, also in a close picture.
  assert.doesNotMatch(promptOf(cast, { view: 'face', picture: 'Aki looks up.' }), /trousers/);
  const thing = promptOf(cast, { view: 'thing', picture: 'The hand of Aki closes around the handle of a sword.' });
  assert.match(thing, /\(a young swordswoman\)/);
  assert.doesNotMatch(thing, /black hair|solo|no humans/);
  assert.match(promptOf(cast, { view: 'far', picture: 'Snow falls over the roofs of a village.' }), /^no humans/);
});

test('shots begin at their words, share the rest, and none is too short to be seen', () => {
  const said = [{ text: 'Winter', from: 0.2 }, { text: 'came,', from: 1 }, { text: 'and', from: 3 }, { text: 'Snow', from: 4 }];
  assert.deepEqual(times(shots({}, { on: 'snow' }), 6, said), [0, 3.88]);
  const fight = times(shots({}, { hit: 'dash' }, { hit: 'slash' }, { hit: 'impact' }, {}), 5, []);
  assert.equal(fight.length, 5);
  for (const [i, t] of fight.entries()) if (i) assert.ok(t - fight[i - 1] >= 0.44, String(fight));
  assert.ok(5 - fight[4] >= 1.19, String(fight));
  assert.equal(times(shots({}, {}, {}, {}), 3, []).length, 2, 'what has no room is left out');
  // A word at the very end leaves the shot its time all the same.
  assert.ok(times(shots({}, { on: 'snow' }), 4.3, said)[1] <= 3.1);
});

test('a scene of slides is sent back', () => {
  assert.match(wrongShots(shots({}), 6), /at least 2/);
  assert.match(wrongShots(shots({}, {}), 6), /both have the view/);
  assert.equal(wrongShots(shots({ view: 'far' }, {}), 6), '');
  assert.equal(wrongShots(shots({ view: 'nonsense' }), 3), '');
});

test('a picture with an empty edge is not a shot', () => {
  const page = (edge: number, inner: number) => Uint8Array.from({ length: 100 * 200 * 4 }, (_, i) => { const x = (i >> 2) % 100, y = Math.floor((i >> 2) / 100); return x < 6 || x > 93 || y > 120 ? edge : inner; });
  assert.ok(bordered(page(255, 90), 100, 200));
  assert.ok(!bordered(page(120, 90), 100, 200));
});

test('no second of a fight flashes more often than people can bear', () => {
  const all = flashing([0, 0.5, 1, 1.5, 2, 2.5].map((t, i) => painted(t, i % 2 ? 'impact' : 'slash')));
  for (const s of all) {
    const much = all.filter((x) => x.flash && x.from >= s.from && x.from - s.from < 1).reduce((n, x) => n + (x.hit === 'impact' ? 2 : 1), 0);
    assert.ok(much <= MOST_FLASHES, `${s.from}: ${much}`);
  }
  assert.ok(all.some((s) => s.flash));
  assert.ok(flashing([painted(0, 'impact')], false).every((s) => !s.flash));
});

test('what the looker says is kept inside of the picture, and without one only camera and weather move', () => {
  const [one] = shots({ weather: 'snow', camera: 'sideways' });
  assert.equal(one.camera, 'in', 'an unknown movement becomes a calm one');
  const looked = lookedSchema.parse({ right: true, sway: [{ box: [0.7, 0.1, 0.9, 0.3], fast: 'top' }, { box: [0, 0, 1, 1], fast: 'top' }, { box: [2, 0, 1, 1], fast: 'top' }], sky: 0.05, water: [0.8, 0.5], to: [0.5, 0.3] });
  const moved = movedBy(one, 0, { image: '', near: null, width: 1, height: 1 }, looked);
  assert.equal(moved.sway?.length, 1);
  assert.ok(Math.abs(moved.sway![0].box[2] - 0.3) < 1e-9);
  assert.equal(moved.sky, undefined);
  assert.equal(moved.water, undefined);
  assert.equal(movedBy(one, 0, { image: '', near: null, width: 1, height: 1 }, null).sway, undefined);
});

test('the page of a painted scene, its title and its sounds', () => {
  const { scene } = layoutSchema.parse({ scene: { layout: 'painted', title: 'Snow </script>', shots: [shot(), shot({ hit: 'impact' })] } });
  const page = pageOf(scene, 'tall', 4, [], 'ice', () => null, 0, undefined, {}, undefined, undefined, [painted(0), painted(2, 'impact')]);
  assert.equal(page.html.match(/<\/script>/g)?.length, 1);
  assert.deepEqual(page.sounds.map((s) => s.cue), ['thud', 'clink']);
  assert.match(page.html, /window\.draw/);
  assert.deepEqual(soundsOf([painted(0)]), []);
  assert.match(paintedBody([painted(0)], 'wide', 3), /width="1920" height="1080"/);
});

test('the people of a film are invented, and nobody has to be there', () => {
  assert.match(castRequest({ idea: 'A lighthouse', scenes: [] } as unknown as Video), /no figure from a film/);
  assert.deepEqual(castSchema.parse({ manner: 'feature', place: 'a lighthouse on a cliff', people: null }).people, []);
});
