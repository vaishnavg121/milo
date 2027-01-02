import { GREY, TAU, TINT, WARM, WHITE, bell, clamp, hash, mix, parts, reach, spread, type BrainData, type Design, type Label, type P3 } from './form';
import { moreShapes } from './more';

/**
 * Eighteen pictures of the same notes, chosen by the owner. Each says where every note stands, how large it is and how
 * it is drawn. All of them take 1 to 8 subjects with any number of pages.
 */
export function shapes(data: BrainData): Design[] {
  const { n: N, of, share, start, most } = parts(data);
  const names = data.subjects.map((s) => s.name);
  const subjects = (f: (s: number) => P3): Label[] => names.map((text, s) => ({ text, pos: () => f(s), mode: 'mid' }));
  const label = (text: string, pos: P3, mode: Label['mode'] = 'mid'): Label => ({ text, pos: () => pos, mode });
  /** With five or more subjects the last one stands in the middle of the others. */
  const centre = (s: number) => N === 1 || (N >= 5 && s === N - 1);
  const around = (s: number, turn: number) => (TAU * s) / (N >= 5 ? N - 1 : N) + turn;

  // ---- Night city: a round town, a district for each subject, the towers highest in the middle ----
  const B = 0.2, WIN = 0.034;
  type House = { x: number; z: number; s: number; floors: number };
  const houses: House[] = [];
  const home = new Map<number, House>();
  const lots: [number, number, number, number][] = [];
  for (let x = -14; x <= 14; x++) for (let z = -14; z <= 14; z++) if (x % 4 && z % 5) lots.push([x, z, Math.hypot(x, z) + hash(x * 7 + z * 13) * 0.8, (Math.atan2(z, x) / TAU + 1) % 1]);
  lots.sort((a, b) => a[2] - b[2]);
  of.forEach((list, s) => {
    if (!list.length) return;
    const inside = lots.filter((l) => l[3] >= start[s] && l[3] < start[s] + share[s]);
    const mid = start[s] + share[s] / 2;
    const all = inside.length ? inside : [[...lots].sort((a, b) => Math.abs(a[3] - mid) - Math.abs(b[3] - mid))[0]];
    const mine = all.slice(0, Math.max(1, Math.ceil(list.length / 6), Math.round(share[s] * 90))).map((l) => ({ x: l[0] * B, z: l[1] * B, s, floors: Math.round(3 + 34 * Math.exp(-((l[2] / 4.6) ** 2)) * (0.45 + 0.8 * hash(l[0] * 3 + l[1] * 11)) + 5 * hash(l[0] + l[1] * 5)) }));
    houses.push(...mine);
    [...list].sort((a, b) => a.kind - b.kind).forEach((d, k) => home.set(d.i, mine[k % mine.length]));
  });
  const windowAt = (h: House, seed: number, top = false): P3 => {
    const side = Math.floor(hash(seed + 0.1) * 4), c = (Math.floor(hash(seed + 0.3) * 4) - 1.5) * WIN, o = 0.078;
    const fl = top ? h.floors - Math.floor(hash(seed) * 2) : Math.floor(hash(seed + 0.6) * h.floors);
    return [h.x + [c, c, o, -o][side], (fl + 0.5) * WIN, h.z + [o, -o, c, c][side]];
  };

  // ---- Tree: branches above the ground, roots below it ----
  const curve = (p: P3, q: P3, c: P3, u: number) => p.map((v, i) => (1 - u) * (1 - u) * v + 2 * u * (1 - u) * c[i] + u * u * q[i]) as P3;
  const crown = (s: number, t: boolean): P3 => {
    const a = around(s, 0.5), r = centre(s) ? 0.1 : t ? 0.78 : 1.05;
    return [Math.cos(a) * r, (s % 2 ? 1.35 : 0.95) + (centre(s) ? (s % 2 ? 0 : 0.35) : 0), Math.sin(a) * r * 0.8];
  };
  const limb = (s: number, t: boolean, u: number) => {
    const c = crown(s, t);
    return curve([0, 0.02, 0], c, [c[0] * 0.12, c[1] * 0.72, c[2] * 0.12], u);
  };
  const TWIGS = data.subjects.map((s) => clamp(s.topics.length, 10, 30));
  const twig = (s: number, topic: number, t: boolean, u: number): P3 => {
    const k = topic % TWIGS[s], from = limb(s, t, 0.55 + 0.4 * hash(s * 31 + k)), c = crown(s, t), z = 1 - (2 * (k + 0.5)) / TWIGS[s], q = Math.sqrt(1 - z * z), a = k * 2.4;
    const e: P3 = [c[0] + Math.cos(a) * q * 0.44, c[1] + z * 0.36, c[2] + Math.sin(a) * q * 0.44];
    return curve(from, e, [(from[0] + e[0]) / 2, Math.max(from[1], e[1]) * 1.02, (from[2] + e[2]) / 2], u);
  };
  const root = (s: number, k: number, t: boolean, u: number): P3 => {
    const a = (TAU * (s + (k + 0.5) / 9)) / N + 0.5, r = (t ? 0.95 : 1.45) * (0.55 + 0.45 * hash(s * 9 + k)), d = 0.45 + 0.75 * hash(s * 5 + k * 3);
    const e: P3 = [Math.cos(a) * r, -0.55 - d, Math.sin(a) * r * 0.8];
    const p = curve([0, -0.45, 0], e, [e[0] * 0.75, -0.62, e[2] * 0.75], u);
    return [p[0] + Math.sin(u * 9 + k) * 0.03 * u, p[1], p[2] + Math.cos(u * 8 + k) * 0.03 * u];
  };

  // ---- Peaks: as high as there are notes ----
  const ranges = [false, true].map((t) => spread(N, t).map(([x, y], s): P3 => [x * 0.84, y * (t ? -0.78 : -0.85), 0.45 + 0.85 * Math.sqrt(share[s] / most)]));
  const peaks = (t: boolean) => ranges[+t];
  const rough = (x: number, z: number) => Math.abs(Math.sin(x * 4.1 + Math.sin(z * 3.3) * 1.3)) * 0.5 + Math.abs(Math.sin(z * 5.3 + Math.sin(x * 4.7))) * 0.32 + Math.abs(Math.sin(x * 9.1 + z * 7.3)) * 0.18;
  const ground = (x: number, z: number, t: boolean): [number, number] => {
    let h = 0.05, who = 0, best = 0;
    peaks(t).forEach(([px, pz, ph], s) => {
      const d = (x - px) ** 2 + (z - pz) ** 2, v = ph * Math.exp(-d / 0.17) + ph * 0.3 * Math.exp(-d / 0.55);
      h = Math.max(h, v) + Math.min(h, v) * 0.25;
      if (v > best) (best = v), (who = s);
    });
    return [h * (1.12 - 0.62 * rough(x, z)), who];
  };

  // ---- Globe: a country for each subject ----
  const LAND = share.map((_, s): P3 => {
    const y = 1 - (2 * (s + 0.5)) / N, q = Math.sqrt(1 - y * y), a = s * 2.4 + 0.4;
    return [Math.cos(a) * q, y * 0.92, Math.sin(a) * q];
  });
  const dot3 = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const onLand = (p: P3) => {
    let s = 0, best = -9;
    LAND.forEach((l, i) => {
      const v = dot3(p, l) + Math.sqrt(share[i]) * 0.22;
      if (v > best) (best = v), (s = i);
    });
    const edge = 0.87 - share[s] * 0.5 + 0.1 * Math.sin(p[0] * 9 + p[1] * 5) * Math.sin(p[2] * 8 - p[0] * 4) + 0.05 * Math.sin(p[1] * 21 + p[2] * 17);
    return dot3(p, LAND[s]) > edge ? s : -1;
  };
  const sphere = (k: number, n: number): P3 => {
    const y = 1 - (2 * (k + 0.5)) / n, q = Math.sqrt(1 - y * y), a = k * 2.399963;
    return [Math.cos(a) * q, y, Math.sin(a) * q];
  };
  const soil: P3[][] = names.map(() => []);
  for (let k = 0; k < 9000; k++) {
    const p = sphere(k, 9000), s = onLand(p);
    if (s >= 0) soil[s].push(p);
  }
  soil.forEach((l, s) => l.length || l.push(LAND[s]));
  const land = soil.flatMap((l, s) => l.map((p): [P3, number] => [p, s]));

  const LEVELS = ['Topics', 'Notes', 'Projects', 'Diary', 'Chats'];
  const level = (k: number, t: boolean) => (2 - k) * (t ? 0.74 : 0.56);
  const places = [false, true].map((t) => spread(N, t));
  const heart = (s: number, t: boolean): [number, number, number, number] => [...places[+t][s], (hash(s * 9 + 2) - 0.5) * 1.3, clamp(0.31 + share[s] * 0.75, 0.33, 0.62)];
  const room = (at: number[][], x: number, y: number): [number, number] => { const [X, Y] = reach(at); return [X + x, Y + y]; };
  const LONG = 2.25;
  const strand = (u: number, which: number, r = 0.56): P3 => {
    const a = u * TAU * 1.45 + which * Math.PI;
    return [Math.cos(a) * r, u * LONG, Math.sin(a) * r];
  };
  const toneAt = (u: number) => Math.floor(clamp((u + 1) / 2, 0, 0.999) * N);
  const ago = (() => {
    const d = data.days;
    return d < 60 ? `${d} day${d === 1 ? '' : 's'} ago` : d < 730 ? `${Math.round(d / 30.4)} months ago` : `${Math.round(d / 365)} years ago`;
  })();

  const first: Design[] = [
    { id: 'nebula', name: 'Nebula', line: 'Glowing clouds. Every subject is a cloud, every dot a note.', style: 0, glow: 1, yaw: -0.15, pitch: 0.12, spin: 0.035, lines: 0.04, fog: 0.5, float: true, dustA: 0.62,
      size: [5.5, 3.3, 4.4, 2.7, 2.3], box: (t) => room(places[+t], Math.max(t ? 0.87 : 0.78, 2.4 - 0.9 * N), Math.max(t ? 0.72 : 0.68, 1.9 - 0.7 * N)),
      at(d, t) {
        const h = heart(d.sub, t), a = d.sub * 50 + d.topic, w = h[3], i = d.i, r = d.kind === 0 ? 0 : 0.2 + 0.06 * d.kind;
        return [h[0] + bell(a + 0.1, a + 0.2) * w * 0.5 + bell(i + 0.11, i + 0.77) * r, h[1] + bell(a + 0.3, a + 0.4) * w * 0.46 + bell(i + 0.23, i + 0.41) * r, h[2] + bell(a + 0.5, a + 0.6) * w * 0.5 + bell(i + 0.61, i + 0.93) * r];
      },
      dust(k, t) {
        const s = Math.floor(hash(k + 0.05) * N), h = heart(s, t), w = h[3];
        if (k % 90 < 2) return [h[0] + bell(k + 0.1, k + 0.5) * w * 0.8, h[1] + bell(k + 0.2, k + 0.9) * w * 0.7, h[2] + bell(k, k + 0.7) * w * 0.8, s, 0.055, 55 + 50 * hash(k)];
        return [h[0] + bell(k + 0.1, k + 0.5) * w * 1.15, h[1] + bell(k + 0.2, k + 0.9) * w * 0.95, h[2] + bell(k + 0.3, k + 0.7) * w * 1.1, s, 0.3 + 0.7 * hash(k + 0.15), 1.2 + 1.7 * hash(k + 0.85) ** 4];
      },
      labels: (t) => subjects((s) => { const h = heart(s, t); return [h[0], h[1] + 0.42, h[2]]; }) },

    { id: 'layers', name: 'Layers', line: 'Glass sheets. Your topics lie on top, every word you said at the bottom.', style: 2, glow: 0, yaw: -0.7, pitch: 0.5, lines: 0.022, sway: 0.12,
      size: [7, 5, 6, 4.6, 3.8], box: (t) => (t ? [1.68, 2.1] : [2.0, 1.78]),
      at(d, t) {
        const g = (v: number) => Math.round(v / 0.05) * 0.05, a = around(d.sub, 0.4), c = centre(d.sub) ? [0, 0] : [Math.cos(a) * 0.68, Math.sin(a) * 0.68];
        const q = TAU * hash(d.i + 0.3), r = Math.sqrt(hash(d.i + 0.6)) * (N === 1 ? 0.9 : 0.36);
        return [g(clamp(c[0] + Math.cos(q) * r, -0.98, 0.98)), level(d.kind, t), g(clamp(c[1] + Math.sin(q) * r, -0.98, 0.98))];
      },
      dust(k, t) {
        const s = k % 5, y = level(s, t), a = (hash(k + 0.1) * 2 - 1) * 1.08, b = hash(k + 0.4) < 0.5 ? -1.08 : 1.08, c = s ? GREY : TINT;
        if (k % 4 === 0) return hash(k + 0.8) < 0.5 ? [a, y, b, c, 0.7, 1.7] : [b, y, a, c, 0.7, 1.7];
        const g = (h: number) => Math.round(((h * 2 - 1) * 1.05) / 0.07) * 0.07;
        return [g(hash(k + 0.2)), y, g(hash(k + 0.7)), c, s ? 0.3 : 0.5, 1.3];
      },
      panes: (t) => [4, 3, 2, 1, 0].map((s) => {
        const y = level(s, t), e = 1.08;
        return { corners: [[-e, y, -e], [e, y, -e], [e, y, e], [-e, y, e]], tone: s ? GREY : TINT, strength: s ? 0.1 : 0.2 };
      }),
      labels: (t) => LEVELS.map((x, s) => label(x, [-1.08, level(s, t), 1.08], 'left')) },

    { id: 'hole', name: 'Black hole', line: 'New notes burn bright near the middle, old ones drift out to the rim.', style: 0, glow: 1, yaw: 0, pitch: 0.17, lines: 0, lock: true, core: [0.46, 0], swirl: 1, dustA: 0.85, moving: true,
      size: [5, 3.2, 4.4, 2.8, 2.5], box: (t) => (t ? [1.75, 1.5] : [2.55, 1.15]),
      at(d, t, time) {
        const r = 0.72 + (t ? 0.95 : 1.5) * d.age ** 0.85 + bell(d.i, d.i + 0.3) * 0.05, a = (TAU * d.sub) / N - r * 2.1 + bell(d.i + 0.5, d.i + 0.8) * 0.2 * (7 / N) ** 0.7 + time * 0.06;
        return [Math.cos(a) * r, bell(d.i + 0.2, d.i + 0.9) * 0.018 * r, Math.sin(a) * r];
      },
      dust(k, t) {
        const P = 0.17, up = (a: number, r: number, z: number): P3 => [Math.cos(a) * r, Math.sin(a) * r * Math.cos(P) + z * Math.sin(P), -Math.sin(a) * r * Math.sin(P) + z * Math.cos(P)], q = hash(k + 0.4), o = k % 10;
        if (o < 2) return [...up(TAU * hash(k + 0.2), 0.492 + 0.01 * bell(k, k + 0.1), 0.02), WHITE, 0.8, -1.5];
        if (o < 5) {
          const a = Math.PI * hash(k + 0.2) * 1.1 - 0.157, far = hash(k + 0.6) ** 1.7;
          return [...up(a, 0.53 + 0.36 * far, 0.01), far < 0.35 ? WHITE : TINT, 0.75 * (1 - far * 0.75) * (0.45 + 0.55 * Math.sin(Math.max(0, a))), -1.3 - q];
        }
        if (o === 5) {
          const far = hash(k + 0.6) ** 2;
          return [...up(-Math.PI * hash(k + 0.2), 0.52 + 0.09 * far, 0.01), TINT, 0.5 * (1 - far), -1.3];
        }
        if (k % 400 === 9) return [(hash(k) - 0.5) * 1.8, 0.1, -0.5, TINT, 0.05, -130];
        const r = 0.58 + (t ? 1.25 : 1.9) * hash(k + 0.7) ** 1.5, a = TAU * hash(k + 0.2);
        return [Math.cos(a) * r, bell(k, k + 0.5) * 0.012 * r, Math.sin(a) * r, r < 0.85 ? WHITE : TINT, clamp(1.25 - r * 0.5, 0.12, 1) * (0.3 + 0.7 * q), 1.1 + 1.2 * q];
      },
      labels: (t) => names.map((text, s) => ({ text, mode: 'mid', pos: (time) => { const r = t ? 1.25 : 1.6, a = (TAU * s) / N - r * 2.1 + time * 0.06; return [Math.cos(a) * r, 0.07, Math.sin(a) * r]; } })) },

    { id: 'city', name: 'Night city', line: 'Every lit window is a note. Subjects are districts, and the largest have the towers.', style: 2, glow: 0, yaw: 0.6, pitch: 0.52, spin: 0.03, lines: 0, fog: 0.55, dustA: 1, low: true,
      size: [6, 4.8, 5.4, 4.2, 3.9], shift: () => [0, 0.22], box: (t) => (t ? [2.45, 1.75] : [2.65, 1.25]),
      at: (d) => windowAt(home.get(d.i)!, d.i + 0.17, d.kind === 0), houses: { cell: B * 0.74, list: () => houses },
      dust(k) {
        if (k % 5 < 3) {
          const h = houses[Math.floor(hash(k) * houses.length)];
          return [...windowAt(h, k + 0.7), hash(k + 0.2) < 0.7 ? WARM : h.s, 0.25 + 0.6 * hash(k + 0.9) ** 2, 2.3];
        }
        if (k % 350 === 4) {
          const h = houses[Math.floor(hash(k) * houses.length)];
          return [h.x, 0.1, h.z, h.s, 0.09, 90];
        }
        // Lights on the streets, one way white and the other way coloured.
        const e = 2.75, a = (hash(k + 0.1) * 2 - 1) * e, lane = hash(k + 0.6) < 0.5 ? -0.022 : 0.022, main = hash(k + 0.8) < 0.5;
        const q = (main ? Math.round((hash(k + 0.3) * 2 - 1) * 3) * 4 : Math.round((hash(k + 0.3) * 2 - 1) * 2) * 5) * B + lane, far = Math.hypot(a, q);
        if (far > e) return [a * 0.5, 0, q * 0.5, GREY, 0.1, 1];
        return [...(main ? [q, 0.004, a] : [a, 0.004, q]), lane > 0 ? WHITE : WARM, 0.85 * (1 - (far / e) * 0.8), 1.9];
      },
      labels: () => subjects((s) => { const m = TAU * (start[s] + share[s] / 2); return [Math.cos(m) * 1.3, 0.62, Math.sin(m) * 1.3]; }) },

    { id: 'tree', name: 'Tree of light', line: 'Topics and notes are the leaves. The roots, your days and chats, lie under the ground.', style: 0, glow: 0.85, yaw: 0.3, pitch: 0.1, spin: 0.07, lines: 0, fog: 0.35, dustA: 0.85, wave: 2,
      size: [5.5, 4, 5, 2.8, 2.4], box: (t) => (t ? [1.5, 1.85] : [2.2, 1.85]), shift: () => [0, 0.12],
      at(d, t) {
        const i = d.i, near = (p: P3, r: number): P3 => [p[0] + bell(i, i + 0.1) * r, p[1] + bell(i + 0.2, i + 0.3) * r, p[2] + bell(i + 0.4, i + 0.5) * r];
        if (d.kind > 2) return near(root(d.sub, i % 9, t, 0.12 + 0.86 * d.age), 0.022);
        return near(twig(d.sub, d.topic, t, d.kind === 0 ? 1 : 0.75 + 0.25 * hash(i)), d.kind ? 0.085 : d.topic < TWIGS[d.sub] ? 0 : 0.07);
      },
      dust(k, t) {
        const s = Math.floor(hash(k + 0.05) * N), o = k % 20, u = hash(k + 0.3), a = TAU * hash(k + 0.8);
        if (k % 240 === 0) return [...crown(s, t), s, 0.035, 170];
        if (o < 2) { const w = 0.05 + 0.1 * (1 - u) ** 3; return [Math.cos(a + u * 2) * w, -0.47 + u * 0.7, Math.sin(a + u * 2) * w, WHITE, 0.55, 1.3]; }
        if (o < 5) { const p = limb(s, t, u), w = 0.05 * (1 - u) + 0.012; return [p[0] + Math.cos(a) * w, p[1] + Math.sin(a) * w * 0.4, p[2] + Math.sin(a) * w, u < 0.4 ? WHITE : s, 0.5, 1.2]; }
        const k1 = Math.floor(hash(k) * TWIGS[s]);
        if (o < 8) { const p = twig(s, k1, t, u); return [p[0] + bell(k, k + 0.1) * 0.006, p[1], p[2] + bell(k, k + 0.2) * 0.006, s, 0.45, 1.1]; }
        if (o < 14) { const p = twig(s, k1, t, 0.7 + 0.3 * u), r = 0.085; return [p[0] + bell(k, k + 0.1) * r, p[1] + bell(k + 0.2, k + 0.3) * r, p[2] + bell(k + 0.4, k + 0.5) * r, s, 0.25 + 0.5 * hash(k + 0.7), 1.2 + hash(k + 0.6)]; }
        if (o < 18) { const p = root(s, Math.floor(hash(k) * 9), t, u), w = 0.02 * (1 - u) + 0.003; return [p[0] + Math.cos(a) * w, p[1] + Math.sin(a) * w, p[2], s, 0.34 * (1 - u * 0.6), 1.1]; }
        const r = Math.sqrt(hash(k + 0.9)) * (t ? 1.35 : 1.9);
        return [Math.cos(a) * r, -0.45 + bell(k, k + 0.1) * 0.006, Math.sin(a) * r, GREY, 0.5 * (1 - r / 2.1), 1.2];
      },
      labels: (t) => [...subjects((s) => { const c = crown(s, t); return [c[0] * 1.15, c[1] + 0.5, c[2] * 1.15]; }), label('Days and chats', [0, -1.62, 0.3])] },

    { id: 'peaks', name: 'Peaks', line: 'The more you know about a subject, the higher its mountain. Topics lie on top like snow.', style: 0, glow: 0.6, yaw: -0.25, pitch: 0.42, lines: 0, fog: 0.7, sway: 0.3, dustA: 1.25, low: true,
      size: [5, 3.6, 4.4, 2.6, 2.2], box: (t) => [Math.max(t ? 1.3 : 2, room(peaks(t), t ? 0.8 : 0.75, 0)[0]), t ? 1.7 : 1.25], shift: () => [0, 0.28],
      at(d, t) {
        const p = peaks(t)[d.sub], r = [0.13, 0.2, 0.3, 0.42, 0.5][d.kind], i = d.i, x = p[0] + bell(i, i + 0.3) * r, z = p[1] + bell(i + 0.5, i + 0.8) * r;
        return [x, ground(x, z, t)[0] + 0.018, z];
      },
      dust(k, t) {
        const [w, d] = t ? [1.55, 2.0] : [2.9, 1.55], rows = t ? 105 : 82;
        if (k % 12 === 0) { const a = TAU * hash(k), y = hash(k + 0.3); return [Math.cos(a) * 6, 0.5 + y * 3.4, Math.sin(a) * 6, WHITE, 0.5 * hash(k + 0.5) ** 2, 1.2]; }
        const row = Math.floor(hash(k + 0.2) * rows) / (rows - 1), x = (hash(k + 0.6) * 2 - 1) * w, z = (row * 2 - 1) * d, [h, s] = ground(x, z, t), out = Math.max(Math.abs(x) / w, Math.abs(z) / d);
        return [x, h, z, h > 0.78 ? WHITE : h < 0.09 ? GREY : s, clamp(0.1 + h * 0.95, 0, 0.85) * clamp((1 - out) * 5, 0, 1), 1.2];
      },
      labels: (t) => subjects((s) => { const p = peaks(t)[s]; return [p[0], ground(p[0], p[1], t)[0] * 1.02 + 0.2, p[1]]; }) },

    { id: 'globe', name: 'Globe', line: 'Your own planet at night. Subjects are countries, and notes are their lights.', style: 0, glow: 1, yaw: 0.2, pitch: 0.28, spin: 0.12, lines: 0, fog: 1.15, core: [0.985, 0.5], dustA: 0.8,
      size: [4.6, 3.2, 4, 2.7, 2.4], box: (t) => (t ? [1.5, 1.5] : [1.85, 1.28]),
      at(d) {
        const l = soil[d.sub], p = l[Math.floor(hash(d.i + 0.2) * l.length)], h = 1.004 + (d.kind === 0 ? 0.03 : 0.008);
        return [p[0] * h, p[1] * h, p[2] * h];
      },
      dust(k) {
        if (k < 6) return [0, 0, 0, TINT, 0.2, 330];
        if (k % 9 === 0) { const p = sphere(k, 26000); return [p[0] * 7, p[1] * 7, p[2] * 7, WHITE, 0.6 * hash(k) ** 3, 1.3]; }
        if (k % 3 === 0) { const p = sphere(Math.floor(hash(k) * 2600), 2600); return [p[0] * 1.002, p[1] * 1.002, p[2] * 1.002, GREY, 0.28, 1.1]; }
        const [p, s] = land[Math.floor(hash(k + 0.4) * land.length)];
        return [p[0] * 1.003, p[1] * 1.003, p[2] * 1.003, s, 0.7, 1.45];
      },
      labels: () => subjects((s) => LAND[s].map((v) => v * 1.1) as P3).map((l) => ({ ...l, front: true })) },

    { id: 'helix', name: 'Helix', line: 'One strand is what you did, the other what you learned. Time climbs upwards.', style: 0, glow: 1, yaw: 0, pitch: 0.05, spin: 0.22, lines: 0, fog: 0.55, dustA: 0.85, roll: (t) => (t ? 0.16 : 1.22),
      size: [5.4, 3.6, 4.8, 2.9, 2.5], box: (t) => (t ? [1.2, 2.5] : [2.75, 1.2]),
      at(d) {
        const u = 1 - 2 * d.age, i = d.i, p = strand(clamp(u + bell(i, i + 0.2) * 0.008, -1, 1), d.kind > 2 ? 0 : 1), r = [0.03, 0.075, 0.06, 0.05, 0.1][d.kind];
        return [p[0] + bell(i + 0.1, i + 0.6) * r, p[1] + bell(i + 0.3, i + 0.7) * r, p[2] + bell(i + 0.4, i + 0.9) * r];
      },
      dust(k) {
        const o = k % 10, u = hash(k + 0.3) * 2 - 1;
        if (k % 200 === 0) return [...strand(u, k % 400 ? 1 : 0), TINT, 0.05, 90];
        if (o < 5) { const p = strand(u, o % 2), r = 0.05; return [p[0] + bell(k, k + 0.1) * r, p[1] + bell(k + 0.2, k + 0.3) * r, p[2] + bell(k + 0.4, k + 0.5) * r, o % 2 ? toneAt(u) : WHITE, 0.5, 1.2]; }
        if (o < 9) { const q = Math.round(u * 34) / 34, a = strand(q, 0), b = strand(q, 1), w = hash(k + 0.8); return [mix(a[0], b[0], w), a[1], mix(a[2], b[2], w), w > 0.5 ? toneAt(q) : GREY, 0.5, 1.1]; }
        return [(hash(k) - 0.5) * 6, (hash(k + 0.2) - 0.5) * 6, (hash(k + 0.4) - 0.5) * 5, GREY, 0.45 * hash(k + 0.6), 1.1];
      },
      labels: () => [label('Newest', [0, 2.48, 0]), label(ago, [0, -2.48, 0])] },
  ];
  return [...first, ...moreShapes(data)];
}
