import { difference, filled, plain } from './look';
import { CAPTIONS, type Shape } from './shape';
import type { Stage } from './stage';

/** Looks at the words of a page as they stand at this moment. Runs inside the page. */
const WORDS = `(shape, spoken) => {
  const W = innerWidth, H = innerHeight, tall = shape === 'tall';
  const zone = ${JSON.stringify(CAPTIONS)}[shape];
  const out = [];
  const parts = [];
  const name = (t) => '“' + t.trim().replace(/\\s+/g, ' ').slice(0, 40) + '”';
  for (const e of document.body.querySelectorAll('*')) {
    if (parts.length > 400) break;
    if (e.closest('script,style')) continue;
    const texts = [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim());
    if (!texts.length || !e.checkVisibility({ visibilityProperty: true })) continue;
    let seen = 1;
    for (let p = e; p && p !== document.documentElement; p = p.parentElement) seen *= Number(getComputedStyle(p).opacity);
    if (seen < 0.5) continue;
    const range = document.createRange();
    const words = texts.map((n) => n.data).join(' ');
    for (const n of texts) {
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (r.width < 3 || r.height < 3 || r.right < 0 || r.bottom < 0 || r.left > W || r.top > H) continue;
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        let cut = false;
        for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflow !== 'visible') { const b = p.getBoundingClientRect(); if (x < b.left || x > b.right || y < b.top || y > b.bottom) cut = true; }
        if (!cut) parts.push({ e, words, r });
      }
    }
  }
  const said = new Set();
  const tell = (k, t) => { if (!said.has(k) && out.length < 8) { said.add(k); out.push(t); } };
  for (const { words, r } of parts) {
    if (r.left < -4 || r.right > W + 4 || r.top < -4 || r.bottom > H + 4) tell('out' + words, 'The words ' + name(words) + ' are cut off at the edge of the picture.');
    else if (r.left < 36 || r.right > W - 36) tell('edge' + words, 'The words ' + name(words) + ' stand too near to the side of the picture.');
    if (spoken && r.bottom > zone[0] + 6 && r.top < zone[1] - 6) tell('cap' + words, 'The words ' + name(words) + ' stand where the captions are, from ' + zone[0] + ' to ' + zone[1] + ' pixels from the top.');
    if (tall && r.top > 1480) tell('low' + words, 'The words ' + name(words) + ' stand so low that the apps cover them.');
    if (r.height < (tall ? 34 : 28)) tell('small' + words, 'The words ' + name(words) + ' are too small to read: ' + Math.round(r.height) + ' pixels high.');
  }
  // Words painted on a canvas are no words of the page, so a strip of canvas where the captions stand is taken for them.
  if (spoken) for (const c of document.querySelectorAll('canvas')) {
    const b = c.getBoundingClientRect();
    if (b.height > 0 && b.height < 320 && b.bottom > zone[0] + 6 && b.top < zone[1] - 6 && c.checkVisibility({ visibilityProperty: true })) tell('canvas', 'A canvas stands where the captions are. Milo writes the captions itself: take yours away.');
  }
  for (let i = 0; i < parts.length; i++) for (let k = i + 1; k < parts.length; k++) {
    const a = parts[i], b = parts[k];
    if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e)) continue;
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > 6 && h > Math.min(a.r.height, b.r.height) * 0.3) tell('over' + a.words + b.words, 'The words ' + name(a.words) + ' and ' + name(b.words) + ' lie on top of each other.');
  }
  return out;
}`;

/** What is wrong with a scene, whoever judges its look. Milo measured each one. */
export async function measure(stage: Stage, shape: Shape, seconds: number, spoken: boolean): Promise<string[]> {
  const faults: string[] = [];
  const at = [0, 0.3, 0.6, 0.94].map((p) => p * seconds);
  const seen: Buffer[] = [];
  const said: string[][] = [];
  for (const t of at) {
    seen.push((await stage.at(t)).pixels);
    said.push(await stage.ask<string[]>(`(${WORDS})(${JSON.stringify(shape)}, ${spoken})`));
  }
  if (plain(seen[3])) faults.push('The picture is empty at the end of the scene.');
  else if (plain(seen[0])) faults.push('The first picture is empty. Something has to be there from the start.');
  // An upright picture has a lot of room below its captions. Left bare, it looks unfinished.
  if (shape === 'tall' && !plain(seen[3]) && plain(seen[3].subarray(Math.floor(seen[3].length * 0.7 / 4) * 4))) faults.push('Everything below the captions is empty, so the picture looks half finished. Let the scene go on down there: the ground, a table, a landscape, or the large lower part of the drawing.');
  // Seen on a phone, a small drawing in the middle of nothing says nothing.
  const [top, low] = shape === 'tall' ? [140, 1090] : [80, 890];
  const wide = Math.max(...seen.slice(1).map((s) => filled(s, stage.width, top, low)));
  if (!plain(seen[3]) && wide < (shape === 'tall' ? 0.55 : 0.4)) faults.push(`The drawing is too small: it takes up only ${Math.round(wide * 100)}% of the width, and the rest of the picture is bare. Make the main thing much larger, so that it fills most of the room above the captions, and give it a place to be in.`);
  if (![1, 2, 3].some((i) => difference(seen[i - 1], seen[i]) > 0.0008)) faults.push('Nothing moves in the whole scene.');
  // Words on their way in may stand anywhere for a moment. What is wrong at the end, or twice, is wrong.
  for (const f of new Set(said.flat())) if (said[3].includes(f) || said.filter((s) => s.includes(f)).length > 1) faults.push(f);
  return [...new Set([...stage.faults.slice(0, 4), ...faults])].slice(0, 10);
}
