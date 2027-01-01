import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import LETTERS from './letters.json';
import { person } from './people.js';

/**
 * Draws a scene of Milo's videos as real 3D: light, shadows, reflections and glass. `solid.ts` says what stands where, in the
 * pixels of the picture. The camera is made so that the plane where things stand (z = 0) always lies exactly on those pixels,
 * however it moves, so labels and captions of the page fit. People (people.js) are VRM files.
 */
const D = window.solid;
const { W, H, c, seconds } = D;
const UNIT = 100;
const X = (x) => (x - W / 2) / UNIT;
const Y = (y) => (H / 2 - y) / UNIT;
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const ease = (t, a, b) => { const x = cl((t - a) / (b - a)); return x * x * x * (x * (6 * x - 15) + 10); };
const spring = (t, a, f = 11, d = 6.5) => { const x = t - a; return x <= 0 ? 0 : 1 - Math.exp(-d * x) * Math.cos(f * x); };
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const V = (x, y, z) => new T.Vector3(x, y, z);
const col = (x) => new T.Color(x);
const wide = W > H;
const night = col(c.sky).getHSL({}).l < 0.35;

const R = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
R.setPixelRatio(1);
R.setSize(W, H);
R.shadowMap.enabled = true;
R.shadowMap.type = T.PCFSoftShadowMap;
R.toneMapping = T.NeutralToneMapping;
R.toneMappingExposure = night ? 1.1 : 1;
R.domElement.style.cssText = 'position:absolute;left:0;top:0;z-index:-1';
document.body.prepend(R.domElement);
const S = new T.Scene();
const ticks = [];

// ---------- parts ----------
const phys = (color, roughness, metalness = 0, more = {}) => new T.MeshPhysicalMaterial({ color, roughness, metalness, ...more });
const shiny = (color, more = {}) => phys(color, 0.24, 0, { clearcoat: 1, clearcoatRoughness: 0.06, ...more });
const mesh = (g, m, to = S, x = 0, y = 0, z = 0, shadow = true) => {
  const a = new T.Mesh(g, m);
  a.position.set(x, y, z);
  a.castShadow = a.receiveShadow = shadow;
  to.add(a);
  return a;
};
const canvas = (w, h, draw) => {
  const k = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(k.getContext('2d'), w, h);
  const t = new T.CanvasTexture(k);
  t.colorSpace = T.SRGBColorSpace;
  return t;
};
const down = (stops) => canvas(8, 1024, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); stops.forEach(([at, k]) => g.addColorStop(at, k)); x.fillStyle = g; x.fillRect(0, 0, w, h); });
const tone = (k, l, s = 1) => { const h = col(k).getHSL({}); return col(k).setHSL(h.h, cl(h.s * s), cl(h.l * l)); };
const css = (k) => `#${col(k).getHexString()}`;
const box = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 6, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const ice = (more = {}) => phys(0xf4fbff, 0.12, 0, { transmission: 1, thickness: 1.1, ior: 1.31, attenuationColor: col(0x9fdcff), attenuationDistance: 2.6, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.2, ...more });

/** Large soft lamps that only the reflections see. */
function lamps() {
  const room = new T.Scene();
  const wall = mesh(new T.SphereGeometry(30, 32, 16), new T.MeshBasicMaterial({ map: down([[0, css(tone(c.sky, night ? 1.6 : 1.05))], [0.5, css(tone(c.back, night ? 1 : 0.9))], [1, css(tone(c.ground, 0.6))]]), side: T.BackSide }), room);
  wall.rotation.y = 1;
  const lamp = (x, y, z, w, h, bright, k = 0xffffff) => { const m = mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: col(k).multiplyScalar(bright), side: T.DoubleSide }), room, x, y, z); m.lookAt(0, 0, 0); };
  lamp(-9, 13, 9, 12, 7, night ? 5 : 7);
  lamp(15, 5, 7, 3, 14, night ? 3.4 : 4);
  lamp(-16, 2, -3, 2.4, 16, 3, night ? c.main : 0xffffff);
  lamp(2, 17, -8, 16, 3, 3);
  const p = new T.PMREMGenerator(R);
  const env = p.fromScene(room, 0.012).texture;
  p.dispose();
  return env;
}
S.environment = lamps();
S.environmentIntensity = night ? 0.75 : 0.85;
const sun = new T.DirectionalLight(night ? 0xdfe8ff : 0xfff1dc, night ? 2.1 : 2.9);
sun.position.set(-7, 14, 11);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 6;
sun.shadow.intensity = night ? 0.7 : 0.62;
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 });
S.add(sun, sun.target);
const rim = new T.DirectionalLight(col(c.accent), night ? 1.6 : 0.9);
rim.position.set(9, 4, -7);
S.add(rim);

