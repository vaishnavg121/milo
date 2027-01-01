import { NOISE, square, wayOf, type Way } from '../../../shared/ways';

/** A quiet place: its middle, and half its width and height. */
export type Zone = [x: number, y: number, halfWidth: number, halfHeight: number];
export type Picture = {
  width: number; height: number;
  /** Screen pixels for one pixel of the page. */
  r: number;
  /** Where the page beside the sidebar begins. */
  left: number;
  way: string;
  /** From dot to dot, and how much of that the largest dot fills. */
  pitch: number; grain: number;
  /** How strong a dot is where nothing stands, and behind words. */
  strong: number; calm: number;
  /** The first three are quiet with a near edge, the others fade out widely. */
  zones: Zone[];
  /** Up to five colours, each faint, middle and full. */
  dots: string[];
  /** What the dots lie on. */
  ground: string;
  /** Seconds. */
  t: number;
};
const VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
/** First pass: one pixel for each dot. Its colour as it lies on the ground, and in the alpha how large it is. */
const dot = (way: Way) => `precision highp float;
uniform vec2 page;uniform float t,pitch,strong,calm,left,straight;uniform vec4 z[6];uniform vec3 d[15],ground;
${NOISE}
float way(vec2 p,float w,vec2 cell){vec2 q=vec2(w,1.)-p;float v=0.;${way[2]}return v;}
vec3 tint(vec3 a,vec3 b,vec3 c,float v){return mix(mix(a,b,smoothstep(.04,.45,v)),c,smoothstep(.45,1.,v));}
void main(){
 vec2 cell=floor(gl_FragCoord.xy);float row=pitch*mix(.866,1.,straight),off=mod(cell.y,2.)*.5*(1.-straight);
 vec2 at=vec2((cell.x+.5+off)*pitch,(cell.y+.5)*row);
 float w=(page.x-left)/page.y;vec2 p=(at-vec2(left,0.))/page.y;
 float v=clamp(way(p,w,cell),0.,1.);
 // The colours lie beside each other and wander even more slowly than the light.
 float k=clamp(n2(p*.95+vec2(t*.013,-t*.01))*2.1-.55+(p.x/w-.5)*.35,0.,1.)*4.;if(shift>=0.)k=clamp(shift,0.,1.)*4.;
 vec3 col=vec3(0.);for(int i=0;i<5;i++){float a=smoothstep(0.,1.,1.-abs(k-float(i)));col+=a*tint(d[i*3],d[i*3+1],d[i*3+2],v);}
 float s=strong*(.30+.70*v);
 if(z[0].z>0.)s*=mix(.8,1.,smoothstep(70.,190.,at.y));
 for(int i=0;i<6;i++){if(z[i].z<=0.)continue;vec2 o=max(abs(at-z[i].xy)-z[i].zw,0.);float f=1.-smoothstep(0.,i<3?90.:230.,length(o));s=mix(s,min(s,(i<3?calm:calm*.5)*(.3+.7*v)),f);}
 gl_FragColor=vec4(mix(ground,col,s*smoothstep(.015,.14,v)),sqrt(.10+.90*v));}`;
/** Second pass: every pixel only looks up its dot. */
const PAGE = `precision highp float;
uniform vec2 size,cells;uniform float r,pitch,grain,straight;uniform vec3 ground;uniform sampler2D dots;
void main(){
 vec2 px=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)/r,cell;
 float row=pitch*mix(.866,1.,straight);cell.y=floor(px.y/row);float off=mod(cell.y,2.)*.5*(1.-straight);cell.x=floor(px.x/pitch-off);
 vec2 dd=abs(px-vec2((cell.x+.5+off)*pitch,(cell.y+.5)*row));
 vec4 own=texture2D(dots,(cell+.5)/cells);
 float edge=.5/r,far=straight>.5?max(dd.x,dd.y)*1.08:length(dd),rad=pitch*grain*own.a;
 gl_FragColor=vec4(mix(ground,own.rgb,1.-smoothstep(rad-edge,rad+edge,far)),1.);}`;

type Made = { program: WebGLProgram; at: Record<string, WebGLUniformLocation | null> };
const num = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
/**
 * Draws the dots on a canvas. What a dot does is worked out once for the dot and not for each of its pixels, which makes
 * it about fifty times less work for the graphics card. Only the way that is shown is ever prepared. Null without WebGL.
 */
export function dotsOn(canvas: HTMLCanvasElement, keep = false): ((picture: Picture) => void) | null {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: keep });
  if (!gl) return null;
  const made = new Map<string, Made>();
  let vertex: WebGLShader, small: WebGLTexture, frame: WebGLFramebuffer;
  let cols = 0, rows = 0;
  const part = (type: number, text: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    return shader;
  };
  const begin = () => {
    made.clear();
    cols = rows = 0;
    vertex = part(gl.VERTEX_SHADER, VERTEX);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    small = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, small);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    for (const size of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, size, gl.NEAREST);
    frame = gl.createFramebuffer()!;
    gl.enable(gl.SCISSOR_TEST);
  };
  begin();
  // The graphics card can take everything back, for example after the computer slept.
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', begin);
  const prepared = (name: string, text: () => string): Made => {
    const there = made.get(name);
    if (there) return there;
    const program = gl.createProgram()!;
    gl.attachShader(program, vertex);
    gl.attachShader(program, part(gl.FRAGMENT_SHADER, text()));
    gl.bindAttribLocation(program, 0, 'a');
    gl.linkProgram(program);
    const now = { program, at: {} };
    made.set(name, now);
    return now;
  };
  const use = ({ program, at }: Made, numbers: Record<string, number>) => {
    const place = (name: string) => (at[name] ??= gl.getUniformLocation(program, name));
    gl.useProgram(program);
    for (const [name, value] of Object.entries(numbers)) gl.uniform1f(place(name), value);
    return place;
  };
  return (o) => {
    if (gl.isContextLost()) return;
    const width = Math.round(o.width * o.r), height = Math.round(o.height * o.r);
    if (!width || !height) return;
    const way = wayOf(o.way);
    const straight = square(way) ? 1 : 0;
    const ground = num(o.ground);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const across = Math.ceil(o.width / o.pitch) + 1, down = Math.ceil(o.height / (o.pitch * (straight ? 1 : 0.866))) + 1;
    if (cols !== across || rows !== down) {
      [cols, rows] = [across, down];
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, small, 0);
    }
    const first = Math.max(0, Math.floor(o.left / o.pitch) - 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, cols, rows);
    gl.scissor(first, 0, cols - first, rows);
    const dotAt = use(prepared(o.way, () => dot(way)), { t: o.t, pitch: o.pitch, strong: o.strong, calm: o.calm, left: o.left, straight });
    gl.uniform2f(dotAt('page'), o.width, o.height);
    gl.uniform4fv(dotAt('z'), Array.from({ length: 6 }, (_, i) => o.zones[i] || [0, 0, 0, 0]).flat());
    gl.uniform3fv(dotAt('d'), o.dots.flatMap(num));
    gl.uniform3fv(dotAt('ground'), ground);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    const start = Math.floor(o.left * o.r);
    gl.scissor(start, 0, width - start, height);
    const at = use(prepared('', () => PAGE), { r: o.r, pitch: o.pitch, grain: o.grain, straight });
    gl.uniform2f(at('size'), width, height);
    gl.uniform2f(at('cells'), cols, rows);
    gl.uniform3fv(at('ground'), ground);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
