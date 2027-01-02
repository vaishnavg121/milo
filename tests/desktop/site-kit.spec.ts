// The ready parts for a website: a page that only fills in numbers and words passes the same check as every page that Milo builds.
import { chromium, expect, test } from '@playwright/test';
import { copyFileSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { putKit } from '../../src/main/siteKit';
import { lookOutside } from '../support/lookOutside';

const shots = process.env.MILO_SHOTS;
type Words = [id: string, place: string, title: string, text: string][];
const page = (ground: string, ink: string, words: Words, plan: object) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${words[0][2]}</title><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="kit/fonts.css"><link rel="stylesheet" href="kit/site3d.css"><style>:root{--ground:${ground}}body{color:${ink};font:18px/1.5 "Hanken Grotesk",sans-serif}h1,h2{font-family:Fraunces,serif;font-weight:400;line-height:1.06;margin:0 0 16px}h1{font-size:clamp(36px,5vw,72px)}h2{font-size:clamp(29px,3.5vw,50px)}p{margin:0;max-width:36ch}</style></head>
<body><main>${words.map(([id, place, title, text], i) => `<section id="${id}" class="${place}" data-scene><div class="say"><h${i ? 2 : 1}>${title}</h${i ? 2 : 1}><p>${text}</p></div></section>`).join('')}</main>
<script src="kit/site3d.js"></script><script>const scene = site3d(${JSON.stringify(plan)});</script></body></html>`;

const PAGES: [string, string][] = [
  ['table', page('#3a4a48', '#f8f1e2', [['top', 'left', 'Coffee, turned by hand', 'A small mill of walnut and steel.'], ['parts', 'below', 'Four parts, no glue', 'Each one comes out with your fingers.'], ['night', 'left', 'Quiet at five in the morning', 'No motor and no cable.']], {
    place: 'table', color: '#4c5c58', accent: '#c98d4b',
    object: [{ name: 'body', shape: 'turned', profile: [[0.01, 0], [0.62, 0], [0.55, 0.9], [0.62, 1.4], [0.01, 1.4]], finish: 'wood', color: '#7b4d2c' }, { shape: 'ring', size: 1.1, thick: 0.06, finish: 'metal', color: '#c9a25a', at: [0, 1.45, 0], tilt: [90, 0, 0], apart: [0, 0.4, 0] }, { shape: 'ball', size: 1.1, squash: 0.7, finish: 'glass', color: '#ffffff', at: [0, 1.6, 0], apart: [0, 0.9, 0] }, { shape: 'tube', path: [[0, 0, 0], [0, 0.35, 0], [1, 0.42, 0]], thick: 0.05, finish: 'metal', color: '#bfc3c8', at: [0, 1.9, 0], apart: [0, 1.2, 0] }],
    sections: { top: { side: 1, hour: 0.5 }, parts: { side: 0, up: 0.35, open: 1, turn: 60 }, night: { side: 1, open: 0, hour: 1 } },
  })],
  ['sea', page('#20313d', '#fff6e4', [['top', 'left', 'Three nights by the sea', 'Music begins at dusk.'], ['come', 'left shade', 'Come by boat', 'The last one leaves at two.']], {
    place: 'sea', color: '#35545f', accent: '#ffb45e', object: [{ name: 'paper', shape: 'turned', profile: [[0.5, 0], [0.72, 0.5], [0.72, 1.1], [0.45, 1.6]], finish: 'glow', color: '#ffb45e' }], sections: { top: { side: 1, hour: 0.8 }, come: { hour: 1, near: 0.6 } },
  })],
  ['row', page('#d8c7ab', '#1d140d', [['top', 'left', 'Ines bends wood', 'Two things she made this year.'], ['lamp', 'right', 'Bud', 'A table lamp of walnut and paper.'], ['stool', 'left', 'Three', 'A stool that stands on any floor.']], {
    place: 'table', color: '#d2bd9c', accent: '#ffcf8f',
    objects: [[{ shape: 'turned', finish: 'wood', color: '#6b4630', profile: [[0, 0], [0.6, 0], [0.55, 0.15], [0.12, 0.4], [0.12, 1.1], [0, 1.1]] }, { shape: 'turned', finish: 'paper', color: '#fff1d8', profile: [[0.3, 1], [0.75, 1.5], [0.7, 2.1], [0.25, 2.6]] }, { shape: 'ball', size: 0.4, finish: 'glow', color: '#ffcf8f', at: [0, 1.7, 0] }],
      { size: 0.7, parts: [{ name: 'seat', shape: 'cylinder', size: [1.4, 0.12], finish: 'wood', color: '#c98f5c', at: [0, 1.4, 0] }, { shape: 'cylinder', size: [0.12, 1.4], finish: 'wood', color: '#c98f5c', at: [0, 0.7, 0], repeat: { count: 3, around: 0.5 } }, { shape: 'box', size: [0.1, 0.1, 0.9], finish: 'wood', color: '#8a5a36', at: [0.66, 1.5, 0], both: true }] }],
    sections: { top: { near: 0.7 }, lamp: { side: 1, near: 1, hour: 0.45 }, stool: { hour: 0.15 } },
  })],
  ['points', page('#e9e4da', '#20242a', [['top', 'left', 'Mara draws with numbers', 'Every work starts loose.'], ['mail', 'left', 'Say hello', 'The studio is open on Fridays.']], {
    place: 'air', accent: '#a93a22', points: { shapes: ['cloud', { text: 'MA' }, { outline: 'M0 0H10V4H4V10H0Z' }], colors: ['#20242a', '#a93a22'] }, sections: { top: { side: 1, shape: 1 }, mail: { shape: 2, turn: 20 } },
  })],
];
// What free models did to this page: panels over the scene, grey words, and values for phones beside the sections.
PAGES.push(['careless', PAGES.find(([n]) => n === 'row')![1].replace('</style>', '.say{background:rgba(255,255,255,.9);backdrop-filter:blur(8px);padding:8px;border-radius:12px}.say p{color:#7d7a70}[data-scene]:not(.shade)>.say{background:linear-gradient(rgba(44,44,44,.95),rgba(44,44,44,.85))!important}</style>').replace('"color":"#d2bd9c"', '"color":"#5d6f6b"').replace('"sections":{', '"sections":{"phone":{"lamp":{"near":0.9}},')]);
// What they did to the sea: sections without their mark, and sky, sea and mist built once more around a small pier.
PAGES.push(['festival', PAGES[1][1].replaceAll(' data-scene', '').replace('<body>', '<body><header><b>Low Tide</b><nav><a href="#top">Nights</a><a href="#come">Come</a></nav></header>').replace('"object":[', '"object":[{"name":"sea","shape":"box","size":[100,2,100],"finish":"glass","color":"#081420","at":[0,-1,0]},{"name":"sky","shape":"box","size":[200,100,200],"color":"#0a1628","at":[0,30,-50]},{"name":"mist","shape":"box","size":[40,3,40],"finish":"fabric","color":"#4a5a6a"},')]);
test('parts that float beside the object, and a first section without a title, are named; what may float is not', async () => {
  test.setTimeout(240_000);
  const root = mkdtempSync(path.join(os.tmpdir(), 'milo-site-'));
  const pier = (lamp: object) => page('#20313d', '#fff6e4', [['top', 'left', 'Low Tide', 'Music begins at dusk and ends when the tide turns.'], ['come', 'right', 'Come by boat', 'The last one leaves at two.']], {
    place: 'sea', color: '#35545f', object: [{ name: 'deck', shape: 'box', size: [4, 0.1, 1.5], at: [0, 0.05, 0] }, { name: 'post', shape: 'cylinder', size: [0.1, 1], at: [0, 0.6, 0] }, { name: 'pile', shape: 'cylinder', size: [0.2, 2], at: [-1.5, -1, 0], repeat: { count: 3, step: [1.5, 0, 0] } }, { name: 'lamp', shape: 'ball', size: 0.3, finish: 'glow', at: [0, 2.2, 0], ...lamp }],
    sections: { top: { side: 1, along: 0 }, come: { side: -1, along: 0.9 } },
  });
  try {
    await putKit(root, path.resolve('resources/sitekit'), { scene: true, fonts: ['fraunces', 'hanken-grotesk'], at: 'kit' });
    writeFileSync(path.join(root, 'index.html'), pier({}).replace('<h1>Low Tide</h1>', ''));
    const { faults } = (await lookOutside()(root))!;
    expect(faults.join('\n')).toMatch(/"lamp" floats beside the rest of the object/);
    expect(faults.join('\n')).toMatch(/the section “top” has no title/);
    writeFileSync(path.join(root, 'index.html'), pier({ float: true }));
    expect((await lookOutside()(root))!.faults).toEqual([]);
    // A glide over the sea takes the pier along, and a menu that the page forgot to fix stands over the scene.
    if (shots) for (const s of ['desktop', 'phone']) copyFileSync(path.join(root, '.milo', `scroll-${s}.jpg`), path.join(shots, `site-pier-${s}.jpg`));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test('a page that never starts its scene is named', async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'milo-site-'));
  try {
    await putKit(root, path.resolve('resources/sitekit'), { scene: true, fonts: ['fraunces'], at: 'kit' });
    writeFileSync(path.join(root, 'index.html'), PAGES[1][1].replace('const scene = site3d(', 'const start = () => site3d('));
    expect((await lookOutside()(root))!.faults.join('\n')).toMatch(/The 3D scene of this page never starts[^]*data-scene/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test('empty panels over the scene, and words that only pretend to be hidden, are named', async () => {
  test.setTimeout(240_000);
  const root = mkdtempSync(path.join(os.tmpdir(), 'milo-site-'));
  try {
    await putKit(root, path.resolve('resources/sitekit'), { scene: true, fonts: ['fraunces', 'hanken-grotesk'], at: 'kit' });
    writeFileSync(path.join(root, 'index.html'), PAGES[1][1].replace('</style>', '.panel{position:absolute;top:0;bottom:0;left:0;width:40%;background:#14232c}#sent{position:relative;z-index:2;display:grid}</style>').replaceAll('<div class="say">', '<div class="panel"></div><div class="say">').replace('</main>', '<div id="sent" hidden>Your message is on its way</div></main>'));
    const { faults } = (await lookOutside()(root))!;
    expect(faults.join('\n')).toMatch(/the panel “\.panel” is empty and covers \d+% of the window/);
    // The ready style keeps the promise of the attribute by itself.
    expect(faults.join('\n')).not.toMatch(/Your message/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test('on a phone, a menu of many links is one line with a button, and a page with its own button keeps it', async () => {
  test.setTimeout(240_000);
  const root = mkdtempSync(path.join(os.tmpdir(), 'milo-site-')), browser = await chromium.launch(process.env.MILO_CHROMIUM ? { executablePath: process.env.MILO_CHROMIUM } : process.platform === 'win32' ? { channel: 'msedge' } : {});
  const links = '<ul class="links"><li><a href="#top">Coffee</a></li><li><a href="#parts">Parts</a></li><li><a href="#night">Night</a></li></ul>';
  // What free models write: a menu that wraps over half the phone, always open.
  const open = (own = '') => PAGES[0][1].replace('</style>', 'header{position:fixed;inset:0 0 auto;background:#e8e2d0;z-index:10}.links{display:flex;flex-direction:column;gap:24px;padding:24px}</style>').replace('<body>', `<body><header><nav><a class="logo" href="#top">Mill</a>${own}${links}</nav></header>`);
  try {
    await putKit(root, path.resolve('resources/sitekit'), { scene: true, fonts: ['fraunces', 'hanken-grotesk'], at: 'kit' });
    writeFileSync(path.join(root, 'index.html'), open());
    writeFileSync(path.join(root, 'own.html'), open('<button type="button" aria-expanded="true">Links</button>'));
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await phone.goto(pathToFileURL(path.join(root, 'index.html')).href);
    const button = phone.getByRole('button', { name: 'Menu' }), link = phone.getByRole('link', { name: 'Night' });
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(link).toBeHidden();
    expect((await phone.locator('header').boundingBox())!.height).toBeLessThan(80);
    await button.click();
    await expect(link).toBeVisible();
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    if (shots) await phone.screenshot({ path: path.join(shots, 'site-menu-phone.png') });
    await phone.keyboard.press('Escape');
    await expect(link).toBeHidden();
    await expect(button).toBeFocused();
    await button.click();
    await link.click();
    await expect(link).toBeHidden();
    expect(phone.url()).toContain('#night');
    await phone.setViewportSize({ width: 1280, height: 800 });
    await expect(button).toBeHidden();
    await expect(link).toBeVisible();
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.goto(pathToFileURL(path.join(root, 'own.html')).href);
    await expect(phone.getByRole('button', { name: 'Links' })).toBeVisible();
    await expect(phone.locator('.kit-menu')).toHaveCount(0);
  } finally {
    await browser.close();
    rmSync(root, { recursive: true, force: true });
  }
});
for (const [name, html] of PAGES)
  test(`a page with the ready scene “${name}” passes Milo's own check, on both sizes, with less motion and without 3D`, async () => {
    test.setTimeout(240_000);
    const root = mkdtempSync(path.join(os.tmpdir(), 'milo-site-'));
    try {
      await putKit(root, path.resolve('resources/sitekit'), { scene: true, fonts: ['fraunces', 'hanken-grotesk'], at: 'kit' });
      writeFileSync(path.join(root, 'index.html'), html);
      const seen = (await lookOutside()(root))!;
      if (shots) for (const s of ['desktop', 'phone']) copyFileSync(path.join(root, '.milo', `scroll-${s}.jpg`), path.join(shots, `site-${name}-${s}.jpg`));
      expect(seen.faults).toEqual([]);
      expect(seen.text).not.toMatch(/site3d:/);
      // For a computer without 3D, the scene is kept as a picture beside the kit.
      for (const s of ['desktop', 'phone']) expect(statSync(path.join(root, 'kit', `ground-${s}.jpg`)).size).toBeGreaterThan(8000);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
