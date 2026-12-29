import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { schemas } from '../../src/shared/validation';

/** The window may only send what the preload script lists. A forgotten name shows as a button that does nothing. */
test('everything that the window asks for is on the list of the preload script, and is checked', () => {
  const allowed = new Set([...readFileSync('src/preload/index.ts', 'utf8').matchAll(/'([a-zA-Z]+(?:\.[a-zA-Z]+)?)'/g)].map((m) => m[1]));
  const files = readdirSync('src/renderer/src', { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f));
  const asked = new Map<string, string>();
  for (const f of files) for (const m of readFileSync(path.join('src/renderer/src', f), 'utf8').matchAll(/\brequest\(\s*'([a-zA-Z]+(?:\.[a-zA-Z]+)?)'/g)) asked.set(m[1], f);
  assert.ok(asked.size > 150, `only ${asked.size} found`);
  assert.deepEqual([...asked].filter(([op]) => !allowed.has(op)), []);
  assert.deepEqual([...asked].filter(([op]) => !Object.hasOwn(schemas, op)), []);
});
