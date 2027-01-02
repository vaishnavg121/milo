/** Draws the second brain with WebGL 2, without a library: one call for the dots, one for the links, one for blocks. */
export type Frame = {
  /** Turn of the picture, three by three. */
  r: number[];
  d: number; ref: number; off: [number, number]; f: number; asp: number; mid: [number, number];
  ground: number[]; tone: number[]; time: number; px: number; style: number; glow: number; add: number; t: number; fade: number; drift: number; cell: number; grow: number; fog: number; wave: number; swirl: number; big: number; sgn: number; sgz: number;
  /** The curtains of the northern lights: how high, how strong, and whether the picture stands upright. */
  high: number; lit: number; tall: number;
  /** How thick a link is, in pixels of the canvas. */
  thick: number;
  dustN: number; notesN: number; boxN: number; paneN: number; linksN: number; veilN: number;
};
export type Draw = { put: (mesh: Mesh, part: 'a' | 'b' | 'c' | 's' | 'v', data: Float32Array) => void; frame: (v: Frame) => void; end: () => void };
type Mesh = 'notes' | 'dust' | 'links' | 'box' | 'pane' | 'veil';
export const MOST_BOXES = 600;
/** Three curtains of 160 strips, each three pieces high. */
export const VEIL = { curtains: 3, strips: 160, corners: 3 * 160 * 3 * 6 };
const MOST_PANE = 30;

// Where a point of the picture lands on the screen, how it sways, and how it fades with the distance.
const CAM = `uniform mat3 r;uniform vec4 cam;uniform vec2 mid,off;uniform float time,fog,wave;
  vec3 sway(vec3 p){if(wave>1.5&&wave<2.5)p.x+=sin(time*.7+p.y*1.5)*.025*max(0.,p.y);
  else if(wave>2.5&&wave<3.5){if(p.z>-2.4)p.y+=(sin(time*.8+p.x*2.1+p.z*1.2)*.05+sin(time*1.1-p.x*3.7+p.z*2.6)*.026)*clamp(1.+(p.y-.4)*1.1,.15,1.);}
  else if(wave>4.5&&p.z>-1.85&&p.z<.75){p.x+=sin(time*.35+p.z*2.+p.x*1.5)*.06;p.z+=sin(time*.5+p.x*2.6)*.1;}return p;}
  float mist(float w){return clamp(1.-(w-cam.w)*fog*.6,.08,1.35);}
  vec4 see(vec3 p){vec3 q=r*(p-vec3(off,0.));float z=cam.x-q.z;return vec4(q.x*cam.y/cam.z+mid.x*z,q.y*cam.y+mid.y*z,z*1.002-.2,z);}`;
// A dot: a soft light, a ball, a square or a plain disc; over 8 pixels of dust it is haze.
// A light has a bright core with a crisp edge, as wide as one pixel on every screen, and a small glow.
const DOT = `in vec4 col;in float open;in float soft;in float wide;uniform float style,add;out vec4 o;
  void main(){vec2 q=gl_PointCoord*2.-1.;float d=length(q),a;vec3 c=col.rgb;
  if(soft>.5)a=exp(-d*d*3.4)*(1.-smoothstep(.7,1.,d));
  else if(style<.5){float aa=2.2/wide;a=max(1.-smoothstep(.2-aa*.5,.2+aa*.5,d),.46*exp(-d*d*8.)+.16*exp(-d*d*2.8)*(1.-smoothstep(.75,1.,d)));}
  else if(style<2.5){a=max(abs(q.x),abs(q.y))<.78?1.:0.;}
  else a=1.-smoothstep(.72,.92,d);
  if(open>.5&&style>.5){float e=style<2.5?max(abs(q.x),abs(q.y)):d;a*=smoothstep(.36,.5,e);}
  a*=col.a;if(a<.004)discard;o=vec4(c*a,a*(1.-add));}`;
const DOTS = `layout(location=0)in vec3 a;layout(location=2)in vec4 c;layout(location=3)in vec2 s;uniform float px,style;out vec4 col;out float open;out float soft;out float wide;${CAM}
  void main(){gl_Position=see(a);float w=gl_Position.w;gl_PointSize=clamp(s.x*px*cam.w/max(.05,w)*(style<.5?2.7:1.3),1.,260.);wide=gl_PointSize;col=vec4(c.rgb,min(1.,c.a*mist(w)*smoothstep(.05,.4,w)));open=s.y;soft=0.;}`;
