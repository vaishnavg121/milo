import { GREY, TAU, TINT, WHITE, ball, bell, clamp, hash, mix, parts, reach, spread, star, type BrainData, type Design, type Label, type P3 } from './form';

/** Ten more designs, in the same form as those in shapes.ts. */
export function moreShapes(data: BrainData): Design[] {
  const { n: N, share, start, subOf } = parts(data);
  const names = data.subjects.map((s) => s.name);
  const subjects = (f: (s: number, time: number) => P3): Label[] => names.map((text, s) => ({ text, pos: (time) => f(s, time), mode: 'mid' }));
  const label = (text: string, pos: P3): Label => ({ text, pos: () => pos, mode: 'mid' });

  // ---- Galaxy: two arms, the subjects one after the other. One subject alone lies along both. ----
  const SEG: [number, number, number][] = [];
  {
    const arms: number[][] = [[], []], sum = [0, 0];
    share.forEach((v, s) => { const a = sum[1] < sum[0] ? 1 : 0; arms[a].push(s); sum[a] += v; });
    // The larger ones lie further out, where there is more room.
    arms.forEach((l, a) => { let at = 0; [...l].reverse().forEach((s) => (SEG[s] = [a, at, (at += share[s] / (sum[a] || 1))])); });
  }
  const arm = (a: number, u: number): P3 => {
    const r = 0.36 + 1.75 * u ** 0.9, t = a * Math.PI + 3.5 * Math.log(r / 0.3);
    return [Math.cos(t) * r, Math.sin(t) * r, r];
  };
  const spot = (s: number, u: number, i: number, w: number, t: boolean): P3 => {
    const [a, from, to] = SEG[s], p = arm(N === 1 ? Math.round(Math.abs(i)) % 2 : a, from + (to - from) * u), f = t ? 0.86 : 1;
    return [(p[0] + bell(i, i + 0.3) * w) * f, bell(i + 0.1, i + 0.4) * 0.035 * (1 + w * 3), (p[1] + bell(i + 0.5, i + 0.8) * w) * f];
  };

  // ---- Cosmic web: the pages of each subject are knots, each tied to its nearest ones ----
  const KNOTS = data.subjects.map((s) => clamp(s.topics.length, 9, 30));
  const from = KNOTS.map((_, s) => KNOTS.slice(0, s).reduce((a, b) => a + b, 0));
  const whose = KNOTS.flatMap((k, s) => Array<number>(k).fill(s));
  const DEEP = [0, -0.35, 0.1, 0.4, -0.2, 0.55, 0.2, -0.3];
  const webs = [false, true].map((t) => {
    const C = spread(N, t).map(([x, y], s): P3 => [x * (t ? 0.85 : 1.03), y * (t ? 0.9 : 0.85), DEEP[s] * (t ? 0.8 : 1)]);
    const wide = (t ? 0.62 : 0.82) * (N === 1 ? 1.9 : N < 4 ? 1.35 : 1);
    const knots = whose.map((s, i): P3 => { const p = ball(i * 3.7 + 9, wide * (0.25 + 0.75 * hash(i + 0.5))); return [p[0] + C[s][0], p[1] + C[s][1], p[2] * 0.9 + C[s][2]]; });
    const far = (p: P3, q: P3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    const ties: [number, number, number][] = [];
    knots.forEach((p, i) => { for (const [d, j] of knots.map((q, j): [number, number] => [far(p, q), j]).sort((a, b) => a[0] - b[0]).slice(1, 5)) ties.push([i, j, d]); });
    for (let a = 0; a < N; a++) {
      const others = C.map((_, b) => b).filter((b) => b !== a).sort((x, y) => far(C[a], C[x]) - far(C[a], C[y])).slice(0, 3);
      for (const b of others) {
        const c: [number, number, number][] = [];
        for (let i = 0; i < KNOTS[a]; i++) for (let j = 0; j < KNOTS[b]; j++) c.push([from[a] + i, from[b] + j, far(knots[from[a] + i], knots[from[b] + j])]);
        c.sort((x, y) => x[2] - y[2]);
        for (const e of [c[0], c[4], c[11]]) ties.push(e, e);
      }
    }
    const [x, y] = reach(C);
    return { C, knots, ties, box: [x + wide * 0.85, y + wide * 1.05] as [number, number] };
  });
  const tie = (w: (typeof webs)[number], [i, j, d]: [number, number, number], u: number): P3 => {
    const a = w.knots[i], b = w.knots[j], m = Math.sin(u * Math.PI) * d * 0.16;
    return [0, 1, 2].map((q) => mix(a[q], b[q], u) + m * Math.sin(i * 2.1 + j * 1.3 + q * 2)) as P3;
  };

  // ---- Reactor: a ring for each subject, each tilted its own way ----
  const gap = Math.min(0.25, 0.75 / Math.max(1, N - 1));
  const RINGS = share.map((_, s) => {
    const a = s * 2.4 + 0.5, t = 0.35 + 0.5 * hash(s + 0.4), n: P3 = [Math.cos(a) * Math.sin(t), Math.sin(a) * Math.sin(t), Math.cos(t)], l = Math.hypot(n[2], n[0]);
    const u: P3 = [n[2] / l, 0, -n[0] / l], v: P3 = [n[1] * u[2], n[2] * u[0] - n[0] * u[2], -n[1] * u[0]];
    return { u, v, n, r: (N < 4 ? 0.8 : 0.56) + s * gap, go: (s % 2 ? -1 : 1) * (0.16 - s * 0.012) };
  });
  const onRing = (s: number, a: number, out = 0, up = 0): P3 => {
    const q = RINGS[s], r = q.r + out;
    return [0, 1, 2].map((i) => (Math.cos(a) * q.u[i] + Math.sin(a) * q.v[i]) * r + q.n[i] * up) as P3;
  };

  // ---- Northern lights: three curtains, one behind the other. draw.ts draws the curtains by the same rule. ----
  const veil = (c: number, u: number, t: boolean): P3 => [(u * 2 - 1) * (t ? 1.45 : 3.1), (t ? -0.35 : -0.2) + c * (t ? 0.5 : 0.28) + 0.16 * Math.sin(u * 7 + c * 2), -c * 0.75 + 0.3 * Math.sin(u * 9 + c * 1.7) + 0.07 * Math.sin(u * 23 + c)];
  const rays = (c: number, u: number) => 0.35 + 0.65 * Math.abs(Math.sin(u * 41 + c * 3 + 2 * Math.sin(u * 13))) * (0.5 + 0.5 * Math.sin(u * 6 + c * 2));
  const ridge = (x: number) => 0.16 * Math.abs(Math.sin(x * 1.9 + 1)) + 0.13 * Math.abs(Math.sin(x * 4.3)) + 0.05 * Math.abs(Math.sin(x * 11));
  const high = (t: boolean) => (t ? 1.75 : 1.35);

  // ---- Lotus: a petal for each subject in every row, and more than one each where there are few ----
  const PETALS = N * Math.ceil(5 / N);
  const petal = (row: number, k: number, u: number, v: number): P3 => {
    const a = (TAU * (k + (row % 2) * 0.5)) / PETALS + row * 0.12, open = [0.28, 0.7, 1.05, 1.38][row], long = [0.72, 0.98, 1.22, 1.42][row], w = Math.sin(Math.PI * Math.min(1, u ** 0.75 * 0.97 + 0.03)) * [0.25, 0.34, 0.43, 0.5][row] * Math.min(1.25, 7 / PETALS);
    const b = open * (0.35 + 0.65 * u) + u * u * 0.12, r = 0.1 + Math.sin(b) * u * long, y = Math.cos(b) * u * long * 0.95 + 0.12 * u ** 3, R = r - v * v * 0.13 * (1 - u * 0.4), x = v * w;
    return [Math.cos(a) * R - Math.sin(a) * x, y + v * v * 0.1 * u, Math.sin(a) * R + Math.cos(a) * x];
  };
  const petalOf = (s: number, i: number) => s + N * Math.floor(hash(i + 0.9) * (PETALS / N));
  const COUNT = ['', 'One petal', 'Two petals', 'Three petals', 'Four petals', 'Five petals', 'Six petals', 'Seven petals', 'Eight petals'];

  // ---- Comet ----
  const tail = (v: number, t: boolean): P3 => { const u = Math.max(0, v); return t ? [-0.55 + 1.25 * u ** 1.15, -1.45 + 3.3 * u, -0.5 * u] : [-2.05 + 4.5 * u, -0.55 + 1.35 * u ** 1.35, -0.7 * u]; };
  const strand = (s: number, u: number, t: boolean, r = 1): P3 => {
    const p = tail(u, t), a = (TAU * s) / N + u * 3.1, w = (0.07 + 0.52 * u ** 0.8) * r;
    return t ? [p[0] + Math.cos(a) * w, p[1] - Math.cos(a) * w * 0.25, p[2] + Math.sin(a) * w] : [p[0] - Math.cos(a) * w * 0.25, p[1] + Math.cos(a) * w, p[2] + Math.sin(a) * w];
  };

  // ---- Storm ----
  const funnel = (h: number, t: boolean) => 0.05 + 0.2 * h + (t ? 1.05 : 1.75) * h ** 5.5;
  const spine = (h: number) => [Math.sin(h * 4.4) * 0.24 * (1 - h), Math.cos(h * 2.6) * 0.1 * (1 - h)];
  const HIGH = [0.1, 0.24, 0.46, 0.68, 0.93];
  const upTo = (h: number, t: boolean) => (h * 2 - 1) * (t ? 1.45 : 1.08);

  // ---- Butterfly: the path of Lorenz, 1963 ----
  const path: number[][] = [];
  {
    let x = 0.1, y = 0, z = 20;
    for (let k = 0; k < 15400; k++) {
      const h = 0.005, dx = 10 * (y - x), dy = x * (28 - z) - y, dz = x * y - (8 / 3) * z;
      x += dx * h; y += dy * h; z += dz * h;
      if (k > 400) path.push([x / 11.5, (z - 25) / 13.5, y / 22, dx / 11.5, dz / 13.5, dy / 22]);
    }
  }
  const tone: number[] = [];
  path.map((p, i): [number, number] => [Math.atan2(p[1] - 0.05, Math.abs(p[0]) - 0.72) + (p[0] < 0 ? 10 : 0), i]).sort((a, b) => a[0] - b[0]).forEach(([, i], k, l) => (tone[i] = subOf(k / l.length)));
  const own: number[][][] = names.map(() => []);
  path.forEach((p, i) => own[tone[i]].push(p));
  own.forEach((l) => l.length || l.push(path[0]));
  const turnUp = (p: number[], t: boolean): P3 => (t ? [p[0] * 0.86, p[1] * 1.28, p[2]] : [p[0] * 1.3, p[1], p[2]]);
  const middle = own.map((l) => [0, 1, 2].map((i) => l.reduce((a, p) => a + p[i], 0) / l.length));

  // ---- Ringed planet and ocean ----
  const ringAt = (s: number, v: number, t: boolean) => (0.92 + (start[s] + share[s] * (0.07 + 0.86 * v)) * 1.25) * (t ? 0.88 : 1);
  const deep = (t: boolean) => (t ? 1.9 : 1.3), topY = (t: boolean) => (t ? 0.75 : 0.45);

  return [
    { id: 'galaxy', name: 'Galaxy', line: 'Subjects lie along two bright arms. Topics shine in the middle of an arm, chats drift at its edges.', style: 0, glow: 1, yaw: 0.5, pitch: 0.72, spin: 0.05, lines: 0, fog: 0.35, dustA: 0.8,
      size: [5.6, 3.4, 4.4, 2.7, 2.3], box: (t) => (t ? [1.6, 1.7] : [2.2, 1.45]),
      at: (d, t) => spot(d.sub, hash(d.i + 0.21), d.i, [0.03, 0.05, 0.09, 0.13, 0.17][d.kind], t),
      dust(k, t) {
        const o = k % 20, q = hash(k + 0.44), f = t ? 0.86 : 1;
        if (k % 300 === 7) { const s = subOf(q); return [...spot(s, hash(k), k, 0.05, t), s, 0.05, 90]; }
        if (k < 4) return [0, 0, 0, WHITE, 0.16, 190];
        if (o < 11) { const s = subOf(q); return [...spot(s, hash(k + 0.6), k, 0.05 + 0.11 * hash(k + 0.9), t), s, 0.25 + 0.6 * hash(k + 0.15), 1.2 + 1.6 * hash(k + 0.85) ** 4]; }
        if (o < 15) { const b = ball(k, Math.abs(bell(k, k + 0.2)) * 0.22); return [b[0], b[1] * 0.7, b[2], hash(k + 0.5) < 0.7 ? WHITE : N - 1, 0.7, 1.2]; }
        if (o < 19) { const r = 0.25 + 1.75 * Math.sqrt(hash(k + 0.7)), a = TAU * hash(k + 0.3); return [Math.cos(a) * r * f, bell(k, k + 0.1) * 0.04, Math.sin(a) * r * f, hash(k + 0.9) < 0.4 ? WHITE : TINT, 0.62 * (1.1 - r * 0.42), 1.15]; }
        return star(k);
      },
      labels: (t) => subjects((s) => { const p = spot(s, 0.5, 0, 0, t); return [p[0], 0.16, p[2]]; }) },

    { id: 'web', name: 'Cosmic web', line: 'The largest thing there is looks like a mind. Topics are the knots, links the threads between them.', style: 0, glow: 1, yaw: -0.2, pitch: 0.12, spin: 0.045, lines: 0, fog: 0.75, dustA: 0.9, float: true,
      size: [8, 3.4, 4.4, 2.7, 2.3], box: (t) => webs[+t].box,
      at(d, t) {
        const w = webs[+t], i = from[d.sub] + (d.topic % KNOTS[d.sub]), p = w.knots[i], near = (r: number) => p.map((v, j) => v + bell(d.i + j * 0.3, d.i + j * 0.3 + 0.5) * r) as P3;
        if (!d.kind) return d.topic < KNOTS[d.sub] ? p : near(0.1);
        if (d.kind > 2) return tie(w, w.ties[i * 4 + (d.i % 4)], hash(d.i + 0.2) ** 1.7 * 0.5).map((v, j) => v + bell(d.i + j, d.i + j + 0.5) * 0.022) as P3;
        return near(0.06);
      },
      dust(k, t) {
        const w = webs[+t], o = k % 20, some = (h: number) => Math.floor(h * whose.length);
        if (k % 160 === 3) { const i = some(hash(k)); return [...w.knots[i], whose[i], 0.07, 46 + 50 * hash(k + 0.2)]; }
        if (o < 15) {
          const l = w.ties[Math.floor(hash(k + 0.3) * w.ties.length)], u = hash(k + 0.6), p = tie(w, l, u), q = tie(w, l, Math.min(1, u + 0.12)), e = 0.012 + 0.03 * (Math.abs(u - 0.5) * 2) ** 3;
          return [p[0] + bell(k, k + 0.1) * e, p[1] + bell(k + 0.2, k + 0.3) * e, p[2] + bell(k + 0.4, k + 0.5) * e, whose[u < 0.5 ? l[0] : l[1]], 0.45 + 0.45 * (Math.abs(u - 0.5) * 2) ** 2, 1.25 + hash(k + 0.8) * 0.5, q[0] - p[0], q[1] - p[1], q[2] - p[2]];
        }
        if (o < 18) { const i = some(hash(k + 0.3)), b = ball(k, 0.09 * Math.abs(bell(k, k + 0.9))); return [...w.knots[i].map((v, j) => v + b[j]), whose[i], 0.8, 1.3]; }
        return [(hash(k) - 0.5) * (t ? 3.6 : 7), (hash(k + 0.2) - 0.5) * (t ? 5 : 3.6), (hash(k + 0.4) - 0.5) * 3, GREY, 0.4 * hash(k + 0.1), 1.1];
      },
      labels: (t) => subjects((s) => { const c = webs[+t].C[s]; return [c[0], c[1] + 0.42, c[2]]; }) },

    { id: 'planet', name: 'Ringed planet', line: 'Topics and notes are the planet. Your projects, days and chats circle it, one ring for each subject.', style: 0, glow: 0.9, yaw: 0.35, pitch: 0.36, sway: 0.16, lines: 0, fog: 0.3, core: [0.66, 0.5], swirl: 0.28, moving: true, dustA: 0.85, roll: (t) => (t ? 0.5 : 0.3),
      size: [5, 3.4, 4.2, 2.8, 2.4], box: (t) => (t ? [1.72, 1.6] : [2.3, 1.5]),
      at(d, t, time) {
        if (d.kind < 2) { const a = 2.399963 * d.i + time * 0.09, y = (hash(d.i + 0.3) * 2 - 1) * 0.95, q = Math.sqrt(1 - y * y); return [Math.cos(a) * q * 0.675, y * 0.675, Math.sin(a) * q * 0.675]; }
        const r = ringAt(d.sub, hash(d.i + 0.2), t), a = TAU * hash(d.i + 0.7) + (time * 0.118) / r ** 1.5;
        return [Math.cos(a) * r, bell(d.i, d.i + 0.1) * 0.004, Math.sin(a) * r];
      },
      dust(k, t) {
        const o = k % 20;
        if (k < 3) return [0, 0, 0, TINT, 0.1, 260];
        if (o < 7) {
          const y = hash(k + 0.2) * 2 - 1, q = Math.sqrt(1 - y * y), a = TAU * hash(k + 0.5), p = [Math.cos(a) * q, y, Math.sin(a) * q], lit = clamp((p[0] * -0.62 + p[1] * 0.5 + p[2] * 0.6) * 1.15 + 0.12, 0.03, 1), band = 0.55 + 0.45 * Math.sin(y * 17 + Math.sin(y * 41) * 0.8 + Math.sin(a * 3) * 0.12);
          return [...p.map((v) => v * 0.664), band > 0.6 ? WHITE : TINT, Math.min(1, lit * (0.5 + 0.8 * band)), -2.1];
        }
        if (o < 19) {
          const v = hash(k + 0.3), s = subOf(v), r0 = clamp((v - start[s]) / (share[s] || 1), 0, 1), r = ringAt(s, (Math.round(r0 * 9) / 9) * 0.7 + r0 * 0.3, t), a = TAU * hash(k + 0.8), thick = 0.35 + 0.65 * Math.abs(Math.sin(r * 47) * Math.sin(r * 19 + 1));
          return [Math.cos(a) * r, bell(k, k + 0.6) * 0.003, Math.sin(a) * r, hash(k + 0.1) < 0.7 ? s : WHITE, thick * 0.95, 1.3];
        }
        return star(k);
      },
      labels: (t) => subjects((s) => { // Beside the planet, never in front of it.
        const q = (s % 4 < 2 ? 1 : -1) * (0.12 + 0.07 * s), a = s % 2 ? Math.PI - q : q, r = ringAt(s, 0.5, t); return [Math.cos(a) * r, 0.05, Math.sin(a) * r]; }) },

    { id: 'comet', name: 'Comet', line: 'The newest day is the burning head. Every day behind it falls back into the tail.', style: 0, glow: 1, yaw: 0.1, pitch: 0.05, sway: 0.18, lines: 0, fog: 0.35, dustA: 0.95,
      size: [5, 3.3, 4.4, 2.8, 2.4], box: (t) => (t ? [1.35, 2.05] : [2.75, 1.25]), shift: (t) => (t ? [0.1, 0.1] : [0.15, 0.1]),
      at(d, t) {
        const u = 0.03 + 0.95 * d.age ** 0.9, p = strand(d.sub, u, t, 0.75 + 0.3 * hash(d.i)), e = [0.01, 0.02, 0.03, 0.035, 0.05][d.kind] * (1 + u * 1.5);
        return [p[0] + bell(d.i, d.i + 0.1) * e, p[1] + bell(d.i + 0.2, d.i + 0.3) * e, p[2] + bell(d.i + 0.4, d.i + 0.5) * e];
      },
      dust(k, t) {
        const h = tail(0, t), o = k % 20;
        if (k < 3) return [...h, WHITE, 0.3, 120];
        if (k < 6) return [...h, TINT, 0.12, 420];
        if (k % 220 === 9) { const s = Math.floor(hash(k + 0.2) * N), u = 0.15 + 0.8 * hash(k); return [...strand(s, u, t, 0.7), s, 0.05, 60 + 90 * u]; }
        if (o < 2) { const b = ball(k, 0.1 * Math.abs(bell(k, k + 0.5))); return [h[0] + b[0], h[1] + b[1], h[2] + b[2], WHITE, 0.9, 1.5]; }
        if (o < 18) {
          const s = Math.floor(hash(k + 0.2) * N), u = hash(k + 0.6) ** 1.35, r = o < 12 ? 0.8 + 0.25 * bell(k, k + 0.1) : hash(k + 0.9) * 1.15, p = strand(s, u, t, r), q = strand(s, Math.min(1.1, u + 0.09), t, r);
          return [...p, u < 0.06 || hash(k + 0.5) < 0.12 ? WHITE : s, (1 - u * 0.8) * (0.25 + 0.6 * hash(k + 0.7)), 1.15 + hash(k + 0.4) ** 3, q[0] - p[0], q[1] - p[1], q[2] - p[2]];
        }
        return star(k);
      },
      labels: (t) => subjects((s) => strand(s, 0.34 + (0.56 * s) / Math.max(1, N - 1), t, 1.12)) },

    { id: 'aurora', name: 'Northern lights', line: 'Each subject has its own light in the sky. New notes glow at the lower edge, old ones fade upwards.', style: 0, glow: 1, yaw: 0, pitch: 0.05, sway: 0.1, lines: 0, fog: 0.18, lock: true, wave: 5, dustA: 1,
      size: [4.8, 3.2, 4.2, 2.8, 2.4], box: (t) => (t ? [1.25, 1.95] : [2.75, 1.32]), shift: (t) => (t ? [0, 0.45] : [0, 0.42]),
      veil: { high, tone(u) {
        const s = subOf(Math.min(0.999, u)), e = (start[s] + share[s] - u) / 0.05;
        return e < 1 && s < N - 1 ? [s, s + 1, 0.5 - e * 0.5] : u - start[s] < 0.05 && s ? [s, s - 1, 0.5 - (u - start[s]) / 0.1] : [s, s, 0];
      } },
      at(d, t) {
        const p = veil(d.i % 3, start[d.sub] + share[d.sub] * (0.05 + 0.9 * hash(d.i + 0.3)), t);
        return [p[0], p[1] + d.age ** 1.3 * high(t) * (0.55 + 0.45 * hash(d.i + 0.8)), p[2]];
      },
      dust(k, t) {
        const o = k % 20, low = t ? -1.0 : -0.6, w = t ? 1.9 : 3.8;
        if (o < 15) {
          const c = Math.floor(hash(k + 0.1) * 3), ray = Math.floor(hash(k + 0.3) * 190), u = clamp((ray + 0.5) / 190 + bell(k, k + 0.7) * 0.0011, 0, 0.999), g = hash(ray * 1.7 + c) < 0.2 ? 1.5 : 0.35 + 0.6 * rays(c, u), h = hash(k + 0.6) ** 1.25 * 1.05 * g, p = veil(c, u, t), s = subOf(u), y = p[1] + h * high(t);
          if (o === 14) return [p[0], low - (y - low) * 0.55, p[2], s, 0.2 * Math.exp(-h), 1.3];
          return [p[0], y, p[2], h < 0.02 ? WHITE : s, (0.25 + 0.3 * g) * (1 - h / g / 1.06) ** 1.1, 1.2, 0, 0.12 * g, 0];
        }
        if (o < 17) { const x = (hash(k) * 2 - 1) * w, y = hash(k + 0.5) ** 0.4; return [x, low + ridge(x) * y * (t ? 1.2 : 1), -1.9, y > 0.93 ? WHITE : GREY, y > 0.93 ? 0.9 : 0.45, 1.4]; }
        if (o < 18) return [(hash(k) * 2 - 1) * w, low - 0.02, hash(k + 0.4) * 2.6 - 1.4, GREY, 0.35, 1.1];
        const p = star(k, 6, 3, -3.5);
        return [p[0], Math.abs(p[1]) + low + 0.5, p[2], WHITE, 0.8 * hash(k + 0.4) ** 2, 1.3];
      },
      labels: (t) => subjects((s) => { const p = veil(0, start[s] + share[s] / 2, t); return [p[0], p[1] - 0.1 - (t ? s % 3 : s % 2) * 0.13, p[2]]; }) },

    { id: 'ocean', name: 'Ocean', line: 'Topics float on the surface. Projects, days and chats lie deeper, the further down the more was said.', style: 0, glow: 0.9, yaw: 0.25, pitch: 0.27, sway: 0.2, lines: 0, fog: 0.4, wave: 3, dustA: 1,
      size: [5.5, 4, 4.4, 2.9, 2.5], box: (t) => (t ? [1.4, 1.95] : [2.65, 1.32]), shift: (t) => (t ? [0, -0.15] : [0, -0.05]),
      at(d, t) {
        const w = t ? 1.3 : 2.6, top = topY(t), x = ((start[d.sub] + share[d.sub] * hash(d.i + 0.1)) * 2 - 1) * w, z = (hash(d.i + 0.5) * 2 - 1) * 1.1, down = [0, 0, 0.32, 0.58, 0.86][d.kind];
        return [x + bell(d.i, d.i + 0.2) * 0.06 * d.kind, d.kind < 2 ? top + 0.02 : top - (down + bell(d.i + 0.3, d.i + 0.6) * 0.07) * deep(t), z];
      },
      dust(k, t) {
        const o = k % 20, w = t ? 1.5 : 3.0, top = topY(t), mx = t ? 0.3 : 0.9, my = top + (t ? 0.95 : 0.72);
        if (k < 3) return [mx, my, -2.6, WHITE, 0.2, 190];
        if (o < 1) { const a = TAU * hash(k), r = Math.sqrt(hash(k + 0.3)) * 0.2; return [mx + Math.cos(a) * r, my + Math.sin(a) * r, -2.6, WHITE, 0.75, 1.4]; }
        if (o < 10) { const rows = 60, z = ((Math.floor(hash(k + 0.2) * rows) / rows) * 2 - 1) * 1.75 - 0.45, x = (hash(k + 0.6) * 2 - 1) * w, moon = Math.exp(-(((x - (t ? 0.25 : 0.7)) / (0.14 + 0.1 * (z + 2.2))) ** 2)); return [x, top, z, moon > 0.35 ? WHITE : TINT, 0.42 + 0.58 * moon, 1.4 + moon * 0.6]; }
        if (o < 11) { const s = subOf(hash(k + 0.4)), x = ((start[s] + share[s] * 0.5) * 2 - 1) * w * 0.9 + bell(k, k + 0.1) * 0.1, u = hash(k + 0.8); return [x + u * 0.25, top - 0.05 - u * deep(t) * 0.9, (hash(k + 0.3) - 0.5) * 1.4, s, 0.07 * (1 - u), 36]; }
        if (o < 16) { const u = hash(k + 0.8), x = hash(k + 0.1) * 2 - 1; return [x * w, top - 0.06 - u * deep(t), (hash(k + 0.3) - 0.5) * 2.4, subOf(((x + 1) / 2) * 0.999), 0.42 * (1 - u * 0.6) * hash(k + 0.7), 1.2, 0.02, 0.12, 0]; }
        if (o < 19) { const x = (hash(k + 0.1) * 2 - 1) * w, z = (hash(k + 0.5) * 2 - 1) * 1.5; return [x, top - deep(t) * 1.06 + 0.1 * Math.sin(x * 2.3 + z) + 0.05 * Math.sin(x * 6 - z * 3), z, GREY, 0.5, 1.2]; }
        const p = star(k);
        return [p[0], Math.abs(p[1]) * 0.6 + top + 0.15, p[2], WHITE, p[4], 1.3];
      },
      labels(t) {
        const e = t ? 1.3 : 2.6, top = topY(t), d = deep(t);
        return [label('Topics', [-e * 0.62, top + 0.16, 0.9]), ...([['Projects', 0.32], ['Diary', 0.58], ['Chats', 0.86]] as const).map(([x, v]) => label(x, [-e * 0.84, top - v * d, 0.9])), ...subjects((s) => [((start[s] + share[s] / 2) * 2 - 1) * e, top - d - (s % 2) * 0.13, 0.8])];
      } },

    { id: 'lotus', name: 'Lotus', line: N < 5 ? 'Petals in the colours of your subjects. Topics glow in the heart, chats lie on the outer leaves.' : `${COUNT[N]} in every row, one for each subject. Topics glow in the heart, chats lie on the outer leaves.`, style: 0, glow: 0.8, yaw: 0.2, pitch: 0.52, spin: 0.07, lines: 0, fog: 0.45, dustA: 0.85,
      size: [5.2, 3.4, 4.4, 2.8, 2.4], box: (t) => (t ? [1.42, 1.3] : [2.0, 1.12]), shift: () => [0, 0.28],
      at(d, t) {
        void t;
        const i = d.i;
        if (d.kind < 2) { const a = (TAU * (d.sub + hash(i + 0.2))) / N, r = 0.05 + 0.22 * Math.sqrt(hash(i + 0.6)); return [Math.cos(a) * r, 0.2 + 0.2 * hash(i + 0.8) + (d.kind ? 0 : 0.18), Math.sin(a) * r]; }
        return petal(d.kind === 2 ? (hash(i) < 0.5 ? 0 : 1) : d.kind === 3 ? 2 : 3, petalOf(d.sub, i), 0.25 + 0.74 * Math.sqrt(hash(i + 0.3)), (hash(i + 0.5) * 2 - 1) * 0.92);
      },
      dust(k) {
        const o = k % 20, q = Math.floor(hash(k + 0.05) * PETALS), s = q % N, row = Math.floor(hash(k + 0.15) * 4);
        if (k < 3) return [0, 0.3, 0, WHITE, 0.14, 150];
        if (k % 200 === 11) return [...petal(row, q, 0.6, 0), s, 0.045, 90];
        if (o < 7) { const e = hash(k + 0.4) * 2 - 1; return [...petal(row, q, hash(k + 0.6), Math.sign(e) * (1 - 0.012 * Math.abs(bell(k, k + 0.1)))), s, 0.8, 1.25]; }
        if (o < 10) { const vein = Math.round((hash(k + 0.4) * 2 - 1) * 5) / 5.5, u = hash(k + 0.6); return [...petal(row, q, u, vein), s, 0.2 + 0.35 * u, 1.05]; }
        if (o < 16) { const u = Math.sqrt(hash(k + 0.6)); return [...petal(row, q, u, hash(k + 0.4) * 2 - 1), u > 0.9 ? WHITE : s, 0.12 + 0.3 * u ** 2, 1.1]; }
        const a = TAU * hash(k + 0.2);
        if (o < 18) { const r = 0.3 + Math.floor(hash(k + 0.5) * 9) * 0.22 + bell(k, k + 0.1) * 0.01; return [Math.cos(a) * r, -0.16, Math.sin(a) * r, TINT, 0.5 * (1 - r / 2.6), 1.15, Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2]; }
        if (o < 19) { const r = 0.2 * Math.sqrt(hash(k + 0.5)); return [Math.cos(a) * r, 0.1 + hash(k + 0.7) * 0.35, Math.sin(a) * r, WHITE, 0.5, 1.2, 0, 0.25, 0]; }
        return star(k, 6, 4, -2);
      },
      labels: () => subjects((s) => petal(2, s, 1.06, 0)) },

    { id: 'reactor', name: 'Reactor', line: 'Topics and notes are the glowing heart. Each ring around it is a subject, and every ring turns at its own speed.', style: 0, glow: 1, yaw: -0.3, pitch: 0.18, spin: 0.05, lines: 0, fog: 0.45, moving: true, dustA: 0.95,
      size: [4.6, 3.2, 4.6, 3, 2.6], box: (t) => (t ? [1.5, 1.5] : [1.95, 1.42]),
      at(d, _t, time) {
        if (d.kind < 2) return ball(d.i, 0.2 + 0.12 * hash(d.i));
        return onRing(d.sub, TAU * hash(d.i + 0.4) + time * RINGS[d.sub].go, [0, 0, 0, 0.026, -0.026][d.kind], bell(d.i, d.i + 0.1) * 0.004);
      },
      dust(k) {
        const o = k % 20;
        if (k < 3) return [0, 0, 0, WHITE, 0.25, 120];
        if (k < 6) return [0, 0, 0, TINT, 0.1, 420];
        if (o < 3) { const b = ball(k, 0.33 + 0.008 * bell(k, k + 0.1)); return [...b, hash(k) < 0.4 ? WHITE : TINT, Math.abs(Math.sin(b[1] * 30)) > 0.25 ? 0.6 : 0.12, 1.15]; }
        if (o < 5) { const b = ball(k, 0.2 * Math.sqrt(hash(k + 0.9))); return [...b, WHITE, 0.5, 1.3, ...b]; }
        if (o < 16) {
          const s = Math.floor(hash(k + 0.2) * N), lane = o % 4, a0 = TAU * hash(k + 0.6), ticks = 48 + s * 12, on = hash(Math.floor((a0 / TAU) * (5 + s)) * 7 + s * 31) < 0.78, a = lane === 3 ? (Math.round((a0 / TAU) * ticks) / ticks) * TAU : a0;
          const out = [-0.05, 0.05, (hash(k + 0.3) - 0.5) * 0.08, 0.05 + 0.035 * hash(k + 0.8)][lane], p = onRing(s, a, out), q = onRing(s, a + 0.22 * Math.sign(RINGS[s].go), out);
          return [...p, s, on ? [0.75, 0.75, 0.28, 0.65][lane] : lane < 2 ? 0.22 : 0, 1.2, q[0] - p[0], q[1] - p[1], q[2] - p[2]];
        }
        if (o < 19) { const a = TAU * hash(k + 0.2), c = Math.floor(hash(k + 0.5) * 3), y = (c - 1) * 0.5, r = Math.sqrt(1.5 * 1.5 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r, GREY, c === 1 ? 0.55 : 0.28, 1.1]; }
        return star(k, 5, 4, -2);
      },
      labels: () => subjects((s) => onRing(s, 1.2 + s * 0.9, 0.1)) },

    { id: 'storm', name: 'Storm', line: 'Everything you say whirls on top. What matters is pulled down to the point.', style: 0, glow: 0.9, yaw: 0, pitch: 0.3, lines: 0, fog: 0.4, swirl: 0.75, moving: true, dustA: 0.95,
      size: [5.5, 3.8, 4.4, 2.8, 2.5], box: (t) => (t ? [1.4, 1.75] : [2.35, 1.35]), shift: (t) => (t ? [0, 0.05] : [0, 0]),
      at(d, t, time) {
        const h = clamp(HIGH[d.kind] + bell(d.i, d.i + 0.2) * [0.02, 0.05, 0.07, 0.07, 0.035][d.kind], 0.01, 1), r = funnel(h, t) * (d.kind === 4 ? 0.35 + 0.65 * hash(d.i + 0.9) : 1), a = TAU * (start[d.sub] + share[d.sub] * hash(d.i + 0.5)) + h * 5 + (time * 0.26) / Math.max(0.25, r), c = spine(h);
        return [c[0] + Math.cos(a) * r, upTo(h, t) + (d.kind === 4 ? bell(d.i, d.i + 0.7) * 0.05 : 0), c[1] + Math.sin(a) * r];
      },
      dust(k, t) {
        const o = k % 20;
        if (k < 3) return [0, upTo(0.04, t), 0, WHITE, 0.14, 110];
        if (k % 130 === 5) { const a = TAU * hash(k), r = (t ? 1.2 : 1.9) * Math.sqrt(hash(k + 0.1)); return [Math.cos(a) * r, upTo(0.97, t), Math.sin(a) * r, subOf(hash(k + 0.5)), 0.028, 130]; }
        const a = TAU * hash(k + 0.6), turn = (v: number) => ((v % 1) + 1) % 1;
        if (o < 10) { const h = hash(k + 0.3) ** 0.8, r = funnel(h, t) * (1 + 0.07 * bell(k, k + 0.1)), c = spine(h); return [c[0] + Math.cos(a) * r, upTo(h, t), c[1] + Math.sin(a) * r, hash(k + 0.2) < 0.4 ? GREY : subOf(turn((a - h * 5) / TAU)), 0.5, 1.2, -Math.sin(a) * 0.14, 0.05, Math.cos(a) * 0.14]; }
        if (o < 16) { const r = (t ? 1.3 : 2.1) * hash(k + 0.1) ** 0.6, lane = Math.sin(a * 2 - Math.log(r + 0.1) * 5); return [Math.cos(a) * r, upTo(0.96, t) + bell(k, k + 0.4) * 0.1 * (1.1 - r * 0.35) + 0.05 * lane, Math.sin(a) * r, hash(k + 0.2) < 0.35 ? GREY : subOf(turn((a + Math.log(r + 0.1) * 2.5) / TAU)), (0.15 + 0.5 * hash(k + 0.9)) * (0.55 + 0.45 * lane) + 0.08, 1.35]; }
        if (o < 19) { const r = 0.08 + (t ? 1.1 : 1.6) * hash(k + 0.1) ** 1.6; return [Math.cos(a) * r, upTo(0, t) + Math.abs(bell(k, k + 0.1)) * 0.09 * Math.exp(-r * 1.5), Math.sin(a) * r, r < 0.4 ? WHITE : GREY, 0.55 * (1.2 - r * 0.6), 1.2]; }
        return [...star(k).slice(0, 5), -1.3];
      },
      labels: (t) => ([['Chats', 4], ['Diary', 3], ['Projects', 2], ['Topics', 0]] as const).map(([x, k]) => label(x, [funnel(HIGH[k], t) * (k === 4 ? 0.7 : 1) + (k === 4 ? 0 : 0.3), upTo(HIGH[k], t) + (k === 4 ? 0.16 : 0), 0])) },

    { id: 'butterfly', name: 'Butterfly', line: 'One path that never crosses the same point twice. Each subject colours its own part of the wings.', style: 0, glow: 1, yaw: 0.25, pitch: 0.04, sway: 0.5, lines: 0, fog: 0.4, dustA: 0.95,
      size: [5.5, 3.4, 4.4, 2.8, 2.4], box: (t) => (t ? [1.5, 1.95] : [2.35, 1.5]), shift: () => [0, 0.05],
      at(d, t) {
        const l = own[d.sub], p = turnUp(l[Math.floor(hash(d.i + 0.4) * l.length)], t), e = [0, 0.008, 0.012, 0.016, 0.026][d.kind];
        return [p[0] + bell(d.i, d.i + 0.1) * e, p[1] + bell(d.i + 0.2, d.i + 0.3) * e, p[2] + bell(d.i + 0.4, d.i + 0.5) * e];
      },
      dust(k, t) {
        if (k % 260 === 3) { const s = Math.floor(hash(k + 0.1) * N); return [...turnUp(own[s][Math.floor(hash(k) * own[s].length)], t), s, 0.05, 80]; }
        if (k % 14 === 0) return star(k, 5, 4, -1.5);
        const i = Math.floor(hash(k + 0.2) * path.length), p = path[i], e = 0.004, a = turnUp(p, t), v = turnUp([p[3], p[4], p[5]], t);
        return [a[0] + bell(k, k + 0.1) * e, a[1] + bell(k, k + 0.3) * e, a[2], hash(k + 0.7) < 0.1 ? WHITE : tone[i], 0.3 + 0.55 * hash(k + 0.5), 1.15 + 0.4 * hash(k + 0.9), v[0] * 0.035, v[1] * 0.035, v[2] * 0.035];
      },
      labels: (t) => subjects((s) => { const m = middle[s]; return turnUp([m[0] * 1.15, m[1] * 1.25, m[2]], t); }) },
  ];
}
