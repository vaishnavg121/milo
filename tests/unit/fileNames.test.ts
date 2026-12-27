import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

/** Windows finds "./Files" also in files.ts, so a build that works on Linux fails there. */
test('no two source files of a folder differ only in capitals or in their ending', () => {
  const root = path.resolve(import.meta.dirname, '../..');
  for (const folder of ['src', 'phone/src', 'relay/src']) {
    const seen = new Map<string, string>();
    for (const file of readdirSync(path.join(root, folder), { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.d.ts'))) {
      const name = file.replace(/\.tsx?$/, '').toLowerCase();
      assert.equal(seen.get(name), undefined, `${folder}: ${file} and ${seen.get(name)}`);
      seen.set(name, file);
    }
  }
});
