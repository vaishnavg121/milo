import type { Shape } from './shape';
import { SIZE } from './shape';

/**
 * Painted pictures that move the way anime is made: few pictures, moved with care. Nothing of a picture is drawn again. The
 * camera goes through it by its depth, hair and cloth swing around the place where they are fastened, clouds and water drift,
 * and weather falls in front of it. A fight is many pictures, each short, with the moment of the hit in black and white.
 */
export const CAMERAS = ['in', 'out', 'left', 'right', 'up', 'down', 'still', 'push'] as const;
export const WEATHERS = ['none', 'rain', 'snow', 'petals', 'leaves', 'embers', 'dust', 'stars'] as const;
/** `dash`: somebody rushes. `slash`: a blade goes through. `impact`: something is hit. */
export const HITS = ['none', 'dash', 'slash', 'impact'] as const;
export type Sway = { /** Left, top, width and height, as parts of the picture. */ box: [number, number, number, number]; fast: 'top' | 'left' | 'right' | 'bottom'; much?: number };
export type Painted = {
  image: string;
  /** How near everything is, white is nearest. */
  near: string | null;
  width: number;
  height: number;
  /** When it begins, in seconds. It stays until the next one. */
  from: number;
  camera: (typeof CAMERAS)[number];
  /** The point of the picture that the camera looks at. */
  to?: [number, number];
  /** Where the sky ends, when its clouds may drift. */
  sky?: number;
  /** Where water begins and ends. */
  water?: [number, number];
  sway?: Sway[];
  weather?: (typeof WEATHERS)[number];
  /** Small lights that flicker. */
  lights?: boolean;
  hit?: (typeof HITS)[number];
  /** Which way the blow goes, in degrees: 0 is to the right, 90 is down. */
  way?: number;
};
/** More flashes than this in one second can hurt people who cannot bear them. */
export const MOST_FLASHES = 3;

const MOST_SWAYS = 5;
const SHADER = `precision highp float;
uniform sampler2D photo, near; uniform vec2 see, mid, eye, smear, water; uniform float zoom, deep, t, slow, sky, lights, tone, seed;
uniform vec4 box[${MOST_SWAYS}]; uniform vec4 how[${MOST_SWAYS}]; varying vec2 at;
float high(vec2 p) { return texture2D(near, p).r; }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
vec2 moved(vec2 q) {
  float h = high(q);
  vec2 go = vec2(0.);
  for (int i = 0; i < ${MOST_SWAYS}; i++) {
    vec4 b = box[i], w = how[i];
    if (b.z <= 0.) continue;
    vec2 u = (q - b.xy) / b.zw;
    if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) continue;
    // 0: fastened at the top, 1: bottom, 2: left, 3: right.
    float away = w.x < .5 ? u.y : w.x < 1.5 ? 1. - u.y : w.x < 2.5 ? u.x : 1. - u.x;
    vec2 e = smoothstep(vec2(0.), vec2(.22), u) * smoothstep(vec2(0.), vec2(.22), 1. - u);
    float m = e.x * e.y * smoothstep(w.z - .16, w.z, h);
    float a = pow(away, 1.25) * w.y * m, s = float(i) * 1.7;
    float one = sin(slow * 2.3 - away * 3.2 + s) + .42 * sin(slow * 4.1 - away * 5.5 + s * 2.) + .25 * sin(slow * .7 + s);
    go += w.x < 1.5 ? vec2(one, .18 * one * one) * a : vec2(.25 * one, one) * a;
  }
  if (sky > 0. && q.y < sky) {
    float m = smoothstep(.16, .05, h) * smoothstep(sky, sky - .12, q.y) * smoothstep(0., .03, q.x) * smoothstep(1., .97, q.x);
    go += (vec2(.0035 * t, 0.) + vec2(sin(q.y * 11. + t * .45), cos(q.x * 9. + t * .38)) * .0028) * m;
  }
  if (water.y > water.x) {
    float d = clamp((q.y - water.x) / (water.y - water.x), 0., 1.);
    float m = step(water.x, q.y) * step(q.y, water.y) * smoothstep(0., .12, d) * smoothstep(1., .85, d) * smoothstep(.5, .32, h);
    go += vec2(sin(q.y * mix(420., 170., d) + t * 2.6) * .0006 * (1. + d), 0.) * m;
  }
  return q + go;
}
vec3 seen(vec2 p) {
  vec2 way = eye * deep * see + (at - .5) * see * deep * (zoom - 1.) * .32;
  const float N = 48.;
  float h = 1.; vec2 q = p - way * (h - .4);
  float was = h - high(q);
  for (float i = 1.; i <= N; i++) {
    h = 1. - i / N;
    vec2 r = p - way * (h - .4);
    float now = h - high(r);
    if (now <= 0.) { q = mix(q, r, was / (was - now + 1e-5)); break; }
    q = r; was = now;
  }
  q = moved(q);
  vec3 c = texture2D(photo, clamp(q, .002, .998)).rgb;
  float l = dot(c, vec3(.299, .587, .114));
  // A lamp is small: brighter than what is around it. A bright cloud is not.
  if (lights > 0. || water.y > water.x) {
    vec3 a = (texture2D(photo, q + vec2(.016, 0.)).rgb + texture2D(photo, q - vec2(.016, 0.)).rgb + texture2D(photo, q + vec2(0., .009)).rgb + texture2D(photo, q - vec2(0., .009)).rgb) / 4.;
    float more = smoothstep(.1, .32, l - dot(a, vec3(.299, .587, .114)));
    if (q.y > sky) c *= 1. + lights * more * smoothstep(.02, .2, c.r - c.b) * .3 * sin(t * 4. + sin(q.x * 61.) * 9. + sin(q.y * 47.) * 7.);
    if (q.y > water.x && q.y < water.y) c += more * .16 * sin(t * 3. + sin(q.x * 70.) * 5. + q.y * 260.);
  }
  return c;
}
void main() {
  vec2 p = mid + (at - .5) * see / zoom;
  vec3 c = vec3(0.);
  if (abs(smear.x) + abs(smear.y) > 0.) { float j = hash(gl_FragCoord.xy); for (float i = 0.; i < 14.; i++) c += seen(p + smear * ((i + j) / 14. - .5)) / 14.; } else c = seen(p);
  float l = dot(c, vec3(.299, .587, .114));
  if (tone > .5) { float k = smoothstep(.34, .4, l); c = vec3(tone > 1.5 ? 1. - k : k); }
  c += (hash(gl_FragCoord.xy + floor(slow * 12.)) - .5) * .022;
  vec2 v = at - .5;
  c *= 1. - dot(v, v) * .28;
  gl_FragColor = vec4(c, 1.);
}`;

