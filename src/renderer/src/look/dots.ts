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
  /** Seconds. */
  t: number;
};
const NUMBERS = ['r', 't', 'pitch', 'grain', 'strong', 'calm', 'left'] as const;
const VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const fragment = (way: Way) => `precision highp float;
uniform vec2 size;uniform float r,t,pitch,grain,strong,calm,left,straight;uniform vec4 z[6];uniform vec3 d[15];
${NOISE}
float way(vec2 p,float w,vec2 cell){vec2 q=vec2(w,1.)-p;float v=0.;${way[2]}return v;}
vec3 tint(vec3 a,vec3 b,vec3 c,float v){return mix(mix(a,b,smoothstep(.04,.45,v)),c,smoothstep(.45,1.,v));}
void main(){
 vec2 px=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)/r,cell;
 if(px.x<left)discard;
 float row=pitch*mix(.866,1.,straight);cell.y=floor(px.y/row);float off=mod(cell.y,2.)*.5*(1.-straight);cell.x=floor(px.x/pitch-off);
 vec2 mid0=vec2((cell.x+.5+off)*pitch,(cell.y+.5)*row);
 vec2 dd=abs(px-mid0);
 float h=size.y/r,w=(size.x/r-left)/h;vec2 p=(mid0-vec2(left,0.))/h;
 float v=clamp(way(p,w,cell),0.,1.);
 float edge=.5/r,far=sq>.5?max(dd.x,dd.y)*1.08:length(dd),rad=pitch*grain*sqrt(.10+.90*v);
 float on=(1.-smoothstep(rad-edge,rad+edge,far))*smoothstep(.015,.14,v);
 // The colours lie beside each other and wander even more slowly than the light.
 float k=clamp(n2(p*.95+vec2(t*.013,-t*.01))*2.1-.55+(p.x/w-.5)*.35,0.,1.)*4.;if(shift>=0.)k=clamp(shift,0.,1.)*4.;
 vec3 col=vec3(0.);for(int i=0;i<5;i++){float a=smoothstep(0.,1.,1.-abs(k-float(i)));col+=a*tint(d[i*3],d[i*3+1],d[i*3+2],v);}
 float s=strong*(.30+.70*v);
 if(z[0].z>0.)s*=mix(.8,1.,smoothstep(70.,190.,mid0.y));
 for(int i=0;i<6;i++){if(z[i].z<=0.)continue;vec2 o=max(abs(mid0-z[i].xy)-z[i].zw,0.);float f=1.-smoothstep(0.,i<3?90.:230.,length(o));s=mix(s,min(s,(i<3?calm:calm*.5)*(.3+.7*v)),f);}
 gl_FragColor=vec4(col*on*s,on*s);}`;

type Made = { program: WebGLProgram; at: Record<string, WebGLUniformLocation | null>; straight: number };
/** Draws the dots on a canvas, in one pass. Only the way that is shown is ever prepared. Null where there is no WebGL. */
export function dotsOn(canvas: HTMLCanvasElement, keep = false): ((picture: Picture) => void) | null {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: keep });
  if (!gl) return null;
  const part = (type: number, text: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    return shader;
  };
  const made = new Map<string, Made>();
  let vertex: WebGLShader;
  const begin = () => {
    made.clear();
    vertex = part(gl.VERTEX_SHADER, VERTEX);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  };
  begin();
  // The graphics card can take everything back, for example after the computer slept.
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', begin);
  const prepared = (name: string): Made => {
    const there = made.get(name);
    if (there) return there;
    const way = wayOf(name);
    const program = gl.createProgram()!;
    gl.attachShader(program, vertex);
    gl.attachShader(program, part(gl.FRAGMENT_SHADER, fragment(way)));
    gl.bindAttribLocation(program, 0, 'a');
    gl.linkProgram(program);
    const now = { program, at: {}, straight: square(way) ? 1 : 0 };
    made.set(name, now);
    return now;
  };
  const num = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return (o) => {
    if (gl.isContextLost()) return;
    const width = Math.round(o.width * o.r), height = Math.round(o.height * o.r);
    if (!width || !height) return;
    const { program, at, straight } = prepared(o.way);
    const place = (name: string) => (at[name] ??= gl.getUniformLocation(program, name));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.useProgram(program);
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(place('size'), width, height);
    gl.uniform1f(place('straight'), straight);
    for (const name of NUMBERS) gl.uniform1f(place(name), o[name]);
    gl.uniform4fv(place('z'), Array.from({ length: 6 }, (_, i) => o.zones[i] || [0, 0, 0, 0]).flat());
    gl.uniform3fv(place('d'), o.dots.flatMap(num));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
