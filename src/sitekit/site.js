import { stage } from './stage.js';
import { world } from './world.js';

/** What a section may say about its scene, and what holds when it says nothing. */
const ROW = { object: 0, side: 0, up: 0, near: 1, turn: 0, around: 12, high: 9, look: 1, open: 0, glow: 1, hour: 0.3, along: 0, shape: 0 };

/** site3d(plan): one 3D scene behind the whole page, moved by scrolling. Returns { change, set, turn, on3d }. */
window.site3d = (plan) => {
  const root = document.documentElement, sections = [...document.querySelectorAll('[data-scene]')];
  const canvas = document.createElement('canvas');
  canvas.id = 'scene'; canvas.setAttribute('aria-hidden', 'true'); document.body.prepend(canvas);
  if (!sections.length) console.error('site3d: no section has data-scene, so there is nothing to scroll through.');
  if (plan.objects?.length > 1 && ['hills', 'dunes'].includes(plan.place)) console.error('site3d: several objects stand on a table, on open ground, in the air or on the sea, not among hills.');
  /* Values for phones written beside the sections instead of inside them mean the same. */
  const beside = plan.sections?.phone;
  if (beside && !document.getElementById('phone') && Object.values(beside).every((v) => v && typeof v === 'object')) { delete plan.sections.phone; for (const [id, v] of Object.entries(beside)) if (plan.sections[id]) plan.sections[id].phone ||= v; }
  const ids = Object.keys(plan.sections || {});
  for (const id of ids) {
    if (!sections.some((s) => s.id === id)) console.error(`site3d: no <section id="${id}" data-scene> on the page.`);
    for (const key of Object.keys(plan.sections[id])) if (!(key in ROW) && key !== 'phone') console.error(`site3d: sections.${id}.${key} does not exist. Known: ${Object.keys(ROW).join(', ')}, phone.`);
  }
  /* The ground of the page shows beside and over the room, so the two are one tone. */
  const light = (c) => { const n = c.startsWith('#') ? c.slice(1).replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3').match(/../g)?.map((x) => parseInt(x, 16)) : c.match(/[\d.]+/g)?.map(Number); return n ? (n[0] * 0.3 + n[1] * 0.59 + n[2] * 0.11) / 255 : 0; };
  const ground = getComputedStyle(root).backgroundColor;
  if (plan.color && plan.place !== 'air' && Math.abs(light(ground) - light(plan.color)) > 0.3) console.error(`site3d: --ground is ${ground} and the room is ${plan.color}. Give both one tone, --ground a little darker, and the words a colour that reads well on it.`);
  const small = matchMedia('(max-width: 699px)'), held = {};
  const rows = sections.map(() => ({ ...ROW }));
  /* A section that says nothing keeps what the one before it said. */
  /* Nobody said which of several objects a section looks at: one after the other, and the title shares the first one. */
  const many = plan.objects?.length || 0, silent = many > 1 && !ids.some((id) => 'object' in plan.sections[id]), late = sections.length > many ? 1 : 0;
  const thing = many || plan.object?.length;
  const lay = () => {
    let before = ROW;
    sections.forEach((s, i) => {
      const { phone, ...own } = plan.sections?.[s.id] || {};
      if (silent) own.object = Math.min(many - 1, Math.max(0, i - late));
      before = { ...before, ...own };
      const now = { ...before, ...(small.matches ? phone : {}) }, c = s.classList;
      /* Words and object never share a place, whatever the numbers say. */
      if (thing && !small.matches && s.querySelector('.say')) {
        if (c.contains('middle')) c.add('below');
        if (c.contains('below')) now.up = Math.max(0.35, now.up); else now.side = (c.contains('right') ? -1 : 1) * Math.max(0.8, Math.abs(now.side));
      }
      Object.assign(now, held);
      for (const k of Object.keys(ROW)) rows[i][k] = Number.isFinite(+now[k]) ? +now[k] : ROW[k];
    });
  };
  lay();
  const show = stage({
    canvas, sections, rows,
    make: () => world(canvas, plan, rows),
    draw(w, s, time, dt, calm) { const alive = w.draw(s, time, dt, calm); root.classList.add('has-3d'); return alive; },
    onFail(why) { root.classList.remove('has-3d'); root.classList.add('no-3d'); console.warn(`site3d: the page goes on without 3D. ${why?.message || why}`); },
  });
  small.addEventListener('change', () => { lay(); show.aim(); show.wake(); });

  /* Words come and go with their scene, in place, and never slide over it or under the menu. */
  const says = sections.map((s) => s.querySelector('.say')), links = [...document.querySelectorAll('header a[href^="#"], nav a[href^="#"]')];
  const fade = () => {
    const h = innerHeight; let near = Infinity, here = 0;
    sections.forEach((s, i) => {
      const b = s.getBoundingClientRect(), far = Math.abs(b.top + b.height / 2 - h / 2);
      if (far < near) { near = far; here = i; }
      if (!says[i]) return;
      const into = i ? -b.top / h : 1, out = i < sections.length - 1 ? (b.bottom - h) / h : 1, o = Math.min(1, Math.max(0, Math.min(into, out) / 0.16));
      says[i].style.opacity = o; says[i].style.visibility = o < 0.02 ? 'hidden' : ''; says[i].style.pointerEvents = o < 0.5 ? 'none' : 'auto';
    });
    const passed = sections.slice(0, here + 1).reverse().map((s) => links.find((a) => a.hash === `#${s.id}`)).find(Boolean);
    for (const a of links) a === passed ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  };
  /* What is hidden with its scene still opens for the keyboard. */
  addEventListener('scroll', fade, { passive: true }); addEventListener('resize', fade); fade();

  /* Turning by hand, with a little weight. */
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  if (plan.touch !== false && show.world) {
    let hold = null, spin = 0;
    addEventListener('pointerdown', (e) => { if (e.button || e.target.closest('a, button, input, select, textarea, label, form, h1, h2, h3, p, dl, table')) return; hold = e.clientX; spin = 0; root.classList.add('turning'); });
    addEventListener('pointermove', (e) => {
      if (hold === null) { if (e.pointerType === 'mouse') { show.world.leanTo((e.clientX / innerWidth) * 2 - 1); show.wake(); } return; }
      spin = (e.clientX - hold) * 0.008; hold = e.clientX; show.world.turnBy(spin); show.wake();
    });
    const free = () => { if (hold === null) return; hold = null; root.classList.remove('turning'); const on = () => { if (hold !== null || Math.abs(spin) < 0.0005) return; show.world.turnBy(spin); spin *= 0.94; show.wake(); requestAnimationFrame(on); }; if (!calm.matches) on(); };
    addEventListener('pointerup', free); addEventListener('pointercancel', free);
  }
  return {
    get on3d() { return !show.dead; },
    /** scene.change('shade', { color: '#c9a29a', finish: 'paper', size: 1.1 or [1, 1.2, 1], hidden: false }) */
    change(name, to) { show.world?.change(name, to); show.wake(); },
    /** scene.set({ hour: 1, glow: 0.4 }) holds these values in every section; scene.set({ hour: null }) gives them back. */
    set(values) { for (const [k, v] of Object.entries(values)) v === null ? delete held[k] : (held[k] = v); lay(); show.aim(); show.wake(); },
    turn(degrees) { show.world?.turnBy((degrees * Math.PI) / 180); show.wake(); },
  };
};
