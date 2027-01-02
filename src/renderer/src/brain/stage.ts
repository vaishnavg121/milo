import type { Look } from '../theme';
import { MOST_BOXES, VEIL, makeDraw, type Frame } from './draw';
import { GREY, clamp, type BrainData, type Design, type Dot, type Label, type P3 } from './form';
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
const DUST = { wide: 26_000, phone: 16_000 };
/** A device that cannot keep up gets fewer specks. */
const FEWER = [1, 0.55, 0.3];
const TOPIC_NAMES = 70;

// A lightness, a colourfulness and a hue (OKLCH), made into red, green and blue.
const rgb = (L: number, C: number, h: number) => {
  const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => { v = clamp(v, 0, 1); return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055; });
};
const ofHex = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const css = (c: number[]) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`;
const blend = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** A colour as a lightness, a colourfulness and a hue. */
const lch = (hex: string) => {
  const [r, g, b] = ofHex(hex).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { C: Math.hypot(A, B), h: (Math.atan2(B, A) * 180) / Math.PI };
};
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
/** So many colours out of the theme that the user chose. Where the theme has fewer tones, the same tone comes lighter and darker. */
function ofTheme(look: Look, many: number): number[][] {
  const tones: { C: number; h: number }[] = [];
  // The dots of a theme are its own tones, each in a dark, a middle and a light step.
  for (const c of [look.primary, look.secondary, look.tertiary, ...look.dots.filter((_, i) => i % 3 === 1)].map(lch)) if (!tones.some((t) => apart(t.h, c.h) < 16 || (t.C < 0.012 && c.C < 0.012))) tones.push(c);
  const dark = look.base !== 'light', rows = Math.ceil(many / tones.length), steps = rows > 1 ? [...Array(rows).keys()].map((r) => (r / (rows - 1)) * 2 - 1) : [0];
  // The lightest, the darkest, and then what lies between them: neighbours are easy to tell apart.
  const order = steps.flatMap((_, i) => (i % 2 ? steps[rows - 1 - (i >> 1)] : steps[i >> 1]));
  return [...Array(many).keys()].map((i) => {
    const t = tones[i % tones.length], step = order[Math.floor(i / tones.length)];
    return rgb((dark ? 0.77 : 0.55) + step * (dark ? 0.13 : 0.12), t.C < 0.012 ? t.C : clamp(t.C * 1.5, 0.05, dark ? 0.12 : 0.13), t.h + step * 16);
  });
}
/** The colours of the subjects and of the kinds, as they are in the picture, for the lists beside it. */
export const palette = (look: Look, subjects: { name: string }[]) => {
  const other = subjects.at(-1)?.name === 'Other', { C, h } = lch(look.primary);
  return { subjects: [...ofTheme(look, subjects.length - Number(other)), ...(other ? [rgb(look.base === 'light' ? 0.6 : 0.72, Math.min(C, 0.012), h)] : [])], kinds: ofTheme(look, 5) };
};
export const colours = (look: Look, subjects: { name: string }[]) => {
  const p = palette(look, subjects);
  return { subjects: p.subjects.map(css), kinds: p.kinds.map(css) };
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
  /** Held by a finger or the mouse: it does not turn by itself. */
  hold: (held: boolean) => void;
  /** For tests: whether it draws, how long its work took for each picture, and the place of a note on the canvas. */
  state: () => { still: boolean; pictures: number; ms: number; dust: number };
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
    const k = dark(), p = palette(theme, data.subjects), { C, h } = lch(theme.primary), second = lch(theme.tertiary), soft = Math.min(C, 0.012);
    ground = ofHex(theme.background);
    accent = rgb(k ? 0.82 : 0.5, clamp(C * 1.1, 0.01, 0.1), h);
    grey = rgb(k ? 0.56 : 0.66, soft, h);
    kinds = p.kinds;
    subs = [...p.subjects];
    while (subs.length < GREY) subs.push(grey);
    subs.push(grey, accent, rgb(k ? 0.96 : 0.36, Math.min(C, k ? 0.025 : 0.05), h), rgb(k ? 0.8 : 0.6, clamp(second.C, 0.01, 0.1), second.h));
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
  const moves = () => shown.move && !calm && !saving;

  function paint() {
    const d = all[design];
    lit = shown.pick >= 0 ? new Set([shown.pick, ...near[shown.pick]]) : shown.found;
    for (const n of dots) {
      const there = shown.kinds[n.kind] && n.day <= shown.until, bright = !lit || lit.has(n.i);
      const c = shown.by === 'subject' ? subs[n.sub] : shown.by === 'kind' ? kinds[n.kind] : shown.by === 'see' ? (n.open ? accent : grey) : blend(grey, accent, (1 - n.age) ** 1.6);
      let a = !there ? 0 : !bright ? 0.13 : shown.by === 'see' && !n.open ? 0.55 : d.style === 0 && n.kind > 2 && !shown.found ? 0.8 : 1;
      if (there && shown.pick === n.i) a = 1;
      want.set([c[0], c[1], c[2], a], n.i * 4);
      size[n.i * 2] = d.size[n.kind] * grain * (n.id ? 1 : 1.5) * (lit && bright ? (shown.pick === n.i ? 2 : shown.found ? 1.8 : 1.35) : 1);
      size[n.i * 2 + 1] = shown.by === 'see' && !n.open ? 1 : 0;
    }
    draw!.put('notes', 's', size);
    fadeUntil = clock + 1;
    go();
  }
  function place(time: number) {
    const d = all[design], t = tall();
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
    const d = all[design], k = ease(change()), t = tall();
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
    const d = all[design];
    paints();
    from.set(pos);
    dustTo(first);
    since = first ? -9 : clock;
    place(moves() ? now : 0);
    paint();
    aim = { yaw: d.yaw, pitch: d.pitch, zoom: 1 };
    if (first) (view = { ...aim }), col.set(want);
    else { const turn = Math.PI * 2; view.yaw = aim.yaw + ((((view.yaw - aim.yaw + Math.PI) % turn) + turn) % turn) - Math.PI; }
    names();
  }

  // ---- names over the picture ----
  type Tag = { e: HTMLSpanElement; label: Label; w: number; note: number };
  let tags: Tag[] = [];
  const pages = dots.filter((n) => n.kind === 0 && n.id).sort((a, b) => near[b.i].length - near[a.i].length).slice(0, TOPIC_NAMES);
  function names() {
    tags.forEach((t) => t.e.remove());
    const tag = (label: Label, note = -1): Tag => {
      const e = document.createElement('span');
      e.textContent = label.text;
      if (note >= 0) e.className = 'is-page';
      e.style.opacity = '0';
      tagsIn.append(e);
      return { e, label, w: 0, note };
    };
    tags = [...all[design].labels(tall()).map((l) => tag(l)), ...pages.map((n: Dot) => tag({ text: n.title.length > 34 ? `${n.title.slice(0, 32)}…` : n.title, mode: 'mid', pos: () => at(n.i) }, n.i))];
  }
  // The same swaying as in the shaders, for names and for the notes themselves.
  const bend = (p: P3): P3 => {
    const w = all[design].wave, t = moves() ? now : 0;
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
    const taken: number[][] = [], settled = change() > 0.75, close = view.zoom > 1.45;
    for (const t of tags) {
      const [x, y, q] = toScreen(t.label.pos(moves() ? now : 0));
      let ok = settled && shown.names && (t.note < 0 || t.note === shown.pick || (close && shown.pick < 0 && want[t.note * 4 + 3] > 0.5));
      if (ok) t.w ||= t.e.offsetWidth;
      const left = clamp(t.label.mode === 'left' ? x - t.w * 0.2 : x - t.w / 2, free.left + 6, Math.max(free.left + 6, free.right - t.w - 6)), top = t.note >= 0 ? y + 7 : t.label.mode === 'left' ? y + 2 : y - 10;
      const box = [left - 2, top, left + t.w + 2, top + 22];
      if ((t.label.front && q < 0.2) || V!.d - q < 0.3 || taken.some((b) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1]) || top < free.top - 24 || top > free.bottom - 8 || x < free.left || x > free.right) ok = false;
      if (ok) taken.push(box);
      t.e.style.opacity = ok ? '1' : '0';
      if (ok) t.e.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
    }
  }

  // ---- one picture ----
  function measure() {
    D = Math.min(devicePixelRatio || 1, 2);
    const was = [width, height] as const, upright = tall();
    width = canvas.clientWidth || 1;
    height = canvas.clientHeight || 1;
    const w = Math.round(width * D), h = Math.round(height * D);
    if (canvas.width !== w || canvas.height !== h) (canvas.width = w), (canvas.height = h);
    free = on.free();
    return was[0] > 0 && upright !== tall();
  }
  function picture(dt: number) {
    const d = all[design], t = ease(change()), T = tall();
    const resting = awake - performance.now(), pace = moves() ? clamp(resting / SLOWING_MS, 0, 1) : 0;
    now += dt * pace;
    if (d.spin && !held && shown.pick < 0) aim.yaw += d.spin * dt * pace;
    const sway = moves() && d.sway ? Math.sin(now * 0.22) * d.sway : 0, k = calm ? 1 : 1 - Math.exp(-dt * 6);
    for (const q of ['yaw', 'pitch', 'zoom'] as const) view[q] += (aim[q] - view[q]) * k;
    const y = view.yaw + sway, c = Math.cos(y), s = Math.sin(y), C = Math.cos(view.pitch), P = Math.sin(view.pitch), r = [c, P * s, -C * s, 0, C, P, s, -P * c, C * c], roll = d.roll ? d.roll(T) * t : 0, f = 2.6, asp = width / height;
    if (roll) for (let j = 0; j < 9; j += 3) { const a = r[j], b = r[j + 1]; r[j] = a * Math.cos(roll) - b * Math.sin(roll); r[j + 1] = a * Math.sin(roll) + b * Math.cos(roll); }
    const fw = Math.max(0.2, (free.right - free.left) / width), fh = Math.max(0.2, (free.bottom - free.top) / height), [bw, bh] = d.box(T), goal = (Math.max((bw * f) / asp / fw, (bh * f) / fh) * 1.04) / view.zoom;
    const way = V && t < 1 ? Math.min(1, k * 1.3) : 1;
    V = { r, d: V ? V.d + (goal - V.d) * way : goal, ref: V ? V.ref + (goal - V.ref) * way : goal, off: d.shift ? d.shift(T) : [0, 0], f, asp, mid: [(free.left + free.right) / width - 1, 1 - (free.top + free.bottom) / height] };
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
        if (al < 0.002) continue;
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
      ...V, ground, time, px: D * clamp(unit / 235, 0.6, 1.5) * Math.sqrt(view.zoom), style: d.style, glow: d.glow, add: dark() ? d.glow : 0, t: change(), fade: old * quiet * (dark() ? 1 : 0.8) * (d.dustA ?? 1), drift: d.float ? 1 : 0,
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
  const busy = () => growing || held || change() < 1 || clock < fadeUntil || Math.abs(aim.yaw - view.yaw) + Math.abs(aim.pitch - view.pitch) + Math.abs(aim.zoom - view.zoom) > 0.002 || (moves() && performance.now() < awake);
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
      const recolour = to.by !== shown.by;
      if (to.until !== shown.until) growing = false;
      shown = to;
      if (recolour) dustColours();
      paint();
      wake();
    },
    look(to) {
      theme = to;
      paints();
      dustColours();
      paint();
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
      const d = all[design];
      aim.yaw = d.lock ? clamp(aim.yaw + yaw * 0.6, -0.5, 0.5) : aim.yaw + yaw;
      aim.pitch = clamp(aim.pitch + pitch, d.lock ? 0.04 : d.low ? 0.12 : -1.3, d.lock ? 0.34 : 1.4);
      wake();
    },
    home() {
      const d = all[design];
      aim = { yaw: d.yaw, pitch: d.pitch, zoom: 1 };
      wake();
    },
    wake,
    hold: (to) => ((held = to), wake()),
    hit(x, y) {
      let best = -1, far = on.phone ? 26 : 20;
      for (const n of dots) {
        if (want[n.i * 4 + 3] < 0.1) continue;
        const [X, Y, q] = toScreen(at(n.i));
        // What faces the user counts before what lies behind it.
        const gap = Math.hypot(X - x, Y - y) - (n.kind === 0 ? 6 : 0) - q;
        if (gap < far) (far = gap), (best = n.i);
      }
      return best;
    },
    state: () => ({ still: !frame, pictures, ms: pictures ? spent / pictures : 0, dust: Math.floor(DUST_N * FEWER[level]) }),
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