// a: where a speck is now, b: where it goes to, c: colour, s: size and its own number, v: the way it drifts along.
const DUST = `layout(location=0)in vec3 a;layout(location=1)in vec3 b;layout(location=2)in vec4 c;layout(location=3)in vec2 s;layout(location=4)in vec3 v;uniform float px,style,t,fade,drift,swirl;out vec4 col;out float open;out float soft;out float wide;${CAM}
  void main(){float k=clamp(t*1.5-s.y*.5,0.,1.);k=k*k*(3.-2.*k);vec3 p=mix(a,b,k);p+=sin(k*3.14159)*.35*vec3(sin(s.y*90.),cos(s.y*70.),sin(s.y*50.));p+=drift*vec3(sin(time*.3+s.y*60.),cos(time*.24+s.y*80.),0.)*.02;
  float go=dot(v,v),run=fract(time*.22+s.y*13.)-.5,dim=1.;if(go>0.&&time>0.){p+=v*run*k;dim=mix(1.,1.-4.*run*run*abs(run)*2.,k);}
  if(swirl>.01&&s.x>0.&&k>=1.){float R=length(p.xz),g=time*swirl*.42/pow(max(R,.4),1.5);p.xz=mat2(cos(g),sin(g),-sin(g),cos(g))*p.xz;}
  p=sway(p);gl_Position=see(p);float w=gl_Position.w,z=abs(s.x);soft=z>8.?1.:0.;gl_PointSize=clamp(z*px*(soft>.5?1.:style<.5?3.4:1.)*min(3.5,cam.w/max(.05,w)),1.,900.);wide=gl_PointSize;col=vec4(c.rgb,min(1.,c.a*dim*fade*mist(w)*smoothstep(.05,.5,w)*(soft>.5?1.:.75+.25*sin(time*.8+s.y*200.))));open=0.;}`;
const WIRE = `layout(location=0)in vec3 a;layout(location=2)in vec4 c;out vec4 col;${CAM}void main(){gl_Position=see(a);col=vec4(c.rgb,c.a*mist(gl_Position.w));}`;
const PLAIN = `in vec4 col;uniform float add;out vec4 o;void main(){o=vec4(col.rgb*col.a,col.a*(1.-add));}`;
// Links are thin strips, so that they are as wide on every screen, with soft edges. a and b: the two ends, c and e: their colours.
const LINE = `layout(location=0)in vec3 a;layout(location=1)in vec3 b;layout(location=2)in vec4 c;layout(location=3)in vec4 e;uniform vec2 size;uniform float thick;out vec4 col;out float side;${CAM}
  void main(){vec4 A=see(a),B=see(b);float end=float(gl_VertexID/2);side=float(gl_VertexID%2)*2.-1.;vec2 p=A.xy/A.w*size,q=B.xy/B.w*size,d=q-p;d/=max(.001,length(d));vec4 P=mix(A,B,end);P.xy+=vec2(-d.y,d.x)*side*(thick+1.)/size*P.w;gl_Position=P;vec4 k=mix(c,e,end);col=vec4(k.rgb,k.a*mist(P.w)*step(.05,A.w)*step(.05,B.w));}`;
