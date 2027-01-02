import { back, bounce, clamp, ease, mix, out, scatter, span, type Stage, type Who, type World } from './art';

/** What a film is told from outside: an answer that was given in the popup, and since when. */
export type Said = { answer?: 'yes' | 'no'; at?: number };
export type Film = {
  /** How long one round is, in seconds. */
  seconds: number;
  /** The moment that says most, for those who want no movement. */
  still: number;
  once?: boolean;
  draw: (s: Stage, t: number, said: Said) => void;
};
const ground = (s: Stage) => s.H - 9;
const scene = (s: Stage, t: number) => {
  s.box(s.w.sky, 0, 0, s.W, s.H);
  if (!s.i.light) s.stars(t, s.H - 12);
  s.hills(s.w, ground(s), t * 3);
  s.ground(s.w, ground(s));
};
const sheet = (s: Stage, x: number, y: number, w: number, h: number) => {
  s.card(s.w.cardTop, x, y, w, h);
  s.card(s.w.card, x + 1, y + 1, w - 2, h - 2);
};
const pop = (s: Stage, x: number, y: number, w: number, h: number, k: number) => {
  if (k <= 0) return false;
  const q = back(k), W = w * q, H = h * q;
  sheet(s, x + (w - W) / 2, y + (h - H) / 2, W, H);
  return k > 0.75;
};
const spark = (s: Stage, x: number, y: number, t: number, colour = '#f0bd4a', n = 10, far = 16) => {
  const k = span(t, 0, 0.9);
  if (k <= 0 || k >= 1) return;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + 0.3, r = out(k) * far * (0.6 + scatter(i) * 0.6);
    s.box(i % 3 ? colour : s.i.belly, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8 + k * k * 8, k < 0.5 ? 2 : 1, k < 0.5 ? 2 : 1);
  }
};

/* ------------------------------------------------------------------------------------------------ the opening */

