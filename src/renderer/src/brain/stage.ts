import type { Look } from '../theme';
import { MOST_BOXES, VEIL, makeDraw, type Frame } from './draw';
import { css, graphColours, type Rgb } from './colours';
import { GREY, clamp, type BrainData, type Design, type Dot, type Label, type P3 } from './form';
import { ALL, type Name, type Place, type Room } from './inside';
import { shapes } from './shapes';

export type ColourBy = 'subject' | 'kind' | 'age' | 'see';
export type Shown = {
  by: ColourBy;
  /** Which kinds of notes are drawn. */
  kinds: boolean[];
  links: boolean;
  names: boolean;
  move: boolean;
  /** Notes up to this day. */
  until: number;
  /** The notes that were found, or null while nobody looks for any. */
  found: Set<number> | null;
  /** The chosen note, or -1. */
  pick: number;
  /** The whole picture, a subject, or a topic in it. */
  place: Place;
  /** Colours that are easier to tell apart, in place of those nearest to the theme. */
  apart: boolean;
};
/** The part of the picture that nothing covers, in pixels of the canvas. */
export type Free = { left: number; right: number; top: number; bottom: number };
/** 30 pictures a second, and after 20 seconds in which nobody touched it, none. */
const PICTURE_MS = 1000 / 30;
export const REST_MS = 20_000;
const SLOWING_MS = 1500;
/** So many seconds one design takes to become the next. */
const CHANGE = 1.9;
/** All of time passes in so many seconds. */
const GROW = 7.5;
const DUST = { wide: 46_000, phone: 30_000 };
/** A device that cannot keep up gets fewer specks first, and a picture that is less sharp at last. */
const FEWER = [1, 0.55, 0.3];
/** As sharp as the screen can show, up to so many pixels for each of the page's and in all. */
const SHARP = 3.5, LEAST_SHARP = 1.5, PIXELS = 7e6;
/** A name that would cover another one moves up or down by this. */
const ASIDE = [0, -22, 22, -44, 44];
const blend = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => v + (b[i] - v) * t);
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** The colours of the subjects and kinds as they are in the picture, for the lists beside it. */
export const colours = (look: Look, subjects: { name: string }[], apart: boolean) => {
  const c = graphColours(look, subjects, apart);
  return { subjects: c.subjects.map(css), kinds: c.kinds.map(css) };
};


export type Stage = {
  designs: Design[];
  show: (design: number) => void;
  set: (shown: Shown) => void;
  look: (look: Look) => void;
  calm: (calm: boolean) => void;
  /** Battery saver: it moves only while something changes. */
  saving: (saving: boolean) => void;
  grow: () => void;
  zoom: (by: number) => void;
  turn: (yaw: number, pitch: number) => void;
  home: () => void;
  wake: () => void;
  /** The note nearest to this place on the canvas, or -1. */
  hit: (x: number, y: number) => number;
  /** What a tap there means: a place to go to, a note to show, or null for an empty spot. */
  tap: (x: number, y: number) => Place | number | null;
  /** Held by a finger or the mouse: it does not turn by itself. */
  hold: (held: boolean) => void;
  /** For tests: whether it draws, how long its work took for each picture, and the place of a note on the canvas. */
  state: () => { still: boolean; pictures: number; ms: number; dust: number; sharp: number; names: string[] };
  place: (i: number) => [number, number];
  end: () => void;
};

