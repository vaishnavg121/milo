import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

/**
 * People in the style of anime, from VRM files (VRoid). Everything they do comes from the second of the scene alone:
 * breathing, blinking, looking, speaking and what their arms do. Only hair and cloth need the pictures before.
 */
const cl = (x) => Math.min(1, Math.max(0, x));
const ease = (t, a, b) => { const x = cl((t - a) / (b - a)); return x * x * x * (x * (6 * x - 15) + 10); };
const chance = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const FINGERS = ['Index', 'Middle', 'Ring', 'Little'];
/** Angles of the arms for what somebody does, for the left arm (side 1). The other side is the mirror. `w`: seconds since it began. */
const ARM = {
  rest: (w) => ({ upper: [0.06, 0, -1.28 + Math.sin(w * 1.1) * 0.012], lower: [0, -0.28, 0], hand: [0, 0, -0.08], curl: 0.42 }),
  // An open hand before the body, which moves with the words.
  tell: (w) => ({ upper: [0.1, -0.5 + Math.sin(w * 2.1) * 0.06, -1.02 + Math.sin(w * 2.6) * 0.05], lower: [-1.1, -0.95 + Math.sin(w * 3.1 + 1) * 0.16, 1.05 + Math.sin(w * 2.3) * 0.1], hand: [0, 0.1, 0.1 + Math.sin(w * 3.1) * 0.1], curl: 0.2 }),
  // Both hands open, for something large or for everybody.
  open: (w) => ({ upper: [0.15, -0.5 + Math.sin(w * 1.7) * 0.05, -1.12 + Math.sin(w * 2.2) * 0.05], lower: [-1.0, -1.3 + Math.sin(w * 2.4) * 0.1, 1.3 + Math.sin(w * 1.9) * 0.08], hand: [0, 0.1, 0.12 + Math.sin(w * 2.4) * 0.08], curl: 0.14 }),
  heart: (w) => ({ upper: [0.3, -0.5, -1.2], lower: [0, -2.2, 0.02 + Math.sin(w * 1.5) * 0.02], hand: [0, -0.1, 0.05], curl: 0.22 }),
  // One raised finger: now listen.
  one: (w) => ({ upper: [0.05, -0.62, -1.12], lower: [0, -0.55, 2.35 + Math.sin(w * 3.4) * 0.09], hand: [0, 0, Math.sin(w * 3.4 - 0.5) * 0.05], curl: 1.4, index: 0.02 }),
  wave: (w) => ({ upper: [0, -0.4, -0.88], lower: [0, -0.3, 2.3 + Math.sin(w * 8.5) * 0.28], hand: [0, 0, Math.sin(w * 8.5 - 0.7) * 0.22], curl: 0.04 }),
  point: (w) => ({ upper: [0, -0.3, -0.78 + Math.sin(w * 1.7) * 0.015], lower: [0, -0.2, 1.28 + Math.sin(w * 2.1) * 0.03], hand: [0, 0, 0], curl: 1.35, index: 0.03 }),
  cheer: (w) => ({ upper: [0, -0.15, 0.95 + Math.sin(w * 7) * 0.07], lower: [0, -0.1, 0.45], hand: [0, 0, 0], curl: 1.35 }),
  think: () => ({ upper: [0.25, -0.75, -1.0], lower: [0, -2.15, 0.35], hand: [0, -0.1, 0.2], curl: 1.1, index: 0.5 }),
};
/** Which arms do it. `side`: 1 is the person's left, the right of the picture. */
const BOTH = new Set(['cheer', 'open']);
const FACE = { happy: { happy: 0.55 }, calm: { relaxed: 0.45 }, sad: { sad: 0.7 }, angry: { angry: 0.6 }, surprised: { Surprised: 0.8 }, plain: {} };

const loader = new GLTFLoader();
loader.register((p) => new VRMLoaderPlugin(p));

/**
 * `p`: { file (the bytes), face, turn (-1 to 1, where the body points), talks: [[from, to]], does: [{ act, side, at, until }] }.
 * Gives a group whose feet stand at 0 and whose head ends at 1, and a function for each moment.
 */
