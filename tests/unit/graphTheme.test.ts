import assert from 'node:assert/strict';
import test from 'node:test';
import { graphColours, readGraphTheme } from '../../phone/src/graphTheme';
import { resolveTheme, defaultStudio } from '../../src/shared/appearance';

test('the GitHub widget keeps colours of its own, and damaged ones count as the same as the app', () => {
  const own = { base: 'light', palette: 'sunset', accentMode: 'triple', colors: ['#e6b38c', '#dfa29e', '#c7abd3'] } as const;
  assert.deepEqual(readGraphTheme(JSON.stringify({ ...own, more: 1 })), own);
  for (const bad of [null, '', 'x', '{}', JSON.stringify({ ...own, base: 'system' }), JSON.stringify({ ...own, palette: 'nobody' }), JSON.stringify({ ...own, colors: ['red', 'red', 'red'] })]) assert.equal(readGraphTheme(bad), null);
  assert.equal(graphColours(null), null);
  const look = resolveTheme({ ...defaultStudio, ...own, colors: [...own.colors] }, false);
  assert.equal(graphColours({ ...own, colors: [...own.colors] })!['--accent'], look.primary);
});
