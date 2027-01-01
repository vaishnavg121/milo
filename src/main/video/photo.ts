import type { Shape } from './shape';
import { SIZE } from './shape';

/** How the camera moves over a photo. */
export const WAYS = ['in', 'out', 'left', 'right'] as const;
export type Way = (typeof WAYS)[number];
/** `near`: a grey picture of how near everything is, white is nearest. Without it the photo stays flat and the camera still moves. */
export type Photo = { image: string; near: string | null; width: number; height: number };

/**
 * A photo that fills the screen. The graphics card looks for what each point of the screen sees when the camera stands a little
 * beside the place where the photo was taken: near things move farther than far ones. The photo is a little larger than the
 * screen, so that no edge shows.
 */
const SHADER = `precision highp float;
uniform sampler2D photo, near; uniform vec2 see, mid, eye; uniform float zoom, deep, line; varying vec2 at;
float high(vec2 p) { return texture2D(near, p).r; }
void main() {
  vec2 p = mid + (at - .5) * see / zoom;
  // The eye looks at the middle depth: what is nearer moves one way, what is farther the other.
  vec2 way = eye * deep * see + (at - .5) * see * deep * (zoom - 1.) * .9;
  const float N = 64.;
  float h = 1.; vec2 q = p - way * (h - .45);
  float was = h - high(q);
  for (float i = 1.; i <= N; i++) {
    h = 1. - i / N;
    vec2 r = p - way * (h - .45);
    float now = h - high(r);
    if (now <= 0.) { float k = was / (was - now + 1e-5); q = mix(q, r, k); break; }
    q = r; was = now;
  }
  gl_FragColor = vec4(texture2D(photo, clamp(q, .001, .999)).rgb, 1.);
}`;

/** Runs in the page. */
const DRAW = `(d, shader) => {
  const canvas = document.getElementById('photo');
  const g = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
  if (!g) throw Error('WebGL is missing.');
  const part = (kind, text) => {
    const s = g.createShader(kind);
    g.shaderSource(s, text);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw Error(String(g.getShaderInfoLog(s)));
    g.attachShader(program, s);
  };
  const program = g.createProgram();
  part(g.VERTEX_SHADER, 'attribute vec2 a; varying vec2 at; void main() { at = vec2(a.x, 1. - a.y); gl_Position = vec4(a * 2. - 1., 0, 1); }');
  part(g.FRAGMENT_SHADER, shader);
  g.linkProgram(program);
  g.useProgram(program);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(g.getAttribLocation(program, 'a'), 2, g.FLOAT, false, 0, 0);
  const at = (name) => g.getUniformLocation(program, name);
  const load = async (unit, name, from) => {
    g.activeTexture(g.TEXTURE0 + unit);
    const t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    if (from) {
      const i = new Image();
      i.src = from;
      await i.decode();
      g.activeTexture(g.TEXTURE0 + unit);
      g.bindTexture(g.TEXTURE_2D, t);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, i);
    } else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([115, 115, 115, 255]));
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
    g.uniform1i(at(name), unit);
  };
  const there = load(0, 'photo', d.photo).then(() => load(1, 'near', d.near));
  window.draw = async (t) => {
    await there;
    const x = Math.min(1, Math.max(0, t / d.seconds)), k = x + Math.sin(x * Math.PI * 2) * -0.06;
    const over = d.way === 'left' || d.way === 'right', s = d.way === 'left' ? 1 : d.way === 'right' ? -1 : d.side;
    // A wide photo on an upright screen has room to travel over; otherwise the eye only steps aside.
    const go = (k - 0.5) * -2 * s;
    g.uniform2f(at('see'), d.see[0], d.see[1]);
    g.uniform2f(at('mid'), 0.5 + (over ? go * Math.min(d.room[0] * 0.8, d.see[0] * 0.45) : 0), 0.5);
    g.uniform2f(at('eye'), go * (over ? 0.07 : 0.045), (k - 0.5) * 0.02);
    g.uniform1f(at('zoom'), d.way === 'in' ? 1.02 + 0.24 * k : d.way === 'out' ? 1.26 - 0.24 * k : 1.06);
    g.uniform1f(at('deep'), d.near ? 1 : 0);
    g.viewport(0, 0, canvas.width, canvas.height);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  };
}`;

export function photoBody(p: Photo, shape: Shape, seconds: number, way: Way, again: number): string {
  const { width: W, height: H } = SIZE[shape];
  const wide = p.width / p.height, screen = W / H;
  // The part of the photo that the screen shows.
  const see = (wide > screen ? [screen / wide, 1] : [1, wide / screen]).map((x) => x * 0.94);
  const room = [(1 - see[0]) / 2, (1 - see[1]) / 2];
  const data = { photo: p.image, near: p.near, see, room, way, side: again % 2 ? -1 : 1, seconds };
  return `<canvas id="photo" width="${W}" height="${H}" style="position:absolute;left:0;top:0"></canvas><script>(${DRAW})(${JSON.stringify(data).replace(/</g, '\\u003c')}, ${JSON.stringify(SHADER)})</script>`;
}