/** The moving picture on a canvas. It knows nothing of the page around it. Null where the browser cannot draw it. */
export function stage(
  canvas: HTMLCanvasElement,
  tagsIn: HTMLElement,
  data: BrainData,
  on: { free: () => Free; until: (day: number, done: boolean) => void; phone: boolean },
  start: { design: number; shown: Shown; look: Look; calm: boolean },
): Stage | null {
  const { dots, links, near } = data, N = dots.length;
  const DUST_N = on.phone ? DUST.phone : DUST.wide;
  const draw = makeDraw(canvas, { notes: N, dust: DUST_N, links: links.length });
  if (!draw) return null;
  const all = shapes(data);
  let { design, shown, calm } = start, theme = start.look, saving = false;
  let width = 0, height = 0, D = 1;
  const tall = () => width < 900 && height > width;
  const dark = () => theme.base !== 'light';
  /** Few notes are larger, many are smaller. */
  const grain = clamp((1100 / Math.max(1, N)) ** 0.28, 0.55, 1.7);

  // ---- colours ----
  let ground: number[], accent: number[], grey: number[], subs: number[][], kinds: number[][];
  function paints() {
    const c = graphColours(theme, data.subjects, shown.apart);
    ({ ground, accent, grey, kinds } = c);
    subs = [...c.subjects];
    while (subs.length < GREY) subs.push(grey);
    subs.push(grey, accent, c.bright, c.warm);
  }

  // ---- what every note looks like ----
  const pos = new Float32Array(N * 3), from = new Float32Array(N * 3), still = new Float32Array(N * 3), col = new Float32Array(N * 4), want = new Float32Array(N * 4), size = new Float32Array(N * 2), swayed = new Float32Array(N * 3);
  const dA = new Float32Array(DUST_N * 3), dB = new Float32Array(DUST_N * 3), dC = new Float32Array(DUST_N * 4), dS = new Float32Array(DUST_N * 2), dV = new Float32Array(DUST_N * 3);
  const lA = new Float32Array(links.length * 6), lC = new Float32Array(links.length * 8);
  const pA = new Float32Array(30 * 3), pC = new Float32Array(30 * 4);
  const toneOf = new Uint8Array(DUST_N);
  let since = -9, now = 0, last = 0, lit: Set<number> | null = null, held = false, fadeUntil = 0, growing = false, pictures = 0, spent = 0, late = 0, level = 0;
  let view = { yaw: 0, pitch: 0, zoom: 1 }, aim = { ...view };
  let V: Pick<Frame, 'r' | 'd' | 'ref' | 'off' | 'f' | 'asp' | 'mid'> | null = null;
  let clock = 0, awake = performance.now() + REST_MS;
  const change = () => (calm ? 1 : Math.min(1, (clock - since) / CHANGE));
  // The specks change only with the design; going into a subject leaves them where they are, as a faint ground.
  let dustSince = -9, dim = 1, sharp = SHARP;
  const dustChange = () => (calm ? 1 : Math.min(1, (clock - dustSince) / CHANGE));
  let room: Room | null = null, cur: Design = all[design];
  /** Inside a subject every design is the same calm map. */
  function enter() {
    const d = all[design];
    room = data.inside.room(shown.place, tall());
    const inner = room;
    cur = !inner ? d : {
      ...d, at: (n, t, time) => inner.pos.get(n.i) || d.at(n, t, time), box: () => inner.box, shift: undefined, yaw: 0, pitch: 0, spin: 0, sway: 0.05, fog: 0, wave: 0, core: undefined, roll: undefined, houses: undefined, panes: undefined, veil: undefined,
      style: 0, swirl: 0, lock: false, low: false, float: true, glow: 1, moving: false, lines: inner.out.size || shown.place.group >= 0 ? 0.42 : 0.26, dustA: d.style === 2 ? 0.025 : (d.dustA ?? 1) * 0.08, labels: () => [],
    };
  }
  const moves = () => shown.move && !calm && !saving;

  function paint() {
    const d = cur;
    lit = shown.pick >= 0 ? new Set([shown.pick, ...near[shown.pick]]) : shown.found;
    for (const n of dots) {
      const there = shown.kinds[n.kind] && n.day <= shown.until, bright = !lit || lit.has(n.i);
      const c = shown.by === 'subject' ? subs[n.sub] : shown.by === 'kind' ? kinds[n.kind] : shown.by === 'see' ? (n.open ? accent : grey) : blend(grey, accent, (1 - n.age) ** 1.6);
      const far = room && !room.pos.has(n.i);
      let a = !there ? 0 : !bright ? (room ? 0.32 : 0.13) : shown.by === 'see' && !n.open ? 0.55 : d.style === 0 && n.kind > 2 && !shown.found ? 0.8 : 1;
      if (far) a = Math.min(a, 0.05);
      else if (room?.out.has(n.i) && shown.pick < 0 && !shown.found?.has(n.i)) a *= 0.6;
      if (there && shown.pick === n.i) a = 1;
      want.set([c[0], c[1], c[2], a], n.i * 4);
      const inner = !room ? 0 : far ? 1 : shown.place.group < 0 ? (n.kind === 0 ? 15 : 7.5) : room.out.has(n.i) ? (n.kind === 0 ? 9 : 7) : n.kind === 0 ? 22 : 13;
      size[n.i * 2] = (inner || d.size[n.kind] * grain * (n.id ? 1 : 1.5)) * (lit && bright ? (shown.pick === n.i && !room ? 2 : shown.found && !room ? 2.2 : 1.35) : 1);
      size[n.i * 2 + 1] = shown.by === 'see' && !n.open ? 1 : 0;
    }
    draw!.put('notes', 's', size);
    fadeUntil = clock + 1;
    go();
  }
  function place(time: number) {
    const d = cur, t = tall();
    for (const n of dots) still.set(d.at(n, t, time), n.i * 3);
  }
  const plain = (tone: number) => (shown.by === 'subject' || tone >= GREY ? subs[tone] : grey);
  function dustColours() {
    for (let i = 0; i < DUST_N; i++) { const c = plain(toneOf[i]); dC[i * 4] = c[0]; dC[i * 4 + 1] = c[1]; dC[i * 4 + 2] = c[2]; }
    draw!.put('dust', 'c', dC);
    const veil = all[design].veil;
    if (!veil) return;
    const a = new Float32Array(VEIL.corners * 3), c = new Float32Array(VEIL.corners * 4);
    let o = 0;
    for (let n = VEIL.curtains - 1; n >= 0; n--)
      for (let i = 0; i < VEIL.strips; i++)
        for (let row = 0; row < 3; row++)
          for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
            const u = (i + x) / VEIL.strips, [p, q, by] = veil.tone(u);
            a.set([u, n, row + y], o * 3);
            c.set([...blend(plain(p), plain(q), by), Math.min(1, u * 9, (1 - u) * 9)], o * 4);
            o++;
          }
    draw!.put('veil', 'a', a);
    draw!.put('veil', 'c', c);
  }
  function dustTo(first: boolean) {
    const d = all[design], k = ease(dustChange()), t = tall();
    if (!first) for (let i = 0; i < DUST_N * 3; i++) dA[i] = k >= 0.99 ? dB[i] : dA[i] + (dB[i] - dA[i]) * k;
    for (let i = 0; i < DUST_N; i++) {
      const p = d.dust(i, t);
      for (let j = 0; j < 3; j++) (dB[i * 3 + j] = p[j]), (dV[i * 3 + j] = p[6 + j] || 0);
      toneOf[i] = p[3];
      dC[i * 4 + 3] = p[4];
      dS[i * 2] = p[5];
    }
    if (first) dA.set(dB);
    for (const [part, list] of [['a', dA], ['b', dB], ['s', dS], ['v', dV]] as const) draw!.put('dust', part, list);
    dustColours();
  }
  for (let k = 0; k < DUST_N; k++) { const x = Math.sin((k + 0.77) * 127.1 + 311.7) * 43758.5453; dS[k * 2 + 1] = x - Math.floor(x); }

  function show(to: number, first = false) {
    design = ((to % all.length) + all.length) % all.length;
    shown = { ...shown, place: first ? shown.place : ALL };
    paints();
    dustTo(first);
    dustSince = first ? -9 : clock;
    move(first);
  }
  /** The notes go to their places in the design, or in the subject that was opened. */
  function move(first = false) {
    enter();
    const d = cur;
    from.set(pos);
    since = first ? -9 : clock;
    place(moves() ? now : 0);
    paint();
    aim = { yaw: d.yaw, pitch: d.pitch, zoom: 1 };
    if (first) (view = { ...aim }), col.set(want);
    else { const turn = Math.PI * 2; view.yaw = aim.yaw + ((((view.yaw - aim.yaw + Math.PI) % turn) + turn) % turn) - Math.PI; }
    names();
  }

  // ---- names over the picture ----
  type Tag = { e: HTMLSpanElement; label: Label; w: number; h: number; go: Name['go'] | null; sub: number; under: boolean; box: number[] | null };
  let tags: Tag[] = [];
  /** A few notes of each subject, whose middle carries its name where the design has no place for it. */
  const some = data.subjects.map((_, k) => { const its = dots.filter((n) => n.sub === k).sort((a, b) => a.kind - b.kind || a.seed - b.seed); return its.slice(0, 40).map((n) => n.i); });
  function names() {
    tags.forEach((t) => t.e.remove());
    tags = [];
    const tag = (label: Label, o: { go?: Name['go']; sub?: number; under?: boolean; look?: string } = {}) => {
      const e = document.createElement('span');
      e.textContent = label.text.length > 60 ? `${label.text.slice(0, 58)}…` : label.text;
      e.className = o.look || '';
      e.style.opacity = '0';
      tagsIn.append(e);
      tags.push({ e, label, w: 0, h: 0, go: o.go ?? null, sub: o.sub ?? -1, under: o.under || false, box: null });
    };
    if (room) return room.names.forEach((n) => tag({ text: n.text, mode: 'mid', pos: () => n.pos(at) }, { go: n.go === -1 ? undefined : n.go, under: true, look: n.big ? '' : 'is-note' }));
    // Only the subjects have a name here. In a tall, thin design each takes one of its notes at a height of its own.
    const own = all[design].labels(tall()), upright = ['helix', 'storm', 'layers'].includes(all[design].id), many = data.subjects.length;
    let top = -9, low = 9;
    for (let i = 0; i < N; i++) (top = Math.max(top, still[i * 3 + 1])), (low = Math.min(low, still[i * 3 + 1]));
    data.subjects.forEach((s, k) => {
      const y = top + ((low - top) * (k + 0.6)) / many, its = some[k];
      let high = its[0], gap = 9;
      if (upright) for (const n of dots) if (n.sub === k && Math.abs(still[n.i * 3 + 1] - y) < gap) (gap = Math.abs(still[n.i * 3 + 1] - y)), (high = n.i);
      const middle = (): P3 => { const m: P3 = [0, 0, 0]; for (const i of its) for (const j of [0, 1, 2]) m[j] += pos[i * 3 + j] / its.length; return m; };
      tag(own.find((l) => l.text === s.name) || { text: s.name, mode: 'mid', pos: upright ? () => at(high) : middle }, { go: data.inside.into(k), sub: k });
    });
    for (const l of own) if (l.mode === 'left') tag(l, { look: 'is-note' });
    if (shown.found) for (const p of data.inside.places([...shown.found]).slice(0, 4)) tag({ text: p.name, mode: 'mid', pos: () => at(p.best.i) }, { go: p.place, under: true, look: 'is-place' });
  }
  // The same swaying as in the shaders, for names and for the notes themselves.
  const bend = (p: P3): P3 => {
    const w = cur.wave, t = moves() ? now : 0;
    if (w === 2) p[0] += Math.sin(t * 0.7 + p[1] * 1.5) * 0.025 * Math.max(0, p[1]);
    else if (w === 3) p[1] += (Math.sin(t * 0.8 + p[0] * 2.1 + p[2] * 1.2) * 0.05 + Math.sin(t * 1.1 - p[0] * 3.7 + p[2] * 2.6) * 0.026) * clamp(1 + (p[1] - 0.4) * 1.1, 0.15, 1);
    else if (w === 5 && p[2] > -1.85 && p[2] < 0.75) (p[0] += Math.sin(t * 0.35 + p[2] * 2 + p[0] * 1.5) * 0.06), (p[2] += Math.sin(t * 0.5 + p[0] * 2.6) * 0.1);
    return p;
  };
  const at = (i: number): P3 => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  function toScreen(point: P3): P3 {
    const { r, off, d, f, asp, mid } = V!, p = bend([...point]);
    p[0] -= off[0];
    p[1] -= off[1];
    const x = r[0] * p[0] + r[3] * p[1] + r[6] * p[2], y = r[1] * p[0] + r[4] * p[1] + r[7] * p[2], q = r[2] * p[0] + r[5] * p[1] + r[8] * p[2], z = d - q;
    return [(((x * f) / asp / z + mid[0] + 1) / 2) * width, ((1 - (y * f) / z - mid[1]) / 2) * height, q];
  }
  let free: Free = { left: 0, right: 1, top: 0, bottom: 1 };
  function moveNames() {
    const taken: number[][] = [], settled = change() > 0.75, hits = shown.found, at4 = hits && !room ? new Set([...hits].map((i) => dots[i].sub)) : null;
    for (const t of tags) {
      const [x, y, q] = toScreen(t.label.pos(moves() ? now : 0));
      t.box = null;
      let ok = settled && shown.names && !(t.label.front && q < 0.2) && V!.d - q > 0.3 && x > free.left && x < free.right;
      if (ok) (t.w ||= t.e.offsetWidth), (t.h ||= t.e.offsetHeight);
      const left = clamp(t.label.mode === 'left' ? x - t.w * 0.2 : x - t.w / 2, free.left + 6, Math.max(free.left + 6, free.right - t.w - 6)), rest = t.under ? y + 9 : t.label.mode === 'left' ? y + 2 : y - 10;
      let top = rest;
      if (ok) {
        const clear = (to: number) => to > free.top - 30 && to < free.bottom - 8 && !taken.some((b) => b[0] < left + t.w + 2 && b[2] > left - 2 && b[1] < to + Math.max(22, t.h) && b[3] > to);
        const aside = (t.sub >= 0 ? ASIDE : [0]).find((by) => clear(rest + by));
        if (aside === undefined) ok = false;
        else top = rest + aside;
      }
      if (ok) taken.push((t.box = [left - 2, top, left + t.w + 2, top + Math.max(22, t.h)]));
      t.e.style.opacity = !ok ? '0' : at4 && t.sub >= 0 && !at4.has(t.sub) ? '0.3' : '1';
      if (ok) t.e.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
    }
  }

  // ---- one picture ----
  function measure() {
    const was = [width, height] as const, upright = tall();
    width = canvas.clientWidth || 1;
    height = canvas.clientHeight || 1;
    D = Math.min(devicePixelRatio || 1, sharp, Math.sqrt(PIXELS / (width * height)));
    const w = Math.round(width * D), h = Math.round(height * D);
    if (canvas.width !== w || canvas.height !== h) (canvas.width = w), (canvas.height = h);
    free = on.free();
    return was[0] > 0 && upright !== tall();
  }
  function picture(dt: number) {
    const d = cur, t = ease(change()), T = tall();
    const resting = awake - performance.now(), pace = moves() ? clamp(resting / SLOWING_MS, 0, 1) : 0;
    now += dt * pace;
    if (d.spin && !held && shown.pick < 0) aim.yaw += d.spin * dt * pace;
    const sway = moves() && d.sway ? Math.sin(now * 0.22) * d.sway : 0, k = calm ? 1 : 1 - Math.exp(-dt * 6);
    for (const q of ['yaw', 'pitch', 'zoom'] as const) view[q] += (aim[q] - view[q]) * k;
    const y = view.yaw + sway, c = Math.cos(y), s = Math.sin(y), C = Math.cos(view.pitch), P = Math.sin(view.pitch), r = [c, P * s, -C * s, 0, C, P, s, -P * c, C * c], roll = d.roll ? d.roll(T) * t : 0, f = 2.6, asp = width / height;
    if (roll) for (let j = 0; j < 9; j += 3) { const a = r[j], b = r[j + 1]; r[j] = a * Math.cos(roll) - b * Math.sin(roll); r[j + 1] = a * Math.sin(roll) + b * Math.cos(roll); }
    const fw = Math.max(0.2, (free.right - free.left) / width), fh = Math.max(0.2, (free.bottom - free.top) / height), [bw, bh] = d.box(T), goal = (Math.max((bw * f) / asp / fw, (bh * f) / fh) * 1.04) / view.zoom;
    const way = V && t < 1 ? Math.min(1, k * 1.3) : 1;
    const off = d.shift ? d.shift(T) : [0, 0];
    dim += ((d.dustA ?? 1) - dim) * (way >= 1 ? 1 : Math.min(1, k * 1.3));
    V = { r, d: V ? V.d + (goal - V.d) * way : goal, ref: V ? V.ref + (goal - V.ref) * way : goal, off: V ? [V.off[0] + (off[0] - V.off[0]) * way, V.off[1] + (off[1] - V.off[1]) * way] : [off[0], off[1]], f, asp, mid: [(free.left + free.right) / width - 1, 1 - (free.top + free.bottom) / height] };
    const time = moves() ? now : 0;
    if (d.moving) place(time);
    const wob = moves() && d.float ? 0.012 : 0;
    for (const n of dots) {
      const u = t >= 1 ? 1 : ease(clamp(change() * 1.5 - n.seed * 0.5, 0, 1)), b = Math.sin(u * Math.PI) * 0.4;
      for (let j = 0; j < 3; j++) {
        const q = n.i * 3 + j;
        pos[q] = from[q] + (still[q] - from[q]) * u + (t < 1 ? b * Math.sin(n.seed * 90 + j * 2) : 0) + (wob ? Math.sin(now * (0.3 + n.seed * 0.3) + n.seed * 50 + j * 2) * wob : 0);
      }
    }
    const fade = calm ? 1 : 1 - Math.exp(-dt * 7);
    for (let i = 0; i < N * 4; i++) col[i] += (want[i] - col[i]) * fade;
    if (d.wave) for (let i = 0; i < N; i++) swayed.set(bend(at(i)), i * 3);
    const drawn = d.wave ? swayed : pos;
    draw!.put('notes', 'a', drawn);
    draw!.put('notes', 'c', col);

    // Links: all of them faintly in some designs, and those of the chosen note in every one.
    let L = 0;
    const strong = shown.links ? d.lines * (dark() ? 1 : 1.5) * Math.min(1, (2000 / Math.max(1, links.length)) ** 0.5) : 0;
    if (strong || shown.pick >= 0)
      for (const [a, b] of links) {
        const mine = a === shown.pick || b === shown.pick, al = Math.min(col[a * 4 + 3], col[b * 4 + 3]) * (mine ? 0.75 : strong * (shown.pick >= 0 ? 0.5 : lit ? 0.6 : 1)) * (change() < 1 ? 0.5 : 1);
        if (al < 0.002 || (room && !(room.pos.has(a) && room.pos.has(b)))) continue;
        for (const [q, i] of [[0, a], [1, b]] as const) {
          lA.set(drawn.subarray(i * 3, i * 3 + 3), L * 6 + q * 3);
          const e = L * 8 + q * 4;
          lC[e] = col[i * 4]; lC[e + 1] = col[i * 4 + 1]; lC[e + 2] = col[i * 4 + 2]; lC[e + 3] = al;
        }
        L++;
      }
    if (L) (draw!.put('links', 'a', lA.subarray(0, L * 6)), draw!.put('links', 'c', lC.subarray(0, L * 8)));
    const up = clamp((t - 0.6) * 2.5, 0, 1) * (dark() ? 1 : 1.3);
    let panes = 0;
    if (d.panes && up)
      for (const { corners, tone, strength } of d.panes(T))
        for (const q of [0, 1, 2, 0, 2, 3]) { pA.set(corners[q], panes * 3); pC.set([...plain(tone), strength * (q < 2 ? 1 : 0.5) * up], panes * 4); panes++; }
    if (panes) (draw!.put('pane', 'a', pA), draw!.put('pane', 'c', pC));
    let boxes = 0;
    if (d.houses && t > 0.5) {
      const list = d.houses.list().slice(0, MOST_BOXES);
      draw!.put('box', 'a', new Float32Array(list.flatMap((h) => [h.x, h.floors * 0.034 * (t - 0.5) * 2, h.z])));
      draw!.put('box', 'c', new Float32Array(list.flatMap((h) => [...blend(ground, subs[shown.by === 'subject' ? h.s : GREY], dark() ? 0.1 : 0.3), 1])));
      boxes = list.length;
    }
    const old = clamp(shown.until / data.days, 0, 1), quiet = lit ? 0.3 : 1, unit = (f * height) / 2 / V.ref;
    draw!.frame({
      ...V, ground, time, px: D * clamp(unit / 235, 0.6, 1.5) * Math.sqrt(view.zoom), style: d.style, glow: d.glow, add: dark() ? d.glow : 0, t: dustChange(), fade: old * quiet * (dark() ? 1 : 0.8) * dim, thick: D * (room ? 1.1 : 0.8), drift: d.float ? 1 : 0,
      cell: d.houses?.cell || 0, grow: 1, fog: d.fog || 0, wave: d.wave || 0, swirl: d.swirl || 0, big: d.core ? d.core[0] * t : 0, tone: d.core ? (d.core[1] ? blend(ground, grey, 0.07) : dark() ? [0, 0, 0] : [0.05, 0.05, 0.06]) : ground,
      sgn: r[2] > 0 ? 1 : -1, sgz: r[8] > 0 ? 1 : -1, high: d.veil?.high(T) || 0, lit: up * old * (lit ? 0.45 : 1), tall: T ? 1 : 0,
      dustN: Math.floor(DUST_N * FEWER[level]), notesN: N, boxN: boxes, paneN: panes, linksN: L, veilN: d.veil && up ? VEIL.corners : 0,
    });
    moveNames();
    if (growing) {
      const until = Math.min(data.days, shown.until + (dt * data.days) / GROW);
      shown = { ...shown, until };
      growing = until < data.days;
      on.until(until, !growing);
      paint();
    }
  }

  // ---- when it draws ----
  let frame = 0, ended = false, lost = false;
  const busy = () => growing || held || change() < 1 || dustChange() < 1 || clock < fadeUntil || Math.abs(aim.yaw - view.yaw) + Math.abs(aim.pitch - view.pitch) + Math.abs(aim.zoom - view.zoom) > 0.002 || (moves() && performance.now() < awake);
  function tick(ms: number) {
    frame = 0;
    if (ended || lost || document.hidden) return;
    if (last && ms - last < PICTURE_MS - 4) return void (frame = requestAnimationFrame(tick));
    const took = last ? ms - last : PICTURE_MS, dt = Math.min(0.06, took / 1000);
    last = ms;
    clock += dt;
    const before = performance.now();
    if (measure()) show(design, true);
    picture(dt);
    spent += performance.now() - before;
    pictures++;
    late = Math.max(0, late + (took > PICTURE_MS * 2.2 ? 1 : -0.4));
    if (late > 25 && level < FEWER.length - 1) (level++, (late = 0));
    else if (late > 25 && D > LEAST_SHARP) ((sharp = Math.max(LEAST_SHARP, D - 0.5)), (late = 0));
    canvas.dataset.still = String(!busy());
    if (busy()) frame = requestAnimationFrame(tick);
    else last = 0;
  }
  function go() {
    if (!frame && !ended) frame = requestAnimationFrame(tick);
  }
  const wake = () => {
    awake = performance.now() + REST_MS;
    go();
  };
  const seen = () => !document.hidden && wake();
  const gone = (e: Event) => (e.preventDefault(), (lost = true));
  document.addEventListener('visibilitychange', seen);
  canvas.addEventListener('webglcontextlost', gone);
  const sized = new ResizeObserver(go);
  sized.observe(canvas);
  measure();
  show(design, true);
  return {
    designs: all,
    show: (to) => (wake(), show(to)),
    set(to) {
      const was = shown;
      if (to.until !== was.until) growing = false;
      shown = to;
      if (to.apart !== was.apart) paints();
      if (to.by !== was.by || to.apart !== was.apart) dustColours();
      if (to.place.sub !== was.place.sub || to.place.group !== was.place.group || to.place.part !== was.place.part) move();
      else {
        paint();
        if (to.found !== was.found) names();
      }
      wake();
    },
    look(to) {
      theme = to;
      paints();
      dustColours();
      paint();
      // At once and without a fade: the new look spreads over the window, and the picture is part of it.
      col.set(want);
      if (V) picture(0);
    },
    calm: (to) => ((calm = to), go()),
    saving: (to) => ((saving = to), go()),
    grow() {
      if (shown.until >= data.days) shown = { ...shown, until: 0 };
      growing = !growing;
      if (!growing) on.until(shown.until, true);
      wake();
    },
    zoom(by) {
      aim.zoom = clamp(aim.zoom * by, 0.6, 6);
      wake();
    },
    turn(yaw, pitch) {
      const d = cur;
      if (room) return (aim.yaw = clamp(aim.yaw + yaw * 0.6, -0.5, 0.5)), (aim.pitch = clamp(aim.pitch + pitch, -0.35, 0.35)), wake();
      aim.yaw = d.lock ? clamp(aim.yaw + yaw * 0.6, -0.5, 0.5) : aim.yaw + yaw;
      aim.pitch = clamp(aim.pitch + pitch, d.lock ? 0.04 : d.low ? 0.12 : -1.3, d.lock ? 0.34 : 1.4);
      wake();
    },
    home() {
      aim = { yaw: cur.yaw, pitch: cur.pitch, zoom: 1 };
      wake();
    },
    wake,
    hold: (to) => ((held = to), wake()),
    tap(x, y) {
      const name = tags.find((t) => t.go !== null && t.box && x > t.box[0] - 8 && x < t.box[2] + 8 && y > t.box[1] - 10 && y < t.box[3] + 10);
      if (name) return name.go;
      const i = this.hit(x, y);
      if (i < 0) return null;
      const n = dots[i], { place: here, found } = shown, there = data.inside.placeOf(n);
      if (here.sub < 0) return found?.has(i) ? there : data.inside.into(n.sub);
      return n.sub === here.sub && here.group === there.group ? i : there;
    },
    hit(x, y) {
      let best = -1, far = on.phone ? 26 : 20;
      for (const n of dots) {
        if (want[n.i * 4 + 3] < 0.1 || (room && !room.pos.has(n.i))) continue;
        const [X, Y, q] = toScreen(at(n.i));
        // What faces the user counts before what lies behind it.
        const gap = Math.hypot(X - x, Y - y) - (n.kind === 0 ? 6 : 0) - q;
        if (gap < far) (far = gap), (best = n.i);
      }
      return best;
    },
    state: () => ({ still: !frame, pictures, ms: pictures ? spent / pictures : 0, dust: Math.floor(DUST_N * FEWER[level]), sharp: D, names: tags.filter((t) => t.box).map((t) => t.label.text) }),
    place: (i) => toScreen(at(i)).slice(0, 2) as [number, number],
    end() {
      ended = true;
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', seen);
      canvas.removeEventListener('webglcontextlost', gone);
      sized.disconnect();
      tags.forEach((t) => t.e.remove());
      draw.end();
    },
  };
}
