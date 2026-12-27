import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** HANDOVER.md lets another agent take over, so it must not fall behind. These tests see only the parts a program can compare. */
const root = path.resolve(import.meta.dirname, '../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

test('the handover names the version that is being worked on', () => {
  const { version } = JSON.parse(read('package.json')) as { version: string };
  assert.ok(read('HANDOVER.md').includes(`version in \`package.json\`: **${version}**`), `HANDOVER.md, "Where things stand", must name ${version}. Bring that section up to date.`);
});

test('the code map names every source file', () => {
  const map = read('docs/handover/CODE_MAP.md');
  const named = new Set(map.match(/[\w.-]+\.(?:tsx?|css|mjs|cjs|java|ps1)\b/g));
  const missing = ['src/main', 'src/preload', 'src/shared', 'src/renderer/src', 'phone/src', 'relay/src'].flatMap((folder) =>
    readdirSync(path.join(root, folder), { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.(tsx?|css)$/.test(file) && !named.has(path.basename(file)))
      .map((file) => `${folder}/${file.replaceAll('\\', '/')}`),
  );
  assert.deepEqual(missing, [], 'Add these files to docs/handover/CODE_MAP.md.');
});

test('the files that the handover names exist', () => {
  for (const file of ['HANDOVER.md', ...readdirSync(path.join(root, 'docs/handover')).map((name) => `docs/handover/${name}`)]) {
    const links = [...read(file).matchAll(/\]\(([^)#\s]+)[^)]*\)/g)].map((m) => m[1]).filter((link) => !/^[a-z]+:/.test(link));
    for (const link of links) assert.doesNotThrow(() => readFileSync(path.resolve(root, path.dirname(file), link)), `${file} links to ${link}, which is not there.`);
  }
});