/** The words of the opening, and when they stand there. */
export const WORDS: { from: number; to: number; text: string }[] = [
  { from: 6.5, to: 9.2, text: 'Hi. I’m Milo.' },
  { from: 12, to: 14, text: 'I live on your computer.' },
  { from: 14.5, to: 17.9, text: 'Your AI tools are all over the place.' },
  { from: 18.4, to: 21, text: 'I bring them together.' },
  { from: 21.5, to: 25.6, text: 'You say what you want. We build it.' },
];
/** The light changes from 9.5 to 12. Nothing is written in that time, because no colour can be read on both. */
export const DAY_FROM = 11;
const REST = 1.6;
export const INTRO_SECONDS = 28.6;
const EGG = ['....eeee....', '..eeeeeeee..', '.eeesseeeee.', '.eeesseeeee.', 'eeeeeeeeesse', 'eeeeeeeeesse', 'esseeeeeeeee', 'esseeeseeeee', 'eeeeesseeeed', '.eeeeeeeeed.', '.deeeeeeedd.', '..dddddddd..'];
const CRACK: [number, number][] = [[6, 4], [5, 5], [6, 6], [7, 6], [8, 7], [4, 6], [3, 7], [9, 6], [10, 7], [2, 6], [1, 7], [6, 3], [7, 2]];
type Kind = 'chat' | 'code' | 'shell' | 'page' | 'notes' | 'film';
const KINDS: Kind[] = ['chat', 'code', 'page', 'shell', 'notes', 'film'];
const BY: (Who | null)[] = ['codex', 'claude-code', null, 'cursor', null, 'opencode'];
function pane(s: Stage, kind: Kind, x: number, y: number, w: number, h: number, t: number, bar = true) {
  const d = s.i.night, W = Math.max(8, w), H = Math.max(6, h);
  s.card('#0a0d0c', x + 1, y + 1, W, H);
  s.card(d.cardTop, x, y, W, H);
  s.box(d.card, x + 1, y + (bar ? 5 : 1), W - 2, H - (bar ? 6 : 2));
  if (bar) for (let i = 0; i < 3; i++) s.box(['#e0635c', '#f0bd4a', s.i.body][i], x + 3 + i * 3, y + 2, 2, 1);
  const a = x + 4, b = y + (bar ? 8 : 4), iw = W - 8, ih = H - (bar ? 11 : 7);
  const rows = Math.max(1, Math.floor(ih / 3));
  if (kind === 'chat') for (let i = 0; i < Math.min(rows, 5); i++) s.box(i % 2 ? d.line : s.i.body, i % 2 ? a : a + iw * 0.4, b + i * 4, iw * (i % 2 ? 0.75 : 0.6), 2);
  if (kind === 'code') for (let i = 0; i < rows; i++) s.box([s.i.spikes, '#f0bd4a', s.i.body, d.soft][i % 4], a + (i % 3) * 3, b + i * 3, iw * (0.3 + scatter(i, 2) * 0.45), 1);
  if (kind === 'shell') for (let i = 0; i < rows; i++) (s.box(s.i.body, a, b + i * 3, 2, 1), s.box(d.soft, a + 4, b + i * 3, iw * (0.25 + scatter(i, 4) * 0.4) * (i === rows - 1 ? (t * 0.8) % 1 : 1), 1));
  if (kind === 'page') (s.box(s.i.spikes, a, b, iw, Math.max(2, ih * 0.5)), s.box('#f0bd4a', a + iw * 0.7, b + 2, 3, 3), s.lines(d.soft, a, b + ih * 0.5 + 3, [iw * 0.8, iw * 0.5]));
  if (kind === 'notes') for (let i = 0; i < 7; i++) s.box(i % 3 ? d.soft : '#f0bd4a', a + scatter(i, 1) * iw, b + scatter(i, 9) * ih, i % 3 ? 1 : 2, i % 3 ? 1 : 2);
  if (kind === 'film') (s.box('#14231b', a, b, iw, ih), s.part(['r..', 'rr.', 'rrr', 'rr.', 'r..'], a + iw / 2 - 1, b + ih / 2 - 2));
}
/** What the agents build in the window: a small website, block by block. */
function site(s: Stage, x: number, y: number, w: number, h: number, k: number) {
  const cell = 4, cols = Math.ceil(w / cell), rows = Math.ceil(h / cell), all = cols * rows, d = s.i.day;
  s.g.save();
  s.g.beginPath();
  s.g.rect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  s.g.clip();
  for (let i = 0; i < all; i++) {
    const c = i % cols, r = rows - 1 - Math.floor(i / cols), q = clamp(k * (all + 24) - i - scatter(i) * 14, 0, 9) / 9;
    if (!q) continue;
    const top = y + r * cell - (1 - bounce(q)) * (r * cell + 14);
    if (top < y - 1) continue;
    const u = c / cols, v = r / rows, hill = 0.44 + Math.sin(u * 5) * 0.08;
    const colour = v < 0.14 ? (u < 0.1 && v > 0.03 && v < 0.11 ? s.i.body : u > 0.72 && c % 2 ? d.line : d.card) : v < 0.66 ? (Math.hypot(u - 0.78, ((v - 0.32) * h) / w) < 0.1 ? '#f0bd4a' : v > hill ? s.i.body : s.i.spikes) : v > 0.72 && v < 0.94 && c % Math.ceil(cols / 3) ? d.cardTop : d.card;
    s.box(colour, x + c * cell, top, cell, cell);
  }
  s.g.restore();
}
function intro(s: Stage, real: number) {
  const t = real < 12 ? real : Math.max(12, real - REST);
  const { W, H } = s, tall = H > W, gy = Math.round(H * (tall ? 0.78 : 0.84)), cx = Math.round(W / 2), { night, day } = s.i;
  const mx = Math.round(mix(cx, tall ? cx - 34 : cx - Math.min(118, W * 0.37), ease(span(t, 12.4, 13.4))));
  const land = (w: World) => {
    s.box(w.sky, 0, 0, W, H);
    if (w === night) s.stars(t, gy - 10, span(t, 0, 1.6));
    else {
      const sun = ease(span(t, 9.6, 12)), sx = W * (tall ? 0.84 : 0.91), sy = mix(gy, H * (tall ? 0.08 : 0.13), sun);
      for (let j = -8; j <= 8; j++) { const r = Math.sqrt(72 - j * j); if (r > 0) s.box('#f0bd4a', sx - r, sy + j, r * 2, 1); }
      for (let c = 0; c < 4; c++) { const x = ((scatter(c, 7) * W + t * (2 + c)) % (W + 50)) - 30, y = H * (c % 2 ? 0.05 : 0.34) + scatter(c, 3) * 12; s.box('#ffffff', x, y + 3, 26, 4); s.box('#ffffff', x + 5, y, 14, 7); }
    }
    s.hills(w, gy, t * 1.2);
    s.ground(w, gy);
  };
  land(night);
  // A star falls, and where it lands there is an egg.
  const fall = span(t, 0.9, 2.3);
  if (fall > 0 && fall < 1) {
    const k = fall * fall;
    for (let i = 0; i < 16; i++) {
      const q = Math.max(0, k - i * 0.022), x = mix(cx - W * 0.34, cx, q), y = mix(-6, gy - 6, q);
      s.g.globalAlpha = 1 - i / 16;
      s.box(i < 3 ? '#ffffff' : night.star, x, y, i < 3 ? 2 : 1, i < 3 ? 2 : 1);
    }
    s.g.globalAlpha = 1;
  }
  spark(s, cx, gy - 4, t - 2.25, night.star, 18, 30);
  if (t > 2.3 && t < 5.75) {
    const knock = [3.5, 4.3, 5].filter((at) => t > at).length, since = t - [2.3, 3.5, 4.3, 5][knock], swing = knock ? Math.sin(since * 34) * Math.max(0, 1 - since * 1.9) * 2.4 : 0;
    const h = t < 2.6 ? back(span(t, 2.3, 2.7)) : 1, glow = span(t, 5, 5.7);
    EGG.forEach((row, j) => { for (let i = 0; i < 12; i++) if (row[i] !== '.') s.box(row[i] === 's' ? s.i.spikes : row[i] === 'd' ? s.i.shade : s.i.belly, cx - 12 + i * 2 + swing * (1 - j / 12), gy - (12 - j) * 2 * h, 2, 2); });
    CRACK.slice(0, [0, 4, 9, 13][knock]).forEach(([i, j]) => s.box(glow > 0.3 ? '#fff6d8' : '#14231b', cx - 12 + i * 2 + swing * (1 - j / 12), gy - (12 - j) * 2, 2, 2));
  }
  // Out he comes, and the light with him.
  const burst = t - 5.7;
  if (burst > 0 && burst < 1.4) {
    const r = out(span(burst, 0, 1.3)) * W * 0.6;
    for (let i = 0; i < 130; i++) { const a = i * 2.39996, q = r * (0.72 + scatter(i) * 0.34); s.g.globalAlpha = 1 - span(burst, 0.2, 1.3); s.box(i % 4 ? night.star : '#f0bd4a', cx + Math.cos(a) * q, gy - 14 + Math.sin(a) * q * 0.7, 2, 2); }
    s.g.globalAlpha = 1;
    for (let i = 0; i < 9; i++) { const v = (i - 4) * 9, k = span(burst, 0, 1.1); s.box(i % 2 ? s.i.belly : s.i.spikes, cx + v * k * 1.6, Math.min(gy - 2, gy - 16 - k * 46 * (0.6 + scatter(i)) + k * k * 78), 4, 3); }
  }
  // The day spreads over the land from him.
  s.spread(cx, gy - 16, ease(span(t, 9.5, 12)) * Math.hypot(W, H) * 1.05, 70, () => (s.forgetLate(), land(day)));
  // Six windows of six programs fly about, and then become one.
  const bw = tall ? W - 14 : Math.min(W * 0.52, 176), bh = tall ? Math.round(H * 0.34) : Math.min(Math.round(H * 0.54), 116), bx = tall ? 7 : Math.round(cx - bw / 2 + 14), by = gy - bh - (tall ? 36 : 12);
  const join = ease(span(t, 16.5, 17.5)), one = span(t, 17.5, 18.1);
  if (t > 12.4) {
    const cols = tall ? 2 : 3, rows = 6 / cols;
    if (one > 0) { s.card('#0a0d0c', bx + 2, by + 2, bw, bh); s.card(night.cardTop, bx, by, bw, bh); for (let i = 0; i < 3; i++) s.box(['#e0635c', '#f0bd4a', s.i.body][i], bx + 5 + i * 4, by + 3, 2, 2); }
    if (one < 1)
      for (let i = 0; i < 6; i++) {
        const go = span(t, 12.5 + i * 0.16, 13.5 + i * 0.16);
        if (!go) continue;
        const a = i * 1.047 + t * 0.55, w0 = tall ? 42 : 50, h0 = tall ? 30 : 34;
        const ox = cx + Math.cos(a) * W * (tall ? 0.3 : 0.33) - w0 / 2 + Math.sin(t * 2 + i) * 3, oy = gy - (tall ? 76 : 68) + Math.sin(a) * (tall ? 44 : 30) - h0 / 2 + Math.cos(t * 2.3 + i * 2) * 3;
        const fx = mix(i % 2 ? W + 60 : -60, ox, back(go)), fy = mix(H * (0.35 + scatter(i, 8) * 0.3), oy, out(go));
        const c = i % cols, r = Math.floor(i / cols), sw = (bw - 4) / cols, sh = (bh - 10) / rows;
        const px = mix(fx, bx + 2 + c * sw, join), py = mix(fy, by + 8 + r * sh, join), pw = mix(w0, sw, join);
        pane(s, KINDS[i], px, py, pw, mix(h0, sh, join), t, join < 0.9);
        if (BY[i]) { const size = 12 * (1 - join); if (size > 2) s.mark(BY[i]!, px + pw - size * 0.65, py - size * 0.45, size); }
      }
    else {
      // One window: a list at the side, and the page that grows.
      const side = tall ? 20 : 34;
      s.box(night.card, bx + 2, by + 8, side, bh - 10);
      for (let i = 0; i < Math.floor((bh - 18) / 7); i++) s.card(i === 1 ? s.i.shade : night.cardTop, bx + 4, by + 11 + i * 7, side - 4 - (i % 3) * 3, 4);
      s.box(night.sky, bx + side + 4, by + 8, bw - side - 6, bh - 10);
      site(s, bx + side + 4, by + 8, bw - side - 6, bh - 10, span(t, 20, 22.9));
    }
    spark(s, bx + bw / 2, by + bh / 2, t - 17.5, '#f0bd4a', 26, bw * 0.6);
  }
  if (t > 18.6) {
    const side: [Who, number, number][] = tall ? [['codex', cx + 8, 1], ['claude-code', cx + 42, 1]] : [['codex', bx + bw + 22, 1], ['claude-code', bx + bw + 48, 1], ['opencode', bx + bw + 74, 1]];
    side.forEach(([who, x], i) => {
      const k = ease(span(t, 18.7 + i * 0.25, 20 + i * 0.25));
      if (x < W - 4) s.robot(who, t, mix(W + 24, x, k), gy + 1, { walks: k < 1, busy: k === 1 && t < 23.6, holds: k === 1 ? (['wrench', 'pad', 'glass'] as const)[i] : undefined });
    });
  }
  if (t > 5.7) {
    const walks = t > 12.4 && t < 13.4;
    const move = t < 6.5 ? 'stretch' : t < 9.2 ? 'wave' : t < 10.6 ? 'yay' : t < 12.4 ? 'idle' : walks ? 'run' : t < 14.6 ? 'shock' : t < 16.5 ? 'puzzled' : t < 17.5 ? 'plane' : t < 19.2 ? 'yay' : t < 23.4 ? 'build' : 'dance';
    s.milo(move, real, mx, gy + 1 - (t < 6.3 ? Math.sin(span(t, 5.7, 6.3) * 3.14) * 18 : 0), { left: walks });
  }
  // Near while he hatches; then the camera draws back, and the land is there.
  s.zoom(cx, gy + 1, t < 8 ? mix(1, 3, ease(span(t, 1.7, 3))) : mix(3, 1, ease(span(t, 8.9, 10.9))), 0.84);
  // At the end the film opens, and Milo himself stands behind it.
  if (t > 24.4) s.spread(mx, gy - 14, ease(span(t, 24.5, 26.7)) * Math.hypot(W, H) * 1.3, 80, () => (s.forgetLate(), s.g.clearRect(0, 0, W, H)));
}