// ---------- things ----------
const front = 4.2;
/** A flat drawing (32 by 32) becomes a thick one: every colour a layer with round edges, each a little higher than the one below. */
function relief(svg) {
  const { paths } = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${svg}</svg>`);
  const g = new T.Group();
  const seen = paths.filter((p) => p.userData.style.fill && p.userData.style.fill !== 'none');
  const step = Math.min(0.42, 4.5 / Math.max(1, seen.length));
  seen.forEach((p, i) => {
    const see = (p.userData.style.fillOpacity ?? 1) * (p.userData.style.opacity ?? 1);
    const m = shiny(p.color, see < 0.95 ? { transparent: true, opacity: see, depthWrite: false } : {});
    const depth = front + i * step;
    for (const s of SVGLoader.createShapes(p)) {
      const round = 0.34;
      let geo;
      try {
        geo = new T.ExtrudeGeometry(s, { depth: Math.max(0.1, depth - round * 2), bevelEnabled: true, bevelSize: round * 0.8, bevelOffset: -round * 0.8, bevelThickness: round, bevelSegments: 3, curveSegments: 10 });
      } catch { continue; }
      geo.translate(0, 0, -(depth - round * 2) / 2);
      mesh(toCreasedNormals(geo, 0.7), m, g);
    }
  });
  // The drawing hangs in the middle of its field, upright.
  const inner = new T.Group();
  g.position.set(-16, 16, 0);
  g.scale.y = -1;
  for (const a of g.children) { a.material.side = T.DoubleSide; }
  inner.add(g);
  inner.scale.setScalar(1 / 32);
  const out = new T.Group();
  out.add(inner);
  return out;
}
function cube() {
  const g = new T.Group();
  const s = 0.66;
  mesh(box(s, s, s, 0.06), ice({ thickness: 0.6 }), g);
  const flake = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, transparent: true, opacity: 0.34, side: T.DoubleSide, emissive: 0xbfe9ff, emissiveIntensity: 0.25 });
  for (let i = 0; i < 22; i++) { const f = mesh(new T.CircleGeometry(0.02 + rnd() * 0.07, 5 + (i % 4)), flake, g, (rnd() - 0.5) * s * 0.8, (rnd() - 0.5) * s * 0.8, (rnd() - 0.5) * s * 0.8, false); f.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); }
  const air = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.1, emissive: 0xd8f4ff, emissiveIntensity: 0.3 });
  for (let i = 0; i < 40; i++) { const a = rnd() * 6.3, r = rnd() * 0.16; mesh(new T.SphereGeometry(0.004 + rnd() * 0.007, 8, 6), air, g, Math.cos(a) * r, (rnd() - 0.5) * s * 0.75, Math.sin(a) * r, false); }
  g.rotation.set(0.1, 0.6, 0);
  const out = new T.Group();
  out.add(g);
  return out;
}
function berg() {
  const g = new T.Group();
  const geo = new T.IcosahedronGeometry(0.5, 2);
  const p = geo.attributes.position;
  const v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 9 + 1) * Math.sin(v.y * 7 + 2) * Math.sin(v.z * 8 + 3);
    const top = v.y > 0.28 ? 0.72 : 1;
    v.multiplyScalar(1 + n * 0.22).multiply(V(0.92 * top, 1, 0.8 * top));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  mesh(geo, phys(0xe6f6ff, 0.3, 0, { flatShading: true, clearcoat: 0.7, clearcoatRoughness: 0.2, emissive: 0x7cc9f2, emissiveIntensity: 0.12 }), g);
  return g;
}
const bend = (m, u) => {
  m.userData.b = u;
  m.onBeforeCompile = (s) => { s.uniforms.b = u; s.vertexShader = `uniform float b;\n${s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position;float k=clamp((.6-position.z)/2.2,0.,1.);transformed.x+=sin(b-position.z*-1.6)*.34*k*k;')}`; };
  return m;
};
/** A fish that swims, looking to the left as the flat ones do. */
function fish(kind) {
  const [body, fins] = kind === 'tropical-fish' ? [0xffc02e, 0x3f8cf0] : kind === 'blowfish' ? [0xf1c27a, 0xc98a45] : [0xff7a2f, 0xffa24d];
  const curve = new T.SplineCurve([[0, 1], [0.13, 0.9], [0.27, 0.62], [0.34, 0.25], [0.31, -0.1], [0.2, -0.5], [0.09, -0.85], [0.05, -1]].map((a) => new T.Vector2(...a))).getPoints(30).map((p) => new T.Vector2(Math.max(0, p.x), p.y));
  const lathe = new T.LatheGeometry(curve, 28);
  lathe.rotateX(Math.PI / 2);
  lathe.scale(0.62, 1.12, 1);
  const fin = (pts) => { const g = new T.ShapeGeometry(new T.Shape(pts.map((a) => new T.Vector2(...a))), 8); g.rotateY(-Math.PI / 2); return g; };
  const u = { value: 0 };
  const g = new T.Group();
  mesh(lathe, bend(phys(body, 0.3, 0, { clearcoat: 0.8, clearcoatRoughness: 0.2, iridescence: 0.5 }), u), g);
  const f = bend(phys(fins, 0.45, 0, { side: T.DoubleSide, transparent: true, opacity: 0.94 }), u);
  mesh(fin([[-0.95, 0], [-1.25, 0.18], [-1.62, 0.52], [-1.5, 0.08], [-1.5, -0.08], [-1.62, -0.52], [-1.25, -0.18]]), f, g);
  mesh(fin([[0.3, 0.3], [0, 0.62], [-0.45, 0.5], [-0.5, 0.22]]), f, g);
  mesh(fin([[0.15, -0.3], [-0.05, -0.52], [-0.4, -0.42], [-0.35, -0.2]]), f, g);
  for (const e of [-1, 1]) { mesh(new T.SphereGeometry(0.075, 16, 12), phys(0xffffff, 0.1), g, e * 0.115, 0.1, 0.66); mesh(new T.SphereGeometry(0.045, 14, 10), phys(0x0a0f18, 0.05), g, e * 0.165, 0.1, 0.69); }
  g.rotation.y = -Math.PI / 2 + 0.22;
  g.position.x = 0.11;
  g.scale.setScalar(0.37);
  const out = new T.Group();
  out.add(g);
  out.userData.swim = (t) => { u.value = t * 7; };
  return out;
}
function photo(src) {
  const image = new Image();
  image.src = src;
  image.hidden = true;
  document.body.append(image);
  const t = new T.Texture(image);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  const g = new T.Group();
  const paper = mesh(box(1, 1, 0.05, 0.02), shiny(0xffffff), g);
  const face = mesh(new T.PlaneGeometry(0.94, 0.94), new T.MeshBasicMaterial({ map: t, toneMapped: false }), g, 0, 0, 0.027, false);
  let known = false;
  ticks.push(() => {
    if (known || !image.naturalWidth) return;
    known = true;
    const k = image.naturalWidth / image.naturalHeight;
    const [w, h] = k > 1 ? [1, 1 / k] : [k, 1];
    paper.scale.set(w, h, 1);
    face.scale.set(w - 0.02, h - 0.02, 1);
    t.needsUpdate = true;
  });
  return g;
}
const GLASS = { ice: cube, iceberg: berg, fish, 'tropical-fish': fish, blowfish: fish };
const make = (a) => (a.photo ? photo(a.photo) : GLASS[a.thing]?.(a.thing) || relief(a.svg));

// ---------- camera ----------
/** Where the eye is, in units: `eye.y` decides how much of the ground is seen. */
const cam = new T.PerspectiveCamera(30, W / H, 0.1, 400);
const eye = { x: 0, y: 0, z: 27 };
function look() {
  cam.position.set(eye.x, eye.y, eye.z);
  cam.updateMatrixWorld();
  const near = 0.5, k = near / eye.z, w = W / UNIT / 2, h = H / UNIT / 2;
  cam.near = near;
  cam.projectionMatrix.makePerspective((-w - eye.x) * k, (w - eye.x) * k, (h - eye.y) * k, (-h - eye.y) * k, near, cam.far);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
}

/** The place at this depth that is seen at this pixel. */
const seenAt = (x, y, z) => { const k = (26 - z) / 26; return V(X(x) * k, eye.y + (Y(y) - eye.y) * k, z); };

// ---------- places ----------
function mirror(y, k, see, size = 90) {
  const m = new Reflector(new T.PlaneGeometry(size, size), { textureWidth: W, textureHeight: H, multisample: 4 });
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  S.add(m);
  const v = mesh(new T.PlaneGeometry(size, size), phys(k, 0.6, 0, { transparent: true, opacity: see }), S, 0, y + 0.004, 0);
  v.castShadow = false;
  v.rotation.x = -Math.PI / 2;
}
const puffs = [];
function cloud({ x, y, z }, s) {
  const g = new T.Group();
  const m = phys(night ? tone(c.back, 1.25) : 0xffffff, 0.95, 0, { sheen: 0.4 });
  for (const [a, b, d, r] of [[-1.1, 0, 0, 0.62], [-0.35, 0.32, 0.1, 0.85], [0.5, 0.2, -0.1, 0.75], [1.2, -0.05, 0.05, 0.55], [0.1, -0.15, 0.3, 0.6]]) mesh(new T.SphereGeometry(r, 28, 20), m, g, a, b, d).receiveShadow = false;
  g.position.set(x, y, z);
  g.scale.setScalar(s);
  S.add(g);
  puffs.push([g, x, 0.12 + rnd() * 0.12]);
}
function studio(floor) {
  const y = Y(floor);
  eye.y = y + 5.6;
  const far = css(c.back), top = css(c.sky);
  S.background = down([[0, top], [0.62, far], [1, far]]);
  S.fog = new T.Fog(col(c.back), 34, 62);
  // The things stand on a wide round step, and small round bodies lie before it.
  const low = y - 0.42, broad = wide ? 11 : 6.6;
  mirror(low, tone(c.ground, night ? 0.9 : 1.02), night ? 0.76 : 0.84);
  const step = mesh(new T.CylinderGeometry(broad, broad + 0.12, 0.4, 160), phys(tone(c.ground, night ? 1.25 : 1.16), 0.2, 0, { clearcoat: 1, clearcoatRoughness: 0.12 }), S, 0, y - 0.21, 0);
  step.scale.z = wide ? 0.42 : 0.72;
  const edge = mesh(new T.TorusGeometry(broad + 0.07, 0.07, 16, 200), shiny(c.accent), S, 0, low + 0.09, 0);
  edge.rotation.x = Math.PI / 2;
  edge.scale.y = step.scale.z;
  if (!wide) {
    const line = mesh(new T.TorusGeometry(broad * 2.55, 0.05, 12, 240), shiny(c.accent), S, 0, low + 0.03, 0);
    line.rotation.x = Math.PI / 2;
    line.scale.y = step.scale.z;
  }
  const looks = [shiny(c.main), shiny(c.accent), shiny(tone(c.back, 1.05)), shiny(c.water)];
  for (const [x, z, s, k] of wide ? [[-8.2, 7.5, 0.42, 0], [-7.3, 8.3, 0.24, 1], [8, 7.8, 0.36, 2], [7.2, 8.6, 0.2, 0]] : [[-3.1, 8.6, 0.46, 0], [-2.2, 9.8, 0.26, 1], [2.9, 9.4, 0.6, 2], [1.9, 10.6, 0.24, 0], [3.5, 11, 0.3, 1], [-3.2, 11.8, 0.32, 3], [-1.6, 14.6, 0.34, 2], [1.5, 13.6, 0.22, 1], [2.5, 15.4, 0.42, 0], [-2.6, 16.2, 0.2, 1], [0.3, 16.6, 0.24, 3]]) mesh(new T.SphereGeometry(s, 48, 32), looks[k], S, x, low + s, z);
  // A large disc behind, and a round step for the things to stand on.
  const disc = mesh(new T.CylinderGeometry(W > H ? 7.2 : 5.4, W > H ? 7.2 : 5.4, 0.5, 96), phys(tone(c.back, night ? 1.35 : 1.08), 0.55), S, 0, y + (W > H ? 4.2 : 4.6), -8);
  disc.rotation.x = Math.PI / 2;
  if (!night) { cloud(seenAt(W * 0.08, D.top + 120, -10), 1.15); cloud(seenAt(W * 0.93, D.top + 270, -12), 1.25); }
  else stars();
}
function stars() {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: 700 }, () => [(rnd() - 0.5) * 110, rnd() * 50 - 6, -58]).flat(), 3));
  S.add(new T.Points(g, new T.PointsMaterial({ color: 0xffffff, size: 0.2, fog: false, transparent: true, opacity: 0.8 })));
}
const firs = (y, n, z0, z1, snowy) => {
  const green = phys(snowy ? 0x2f6b58 : tone(c.main, 0.9), 0.8), wood = phys(0x6b4a35, 0.9), white = phys(0xf6fbff, 0.7);
  for (let i = 0; i < n; i++) {
    const g = new T.Group();
    g.position.set((i / (n - 1) - 0.5) * (W > H ? 40 : 26) + (rnd() - 0.5) * 2, y, mix(z0, z1, rnd()));
    g.scale.setScalar(0.9 + rnd() * 0.7);
    S.add(g);
    mesh(new T.CylinderGeometry(0.1, 0.14, 0.7, 10), wood, g, 0, 0.2, 0);
    for (let k = 0; k < 4; k++) { mesh(new T.ConeGeometry(0.95 - k * 0.2, 1, 18), green, g, 0, 0.95 + k * 0.55, 0); if (snowy) mesh(new T.ConeGeometry(0.8 - k * 0.18, 0.62, 18), white, g, 0, 1.17 + k * 0.55, 0); }
  }
};
function heavens() {
  const low = night ? css(tone(c.back, 1.2)) : css(tone(c.sky, 1.06));
  S.background = down([[0, css(night ? c.sky : tone(c.sky, 0.86, 1.25))], [0.55, low], [1, low]]);
  const s = mesh(new T.CircleGeometry(night ? 1.5 : 1.8, 64), new T.MeshBasicMaterial({ color: col(night ? 0xf6f1d6 : 0xffe9ae).multiplyScalar(1.25), fog: false }), S, 0, 0, 0, false);
  s.visible = !D.bare;
  s.position.copy(seenAt(W * 0.83, D.top + (W > H ? 100 : 130), -40));
  if (night) stars();
  for (const [x, y, z, k] of [[0.1, 90, -14, 1.2], [0.56, 200, -18, 1.35], [0.98, 170, -20, 1.1]]) cloud(seenAt(W * x, D.top + y, z), k);
}
const hills = (y, k, n, z, r) => { for (let i = 0; i < n; i++) { const m = mesh(new T.SphereGeometry(r * (0.8 + rnd() * 0.5), 48, 32), phys(k, 0.85), S, (i / (n - 1) - 0.5) * 60, y - r * 0.55, z - rnd() * 8); m.scale.y = 0.75; } };
function land(line) {
  const y = Y(line);
  eye.y = y + 5;
  heavens();
  S.fog = new T.Fog(col(tone(c.sky, 1.02)), 45, 110);
  const g = new T.PlaneGeometry(140, 70, 120, 60);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const far = cl((p.getY(i) - 8) / 14); p.setZ(i, far * (0.8 * Math.sin(p.getX(i) * 0.35 + 1) + 0.6 * Math.sin(p.getY(i) * 0.4))); }
  g.computeVertexNormals();
  const m = mesh(g, phys(c.ground, 0.85), S, 0, y, -14);
  m.rotation.x = -Math.PI / 2;
  hills(y, tone(c.back, 0.97), 7, -44, 9);
  firs(y, W > H ? 15 : 10, -24, -12, false);
  const blade = new T.ConeGeometry(0.035, 0.36, 5);
  blade.translate(0, 0.18, 0);
  const grass = new T.InstancedMesh(blade, phys(tone(c.ground, 0.82), 0.8), 4200), o = new T.Object3D();
  for (let i = 0; i < 4200; i++) { o.position.set((rnd() - 0.5) * 24, y, 19 - rnd() * 30); o.rotation.set((rnd() - 0.5) * 0.6, 0, (rnd() - 0.5) * 0.6); o.scale.setScalar(0.6 + rnd()); o.updateMatrix(); grass.setMatrixAt(i, o.matrix); }
  grass.castShadow = grass.receiveShadow = true;
  S.add(grass);
  for (let i = 0; i < 26; i++) { const s = mesh(new T.IcosahedronGeometry(0.1 + rnd() * 0.22, 2), phys(tone(c.back, 0.85, 0.4), 0.9), S, (rnd() - 0.5) * 16, y + 0.03, 17 - rnd() * 22); s.scale.y = 0.6; }
  const petals = [0xffffff, c.accent, 0xff8fb0].map((k) => phys(k, 0.5));
  for (let i = 0; i < 60; i++) {
    const g = new T.Group(), s = 0.7 + rnd() * 0.7;
    g.position.set((rnd() - 0.5) * 15, y, 17 - rnd() * 17);
    g.scale.setScalar(s);
    S.add(g);
    for (let k = 0; k < 6; k++) mesh(new T.SphereGeometry(0.055, 12, 8), petals[i % 3], g, Math.cos(k * 1.047) * 0.075, 0.36, Math.sin(k * 1.047) * 0.075).scale.y = 0.5;
    mesh(new T.SphereGeometry(0.045, 12, 8), phys(0xffc928, 0.5), g, 0, 0.375, 0);
  }
}
function room(line) {
  const y = Y(line);
  eye.y = y + 4.4;
  S.background = col(c.sky);
  const wall = mesh(new T.PlaneGeometry(80, 60), phys(c.sky, 0.9), S, 0, 0, -9);
  wall.castShadow = false;
  // The window hangs between the headline and the table.
  const roof = seenAt(0, D.top + 60, -8.9).y, sill = y + 1.6;
  const wx = X(W * (wide ? 0.78 : 0.72)), ww = wide ? 5.4 : 4.4, wh = Math.max(3, Math.min(wide ? 5.2 : 5.6, roof - sill)), wy = Math.min(y + (wide ? 4.6 : 5.6), roof - wh / 2);
  mesh(new T.PlaneGeometry(ww, wh), new T.MeshBasicMaterial({ map: down([[0, css(tone(c.water, 1.5))], [1, css(tone(c.water, 1.9, 0.7))]]) }), S, wx, wy, -8.9, false);
  const white = shiny(night ? tone(c.back, 1.5) : 0xffffff);
  for (const [x, dy, w, h] of [[-ww / 2, 0, 0.32, wh + 0.32], [ww / 2, 0, 0.32, wh + 0.32], [0, wh / 2, ww, 0.32], [0, -wh / 2, ww + 0.9, 0.34], [0, 0, 0.18, wh], [0, 0, ww, 0.18]]) mesh(box(w, h, 0.4, 0.06), white, S, wx + x, wy + dy, -8.7);
  const frame = mesh(box(2.4, 3, 0.2, 0.06), shiny(c.main), S, X(W * (wide ? 0.17 : 0.2)), wy + 0.5, -8.7);
  mesh(new T.CircleGeometry(0.7, 48), phys(c.accent, 0.6), frame, 0, 0, 0.11, false);
  const table = mesh(box(wide ? 21 : 12, 0.55, 9, 0.2), phys(tone(c.ground, 1.05), 0.32, 0, { clearcoat: 0.8, clearcoatRoughness: 0.18 }), S, 0, y - 0.275, 0.6);
  table.receiveShadow = true;
  for (const x of [-1, 1]) mesh(new T.CylinderGeometry(0.28, 0.2, 12, 24), phys(tone(c.ground, 0.8), 0.4), S, x * (wide ? 9 : 4.6), y - 6.4, 2.6);
  const ground = mesh(new T.PlaneGeometry(80, 40), phys(tone(c.back, 0.85), 0.7), S, 0, y - 9, 0);
  ground.rotation.x = -Math.PI / 2;
}
function water(line, frozen) {
  const y = Y(line);
  eye.y = y + 2.6;
  heavens();
  const CUT = 3.2;
  const surface = new T.PlaneGeometry(90, 50, 110, 60);
  surface.rotateX(-Math.PI / 2);
  surface.translate(0, 0, CUT - 25);
  const still = surface.attributes.position.array.slice();
  const rise = (x, z, t) => 0.07 * Math.sin(x * 1.1 + t * 1.6) + 0.05 * Math.sin(z * 1.5 - t * 1.9 + x * 0.6) + 0.03 * Math.sin(x * 2.9 - t * 2.4);
  const top = mesh(surface, frozen ? phys(tone(c.ground, 1.02, 0.8), 0.22, 0, { clearcoat: 1, clearcoatRoughness: 0.1 }) : phys(tone(c.water, 1.05), 0.06, 0, { clearcoat: 1, envMapIntensity: 1.5, transparent: true, opacity: 0.93 }), S, 0, y, 0);
  top.castShadow = false;
  if (!frozen) ticks.push((t) => { const p = surface.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, rise(still[i * 3], still[i * 3 + 2], t)); p.needsUpdate = true; surface.computeVertexNormals(); });
  const deepest = Y(H) - 3;
  const bottom = Y(H > W ? 1560 : 985);
  // The water is cut open towards us: behind the cut it gets darker with the depth.
  mesh(new T.PlaneGeometry(90, y - deepest), new T.MeshBasicMaterial({ map: down([[0, css(tone(c.water, 1.32))], [0.28, css(c.water)], [0.7, css(c.deep)], [1, css(tone(c.deep, 0.62))]]), fog: false }), S, 0, (y + deepest) / 2, -9, false);
  const lid = mesh(new T.PlaneGeometry(90, 13), new T.MeshBasicMaterial({ color: tone(c.water, 1.4), side: T.DoubleSide, transparent: true, opacity: 0.55 }), S, 0, y - 0.03, -3, false);
  lid.rotation.x = Math.PI / 2;
  if (frozen) {
    const thick = 0.74;
    const face = canvas(2048, 128, (x) => {
      const g = x.createLinearGradient(0, 0, 0, 128);
      [[0, '#ffffff'], [0.35, '#d3f1ff'], [1, '#86d3f2']].forEach((s) => g.addColorStop(...s));
      x.fillStyle = g; x.fillRect(0, 0, 2048, 128);
      for (let i = 0; i < 420; i++) { x.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.5})`; x.beginPath(); x.ellipse(rnd() * 2048, rnd() * 128, 1 + rnd() * 3, 2 + rnd() * 9, 0, 0, 7); x.fill(); }
      x.strokeStyle = 'rgba(255,255,255,.8)';
      for (let i = 0; i < 50; i++) { x.lineWidth = 0.6 + rnd() * 2; x.beginPath(); let a = rnd() * 2048, b = 0; x.moveTo(a, b); while (b < 128) { a += rnd() * 44 - 22; b += rnd() * 30; x.lineTo(a, b); } x.stroke(); }
    });
    mesh(new T.PlaneGeometry(26, thick), phys(0xffffff, 0.16, 0, { map: face, clearcoat: 1, emissive: 0x8fdcff, emissiveIntensity: 0.16 }), S, 0, y - thick / 2 + 0.01, CUT + 0.01, false);
    const snow = phys(0xf6fbff, 0.75, 0, { sheen: 1, sheenColor: col(0xcfe6ff) });
    for (let i = 0; i < 16; i++) { const m = mesh(new T.SphereGeometry(0.9 + rnd() * 1.6, 28, 14), snow, S, (rnd() - 0.5) * 26, y, -6 - rnd() * 16); m.scale.set(1.5, 0.09, 0.8); }
    hills(y, 0xf3f9ff, 8, -38, 8);
    firs(y, W > H ? 17 : 11, -26, -17, true);
    const flakes = new T.InstancedMesh(new T.SphereGeometry(0.05, 8, 6), new T.MeshBasicMaterial({ color: 0xffffff }), 260), o = new T.Object3D();
    const at = Array.from({ length: 260 }, () => [(rnd() - 0.5) * 26, rnd() * 14, 4 - rnd() * 18, rnd() * 6, 0.5 + rnd()]);
    S.add(flakes);
    ticks.push((t) => { at.forEach(([x, h, z, p, s], i) => { o.position.set(x + Math.sin(t * 0.9 + p) * 0.35, y + ((h - t * 0.85 * s + 140) % 14), z); o.scale.setScalar(s); o.updateMatrix(); flakes.setMatrixAt(i, o.matrix); }); flakes.instanceMatrix.needsUpdate = true; });
  } else {
    hills(y, tone(PLANT, 1.1), 7, -42, 8);
    // The edge of the water towards us.
    const sheet = new T.PlaneGeometry(26, 1, 160, 1);
    const front = mesh(sheet, new T.MeshBasicMaterial({ color: tone(c.water, 1.1), transparent: true, opacity: 0.2, depthWrite: false }), S, 0, 0, CUT, false);
    front.renderOrder = 5;
    const edge = new T.InstancedMesh(new T.SphereGeometry(0.045, 8, 6), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }), 420), o = new T.Object3D();
    S.add(edge);
    ticks.push((t) => {
      const p = sheet.attributes.position;
      for (let i = 0; i <= 160; i++) { const x = p.getX(i); p.setY(i, y + rise(x, CUT, t)); p.setY(i + 161, deepest); }
      p.needsUpdate = true;
      for (let i = 0; i < 420; i++) { const x = (i / 419 - 0.5) * 24; o.position.set(x, y + rise(x, CUT, t), CUT); o.scale.set(1.6, 0.6, 0.6); o.updateMatrix(); edge.setMatrixAt(i, o.matrix); }
      edge.instanceMatrix.needsUpdate = true;
    });
  }
  const shaft = down([[0, 'rgba(220,250,255,0)'], [0.2, 'rgba(220,250,255,.6)'], [1, 'rgba(140,215,255,0)']]);
  for (let i = 0; i < 9; i++) {
    const m = mesh(new T.PlaneGeometry(0.7 + rnd() * 1.3, 11), new T.MeshBasicMaterial({ map: shaft, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }), S, (i / 8 - 0.5) * (W > H ? 20 : 12) + rnd(), y - 5.6, -2.5 - rnd() * 4, false);
    m.rotation.z = 0.2;
    ticks.push((t) => { m.material.opacity = 0.2 + 0.13 * Math.sin(t * 1.1 + i * 1.7); });
  }
  const bed = new T.PlaneGeometry(60, 16, 120, 50);
  const b = bed.attributes.position;
  for (let i = 0; i < b.count; i++) b.setZ(i, 0.3 * Math.sin(b.getX(i) * 0.7) + 0.2 * Math.sin(b.getY(i) * 1.1 + b.getX(i) * 0.3));
  bed.computeVertexNormals();
  const sand = mesh(bed, phys(0xe0bd84, 0.95), S, 0, bottom, -1);
  sand.rotation.x = -Math.PI / 2 + 0.12;
  // In front the bed goes on down, so that nothing is seen below it.
  const under = mesh(new T.PlaneGeometry(60, 20), phys(0xcfa86c, 0.95), S, 0, bottom - 10.7, 6.5);
  under.castShadow = false;
  for (let i = 0; i < 26; i++) { const m = mesh(new T.IcosahedronGeometry(0.18 + rnd() * 0.42, 2), phys([0x8d9aa6, 0xa9b5bf, 0x6f7f8c][i % 3], 0.85), S, (rnd() - 0.5) * (W > H ? 24 : 13), bottom + 0.1, 5 - rnd() * 9); m.scale.y = 0.62; }
  for (let i = 0; i < 34; i++) {
    const long = 1 + rnd() * 2.2, g = new T.PlaneGeometry(0.15, long, 1, 12);
    g.translate(0, long / 2, 0);
    // They stand at the sides, so that the middle stays free.
    const side = i % 2 ? 1 : -1;
    const m = mesh(g, new T.MeshStandardMaterial({ color: [0x2aa38a, 0x3cc08f, 0x1f8a86][i % 3], side: T.DoubleSide, roughness: 0.6 }), S, side * (W / UNIT / 2) * (0.62 + rnd() * 0.5), bottom - 0.1, 3 - rnd() * 5);
    m.rotation.y = rnd() * 3;
    const o = g.attributes.position.array.slice(), k = rnd() * 6;
    ticks.push((t) => { const a = g.attributes.position; for (let j = 0; j < a.count; j++) { const h = o[j * 3 + 1]; a.setX(j, o[j * 3] + 0.07 * h * h * Math.sin(t * 1.5 + k + h)); } a.needsUpdate = true; });
  }
  const air = new T.InstancedMesh(new T.SphereGeometry(0.05, 10, 8), phys(0xe8fbff, 0.05, 0, { transparent: true, opacity: 0.7 }), 40), o = new T.Object3D();
  const bubbles = Array.from({ length: 40 }, () => [(rnd() - 0.5) * (W > H ? 18 : 10), rnd(), rnd() * 4 - 2, rnd() * 6, 0.4 + rnd()]);
  S.add(air);
  ticks.push((t) => { bubbles.forEach(([x, h, z, p, s], i) => { const v = (h + t * 0.1 * (1 + s)) % 1; o.position.set(x + 0.08 * Math.sin(t * 3 + p), mix(bottom, y - (frozen ? 0.8 : 0.1), v), z); o.scale.setScalar(s); o.updateMatrix(); air.setMatrixAt(i, o.matrix); }); air.instanceMatrix.needsUpdate = true; });
  S.fog = new T.Fog(col(tone(c.sky, 1.02)), 50, 120);
}
const PLANT = '#5aa36c';
({ studio, land, room, water: (y) => water(y, false), ice: (y) => water(y, true) })[D.place](D.line);

// ---------- what the arrangements need ----------
for (const [i, a] of D.things.entries()) {
  const g = make(a);
  const s = a.size / UNIT;
  const hold = new T.Group();
  hold.add(g);
  S.add(hold);
  const x = X(a.x), y = Y(a.y), z = a.z ?? 0;
  const way = a.photo ? 0.16 : 0.34;
  ticks.push((t) => {
    const k = Math.max(0.0001, spring(t, a.at));
    g.scale.setScalar(s * k);
    const come = a.from ? (1 - ease(t, a.at - 0.05, a.at + 1.35)) * (-a.from / UNIT) : 0;
    const bob = a.bob ? Math.sin(t * 1.9 + i * 1.3) * (a.bob / UNIT) : 0;
    hold.position.set(x + ((a.way || 0) / UNIT) * (t / seconds), y + come + bob + (a.hang ? a.hang(t) : 0), z);
    if (a.ride) hold.position.y += (tip(t) * a.ride) / UNIT;
    g.rotation.y = way * Math.sin(t * 0.9 + i * 2.1 + 0.6) + (1 - k) * 1.6;
    g.rotation.z = a.turn ? Math.sin(t * 1.4 + i) * a.turn * 0.0175 : 0;
    g.userData.swim?.(t + i);
  });
}
let tip = () => 0;
if (D.balance) {
  const b = D.balance;
  const brass = phys(0xf2b04a, 0.22, 1), dark = shiny(tone(c.main, night ? 0.6 : 0.75));
  const py = Y(b.pivot), fy = Y(b.foot), beam = b.beam / UNIT;
  mesh(new T.CylinderGeometry(1.25, 1.45, 0.26, 80), dark, S, 0, fy + 0.13, 0);
  mesh(new T.CylinderGeometry(0.1, 0.16, py - fy, 40), brass, S, 0, (py + fy) / 2, 0);
  mesh(new T.SphereGeometry(0.27, 40, 24), brass, S, 0, py, 0);
  const arm = new T.Group();
  arm.position.y = py;
  S.add(arm);
  mesh(new T.CylinderGeometry(0.09, 0.09, beam * 2, 30), brass, arm).rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) mesh(new T.SphereGeometry(0.16, 24, 16), brass, arm, s * beam, 0, 0);
  const most = b.tip / UNIT / 2;
  // The arm swings before it rests.
  tip = (t) => (t < b.at ? 0 : 1 - Math.exp(-2.6 * (t - b.at)) * Math.cos(5.6 * (t - b.at)));
  const pans = [-1, 1].map((s) => {
    const g = new T.Group();
    S.add(g);
    const deep = b.drop / UNIT, r = b.plate / UNIT;
    mesh(new T.CylinderGeometry(r, r * 0.84, 0.16, 70), brass, g, 0, -deep - 0.08, 0);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, e = V(Math.cos(a) * r * 0.95, -deep, Math.sin(a) * r * 0.95); const l = mesh(new T.CylinderGeometry(0.018, 0.018, e.length(), 8), brass, g); l.position.copy(e).multiplyScalar(0.5); l.quaternion.setFromUnitVectors(V(0, 1, 0), e.clone().normalize().negate()); }
    return g;
  });
  ticks.unshift((t) => {
    const d = tip(t) * most * b.way;
    arm.rotation.z = -Math.asin(cl(d / beam, -0.6, 0.6));
    pans[0].position.set(-Math.cos(arm.rotation.z) * beam, py + d, 0);
    pans[1].position.set(Math.cos(arm.rotation.z) * beam, py - d, 0);
  });
}
for (const b of D.boxes || []) {
  const s = b.size / UNIT, x = X(b.x), y = Y(b.y);
  const glass = mesh(box(s, s, s * 0.62, 0.16), phys(0xffffff, 0.05, 0, { transparent: true, opacity: 0.16, clearcoat: 1, side: T.DoubleSide, depthWrite: false, envMapIntensity: 1.6 }), S, x, y, 0, false);
  glass.renderOrder = 4;
  mesh(box(s, s, 0.12, 0.05), phys(night ? tone(c.back, 1.2) : c.paper, 0.6), S, x, y, -s * 0.31);
  const bar = shiny(night ? 0xffffff : tone(c.main, 0.8));
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) mesh(new T.CylinderGeometry(0.05, 0.05, s, 12), bar, S, x + dx * s / 2, y, dz * s * 0.31);
  for (const dy of [-1, 1]) { for (const dz of [-1, 1]) mesh(new T.CylinderGeometry(0.05, 0.05, s, 12), bar, S, x, y + dy * s / 2, dz * s * 0.31).rotation.z = Math.PI / 2; for (const dx of [-1, 1]) mesh(new T.CylinderGeometry(0.05, 0.05, s * 0.62, 12), bar, S, x + dx * s / 2, y + dy * s / 2, 0).rotation.x = Math.PI / 2; }
  const balls = new T.InstancedMesh(new T.SphereGeometry(1.3, 32, 24), shiny(b.second ? c.accent : c.water), b.dots.length), o = new T.Object3D();
  balls.castShadow = balls.receiveShadow = true;
  balls.frustumCulled = false;
  S.add(balls);
  ticks.push((t) => {
    b.dots.forEach(([dx, dy, r], i) => {
      const at = b.at + 0.15 + (i * 0.6) / b.dots.length, drop = (1 - ease(t, at, at + 0.5)) * 1.4;
      o.position.set(X(dx) + 0.05 * Math.sin(t * 2.1 + i * 2), Y(dy) + 0.06 * Math.sin(t * 2.6 + i) + drop, s * 0.2 * Math.sin(i * 2.4));
      o.scale.setScalar(Math.max(0.0001, (r / UNIT) * spring(t, at)));
      o.updateMatrix();
      balls.setMatrixAt(i, o.matrix);
    });
    balls.instanceMatrix.needsUpdate = true;
  });
}
if (D.tank) {
  const b = D.tank, w = b.w / UNIT, h = b.h / UNIT, x = X(b.x), foot = Y(b.foot), deep = Math.min(w, 3.4);
  const glass = mesh(box(w + 0.16, h, deep + 0.16, 0.14), phys(0xffffff, 0.04, 0, { transparent: true, opacity: 0.14, clearcoat: 1, depthWrite: false, envMapIntensity: 1.8 }), S, x, foot + h / 2, 0, false);
  glass.renderOrder = 6;
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) mesh(new T.CylinderGeometry(0.05, 0.05, h, 12), shiny(0xffffff), S, x + (dx * (w + 0.1)) / 2, foot + h / 2, (dz * (deep + 0.1)) / 2);
  mesh(box(w + 0.7, 0.22, deep + 0.7, 0.1), shiny(tone(c.main, night ? 0.7 : 0.85)), S, x, foot - 0.11, 0);
  const fill = mesh(new RoundedBoxGeometry(w, 1, deep, 4, 0.03), phys(tone(c.water, night ? 1.5 : 1.02), 0.04, 0, { transparent: true, opacity: night ? 0.82 : 0.68, emissive: col(c.water), emissiveIntensity: night ? 0.35 : 0, clearcoat: 1, envMapIntensity: 1.5, depthWrite: false }), S, x, 0, 0);
  fill.renderOrder = 5;
  const mark = shiny(c.accent);
  for (const [dx, dz, turn] of [[0, deep / 2 + 0.12, 0], [0, -deep / 2 - 0.12, 0], [w / 2 + 0.12, 0, 1], [-w / 2 - 0.12, 0, 1]]) mesh(new T.BoxGeometry(turn ? 0.09 : w + 0.33, 0.09, turn ? deep + 0.33 : 0.09), mark, S, x + dx, foot + b.was / UNIT, dz, false);
  ticks.push((t) => { const k = mix(b.was, b.now, ease(t, b.at, b.at + 1.5)) / UNIT; fill.scale.y = k; fill.position.y = foot + k / 2; });
}
for (const b of D.bars || []) {
  const w = b.w / UNIT, h = b.h / UNIT, foot = Y(b.foot);
  const m = mesh(box(w, 1, Math.min(w, 1.7), 0.12), shiny(b.best ? c.accent : c.main), S, X(b.x), 0, 0);
  const base = m.geometry.attributes.position.array.slice();
  ticks.push((t) => {
    // Only the height grows: the round corners keep their shape.
    const k = Math.max(0.02, h * spring(t, b.at, 7, 5.5));
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, base[i * 3 + 1] + (base[i * 3 + 1] > 0 ? k - 0.5 : 0.5));
    p.needsUpdate = true;
    m.position.y = foot;
    m.visible = t >= b.at;
  });
  if (b.best) m.material.emissive = col(c.accent).multiplyScalar(0.12);
}
for (const a of D.arrows || []) {
  const from = V(X(a.x1), Y(a.y1), 0), to = V(X(a.x2), Y(a.y2), 0), far = to.clone().sub(from);
  const long = far.length(), g = new T.Group(), m = shiny(c.accent);
  g.position.copy(from);
  g.quaternion.setFromUnitVectors(V(0, 1, 0), far.clone().normalize());
  S.add(g);
  const shaft = mesh(new T.CylinderGeometry(0.09, 0.09, 1, 24), m, g), head = mesh(new T.ConeGeometry(0.27, 0.5, 32), m, g);
  ticks.push((t) => { const k = Math.max(0.001, ease(t, a.at - 0.35, a.at + 0.15)); const l = Math.max(0.01, (long - 0.4) * k); shaft.scale.y = l; shaft.position.y = l / 2; head.position.y = l + 0.2; g.visible = k > 0.01; });
}
for (const s of D.steps || []) mesh(new T.CylinderGeometry(s.w / UNIT / 2, s.w / UNIT / 2 + 0.14, 0.3, 80), shiny(tone(c.back, night ? 1.4 : 1.12)), S, X(s.x), Y(s.y) - 0.15, 0);
if (D.number) {
  const n = D.number, high = n.size / UNIT, font = LETTERS[n.font] || LETTERS.Nunito;
  const face = shiny(c.main, { roughness: 0.18 }), dim = shiny(c.accent);
  const made = new Map();
  const letter = (ch) => {
    if (!made.has(ch)) {
      const [wide, d] = font[ch] || [0.3, ''];
      const { paths } = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`);
      const geo = paths.flatMap((p) => SVGLoader.createShapes(p)).map((s) => toCreasedNormals(new T.ExtrudeGeometry(s, { depth: 200, bevelEnabled: true, bevelSize: 14, bevelOffset: -6, bevelThickness: 26, bevelSegments: 5, curveSegments: 12 }), 0.6));
      made.set(ch, { wide, geo });
    }
    return made.get(ch);
  };
  const row = new T.Group();
  S.add(row);
  let shown = '';
  const write = (text) => {
    if (text === shown) return;
    shown = text;
    row.clear();
    let x = 0;
    for (const [i, ch] of [...text].entries()) {
      const { wide, geo } = letter(ch);
      const small = i >= text.length - n.unit.length ? 0.62 : 1;
      const g = new T.Group();
      for (const q of geo) mesh(q, small < 1 ? dim : face, g);
      g.scale.setScalar((small * high) / 1000);
      g.position.set(x, 0, -0.1 * high);
      row.add(g);
      x += wide * small * high + 0.02 * high;
    }
    for (const g of row.children) g.position.x -= x / 2;
  };
  ticks.push((t) => {
    const k = ease(t, n.at, n.at + 1.4);
    write(n.counts ? `${n.sign}${Math.round(n.value * k)}${n.unit}` : `${n.sign}${n.digits}${n.unit}`);
    const pop = Math.max(0.0001, spring(t, n.at));
    row.scale.setScalar(pop);
    row.position.set(0, Y(n.y) - 0.36 * high * pop, 0.3);
    row.rotation.y = 0.16 * Math.sin(t * 0.9 + 0.4);
  });
}

