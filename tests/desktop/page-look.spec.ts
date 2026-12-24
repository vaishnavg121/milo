import { expect, test } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lookOutside } from '../support/lookOutside';

test('Milo sees what lies behind the menu of a page, overlapping text and sideways scrolling', async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'milo-page-'));
  try {
    writeFileSync(path.join(root, 'index.html'), `<!doctype html><title>Marks</title><meta name="viewport" content="width=device-width">
<style>body{margin:16px;font:16px/1.2 sans-serif}.row{display:flex;width:300px}.row p{width:120px;white-space:nowrap;margin:0}label{position:relative}label span{position:absolute;left:8px}.hidden{position:absolute;opacity:0}.cut{width:40px;overflow:hidden;white-space:nowrap}</style>
<nav><button aria-current="page">Today</button><button onclick="show('week')">Week</button><button onclick="show('marks')">Marks</button><button onclick="show('gone')">Delete everything</button></nav><main id="m"><p>First</p></main>
<script>const views={week:'<h1>Week plan</h1><div style="display:flex"><p class="cut">A long name that is cut</p><p>Neighbour</p></div><label><span>Search</span><input></label><p>Shown<span class="hidden">Shown</span></p><div style="height:3000px"></div><div style="width:calc(100vw - 32px)">Exact</div>',marks:'<div class="row"><p>Assignment 3: Balanced search trees</p><button>Edit mark</button></div><div style="width:500px">Wide</div>',gone:'<h1>GONE</h1>'};function show(v){m.innerHTML=views[v]}</script>`);
    const look = (await lookOutside()(root))!;
    expect(look.pictures).toHaveLength(6);
    expect(look.text).toContain('After a click on “Week”');
    expect(look.text).not.toContain('GONE');
    expect(look.wide).toHaveLength(1); // not the long “Week”, whose exact width only a scrollbar would exceed
    expect(look.wide[0]).toContain('“Marks” is 5');
    const overlaps = look.text.split('\n').filter((l) => /^- On a/.test(l));
    expect(overlaps).toHaveLength(2);
    for (const line of overlaps) expect(line).toContain('on “Marks”: “Assignment 3: Balanced search trees” and “Edit mark”');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
