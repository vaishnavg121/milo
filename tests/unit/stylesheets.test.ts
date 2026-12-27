import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const folders = ['src/renderer/src/styles', 'phone/src'];
const sheets = folders.flatMap((folder) => readdirSync(folder).filter((f) => f.endsWith('.css')).map((f) => path.join(folder, f)));

test('no rule sets transform after translate, scale or rotate, because the build then drops those', () => {
  const lost: string[] = [];
  for (const file of sheets) {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
    for (const block of css.matchAll(/[{}]([^{}]*)/g)) {
      const names = [...block[1].matchAll(/(?:^|;)\s*([\w-]+)\s*:/g)].map((m) => m[1]);
      const own = names.findIndex((n) => ['translate', 'scale', 'rotate'].includes(n));
      if (own >= 0 && names.lastIndexOf('transform') > own) lost.push(`${file}:${css.slice(0, block.index).split('\n').length}`);
    }
  }
  assert.deepEqual(lost, []);
});