// ---------- people ----------
/** Their files come as scripts beside the page (window.people), because a page on the disk may not read other files. */
const cast = [];
const arrive = (async () => {
  for (const [i, p] of (D.people || []).entries()) {
    const file = Uint8Array.from(atob(window.people[p.who]), (ch) => ch.charCodeAt(0)).buffer;
    const one = await person({ ...p, file, seed: i + 1 + D.again });
    one.group.scale.setScalar(p.size / UNIT);
    one.group.position.set(X(p.x), Y(p.foot), 0);
    S.add(one.group);
    cast.push(one);
  }
})();

// ---------- film ----------
const target = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, samples: 4 });
const comp = new EffectComposer(R, target);
comp.addPass(new RenderPass(S, cam));
comp.addPass(new UnrealBloomPass(new T.Vector2(W, H), night ? 0.22 : 0.08, 0.5, night ? 0.85 : 1));
comp.addPass(new OutputPass());
const [ex, ey] = [eye.x, eye.y];
const from = (D.again % 2 ? 1 : -1) * (wide ? 3.4 : 2.4);
const tweak = { light: 1, camera: 1, ...D.tweak };
R.toneMappingExposure *= tweak.light;
const move = (t) => {
  // The eye moves slowly past the things, comes a little nearer, and comes to rest.
  const k = ease(t, -0.4, seconds * 0.9);
  eye.x = ex + mix(from, -from * 0.35, k) * tweak.camera;
  eye.y = ey + mix(1.1, 0, k) * tweak.camera;
  eye.z = mix(30, 24, k);
  look();
  for (const f of ticks) f(t);
  for (const one of cast) one.at(t);
  for (const [g, x, v] of puffs) g.position.x = x + t * v;
};
window.draw = D.people ? async (t) => { await arrive; move(t); comp.render(); } : (t) => { move(t); comp.render(); };
look();

