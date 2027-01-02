/* The stage for one 3D scene behind a scrolling page. It owns what such pages need and most forget: the pixel ratio, slow
   computers, hidden tabs, less motion, a lost graphics card, and one steady link between scrolling and the scene. */
export function stage({ canvas, sections, rows, make, draw, onFail }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const names = Object.keys(rows[0]), now = { ...rows[0] }, goal = { ...rows[0] };
  const smooth = (t) => t * t * (3 - 2 * t);
  let world, ratio = Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.75 : 2), last = 0, slow = 0, counted = 0, raf = 0, dead = false;

  const fail = (why) => { if (dead) return; dead = true; cancelAnimationFrame(raf); onFail(why); };
  try { world = make(); } catch (e) { fail(e); return { wake() {}, aim() {}, state: now, get dead() { return true; } }; }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail(Error('The graphics card was lost.')); });

  /* A section holds its scene while it is read, and hands over on the way to the next one. */
  function aim() {
    const mid = innerHeight / 2;
    let at = 0;
    for (let i = 0; i < sections.length - 1; i++) {
      const a = sections[i].getBoundingClientRect(), b = sections[i + 1].getBoundingClientRect();
      const from = a.top + a.height / 2, to = b.top + b.height / 2;
      if (from > mid) break;
      at = i + Math.min(1, (mid - from) / (to - from || 1));
    }
    const i = Math.max(0, Math.min(sections.length - 2, Math.floor(at))), next = rows[i + 1] || rows[i];
    const t = calm.matches ? Math.round(at - i) : smooth(Math.min(1, Math.max(0, (at - i - 0.1) / 0.8)));
    for (const n of names) goal[n] = rows[i][n] + (next[n] - rows[i][n]) * t;
  }
  const size = () => { const r = canvas.getBoundingClientRect(); world.resize(r.width || 1, r.height || 1, ratio); };
  function frame(time) {
    raf = 0;
    if (dead || document.hidden) return;
    const dt = Math.min(0.1, (time - last) / 1000 || 0.016);
    last = time;
    let moving = false;
    const pull = calm.matches ? 1 : 1 - Math.exp(-dt * 6);
    for (const n of names) {
      const d = goal[n] - now[n];
      if (Math.abs(d) > 0.0004) { now[n] += d * pull; moving = true; } else now[n] = goal[n];
    }
    let alive = false;
    try { alive = draw(world, now, time / 1000, dt, calm.matches); } catch (e) { return fail(e); }
    /* Too slow for a while: fewer pixels, and the picture stays the same. */
    if (dt < 0.1) { counted++; slow += dt; }
    if (counted === 45) {
      if (slow / counted > 0.024 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.8); size(); try { draw(world, now, time / 1000, 0, calm.matches); } catch (e) { return fail(e); } }
      counted = slow = 0;
    }
    if (moving || (alive && !calm.matches)) wake(); else last = 0;
  }
  const wake = () => { if (!raf && !dead) raf = requestAnimationFrame(frame); };
  size(); aim(); Object.assign(now, goal);
  addEventListener('scroll', () => { aim(); wake(); }, { passive: true });
  /* A new size empties the canvas, so it is drawn again at once and never flashes. */
  new ResizeObserver(() => { if (!dead) { size(); aim(); cancelAnimationFrame(raf); frame(performance.now()); } }).observe(canvas);
  document.addEventListener('visibilitychange', () => { last = counted = slow = 0; wake(); });
  calm.addEventListener('change', () => { aim(); wake(); });
  wake();
  return { wake, aim, state: now, world, get dead() { return dead; } };
}
