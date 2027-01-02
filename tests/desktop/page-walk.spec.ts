// A page that tells something while it scrolls: Milo goes down it like a visitor, and looks at it with less motion and without 3D.
import { expect, test } from '@playwright/test';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lookOutside } from '../support/lookOutside';

const shots = process.env.MILO_SHOTS;
/** A ground that changes with the way down, drawn on a canvas behind words that stay in place. `bad`: everything a hurried model forgets. */
const page = (bad: boolean) => `<!doctype html><html lang="en"><title>Lamp</title><meta name="viewport" content="width=device-width">
<style>*{box-sizing:border-box}body{margin:0;font:18px/1.5 sans-serif;color:#f4efe6;background:#1b1712}canvas{position:fixed;inset:0;width:100%;height:100%;z-index:-1}
header{position:fixed;top:0;left:0;right:0;padding:16px;font-weight:700${bad ? '' : ';background:#1b1712'}}section{min-height:100vh;padding:${bad ? '12px' : '96px'} 24px;display:grid;align-content:center}h2{font-size:32px;margin:0}
.soon{opacity:0;transition:opacity .3s}.soon.in{opacity:1}@keyframes go{to{transform:translateX(200px)}}.dot{width:80px;height:80px;background:#e2a33c;animation:go 1s infinite alternate}@media (prefers-reduced-motion:reduce){${bad ? '' : '.dot{animation:none}'}}</style>
<canvas id="c"></canvas><header>Halo lamps</header>
${['Morning', 'Noon', 'Evening', 'Night'].map((n, i) => `<section><h2>${n}</h2><p class="soon">The lamp follows the light of the ${n.toLowerCase()} by itself.</p>${i === 1 ? '<div class="dot"></div>' : ''}</section>`).join('')}
<script>
const gl=c.getContext('webgl');
const ground=()=>{const d=scrollY/(document.documentElement.scrollHeight-innerHeight)||0;const g=${bad ? '0.1+d*0.85' : '0.1+d*0.1'};gl.clearColor(g,g*.9,g*.75,1);gl.clear(gl.COLOR_BUFFER_BIT)};
${bad ? 'ground();addEventListener("scroll",ground);' : 'if(gl){ground();addEventListener("scroll",ground)}'}
const seen=new IntersectionObserver((all)=>all.forEach((e)=>e.target.classList.toggle('in',e.isIntersecting)));document.querySelectorAll('.soon').forEach((e)=>seen.observe(e));
</script></html>`;
async function look(html: string, name: string) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'milo-walk-'));
  try {
    writeFileSync(path.join(root, 'index.html'), html);
    const seen = (await lookOutside()(root))!;
    const sheets = ['desktop', 'phone'].map((s) => path.join(root, '.milo', `scroll-${s}.jpg`));
    if (shots) for (const s of sheets) if (existsSync(s)) copyFileSync(s, path.join(shots, `walk-${name}-${path.basename(s)}`));
    return { ...seen, sheets: sheets.filter((s) => existsSync(s)).length };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('a good page that scrolls has no faults, and the lead gets the whole way down in two pictures', async () => {
  test.setTimeout(200_000);
  const seen = await look(page(false), 'good');
  expect(seen.faults).toEqual([]);
  expect(seen.sheets).toBe(2);
  expect(seen.pictures).toContain('.milo/scroll-phone.jpg');
  expect(seen.text).toContain('Look at these first.');
});
test('words on a ground that gets too light, a menu over words, movement and missing 3D are named', async () => {
  test.setTimeout(200_000);
  const all = (await look(page(true), 'bad')).faults.join('\n');
  expect(all).toMatch(/“The lamp follows the light of the night.*” is hard to read/);
  expect(all).toContain('less motion');
  expect(all).toMatch(/without 3D the page breaks: .*null/);
});
test('a menu that stays open over a phone is named, and the same menu as one line on a desktop is not', async () => {
  test.setTimeout(200_000);
  const menu = `<header>Halo lamps<nav>${['Morning', 'Noon', 'Evening', 'Night'].map((n) => `<a href="#top">${n}</a>`).join('')}</nav></header>`;
  const { faults } = await look(page(false).replace('<header>Halo lamps</header>', menu).replace('</style>', 'header{z-index:5}header a{color:inherit;margin-right:16px}@media(max-width:700px){nav{display:grid}header a{padding:20px 0}}</style>'), 'menu');
  expect(faults.join('\n')).toMatch(/On a phone, the menu “header” stays over \d+% of the window/);
  expect(faults.join('\n')).not.toMatch(/On a desktop, the menu/);
});
test('a short page is not walked', async () => {
  const seen = await look('<!doctype html><title>Short</title><meta name="viewport" content="width=device-width"><h1>Hello</h1><p>One screen is enough.</p>', 'short');
  expect(seen.faults).toEqual([]);
  expect(seen.sheets).toBe(0);
});