const LINED = `in vec4 col;in float side;uniform float add,thick;out vec4 o;void main(){float a=col.a*clamp((1.-abs(side))*(thick+1.)*.9,0.,1.);o=vec4(col.rgb*a,a*(1.-add));}`;
// The northern lights. a: place along the curtain, which curtain, and how high up (0 to 3); c: colour, and how near the end it is.
const VEILS = `layout(location=0)in vec3 a;layout(location=2)in vec4 c;uniform float high,lit,tall;out vec4 col;${CAM}
  void main(){float u=a.x,n=a.y,x=(u*2.-1.)*mix(3.1,1.45,tall);
  vec3 p=vec3(x,mix(-.2,-.35,tall)+n*mix(.28,.5,tall)+.16*sin(u*7.+n*2.),-n*.75+.3*sin(u*9.+n*1.7)+.07*sin(u*23.+n));
  float ray=.5+.5*sin(u*95.+n*2.+sin(u*31.+time*.5)*2.2+time*.3),slow=.55+.45*sin(u*9.+n*2.1-time*.25),lean=.05*sin(u*27.+n*2.+time*.35)+.02*sin(u*61.-time*.5);
  vec3 low=vec3(x+lean*mix(1.,.6,tall),p.y+lean*.35,p.z+lean),top=vec3(x,p.y+high*(.45+.4*slow+.22*ray),p.z-.05);
  float al=c.a*(.3+.62*ray*slow+.3*slow);vec3 q=low;
  if(a.z<.5){q.y-=.05;al=0.;}else if(a.z>1.5&&a.z<2.5){q=vec3(mix(low.x,top.x,.28),mix(low.y,top.y,.22),low.z);al*=.5;}else if(a.z>2.5){q=top;al=0.;}
  // All of the curtain sways, also where it hangs far back. The rule for points leaves out the mountains.
  q.x+=sin(time*.35+q.z*2.+q.x*1.5)*.06;q.z+=sin(time*.5+q.x*2.6)*.1;
  gl_Position=see(q);col=vec4(c.rgb,al*lit*mist(gl_Position.w));}`;
// Blocks: three sides of a box are enough, the light comes from the upper left.
const BOX = `layout(location=0)in vec3 a;layout(location=2)in vec4 c;uniform float cell,grow,sgn,sgz;out vec4 col;${CAM}
  const vec3 V[18]=vec3[18](vec3(0,1,0),vec3(1,1,0),vec3(1,1,1),vec3(0,1,0),vec3(1,1,1),vec3(0,1,1),vec3(0,0,1),vec3(1,0,1),vec3(1,1,1),vec3(0,0,1),vec3(1,1,1),vec3(0,1,1),vec3(1,0,0),vec3(1,1,0),vec3(1,1,1),vec3(1,0,0),vec3(1,1,1),vec3(1,0,1));
  void main(){vec3 v=V[gl_VertexID];if(sgn<0.)v.x=1.-v.x;if(sgz<0.)v.z=1.-v.z;float side=gl_VertexID<6?1.:gl_VertexID<12?.8:.62;if(sgn<0.)side=gl_VertexID<6?1.:gl_VertexID<12?.66:.84;vec3 p=vec3(a.x+(v.x-.5)*cell*.94*grow,a.y*v.y*grow,a.z+(v.z-.5)*cell*.94*grow);gl_Position=see(p);float q=p.y/max(.001,a.y*grow);col=vec4(mix(c.rgb*side*(.8+.5*q),c.rgb*.8,clamp(1.-mist(gl_Position.w),0.,1.)),c.a);}`;
const DISC = `uniform float big;out vec2 q;${CAM}void main(){q=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;vec4 p=see(vec3(off,0.));gl_Position=p+vec4(q.x*big*cam.y/cam.z,q.y*big*cam.y,0.,0.);float n=p.w-.04;gl_Position.z=(1.002-.2/n)*p.w;}`;

