import test from 'node:test';
import assert from 'node:assert/strict';
import { asides, speedFor, voiced, voicing } from '../../src/main/media/voicing';

const tone = (hertz: number, seconds = 1, size = 0.4) => Float32Array.from({ length: 24_000 * seconds }, (_, i) => size * Math.sin((2 * Math.PI * hertz * i) / 24_000));
/** How often the wave crosses the middle upwards, in a second. */
const height = (s: Float32Array) => { let n = 0; for (let i = 1; i < s.length; i++) if (s[i - 1] < 0 && s[i] >= 0) n++; return (n * 24_000) / s.length; };
const most = (s: Float32Array) => s.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

test('deeper and higher, for the same time', () => {
  for (const pitch of [-6, -3, 4]) {
    const how = voicing({ pitch }), by = 2 ** (pitch / 12);
    // The model speaks slower or faster first: here the tone is as long as it would be then.
    const out = voiced(tone(200, 1 / speedFor(1, how, 0.5, 2)), how);
    assert.ok(Math.abs(height(out) - 200 * by) < 3, `${pitch}: ${height(out)}`);
    assert.ok(Math.abs(out.length / 24_000 - 1) < 0.01);
    assert.ok(Math.abs(most(out) - 0.4) < 0.02);
  }
  // What is too high to be kept goes, instead of coming back as a false low tone.
  assert.ok(most(voiced(tone(11_000), voicing({ pitch: 6 })).slice(200, -200)) < 0.02);
  const same = tone(200);
  assert.equal(voiced(same, voicing({})), same);
  assert.deepEqual(voicing({ pitch: 99, volume: 'x' }), { pitch: 6, volume: 0 });
});

test('louder and softer, and never cut off', () => {
  assert.ok(Math.abs(most(voiced(tone(200), voicing({ volume: -6 }))) - 0.2) < 0.01);
  const loud = voiced(tone(200), voicing({ volume: 12 }));
  assert.ok(most(loud) > 0.9 && most(loud) < 1);
  assert.ok(!loud.some((x, i) => i > 0 && x === loud[i - 1] && Math.abs(x) > 0.9), 'the tops stay round');
});

test('only sounds that the voice can make are left in the text', () => {
  assert.deepEqual(asides('Ha! <laugh> Good.<Sigh/>So <angry>go</angry> 3 < 5 > 2', true), { text: 'Ha! <laugh> Good. <sigh> So go 3 < 5 > 2', has: true, left: ['angry'] });
  assert.deepEqual(asides('Ha! <laugh> Good.', false), { text: 'Ha! Good.', has: true, left: ['laugh'] });
  assert.deepEqual(asides('आपका <breath> ऑर्डर', true), { text: 'आपका <breath> ऑर्डर', has: true, left: [] });
});
