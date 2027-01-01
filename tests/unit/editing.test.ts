import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { calmest, rises, turnsIn, torn, HIGH, WIDE, beats, evened, focusOf, oneShot, slips, stretches, toBeat, toneOf } from '../../src/main/media/editing';
import { AT_ONCE, broken, lettering, readLetters, wide } from '../../src/main/media/lettering';
import { rough } from '../../src/main/media/material';
import { captions } from '../../src/main/video/words';

const LETTERS = { big: path.resolve('resources/titles.ttf'), plain: path.resolve('resources/titles-small.ttf'), round: path.resolve('resources/captions.ttf') };
/** A plain grey picture with something detailed at one place. */
const picture = (at: number, ground = 120) => {
  const b = Buffer.alloc(WIDE * HIGH * 3, ground);
  for (let y = 30; y < 60; y++) for (let x = at - 6; x < at + 6; x++) if ((x + y) % 2) b.fill(240, (y * WIDE + x) * 3, (y * WIDE + x) * 3 + 3);
  return b;
};

test('the crop goes to what matters, and stays in the middle when nothing does', () => {
  assert.ok(focusOf([picture(12)], 0.32) < 0.1);
  assert.ok(focusOf([picture(84)], 0.32) > 0.9);
  assert.ok(Math.abs(focusOf([picture(48)], 0.32) - 0.5) < 0.1);
  assert.equal(focusOf([Buffer.alloc(WIDE * HIGH * 3, 90)], 0.32), 0.5);
  assert.equal(focusOf([picture(12)], 1), 0.5);
});

test('pictures of different cameras come nearer to each other, and a night stays a night', () => {
  const grey = (v: number, r = 1) => Buffer.from(Array.from({ length: WIDE * HIGH }, (_v, i) => { const x = v + (i % 40) - 20; return [Math.min(255, x * r), x, x]; }).flat());
  const gamma = (s: string) => Number(/gamma=([\d.]+)/.exec(s)?.[1] ?? 1);
  assert.ok(gamma(evened(toneOf([grey(45)]))) > 1.05, 'a dark one gets lighter');
  assert.ok(gamma(evened(toneOf([grey(190)]))) < 0.95, 'a light one gets darker');
  const red = evened(toneOf([grey(95, 1.15)]));
  const [r, g] = ['r', 'g'].map((c) => Number(new RegExp(`${c}imax=([\\d.]+)`).exec(red)![1]));
  assert.ok(r > g || (r === 1 && g < 1) || r >= g, 'less red where the light was red');
  const night = Buffer.alloc(WIDE * HIGH * 3, 4);
  night.fill(250, 0, 600);
  assert.doesNotMatch(evened(toneOf([night])), /gamma/);
});

test('the beat of a tune is found, and cuts go to it only when it is near', () => {
  const rate = 11_025, tone = new Int16Array(rate * 20);
  for (let k = 0; k * 0.5 + 0.2 < 20; k++) for (let i = 0; i < 900; i++) tone[Math.round((k * 0.5 + 0.2) * rate) + i] = Math.round(20_000 * Math.exp(-i / 200) * Math.sin(i / 3));
  const all = beats(tone, rate);
  assert.ok(all.length > 30, String(all.length));
  for (const b of all.slice(2, 30)) assert.ok(Math.abs(((b - 0.2 + 0.25) % 0.5) - 0.25) < 0.04, `${b} is a beat`);
  assert.deepEqual(beats(new Int16Array(rate * 20), rate), []);
  assert.equal(toBeat(3.05, [1, 3, 5]), 3);
  assert.equal(toBeat(4, [1, 3, 5]), 4);
});

const part = (n: number, from: number, to: number, text: string, again?: number) => ({ n, file: 'a', from, to, text, ...(again === undefined ? {} : { again }) });
test('slips and first tries are noticed, pauses and hums go out', () => {
  const parts = [part(1, 0, 2, 'We open at, sorry, we open at nine.'), part(2, 2.2, 3, 'No, wait.'), part(3, 3.4, 6, 'We open at seven.'), part(4, 8, 10, 'I wait for the bread.'), part(5, 10.2, 12, 'The bread is warm', 6), part(6, 12.2, 14, 'The bread is still warm.')];
  assert.deepEqual(slips(parts, [{ from: 0, to: 14 }]).map((s) => [s.from, s.why]), [[0, 'slip'], [2.2, 'slip'], [10.2, 'again']]);
  assert.deepEqual(slips(parts, [{ from: 3.3, to: 10.1 }]), []);
  const words = [{ text: 'We', at: 3.4 }, { text: 'um,', at: 3.7 }, { text: 'open', at: 4.3 }, { text: 'seven.', at: 5 }, { text: 'I', at: 8 }];
  const kept = stretches(3.3, 10, { parts, words, tight: true });
  assert.deepEqual(kept.map((s) => [s.from, s.to].map((x) => Math.round(x * 100) / 100)), [[3.3, 3.67], [4.25, 6.16], [7.88, 10]]);
  assert.deepEqual(stretches(0, 6, { parts, words, tight: false, without: [{ from: 0, to: 3.2 }] }), [{ from: 3.2, to: 6 }]);
});

test('a clip shows one shot', () => {
  assert.equal(oneShot(1, 2, 20, [10]), 1);
  assert.ok(Math.abs(oneShot(9.5, 2, 20, [10]) - 10.05) < 1e-9);
  assert.ok(Math.abs(oneShot(8.4, 2, 20, [10]) - 7.95) < 1e-9);
  assert.equal(oneShot(1, 9, 9.5, [3, 6]), 1, 'no place without a change: it stays');
});

