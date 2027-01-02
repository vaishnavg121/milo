import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE } from './noise.js';

const deg = Math.PI / 180;
const num = (x, or) => (Number.isFinite(x) ? x : or);
const three = (x, or = [0, 0, 0]) => (Array.isArray(x) ? [0, 1, 2].map((i) => num(x[i], or[i])) : Number.isFinite(x) ? [x, x, x] : or);

/** One width, even where somebody wrote several numbers. */
const wide = (x, or) => (Array.isArray(x) ? Math.max(...x.filter(Number.isFinite), 0) || or : num(x, or));

/** What a part can be. Sizes are free: the whole object is fitted to the room afterwards. */
const GEOMETRY = {
  box: ({ size, round }) => { const [w, h, d] = three(size, [1, 1, 1]); return new RoundedBoxGeometry(w, h, d, 5, Math.min(num(round, 0.06), w / 2.01, h / 2.01, d / 2.01)); },
  ball: ({ size, squash }) => { const g = new T.SphereGeometry(wide(size, 1) / 2, 64, 44); return squash ? g.scale(1, squash, 1) : g; },
  cylinder: ({ size, top, hollow }) => {
    const [w, h] = three(size, [1, 1, 1]), r = w / 2, t = num(top, w) / 2, e = Math.min(0.04 * w, h / 4);
    if (hollow) { const i = Math.max(0.01, 1 - num(hollow, 0.08)); return lathe([[0, 0], [r - e, 0], [r, e], [t, h], [t * i, h], [r * i, h * 0.06], [0, h * 0.06]]).translate(0, -h / 2, 0); }
    return lathe([[0, 0], [r - e, 0], [r, e], [t, h - e], [t - e, h], [0, h]]).translate(0, -h / 2, 0);
  },
  cone: ({ size }) => { const [w, h] = three(size, [1, 1, 1]); return new T.ConeGeometry(w / 2, h, 64); },
  ring: ({ size, thick }) => new T.TorusGeometry(wide(size, 1) / 2, num(thick, 0.08), 28, 110),
  /** Turned like on a potter's wheel: [distance from the middle, height] from the bottom up. */
  turned: ({ profile, smooth }) => {
    const all = (Array.isArray(profile) ? profile : [[0.5, 0], [0.5, 1]]).map(([x, y]) => [Math.max(0, x), y]);
    if (smooth === false || all.length < 3) return lathe(all);
    return lathe(new T.SplineCurve(all.map(([x, y]) => new T.Vector2(x, y))).getPoints(all.length * 12).map((p) => [Math.max(0, p.x), p.y]));
  },
  tube: ({ path, thick, closed }) => new T.TubeGeometry(new T.CatmullRomCurve3((path || [[0, 0, 0], [0, 1, 0]]).map((p) => new T.Vector3(...three(p))), Boolean(closed)), 160, num(thick, 0.05), 18, Boolean(closed)),
  /** A drawn outline with a thickness: the "d" of an SVG path. */
  plate: ({ outline, size, thick }) => {
    const { paths } = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${String(outline || 'M0 0H10V10H0Z').replace(/["<>&]/g, '')}"/></svg>`);
    const shapes = paths.flatMap((p) => p.toShapes());
    const flat = new T.Box2().setFromPoints(shapes.flatMap((s) => s.getPoints(8)));
    const k = wide(size, 1) / Math.max(flat.max.x - flat.min.x, flat.max.y - flat.min.y, 1e-6), d = num(thick, 0.1), edge = Math.min(d * 0.25, 0.02);
    const g = new T.ExtrudeGeometry(shapes, { depth: (d - 2 * edge) / k, bevelEnabled: true, bevelThickness: edge / k, bevelSize: edge / k, bevelSegments: 4, curveSegments: 20 });
    return toCreasedNormals(g.center().scale(k, -k, -k), 0.6);
  },
};
const lathe = (pts) => toCreasedNormals(new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), 96), 0.5);

const GRAIN = { matte: 1, paper: 2, wood: 3, fabric: 4, stone: 5 };
const FINISH = {
  matte: { roughness: 0.9 }, satin: { roughness: 0.45, clearcoat: 0.15, clearcoatRoughness: 0.5 }, gloss: { roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06 },
  metal: { roughness: 0.28, metalness: 1 }, glass: { roughness: 0.05, transmission: 1, thickness: 0.35, ior: 1.45 }, paper: { roughness: 0.95 },
  wood: { roughness: 0.62 }, fabric: { roughness: 1, sheen: 0.6, sheenRoughness: 0.6 }, stone: { roughness: 0.85 }, glow: { roughness: 0.6 },
};
export function material(part, accent) {
  const finish = FINISH[part.finish] ? part.finish : 'satin', color = new T.Color(part.color || accent);
  const m = new T.MeshPhysicalMaterial({ color, side: finish === 'paper' ? T.DoubleSide : T.FrontSide, ...FINISH[finish] });
  if (finish === 'glow') { m.emissive = color.clone().multiply(color.clone().lerp(new T.Color('#fff'), 0.25)); m.userData.glow = 1.7; m.color.multiplyScalar(0.5); }
  if (finish === 'fabric') m.sheenColor = color.clone().offsetHSL(0, 0, 0.2);
  /* A lit shade is brightest where one looks straight through it, and darker towards its edge. */
  if (finish === 'glow') {
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'float f_ = abs(dot(normalize(normal), normalize(vViewPosition))); totalEmissiveRadiance *= mix(vec3(.3, .2, .14), vec3(1.05), pow(f_, 1.4));'); };
    m.customProgramCacheKey = () => 'glow';
  }
  if (finish === 'paper' || finish === 'fabric') m.userData.shade = true;
  const grain = GRAIN[finish];
  if (grain) {
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = position;');
      const body = {
        1: 'diffuseColor.rgb *= .95 + .1 * n3(vOwn * 9.);',
        2: 'diffuseColor.rgb *= .93 + .07 * n3(vOwn * vec3(60., 9., 60.)) + .05 * n3(vOwn * 30.);',
        3: 'float r_ = length(vOwn.xz * vec2(1., 2.4)) * 9. + n3(vOwn * vec3(1.5, .5, 1.5)) * 5.; float g_ = smoothstep(.2, .9, fract(r_)) * .6 + n3(vOwn * vec3(50., 3., 50.)) * .4; diffuseColor.rgb *= mix(.72, 1.08, g_);',
        4: 'vec2 w_ = sin(vec2(vOwn.x + vOwn.z, vOwn.y) * 190.); diffuseColor.rgb *= .88 + .1 * w_.x * w_.y + .08 * n3(vOwn * 12.);',
        5: 'float s_ = n3(vOwn * 5.) * .5 + n3(vOwn * 21.) * .3 + n3(vOwn * 90.) * .2; diffuseColor.rgb *= .78 + .4 * s_;',
      }[grain];
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOwn;\n${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>\n${body}`);
    };
    m.customProgramCacheKey = () => `grain${grain}`;
  }
  return m;
}

/** A seat lies flat, also when its maker thought of it as drawn on paper. */
function lying(part, g) {
  if (!/(^|[\W_])(seat|cushion|platform|table-?top)$/i.test(part.name || '') || Math.abs(three(part.tilt)[0]) > 40) return g;
  g.computeBoundingBox();
  const s = g.boundingBox.getSize(new T.Vector3());
  return ['box', 'plate'].includes(part.shape) && s.y > 2.5 * s.z && s.x > 2.5 * s.z ? g.rotateX(-Math.PI / 2) : g;
}

/** Sea, sky and mist come from the place. Built once more as parts, they would bury the object that the scene is fitted to. */
const AROUND = /(^|[\W_])(sea|ocean|water|waves?|sky|horizon|mist|fog|haze|ground|floor|wall|backdrop|background|moon[\W_]?(path|light)|tide[\W_]?line)([\W_]|$)/i;
const reach = (p) => Math.max(...[p.size, ...(p.path || [])].flat(2).map(Number).filter(Number.isFinite).map(Math.abs), 0);
export function withoutPlace(parts, place) {
  if (!Array.isArray(parts) || place === 'air') return parts;
  const own = parts.filter((p) => !AROUND.test(p?.name || '')), most = Math.max(0, ...own.map(reach));
  return own.length ? parts.filter((p) => own.includes(p) || reach(p) < most * 0.9) : parts;
}

/** Names of parts that touch nothing: a lamp a hand above its post looks broken. */
export function floating(list, size) {
  const gap = Math.max(size.x, size.y, size.z) * 0.06, boxes = list.map((i) => new T.Box3().setFromObject(i.mesh).expandByScalar(gap / 2)), group = boxes.map((_, i) => i);
  const top = (i) => (group[i] === i ? i : (group[i] = top(group[i])));
  for (let i = 0; i < boxes.length; i++) for (let j = 0; j < i; j++) if (top(i) !== top(j) && boxes[i].intersectsBox(boxes[j])) group[top(i)] = top(j);
  const count = new Map(); for (let i = 0; i < boxes.length; i++) count.set(top(i), (count.get(top(i)) || 0) + 1);
  const main = [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
  return [...new Set(list.filter((i, n) => top(n) !== main && i.part.name && !i.part.float).map((i) => i.part.name))];
}

/** An object out of parts. `opened(k)` takes it apart, `glow(k)` lights what glows. It stands on y = 0 and is `tall` high at most. */
export function build(parts, accent, tall = 3) {
  const all = new T.Group(), inner = new T.Group(), list = [], named = new Map();
  all.add(inner);
  for (const part of (parts || []).slice(0, 80)) {
    const geometry = lying(part, (GEOMETRY[part.shape] || GEOMETRY.box)(part)), m = material(part, accent);
    const n = Math.min(60, Math.max(1, Math.round(part.repeat?.count || 1)));
    for (let i = 0; i < n; i++) for (const side of part.both ? [1, -1] : [1]) {
      const mesh = new T.Mesh(geometry, m), hold = new T.Group();
      mesh.castShadow = part.finish !== 'glass' && part.finish !== 'glow'; mesh.receiveShadow = part.finish !== 'glow';
      mesh.position.set(...three(part.at)); mesh.rotation.set(...three(part.tilt).map((a) => a * deg));
      if (part.repeat?.around !== undefined) { mesh.position.x += num(part.repeat.around, 1); hold.rotation.y = (i / n) * Math.PI * 2; }
      else if (part.repeat) mesh.position.add(new T.Vector3(...three(part.repeat.step, [1, 0, 0])).multiplyScalar(i));
      const whole = new T.Group(); whole.scale.x = side;
      hold.add(mesh); whole.add(hold); inner.add(whole);
      const item = { mesh, part, home: mesh.position.clone(), away: new T.Vector3(...three(part.apart)).multiplyScalar(part.repeat?.around === undefined && part.repeat ? (i + 1) / n : 1), spin: num(part.spin, 0) };
      list.push(item);
      if (part.name) named.set(part.name, [...(named.get(part.name) || []), item]);
    }
  }
  /* A paper or fabric shade lights up with the lamp inside it. */
  const lamp = list.find((i) => i.mesh.material.userData.glow);
  if (lamp) for (const { mesh: { material: m } } of list) if (m.userData.shade && !m.userData.glow) { m.emissive.copy(lamp.mesh.material.emissive).multiply(m.color); m.userData.glow = 0.75; }
  const box = new T.Box3().setFromObject(inner), size = box.getSize(new T.Vector3()), mid = box.getCenter(new T.Vector3());
  const k = Math.min(tall / (size.y || 1), (tall * 1.5) / (Math.max(size.x, size.z) || 1));
  const loose = list.length > 3 && list.length < 400 ? floating(list, size) : [];
  if (loose.length) console.error(`site3d: ${loose.slice(0, 6).map((n) => `"${n}"`).join(', ')} ${loose.length > 1 ? 'float' : 'floats'} beside the rest of the object and ${loose.length > 1 ? 'touch' : 'touches'} nothing. "at" is the middle of a part, so a post of height 2 that stands on the floor is at y 1 and ends at y 2, where the next part begins. Only what really floats gets float: true.`);
  inner.position.set(-mid.x * k, -box.min.y * k, -mid.z * k); inner.scale.setScalar(k);
  const height = size.y * k, reach = Math.hypot(size.x, size.z) * k * 0.5;
  return {
    all, list, named, height, reach,
    opened(open) { for (const { mesh, home, away } of list) mesh.position.copy(home).addScaledVector(away, open); },
    glow(k2) { for (const { mesh } of list) if (mesh.material.userData.glow) mesh.material.emissiveIntensity = mesh.material.userData.glow * k2; },
    spin(dt) { let any = false; for (const i of list) if (i.spin) { i.mesh.rotateY(i.spin * dt * 0.105); any = true; } return any; },
  };
}
