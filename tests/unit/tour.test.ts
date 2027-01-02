import assert from 'node:assert/strict';
import test from 'node:test';
import { GUIDE } from '../../src/shared/guide';
import { DESKTOP, PHONE, SHORT_DESKTOP, SHORT_PHONE, type Chapter } from '../../src/renderer/src/tour/stops';

const stops = (of: Chapter[]) => of.flatMap((c) => c.stops);

// A new feature gets a card in the guide. Without a part here as well, nobody new would hear of it.
test('the walkthrough explains every card of the guide', () => {
  const told = DESKTOP.flatMap((c) => c.covers || []);
  assert.deepEqual(GUIDE.map((c) => c.id).filter((id) => !told.includes(id)), []);
  assert.deepEqual([...told, ...PHONE.flatMap((c) => c.covers || [])].filter((id) => !GUIDE.some((c) => c.id === id)), []);
  assert.equal(new Set(told).size, told.length);
});
test('its titles are there once', () => {
  for (const way of [DESKTOP, PHONE]) {
    const titles = stops(way).map((s) => s.title);
    assert.deepEqual(titles.filter((t, i) => titles.indexOf(t) !== i), []);
    assert.equal(new Set(way.map((c) => c.id)).size, way.length);
  }
});
test('its popups are short enough to read', () => {
  for (const s of [...stops(DESKTOP), ...stops(PHONE)]) {
    assert.ok(s.text.length < 260, s.title);
    assert.ok((s.steps?.length || 0) + (s.points?.length || 0) < 7, s.title);
  }
});
test('the short way has no steps and choices', () => {
  for (const way of [SHORT_DESKTOP, SHORT_PHONE]) for (const s of stops(way)) assert.deepEqual([s.steps, s.points], [undefined, undefined]);
  assert.ok(stops(SHORT_DESKTOP).length < stops(DESKTOP).length / 3);
});