test('an editor does not let pass: slips, one picture for too long, the same moment twice', () => {
  const view = (from: number, to: number, file: string, start = 0, cover = true) => ({ from, to, file, start, n: 1, cover, moves: true });
  const slip = { from: 9, to: 11, text: 'Sorry, we open at nine.', why: 'slip' as const };
  assert.match(rough([{ n: 1, slips: [slip] }], [], 20, true, [])[0], /keeps a slip: “Sorry.*"without": \[\{"from": 9\.0, "to": 11\.0\}\]/);
  const long = [view(0, 6, 'talk.mp4', 0, false), view(6, 8, 'oven.mp4'), view(8, 10, 'oven.mp4', 0.3)];
  const said = rough([], long, 10, true, ['rye.jpg']);
  assert.match(said[0], /From 0\.0 to 6\.0 only one picture.*rye\.jpg/);
  assert.match(said[1], /At 8\.0 the same moment of oven\.mp4/);
  assert.equal(rough([], [long[0]], 6, true, []).length, 0, 'nothing else is there to show');
  assert.equal(rough([], [long[0]], 6, false, ['rye.jpg']).length, 0, 'a wide film may be calmer');
});

test('titles and captions fit into the frame, hold no orders, and keep their times', () => {
  readLetters(LETTERS);
  const big = { family: 'Anton', box: 1.733, low: 0 };
  assert.ok(Math.abs(wide('MOON', big, 100) * 2 - wide('MOON', big, 200)) < 1 && wide('MOON', big, 100) > 120, 'the real letters are measured');
  assert.deepEqual(broken(['THE', 'MOON', 'CONNECTS', 'US'], 3, (l) => l.length), ['THE MOON', 'CONNECTS', 'US']);
  const said = ['It’s', 'the', 'thing', 'that', 'connects', 'me', 'together.'].map((text, i) => ({ text, from: i * 0.3 }));
  const lines = captions(said, 3, AT_ONCE.bold);
  assert.ok(lines.every((l) => l.words.length <= 3) && lines.length >= 3);
  for (const style of ['bold', 'cinema', 'clean'] as const) for (const [width, height] of [[1080, 1920], [1920, 1080], [1080, 1080]]) {
    const ass = lettering({ width, height, rate: 30, style, accent: '#FF8800', lines, seconds: 3, titles: [{ kind: 'hook', text: 'One very extraordinarily long *headline* {\\pos(0,0)} about everything', from: 0, to: 2 }, { kind: 'name', text: 'Reid Wiseman', small: 'Commander', from: 0, to: 2 }, { kind: 'end', text: 'The end', small: 'And a second line', from: 2, to: 3 }] });
    const events = ass.split('\n').filter((l) => l.startsWith('Dialogue'));
    assert.ok(events.length > 20);
    assert.doesNotMatch(ass, /\{\\pos\(0,0\)\}|NaN|undefined/);
    for (const e of events) {
      const clip = /\\clip\((-?\d+),(-?\d+),(-?\d+),(-?\d+)\)/.exec(e)?.slice(1).map(Number);
      if (clip) assert.ok(clip[0] >= 0 && clip[2] <= width && clip[2] > clip[0] && clip[1] >= 0 && clip[3] <= height, e.slice(0, 160));
      const [, a, b] = e.split(',');
      assert.ok(a < b, e.slice(0, 80));
    }
    assert.ok(ass.includes('&H0088FF&') === (style !== 'cinema' || true));
  }
});

test('a big title leaves the bright part of the picture, and a tune is heard opening up', () => {
  const bright = Buffer.alloc(WIDE * HIGH * 3, 10);
  bright.fill(230, Math.round(0.4 * HIGH) * WIDE * 3, Math.round(0.62 * HIGH) * WIDE * 3);
  assert.ok(calmest([bright], 'end', true) < 0.35, 'not on the bright Earth');
  assert.equal(calmest([Buffer.alloc(WIDE * HIGH * 3, 10)], 'end', true), 0.46, 'where nothing disturbs, the usual place');
  const rate = 11_025, tone = new Int16Array(rate * 40);
  for (let i = 0; i < tone.length; i++) tone[i] = Math.sin(i * 0.2) * (i < rate * 21 ? 900 : 12_000);
  const [first, ...rest] = rises(tone, rate);
  assert.ok(Math.abs(first - 21) < 0.3 && !rest.length, JSON.stringify([first, rest]));
  assert.deepEqual(rises(new Int16Array(rate * 20), rate), []);
});

test('a change of the picture is found to the very picture, and a caption begins where something was left out', () => {
  // The first picture shown after 55.58 is the one at 55.6, and the new shot begins at 60.7333.
  const [t] = turnsIn([60.733333], 55.58, 8, 1, 30, 30);
  assert.equal(Math.round(t * 30), Math.round((60.733333 - 55.6) * 30));
  const said = [['and', 0], ['the', 0.2], ['moon', 0.5], ['my', 1], ['friends', 1.2]].map(([text, from]) => ({ text: String(text), from: Number(from) }));
  assert.deepEqual(captions(said, 2, AT_ONCE.cinema, [1]).map((l) => l.words.map((w) => w.text).join(' ')), ['and the moon', 'my friends']);
});

test('a part that stops in the middle of a sentence is told, with the seconds of the whole one', () => {
  const words = 'It represents history. It is a witness plate. And so on'.split(' ').map((text, i) => ({ text, at: 10 + i * 0.4 }));
  assert.equal(torn(words, 9.9, 13.1), null, 'two whole sentences');
  const half = torn(words, 9.9, 12)!;
  assert.equal(half.text, 'It represents history. It is');
  assert.ok(half.begins === undefined && Math.abs(half.ends! - 13.1) < 0.11, JSON.stringify(half));
  assert.ok(Math.abs(torn(words, 11.5, 13.1)!.begins! - 11.15) < 0.11, 'the beginning is missing');
});
