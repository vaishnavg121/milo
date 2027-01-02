import * as T from 'three';
import { build, material, withoutPlace } from './shapes.js';
import { hills, NOISE, noise2, randomly } from './noise.js';
import { pointsOf } from './points.js';

const WALL = -2.6, FRONT = 2.6, FOV = 27, TALL = 3, GAP = 9.5, rad = Math.PI / 180;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
/** What the sun falls through: 0 nothing, 1 a window and a tree, 2 blinds, 3 one round lamp from above. */
const LIGHTS = { plain: 0, window: 1, blinds: 2, spot: 3 };

const SUN = `
  uniform vec3 uSun; uniform float uTime, uThrough, uAlong;
  ${NOISE}
  float soft(float e, float w, float x){ return smoothstep(e - w, e + w, x); }
  float through(vec3 p){
    p.x -= uAlong;
    if (uThrough < .5) return 1.;
    if (uThrough > 2.5) return 1. - soft(2.5, .55, length(p.xz - uSun.xz / uSun.y * p.y));
    vec3 side = normalize(vec3(uSun.z, 0., -uSun.x)), up = cross(uSun, side);
    vec2 q = vec2(dot(p - vec3(0., 1.6, 0.), side), dot(p - vec3(0., 1.6, 0.), up));
    if (uThrough > 1.5) { float s = abs(fract(q.y * 1.7) - .5); return mix(.1, 1., soft(.2, .07, s)) * (1. - soft(3.4, .1, abs(q.x))); }
    float pane = (1. - soft(2.5, .09, abs(q.x + .3))) * (1. - soft(2.5, .09, abs(q.y)));
    pane *= soft(.07, .05, abs(q.x + .3)) * soft(.07, .05, abs(q.y - .6));
    vec2 s = q * 1.15 + vec2(sin(uTime * .5) * .16 + sin(uTime * .23 + 1.) * .2, cos(uTime * .37) * .09);
    float leaf = n3(vec3(s * 1.3 + 7., 1.)) * .55 + n3(vec3(s * 2.9 + 3., 2.)) * .3 + n3(vec3(s * 5.7, 3.)) * .15;
    return pane * mix(.14, 1., smoothstep(.34, .6, leaf));
  }`;