/* -------------------------------------------------------------------------------------- small films in popups */

const ask: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, r = s.W - 20;
  const typed = span(t, 0.5, 2), sent = span(t, 2.3, 3.1), thinks = t > 3.1 && t < 4.4, answer = span(t, 4.4, 6.4);
  s.milo(t < 2.1 ? 'laptop' : t < 3 ? 'salute' : t > 6.2 ? 'yay' : 'idle', t, 16, g);
  s.robot('codex', t, r, g, { busy: thinks || (answer > 0 && answer < 1) });
  if (t < 2.4 && pop(s, 38, 8, 50, 13, span(t, 0.1, 0.5))) s.lines(s.w.text, 42, 12, [38, 20], typed, 4);
  if (sent > 0 && sent < 1) s.part('plane', mix(40, r - 12, ease(sent)), 30 - Math.sin(sent * 3.14) * 18);
  if (thinks) for (let i = 0; i < 3; i++) s.box(s.w.text, r - 4 + i * 4, 24 - (Math.floor(t * 6) % 3 === i ? 1 : 0), 2, 2);
  if (t > 4.3 && pop(s, 32, 4, 60, 38, span(t, 4.3, 4.7))) {
    s.lines(s.w.text, 36, 9, [44, 34], answer, 3);
    for (let i = 0; i < 6; i++) { const h = [5, 9, 7, 13, 11, 17][i] * out(span(t, 5 + i * 0.12, 5.6 + i * 0.12)); s.box(i === 5 ? s.i.accent : s.w.line, 37 + i * 8, 38 - h, 5, h); }
  }
};
const helpers: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, n = Math.floor(t / 2) % 3, k = ease(span(t % 2, 0, 0.45)), at = [54, 80, 106], x = mix(at[(n + 2) % 3], at[n], k);
  (['codex', 'claude-code', 'opencode'] as Who[]).forEach((who, i) => {
    const on = i === n && k > 0.8, y = g - (on ? 5 : 0);
    if (on) (s.box(s.w.edge, at[i] - 11, g - 5, 22, 5), s.box(s.i.accent, at[i] - 11, g - 5, 22, 1));
    s.robot(who, t + i, at[i], y, { busy: on });
  });
  s.part(['aaaaa', '.aaa.', '..a..'], x - 2, 18 + Math.sin(t * 6), { a: s.i.accent });
  if (n === 2 && k > 0.8) { const c = span(t % 2, 0.5, 1.2); s.g.globalAlpha = 1 - span(t % 2, 1.5, 2); s.part('heart', 106 + 8, 20 - c * 8); s.g.globalAlpha = 1; }
  s.milo('plan', t, 17, g);
};
const approve: Film['draw'] = (s, t, said) => {
  scene(s, t);
  const g = ground(s) + 1, since = said.answer ? t - (said.at || 0) : 0, yes = said.answer === 'yes', open = yes ? ease(span(since, 0, 0.4)) : 0, walk = yes ? ease(span(since, 0.3, 1.7)) : said.answer ? -ease(span(since, 0.4, 2)) : 0;
  const rx = walk >= 0 ? mix(96, 62, walk) : mix(96, 150, -walk), drop = span(since, 1.8, 2.3);
  // The folder, and the gate before it.
  s.card(s.i.shade, 36, g - 17, 9, 4); s.card(s.i.shade, 36, g - 15, 22, 15); s.card(s.i.body, 35, g - 11, 24, 11);
  if (drop > 0 && drop < 1) s.part('paper', 44, mix(g - 34, g - 15, drop * drop));
  if (yes) (s.card(s.i.body, 35, g - 11, 24, 11), since > 2.3 && s.tick(44, g - 9, s.i.belly), spark(s, 47, g - 18, since - 2.3));
  s.box(s.w.line, 76, g - 18, 3, 18); s.box('#f0bd4a', 75, g - 20, 5, 3);
  for (let i = 0; i < 7; i++) s.box(i % 2 ? '#f6f3e8' : '#e0635c', 77 - Math.cos(open * 1.45) * i * 3, g - 14 - Math.sin(open * 1.45) * i * 3, 4, 3);
  s.robot('codex', t, rx, g, { walks: walk !== 0 && Math.abs(walk) < 1, holds: drop ? undefined : 'paper', left: true });
  if (!said.answer) s.part('bang', 95, 10 + (Math.floor(t * 3) % 2));
  s.milo(!said.answer ? 'ask' : yes ? (since > 2.3 ? 'yay' : 'salute') : 'salute', t, 15, g, { look: 'helmet' });
};
const build: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, floors = 4, x = 54, w = 32, k = span(t, 0.6, 6), done = Math.floor(k * floors * 5 + 0.001);
  for (let i = 0; i < floors * 5; i++) {
    const q = clamp(k * floors * 5 - i), f = Math.floor(i / 5), c = i % 5, y = g - (f + 1) * 9;
    if (!q) continue;
    s.card(f % 2 ? s.i.body : s.i.shade, x + c * 6.4, mix(-10, y, bounce(clamp(q * 1.1))), 6, 9);
    if (q === 1 && c % 2) s.box('#f6cf6a', x + c * 6.4 + 2, y + 3, 2, 3);
  }
  // The crane holds the next part.
  const swing = Math.sin(t * 1.6) * 10, cy = 5;
  s.box('#f0bd4a', x + w + 9, cy, 2, g - cy); s.box('#f0bd4a', x - 6, cy, w + 24, 2);
  for (let i = 0; i < 9; i++) s.box(s.w.sky, x + w + 9, cy + 4 + i * 5, 1, 2);
  if (done < floors * 5) (s.box(s.w.line, x + 15 + swing, cy + 2, 1, 7), s.card(s.i.spikes, x + 12 + swing, cy + 9, 7, 5));
  s.robot('claude-code', t, x - 16, g, { busy: k < 1, holds: 'wrench' });
  s.robot('codex', t + 0.4, x + w + 23, g, { busy: k < 1, holds: k > 0.75 ? 'glass' : undefined });
  if (t > 6.1) (pop(s, x + 9, g - 32, 15, 13, span(t, 6.1, 6.5)) && s.tick(x + 13, g - 28, s.i.accent), spark(s, x + 16, g - 26, t - 6.2, '#f0bd4a', 16, 30));
  s.milo(t > 6.1 ? 'yay' : k > 0.5 ? 'plan' : 'build', t, 13, g, { look: 'helmet' });
};
const video: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, big = ease(span(t, 3.8, 4.5)), colours = [s.i.spikes, '#f0bd4a', '#c2784e', s.i.accent];
  const frame = (i: number, x: number, y: number, w: number, h: number, q: number) => {
    s.card('#0c100e', x, y, w, h);
    s.g.save(); s.g.beginPath(); s.g.rect(x + 1, y + 1, (w - 2) * q, h - 2); s.g.clip();
    s.box(colours[i], x + 1, y + 1, w - 2, h - 2);
    const hz = Math.round(h * 0.7);
    s.box('#fff6d8', x + w * (0.2 + i * 0.2), y + 3, Math.max(2, w / 9), Math.max(2, w / 9));
    for (let k = 0; k < w; k++) s.box(s.i.shade, x + k, y + hz - Math.sin((k + i * 14) * (7 / w)) * h * 0.1, 1, h);
    s.g.restore();
  };
  if (big < 1) for (let i = 0; i < 4; i++) frame(i, 36 + i * 21, mix(8, -24, big), 19, 15, span(t, 0.5 + i * 0.75, 1.2 + i * 0.75));
  if (big < 1 && t < 3.8) { const i = clamp(Math.floor((t - 0.5) / 0.75), 0, 3); s.part('pencil', 36 + i * 21 + 4 + ((t * 22) % 12), 9 + Math.sin(t * 20) * 3); }
  if (big > 0) {
    const y = mix(70, 4, big), i = Math.floor((t - 4.4) / 1.05) % 4, n = i < 0 ? 0 : i;
    frame(n, 42, y, 72, 42, 1);
    s.g.save(); s.g.beginPath(); s.g.rect(43, y + 1, 70, 40); s.g.clip();
    s.milo(['run', 'dance', 'love', 'wave'][n] as 'run', t, 42 + 20 + ((t - 4.4) * 9) % 40, y + 34);
    s.g.restore();
    s.box(s.w.line, 42, y + 44, 72, 2); s.box(s.i.accent, 42, y + 44, 72 * span(t, 4.4, 8.6), 2);
  }
  s.milo(t < 3.8 ? 'write' : 'sing', t, 15, g, { look: 'beret' });
};
const SKY: [number, number][] = Array.from({ length: 30 }, (_, i) => [34 + scatter(i, 1) * 84, 5 + scatter(i, 2) * 38]);
const memory: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, n = Math.floor(span(t, 0.4, 4.6) * SKY.length), found = span(t, 5.2, 5.9);
  const near = (i: number) => SKY.slice(0, i).map((p, j) => [Math.hypot(p[0] - SKY[i][0], p[1] - SKY[i][1]), j]).sort((a, b) => a[0] - b[0]).slice(0, 2).map((p) => p[1]);
  const lit = new Set([7, ...near(7), 12, ...near(12)]);
  for (let i = 1; i < n; i++) for (const j of near(i)) {
    const [a, b] = [SKY[i], SKY[j]], far = Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])), on = found > 0 && lit.has(i) && lit.has(j);
    for (let k = 0; k < far; k += 2) s.box(on ? s.i.accent : s.w.line, mix(a[0], b[0], k / far), mix(a[1], b[1], k / far));
  }
  for (let i = 0; i < n; i++) { const [x, y] = SKY[i], on = found > 0 && lit.has(i), r = on ? 3 : i % 5 ? 1 : 2; s.box(on ? '#f0bd4a' : i % 3 ? s.i.spikes : s.i.accent, x - r / 2, y - r / 2, r, r); }
  if (n < SKY.length && n > 0) { const k = (t * 2.6) % 1; s.box('#f0bd4a', mix(24, SKY[n][0], k), mix(g - 16, SKY[n][1], out(k)), 2, 2); }
  s.milo(t < 4.8 ? 'write' : found < 1 ? 'test' : 'love', t, 15, g, { look: 'glasses' });
};
const daily: Film['draw'] = (s, t) => {
  const day = (t / 4) % 1, light = day < 0.62, w = light ? s.i.day : s.i.night, g = ground(s) + 1, a = (light ? day / 0.62 : (day - 0.62) / 0.38) * 3.14;
  s.box(w.sky, 0, 0, s.W, s.H);
  if (!light) s.stars(t, s.H - 12);
  const sx = s.W / 2 - Math.cos(a) * s.W * 0.45, sy = s.H - 10 - Math.sin(a) * (s.H - 18);
  for (let j = -5; j <= 5; j++) { const r = Math.sqrt(30 - j * j); s.box(light ? '#f0bd4a' : '#e8ecd8', sx - r, sy + j, r * 2, 1); }
  if (!light) for (let j = -4; j <= 4; j++) { const r = Math.sqrt(22 - j * j); s.box(w.sky, sx - r + 3, sy + j - 1, r * 2, 1); }
  s.hills(w, ground(s)); s.ground(w, ground(s));
  // Milo's house, and the paper that comes each morning.
  const hx = 12;
  s.card(s.i.shade, hx + 3, g - 24, 28, 24); for (let i = 0; i < 9; i++) s.box(s.i.body, hx + 17 - i * 2, g - 33 + i, i * 4 + 1, 1); s.card('#7a5a3a', hx + 13, g - 13, 8, 13); s.box(light ? '#cfe9f5' : '#f6cf6a', hx + 23, g - 19, 5, 5);
  const come = span(day, 0.06, 0.3), go = span(day, 0.38, 0.6);
  if (light) s.robot('opencode', t, go ? mix(70, 150, go) : mix(150, 70, come), g, { walks: (come > 0 && come < 1) || go > 0, holds: come < 1 ? 'paper' : undefined, left: !go });
  if (come >= 1) s.part('paper', hx + 36, g - 5);
  if (light) s.milo(come >= 1 ? 'read' : 'coffee', t, hx + 42, g, {}); else s.part('zs', hx + 34, g - 34 - ((t * 3) % 4), { w: '#ffffff' });
};
const screen = (s: Stage, x: number, y: number, w: number, h: number) => { s.card('#0c100e', x, y, w, h); s.box(s.i.night.card, x + 2, y + 2, w - 4, h - 4); };
const pocket: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, d = s.i.night, same = span(t, 1, 1.4), ok = span(t, 2.3, 2.7), linked = t > 3, hop = span(t, 3.3, 4.1), back_ = span(t, 5.4, 6.2);
  screen(s, 18, g - 34, 46, 29); s.box(s.w.line, 14, g - 5, 54, 3); s.box(s.w.edge, 14, g - 2, 54, 2);
  screen(s, 94, g - 40, 23, 39); s.box('#3b4a4d', 102, g - 38, 7, 1);
  if (!linked) {
    if (same > 0) (s.digits('379 365', 28, g - 24, s.i.belly), s.digits('379', 100, g - 28, s.i.belly), s.digits('365', 100, g - 21, s.i.belly));
    if (ok > 0) (s.card(s.i.body, 36, g - 16, 11, 9), s.tick(38, g - 14, '#14231b'));
    for (let i = 0; i < 5; i++) s.box((Math.floor(t * 8) % 5 === i) === same < 1 ? s.i.accent : s.w.line, 67 + i * 5, g - 20, 3, 2);
  } else {
    s.milo('wave', t, 106, g - 5);
    if (hop > 0) s.card(s.i.body, 30, g - 29, 20 * (hop === 1 ? 1 : 0), 4);
    if (t > 4.4) s.lines(d.soft, 24, g - 21, [30, 24, 16], span(t, 4.4, 5.3), 4);
    const fly = (k: number, from: number, to: number, c: string) => k > 0 && k < 1 && s.card(c, mix(from, to, ease(k)), g - 32 - Math.sin(k * 3.14) * 16, 12, 6);
    fly(hop, 98, 34, s.i.body); fly(back_, 34, 98, s.i.spikes);
    if (t > 6.2) spark(s, 106, g - 30, t - 6.2);
  }
};
const swipe: Film['draw'] = (s, t) => {
  scene(s, t);
  const d = s.i.night, x = 44, y = 3, w = 38, h = s.H - 5, k = ease(span(t, 0.9, 1.8)) * (1 - ease(span(t, 3.3, 4)));
  screen(s, x, y, w, h);
  s.lines(d.soft, x + 7, y + 13, [20, 24, 12], 1, 5); s.card(s.i.shade, x + 16, y + 30, 17, 5); s.card(d.cardTop, x + 4, y + h - 13, w - 8, 9);
  s.g.save(); s.g.beginPath(); s.g.rect(x + 2, y + 2, w - 4, h - 4); s.g.clip();
  const dx = x + 2 - 27 * (1 - k);
  s.box(d.cardTop, dx, y + 2, 27, h - 4);
  for (let i = 0; i < 6; i++) s.card(i === 1 ? s.i.shade : d.line, dx + 3, y + 8 + i * 8, 20 - (i % 3) * 4, 4);
  s.g.restore();
  const fx = x + 5 + 27 * k, press = (t > 0.6 && t < 1.9) || (t > 3.1 && t < 4);
  s.g.globalAlpha = press ? 0.95 : 0.5; s.card('#ffffff', fx, y + 34, 6, 6); s.g.globalAlpha = 1;
  s.milo(k > 0.9 ? 'wave' : 'idle', t, 20, ground(s) + 1);
};
/** You ask Milo; he hands it to an agent, who works with the folder; he looks at it and brings it back. */
const system: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, a = ease(span(t, 0.4, 1.3)), b = ease(span(t, 2, 2.9)), work = t > 2.9 && t < 5.2, c = ease(span(t, 5.2, 6.1)), d = ease(span(t, 7, 7.9));
  screen(s, 4, g - 24, 24, 17); s.box(s.w.line, 14, g - 7, 4, 5); s.box(s.w.edge, 8, g - 2, 16, 2);
  if (d === 1) s.tick(12, g - 19, s.i.belly); else s.lines(s.i.belly, 8, g - 19, [14, 9], span(t, 0, 0.5), 4);
  s.card(s.i.shade, 104, g - 14, 8, 4); s.card(s.i.shade, 104, g - 12, 18, 12); s.card(s.i.body, 103, g - 9, 20, 9);
  s.robot('codex', t, 88, g, { busy: work, holds: work ? 'wrench' : undefined });
  s.milo(t < 2 ? 'idle' : t < 5.2 ? 'plan' : t < 7 ? 'test' : 'yay', t, 54, g);
  const fly = (k: number, from: number, to: number, what: 'plane' | 'paper') => { if (k > 0 && k < 1) s.part(what, mix(from, to, k), g - 34 - Math.sin(k * 3.14) * 12); };
  fly(a, 20, 50, 'plane'); fly(b, 54, 84, 'plane'); fly(c, 84, 54, 'paper'); fly(d, 50, 18, 'paper');
  if (work) { const k = (t * 1.6) % 1; s.box('#f0bd4a', mix(98, 106, k), g - 16 - Math.sin(k * 3.14) * 5, 2, 2); }
};
/** Free services bring what the agent needs, and the price stays at nothing. */
const gifts: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1;
  for (let i = 0; i < 4; i++) {
    const x = 44 + i * 20, k = span(t, 0.5 + i * 0.9, 1.5 + i * 0.9);
    sheet(s, x, 4, 16, 11); s.box([s.i.accent, '#f0bd4a', s.i.spikes, '#e0635c'][i], x + 3, 7, 10, 5);
    if (k > 0 && k < 1) { const px = mix(x + 4, 98, ease(k)), py = mix(16, g - 20, k * k); s.card('#e0635c', px, py, 8, 7); s.box('#f6f3e8', px + 3, py, 2, 7); s.box('#f6f3e8', px, py + 2, 8, 1); }
  }
  const on = t > 1.5;
  s.robot('opencode', t, 104, g, { busy: on });
  for (let i = 0; i < 4; i++) s.box(t > 1.5 + i * 0.9 ? s.i.accent : s.w.line, 56 + i * 7, g - 6, 5, 4);
  s.card('#f0bd4a', 34, g - 15, 15, 15); s.card('#c98f2e', 36, g - 13, 11, 11); s.digits('0', 40, g - 10, '#fff6d8');
  s.milo(t > 5.2 ? 'yay' : 'idle', t, 16, g);
};
/** One agent's plan is used up, and another goes on in the same place. */
const relay: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, left = 1 - span(t, 0.4, 3), pass = ease(span(t, 3.6, 4.5)), on = t > 4.5;
  const gauge = (x: number, k: number) => { s.card('#0c100e', x - 11, g - 34, 22, 6); s.box(k > 0.4 ? s.i.accent : k > 0.15 ? '#f0bd4a' : '#e0635c', x - 9, g - 32, 18 * k, 2); };
  s.robot('codex', t, 50, g, { busy: left > 0, holds: pass ? undefined : 'pad' }); gauge(50, left);
  s.robot('claude-code', t, 100, g, { busy: on, holds: on ? 'pad' : undefined }); gauge(100, on ? 1 - span(t, 4.5, 14) : 1);
  if (left <= 0) s.part('zs', 56, g - 46 - ((t * 3) % 4), { w: s.w.text });
  if (pass > 0 && pass < 1) s.part('pad', mix(58, 92, pass), g - 16 - Math.sin(pass * 3.14) * 14);
  for (let i = 0; i < 6; i++) s.box(span(t, 0.4, 7.4) * 6 > i ? '#f0bd4a' : s.w.line, 64 + i * 4, g - 4, 3, 3);
  s.milo(t > 3 && t < 4.6 ? 'plan' : 'idle', t, 17, g);
};
/** Three agents answer side by side. */
const team: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, who: Who[] = ['codex', 'claude-code', 'opencode'];
  who.forEach((w, i) => {
    const x = 48 + i * 30, k = span(t, 0.8 + i * 0.35, 4 + i * 0.5);
    s.robot(w, t + i, x, g, { busy: k > 0 && k < 1 });
    if (pop(s, x - 13, 3, 26, 27, span(t, 0.5 + i * 0.35, 0.9 + i * 0.35))) { s.lines(s.w.text, x - 9, 8, [18, 13, 17, 10, 15], k, 4); if (k === 1) s.tick(x + 4, 22, s.i.accent); }
  });
  s.milo(t < 0.8 ? 'talk' : t > 5.4 ? 'yay' : 'idle', t, 16, g);
};
/** Loose chats fly into folders, and one is pinned. */
const tidy: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, colours = [s.i.body, s.i.spikes, '#f0bd4a'];
  for (let i = 0; i < 9; i++) {
    const f = i % 3, k = ease(span(t, 0.8 + i * 0.4, 1.5 + i * 0.4)), x0 = 38 + scatter(i, 1) * 72, y0 = 6 + scatter(i, 2) * 22 + Math.sin(t * 2 + i) * 1.5;
    if (k < 1) s.card(colours[f], mix(x0, 46 + f * 27, k), mix(y0, g - 14, k), 12, 5);
  }
  for (let f = 0; f < 3; f++) { const x = 40 + f * 27; s.card(s.i.shade, x, g - 15, 9, 4); s.card(s.i.shade, x, g - 13, 22, 13); s.card(colours[f], x - 1, g - 10, 24, 10); }
  const pin = span(t, 4.8, 5.2);
  if (pin > 0) { const y = mix(-10, g - 24, bounce(pin)); s.card('#e0635c', 48, y, 7, 5); s.box('#f6f3e8', 51, y + 5, 1, 4); }
  s.milo(t < 4.7 ? 'deliver' : 'yay', t, 17, g);
};
/** A guide makes the same agent better. */
const guide: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, k = ease(span(t, 1.8, 2.7)), knows = t > 2.7, good = knows ? span(t, 3.2, 5.6) : span(t, 0.3, 1.5);
  s.robot('claude-code', t, 62, g, { busy: t < 1.6 || knows });
  if (k < 1) s.part('book', mix(26, 56, k), g - 16 - Math.sin(k * 3.14) * 24);
  if (knows) { s.part('book', 69, g - 12); spark(s, 62, g - 22, t - 2.7, '#f0bd4a', 12, 18); s.box('#4d5f78', 53, g - 28, 19, 2); s.box('#4d5f78', 58, g - 30, 9, 2); s.box('#f0bd4a', 70, g - 27, 1, 4); }
  sheet(s, 80, g - 42, 38, 36);
  if (!knows) { s.box(s.w.line, 84, g - 37, 30 * good, 4); s.box(s.w.line, 86, g - 28, 20 * good, 8); s.box(s.w.line, 90, g - 15, 15 * good, 3); }
  else { s.box(s.i.spikes, 83, g - 39, 32 * good, 13); if (good > 0.5) s.box('#f0bd4a', 105, g - 36, 5, 5); for (let i = 0; i < 3; i++) if (good > 0.55 + i * 0.13) s.card(s.i.body, 83 + i * 11, g - 23, 9, 9); if (good === 1) s.tick(95, g - 13, s.i.accent); }
  s.milo(knows ? 'yay' : 'read', t, 16, g, { look: 'graduate' });
};
/** A cable to each service; nothing goes through before a yes. */
const cable: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, c = [s.i.spikes, '#f0bd4a', '#e0635c'];
  for (let i = 0; i < 3; i++) {
    const y = 4 + i * 17, k = ease(span(t, 0.5 + i * 0.6, 1.1 + i * 0.6)), yes = t > 3 + i;
    sheet(s, 98, y, 20, 13); s.box(c[i], 102, y + 3, 12, 7);
    const from = [66, g - 14], to = [98, y + 6];
    for (let q = 0; q < k; q += 0.03) s.box(yes ? s.i.accent : s.w.line, mix(from[0], to[0], q), mix(from[1], to[1], ease(q)), 2, 2);
    if (yes) { const q = (t * 0.9 + i * 0.3) % 1; s.box('#fff6d8', mix(to[0], from[0], q), mix(to[1], from[1], ease(q)), 3, 3); }
  }
  s.robot('codex', t, 56, g, { busy: t > 3 });
  if (t > 1.9 && t < 5) s.part('bang', 54, 16 + (Math.floor(t * 3) % 2));
  s.milo(t > 2 && t < 5.2 ? 'ask' : t >= 5.2 ? 'yay' : 'idle', t, 17, g);
};
/** A picture, a song and a voice come out of words. */
const studio: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, n = Math.floor(t / 2.4) % 3, k = (t % 2.4) / 2.4;
  sheet(s, 46, 5, 48, 36);
  if (n === 0) { s.g.save(); s.g.beginPath(); s.g.rect(48, 7, 44, 32 * out(k)); s.g.clip(); s.box(s.i.spikes, 48, 7, 44, 32); s.box('#fff6d8', 78, 11, 7, 7); for (let x = 0; x < 44; x++) s.box(s.i.shade, 48 + x, 30 - Math.sin(x * 0.2) * 5, 1, 12); s.g.restore(); }
  if (n === 1) for (let i = 0; i < 11; i++) { const h = 4 + Math.abs(Math.sin(t * 5 + i * 1.3)) * 22; s.box(i % 3 ? s.i.accent : '#f0bd4a', 50 + i * 4, 23 - h / 2, 2, h); }
  if (n === 2) for (let i = 0; i < 3; i++) s.part('note', 54 + i * 13, 18 + Math.sin(t * 4 + i) * 6);
  for (let i = 0; i < 3; i++) s.box(i === n ? s.i.accent : s.w.line, 63 + i * 6, 45, 4, 2);
  s.robot('opencode', t, 108, g, { busy: true, left: true });
  s.milo(n === 0 ? 'write' : 'sing', t, 20, g, { look: n === 0 ? 'beret' : 'headphones' });
};
/** One copy goes to a browser; the chat itself stays at home. */
const share: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, go = ease(span(t, 1, 2.4)), lit = t > 2.4;
  sheet(s, 30, g - 32, 26, 26); s.lines(s.w.text, 34, g - 27, [18, 12, 16, 9], 1, 5);
  screen(s, 82, g - 36, 36, 28); s.box(s.w.line, 97, g - 8, 6, 6); s.box(s.w.edge, 90, g - 2, 20, 2);
  s.box(s.i.night.line, 85, g - 33, 30, 2);
  if (lit) s.lines(s.i.belly, 88, g - 27, [22, 15, 20, 11], span(t, 2.4, 3.6), 5);
  if (go > 0 && go < 1) s.part('plane', mix(52, 88, go), g - 34 - Math.sin(go * 3.14) * 12);
  if (t > 4) { const k = span(t, 4, 5); if (k < 1) { s.g.globalAlpha = 1 - k; s.part('heart', 98, g - 42 - k * 9); s.g.globalAlpha = 1; } }
  s.milo(t < 1 ? 'salute' : t > 4 ? 'yay' : 'idle', t, 15, g);
};
/** A ring by day, and quiet at night. */
const bell: Film['draw'] = (s, t) => {
  const night = t > 4, w = night ? s.i.night : s.i.day, g = ground(s) + 1, ring = !night && t > 1 && t < 3, swing = ring ? Math.sin(t * 26) * 3 : 0;
  s.box(w.sky, 0, 0, s.W, s.H);
  if (night) s.stars(t, s.H - 12); else for (let j = -6; j <= 6; j++) { const r = Math.sqrt(42 - j * j); s.box('#f0bd4a', 106 - r, 13 + j, r * 2, 1); }
  s.hills(w, ground(s)); s.ground(w, ground(s));
  s.card('#c98f2e', 62 + swing * 0.3, 8, 5, 4); [[8, 4], [12, 5], [14, 9], [18, 4], [22, 3]].reduce((y, [wide, high]) => { s.box('#f0bd4a', 64.5 - wide / 2 + swing * (y - 8) / 20, y, wide, high); return y + high; }, 11); s.box('#c98f2e', 62 + swing * 1.6, 36, 5, 4);
  if (ring) for (let i = 0; i < 3; i++) { const far = 16 + i * 5 + ((t * 12) % 5); s.box(s.i.accent, 64 - far, 20 + i * 2, 2, 8); s.box(s.i.accent, 64 + far, 20 + i * 2, 2, 8); }
  if (night) s.part('zs', 30, 14 - ((t * 3) % 4), { w: '#ffffff' });
  s.milo(night ? 'sleep' : ring ? 'shock' : 'idle', t, 18, g);
};
/** Everything stays in the house. Only what is needed goes out, and only to the AI that was chosen. */
const house: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, go = ease(span(t, 2.4, 3.8)), back_ = ease(span(t, 4.8, 6));
  s.card(s.i.shade, 34, g - 30, 42, 30); for (let i = 0; i < 12; i++) s.box(s.i.body, 54 - i * 2, g - 42 + i, i * 4 + 3, 1);
  s.card('#14231b', 39, g - 25, 32, 20);
  for (let i = 0; i < 3; i++) { s.box('#f6f3e8', 42 + i * 9, g - 21, 7, 9); s.lines('#7d8a84', 43 + i * 9, g - 19, [5, 3, 4], 1, 2); }
  s.card('#f0bd4a', 52, g - 10, 7, 6); s.box('#c98f2e', 53, g - 13, 1, 3); s.box('#c98f2e', 57, g - 13, 1, 3); s.box('#c98f2e', 53, g - 14, 5, 1);
  s.robot('claude-code', t, 108, g, { busy: t > 3.8 && t < 4.8, left: true });
  if (go > 0 && go < 1) s.part('paper', mix(70, 98, go), g - 30 - Math.sin(go * 3.14) * 12);
  if (back_ > 0 && back_ < 1) s.part('plane', mix(98, 68, back_), g - 30 - Math.sin(back_ * 3.14) * 12);
  s.milo('salute', t, 16, g);
};
/** What matters is written down, and the next agent reads it. */
const notebook: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, k = span(t, 0.5, 3.4), read = t > 4;
  s.card('#7a5a3a', 38, g - 37, 44, 31); s.box('#f6f3e8', 40, g - 36, 19, 28); s.box('#f6f3e8', 61, g - 36, 19, 28); s.box('#cfc8b4', 59, g - 36, 2, 28);
  s.lines('#3c4a42', 42, g - 32, [14, 9, 13, 11, 14, 7], Math.min(1, k * 2), 4); s.lines('#3c4a42', 63, g - 32, [13, 14, 8, 12, 10, 14], Math.max(0, k * 2 - 1), 4);
  if (k > 0 && k < 1) s.part('pencil', (k < 0.5 ? 46 : 67) + ((t * 18) % 9), g - 36 + ((k * 2) % 1) * 22);
  if (read) { const line = Math.floor((t - 4) * 3) % 6; s.g.globalAlpha = 0.45; s.box('#f0bd4a', 62, g - 33 + line * 4, 17, 3); s.g.globalAlpha = 1; }
  s.robot('codex', t, 104, g, { busy: read, left: true });
  s.milo(k < 1 ? 'write' : 'yay', t, 17, g, { look: 'glasses' });
};
/** A recording: pauses and slips go, the good parts close up. */
const cut: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1, parts: [number, boolean][] = [[16, true], [8, false], [20, true], [10, false], [18, true]], gone = span(t, 2, 2.6), close = ease(span(t, 2.8, 3.7));
  let x = 40;
  for (const [w, good] of parts) {
    const now = good ? w : w * (1 - close);
    if (good || gone < 1) { s.card(good ? s.i.shade : '#8d3b36', x, 14 + (good ? 0 : gone * 16), Math.max(2, now - 1), 18); for (let i = 1; i < now - 2; i += 2) { const h = good ? 3 + scatter(i + w, 2) * 11 : 2; s.box(good ? s.i.belly : '#f6c7c1', x + i, 23 + (good ? 0 : gone * 16) - h / 2, 1, h); } }
    x += now;
  }
  const head = t < 2 ? mix(40, 111, span(t, 0.2, 1.9)) : mix(40, x, (t - 3.7) / 3);
  if (t < 2 || t > 3.7) s.box('#f0bd4a', Math.min(x, head), 11, 1, 24);
  if (t > 3.7) { s.card(s.w.card, 44, 38, 46, 7); s.lines(s.w.text, 47, 41, [40], span(t, 3.9, 6.4)); }
  s.milo(t < 2 ? 'test' : t < 3.7 ? 'write' : 'yay', t, 17, g, { look: 'headphones' });
};
/** Words, pictures, then the film: three times the user says yes. */
const steps: Film['draw'] = (s, t) => {
  scene(s, t);
  const g = ground(s) + 1;
  for (let i = 0; i < 3; i++) {
    const x = 36 + i * 29, at = 0.4 + i * 1.9;
    if (!pop(s, x, 7, 25, 26, span(t, at, at + 0.4))) continue;
    const k = span(t, at + 0.4, at + 1.3);
    if (i === 0) s.lines(s.w.text, x + 4, 12, [17, 12, 16, 9], k, 4);
    if (i === 1) { s.box(s.i.spikes, x + 3, 11, 19 * k, 13); if (k > 0.6) s.box('#f0bd4a', x + 15, 13, 4, 4); }
    if (i === 2) { s.box('#14231b', x + 3, 11, 19, 13); s.part(['r..', 'rr.', 'rrr', 'rr.', 'r..'], x + 11, 15); s.box(s.i.accent, x + 3, 26, 19 * k, 1); }
    if (k === 1) { s.card(s.i.body, x + 15, 27, 12, 10); s.tick(x + 18, 29, '#14231b'); }
  }
  s.milo(t > 5.6 ? 'yay' : (t - 0.4) % 1.9 > 1.3 ? 'salute' : 'plan', t, 16, g);
};
const party: Film['draw'] = (s, t) => {
  s.g.clearRect(0, 0, s.W, s.H);
  for (let i = 0; i < 150; i++) {
    const born = scatter(i, 3) * 1.4, k = t - born;
    if (k < 0) continue;
    const side = i % 2 ? 1 : -1, x = s.W / 2 - side * s.W * 0.5 + side * out(span(k, 0, 1.4)) * s.W * (0.1 + scatter(i, 1) * 0.5) + Math.sin(k * 3 + i) * 3, y = s.H * 0.75 - out(span(k, 0, 1)) * s.H * (0.35 + scatter(i, 2) * 0.45) + k * k * 9;
    if (y > s.H) continue;
    s.box([s.i.body, s.i.belly, s.i.spikes, '#f0bd4a', '#e0635c'][i % 5], x, y, Math.sin(k * 9 + i) > 0 ? 3 : 1, 2);
  }
};