/** Runs in the page: everything depends on the second alone. */
const DRAW = `(d, shader) => {
  const back = document.getElementById('painted'), W = back.width, H = back.height, tall = H > W;
  const g = back.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
  if (!g) throw Error('WebGL is missing.');
  const o = document.getElementById('over').getContext('2d');
  const program = g.createProgram();
  for (const [kind, text] of [[g.VERTEX_SHADER, 'attribute vec2 a; varying vec2 at; void main() { at = vec2(a.x, 1. - a.y); gl_Position = vec4(a * 2. - 1., 0, 1); }'], [g.FRAGMENT_SHADER, shader]]) {
    const s = g.createShader(kind);
    g.shaderSource(s, text);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw Error(String(g.getShaderInfoLog(s)));
    g.attachShader(program, s);
  }
  g.linkProgram(program);
  g.useProgram(program);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(g.getAttribLocation(program, 'a'), 2, g.FLOAT, false, 0, 0);
  const at = (name) => g.getUniformLocation(program, name);
  g.uniform1i(at('photo'), 0);
  g.uniform1i(at('near'), 1);
  const picture = async (from) => { const i = new Image(); i.src = from; await i.decode(); return i; };
  const texture = (i) => {
    const t = g.createTexture();
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, t);
    if (i) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, i);
    else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([102, 102, 102, 255]));
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
    return t;
  };
  /** How near the thing in a box is: only what is as near as that swings, and the wall behind it stays. */
  const nearIn = (i, [x, y, w, h]) => {
    const c = document.createElement('canvas');
    c.width = c.height = 24;
    const p = c.getContext('2d', { willReadFrequently: true });
    p.drawImage(i, x * i.width, y * i.height, w * i.width, h * i.height, 0, 0, 24, 24);
    const all = [...p.getImageData(0, 0, 24, 24).data].filter((_, n) => n % 4 === 0).sort((a, b) => a - b);
    return (all[Math.floor(all.length * 0.8)] / 255) * 0.86;
  };
  /** Near things keep a seam of what is right behind them, so that their edges stay whole when the camera steps aside. */
  const seamed = (i) => {
    const w = i.width, h = i.height, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const p = c.getContext('2d', { willReadFrequently: true });
    p.drawImage(i, 0, 0);
    const d = p.getImageData(0, 0, w, h), a = new Uint8Array(w * h), b = new Uint8Array(w * h), R = 9;
    for (let n = 0; n < a.length; n++) a[n] = d.data[n * 4];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, x - R); k <= Math.min(w - 1, x + R); k++) m = Math.max(m, a[y * w + k]); b[y * w + x] = m; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, y - R); k <= Math.min(h - 1, y + R); k++) m = Math.max(m, b[k * w + x]); d.data[(y * w + x) * 4] = m; }
    p.putImageData(d, 0, 0);
    const e = document.createElement('canvas');
    e.width = w; e.height = h;
    const q = e.getContext('2d');
    q.filter = 'blur(5px)';
    q.drawImage(c, 0, 0);
    return e;
  };
  const there = Promise.all(d.shots.map(async (s) => {
    const [photo, near] = await Promise.all([picture(s.image), s.near ? picture(s.near) : null]);
    s.photoOn = texture(photo);
    s.nearOn = texture(near && seamed(near));
    s.deep = near ? 1 : 0;
    s.fronts = (s.sway || []).map((w) => (near ? nearIn(near, w.box) : 0));
  }));
  const some = (n, k) => { const x = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3, soft = (x) => x * x * (3 - 2 * x);
  const u = (tall ? W : H) / 1080;

  const weather = (kind, t) => {
    const many = { rain: 150, snow: 130, petals: 26, leaves: 18, embers: 46, dust: 46, stars: 70 }[kind];
    if (!many) return;
    for (let n = 0; n < many; n++) {
      // Three distances: what is near is larger, faster and softer.
      const z = [0.45, 0.75, 1.5][n % 3 === 0 && n % 4 === 0 ? 2 : n % 2], a = some(n, 1), b = some(n, 2), c = some(n, 3);
      const turn = (x, all) => ((x % all) + all) % all;
      if (kind === 'rain') {
        const long = 46 * z * u + 26 * u, x = turn(a * W * 1.2 - t * 260 * z * u, W * 1.2) - W * 0.1, y = turn(b * (H + 300) + t * 2300 * z * u, H + 300) - 200;
        o.strokeStyle = 'rgba(214,228,246,' + (0.12 + 0.2 * c) * (z > 1 ? 0.6 : 1) + ')';
        o.lineWidth = (z > 1 ? 3.4 : 1.7) * u;
        o.beginPath(); o.moveTo(x, y); o.lineTo(x - long * 0.113, y + long); o.stroke();
        continue;
      }
      const falls = { snow: 130, petals: 150, leaves: 190, embers: -210, dust: -16, stars: 0 }[kind], over = { snow: -40, petals: -170, leaves: -260, embers: 60, dust: 12, stars: 0 }[kind];
      const x = turn(a * W * 1.2 + t * over * z * u + Math.sin(t * (0.7 + b) + c * 6.3) * 34 * u * z, W * 1.2) - W * 0.1;
      const y = kind === 'stars' ? b * H * 0.45 : turn(b * (H + 160) + t * falls * z * u, H + 160) - 80;
      const blink = 0.55 + 0.45 * Math.sin(t * (1.5 + 3 * c) + a * 6.3);
      if (kind === 'petals' || kind === 'leaves') {
        const s = (kind === 'leaves' ? 22 : 15) * z * u * (0.75 + 0.5 * c);
        o.save();
        o.translate(x, y);
        o.rotate(t * (1 + b) + a * 6.3);
        o.scale(1, 0.25 + 0.75 * Math.abs(Math.sin(t * (1.6 + c) + b * 6)));
        o.globalAlpha = z > 1 ? 0.7 : 0.95;
        o.fillStyle = kind === 'leaves' ? ['#d9742b', '#e8a33b', '#b94a2a'][n % 3] : ['#ffd3dc', '#ffbccb', '#ffe6ea'][n % 3];
        o.beginPath(); o.moveTo(-s, 0); o.quadraticCurveTo(0, -s * 0.85, s, -s * 0.12); o.lineTo(s * 0.72, 0); o.lineTo(s, s * 0.14); o.quadraticCurveTo(0, s * 0.85, -s, 0); o.fill();
        o.restore();
        continue;
      }
      const r = { snow: 4.6, embers: 3.4, dust: 2.6, stars: 1.8 }[kind] * z * u * (0.6 + 0.8 * c);
      const colour = { snow: '244,249,255', embers: n % 3 ? '255,150,62' : '255,214,130', dust: '255,241,206', stars: '255,255,255' }[kind];
      o.fillStyle = 'rgba(' + colour + ',' + (kind === 'snow' ? (z > 1 ? 0.55 : 0.9) : 0.85 * blink) + ')';
      o.beginPath(); o.arc(x, y, r, 0, 7); o.fill();
      if (kind === 'embers') { o.fillStyle = 'rgba(' + colour + ',' + 0.16 * blink + ')'; o.beginPath(); o.arc(x, y, r * 3.4, 0, 7); o.fill(); }
    }
  };
  /** Lines that race past, along the blow or out of the middle. */
  const rush = (frame, strong, way, from) => {
    o.fillStyle = 'rgba(255,255,255,' + 0.85 * strong + ')';
    for (let n = 0; n < 42; n++) {
      const a = some(n + frame * 50, 5), b = some(n + frame * 50, 6), c = some(n + frame * 50, 7);
      o.save();
      if (from) {
        o.translate(from[0] * W, from[1] * H);
        o.rotate((n / 42 + a * 0.02) * 6.2832);
        const r = Math.hypot(W, H) * (0.34 + 0.2 * b), thick = (3 + 13 * c) * u;
        o.beginPath(); o.moveTo(r, 0); o.lineTo(Math.hypot(W, H), -thick); o.lineTo(Math.hypot(W, H), thick); o.fill();
      } else {
        o.translate(W / 2, H / 2);
        o.rotate(way);
        const y = (a - 0.5) * Math.hypot(W, H), long = (300 + 1300 * b) * u, x = (c - 0.5) * W * 2;
        if (Math.abs(y) < H * 0.13) { o.restore(); continue; }
        o.beginPath(); o.moveTo(x - long / 2, y); o.lineTo(x + long / 2, y - 3.2 * u * (0.5 + c)); o.lineTo(x + long / 2, y + 3.2 * u * (0.5 + c)); o.fill();
      }
      o.restore();
    }
  };
  /** The way of the blade: thin at both ends, there for a few pictures. */
  const cut = (x, way, [cx, cy]) => {
    const far = Math.hypot(W, H) * 0.62, head = ease(x * 2.2), tail = ease(x * 2.2 - 0.8), thick = 60 * u * (1 - x);
    if (thick < 1) return;
    o.save();
    o.translate(cx * W, cy * H);
    o.rotate(way);
    const a = -far + 2 * far * tail, b = -far + 2 * far * head, m = (a + b) / 2;
    for (const [k, colour] of [[1.9, 'rgba(120,190,255,.38)'], [1, '#ffffff']]) {
      o.fillStyle = colour;
      o.beginPath(); o.moveTo(a, 0); o.quadraticCurveTo(m, -thick * k - 120 * u, b, 0); o.quadraticCurveTo(m, thick * k * 0.35 - 120 * u, a, 0); o.fill();
    }
    o.restore();
  };

  window.draw = async (time) => {
    await there;
    const last = d.shots.length - 1, i = Math.max(0, d.shots.findLastIndex((s) => time >= s.from - 1e-4)), s = d.shots[i];
    const t = time - s.from, long = (i < last ? d.shots[i + 1].from : d.seconds) - s.from, x = Math.min(1, Math.max(0, t / Math.max(0.1, long)));
    const picture = Math.round(t * 24), slow = Math.floor(time * 12) / 12, way = ((s.way ?? 20) * Math.PI) / 180, hit = s.hit || 'none', to = s.to || [0.5, 0.45];
    const wide = s.width / s.height, screen = W / H;
    // A little of the edge is kept back, so that moving never shows the end of the picture.
    const see = (wide > screen ? [screen / wide, 1] : [1, wide / screen]).map((n) => n * 0.95);
    const quick = hit !== 'none' || s.camera === 'push', k = quick ? ease(t / Math.min(long, 0.55)) * 0.86 + x * 0.14 : soft(x) * 0.35 + x * 0.65;
    const near = { in: [1.02, 1.2], out: [1.22, 1.03], push: [1, 1.42] }[s.camera] || (hit === 'impact' ? [1.34, 1.1] : [1.1, 1.13]), zoom = near[0] + (near[1] - near[0]) * k;
    const along = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] }[s.camera] || [0, 0], go = k - 0.5;
    const free = [1 - see[0] / zoom, 1 - see[1] / zoom], held = (v, n) => Math.min(1 - see[n] / zoom / 2, Math.max(see[n] / zoom / 2, v));
    const shakes = hit === 'impact' ? 1 : hit === 'slash' ? 0.7 : hit === 'dash' ? 0.3 : 0, left = shakes * Math.exp(-t * 7) * 0.05;
    const mid = [0, 1].map((n) => held(0.5 + (to[n] - 0.5) * (zoom - 1) * 2.2 + along[n] * go * Math.min(free[n], 0.5) * 0.9 + (some(picture, n + 11) - 0.5) * left, n));
    g.viewport(0, 0, W, H);
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, s.photoOn);
    g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, s.nearOn);
    const two = (n, a, b) => g.uniform2f(at(n), a, b), one = (n, a) => g.uniform1f(at(n), a);
    two('see', ...see); two('mid', ...mid);
    const side = i % 2 ? -1 : 1;
    two('eye', along[0] ? -along[0] * go * 0.035 : go * 0.018 * side, along[1] ? -along[1] * go * 0.02 : go * 0.006);
    // The hit itself: two pictures in black and white, and one the other way round.
    const tone = s.flash && hit === 'impact' ? [1, 1, 2][picture] || 0 : 0;
    const fast = hit === 'none' || tone ? 0 : Math.max(0, 1 - picture / (hit === 'dash' ? 5 : 3)) * (hit === 'dash' ? 0.085 : 0.06);
    two('smear', Math.cos(way) * fast, (Math.sin(way) * fast * W) / H);
    two('water', ...(s.water || [0, 0]));
    one('zoom', zoom); one('deep', s.deep); one('t', time); one('slow', slow); one('sky', s.sky || 0); one('lights', s.lights ? 1 : 0); one('seed', 1);
    one('tone', tone);
    const boxes = new Float32Array(${MOST_SWAYS * 4}), hows = new Float32Array(${MOST_SWAYS * 4});
    (s.sway || []).slice(0, ${MOST_SWAYS}).forEach((w, n) => {
      boxes.set(w.box, n * 4);
      hows.set([{ top: 0, bottom: 1, left: 2, right: 3 }[w.fast], 0.022 * (w.much ?? 1), s.fronts[n], 0], n * 4);
    });
    g.uniform4fv(at('box'), boxes);
    g.uniform4fv(at('how'), hows);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    o.clearRect(0, 0, W, H);
    weather(s.weather, time);
    if (hit === 'dash') rush(picture >> 1, Math.max(0, 1 - t * 1.6), way, null);
    if (hit === 'impact' && t < 0.34) rush(picture >> 1, 1 - t * 2.4, 0, to);
    if (hit === 'slash') cut(t / 0.34, way, to);
    if (s.flash && hit === 'slash' && picture === 0) { o.fillStyle = 'rgba(255,255,255,.45)'; o.fillRect(0, 0, W, H); }
  };
}`;

/** Which hits flash. One of black and white counts twice. The others keep the shaking, the lines and the blade. */
export function flashing(shots: Painted[], flashes = true): (Painted & { flash: boolean })[] {
  const at: number[] = [];
  return shots.map((s) => {
    const much = s.hit === 'impact' ? 2 : s.hit === 'slash' ? 1 : 0;
    const flash = flashes && much > 0 && at.filter((t) => s.from - t < 1).length + much <= MOST_FLASHES;
    if (flash) for (let n = 0; n < much; n++) at.push(s.from);
    return { ...s, flash };
  });
}
export function paintedBody(shots: Painted[], shape: Shape, seconds: number, flashes = true): string {
  const { width: W, height: H } = SIZE[shape];
  const full = `width="${W}" height="${H}" style="position:absolute;left:0;top:0"`;
  return `<canvas id="painted" ${full}></canvas><canvas id="over" ${full}></canvas><script>(${DRAW})(${JSON.stringify({ shots: flashing(shots, flashes), seconds }).replace(/</g, '\\u003c')}, ${JSON.stringify(SHADER)})</script>`;
}