const UP = new T.Vector3(0, 1, 0);
export function world(canvas, plan, rows) {
  const { place = 'table', light = place === 'table' || place === 'open' ? 'window' : 'plain', color = '#5f484f', accent = '#e8b06a' } = plan;
  const phone = innerWidth < 700, land = place === 'hills' || place === 'dunes';
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.AgXToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.VSMShadowMap;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(FOV, 1, 0.3, 260);
  const u = { uSun: { value: new T.Vector3() }, uTime: { value: 0 }, uThrough: { value: LIGHTS[light] ?? 1 }, uAlong: { value: 0 } };
  /* Every surface gets the same sun, through the same window. */
  const lit = T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', (m) => `${m}\n#if UNROLLED_LOOP_INDEX == 0\ndirectLight.color *= through(vAt);\n#endif\n`);
  const inRoom = (m, body = '') => {
    const own = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (s) => {
      own.call(m, s);
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
      const head = s.fragmentShader.includes('float n3(') ? SUN.replace(NOISE, '') : SUN;
      s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', lit).replace('void main() {', `varying vec3 vAt;\n${head}\nvoid main() {`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${body}`);
    };
    m.customProgramCacheKey = () => key + body;
    return m;
  };
  const base = new T.Color(color), air = plan.sky ? new T.Color(plan.sky) : land ? base.clone().lerp(new T.Color('#c4d3dc'), 0.75) : base.clone(), day = new T.Color(), dusk = new T.Color('#ffb37a'), moon = new T.Color('#8ea8d6'), noon = new T.Color('#fff2de');
  const add = (g, m, cast = false, take = true) => { const o = new T.Mesh(g, m); o.castShadow = cast; o.receiveShadow = take; scene.add(o); return o; };
  let water, far = null;
  /* A wall and a floor go along with the camera; their grain stays where it is. */
  const room = [];

  if (place === 'table') {
    /* Wall and table in one colour, like a small stage. */
    const painted = inRoom(new T.MeshStandardMaterial({ color: base, roughness: 0.93 }), `
      float grain = n3(vAt * 3.) * .5 + n3(vAt * 17.) * .3 + n3(vAt * 90.) * .2; diffuseColor.rgb *= .93 + .14 * grain;
      diffuseColor.rgb *= mix(.72, 1., smoothstep(0., .9, abs(vAt.z - ${WALL.toFixed(1)}) + max(vAt.y, 0.)));`);
    const wall = add(new T.PlaneGeometry(80, 40), painted); wall.position.set(0, 20, WALL); room.push(wall);
    const edge = [[WALL, 0, 0], [FRONT - 0.14, 0, 0]];
    for (let i = 1; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; edge.push([FRONT - 0.14 + 0.14 * Math.sin(a), -0.14 + 0.14 * Math.cos(a), a]); }
    edge.push([FRONT, -30, Math.PI / 2]);
    const p = [], n = [], at = [];
    edge.forEach(([z, y, a], i) => { for (const x of [-40, 40]) { p.push(x, y, z); n.push(0, Math.cos(a), Math.sin(a)); } if (i) { const k = i * 2; at.push(k - 2, k, k - 1, k - 1, k, k + 1); } });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setIndex(at);
    room.push(add(g, painted));
  } else if (place !== 'air') {
    scene.fog = place === 'open' ? new T.Fog(base, 13, 34) : new T.FogExp2(base, place === 'sea' ? 0.014 : 0.0115);
    far = new T.Mesh(new T.SphereGeometry(200, 40, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { a: { value: new T.Color() }, b: { value: new T.Color() }, s: u.uSun, g: { value: new T.Color() } },
      vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 v; uniform vec3 a, b, s, g; void main(){ vec3 d = normalize(v); float k = max(dot(d, s), 0.); gl_FragColor = vec4(mix(a, b, ${place === 'open' ? '0.' : 'smoothstep(0., .45, d.y)'}) ${place === 'open' ? '' : '+ g * (pow(k, 10.) * .3 + pow(k, 1400.) * 4.)'}, 1.);\n#include <colorspace_fragment>\n}`, toneMapped: false }));
    scene.add(far);
    if (place === 'open') room.push(add(new T.CircleGeometry(60, 48).rotateX(-Math.PI / 2), inRoom(new T.MeshStandardMaterial({ color: base, roughness: 0.9 }))));
    else if (place === 'sea') {
      water = new T.MeshPhysicalMaterial({ color: base.clone().multiplyScalar(0.45), roughness: 0.16, metalness: 0.1 });
      water.onBeforeCompile = (s) => {
        s.uniforms.uTime = u.uTime;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vAt; uniform float uTime;\n${NOISE}
          float sea(vec2 p){ return n3(vec3(p * .55 + uTime * .12, uTime * .22)) * .6 + n3(vec3(p.yx * 1.7 - uTime * .2, uTime * .4)) * .26 + n3(vec3(p * 5.1, uTime * .7)) * .09; }\nvoid main() {`)
          .replace('#include <normal_fragment_maps>', `vec2 q_ = vAt.xz; float d_ = length(cameraPosition - vAt), e_ = .02 + d_ * .004, c_ = sea(q_);
          vec3 w_ = normalize(vec3((c_ - sea(q_ + vec2(e_, 0.))) / e_ * .42, 1., (c_ - sea(q_ + vec2(0., e_))) / e_ * .42)); normal = normalize((viewMatrix * vec4(mix(w_, vec3(0., 1., 0.), smoothstep(20., 120., d_)), 0.)).xyz);`);
      };
      add(new T.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), water);
    } else {
      /* Hills, with a flat place where the object stands and a way through for the camera. */
      const g = new T.PlaneGeometry(110, 130, phone ? 150 : 230, phone ? 170 : 260).rotateX(-Math.PI / 2).translate(0, 0, -24), at = g.attributes.position, seed = (plan.seed || 3) * 7.3;
      for (let i = 0; i < at.count; i++) {
        const x = at.getX(i), z = at.getZ(i), away = clamp((Math.abs(x) - 3) / 16), flat = clamp((Math.hypot(x, z) - 4) / 9);
        const h = place === 'dunes' ? (1 - Math.abs(2 * noise2(x * 0.07 + seed + noise2(x * 0.1, z * 0.1) * 0.6, z * 0.11 + seed) - 1)) ** 2 * 5 : hills(x * 0.075 + seed, z * 0.075, 6) ** 2 * 19;
        at.setY(i, h * (0.12 + away * away * 0.95) * flat - 0.02);
      }
      g.computeVertexNormals();
      add(g, inRoom(new T.MeshStandardMaterial({ color: base, roughness: 1 }), place === 'dunes'
        ? 'diffuseColor.rgb *= .94 + .08 * sin((vAt.x * .6 + vAt.z + n3(vAt * .6) * 3.) * 9.) * .5 + .08 * n3(vAt * 40.);'
        : `float g_ = n3(vAt * 1.3) * .5 + n3(vAt * 7.) * .3 + n3(vAt * 31.) * .2; diffuseColor.rgb *= .5 + .8 * g_;
          float steep_ = 1. - normalize((vec4(normal, 0.) * viewMatrix).xyz).y; vec3 rock_ = vec3(dot(diffuseColor.rgb, vec3(.33))) * (.8 + .5 * n3(vAt * vec3(2., 9., 2.))); diffuseColor.rgb = mix(diffuseColor.rgb, rock_, smoothstep(.16, .34, steep_));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86), smoothstep(8.5, 10.5, vAt.y + g_ * 3.) * (1. - smoothstep(.3, .55, steep_)));`), true);
      if (place === 'hills') {
        /* Firs give the land its size. They stand on gentle ground and leave the way free. */
        const rnd = randomly(5 + (plan.seed || 3)), many = phone ? 900 : 2200, cone = new T.ConeGeometry(0.34, 1.5, 7).translate(0, 0.75, 0), m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
        const firs = new T.InstancedMesh(cone, inRoom(new T.MeshStandardMaterial({ color: base.clone().multiplyScalar(0.34), roughness: 1, flatShading: true }), 'diffuseColor.rgb *= .7 + .6 * n3(vAt * 9.);'), many);
        const cols = (phone ? 150 : 230) + 1, deep = (phone ? 170 : 260) + 1; let n = 0;
        for (let tries = 0; n < many && tries < many * 6; tries++) {
          const c = Math.floor(rnd() * cols), r = Math.floor(rnd() * deep), i = r * cols + c, x = at.getX(i), y = at.getY(i), z = at.getZ(i);
          if (Math.abs(x) < 3.2 + 2 * noise2(z * 0.3, 4) || y > 6.5 || g.attributes.normal.getY(i) < 0.8 || noise2(x * 0.16 + 9, z * 0.16) < 0.42) continue;
          const k = 0.5 + rnd() * 0.9; firs.setMatrixAt(n++, m4.compose(new T.Vector3(x + rnd() * 0.3, y - 0.05, z + rnd() * 0.3), q.setFromAxisAngle(up, rnd() * 6), new T.Vector3(k, k * (0.9 + rnd() * 0.5), k)));
        }
        firs.count = n; firs.castShadow = firs.receiveShadow = true; scene.add(firs);
      }
    }
  }

  /* What metal and glass mirror: a soft room with two big lamps. */
  const mirror = new T.Scene(), shell = new T.Mesh(new T.SphereGeometry(20, 32, 16), new T.MeshBasicMaterial({ color: base.clone().lerp(new T.Color('#fff'), 0.25), side: T.BackSide }));
  mirror.add(shell);
  for (const [x, y, z, w, h, k] of [[-8, 7, 6, 7, 9, 9], [9, 4, 3, 2.5, 11, 6], [0, 11, -2, 12, 4, 4]]) { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k * 0.96, k * 0.9), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 1, 0); mirror.add(m); }
  const maker = new T.PMREMGenerator(renderer);
  scene.environment = maker.fromScene(mirror, 0.03).texture; maker.dispose();

  const sun = new T.DirectionalLight('#fff', 1), sky = new T.HemisphereLight('#fff', '#fff', 1), lamp = new T.PointLight(accent, 0, 14, 1.6);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  Object.assign(sun.shadow.camera, land ? { left: -24, right: 24, top: 24, bottom: -24, near: -30, far: 70 } : { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 40 });
  sun.shadow.radius = 5; sun.shadow.blurSamples = phone ? 8 : 14; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  sun.target.position.set(0, 1.4, 0);
  scene.add(sun, sun.target, sky, lamp);

  /* One object, or several in a row that the camera walks along. */
  const things = (plan.objects?.length ? plan.objects.slice(0, 8) : plan.object?.length ? [plan.object] : []).map((o, i) => {
    const t = build(withoutPlace(Array.isArray(o) ? o : o.parts, place), accent, TALL * clamp(o.size || 1, 0.3, 1));
    t.all.position.x = i * GAP; scene.add(t.all);
    const seen = new Set(); for (const { mesh } of t.list) if (!seen.has(mesh.material)) { seen.add(mesh.material); inRoom(mesh.material); }
    return t;
  }), thing = things[0] || null;
  const dots = plan.points ? pointsOf(plan.points, accent, TALL, phone) : null;
  if (dots) scene.add(dots.all);
  for (const t of things) t.shines = t.list.filter((i) => i.mesh.material.userData.glow && !i.mesh.material.userData.shade);

  /* How big everything is, closed and open, so that it always fits beside or above the words. */
  const measure = (t, open) => { t.opened(open); const b = new T.Box3().setFromObject(t.all), s = b.getSize(new T.Vector3()); return { h: s.y, r: Math.hypot(s.x, s.z) / 2, mid: (b.min.y + b.max.y) / 2, low: b.min.y }; };
  for (const t of things) t.sizes = [measure(t, 0), measure(t, 1)];
  const none = [{ h: TALL, r: dots ? 2.3 : 2, mid: TALL / 2, low: 0 }, { h: TALL, r: dots ? 2.3 : 2, mid: TALL / 2, low: 0 }];
  let view = { w: 1, h: 1, bar: 0 }, hand = 0, lean = 0, leanTo = 0;

  return {
    scene, camera, renderer, thing,
    turnBy(a) { hand += a; }, leanTo(x) { leanTo = x; },
    /** Another colour, finish or size for a named part. */
    change(name, to) {
      for (const { mesh } of things.flatMap((t) => t.named.get(name) || [])) {
        if (to.finish) mesh.material = inRoom(material({ finish: to.finish, color: to.color || `#${mesh.material.color.getHexString()}` }, accent));
        if (to.color) { const c = new T.Color(to.color); mesh.material.color.copy(c); if (mesh.material.userData.glow && !mesh.material.userData.shade) { mesh.material.color.multiplyScalar(0.5); mesh.material.emissive.copy(c).multiply(c.clone().lerp(new T.Color('#fff'), 0.25)); } }
        if (to.size) mesh.scale.set(...(Array.isArray(to.size) ? to.size : [to.size, to.size, to.size]));
        if (to.hidden !== undefined) mesh.visible = !to.hidden;
      }
    },
    resize(w, h, ratio) {
      /* On a phone a menu that stays takes its height from the picture. */
      const menu = document.querySelector('body > header, body > nav'), stays = menu && ['fixed', 'sticky'].includes(getComputedStyle(menu).position);
      view = { w, h, bar: stays ? Math.min(h * 0.16, menu.getBoundingClientRect().height) : 0 }; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h;
    },
    draw(s, time, dt, calm) {
      const narrow = view.w < 700 || view.w < view.h * 0.8, open = clamp(s.open), night = clamp(s.hour);
      u.uTime.value = calm ? 4 : time;
      lean += ((calm ? 0 : leanTo) - lean) * (1 - Math.exp(-dt * 4));
      let alive = Math.abs(lean - leanTo) > 0.002 && !calm;
      const which = clamp(s.object, 0, Math.max(0, things.length - 1)), first = Math.floor(which), part = which - first, along = which * GAP;
      u.uAlong.value = along; for (const r of room) r.position.x = along;
      things.forEach((t, i) => {
        /* Whoever is far away costs nothing. */
        t.all.visible = Math.abs(i - which) < 0.98;
        if (!t.all.visible) return;
        if (t.was !== open) { t.opened(open); t.was = open; }
        /* On open water or ground a walk takes the object along, or it would be left behind the camera. */
        t.all.position.z = place === 'sea' || place === 'open' ? -s.along * 60 : 0;
        t.glow(s.glow); t.all.rotation.y = s.turn * rad + hand; t.all.position.y = place === 'air' ? 0 : Math.max(0, -mix(t.sizes[0].low, t.sizes[1].low, open));
        if (place === 'sea' && !calm) { t.all.position.y += Math.sin(time * 0.9 + i) * 0.05; t.all.rotation.z = Math.sin(time * 0.7 + i) * 0.02; }
        if (!calm) alive = t.spin(dt) || alive;
      });
      const shines = things[Math.round(which)]?.shines || [];
      if (shines.length) { const p = new T.Vector3(), one = new T.Vector3(); for (const i of shines) p.add(i.mesh.getWorldPosition(one)); lamp.position.copy(p.divideScalar(shines.length)); lamp.color.copy(shines[0].mesh.material.emissive); }
      lamp.intensity = shines.length ? s.glow * mix(9, 26, night) * Math.abs(1 - 2 * part) : 0;
      if (dots) { dots.draw(s, calm ? 4 : time, view.h * renderer.getPixelRatio()); dots.all.rotation.y = s.turn * rad + hand; }

      /* The sun goes round with the hour: 0 is bright day, 0.5 late afternoon, 1 night. */
      const low = clamp(night * 2), dark = clamp(night * 2 - 1);
      const d = u.uSun.value.set(light === 'spot' ? -0.15 : -1, light === 'spot' ? 1.6 : 1.05 - 0.45 * low, 0.75 + 0.1 * low).normalize();
      if (land || place === 'sea') d.set(place === 'sea' ? (narrow ? -1.7 : s.side * 0.42 - 0.1) : -0.55 + 0.25 * low, 0.62 - 0.5 * low + 0.35 * dark, place === 'sea' ? -0.9 : 0.35 - 0.9 * low).normalize();
      /* On the sea the glare stays on the side of the object, wherever the camera stands, and never lies under the words. */
      if (place === 'sea') d.applyAxisAngle(UP, s.around * rad);
      sun.position.copy(d).multiplyScalar(18).add(sun.target.position);
      sun.color.copy(noon).lerp(dusk, low).lerp(moon, dark);
      sun.intensity = mix(mix(4.6, 4, low), 0.9, dark);
      day.copy(base).lerp(new T.Color('#ffffff'), 0.72);
      sky.color.copy(day).lerp(moon, dark * 0.7); sky.groundColor.copy(base); sky.intensity = mix(mix(1.25, 0.95, low), 0.42, dark) * (land ? 0.55 : 1);
      scene.environmentIntensity = mix(mix(0.5, 0.4, low), 0.16, dark);
      if (far) {
        const near = far.material.uniforms.a.value.copy(air).multiplyScalar(mix(mix(place === 'open' ? 1.15 : 1, 0.85, low), 0.16, dark));
        if (place !== 'open') near.lerp(dusk, low * (1 - dark) * 0.35);
        scene.fog.color.copy(near); far.material.uniforms.g.value.copy(sun.color).multiplyScalar(mix(0.6, 0.1, dark));
        far.material.uniforms.b.value.copy(air).multiplyScalar(mix(mix(0.72, 0.45, low), 0.05, dark));
      }
      renderer.toneMappingExposure = 1.15;

      /* The camera stands where the object fits into its share of the window. */
      const fit = (t) => { const z = t?.sizes || none; return { h: mix(z[0].h, z[1].h, open), r: dots && !t ? dots.wide(s.shape) : mix(z[0].r, z[1].r, open), mid: mix(z[0].mid, z[1].mid, open) + (t ? t.all.position.y : 0) }; };
      const one = fit(things[first]), two = things[first + 1] ? fit(things[first + 1]) : one, size = { h: mix(one.h, two.h, part), r: mix(one.r, two.r, part), mid: mix(one.mid, two.mid, part) };
      const half = Math.tan(FOV * rad / 2), share = narrow ? { w: 0.86, h: 0.4 } : { w: Math.abs(s.side) > 0.2 ? 0.44 : 0.8, h: 0.6 };
      const away = Math.max(size.h / (2 * half * share.h * (narrow ? 1 - view.bar / (0.56 * view.h) : 1)), (2 * size.r) / (2 * half * camera.aspect * share.w)) / Math.max(0.2, narrow ? Math.min(1.08, s.near) : s.near);
      /* A room has one wall, so nobody walks behind it. */
      const yaw = (place === 'table' ? clamp(s.around, -34, 34) : s.around) * rad + lean * 0.06, up = clamp(s.high * (land ? 0.5 : 1), place === 'air' ? -80 : 1, 85) * rad;
      const z = -s.along * (place === 'table' ? 0 : 60), at = new T.Vector3(along, size.mid * (s.look || 1), z);
      camera.position.set(at.x + Math.sin(yaw) * Math.cos(up) * away, Math.max(place === 'air' ? -99 : 0.25, at.y + Math.sin(up) * away), at.z + Math.cos(yaw) * Math.cos(up) * away);
      camera.lookAt(at);
      /* The words stand below on a phone, and beside the object on a wide screen. */
      const dx = narrow ? 0 : -s.side * 0.23 * view.w, dy = narrow ? 0.2 * view.h - view.bar * 0.45 : s.up * 0.25 * view.h;
      camera.setViewOffset(view.w, view.h, dx, dy, view.w, view.h);
      camera.updateProjectionMatrix();
      if (far) far.position.copy(camera.position);
      sun.target.position.x = along; sun.target.position.z = z; sun.position.x += along; sun.position.z += z;
      renderer.render(scene, camera);
      return alive || Boolean(water) || Boolean(dots) || (light === 'window' && night < 0.9 && place !== 'air');
    },
  };
}
