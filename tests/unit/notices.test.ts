import assert from 'node:assert/strict';
import test from 'node:test';
import { splitNotice } from '../../src/shared/notices';
import { wheelZoom, zoomSteps } from '../../src/shared/zoom';

test('Milo’s own words are split from the agent’s answer', () => {
  assert.deepEqual(splitNotice('Half an answer\n\n_Stopped by you._', false), { body: 'Half an answer', notice: { tone: 'stopped', title: 'Stopped by you.', text: '' } });
  const unconfirmed = splitNotice('\n\n_Stopped by you. Codex did not confirm it stopped; Milo ignored any later output._', false);
  assert.equal(unconfirmed.body, '');
  assert.match(unconfirmed.notice!.text, /^Codex did not confirm/);
  assert.deepEqual(splitNotice('_Interrupted: Milo was closed. Check the project._', true).notice, { tone: 'interrupted', title: 'Interrupted turn', text: 'Milo was closed. Check the project.' });
  assert.deepEqual(splitNotice('Part\n\n_Usage limit reached: Try again at 5 PM._', true), { body: 'Part', notice: { tone: 'error', title: 'Usage limit reached', text: 'Try again at 5 PM.' } });
  // An agent's own last line in italics stays part of its answer.
  for (const own of ['Done.\n\n_Note: run the tests._', '_All good._', 'plain', '']) assert.deepEqual(splitNotice(own, false), { body: own, notice: null });
});

test('Ctrl+wheel zooms one step per notch and stays calm on a touchpad', () => {
  const notch = wheelZoom();
  assert.equal(notch(-100, 1000), 'in');
  assert.equal(notch(-100, 1020), null, 'a fast spin does not race through the steps');
  assert.equal(notch(-100, 1200), 'in');
  assert.equal(notch(100, 1400), 'out');
  const pinch = wheelZoom();
  const steps = Array.from({ length: 60 }, (_, i) => pinch(-6, 1000 + i * 16)).filter(Boolean);
  assert.equal(steps.length, 3, 'a one-second pinch is a few steps, not sixty');
  assert.equal(wheelZoom()(-6, 0), null);
  const jumps = zoomSteps.slice(1).map((z, i) => z / zoomSteps[i] - 1);
  assert.ok(Math.max(...jumps) < 0.15);
});