export async function person(p) {
  const { userData: { vrm } } = await loader.parseAsync(p.file, '');
  VRMUtils.rotateVRM0(vrm);
  VRMUtils.removeUnnecessaryVertices(vrm.scene);
  VRMUtils.combineSkeletons(vrm.scene);
  const flip = vrm.meta?.metaVersion === '0' ? -1 : 1;
  const bone = (n) => vrm.humanoid.getNormalizedBoneNode(n);
  const hips = bone('hips'), foot = hips.position.y;
  const turnTo = (n, x, y, z) => bone(n)?.rotation.set(x * flip, y, z * flip);
  vrm.scene.traverse((o) => { o.frustumCulled = false; if (o.isMesh) o.castShadow = true; });
  const head = new T.Vector3();
  vrm.scene.updateMatrixWorld(true);
  vrm.humanoid.getRawBoneNode('head').getWorldPosition(head);
  // From the bones, because hair and ears say nothing about how tall somebody is.
  const tall = head.y * 1.16;
  const group = new T.Group();
  const inner = new T.Group();
  inner.scale.setScalar(1 / tall);
  inner.add(vrm.scene);
  group.add(inner);

  const faces = vrm.expressionManager;
  const mood = FACE[p.face] || FACE.calm;
  const talking = (t) => Math.max(0, ...(p.talks || []).map(([a, b]) => Math.min(ease(t, a - 0.05, a + 0.06), 1 - ease(t, b - 0.08, b + 0.05))));
  /** Over whole sentences: the head does not stop at every word. */
  const sentences = [];
  for (const [a, b] of p.talks || []) { const s = sentences.at(-1); if (s && a - s[1] < 0.6) s[1] = b; else sentences.push([a, b]); }
  const telling = (t) => Math.max(0, ...sentences.map(([a, b]) => Math.min(ease(t, a - 0.3, a + 0.3), 1 - ease(t, b - 0.2, b + 0.5))));
  /** When the eyes close: every two to five seconds, never in the same step as somebody else's. */
  const blinks = [];
  for (let at = 0.6 + chance(p.seed || 1) * 1.6, n = 1; at < 200; at += 1.9 + chance((p.seed || 1) + n++ * 3.3) * 2.8) blinks.push(at);
  const arm = (side, t) => {
    const s = side === 1 ? 'left' : 'right';
    let now = ARM.rest(t + (p.seed || 0));
    for (const d of p.does || []) {
      if (!ARM[d.act] || (!BOTH.has(d.act) && (d.side || 1) !== side)) continue;
      const k = ease(t, d.at, d.at + 0.45) * (1 - ease(t, d.until - 0.45, d.until));
      if (!k) continue;
      const then = ARM[d.act](t - d.at);
      const mix = (a = 0, b = 0) => a + (b - a) * k;
      now = { upper: now.upper.map((a, i) => mix(a, then.upper[i])), lower: now.lower.map((a, i) => mix(a, then.lower[i])), hand: now.hand.map((a, i) => mix(a, then.hand[i])), curl: mix(now.curl, then.curl), index: mix(now.index ?? now.curl, then.index ?? then.curl) };
    }
    turnTo(`${s}UpperArm`, now.upper[0], now.upper[1] * side, now.upper[2] * side);
    turnTo(`${s}LowerArm`, now.lower[0], now.lower[1] * side, now.lower[2] * side);
    turnTo(`${s}Hand`, now.hand[0], now.hand[1] * side, now.hand[2] * side);
    for (const f of FINGERS) for (const part of ['Proximal', 'Intermediate', 'Distal']) turnTo(`${s}${f}${part}`, 0, 0, -side * (f === 'Index' ? now.index ?? now.curl : now.curl) * (part === 'Distal' ? 0.6 : 1));
    turnTo(`${s}ThumbProximal`, 0, side * -0.25 * cl(now.curl), 0);
  };
  const pose = (t) => {
    const says = telling(t), mouth = talking(t);
    const breath = Math.sin(t * 1.55 + (p.seed || 0));
    // The weight goes from one leg to the other every few seconds.
    const sway = Math.max(-1, Math.min(1, Math.sin(t * 0.85 + (p.seed || 0) * 2) * 1.8));
    const up = (p.does || []).filter((d) => d.act === 'cheer').reduce((n, d) => n + ease(t, d.at, d.at + 0.3) * (1 - ease(t, d.until - 0.3, d.until)) * Math.abs(Math.sin((t - d.at) * 5)) * 0.07, 0);
    hips.position.y = foot + up;
    hips.position.x = sway * 0.024;
    turnTo('hips', 0, (p.turn || 0) * 0.5, sway * 0.03);
    turnTo('spine', 0.015 + breath * 0.008, 0, -sway * 0.045);
    turnTo('chest', breath * 0.014, (p.turn || 0) * 0.12, 0);
    turnTo('neck', 0.02, -(p.turn || 0) * 0.25, 0);
    turnTo('head', says * Math.sin(t * 3.7) * 0.045 - breath * 0.006, -(p.turn || 0) * 0.25 + Math.sin(t * 0.9 + (p.seed || 0)) * 0.05 * (1 - says * 0.4), sway * 0.03 + says * Math.sin(t * 2.3) * 0.035);
    arm(1, t);
    arm(-1, t);
    for (const s of [1, -1]) turnTo(`${s === 1 ? 'left' : 'right'}UpperLeg`, 0, 0, s * 0.035 - sway * 0.058);
    for (const [name, v] of Object.entries(mood)) faces.setValue(name, v * (1 - mouth * 0.35));
    const near = blinks.find((b) => t > b - 0.1 && t < b + 0.16);
    faces.setValue('blink', near === undefined ? 0 : (t < near ? ease(t, near - 0.08, near) : 1 - ease(t, near + 0.03, near + 0.14)) * (p.face === 'happy' ? 0.8 : 1));
    // About seven sounds in a second, each with a shape of its own, one flowing into the next.
    const beat = t * 7.2, n = Math.floor(beat), into = ease(beat - n, 0, 0.7);
    const shape = (k) => ({ v: ['aa', 'ih', 'oh', 'ee', 'ou'][Math.floor(chance(k) * 5)], open: 0.18 + chance(k + 0.5) * 0.62 });
    const a = shape(n - 1), b = shape(n);
    for (const v of ['aa', 'ih', 'oh', 'ee', 'ou']) faces.setValue(v, mouth * ((a.v === v ? a.open * (1 - into) : 0) + (b.v === v ? b.open * into : 0)));
  };
  let last = null;
  /** Hair and cloth reckon in metres, so they move before the person gets the size of the picture. */
  const update = (step) => {
    vrm.scene.removeFromParent();
    vrm.scene.updateMatrixWorld(true);
    vrm.update(step);
    inner.add(vrm.scene);
  };
  const at = (t) => {
    const step = last === null ? -1 : t - last;
    if (step < 0 || step > 0.25) {
      // Seen out of its order: hair and cloth settle first.
      pose(Math.max(0, t - 0.5));
      update(0);
      vrm.springBoneManager?.reset();
      for (let k = 15; k > 0; k--) { pose(Math.max(0, t - k / 30)); update(1 / 30); }
      pose(t);
      update(1 / 60);
    } else {
      pose(t);
      update(step);
    }
    last = t;
  };
  return { group, at, head: (head.y / tall) };
}
