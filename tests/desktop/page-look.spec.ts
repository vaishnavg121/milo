import { expect, test } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
    expect(look.faults.filter((f) => /sideways/.test(f))).toHaveLength(1); // not the long “Week”, whose exact width only a scrollbar would exceed
    expect(look.faults[0]).toContain('“Marks” is 5');
    const overlaps = look.text.split('\n').filter((l) => /^- Lying on top/.test(l));
    expect(overlaps).toHaveLength(2);
    for (const line of overlaps) expect(line).toContain('on “Marks”: “Assignment 3: Balanced search trees” and “Edit mark”');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

const page = (broken: boolean) => `<!doctype html><title>Tasks</title><style>:root{--bg${broken ? '' : ':'} #fff;--ink: #222}body{background:var(--bg);color:var(--ink)}.dark{--bg:#111;--ink:#eee}dialog{${broken ? 'background:transparent' : ''}}</style>
<button id="theme">Dark mode</button><button id="start">Start</button><b id="left">25:00</b><button id="clear">Clear all</button><button id="new">New task</button><button id="noop">Weekly report</button>
<ul id="list"></ul><dialog id="d"><form id="f"><label>Name <input name="n" required></label><label>Due <input type="date" name="d" required></label><button>Save</button></form></dialog>
<script>
const broken=${broken};let items=JSON.parse(localStorage.items||'["Essay"]');
const save=()=>{localStorage.items=JSON.stringify(items)};const draw=()=>{list.innerHTML=items.map((i)=>'<li>'+i+'</li>').join('')};
save();draw();
theme.onclick=()=>{document.body.classList.toggle(broken?'other':'dark')};
start.onclick=()=>{start.textContent='Pause';if(broken)return;let s=1500;setInterval(()=>{s--;left.textContent=Math.floor(s/60)+':'+s%60},1000)};
clear.onclick=()=>{if(!confirm('Sure?'))return;items=[];draw();if(!broken)save()};
document.getElementById('new').onclick=()=>d.showModal();
noop.onclick=()=>{if(!broken)document.title='Report',list.append('Report: 1 task')};
f.onsubmit=(e)=>{e.preventDefault();items.push(f.n.value);save();if(!broken)draw();d.close()};
</script>`;
async function lookAt(html: string) {
  const outer = mkdtempSync(path.join(os.tmpdir(), 'milo-page-'));
  const root = path.join(outer, 'project');
  mkdirSync(root);
  writeFileSync(path.join(outer, 'private.js'), 'document.title = "PRIVATE";');
  try {
    writeFileSync(path.join(root, 'index.html'), html);
    return (await lookOutside()(root))!;
  } finally {
    rmSync(outer, { recursive: true, force: true });
  }
}
test('Milo uses a page like a person: a working one has no faults', async () => {
  const look = await lookAt(page(false));
  expect(look.faults).toEqual([]);
  expect(look.text).toContain('Milo clicked 5 buttons');
  expect(look.text).not.toContain('changed nothing');
});
test('Milo uses a page like a person: what is broken is named', async () => {
  const look = await lookAt(page(true).replace('<script>', '<script src="../private.js"></script><script>').replace("d.close()", "d.close();nothing()"));
  const all = look.faults.join('\n');
  for (const part of ['“--bg #fff” is not a valid setting', '“Dark mode” changes nothing that one can see', 'After “Start” nothing moves', '“Clear all” took away is back', 'dialog of “New task” has no background', '“New task” shows only after the page is opened again', 'A click on “New task”: Error in the page: Uncaught ReferenceError: nothing']) expect(all).toContain(part);
  // A file outside the project is never read.
  expect(all).toMatch(/Not loaded: \.\.\/private\.js/);
  expect(look.text).not.toContain('PRIVATE');
  expect(look.text).toContain('Buttons that changed nothing: “Weekly report”.');
});
