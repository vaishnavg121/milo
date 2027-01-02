import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { UnsavedStore } from '../../src/main/unsavedText';

const at = (p: string, content = 'x') => ({ path: p, content, revision: 'a'.repeat(64) });
test('unsaved text outlives the end of Milo, belongs to its folder, and leaves keys out', (t) => {
  const folder = mkdtempSync(path.join(tmpdir(), 'milo-unsaved-')), file = path.join(folder, 'deep', 'unsaved.json');
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  new UnsavedStore(file).keep('one', [at('src/a.ts', 'half a thought'), at('.env', 'KEY=1'), at('site.pfx')]);
  const later = new UnsavedStore(file);
  assert.deepEqual(later.of('one').map((f) => [f.path, f.content]), [['src/a.ts', 'half a thought']]);
  assert.deepEqual(later.of('two'), []);
  // Only secrets are left, or nothing: then no file stays.
  later.keep('one', [at('.env')]);
  assert.ok(!existsSync(file));
  later.keep('one', [at('big', 'y'.repeat(7_000_000)), at('small'), at('other', 'z'.repeat(2_000_000))]);
  assert.deepEqual(later.of('one').map((f) => f.path), ['small', 'other']);
  later.drop();
  later.drop();
  assert.deepEqual(later.of('one'), []);
  writeFileSync(file, '{"half');
  assert.deepEqual(later.of('one'), []);
});