/* ------------------------------------------------------------------------------------------------ the map */

const SIGNS: ((s: Stage, x: number, y: number, on: boolean, t: number) => void)[] = [
  // a speech bubble, two lamps, a folder, a crane, a screen, a tree of lights, a mill, a rainbow, a tower
  (s, x, y) => { s.box(s.w.line, x - 1, y - 12, 2, 12); s.card(s.i.body, x - 9, y - 25, 18, 13); s.box(s.i.body, x - 4, y - 12, 3, 2); s.lines(s.i.belly, x - 6, y - 21, [12, 8], 1, 4); },
  (s, x, y, on, t) => { s.robot('codex', t, x - 9, y, { busy: on }); s.robot('claude-code', t + 1, x + 10, y, { busy: on }); },
  (s, x, y) => { s.card(s.i.shade, x - 11, y - 19, 10, 5); s.card(s.i.shade, x - 11, y - 16, 23, 16); s.part('paper', x - 4, y - 21); s.card(s.i.body, x - 12, y - 12, 25, 12); },
  (s, x, y, on, t) => { for (let f = 0; f < 3; f++) (s.card(f % 2 ? s.i.body : s.i.shade, x - 11, y - 9 - f * 9, 17, 9), s.box('#f6cf6a', x - 8, y - 6 - f * 9, 2, 3), s.box('#f6cf6a', x, y - 6 - f * 9, 2, 3)); s.box('#f0bd4a', x + 10, y - 37, 2, 37); s.box('#f0bd4a', x - 8, y - 37, 22, 2); s.box(s.w.line, x - 3, y - 35, 1, on ? 3 + Math.sin(t * 3) * 2 : 3); },
  (s, x, y, on, t) => { s.box(s.w.line, x - 8, y - 6, 2, 6); s.box(s.w.line, x + 6, y - 6, 2, 6); s.card('#0c100e', x - 13, y - 25, 26, 19); s.box(s.i.spikes, x - 11, y - 23, 22, 15); s.part(['r..', 'rr.', 'rrr', 'rr.', 'r..'], x - 1 + (on ? Math.sin(t * 4) : 0), y - 18); },
  (s, x, y, on, t) => { s.box('#7a5a3a', x - 1, y - 16, 3, 16); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i) * 2.6; s.box(i % 3 ? (i % 2 ? s.i.accent : s.i.spikes) : '#f0bd4a', x + Math.cos(a) * r, y - 24 + Math.sin(a) * r * 0.8, on && Math.sin(t * 3 + i) > 0 ? 3 : 2, 2); } },
  (s, x, y, on, t) => { s.card(s.i.shade, x - 6, y - 21, 13, 21); s.box(s.i.body, x - 7, y - 23, 15, 3); s.card('#7a5a3a', x - 2, y - 8, 5, 8); const a = on ? t * 1.6 : 0.5; for (let b = 0; b < 4; b++) for (let r = 2; r < 14; r++) s.box('#f6f3e8', x + Math.cos(a + b * 1.571) * r, y - 21 + Math.sin(a + b * 1.571) * r, 2, 2); },
  (s, x, y) => { ['#e0635c', '#f0bd4a', s.i.body, s.i.spikes].forEach((c, i) => { const r = 17 - i * 3; for (let a = 0; a <= 3.15; a += 0.05) s.box(c, x + Math.cos(a) * r, y - Math.sin(a) * r * 1.35, 3, 3); }); },
  (s, x, y, on, t) => { s.card('#0c100e', x - 8, y - 31, 16, 30); s.box(s.i.night.card, x - 6, y - 28, 12, 24); s.card(s.i.body, x - 3, y - 21, 6, 6); for (let i = 0; i < 3; i++) if (!on || Math.floor(t * 4) % 4 >= i) s.box(s.i.accent, x - 2 - i * 3, y - 35 - i * 3, 5 + i * 6, 1); },
  // a wheel (how it works), a gift, a cabinet, an easel, a clock tower, a cap on books, a plug, an open book, a house, two windows, a bell
  (s, x, y, on, t) => { const a = on ? t * 1.2 : 0.3; for (let b = 0; b < 8; b++) s.box(s.i.body, x + Math.cos(a + b * 0.785) * 10 - 2, y - 15 + Math.sin(a + b * 0.785) * 10 - 2, 5, 5); for (let j = -8; j <= 8; j++) { const r = Math.sqrt(72 - j * j); if (r > 0) s.box(s.i.shade, x - r, y - 15 + j, r * 2, 1); } s.card('#f0bd4a', x - 3, y - 18, 7, 7); s.box(s.w.line, x - 7, y - 4, 15, 4); },
  (s, x, y, on, t) => { const up = on ? Math.abs(Math.sin(t * 4)) * 3 : 0; s.card('#e0635c', x - 10, y - 15, 21, 15); s.box('#f6f3e8', x - 1, y - 15, 3, 15); s.card('#b84a44', x - 12, y - 19 - up, 25, 5); s.box('#f6f3e8', x - 1, y - 19 - up, 3, 5); s.box('#f0bd4a', x - 6, y - 23 - up, 5, 4); s.box('#f0bd4a', x + 2, y - 23 - up, 5, 4); },
  (s, x, y, on) => { s.card(s.i.shade, x - 10, y - 30, 21, 30); for (let i = 0; i < 3; i++) { const o = on && i === 1 ? 3 : 0; s.card(s.i.body, x - 8 - o, y - 28 + i * 9, 17 + o, 7); s.box('#f0bd4a', x - 2 - o, y - 25 + i * 9, 5, 1); } },
  (s, x, y, on, t) => { s.box('#7a5a3a', x - 9, y - 8, 2, 8); s.box('#7a5a3a', x + 8, y - 8, 2, 8); s.box('#7a5a3a', x, y - 34, 2, 34); s.card('#f6f3e8', x - 12, y - 30, 25, 20); s.box(s.i.spikes, x - 10, y - 28, 21, 9); s.box(s.i.body, x - 10, y - 20, 21, 8); s.box('#f0bd4a', x + 4, y - 26, 4, 4); if (on) s.part('note', x - 6, y - 42 + Math.sin(t * 4) * 2); },
  (s, x, y, on, t) => { s.card(s.i.shade, x - 8, y - 33, 17, 33); for (let i = 0; i < 6; i++) s.box(s.i.body, x - i * 1.7, y - 39 + i, i * 3.4 + 1, 1); s.card('#f6f3e8', x - 6, y - 30, 13, 13); const a = (on ? t : 1) * 1.5; for (let r = 0; r < 5; r++) s.box('#22302b', x + Math.cos(a) * r, y - 24 + Math.sin(a) * r, 1, 1); for (let r = 0; r < 4; r++) s.box('#e0635c', x, y - 24 - r, 1, 1); s.card('#7a5a3a', x - 2, y - 9, 5, 9); },
  (s, x, y) => { [['#e0635c', 22], [s.i.spikes, 19], ['#f0bd4a', 21]].forEach(([c, w], i) => { s.card(c as string, x - (w as number) / 2, y - 6 - i * 6, w as number, 6); s.box('#f6f3e8', x - (w as number) / 2 + 2, y - 4 - i * 6, 3, 2); }); s.box('#4d5f78', x - 6, y - 23, 12, 5); s.box('#4d5f78', x - 11, y - 26, 22, 3); s.box('#f0bd4a', x + 9, y - 24, 1, 6); },
  (s, x, y, on, t) => { s.card(s.w.line, x + 2, y - 26, 12, 18); s.box('#14231b', x + 5, y - 21, 2, 3); s.box('#14231b', x + 5, y - 15, 2, 3); const o = on ? Math.abs(Math.sin(t * 2.4)) * 4 : 4; s.card(s.i.body, x - 11 - o, y - 23, 9, 13); s.box('#f0bd4a', x - 2 - o, y - 20, 4, 2); s.box('#f0bd4a', x - 2 - o, y - 14, 4, 2); s.box(s.i.shade, x - 13 - o, y - 18, 2, 18); },
  (s, x, y) => { s.card('#7a5a3a', x - 14, y - 20, 29, 20); s.box('#f6f3e8', x - 12, y - 22, 12, 20); s.box('#f6f3e8', x + 1, y - 22, 12, 20); s.lines('#7d8a84', x - 10, y - 18, [8, 6, 8, 5], 1, 4); s.lines('#7d8a84', x + 3, y - 18, [7, 8, 5, 7], 1, 4); s.box('#e0635c', x + 8, y - 22, 2, 9); },
  (s, x, y, on, t) => { s.card(s.i.shade, x - 11, y - 18, 23, 18); for (let i = 0; i < 9; i++) s.box(s.i.body, x - 1 - i * 1.7, y - 28 + i * 1.2, i * 3.4 + 3, 2); s.card('#7a5a3a', x - 2, y - 11, 7, 11); s.box(on && Math.sin(t * 3) > 0 ? '#fff6d8' : '#f6cf6a', x - 9, y - 14, 5, 5); },
  (s, x, y, on, t) => { screen(s, x - 15, y - 22, 14, 13); screen(s, x + 2, y - 22, 14, 13); for (const q of [-12, 5]) s.lines(s.i.belly, x + q, y - 18, [8, 5, 7], 1, 2); s.box(s.w.line, x - 10, y - 9, 4, 9); s.box(s.w.line, x + 7, y - 9, 4, 9); const k = on ? (t * 0.8) % 1 : 0.5; s.part('paper', mix(x - 12, x + 5, k), y - 30 - Math.sin(k * 3.14) * 7); },
  (s, x, y, on, t) => { const q = on ? Math.sin(t * 14) * 2 : 0; s.box(s.w.line, x - 12, y - 34, 25, 2); s.box(s.w.line, x - 12, y - 34, 2, 34); s.box(s.w.line, x + 11, y - 34, 2, 34); [[6, 4], [10, 4], [12, 7], [17, 3]].reduce((top, [w, h]) => { s.box('#f0bd4a', x - w / 2 + 0.5 + q * (top - y + 32) / 18, top, w, h); return top + h; }, y - 31); s.box('#c98f2e', x - 1 + q * 1.5, y - 13, 4, 3); },
];
export type MapState = { /** Which sign stands at each stop. */ signs: number[]; from: number; to: number; /** When he set off. */ since: number; done: number };
/** How far apart the stops stand, and where the first one is, in art pixels. */
export function mapPlace(W: number, n: number, at: number): { x: (i: number) => number; shift: number } {
  const gap = Math.max(35, Math.min(52, (W - 46) / Math.max(1, n - 1))), all = gap * (n - 1), wide = all + 46 <= W;
  const first = wide ? (W - all) / 2 : 26, shift = wide ? 0 : clamp(first + at * gap - W / 2, 0, all + 52 - W);
  return { x: (i) => first + i * gap - shift, shift };
}
export const mapWalk = (m: MapState, now: number) => (m.from === m.to ? m.to : mix(m.from, m.to, ease(span(now - m.since, 0.5, 0.5 + 1.5 + Math.min(3, Math.abs(m.to - m.from) - 1) * 0.5))));
export const mapGround = (H: number) => Math.round(H * 0.62);
export function map(s: Stage, t: number, m: MapState, now: number) {
  const at = mapWalk(m, now), { x, shift } = mapPlace(s.W, m.signs.length, at), g = mapGround(s.H);
  s.box(s.w.sky, 0, 0, s.W, s.H);
  if (!s.i.light) s.stars(t, g - 16);
  else for (let c = 0; c < 4; c++) { const cx = ((scatter(c, 7) * s.W + t * (1 + c)) % (s.W + 50)) - 30, cy = s.H * (0.08 + scatter(c, 3) * 0.2); s.box('#ffffff', cx, cy + 3, 24, 4); s.box('#ffffff', cx + 5, cy, 13, 7); }
  s.hills(s.w, g, shift * 2);
  s.ground(s.w, g, shift);
  // The way: lit as far as he has been.
  for (let p = x(0); p < x(m.signs.length - 1); p += 4) s.box(p <= x(Math.max(at, m.done)) ? '#f0bd4a' : s.w.edge, p, g + 7, 2, 2);
  m.signs.forEach((sign, i) => {
    const on = Math.round(at) === i, near = x(i);
    if (near < -30 || near > s.W + 30) return;
    s.g.globalAlpha = on || i < m.done ? 1 : 0.62;
    SIGNS[sign](s, near, g, on, t);
    s.g.globalAlpha = 1;
    s.card(i < m.done || on ? '#f0bd4a' : s.w.edge, near - 3, g + 5, 7, 6);
  });
  const moving = at !== m.to;
  s.milo(moving ? 'run' : now - m.since < 3.6 ? 'yay' : 'idle', t, x(at), g + 20, { left: m.to < m.from });
}