// ---------- for Blender ----------
/** The same scene as numbers: bodies, materials and where everything stands at a time. `resources/blender/render.py` reads it. */
window.solidParts = (() => {
  const b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const rgb = (k) => [k.r, k.g, k.b];
  const picture = (t) => { const i = t?.image; if (!i) return null; const k = Object.assign(document.createElement('canvas'), { width: i.width || i.naturalWidth, height: i.height || i.naturalHeight }); k.getContext('2d').drawImage(i, 0, 0); return k.toDataURL('image/png').split(',')[1]; };
  const bodies = new Set(), mats = new Set();
  const matOf = (m) => ({
    color: m.color ? rgb(m.color) : [1, 1, 1], basic: Boolean(m.isMeshBasicMaterial), add: m.blending === T.AdditiveBlending, rough: m.roughness ?? 1, metal: m.metalness ?? 0, coat: m.clearcoat ?? 0, coatRough: m.clearcoatRoughness ?? 0,
    glass: m.transmission ?? 0, ior: m.ior ?? 1.5, sheen: m.sheen ?? 0, glow: m.emissive ? rgb(m.emissive).map((x) => x * (m.emissiveIntensity ?? 1)) : [0, 0, 0], flat: Boolean(m.flatShading), fog: m.fog !== false, map: picture(m.map), clear: Boolean(m.transparent),
  });
  const bodyOf = (g, swim) => {
    const p = g.attributes.position, a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i); const z = p.getZ(i);
      if (swim !== null) { const k = cl((0.6 - z) / 2.2); x += Math.sin(swim + z * 1.6) * 0.34 * k * k; }
      a[i * 3] = x; a[i * 3 + 1] = p.getY(i); a[i * 3 + 2] = z;
    }
    const n = g.attributes.normal, u = g.attributes.uv;
    return { at: b64(a), index: g.index ? b64(Uint32Array.from(g.index.array)) : null, normal: n && swim === null ? b64(Float32Array.from(n.array)) : null, uv: u ? b64(Float32Array.from(u.array)) : null };
  };
  return {
    head: () => ({ W, H, night, wide, colours: Object.fromEntries(['sky', 'back', 'ground', 'main', 'accent'].map((k) => [k, rgb(col(c[k]))])), again: rgb(tone(c.sky, night ? 1.6 : 1.05)), mid: rgb(tone(c.back, night ? 1 : 0.9)), low: rgb(tone(c.ground, 0.6)),
      back: S.background?.isTexture ? { map: picture(S.background) } : { color: rgb(S.background) }, exposure: R.toneMappingExposure, env: S.environmentIntensity,
      sun: { at: sun.position.toArray(), color: rgb(sun.color), power: sun.intensity }, rim: { at: rim.position.toArray(), color: rgb(rim.color), power: rim.intensity }, fog: S.fog ? { color: rgb(S.fog.color), near: S.fog.near, far: S.fog.far } : null }),
    at: (t) => {
      move(t);
      S.updateMatrixWorld();
      const out = { eye: [eye.x, eye.y, eye.z], things: [], bodies: {}, mats: {} };
      S.traverseVisible((o) => {
        if (!o.isMesh && !o.isPoints) return;
        const m = o.material, swim = m.userData?.b ? m.userData.b.value : null;
        const body = `${o.geometry.uuid}/${o.geometry.attributes.position.version}${swim === null ? '' : `/${swim}`}`;
        if (!bodies.has(body)) { bodies.add(body); out.bodies[body] = bodyOf(o.geometry, swim); }
        if (!mats.has(m.uuid)) { mats.add(m.uuid); out.mats[m.uuid] = o.isReflector ? { mirror: true } : o.isPoints ? { basic: true, color: [1, 1, 1], points: m.size } : matOf(m); }
        out.things.push({ id: o.uuid, body, mat: m.uuid, see: m.opacity ?? 1, shadow: o.castShadow, m: b64(new Float32Array(o.matrixWorld.elements)), many: o.isInstancedMesh ? b64(o.instanceMatrix.array) : null });
      });
      return out;
    },
    /** From now on the pictures that Blender drew stand where this page drew its own. */
    show: async (folder, rate) => {
      const image = new Image();
      image.style.cssText = R.domElement.style.cssText;
      const name = (t) => `${folder}/f${String(Math.max(0, Math.round(t * rate))).padStart(5, '0')}.jpg`;
      window.draw = async (t) => { image.src = name(t); await image.decode(); };
      await window.draw(0);
      R.domElement.replaceWith(image);
    },
  };
})();
