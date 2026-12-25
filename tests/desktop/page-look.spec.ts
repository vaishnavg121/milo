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
<script>const views={week:'<h1>Week plan</h1><div style="display:flex"><p class="cut">A long name that is cut</p><p>Neighbour</p></div><label><span>Search</span><input></label><p>Shown<span class="hidden">Shown</span></p><div style="height:3000px"></div><div style="width:calc(100vw - 32px)">Exact</div>',marks:'<div style="position:relative;height:60px"><button style="position:absolute;left:0;top:0;width:200px;height:50px;text-align:left">CS 201</button><b style="position:absolute;left:180px;top:15px;background:#c30;color:#fff">09:53</b></div><div class="row"><p>Assignment 3: Balanced search trees</p><button>Edit mark</button></div><div style="width:500px">Wide</div>',gone:'<h1>GONE</h1>'};function show(v){m.innerHTML=views[v]}</script>`);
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

test('what fades in, closes after its transition or is drawn frame by frame works as on the screen', async () => {
  const look = await lookAt(`<!doctype html><title>Motion</title><style>@keyframes in{from{opacity:0}to{opacity:1}}.scrim{position:fixed;inset:0;background:#0006;animation:in .25s both}.scrim.out{opacity:0;transition:opacity .2s}.box{background:#fff;margin:80px;padding:20px;animation:in .4s both}</style>
<main><b id="clock">25:00</b><button id="run">Start</button><button id="wipe">Delete essay</button><button id="add">Add item</button><ul id="list"></ul></main><script>
let list=JSON.parse(localStorage.list||'["Essay"]');const keep=()=>{localStorage.list=JSON.stringify(list);draw()};const draw=()=>{document.getElementById('list').innerHTML=list.map((i)=>'<li>'+i+'</li>').join('')};keep();
const ask=(html,yes)=>{const s=document.createElement('div');s.className='scrim';s.innerHTML='<div class="box"><h2>'+html+'</h2><button>'+yes+'</button></div>';document.body.append(s);return new Promise((r)=>{s.querySelector('button').onclick=()=>{r(s);s.style.animation='none';requestAnimationFrame(()=>requestAnimationFrame(()=>s.classList.add('out')));s.ontransitionend=()=>s.remove()}})};
wipe.onclick=async()=>{await ask('Delete it?','Delete');list.shift();keep()};
add.onclick=async()=>{const s=await ask('<input type="text">','Save');list.push(s.querySelector('input').value);keep()};
run.onclick=()=>{const t=Date.now();(function f(){const n=1500-Math.floor((Date.now()-t)/1000);clock.textContent=Math.floor(n/60)+':'+String(n%60).padStart(2,'0');requestAnimationFrame(f)})()};
</script>`);
  expect(look.faults).toEqual([]);
  expect(look.text).not.toContain('stayed open');
  expect(look.text).not.toContain('changed nothing');
});

test('dialogs without a role, a button that only leads to the timer, number fields and a phone layout chosen once', async () => {
  const plain = (broken: boolean) => `<!doctype html><title>Plain</title><style>.scrim{position:fixed;inset:0;background:rgba(0,0,0,.4)}.box{${broken ? '' : 'background:#fff;'}margin:80px;padding:20px}.night{background:#111;color:#eee}</style>
<nav><button data-s="today">Today</button><button data-s="focus">Focus</button><button data-s="plan">Plan</button></nav><main id="m"></main>
<script>
const broken=${broken},phone=innerWidth<600;let tick=0,left=1500,list=JSON.parse(localStorage.list||'["Essay"]'),len=localStorage.len||'25';localStorage.list=JSON.stringify(list);
const ask=(html,yes)=>{const s=document.createElement('div');s.className='scrim';s.innerHTML='<div class="box"><h2>'+html+'</h2><button class="no">Cancel</button><button class="yes">'+yes+'</button></div>';document.body.append(s);s.querySelector('.no').onclick=()=>s.remove();return new Promise((r)=>{s.querySelector('.yes').onclick=()=>{r(s);s.remove()}})};
const go=(s)=>{clearInterval(tick);const many='<p>'+'one two three four five six seven eight '.repeat(12)+'</p>';
m.innerHTML=s==='focus'?'<h1>Focus</h1><b id="clock">25:00</b><button id="run">Start session</button><button id="len">Length</button>':s==='plan'?'<h1>Plan</h1>'+(phone&&broken?'':many):'<h1>Today</h1><p>09:00 Class</p><ul>'+list.map((i)=>'<li>'+i+'</li>').join('')+'</ul><button id="to">Start focusing</button><button id="add">Add deadline</button><button id="wipe">Clear all data</button><button id="look">Switch theme</button><button id="mark">Enter mark</button>';
const on=(id,f)=>{const e=document.getElementById(id);if(e)e.onclick=f};
on('to',()=>go('focus'));
on('run',async()=>{await ask('Ready?','Start');if(!broken)tick=setInterval(()=>{left--;clock.textContent=Math.floor(left/60)+':'+left%60},1000);m.insertAdjacentHTML('beforeend','<button id="reset">Reset</button>');on('reset',()=>{if(broken)missing();clearInterval(tick)})});
on('len',async()=>{const s=await ask('<input id="n" type="text" inputmode="numeric" value="'+len+'">','Apply');const v=s.querySelector('#n').value;if(/^\\d+$/.test(v))localStorage.len=len=v});
on('add',async()=>{const s=await ask('<input class="n" type="text">','Save');list.push(s.querySelector('.n').value);localStorage.list=JSON.stringify(list);if(!broken)go('today')});
on('wipe',async()=>{await ask('Clear everything?','Clear');list=[];if(!broken)localStorage.list='[]';go('today')});
on('mark',async()=>{const s=await ask('<input class="n" type="text">','Save');if(broken)return;list.push(s.querySelector('.n').value);localStorage.list=JSON.stringify(list);go('today')});
on('look',async()=>{await ask('Change it?','Switch');document.body.classList.toggle(broken?'x':'night')});
};document.querySelectorAll('nav button').forEach((b)=>b.onclick=()=>go(b.dataset.s));go('today');
</script>`;
  const [good, bad] = await Promise.all([lookAt(plain(false)), lookAt(plain(true))]);
  expect(good.faults).toEqual([]);
  expect(good.text).not.toContain('On a phone');
  const all = bad.faults.join('\n');
  for (const part of ['dialog of “Add deadline” has no background', '“Add deadline” shows only after', '“Clear all data” took away is back', 'entered with “Enter mark” and “Save” is nowhere to be seen', '“Switch theme” changes nothing', 'After “Start session” in “Focus” nothing moves', 'After “Start session” in “Focus”, a click on “Reset”: Error in the page: Uncaught ReferenceError: missing', 'On a phone, “Plan” is nearly empty']) expect(all).toContain(part);
  expect(all).not.toContain('Start focusing');
  expect(all).not.toContain('Length” in “Focus” is gone');
});
test('a bar over the title, words cut at the edge, errors shown as messages and sections that are only announced', async () => {
  const make = (bad: boolean) => `<!doctype html><title>Plan</title><meta name="viewport" content="width=device-width"><style>body{margin:0;overflow-x:hidden;font:16px sans-serif}header{position:${bad ? 'fixed' : 'sticky'};top:0;left:0;right:0;height:56px;background:#fff}nav button{padding:8px}h1{margin:${bad ? 8 : 16}px 0;font-size:28px;white-space:nowrap;${bad ? 'width:520px;margin-left:120px' : 'overflow:hidden;text-overflow:ellipsis'}}.strip{overflow-x:auto;display:flex}.strip h2{flex:none;width:300px}#fab{position:fixed;right:8px;bottom:8px}</style>
<header><nav><button aria-current="page">Today</button><button onclick="m.innerHTML='<h2>Focus</h2><p>${bad ? 'This section will appear here soon.' : 'Pick a task for 25 minutes.'}</p>'">Focus</button></nav></header>
<main id="m"><h1>Thursday, the twenty-fifth of December</h1><div class="strip"><h2>Monday morning</h2><h2>Tuesday morning</h2><h2>Wednesday morning</h2></div><p style="height:900px">Text</p><p>Last line of the page</p></main>
<button id="add">Add course</button><button id="fab" title="Help" onclick="this.title='Shown'">?</button>
<script>add.onclick=()=>{try{${bad ? 'store.add()' : "m.append('Added')"}}catch(e){alert('Error: '+e.message)}}</script>`;
  const good = await lookAt(make(false));
  expect(good.faults).toEqual([]);
  expect(good.unfinished).toEqual([]);
  const bad = await lookAt(make(true));
  const all = bad.faults.join('\n');
  expect(all).toContain("On a phone, on “Focus”: “Today” and “Focus”");
  expect(all).toContain('On a phone, on the page, “Thursday, the twenty-fifth of December” is cut off');
  expect(all).toMatch(/“Add course”.*shows the message “Error: store is not defined”/);
  expect(bad.unfinished!.join()).toContain('“Focus” still says “will appear here”');
  expect(all).not.toContain('will appear here');
});