export const FILMS = {
  intro: { seconds: INTRO_SECONDS, still: 8, once: true, draw: intro },
  ask: { seconds: 8, still: 6.1, draw: ask },
  helpers: { seconds: 6, still: 1.5, draw: helpers },
  approve: { seconds: 1e9, still: 1, draw: approve },
  build: { seconds: 8, still: 6.5, draw: build },
  video: { seconds: 9, still: 5.2, draw: video },
  memory: { seconds: 8, still: 6.5, draw: memory },
  daily: { seconds: 8, still: 1.4, draw: daily },
  pocket: { seconds: 8, still: 5.3, draw: pocket },
  swipe: { seconds: 4.8, still: 2.4, draw: swipe },
  system: { seconds: 9, still: 4, draw: system },
  gifts: { seconds: 7, still: 3, draw: gifts },
  relay: { seconds: 8, still: 5.5, draw: relay },
  team: { seconds: 7, still: 5, draw: team },
  tidy: { seconds: 7, still: 3, draw: tidy },
  guide: { seconds: 7, still: 6, draw: guide },
  cable: { seconds: 8, still: 6.5, draw: cable },
  studio: { seconds: 7.2, still: 2.2, draw: studio },
  share: { seconds: 6, still: 3.7, draw: share },
  bell: { seconds: 8, still: 2, draw: bell },
  house: { seconds: 7.5, still: 3, draw: house },
  notebook: { seconds: 7, still: 5, draw: notebook },
  cut: { seconds: 7, still: 5.5, draw: cut },
  steps: { seconds: 8, still: 6.2, draw: steps },
  party: { seconds: 5, still: 9, once: true, draw: party },
} satisfies Record<string, Film>;
export type FilmName = keyof typeof FILMS;
