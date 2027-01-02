import { stage } from './stage.js';
import { world } from './world.js';

/** What a section may say about its scene, and what holds when it says nothing. */
const ROW = { object: 0, side: 0, up: 0, near: 1, turn: 0, around: 12, high: 9, look: 1, open: 0, glow: 1, hour: 0.3, along: 0, shape: 0 };

/** site3d(plan): one 3D scene behind the whole page, moved by scrolling. Returns { change, set, turn, on3d }. */
window.site3d = (plan) => {
  /* What comes after the scene is no part of it, even when its maker marked it so. */
  for (const e of document.querySelectorAll('.after[data-scene], .after [data-scene]')) { e.removeAttribute('data-scene'); if (e.id && plan.sections) delete plan.sections[e.id]; }
  for (const e of document.querySelectorAll('.after .say')) e.classList.replace('say', 'said');
  /* A section that has a row belongs to the scene, also when its mark was forgotten. */
  for (const id of Object.keys(plan.sections || {})) { const e = document.getElementById(id); if (e?.tagName === 'SECTION' && !e.closest('.after') && !e.querySelector('form')) e.dataset.scene ??= ''; }
  const root = document.documentElement, sections = [...document.querySelectorAll('[data-scene]')];
  /* Words without their frame get one. */
  for (const s of sections) if (!s.querySelector('.say') && s.textContent.trim()) { const say = document.createElement('div'); say.className = 'say'; say.append(...s.childNodes); s.append(say); }
  if (sections[0] && !sections[0].querySelector('h1, h2')) console.error(`site3d: the section “${sections[0].id}” has no title. The first section has an <h1>, the others an <h2>, and then one or two sentences.`);
  const canvas = document.createElement('canvas');
  canvas.id = 'scene'; canvas.setAttribute('aria-hidden', 'true'); document.body.prepend(canvas);
  /* The colour of the room lies behind the scene, so words hold before it is drawn and where it never is. */
  const room = document.createElement('div'); room.id = 'room'; room.setAttribute('aria-hidden', 'true'); if (plan.place !== 'air') room.style.backgroundColor = plan.color || '#5f484f'; document.body.prepend(room);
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
  /* Words stay readable without any panel. Colours that hold on the room stay; others become light or dark, and where
     the room changes too much behind them, its own tone comes in softly from their side. */
  const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  /** Any colour of CSS as [red, green, blue, how solid]. */
  const rgb = (c) => { dot.clearRect(0, 0, 1, 1); dot.fillStyle = '#000'; dot.fillStyle = c; dot.fillRect(0, 0, 1, 1); const [r, g, b, a] = dot.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
  const bright = (c) => { const [r, g, b] = c.slice(0, 3).map((x) => (x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const against = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const PALE = [250, 246, 238], DARK = [22, 19, 16];
  const read = () => {
    const room = rgb(plan.color || '#5f484f').slice(0, 3);
    if (plan.place === 'air') return;
    /* The menu stands on the same room, through its own ground. */
    for (const bar of document.querySelectorAll('body > header, body > nav')) {
      if (!['fixed', 'sticky'].includes(getComputedStyle(bar).position)) continue;
      const [r, g, b, solid] = rgb(getComputedStyle(bar).backgroundColor), on = [0.67, 1.35].map((k) => bright([r, g, b].map((x, n) => x * solid + Math.min(255, room[n] * k) * (1 - solid))));
      bar.style.setProperty('--bar', `rgb(${[r, g, b].map((x, n) => Math.round(x * solid + room[n] * (1 - solid)))})`);
      const holds = (c) => Math.min(...on.map((o) => against(c, o))), ink = holds(bright(PALE)) >= holds(bright(DARK)) ? PALE : DARK;
      for (const e of bar.querySelectorAll('a, span, strong, p, h1, h2, .kit-menu')) { e.style.removeProperty('color'); if (rgb(getComputedStyle(e).backgroundColor)[3] < 0.1 && holds(bright(rgb(getComputedStyle(e).color))) < 4.8) e.style.setProperty('color', `rgb(${ink})`, 'important'); }
    }
    sections.forEach((s, i) => {
      const say = s.querySelector('.say'); if (!say) return;
      const words = [...say.querySelectorAll('*')].filter((e) => !e.closest('a, button, input, select, textarea, svg') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()));
      for (const e of [s, ...words]) { e.style.removeProperty('color'); }
      const hour = Math.min(1, Math.max(0, rows[i].hour)), lit = bright(room) * (1 - 0.3 * Math.min(1, hour * 2)) * (1 - 0.8 * Math.max(0, hour * 2 - 1)), from = lit * 0.45, sea = plan.place === 'sea', to = Math.min(1, lit * (s.classList.contains('below') ? 4.4 : sea ? 3 : 1.9)); /* the sunny floor is the brightest place */
      const holds = (c) => Math.min(against(c, from), against(c, to));
      const light = holds(bright(PALE)) >= holds(bright(DARK)), ink = light ? PALE : DARK;
      const tone = room.map((x) => Math.round(light ? x * 0.4 : x + (255 - x) * 0.55)), hard = holds(bright(ink)) < 4.5;
      /* On a phone the words stand on the water, where sun and lamps glitter. */
      if (hard || (sea && small.matches)) s.classList.add('shade');
      if (s.classList.contains('shade')) s.style.setProperty('--tone', `rgb(${tone})`);
      for (const e of words) { const own = bright(rgb(getComputedStyle(e).color)); if ((s.classList.contains('shade') ? against(own, bright(tone.map((x, n) => x * 0.84 + Math.min(255, room[n] * 1.5) * 0.16))) : holds(own)) < 4.8) e.style.setProperty('color', `rgb(${ink})`, 'important'); }
    });
  };
  /* On a phone a menu of three links or more becomes one line with a button, unless the page has its own. */
  const bar = document.querySelector('body > header, body > nav'), ways = bar ? [...bar.querySelectorAll('a[href^="#"]')].filter((a) => a.hash.length > 1 && !a.matches('[class*=logo], [class*=brand]')) : [];
  /* The menu stands over the scene, also when the page forgot to fix it, and the kit's own classes are not the page's. */
  if (bar && getComputedStyle(bar).position === 'static') { Object.assign(bar.style, { position: 'fixed', inset: '0 0 auto', zIndex: 20 }); bar.classList.add('kit-top'); }
  bar?.querySelectorAll('button.kit-menu').forEach((e) => e.remove());
  for (const e of bar ? [bar, ...bar.querySelectorAll('.kit-line, .kit-links')] : []) e.classList.remove('kit-bar', 'kit-line', 'kit-links');
  let list = ways[0]?.parentElement;
  while (list && !ways.every((a) => list.contains(a))) list = list.parentElement;
  const only = list && list !== bar && list.textContent.replace(/\s/g, '') === ways.map((a) => a.textContent).join('').replace(/\s/g, '');
  if (only && ways.length > 2 && !bar.querySelector('button, summary, [aria-expanded]')) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'kit-menu'; button.setAttribute('aria-label', 'Menu'); button.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 9h16M4 15h16"/></svg>';
    const turn = (open) => { bar.classList.toggle('kit-open', open); button.setAttribute('aria-expanded', String(open)); };
    bar.classList.add('kit-bar'); list.classList.add('kit-links'); list.id ||= 'kit-links'; button.setAttribute('aria-controls', list.id);
    for (let e = list.parentElement; e !== bar; e = e.parentElement) e.classList.add('kit-line');
    list.before(button); turn(false);
    button.addEventListener('click', () => turn(!bar.classList.contains('kit-open')));
    list.addEventListener('click', (e) => { if (e.target.closest('a')) turn(false); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && bar.classList.contains('kit-open')) { turn(false); button.focus(); } });
    addEventListener('pointerdown', (e) => { if (!bar.contains(e.target)) turn(false); });
  }
  lay(); read();
  const show = stage({
    canvas, sections, rows,
    make: () => world(canvas, plan, rows),
    draw(w, s, time, dt, calm) { const alive = w.draw(s, time, dt, calm); root.classList.add('has-3d'); return alive; },
    onFail(why) { root.classList.remove('has-3d'); root.classList.add('no-3d'); console.warn(`site3d: the page goes on without 3D. ${why?.message || why}`); },
  });
  small.addEventListener('change', () => { lay(); read(); show.aim(); show.wake(); });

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
    set(values) { for (const [k, v] of Object.entries(values)) v === null ? delete held[k] : (held[k] = v); lay(); read(); show.aim(); show.wake(); },
    turn(degrees) { show.world?.turnBy((degrees * Math.PI) / 180); show.wake(); },
  };
};
