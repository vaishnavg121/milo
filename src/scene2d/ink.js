import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

/**
 * Draws scenes like those of an anime series: figures with ink lines and one hard shadow, and skies, clouds, water, fire and
 * lines of speed painted with a brush, twelve pictures a second. `window.ink` says what is seen (src/main/video/ink.ts).
 * Everything comes from the second of the scene alone; only hair and cloth need the pictures before.
 */
const D = window.ink;
const { W, H } = D;
const TALL = H > W;
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const ease = (t, a, b) => { const x = cl((t - a) / (b - a)); return x * x * (3 - 2 * x); };
const out = (t, a, b) => 1 - (1 - cl((t - a) / (b - a))) ** 3;
const hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const layer = (z) => { const k = Object.assign(document.createElement('canvas'), { width: W, height: H }); k.style.cssText = `position:absolute;left:0;top:0;z-index:${z}`; stage.append(k); return k.getContext('2d'); };
// Everything lies in one box below the words of the page.
const stage = document.createElement('div');
stage.style.cssText = `position:absolute;inset:0;z-index:0;overflow:hidden;background:#07060d`;
document.body.prepend(stage);
const B = layer(1), F = layer(3);
const R = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
R.setPixelRatio(1);
R.setSize(W, H);
R.domElement.style.cssText = 'position:absolute;left:0;top:0;z-index:2';
stage.append(R.domElement);
const S = new T.Scene(), cam = new T.PerspectiveCamera(30, W / H, 0.05, 100);
const sun = new T.DirectionalLight('#fff', Math.PI);
S.add(sun, sun.target);
const V = (x, y, z) => new T.Vector3(x, y, z);