/** Null where the browser cannot draw it. */
export function makeDraw(canvas: HTMLCanvasElement, most: { notes: number; dust: number; links: number }): Draw | null {
  const gl = canvas.getContext('webgl2', { antialias: devicePixelRatio < 2, alpha: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = (vertex: string, fragment: string) => {
    const p = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, `#version 300 es\nprecision highp float;\n${text}`);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(s) || 'The picture could not be drawn.');
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    const u: Record<string, WebGLUniformLocation> = {};
    for (let i = 0; i < (gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0); i++) {
      const name = gl.getActiveUniform(p, i)!.name;
      u[name] = gl.getUniformLocation(p, name)!;
    }
    return { p, u };
  };
  const dots = program(DOTS, DOT), dust = program(DUST, DOT), wire = program(WIRE, PLAIN), veil = program(VEILS, PLAIN), line = program(LINE, LINED);
  const box = program(BOX, 'in vec4 col;out vec4 o;void main(){o=vec4(col.rgb,1.);}');
  const disc = program(DISC, 'in vec2 q;uniform vec4 tone;out vec4 o;void main(){if(length(q)>1.)discard;o=vec4(tone.rgb,1.);}');
  const none = gl.createVertexArray();
  const PARTS = { a: [0, 3], b: [1, 3], c: [2, 4], s: [3, 2], v: [4, 3] } as const;
  const mesh = (n: number, parts: (keyof typeof PARTS)[]) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const b: Partial<Record<keyof typeof PARTS, WebGLBuffer>> = {};
    for (const k of parts) {
      const [at, width] = PARTS[k];
      b[k] = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b[k]!);
      gl.bufferData(gl.ARRAY_BUFFER, Math.max(1, n) * width * 4, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, width, gl.FLOAT, false, 0, 0);
    }
    return { vao, b };
  };
  const M = { notes: mesh(most.notes, ['a', 'c', 's']), dust: mesh(most.dust, ['a', 'b', 'c', 's', 'v']), links: mesh(most.links * 2, ['a', 'c']), box: mesh(MOST_BOXES, ['a', 'c']), pane: mesh(MOST_PANE, ['a', 'c']), veil: mesh(VEIL.corners, ['a', 'c']) };
  gl.bindVertexArray(M.box.vao);
  gl.vertexAttribDivisor(0, 1);
  gl.vertexAttribDivisor(2, 1);
  // A strip for every link: both ends lie in one row of the same lists.
  const strip = gl.createVertexArray();
  gl.bindVertexArray(strip);
  for (const [k, at, width, row, from] of [['a', 0, 3, 24, 0], ['a', 1, 3, 24, 12], ['c', 2, 4, 32, 0], ['c', 3, 4, 32, 16]] as const) {
    gl.bindBuffer(gl.ARRAY_BUFFER, M.links.b[k]!);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, width, gl.FLOAT, false, row, from);
    gl.vertexAttribDivisor(at, 1);
  }
  const NUMBERS = ['time', 'px', 'style', 'add', 't', 'fade', 'drift', 'cell', 'grow', 'sgn', 'sgz', 'fog', 'wave', 'swirl', 'big', 'high', 'lit', 'tall', 'thick'] as const;
  const use = (g: { p: WebGLProgram; u: Record<string, WebGLUniformLocation> }, v: Frame, vao: WebGLVertexArrayObject) => {
    gl.useProgram(g.p);
    gl.uniformMatrix3fv(g.u.r, false, v.r);
    gl.uniform4f(g.u.cam, v.d, v.f, v.asp, v.ref);
    gl.uniform2f(g.u.off, v.off[0], v.off[1]);
    gl.uniform2f(g.u.mid, v.mid[0], v.mid[1]);
    for (const k of NUMBERS) if (g.u[k]) gl.uniform1f(g.u[k], v[k]);
    gl.bindVertexArray(vao);
  };
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthFunc(gl.LEQUAL);
  return {
    put(m, k, data) {
      gl.bindBuffer(gl.ARRAY_BUFFER, M[m].b[k]!);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    },
    frame(v) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(v.ground[0], v.ground[1], v.ground[2], 1);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      if (v.big > 0.01) {
        gl.enable(gl.DEPTH_TEST);
        use(disc, v, none);
        gl.uniform4f(disc.u.tone, v.tone[0], v.tone[1], v.tone[2], 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (v.boxN) {
        gl.enable(gl.DEPTH_TEST);
        use(box, v, M.box.vao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, v.boxN);
      }
      gl.depthMask(false);
      use(dust, v, M.dust.vao);
      gl.drawArrays(gl.POINTS, 0, v.dustN);
      if (v.veilN) (use(veil, v, M.veil.vao), gl.drawArrays(gl.TRIANGLES, 0, v.veilN));
      if (v.paneN) (use(wire, v, M.pane.vao), gl.drawArrays(gl.TRIANGLES, 0, v.paneN));
      if (v.linksN) {
        use(line, v, strip);
        gl.uniform2f(line.u.size, canvas.width, canvas.height);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, v.linksN);
      }
      use(dots, v, M.notes.vao);
      gl.drawArrays(gl.POINTS, 0, v.notesN);
    },
    end: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}
