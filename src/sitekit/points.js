import * as T from 'three';
import { build } from './shapes.js';
import { randomly } from './noise.js';

/** Thousands of points that form one picture after the other: words, an outline, an object, a ball, a wave, or a loose cloud. */
export function pointsOf({ shapes = ['cloud', 'ball'], size = 1, colors }, accent, tall, phone) {
  const n = phone ? 14000 : 36000, rnd = randomly(11), mid = tall / 2;
  const flat = (draw, wide) => {
    const c = document.createElement('canvas'), w = (c.width = 900), h = (c.height = Math.round(900 / wide)), x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff'; draw(x, w, h);
    const a = x.getImageData(0, 0, w, h).data, full = [];
    for (let i = 3, p = 0; i < a.length; i += 4, p++) if (a[i] > 100) full.push(p);
    const k = Math.min(4.6 / w, tall / h);
    return () => { if (!full.length) return [0, mid, 0]; const p = full[Math.floor(rnd() * full.length)]; return [((p % w) + rnd() - w / 2) * k, mid - (Math.floor(p / w) + rnd() - h / 2) * k, (rnd() - 0.5) * 0.16]; };
  };
  const ways = {
    cloud: () => () => { const a = rnd() * Math.PI * 2, r = 1.2 + 3.4 * Math.sqrt(rnd()); return [Math.cos(a) * r * 1.3, mid + (rnd() - 0.5) * 4.2, Math.sin(a) * r]; },
    ball: () => () => { const y = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y) * 1.45; return [Math.cos(a) * r, mid + y * 1.45, Math.sin(a) * r]; },
    wave: () => () => { const x = (rnd() - 0.5) * 9, z = (rnd() - 0.5) * 6; return [x, mid - 0.6 + Math.sin(x * 1.1 + z * 0.6) * 0.42 + Math.cos(z * 1.5) * 0.22, z]; },
    ring: () => () => { const a = rnd() * Math.PI * 2, r = 1.5 + (rnd() + rnd() - 1) * 0.4; return [Math.cos(a) * r, mid + (rnd() - 0.5) * 0.14, Math.sin(a) * r]; },
  };
  const wayOf = (s) => {
    if (ways[s]) return ways[s]();
    if (s?.text) return flat((x, w, h) => { const lines = String(s.text).split('\n'); let f = h / lines.length * 0.95; const set = () => { x.font = `${s.weight || 700} ${f}px ${s.font || getComputedStyle(document.body).fontFamily}`; }; set(); f *= Math.min(1, (w * 0.96) / Math.max(...lines.map((l) => x.measureText(l).width))); set(); x.textAlign = 'center'; x.textBaseline = 'middle'; lines.forEach((l, i) => x.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * f)); }, 2);
    if (s?.outline) return flat((x, w, h) => { const p = new Path2D(s.outline), b = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('d', s.outline); b.append(e); b.style.cssText = 'position:absolute;width:0;height:0'; document.body.append(b); const r = e.getBBox(); b.remove(); const k = Math.min(w / r.width, h / r.height) * 0.96; x.translate(w / 2, h / 2); x.scale(k, k); x.translate(-r.x - r.width / 2, -r.y - r.height / 2); x.fill(p, s.rule || 'nonzero'); }, 1.4);
    if (s?.object) {
      const o = build(s.object, accent, tall), tris = []; let sum = 0; o.all.updateMatrixWorld(true);
      for (const { mesh } of o.list) { const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry, p = g.attributes.position; for (let i = 0; i < p.count; i += 3) { const t = [0, 1, 2].map((j) => new T.Vector3().fromBufferAttribute(p, i + j).applyMatrix4(mesh.matrixWorld)); sum += new T.Triangle(...t).getArea(); tris.push([sum, t]); } }
      return () => { const at = rnd() * sum; let a = 0, b = tris.length - 1; while (a < b) { const m = (a + b) >> 1; if (tris[m][0] < at) a = m + 1; else b = m; } const [p, q, r] = tris[a][1]; let k = rnd(), l = rnd(); if (k + l > 1) { k = 1 - k; l = 1 - l; } return p.clone().addScaledVector(q.clone().sub(p), k).addScaledVector(r.clone().sub(p), l).toArray(); };
    }
    return ways.ball();
  };
  const sets = shapes.slice(0, 8).map((s) => { const at = wayOf(s), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(at(), i * 3); return new T.BufferAttribute(a, 3); });
  const wide = sets.map((a) => { let r = 0; for (let i = 0; i < n; i += 7) r = Math.max(r, Math.hypot(a.getX(i), a.getZ(i) * 0.6)); return r; });
  const g = new T.BufferGeometry(), own = new Float32Array(n); for (let i = 0; i < n; i++) own[i] = rnd();
  g.setAttribute('position', sets[0]); g.setAttribute('next', sets[1] || sets[0]); g.setAttribute('own', new T.BufferAttribute(own, 1));
  const tints = (colors?.length ? colors : [accent]).map((c) => new T.Color(c));
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, time: { value: 0 }, px: { value: 2 }, a: { value: tints[0] }, b: { value: tints[1] || tints[0] } },
    vertexShader: `attribute vec3 next; attribute float own; uniform float t, time, px; varying float k, o;
      void main(){ k = own; float m = smoothstep(own * .45, own * .45 + .55, t); vec3 p = mix(position, next, m); float fly = sin(m * 3.14159);
      p += fly * vec3(sin(own * 91. + time * .6), cos(own * 57. + time * .5), sin(own * 33.)) * .7; p += .012 * vec3(sin(time + own * 60.), cos(time * 1.1 + own * 80.), 0.);
      vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = max(1.2, px * (.6 + own * .8) / -v.z); o = .95 - .3 * fly; }`,
    fragmentShader: 'uniform vec3 a, b; varying float k, o; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(mix(a, b, step(.72, k)), o * smoothstep(.5, .36, d));\n#include <colorspace_fragment>\n}' });
  const all = new T.Points(g, m); all.frustumCulled = false;
  let at = 0;
  return { all, wide(shape) { const k = Math.min(wide.length - 1, Math.max(0, shape)), i = Math.floor(k); return wide[i] + ((wide[i + 1] ?? wide[i]) - wide[i]) * (k - i); }, draw(s, time, h) { const k = Math.min(sets.length - 1, Math.max(0, s.shape)), i = Math.min(Math.max(0, sets.length - 2), Math.floor(k)); if (i !== at) { at = i; g.setAttribute('position', sets[i]); g.setAttribute('next', sets[i + 1] || sets[i]); } m.uniforms.t.value = k - i; m.uniforms.time.value = time; m.uniforms.px.value = h * 0.034 * size; } };
}