// ---------- the figures ----------
const loader = new GLTFLoader();
loader.register((p) => new VRMLoaderPlugin(p));
const FINGERS = ['Index', 'Middle', 'Ring', 'Little'], PARTS = ['Proximal', 'Intermediate', 'Distal'];
const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'leftHand', 'rightHand', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot'];
/** Cloth of one colour is painted flat: fine threads and folds of the picture go, and the colours come in few steps. */
const flat = (image) => {
  const w = image.width, h = image.height, s = Math.max(1, Math.round(w / 128));
  const small = new OffscreenCanvas(w / s, h / s), g = small.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(image, 0, 0, small.width, small.height);
  const d = g.getImageData(0, 0, small.width, small.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const a = d.data, most = Math.max(a[i], a[i + 1], a[i + 2], 1), step = Math.max(34, Math.round(most / 60) * 60) / most;
    for (let k = 0; k < 3; k++) a[i + k] = Math.min(255, a[i + k] * step);
  }
  g.putImageData(d, 0, 0);
  const large = new OffscreenCanvas(w / 2, h / 2), l = large.getContext('2d');
  l.drawImage(small, 0, 0, w / 2, h / 2);
  return large;
};
const sword = () => {
  const blade = new T.Group(), shape = new T.Shape();
  shape.moveTo(0, -0.011); shape.quadraticCurveTo(0.4, -0.012, 0.8, 0.045); shape.lineTo(0.74, 0.052); shape.quadraticCurveTo(0.4, 0.012, 0, 0.011);
  const plain = (color, side = T.FrontSide) => new T.MeshBasicMaterial({ color, side });
  const steel = new T.Mesh(new T.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: false }), plain('#eaf6ff', T.DoubleSide));
  const line = new T.Mesh(new T.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: true, bevelSize: 0.0035, bevelThickness: 0.0035, bevelSegments: 1 }), plain('#07060d', T.BackSide));
  const grip = new T.Mesh(new T.CylinderGeometry(0.014, 0.014, 0.24, 10), plain('#1b1430')); grip.rotation.z = Math.PI / 2; grip.position.x = -0.1;
  const guard = new T.Mesh(new T.CylinderGeometry(0.036, 0.036, 0.01, 8), plain('#d9a441')); guard.rotation.z = Math.PI / 2;
  blade.add(steel, line, grip, guard);
  blade.position.set(-0.07, -0.02, 0);
  return blade;
};
const figure = async (who) => {
  const file = Uint8Array.from(atob(window.people[who]), (ch) => ch.charCodeAt(0)).buffer;
  const { userData: { vrm } } = await loader.parseAsync(file, '');
  VRMUtils.rotateVRM0(vrm);
  VRMUtils.combineSkeletons(vrm.scene);
  vrm.scene.updateMatrixWorld(true);
  const bone = (n) => vrm.humanoid.getNormalizedBoneNode(n), raw = (n) => vrm.humanoid.getRawBoneNode(n);
  const skull = raw('head').getWorldPosition(V(0, 0, 0));
  const mats = [], seen = new Set();
  vrm.scene.traverse((o) => {
    o.frustumCulled = false;
    if (!o.isMesh) return;
    const list = [o.material].flat();
    // The face is lit as if it were a ball, so that its shadow has one clean edge.
    if (list.some((m) => /Face_\d+_SKIN/.test(m.name)) && !seen.has(o.geometry)) {
      seen.add(o.geometry);
      const p = o.geometry.attributes.position, n = new Float32Array(p.count * 3), to = o.matrixWorld.clone().invert(), mid = skull.clone().add(V(0, 0.06, -0.02)).applyMatrix4(to), v = V(0, 0, 0);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(mid); v.y *= 0.55; v.normalize().toArray(n, i * 3); }
      o.geometry.setAttribute('normal', new T.BufferAttribute(n, 3));
      delete o.geometry.morphAttributes.normal;
    }
    for (const m of list) {
      if (seen.has(m)) continue;
      seen.add(m);
      if (/(Tops|Bottoms).*CLOTH/.test(m.name)) for (const k of ['map', 'shadeMultiplyTexture']) if (m[k]?.image) { m[k] = Object.assign(m[k].clone(), { image: (m[k].image.flat ??= flat(m[k].image)), needsUpdate: true }); }
      mats.push({ m, name: m.name, c: m.color?.clone(), line: Boolean(m.isOutline) });
    }
  });
  const wind = new Map();
  // The hair over the forehead hardly feels the wind, or it lies flat.
  for (const j of vrm.springBoneManager?.joints || []) { const p = j.bone.getWorldPosition(V(0, 0, 0)); wind.set(j, p.y > skull.y - 0.02 && p.z > skull.z + 0.03 ? 0.12 : 1); }
  const blade = sword();
  raw('rightHand').add(blade);
  vrm.scene.visible = false;
  S.add(vrm.scene);
  const foot = bone('hips').position.y;
  // Everybody is filmed as if they were as tall as the first of them.
  vrm.scene.scale.multiplyScalar(1.3 / skull.y);
  return { vrm, mats, wind, blade, bone, raw, foot, flip: vrm.meta?.metaVersion === '0' ? -1 : 1, last: null };
};
let cast = {}, me;
const ready = (async () => {
  for (const who of new Set(D.shots.flatMap((s) => [s.who, s.other]).filter(Boolean))) cast[who] = await figure(who);
})();
const on = (who, blade) => { for (const [k, f] of Object.entries(cast)) f.vrm.scene.visible = k === who; me = cast[who]; if (me) me.blade.visible = Boolean(blade); };
const look = ({ shade, tint = '#ffffff', shift = -0.05, line = 0.0035, ink = '#07060d' }) => {
  for (const { m, c, name, line: o } of me.mats) {
    if (!m.isMToonMaterial) continue;
    m.shadingToonyFactor = 0.985; m.shadingShiftFactor = /Face_\d+_SKIN/.test(name) ? shift + 0.1 : /Face|EYE/.test(name) ? shift + 0.5 : shift; m.giEqualizationFactor = 1;
    m.color.copy(c).multiply(new T.Color(tint)); m.shadeColorFactor.copy(c).multiply(new T.Color(shade));
    m.parametricRimColorFactor.set('#000'); m.rimLightingMixFactor = 0; m.matcapFactor?.set('#000');
    if (o) { m.outlineWidthMode = 'screenCoordinates'; m.outlineWidthFactor = line; m.outlineColorFactor.set(ink); m.outlineLightingMixFactor = 0; }
  }
};
const P = (o) => {
  for (const n of BONES) { const a = o[n] || [0, 0, 0]; me.bone(n)?.rotation.set(a[0] * me.flip, a[1], a[2] * me.flip); }
  for (const s of ['left', 'right']) { const k = s === 'left' ? 1 : -1, curl = o[s + 'Curl'] ?? 0.4; for (const f of FINGERS) for (const q of PARTS) me.bone(s + f + q)?.rotation.set(0, 0, -k * (f === 'Index' ? o[s + 'Index'] ?? curl : curl) * (q === 'Distal' ? 0.6 : 1) * me.flip); }
  me.bone('hips').position.set(o.x || 0, me.foot + (o.y || 0), o.z || 0);
};
const between = (a, b, k) => { const r = {}; for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[n], y = b[n], rest = /Curl$|Index$/.test(n) ? 0.4 : 0; r[n] = Array.isArray(x || y) ? [0, 1, 2].map((i) => mix(x?.[i] || 0, y?.[i] || 0, k)) : mix(x ?? rest, y ?? rest, k); } return r; };
// Arms: the left one points to +x; z down is minus, y forward is minus. The right one mirrors it.
const STAND = { leftUpperArm: [0.06, 0, -1.25], leftLowerArm: [0, -0.3, 0], rightUpperArm: [0.06, 0.05, 1.15], rightLowerArm: [0, 0.35, 0], rightCurl: 1.3, leftUpperLeg: [0, 0, 0.07], rightUpperLeg: [0, 0, -0.07], head: [0.05, 0, 0] };
const COIL = { y: -0.16, hips: [0.1, -0.75, 0], spine: [0.15, -0.3, 0], chest: [0.1, -0.35, 0], neck: [0, 0.5, 0], head: [-0.05, 0.6, 0], leftUpperArm: [0, -1.35, -0.55], leftLowerArm: [0, -1.1, 0], rightUpperArm: [0, 1.5, 0.45], rightLowerArm: [0, 1.5, 0], rightCurl: 1.3, leftCurl: 1.2, leftUpperLeg: [-0.85, 0, 0.2], leftLowerLeg: [1.05, 0, 0], rightUpperLeg: [0.45, 0, -0.25], rightLowerLeg: [0.55, 0, 0] };
const CUT = { y: -0.2, hips: [0.12, 0.7, 0], spine: [0.1, 0.35, 0], chest: [0, 0.35, 0], neck: [0, -0.4, 0], head: [0, -0.5, 0], leftUpperArm: [0.2, 0.55, -0.5], leftLowerArm: [0, -0.5, 0], rightUpperArm: [0, 0.35, -0.2], rightLowerArm: [0, 0.12, 0], rightCurl: 1.3, leftCurl: 0.5, leftUpperLeg: [0.5, 0, 0.3], leftLowerLeg: [0.5, 0, 0], rightUpperLeg: [-0.95, 0, -0.25], rightLowerLeg: [1.05, 0, 0] };
const RUN = (t) => { const s = Math.sin(t * 15), c = Math.cos(t * 15); return { y: -0.06 + Math.abs(c) * 0.05, hips: [0.55, 0, 0], spine: [0.2, s * 0.15, 0], head: [-0.6, 0, 0], leftUpperArm: [0, 0.9, -1.0], leftLowerArm: [0, -0.25, 0], rightUpperArm: [0, -0.9, 1.0], rightLowerArm: [0, 0.2, 0], rightCurl: 1.3, leftUpperLeg: [-0.5 - s * 0.9, 0, 0.05], leftLowerLeg: [0.9 + s * 0.6, 0, 0], rightUpperLeg: [-0.5 + s * 0.9, 0, -0.05], rightLowerLeg: [0.9 - s * 0.6, 0, 0] }; };
const THINK = { rightUpperArm: [0.25, 0.75, 1.0], rightLowerArm: [0, 2.15, -0.35], rightHand: [0, 0.1, -0.2], rightCurl: 1.1, rightIndex: 0.5 };
const FACES = { calm: { relaxed: 0.3 }, happy: { happy: 0.5 }, angry: { angry: 0.7 }, sad: { sad: 0.7 }, surprised: { Surprised: 0.45, surprised: 0.45 }, cold: { angry: 0.3 } };
const ALL = ['blink', 'angry', 'happy', 'relaxed', 'sad', 'Surprised', 'surprised', 'aa', 'oh', 'ih'];
const speaks = (t) => (D.talks || []).some(([a, b]) => t >= a - 0.04 && t <= b);
/** Two drawn mouths and a closed one, as series have them. */
const mouth = (t) => { if (!speaks(t)) return {}; const k = hash(Math.floor(t * 12) * 1.7); return k < 0.25 ? {} : k < 0.7 ? { aa: 0.55 } : { oh: 0.5 }; };
const body = (pose, t, wind, face = {}) => {
  const step = me.last === null ? -1 : t - me.last, { vrm } = me;
  for (const j of vrm.springBoneManager?.joints || []) { j.settings.gravityDir.set(...wind).normalize(); j.settings.gravityPower = me.wind.get(j) * Math.hypot(...wind) * (1 + 0.35 * Math.sin(t * 7 + j.bone.id)); }
  for (const e of ALL) vrm.expressionManager.setValue(e, face[e] || 0);
  const go = (q, d) => { P(pose(q)); vrm.update(d); };
  if (step < 0 || step > 0.2) { go(t, 0); vrm.springBoneManager?.reset(); for (let k = 24; k > 0; k--) go(t - k / 24, 1 / 24); } else if (step > 0) { go(t - step / 2, step / 2); go(t, step / 2); }
  me.last = t;
};
const see = (from, to, fov, roll = 0) => { cam.position.set(...from); cam.fov = fov; cam.up.set(Math.sin(roll), Math.cos(roll), 0); cam.lookAt(...to); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
const eyes = () => { S.updateMatrixWorld(); return me.raw('leftEye').getWorldPosition(V(0, 0, 0)).add(me.raw('rightEye').getWorldPosition(V(0, 0, 0))).multiplyScalar(0.5); };
const at2 = (v) => { const p = v.clone().project(cam); return [(p.x + 1) * W / 2, (1 - p.y) * H / 2, v.distanceTo(cam.position)]; };

// ---------- brushes ----------
const INK = '#07060d';
/** A stroke that swells and thins, through these points. `w(u)` is its half width. */
const stroke = (g, pts, w, fill) => {
  const L = [], Q = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, h = w(i / (pts.length - 1), i);
    L.push([pts[i][0] - dy / n * h, pts[i][1] + dx / n * h]); Q.push([pts[i][0] + dy / n * h, pts[i][1] - dx / n * h]);
  }
  g.fillStyle = fill; g.beginPath(); g.moveTo(...L[0]);
  const run = (a) => { for (let i = 1; i < a.length - 1; i++) g.quadraticCurveTo(a[i][0], a[i][1], (a[i][0] + a[i + 1][0]) / 2, (a[i][1] + a[i + 1][1]) / 2); g.lineTo(...a.at(-1)); };
  run(L); Q.reverse(); g.lineTo(...Q[0]); run(Q); g.closePath(); g.fill();
};
const sky = (g, bands) => { bands.forEach(([y, c], i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, i ? y : 0); if (i) for (let x = 0; x <= W; x += 60) g.lineTo(x, y + Math.sin(x * 0.006 + i * 2) * 26 + Math.sin(x * 0.017 + i) * 9); else g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(0, H); g.fill(); }); };
/** A cloud as in a print: rolls with an ink line and one shadow. */
const cloud = (g, x, y, k, n, light, dark, line) => {
  const rolls = Array.from({ length: n }, (_, i) => [x + (i - (n - 1) / 2) * 105 * k, y - Math.sin((i + 0.5) / n * Math.PI) * 78 * k - hash(n + i * 3.1) * 30 * k, (58 + hash(i + n * 7) * 50) * k]);
  const shape = (grow, c, dy = 0) => { g.fillStyle = c; g.beginPath(); for (const [a, b, r] of rolls) { g.moveTo(a + r + grow, b + dy); g.arc(a, b + dy, r + grow, 0, 7); } g.rect(rolls[0][0], y - 40 * k - grow, rolls.at(-1)[0] - rolls[0][0], 70 * k + grow * 2); g.fill(); };
  const low = y + 22 * k, [x0, x1] = [rolls[0][0] - rolls[0][2] - 36 * k, rolls.at(-1)[0] + rolls.at(-1)[2] + 60 * k];
  g.save(); g.beginPath(); g.rect(x0 - 50, y - 900, x1 - x0 + 100, 900 + 22 * k); g.clip();
  shape(5 * k, line); shape(0, dark);
  g.beginPath(); for (const [a, b, r] of rolls) { g.moveTo(a + r, b); g.arc(a, b, r, 0, 7); } g.clip(); shape(-6 * k, light, -26 * k); g.restore();
  stroke(g, Array.from({ length: 12 }, (_, i) => [mix(x0, x1, i / 11), low]), (u) => 5 * k * Math.sin(u * 3.14) ** 0.4 + 0.5, line);
  g.strokeStyle = line; g.lineWidth = 4.5 * k; g.lineCap = 'round';
  rolls.forEach(([a, b, r], i) => { if (i % 2) return; g.beginPath(); for (let s = 0; s < 26; s++) { const q = s * 0.3, rr = r * 0.62 * (1 - s / 30); g[s ? 'lineTo' : 'moveTo'](a + Math.cos(q + 3) * rr, b + Math.sin(q + 3) * rr); } g.stroke(); });
};
const petals = (g, t, n, c, size, way = [-260, 190]) => { for (let i = 0; i < n; i++) { const k = 0.5 + hash(i) * 1.2, x = ((hash(i + 40) * (W + 320) + t * way[0] * k) % (W + 320) + W + 320) % (W + 320) - 160, y = ((hash(i + 80) * (H + 280) + t * way[1] * k + Math.sin(t * 2 + i) * 40) % (H + 280) + H + 280) % (H + 280) - 140, a = t * 2.5 * k + i; g.save(); g.translate(x, y); g.rotate(a); g.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(a * 1.3))); g.fillStyle = INK; g.beginPath(); g.ellipse(0, 0, size * k + 3, size * k * 0.55 + 3, 0, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, size * k, size * k * 0.55, 0, 0, 7); g.fill(); g.restore(); } };
/** Lines of speed towards one point. */
const rush = (g, f, x, y, hole, n, c, wide = 1) => { g.fillStyle = c; for (let i = 0; i < n; i++) { const a = (i + hash(i + f * 13)) / n * 6.2832, r = hole * (0.8 + hash(i * 3 + f * 7) * 0.9), w = (0.004 + hash(i * 5 + f) * 0.014) * wide; g.beginPath(); g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 1.45); g.lineTo(x + Math.cos(a - w) * 2600, y + Math.sin(a - w) * 2600); g.lineTo(x + Math.cos(a + w) * 2600, y + Math.sin(a + w) * 2600); g.fill(); } };
/** Water as a brush paints it: a dark line, blues beside each other, white foam with claws on the crest. Points: [x, y, width, before the figure?] */
const water = (pts, f) => {
  for (const [g, mine] of [[B, false], [F, true]]) {
    let part = [];
    const flush = () => {
      if (part.length > 2) {
        const from = part[0].i, all = pts.length - 1;
        const w = (k) => (u, i) => part[i].w * k;
        const off = (k) => part.map((p, i) => { const a = part[Math.max(0, i - 1)], b = part[Math.min(part.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1; return [p[0] - dy / n * p.w * k, p[1] + dx / n * p.w * k]; });
        stroke(g, part, (u, i) => part[i].w + 8, INK); stroke(g, part, w(1), '#123a8c');
        stroke(g, off(0.3), w(0.52), '#1f6fd0'); stroke(g, off(0.52), w(0.3), '#4fb2ee'); stroke(g, off(-0.42), w(0.12), '#3f93e0'); stroke(g, off(0.7), w(0.13), '#eafaff'); stroke(g, off(-0.05), (u, i) => part[i].w * 0.045, '#d6f2ff'); stroke(g, off(-0.68), (u, i) => part[i].w * 0.05, '#bfe6ff');
        // Foam: rolls along the crest, larger towards the front of the wave.
        const crest = off(1.02);
        const size = (i) => { const u = (from + i) / all; return part[i].w * (0.06 + 0.5 * ease(u, 0.45, 0.97)) * (0.55 + hash(Math.floor((from + i) / 2) + (f % 3) * 31) * 0.8); };
        for (const [grow, c, k] of [[6, INK, 1], [0, '#ffffff', 1], [-4, '#cfeeff', 0.5]]) { g.fillStyle = c; g.beginPath(); crest.forEach((p, i) => { const r = size(i) * k + grow; if (r < 2 || (k < 1 && i % 3)) return; g.moveTo(p[0] + r, p[1]); g.arc(p[0], p[1], r, 0, 7); }); g.fill(); }
        // Claws: the foam breaks off in points, as in old prints of the sea.
        crest.forEach((p, i) => { const r = size(i); if (i % 5 || r < 12 || !i) return; const a = Math.atan2(p[1] - part[i][1], p[0] - part[i][0]) + 0.7, L = r * 1.5; for (const [d, c] of [[7, INK], [0, '#fff']]) { g.fillStyle = c; g.beginPath(); g.moveTo(p[0] + Math.cos(a - 1.3) * (r * 0.6 + d), p[1] + Math.sin(a - 1.3) * (r * 0.6 + d)); g.quadraticCurveTo(p[0] + Math.cos(a) * L * 1.25, p[1] + Math.sin(a) * L * 1.25, p[0] + Math.cos(a + 0.75) * (L * 1.35 + d), p[1] + Math.sin(a + 0.75) * (L * 1.35 + d)); g.quadraticCurveTo(p[0] + Math.cos(a + 0.5) * r, p[1] + Math.sin(a + 0.5) * r, p[0] + Math.cos(a + 1.5) * (r * 0.5 + d), p[1] + Math.sin(a + 1.5) * (r * 0.5 + d)); g.fill(); } });
      }
      part = [];
    };
    pts.forEach((p, i) => { if (p[3] === mine) part.push(Object.assign([p[0], p[1]], { w: p[2], i })); else if (part.length) { part.push(Object.assign([p[0], p[1]], { w: p[2], i })); flush(); } });
    flush();
  }
};
const drops = (g, t, x, y, n, k = 1) => { for (let i = 0; i < n; i++) { const a = hash(i + 5) * 6.28, v = (300 + hash(i * 3) * 900) * k, px = x + Math.cos(a) * v * t, py = y + Math.sin(a) * v * t * 0.9 + 700 * t * t, r = (5 + hash(i * 7) * 17) * (1 - cl(t / 1.6)); if (r < 1) continue; g.fillStyle = INK; g.beginPath(); g.arc(px, py, r + 4, 0, 7); g.fill(); g.fillStyle = i % 3 ? '#4fb2ee' : '#fff'; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); } };
const moon = (g, x, y, r, c, d) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = d; for (let i = 0; i < 9; i++) { const a = hash(i) * 6.28, q = hash(i + 9) * r * 0.72; g.beginPath(); g.ellipse(x + Math.cos(a) * q, y + Math.sin(a) * q, r * (0.05 + hash(i + 3) * 0.13), r * (0.04 + hash(i + 6) * 0.08), a, 0, 7); g.fill(); } };
const roof = (g, y) => {
  g.fillStyle = '#0d0a1c'; g.beginPath(); g.moveTo(0, y + 46); g.quadraticCurveTo(W / 2, y - 10, W, y + 46); g.lineTo(W, H); g.lineTo(0, H); g.fill();
  for (let r = 0; r < 9; r++) for (let i = -Math.ceil(W / 216); i <= Math.ceil(W / 216); i++) { const k = 1 + r * 0.16, x = W / 2 + (i + (r % 2) / 2) * 118 * k, yy = y + 70 + r * 74 + r * r * 6; g.fillStyle = r % 2 ? '#1c1738' : '#231c45'; g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.moveTo(x - 58 * k, yy - 40); g.lineTo(x - 58 * k, yy + 20 * k); g.quadraticCurveTo(x, yy + 74 * k, x + 58 * k, yy + 20 * k); g.lineTo(x + 58 * k, yy - 40); g.fill(); g.stroke(); }
  g.fillStyle = '#3a2f6b'; g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.moveTo(-20, y + 52); g.quadraticCurveTo(W / 2, y - 6, W + 20, y + 52); g.lineTo(W + 20, y + 96); g.quadraticCurveTo(W / 2, y + 38, -20, y + 96); g.closePath(); g.fill(); g.stroke();
};
const wrap = (x, n) => ((x % n) + n) % n;
const streaks = (g, t, n, c, long, lean, fast, thick) => { g.strokeStyle = c; g.lineCap = 'round'; for (let i = 0; i < n; i++) { const k = 0.6 + hash(i + 2) * 0.8, y = wrap(hash(i) * (H + 300) + t * fast * k, H + 300) - 150, x = wrap(hash(i + 7) * (W + 300) + y * lean, W + 300) - 150; g.lineWidth = thick * k; g.beginPath(); g.moveTo(x, y); g.lineTo(x + lean * long * k, y + long * k); g.stroke(); } };
const flakes = (g, t, n, size) => { for (let i = 0; i < n; i++) { const k = 0.4 + hash(i) * 1, x = wrap(hash(i + 3) * W + Math.sin(t * 0.9 + i) * 50 - t * 60 * k, W + 60) - 30, y = wrap(hash(i + 9) * H + t * 130 * k, H + 60) - 30; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, size * k, 0, 7); g.fill(); } };
/** Houses before the sky, with some windows lit. */
const town = (g, y, c, lit, k, seed, shift = 0) => { for (let i = -1, x = -80 - shift; x < W + 80; i++) { const w = (90 + hash(i + seed) * 130) * k, h = (160 + hash(i * 3 + seed) * 420) * k; g.fillStyle = INK; g.fillRect(x - 5, y - h - 5, w + 10, h + 900); g.fillStyle = c; g.fillRect(x, y - h, w, h + 900); if (lit) for (let a = 0; a < 4; a++) for (let b = 0; b < h / (46 * k) + 8; b++) if (hash(a * 7 + b * 13 + i * 31 + seed) > 0.62) { g.fillStyle = hash(a + b + i) > 0.3 ? lit : '#8fe0ff'; g.fillRect(x + w * (0.14 + a * 0.2), y - h + (22 + b * 46) * k, w * 0.11, 20 * k); } x += w + hash(i + seed + 1) * 26 * k; } };
/** Grass or snow on a hill, as short strokes of a brush. */
const hill = (g, y, c, dark, t) => { g.fillStyle = INK; g.beginPath(); g.moveTo(0, y + 60); g.quadraticCurveTo(W / 2, y - 30, W, y + 50); g.lineTo(W, H); g.lineTo(0, H); g.fill(); g.fillStyle = c; g.beginPath(); g.moveTo(0, y + 68); g.quadraticCurveTo(W / 2, y - 22, W, y + 58); g.lineTo(W, H); g.lineTo(0, H); g.fill(); for (let i = 0; i < 130 * W / 1080; i++) { const x = hash(i) * W, yy = y + 50 + hash(i + 4) ** 1.4 * (H - y), k = 0.5 + (yy - y) / 500, s = Math.sin(t * 2 + x * 0.01) * 14 + 16; stroke(g, [[x, yy], [x + s * 0.4 * k, yy - 30 * k], [x + s * k, yy - 56 * k]], (u) => 6 * k * (1 - u), i % 3 ? dark : INK); } };
const firs = (g, y, c) => { for (let i = 0; i < 22 * W / 1080; i++) { const x = hash(i * 1.3) * W, k = 0.6 + hash(i + 5), yy = y + hash(i + 2) * 40; for (const [d, q] of [[6, INK], [0, c]]) { g.fillStyle = q; g.beginPath(); for (let r = 0; r < 3; r++) { const top = yy - (190 - r * 48) * k, w = (34 + r * 20) * k + d; g.moveTo(x, top - d * 2); g.lineTo(x - w, top + 84 * k + d); g.lineTo(x + w, top + 84 * k + d); } g.fill(); } } };
const Y = H / 1920, far = (y) => y * Y;
/** Where it happens: what is painted behind, before, and how the light falls on people. `low`: where the ground begins, or nothing. */
const PLACES = {
  night: { shade: '#37308a', tint: '#a8afec', wind: [1.1, 0.15, -0.1], back(t, low) { sky(B, [[0, '#0c0a24'], [far(520), '#14113a'], [far(900), '#1d1750'], [far(1240), '#2a1e63']]); moon(B, W * 0.52 - t * 10, far(800), TALL ? 480 : 420, '#ffe9c4', '#f2cf9c'); cloud(B, W * 0.14 - t * 40, far(1120), 1.3, 6, '#e9dcff', '#8f7fce', INK); cloud(B, W * 0.89 - t * 26, far(560), 0.95, 5, '#cfc2f5', '#7465b8', INK); if (low) roof(B, low); }, front(t) { petals(F, t, 20, '#ff8fae', 15, [-520, 150]); } },
  dusk: { shade: '#2b1f63', tint: '#fff1ea', wind: [0.75, -0.1, 0], back(t, low) { sky(B, [[0, '#1b1550'], [far(500), '#2f2078'], [far(860), '#5a2f92'], [far(1180), '#a0478f'], [far(1420), '#e8747f'], [far(1620), '#ffb27a']]); cloud(B, W * 0.21 - t * 20, far(1260), 1.5, 7, '#ffd9d2', '#d07aa6', INK); cloud(B, W * 0.89 - t * 13, far(700), 1, 5, '#c79bdc', '#7f55b0', INK); if (low) hill(B, low, '#43265f', '#6a3a7c', t); }, front(t) { petals(F, t, 9, '#ff8fae', 22, [-240, 190]); } },
  day: { shade: '#8f9fe0', tint: '#ffffff', wind: [0.6, 0, 0], back(t, low) { sky(B, [[0, '#2f8fe8'], [far(480), '#4ba8f4'], [far(900), '#7cc6fb'], [far(1260), '#b5e2fd']]); cloud(B, W * 0.75 - t * 22, far(820), 2, 7, '#ffffff', '#a9cdf0', INK); cloud(B, W * 0.15 - t * 14, far(420), 1.1, 5, '#ffffff', '#a9cdf0', INK); cloud(B, W * 0.1 - t * 30, far(1260), 1.6, 6, '#ffffff', '#a9cdf0', INK); if (low) hill(B, low, '#3fa35a', '#2a7d47', t); }, front(t) { petals(F, t, 8, '#8fe0a0', 14, [-380, 120]); } },
  rain: { shade: '#2c3f74', tint: '#a8b9dc', wind: [0.3, -0.7, 0], back(t, low) { sky(B, [[0, '#0e1526'], [far(500), '#162036'], [far(900), '#1f2d49'], [far(1250), '#2a3c5e']]); town(B, far(1380), '#121b30', '', 1.1, 3); town(B, far(1560), '#0c1322', '#ffce73', 1.5, 9); if (low) roof(B, low); streaks(B, t, 70, '#5f7ba8', 70, -0.12, 2600, 4); }, front(t) { streaks(F, t, 46, '#cfe2ff', 120, -0.12, 3900, 5); } },
  snow: { shade: '#4a5fa8', tint: '#eef4ff', wind: [0.5, -0.1, 0], back(t, low) { sky(B, [[0, '#7d97c9'], [far(520), '#9db4dc'], [far(960), '#c0d2ec'], [far(1280), '#dfe9f7']]); firs(B, far(1330), '#54719f'); if (low) hill(B, low, '#f4f8ff', '#b5c8e6', 0); else hill(B, far(1420), '#f4f8ff', '#b5c8e6', 0); flakes(B, t, 70, 7); }, front(t) { flakes(F, t, 34, 15); } },
  city: { shade: '#45308c', tint: '#e6d8ff', wind: [0.7, 0, 0], back(t, low) { sky(B, [[0, '#130c33'], [far(520), '#231452'], [far(900), '#3b1c70'], [far(1260), '#6b2a84']]); moon(B, W * 0.78, far(420), 130, '#ffe9f4', '#e8bcd6'); town(B, far(1300), '#2a1a5c', '#ff9ac4', 1, 4, t * 6); town(B, far(1520), '#170e36', '#ffd166', 1.5, 12, t * 16); if (low) roof(B, low); }, front() {} },
  room: { shade: '#0d0b1c', tint: '#ffe2bb', wind: [0.02, -0.5, 0], back(t) { sky(B, [[0, '#15121f'], [far(1250), '#0f0c18']]); const x = W * 0.55 - t * 8, n = 11; B.save(); B.transform(1, -0.14, 0, 1, 0, W * 0.07); for (let i = 0; i < n; i++) { B.fillStyle = INK; B.fillRect(x - 6, far(300) + i * 82 * Y - 6, TALL ? 470 : 720, 46 * Y + 12); B.fillStyle = i % 2 ? '#f0a24b' : '#ffbd66'; B.fillRect(x, far(300) + i * 82 * Y, TALL ? 458 : 708, 46 * Y); } B.restore(); for (let i = 0; i < 24; i++) { const a = wrap(hash(i) * H - t * 26, H); B.fillStyle = '#ffce8a'; B.beginPath(); B.arc(hash(i + 2) * W + Math.sin(t + i) * 20, a, 2 + hash(i + 5) * 4, 0, 7); B.fill(); } }, front() {} },
};
/** What follows the blade. */
const POWERS = {
  water: { sky: ['#0e1440', '#14256a', '#1c3c94'], lines: '#2f56b8', moon: ['#dff2ff', '#b9dcf7'], shade: '#1b1750' },
  fire: { sky: ['#1a0710', '#3d0b16', '#6e1519'], lines: '#a8321e', moon: ['#ffd9a0', '#ffb765'], shade: '#3a0f2c' },
  lightning: { sky: ['#0c0a24', '#1c1546', '#33206e'], lines: '#5b3fb0', moon: ['#fff6c9', '#f5dd83'], shade: '#1d1450' },
  petals: { sky: ['#2a0f33', '#54204f', '#8a3466'], lines: '#a84a7c', moon: ['#ffe3ec', '#ffc2d4'], shade: '#3c1a55' },
  ink: { sky: ['#f6f1e6', '#efe7d6', '#e6dbc5'], lines: '#b9ab90', moon: ['#d8382f', '#c42d28'], shade: '#2b2536' },
};
const ribbon = (pts, f, kind) => {
  if (kind === 'water') return water(pts, f);
  const way = (i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1; return [dx / n, dy / n]; };
  if (kind === 'petals') {
    pts.forEach((p, i) => { for (let k = 0; k < 3; k++) { const [dx, dy] = way(i), s = (hash(i * 3 + k) - 0.5) * 2.4 * p[2], g = p[3] ? F : B, a = hash(i + k * 9) * 6 + f * 0.5, r = (7 + hash(i * 5 + k) * 17) * cl(p[2] / 40); if (r < 3) continue; g.save(); g.translate(p[0] - dy * s + dx * hash(k + i) * 30, p[1] + dx * s); g.rotate(a); g.scale(1, 0.4 + 0.6 * Math.abs(Math.sin(a))); for (const [d, c] of [[4, INK], [0, k ? '#ff8fae' : '#ffd0dc']]) { g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, r + d, r * 0.55 + d, 0, 0, 7); g.fill(); } g.restore(); } });
    for (const g of [B, F]) { const own = pts.filter((p) => p[3] === (g === F)); if (own.length > 4) for (const k of [-0.5, 0.4]) { let run = []; pts.forEach((p, i) => { const [dx, dy] = way(i); if (p[3] === (g === F)) run.push([p[0] - dy * p[2] * k, p[1] + dx * p[2] * k]); else { if (run.length > 3) stroke(g, run, (u) => 7 * Math.sin(u * 3.14), '#ffe3ec'); run = []; } }); if (run.length > 3) stroke(g, run, (u) => 7 * Math.sin(u * 3.14), '#ffe3ec'); } }
    return;
  }
  for (const [g, mine] of [[B, false], [F, true]]) {
    let run = [];
    const flush = () => {
      if (run.length > 3) {
        const at = (k) => run.map(([i, p]) => { const [dx, dy] = way(i); return [p[0] - dy * p[2] * k, p[1] + dx * p[2] * k]; }), w = (k) => (_u, i) => run[i][1][2] * k;
        if (kind === 'lightning') for (let b = 0; b < 3; b++) {
          const bolt = run.filter((_r, i) => i % 6 === b * 2 || i === 0 || i === run.length - 1).map(([i, p]) => { const [dx, dy] = way(i), s = (hash(i + f * 17 + b * 5) - 0.5) * 2.6 * p[2]; return [p[0] - dy * s, p[1] + dx * s, p[2]]; });
          for (const [c, k] of [[INK, 26], ['#ffd23f', 17], ['#fffbe0', 7]]) { g.strokeStyle = c; g.lineWidth = k * (b ? 0.55 : 1); g.lineJoin = 'miter'; g.beginPath(); bolt.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.stroke(); }
        } else if (kind === 'ink') {
          stroke(g, at(0), w(1), '#14101c');
          for (let b = 0; b < 9; b++) { const k = -0.9 + b * 0.22 + hash(b) * 0.1, from = Math.floor(hash(b + 3) * run.length * 0.5), part = at(k).slice(from, from + Math.floor(run.length * (0.25 + hash(b + 8) * 0.4))); if (part.length > 3) stroke(g, part, (u) => (3 + hash(b + 1) * 6) * Math.sin(u * 3.14), '#efe7d6'); }
          stroke(g, at(1.15), w(0.07), '#d8382f');
          run.forEach(([i, p]) => { if (i % 4) return; const [dx, dy] = way(i), s = (1.1 + hash(i) * 1.1) * (hash(i + 1) > 0.5 ? 1 : -1) * p[2]; g.fillStyle = '#14101c'; g.beginPath(); g.arc(p[0] - dy * s, p[1] + dx * s, hash(i + 6) * 13 * cl(p[2] / 50), 0, 7); g.fill(); });
        } else {
          // Fire: three colours inside each other, and tongues that lick away from the blade.
          const tongue = (i, p, s, big, c) => { const [dx, dy] = way(i), a = [-dy * s, dx * s], L = p[2] * big * (0.6 + hash(i + (f % 4) * 29 + (s > 0 ? 0 : 50)) * 1.3), x = p[0] + a[0] * p[2] * 0.5, y = p[1] + a[1] * p[2] * 0.5, r = p[2] * 0.5 * Math.min(1, big + 0.2); g.fillStyle = c; g.beginPath(); g.moveTo(x - dx * r, y - dy * r); g.quadraticCurveTo(x - dx * r * 0.6 + a[0] * L * 0.7, y - dy * r * 0.6 + a[1] * L * 0.7, x - dx * L * 0.7 + a[0] * L, y - dy * L * 0.7 + a[1] * L - L * 0.5); g.quadraticCurveTo(x + dx * r * 0.5 + a[0] * L * 0.4, y + dy * r * 0.5 + a[1] * L * 0.4, x + dx * r, y + dy * r); g.fill(); };
          for (const [grow, big, c, wide] of [[9, 1.25, INK, 1], [0, 1.15, '#c9241b', 1], [0, 0.85, '#f2661d', 0.72], [0, 0.55, '#ffc13b', 0.44], [0, 0.2, '#fff3c4', 0.2]]) { run.forEach(([i, p]) => { if (i % 3 || p[2] < 6) return; for (const s of [1, -1]) tongue(i, [p[0], p[1], p[2] + grow], s, big * (s > 0 ? 1 : 0.6), c); }); stroke(g, at(0), (_u, i) => run[i][1][2] * wide + grow, c); }
        }
      }
      run = [];
    };
    pts.forEach((p, i) => { if (p[3] === mine) run.push([i, p]); else if (run.length) { run.push([i, p]); flush(); } });
    flush();
  }
};
const sparks = (g, t, x, y, n, kind) => {
  if (kind === 'water') return drops(g, t, x, y, n, 1);
  const c = { fire: ['#ffc13b', '#f2661d'], lightning: ['#ffd23f', '#fffbe0'], petals: ['#ff8fae', '#ffd0dc'], ink: ['#14101c', '#d8382f'] }[kind];
  for (let i = 0; i < n; i++) { const a = hash(i + 5) * 6.28, v = 300 + hash(i * 3) * 900, px = x + Math.cos(a) * v * t, py = y + Math.sin(a) * v * t * 0.9 + (kind === 'fire' ? -260 : 420) * t * t, r = (4 + hash(i * 7) * 15) * (1 - cl(t / 1.5)); if (r < 1) continue; if (kind !== 'ink') { g.fillStyle = INK; g.beginPath(); g.arc(px, py, r + 4, 0, 7); g.fill(); } g.fillStyle = c[i % 3 ? 0 : 1]; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); }
};
const star = (g, x, y, r) => { g.fillStyle = '#fff'; for (const a of [0.2, 1.77]) { g.beginPath(); g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.lineTo(x + Math.cos(a + 1.57) * 9, y + Math.sin(a + 1.57) * 9); g.lineTo(x - Math.cos(a) * r, y - Math.sin(a) * r); g.lineTo(x - Math.cos(a + 1.57) * 9, y - Math.sin(a + 1.57) * 9); g.fill(); } };

// ---------- the shots ----------
/** `s`: the shot. `q`: seconds since it began, `L`: how long it is, `t`: the second of the scene, `f`: the number of the picture. `s.v`: the same once more, seen otherwise. */
const light = (x, y, z) => { sun.position.set(x, y, z); };
/** A head is never still: it breathes, turns, and looks up when it has something to say. */
const alive = (q, L, v) => { const up = ease(q, 0.25, 1.1), away = ease(q, L - 1.1, L + 0.3), side = v % 2 ? -1 : 1; return { y: Math.sin(q * 1.6) * 0.003, hips: [0, -0.35 * side, 0], spine: [0.02 + Math.sin(q * 1.6) * 0.012, 0, 0], chest: [Math.sin(q * 1.6) * 0.015, -0.1 * side, 0], neck: [0.1 * (1 - up), 0.14 * side * up, 0.02 * Math.sin(q * 1.1)], head: [0.16 * (1 - up) - 0.03 + away * 0.08, (-0.25 + 0.5 * up + 0.3 * away) * side, 0.05 * Math.sin(q * 0.9 + 1) * side] }; };
const blinking = (t) => (t % 2.9 > 2.74 ? 1 : 0);
const SHOTS = {
  // The eyes, in the dark. Light falls on them as they open.
  eyes(s, q, L, t) {
    on(s.who, false);
    const open = s.v ? 1 : ease(q, 0.6, 0.8);
    look({ shade: '#17143a', tint: '#dfe9ff', shift: -0.02, line: 0.003 });
    light(mix(-5, 2.6, ease(q, 0.2, 1.2)), 1.6, 3);
    body((z) => ({ ...STAND, head: [0.1 - 0.1 * open + Math.sin(z) * 0.01, 0.06 + 0.1 * ease(q, L - 1, L), 0.05] }), t, [0.5, -0.15, 0.1], { ...FACES[s.face], blink: Math.max(1 - open, q > 1.2 ? blinking(q + 1) : 0) });
    const e = eyes(), m = TALL ? H * 0.44 : H * 0.42, near = TALL ? 0.62 : 0.5; see([e.x + 0.05, e.y + 0.01, e.z + near - q * 0.035], [e.x, e.y - (TALL ? 0.012 : 0.008), e.z], TALL ? 25 : 16, s.v % 2 ? 0.05 : -0.05);
    sky(B, [[0, '#0a0820'], [far(700), '#100d2e'], [far(1300), '#17123d']]);
    const h = mix(40, TALL ? 420 : 300, out(q, 0, 0.9)), slant = s.v % 2 ? -60 : 60;
    F.fillStyle = '#05040c';
    for (const [y0, y1] of [[0, m - h], [H, m + h]]) { F.beginPath(); F.moveTo(0, y0); F.lineTo(W, y0); F.lineTo(W, y1 - slant); F.lineTo(0, y1 + slant); F.fill(); }
    const g = q - 0.8; if (g > 0 && g < 0.34 && !s.v) star(F, ...at2(eyes().add(V(0.045, 0.012, 0.03))).slice(0, 2), 300 * Math.sin(g / 0.34 * Math.PI));
    petals(F, t, 7, '#ff8fae', 26);
  },
  // The whole figure before the sky, from below.
  stand(s, q, L, t) {
    const p = PLACES[s.place]; on(s.who, s.sword);
    const dark = ['night', 'rain', 'city', 'room'].includes(s.place);
    look({ shade: p.shade, tint: p.tint, shift: dark ? -0.15 : -0.1, line: 0.0028 });
    dark ? light(-4, 3.2, 1.6) : light(-3, 3, 2.4);
    body((z) => between(STAND, s.sword ? { ...STAND, rightUpperArm: [0, 0.3, 0.55], rightLowerArm: [0, 0.1, 0], head: [0, 0.35, 0] } : { ...STAND, hips: [0, 0.25, 0], head: [-0.05, 0.3, 0] }, ease(z - t + q, L * 0.35, L * 0.35 + 0.9)), t, p.wind, { ...FACES[s.face], ...mouth(t), blink: blinking(t) });
    const side = s.v % 2 ? -1 : 1; see([0.35 * side + q * 0.05 * side, s.v ? 0.35 : 0.55, (TALL ? 5.2 : 4.6) - q * 0.25], [0, TALL ? 0.72 : 0.9, 0], 27, s.v ? 0.06 * side : 0);
    p.back(q, at2(V(0, 0, 0))[1] - 26); p.front(t);
    if (s.place === 'night') cloud(F, W * 0.85 - q * 120, H * 0.99, 1.7, 6, '#e9dcff', '#8f7fce', INK);
  },
  // From behind, before something wide.
  back(s, q, L, t) {
    const p = PLACES[s.place]; on(s.who, s.sword);
    look({ shade: p.shade, tint: p.tint, shift: -0.1, line: 0.0028 }); light(3, 3, -2.4);
    body((z) => ({ ...STAND, hips: [0, 0.05, 0], spine: [Math.sin(z * 1.6) * 0.012, 0, 0], head: [-0.06, 0.55 * ease(q, L - 1.5, L - 0.5), 0] }), t, [p.wind[0], p.wind[1], -0.1], { ...FACES[s.face], blink: blinking(t) });
    see([-0.3 + q * 0.05, 1.0, (TALL ? -4.4 : -3.9) + q * 0.16], [0, TALL ? 0.72 : 1.0, 0], 27);
    p.back(q * 1.6, at2(V(0, 0, 0))[1] - 26); p.front(t);
  },
  // Head and shoulders, and the words.
  portrait(s, q, L, t) {
    const p = PLACES[s.place]; on(s.who, s.sword);
    const dark = s.place === 'room' || s.face === 'cold';
    look({ shade: p.shade, tint: p.tint, shift: dark ? -0.3 : -0.12, line: 0.0032 });
    const side = s.v % 2 ? -1 : 1; light(3.2 * side, 1.6, dark ? 0.5 : 2.2);
    const think = s.think;
    body((z) => ({ ...STAND, ...alive(z - t + q, L, s.v), ...(think ? THINK : {}) }), t, p.wind, { ...FACES[s.face], ...mouth(t), blink: s.face === 'happy' ? 0 : q < 0.35 && !s.v ? 1 : blinking(t + 1) });
    const e = eyes(), d = (s.v ? 1 : 1.28) * (TALL ? 1 : 0.9); see([e.x - 0.32 * side, e.y - 0.08 - (s.v ? 0.12 : 0), e.z + d - q * 0.05], [e.x * 0.6, e.y - (TALL ? (s.v ? 0.09 : 0.13) : 0.1), 0], 27, s.v ? 0.05 * side : 0);
    p.back(q + s.v * 3, 0); p.front(t);
  },
  run(s, q, L, t, f) {
    const p = PLACES[s.place]; on(s.who, s.sword);
    look({ shade: '#2a1c66', shift: -0.1, line: 0.0042 }); light(3, 3, 2.4);
    body((z) => RUN(z), t, [0, 0.2, -1.6], { ...FACES[s.face] });
    const side = s.v % 2 ? 1 : -1, k = (q % 1.3) / 1.3; see([Math.sin(f * 2.3) * 0.02 + 0.5 * side, 0.75 + Math.sin(f * 3.1) * 0.02, 3.5 - k * 1.3], [0, TALL ? 0.85 : 0.95, 0.2], 32, -0.16 * side);
    const [x, y] = [W * 0.47, H * 0.46];
    B.fillStyle = s.v % 2 ? p.shade : '#f4f0ff'; B.fillRect(0, 0, W, H);
    rush(B, f, x, y, 210, 120, s.v % 2 ? '#f4f0ff' : p.shade, 1.5); rush(B, f + 50, x, y, 330, 70, INK, 1.1); rush(F, f + 9, x, y, TALL ? 900 : 700, 46, INK, 1.2);
  },
  // The cut, and what follows the blade.
  strike(s, q, L, t, f) {
    const w = POWERS[s.power], hit = q > 0.42 && q < 0.6; on(s.who, true);
    look({ shade: w.shade, tint: '#f2f6ff', shift: -0.08, line: 0.0036 }); light(-3, 3, 2.6);
    body((z) => between(COIL, CUT, out(z - t + q, 0.3, 0.62)), t, [q < 0.35 ? 0.3 : -0.9, 0.25, -0.3], { ...FACES.angry, aa: q > 0.3 && q < 0.9 ? 0.8 : 0 });
    const shake = q > 0.4 ? Math.max(0, 1 - (q - 0.4) * 2.2) * 0.05 : 0;
    see([0.1 + hash(f) * shake, 0.62 + hash(f + 9) * shake, (TALL ? 4.7 : 3.9) - out(q, 0.4, 2.6) * 0.5], [0, TALL ? 0.72 : 0.84, 0], 30, mix(-0.1, 0.07, ease(q, 0.25, 0.7)));
    sky(B, [[0, w.sky[0]], [far(640), w.sky[1]], [far(1100), w.sky[2]]]);
    const [mx, my] = at2(V(0, 0.95, 0));
    if (q < 0.5) rush(B, f, mx, my, 420, 70, w.lines, 1.1); else moon(B, mx, my - 190, TALL ? 360 : 300, ...w.moon);
    const end = Math.max(2.4, L), grow = out(q, 0.36, 1.05), fade = ease(q, end - 0.75, end), pts = [], n = 200;
    for (let i = 0; i <= n && grow > 0.05 && fade < 0.97; i++) {
      const u = i / n, k = mix(fade * 0.96, grow, u), a = -2.5 + k * 8.6, r = 0.5 + k * 0.16, p = V(Math.sin(a) * r, 0.35 + k * 1.08 + Math.sin(k * 9 + t * 5) * 0.05, Math.cos(a) * r), [x, y, d] = at2(p);
      pts.push([x, y, (s.power === 'fire' ? 58 : 82) * ease(u, 0, 0.6) ** 0.8 * (1 - 0.85 * ease(u, 0.88, 1)) * (4.7 / d) * (1 - fade * 0.6), p.z > 0.05]);
    }
    if (pts.length) ribbon(pts, f, s.power);
    if (q > 0.42) sparks(F, q - 0.42, mx, my, 46, s.power);
    // Two pictures in black and white where it strikes.
    if (hit) { stage.style.filter = f % 2 ? 'grayscale(1) contrast(9) invert(1)' : 'grayscale(1) contrast(9)'; rush(F, f, mx, my, 380, 60, s.power === 'ink' ? INK : '#fff', 1.6); }
    const a = q - 0.34; if (a > 0 && a < 0.2) stroke(F, Array.from({ length: 20 }, (_, i) => { const u = i / 19; return [mix(-60, W + 60, u), mix(H * 0.74, H * 0.29, u) - Math.sin(u * 3.14) * 190]; }), (u) => 15 * Math.sin(u * 3.14) * (1 - a / 0.2), '#fff');
  },
  // Two pairs of eyes, one above the other.
  versus(s, q, L, t, f) {
    B.fillStyle = INK; B.fillRect(0, 0, W, H);
    const pair = [[s.who, '#2b0f2c', '#ff6a5d', -1], [s.other || s.who, '#0d1f4a', '#4fb2ee', 1]];
    pair.forEach(([who, dark, bright, side], i) => {
      on(who, false); look({ shade: dark, tint: '#f4f0ff', shift: -0.1, line: 0.003 }); light(3 * side, 1.5, 2);
      body(() => ({ ...STAND, head: [0.02, -0.28 * side * (1 - ease(q, 0, 0.8) * 0.4), 0.03 * side] }), t + i * 100, [0.9 * side, 0.1, 0], { ...FACES[i ? 'cold' : s.face], blink: blinking(t + i * 1.3) });
      const e = eyes(); see([e.x + 0.12 * side, e.y, e.z + 0.68 - q * 0.03], [e.x, e.y, e.z], TALL ? 24 : 15, 0.05 * side);
      R.clear(); S.updateMatrixWorld(); R.render(S, cam);
      // The middle of the picture goes into its own band, which slides in.
      const come = (1 - out(q, i * 0.16, i * 0.16 + 0.35)) * W * side, mid = TALL ? H * 0.41 : H * 0.44, half = TALL ? 560 : 430, tilt = 70, cut = 14;
      F.save(); F.beginPath();
      if (i) { F.moveTo(come, mid + tilt + cut); F.lineTo(W + come, mid - tilt + cut); F.lineTo(W + come, mid + half - tilt); F.lineTo(come, mid + half + tilt); } else { F.moveTo(come, mid - half + tilt); F.lineTo(W + come, mid - half - tilt); F.lineTo(W + come, mid - tilt - cut); F.lineTo(come, mid + tilt - cut); }
      F.clip(); F.fillStyle = dark; F.fillRect(0, 0, W, H); rush(F, f + i * 7, W / 2, mid + (i ? half : -half) / 2, 300, 60, bright, 1.1);
      F.drawImage(R.domElement, come, mid + (i ? half : -half) / 2 - H / 2, W, H); F.restore();
    });
    for (const x of Object.values(cast)) x.vrm.scene.visible = false;
    const k = q - 0.5; if (k > 0 && k < 0.3) star(F, W / 2, TALL ? H * 0.41 : H * 0.44, 700 * Math.sin(k / 0.3 * Math.PI));
  },
  // One thing, large, as a picture of its own.
  thing(s, q, L, t, f) {
    on('', false); const p = PLACES[s.place]; p.back(q, 0);
    const [x, y] = [W / 2, TALL ? H * 0.38 : H * 0.44], size = (TALL ? 620 : 520) * (0.6 + 0.4 * out(q, 0, 0.3)) * (1 + Math.max(0, 0.12 - Math.abs(q - 0.3)) * 0.5);
    const k = out(q, 0, 0.5) * (TALL ? 440 : 380);
    for (const [r, c] of [[k + 12, INK], [k, '#fff'], [k - 22, p.shade]]) if (r > 0) { B.fillStyle = c; B.beginPath(); B.arc(x, y, r, 0, 7); B.fill(); }
    if (k > 100) { B.save(); B.beginPath(); B.arc(x, y, k - 22, 0, 7); B.clip(); rush(B, Math.floor(f / 2), x, y, 190, 46, '#ffffff', 1); B.restore(); }
    const image = pictures[s.thing];
    if (image) { F.save(); F.translate(x, y + Math.sin(f * 0.5) * 7); F.rotate(Math.sin(f * 0.35) * 0.03); F.filter = [[7, 0], [-7, 0], [0, 7], [0, -7]].map(([a, b]) => `drop-shadow(${a}px ${b}px 0 ${INK})`).join(' '); const a = image.width / image.height || 1, h = a > 1 ? size / a : size; F.drawImage(image, -h * a / 2, -h / 2, h * a, h); F.restore(); }
    p.front(t);
  },
};
const pictures = {};
const drawn = Promise.all(Object.entries(D.pictures || {}).map(async ([name, src]) => { const i = new Image(); i.src = src; await i.decode().catch(() => {}); pictures[name] = i; }));
let shown = null, now = -1;
window.draw = async (time) => {
  await ready; await drawn;
  // Drawn on twos: twelve pictures a second.
  const f = Math.floor(time * 12 + 1e-6), t = f / 12;
  // The film asks thirty times a second: the same picture is not drawn again.
  if (f === now) return;
  now = f;
  for (const g of [B, F]) g.clearRect(0, 0, W, H);
  stage.style.filter = D.tweak?.light && D.tweak.light !== 1 ? `brightness(${D.tweak.light})` : '';
  let i = D.shots.findLastIndex((s) => s.at <= t + 1e-6); if (i < 0) i = 0;
  const s = D.shots[i], until = D.shots[i + 1]?.at ?? D.seconds;
  if (shown !== s) { shown = s; for (const x of Object.values(cast)) x.last = null; }
  SHOTS[s.shot](s, t - s.at, until - s.at, t, f);
  S.updateMatrixWorld(); R.render(S, cam);
};
