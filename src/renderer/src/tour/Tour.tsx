import { ArrowRight, Check, Clapperboard, Footprints, List, Map as MapIcon, MessageSquarePlus, Rocket, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Markdown } from '../components/Markdown';
import { Button, IconButton } from '../components/ui';
import { isStill, Milo } from '../mascot/Milo';
import type { Look, Move } from '../mascot/sprite';
import { Stage } from './art';
import { DAY_FROM, FILMS, INTRO_SECONDS, map, mapGround, mapPlace, mapWalk, WORDS, type FilmName, type MapState, type Said } from './films';
import { keep, kept } from './start';
import { DESKTOP, PHONE, SHORT_DESKTOP, SHORT_PHONE, TOUCH, type Before, type Chapter, type Stop } from './stops';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Draws a stage again and again while it can be seen. `draw` gets seconds since the start; true ends it. */
function useStage(draw: (s: Stage, t: number) => boolean | void, W: number, H: number, px: number, still: number | null = null) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(draw);
  latest.current = draw;
  useLayoutEffect(() => {
    const el = canvas.current!, pen = el.getContext('2d')!, s = new Stage(W, H), ratio = Math.max(1, Math.round((window.devicePixelRatio || 1) * px));
    el.width = W * ratio;
    el.height = H * ratio;
    let from = performance.now(), frame = 0, last = 0, over = false;
    const paint = (t: number) => {
      over = latest.current(s, t) === true;
      s.show(pen, ratio);
    };
    const tick = (now: number) => {
      if (over) return;
      frame = requestAnimationFrame(tick);
      if (now - last < 30) return;
      // A window in the background does not use up the film.
      if (now - last > 400 && last) from += now - last;
      last = now;
      paint(Math.max(0, now - from) / 1000);
    };
    const quiet = isStill() && still !== null;
    if (quiet) {
      paint(still);
      // Logos are pictures, which may come a moment later.
      setTimeout(() => paint(still), 250);
    } else frame = requestAnimationFrame(tick);
    const watch = new MutationObserver(() => (s.recolour(), quiet && paint(still)));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme'] });
    return () => (cancelAnimationFrame(frame), watch.disconnect());
  }, [W, H, px, still]);
  return canvas;
}
function Film({ name, W, H, px, said = {} }: { name: FilmName; W: number; H: number; px: number; said?: Said }) {
  const film = FILMS[name];
  const clock = useRef(0);
  const at = useRef<{ answer?: string; at: number }>({ at: 0 });
  const canvas = useStage((s, t) => {
    clock.current = t;
    if (said.answer !== at.current.answer) at.current = { answer: said.answer, at: t };
    const still = isStill();
    s.forgetLate();
    film.draw(s, 'once' in film ? t : t % film.seconds, { answer: said.answer, at: still ? t - 9 : at.current.at });
    return 'once' in film && t > film.seconds;
  }, W, H, px, said.answer ? film.still + 0.001 * said.answer.length : film.still);
  return <canvas ref={canvas} aria-hidden="true" style={{ width: W * px, height: H * px }} />;
}
/** The whole window in art pixels. */
function useWhole() {
  const size = () => {
    const w = innerWidth, h = innerHeight, px = w > h ? Math.max(2, Math.round(h / 215)) : Math.max(2, Math.round(w / 130));
    return { W: Math.ceil(w / px), H: Math.ceil(h / px), px, w, h };
  };
  const [now, set] = useState(size);
  useEffect(() => {
    const put = () => set(size());
    addEventListener('resize', put);
    return () => removeEventListener('resize', put);
  }, []);
  return now;
}

/** The opening. It ends by opening onto Milo itself. */
function Opening({ done }: { done: () => void }) {
  const { W, H, px } = useWhole();
  const [word, setWord] = useState(-1);
  const [day, setDay] = useState(false);
  const end = useRef(done);
  end.current = done;
  const over = useRef(false);
  const canvas = useStage((s, t) => {
    s.forgetLate();
    FILMS.intro.draw(s, t);
    setDay(t > DAY_FROM);
    setWord(WORDS.findIndex((w) => t >= w.from && t < w.to));
    if (t > INTRO_SECONDS && !over.current) return (over.current = true), end.current(), true;
  }, W, H, px);
  return (
    <div className="tour-film">
      <canvas ref={canvas} aria-hidden="true" style={{ width: W * px, height: H * px }} />
      <p className={`tour-words${day ? ' is-day' : ''}`} aria-live="polite">{word >= 0 && <span key={word}>{WORDS[word].text.split(' ').map((w, i) => <i key={i} style={{ animationDelay: `${i * 70}ms` }}>{w} </i>)}</span>}</p>
      <Button className="tour-skip" onClick={done}>Skip</Button>
    </div>
  );
}

/** The way through Milo. He runs to the next stop, and every stop can be chosen. */
function Way({ chapters, from, to, done, go, close }: { chapters: Chapter[]; from: number; to: number; done: string[]; go: (i: number) => void; close: () => void }) {
  const { W, H, px, w } = useWhole();
  const [target, setTarget] = useState(to);
  const [list, setList] = useState(false);
  const open = useRef(false);
  open.current = list;
  const clock = useRef(0);
  const state = useRef<MapState>({ signs: [], from, to, since: 0, done: 0 });
  state.current.signs = chapters.map((c) => c.sign);
  state.current.done = chapters.findIndex((c) => !done.includes(c.id)) < 0 ? chapters.length : chapters.findIndex((c) => !done.includes(c.id));
  const names = useRef<HTMLOListElement>(null);
  const start = useRef(go);
  start.current = go;
  const gone = useRef(false);
  const leave = (i: number) => {
    if (gone.current) return;
    gone.current = true;
    start.current(i);
  };
  const canvas = useStage((s, t) => {
    clock.current = t;
    const m = state.current;
    s.forgetLate();
    map(s, t, m, t);
    const place = mapPlace(W, m.signs.length, mapWalk(m, t));
    [...(names.current?.children || [])].forEach((li, i) => ((li as HTMLElement).style.transform = `translate(${place.x(i) * px}px, ${(mapGround(H) + 26) * px}px) translateX(-50%)`));
    // He is there: a breath, and on it goes. Those who want no movement press the button.
    if (!open.current && !isStill() && mapWalk(m, t) === m.to && t - m.since > 3.4 + (m.from === m.to ? 1 : 0)) leave(m.to);
  }, W, H, px, isStill() ? 9 : null);
  const choose = (i: number) => {
    if (i === target) return leave(i);
    const m = state.current;
    m.from = mapWalk(m, clock.current);
    m.to = i;
    m.since = clock.current;
    setTarget(i);
    if (isStill()) leave(i);
  };
  return (
    <div className="tour-map">
      <canvas ref={canvas} aria-hidden="true" style={{ width: W * px, height: H * px }} />
      <div className="tour-map-head" key={target}>
        <p>{target + 1} of {chapters.length}</p>
        <h2>{chapters[target].name}</h2>
        <div>
          <Button variant="primary" className="tour-go" onClick={() => leave(target)}>Go <ArrowRight size={16} aria-hidden="true" /></Button>
          <Button onClick={() => setList(true)}><List size={16} aria-hidden="true" /> All parts</Button>
        </div>
      </div>
      <ol ref={names} className={w < 700 ? 'is-narrow' : undefined}>
        {chapters.map((c, i) => <li key={c.id}><button type="button" aria-current={i === target ? 'step' : undefined} onClick={() => choose(i)}>{c.name}{done.includes(c.id) && <Check size={13} aria-label="done" />}</button></li>)}
      </ol>
      {list && (
        <div className="tour-parts" role="dialog" aria-label="All parts">
          <div className="tour-head"><h2>All parts</h2><IconButton label="Close the list" onClick={() => setList(false)}><X size={18} aria-hidden="true" /></IconButton></div>
          <ul>{chapters.map((c, i) => <li key={c.id}><button type="button" autoFocus={i === target} onClick={() => leave(i)}><span>{c.name}</span><small>{c.stops.length}</small>{done.includes(c.id) && <Check size={15} aria-label="done" />}</button></li>)}</ul>
        </div>
      )}
      <IconButton className="tour-close" label="Close the walkthrough" onClick={close}><X size={18} aria-hidden="true" /></IconButton>
    </div>
  );
}

type Box = { x: number; y: number; w: number; h: number };
const partsOf = (selector?: string) => (selector ? selector.split(' || ').flatMap((one) => [...document.querySelectorAll<HTMLElement>(one)]) : []);
const boxOf = (selector?: string): Box | null => {
  for (const el of partsOf(selector)) {
    const r = el.getBoundingClientRect();
    const x = Math.max(0, r.left), y = Math.max(0, r.top), w = Math.min(innerWidth, r.right) - x, h = Math.min(innerHeight, r.bottom) - y;
    if (w > 4 && h > 4) return { x, y, w, h };
  }
  return null;
};
/** Where the popup stands: beside what is lit, never on it while there is room. `up` is the room Milo needs on top of it. */
function beside(at: Box | null, w: number, h: number, up: number): { x: number; y: number } {
  const W = innerWidth, H = innerHeight, m = W < 600 ? 12 : 20, gap = 26;
  const fitX = (x: number) => Math.min(W - w - m, Math.max(m, x)), fitY = (y: number) => Math.min(H - h - m, Math.max(m + up, y));
  if (!at) return { x: fitX((W - w) / 2), y: fitY((H - h + up) / 2) };
  const cx = at.x + at.w / 2 - w / 2, cy = at.y + at.h / 2 - (h + up) / 2 + up;
  if (at.y + at.h + gap + up + h + m <= H) return { x: fitX(cx), y: at.y + at.h + gap + up };
  if (at.y - gap - h - up >= m) return { x: fitX(cx), y: at.y - gap - h };
  if (at.x + at.w + gap + w + m <= W) return { x: at.x + at.w + gap, y: fitY(cy) };
  if (at.x - gap - w >= m) return { x: at.x - gap - w, y: fitY(cy) };
  // No room anywhere. A whole page on a phone: below, so that its name and its first lines stay in sight.
  if (W < 600 && at.h > H * 0.4 && at.y < H * 0.45) return { x: fitX(cx), y: fitY(H) };
  // Else in the corner that hides the least of it.
  return { x: fitX(at.x + at.w - w - 24), y: fitY(at.y > H - at.y - at.h ? m + up : at.h > H * 0.6 && W >= 600 ? at.y + 90 + up : H) };
}

/** What is lit has to be in the window: a long page moves there. */
function bring(selector?: string) {
  const el = partsOf(selector).find((e) => e.getBoundingClientRect().width > 4);
  const r = el?.getBoundingClientRect();
  if (!el || !r || (r.top >= 40 && r.bottom <= innerHeight - 40)) return;
  el.scrollIntoView({ block: r.height > innerHeight * 0.55 ? 'start' : 'center', behavior: 'instant' });
}
const press = (selector?: string) => (document.querySelector<HTMLElement>(selector || '-') || undefined)?.click();
async function prepare(before: Before | undefined, phone: boolean, at?: string) {
  // What an earlier stop opened is closed again, unless this one is about it.
  if (!(before?.open && boxOf(at)?.w) && document.querySelector('.anchored-popover')) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  if (!before) return;
  if (phone && before.menu !== true && document.querySelector('.phone-drawer')?.closest('.is-open, [data-open="true"]')) press('.phone-veil');
  if (before.newChat) press('.new-chat-action');
  if (before.page) window.dispatchEvent(new CustomEvent(phone ? 'milo:open-place' : 'milo:go', { detail: { page: before.page, section: before.settings, target: before.inside && `[data-page="${before.inside}"]` } }));
  else if (before.settings) window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: before.settings, target: before.inside && `[data-page="${before.inside}"]` } }));
  if (before.newChat || before.page || before.settings) await wait(320);
  const button = before.press ? document.querySelector(before.press) : null;
  if (button && button.getAttribute('aria-pressed') !== 'true') (press(before.press), await wait(260));
  if (before.open && !boxOf(at)) (press(before.open), await wait(260));
  if (before.menu && (boxOf('.phone-drawer')?.w || 0) < 60) (press('.icon-button[aria-label="Open menu"]'), await wait(420));
}

function Walk({ chapter, first, phone, next, back, close, here }: { chapter: Chapter; first: number; phone: boolean; next: () => void; back: (() => void) | null; close: () => void; here: (stop: number) => void }) {
  const [n, setN] = useState(first);
  const told = useRef(here);
  told.current = here;
  useEffect(() => told.current(n), [n]);
  const stop: Stop = chapter.stops[n];
  const small = phone || innerWidth < 600, size = small ? 2 : 3;
  const up = 27 * size;
  const veil = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null), card = useRef<HTMLDivElement>(null), he = useRef<HTMLDivElement>(null), shield = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  const [runs, setRuns] = useState<'left' | 'right' | null>(null);
  const [answer, setAnswer] = useState<'yes' | 'no' | undefined>();
  const [touched, setTouched] = useState(false);
  const [cheer, setCheer] = useState(false);
  const spot = useRef<{ x: number; y: number } | null>(null);
  const turn = useRef(0);
  const goOn = useCallback(() => (n + 1 < chapter.stops.length ? setN(n + 1) : next()), [n, chapter, next]);
  const goBack = n > 0 ? () => setN(n - 1) : back;

  // The light over the page follows what it shows, also while that still moves.
  const ready = useRef(false);
  useEffect(() => {
    let frame = 0, now: Box | null = null, was = 0;
    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      const k = isStill() ? 1 : 1 - Math.exp(-Math.min(60, time - was) / 85);
      was = time;
      const aim = ready.current ? boxOf(stop.at) : null, pad = 7;
      const to = aim ? { x: aim.x - pad, y: aim.y - pad, w: aim.w + pad * 2, h: aim.h + pad * 2 } : { x: innerWidth / 2, y: innerHeight / 2, w: 0, h: 0 };
      // From nothing it opens where it is needed.
      if (!now || (now.w < 2 && aim)) now = aim ? { x: to.x + to.w / 2, y: to.y + to.h / 2, w: 3, h: 3 } : to;
      if (!aim) now = { x: now.x + now.w * k * 0.5, y: now.y + now.h * k * 0.5, w: now.w * (1 - k), h: now.h * (1 - k) };
      else now = { x: now.x + (to.x - now.x) * k, y: now.y + (to.y - now.y) * k, w: now.w + (to.w - now.w) * k, h: now.h + (to.h - now.h) * k };
      const { x, y, w, h } = now, r = Math.min(20, w / 2, h / 2), W = innerWidth, H = innerHeight;
      if (veil.current) veil.current.style.clipPath = w < 3 ? 'none' : `path(evenodd,"M0 0H${W}V${H}H0ZM${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z")`;
      for (const el of [ring.current, shield.current]) if (el) Object.assign(el.style, { transform: `translate(${x}px, ${y}px)`, width: `${w}px`, height: `${h}px`, opacity: w < 3 ? '0' : '1' });
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [stop]);

  const place = useCallback(() => {
    const el = card.current!, to = beside(boxOf(stop.at), el.offsetWidth, el.offsetHeight, up);
    el.style.left = `${to.x}px`;
    el.style.top = `${to.y}px`;
    // His feet stand on the edge of the popup.
    return { x: to.x + 14, y: to.y - 29 * size };
  }, [stop, up, size]);
  const stand = (to: { x: number; y: number }, ms: number) => {
    const el = he.current!, from = spot.current;
    spot.current = to;
    el.style.transform = `translate(${to.x}px, ${to.y}px)`;
    if (!from || !ms) return;
    const far = Math.hypot(to.x - from.x, to.y - from.y), hop = Math.min(120, 26 + far * 0.16), steps = 14;
    return el.animate(Array.from({ length: steps + 1 }, (_, i) => { const k = i / steps, e = k * k * (3 - 2 * k); return { transform: `translate(${from.x + (to.x - from.x) * e}px, ${from.y + (to.y - from.y) * e - Math.sin(k * Math.PI) * hop}px)` }; }), { duration: ms, easing: 'linear' }).finished.catch(() => {});
  };
  // One stop after another: the popup goes, Milo runs, the popup comes.
  useEffect(() => {
    const mine = ++turn.current, mineStill = () => mine === turn.current;
    setShown(false);
    setAnswer(undefined);
    setTouched(false);
    setCheer(false);
    void (async () => {
      await wait(spot.current ? 150 : 0);
      ready.current = false;
      await prepare(stop.before, phone, stop.at);
      // What a page needs to appear may take a moment.
      for (let i = 0; i < 24 && stop.at && mineStill() && !boxOf(stop.at); i++) await wait(90);
      if (mineStill()) bring(stop.at);
      if (!mineStill()) return;
      // Always on top, also over a menu that Milo itself has just opened.
      const top = card.current!.closest<HTMLElement>('[popover]')!;
      top.hidePopover();
      top.showPopover();
      ready.current = true;
      await wait(30);
      const from = spot.current, to = place();
      if (from && !isStill()) {
        const far = Math.hypot(to.x - from.x, to.y - from.y);
        setRuns(to.x < from.x ? 'left' : 'right');
        await stand(to, Math.min(950, 380 + far * 0.7));
      } else stand(to, 0);
      if (!mineStill()) return;
      setRuns(null);
      // The page may have moved below him in the meantime.
      stand(place(), 0);
      setShown(true);
      card.current?.querySelector<HTMLElement>('.tour-next')?.focus({ preventScroll: true });
    })();
    return () => void turn.current++;
  }, [stop]);
  useEffect(() => {
    const again = () => card.current && turn.current && stand(place(), 0);
    addEventListener('resize', again);
    const watch = new ResizeObserver(() => shown && again());
    watch.observe(card.current!);
    return () => (removeEventListener('resize', again), watch.disconnect());
  }, [place, shown]);
  // The user does it in the real window, and the walk goes on by itself.
  useEffect(() => {
    if (!stop.press || !shown) return;
    const done = (e: MouseEvent) => {
      if (!(e.target as Element).closest?.(stop.press!)) return;
      setCheer(true);
      const mine = turn.current;
      setTimeout(() => mine === turn.current && goOn(), stop.press === '.day-night' ? 2600 : 650);
    };
    document.addEventListener('click', done, true);
    return () => document.removeEventListener('click', done, true);
  }, [stop, shown, goOn]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!e.isTrusted || (e.key !== 'Escape' && (e.target as Element).matches?.('input, textarea'))) return;
      if (e.key === 'Escape') (e.stopPropagation(), close());
      else if (e.key === 'ArrowRight' && shown) goOn();
      else if (e.key === 'ArrowLeft' && shown) goBack?.();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [shown, goOn, goBack, close]);

  const wide = stop.live === 'answer', art = small ? Math.floor((Math.min(innerWidth, 440) - 24 - 28) / 2.5) : 124;
  const act: [Move, Look?] = runs ? ['run'] : cheer || (touched && wide) || answer === 'yes' ? ['yay'] : answer === 'no' ? ['salute'] : shown ? stop.act || ['talk'] : ['idle'];
  return (
    <>
      <div ref={veil} className={`tour-veil${cheer && stop.press === '.day-night' ? ' is-away' : ''}`} />
      <div ref={shield} className="tour-shield" hidden={Boolean(stop.press) && shown} />
      <div ref={ring} className={`tour-ring${stop.press && shown ? ' is-asking' : ''}`} aria-hidden="true" />
      <div ref={card} className={`tour-card${shown ? ' is-shown' : ''}${wide ? ' is-wide' : ''}`} role="dialog" aria-modal="false" aria-labelledby="tour-title" aria-describedby="tour-text">
        <div className="tour-head">
          <span>{chapter.name}</span>
          <IconButton label="Close the walkthrough" onClick={close}><X size={16} aria-hidden="true" /></IconButton>
        </div>
        {stop.film && <div className="tour-scene"><Film key={`${chapter.id}${n}`} name={stop.film} W={art} H={66} px={small ? 2.5 : 3} said={{ answer }} /></div>}
        <h2 id="tour-title">{stop.title}</h2>
        <p id="tour-text">{answer === 'yes' ? 'Done. Only after your yes.' : answer === 'no' ? 'Then it stays as it was. You can also tell the agent what to do instead.' : stop.text}</p>
        {!answer && stop.steps && <ol className="tour-list is-steps">{stop.steps.map((x, i) => <li key={x}><b aria-hidden="true">{i + 1}</b><span>{x}</span></li>)}</ol>}
        {!answer && stop.points && <ul className="tour-list">{stop.points.map(([word, what]) => <li key={word}><strong>{word}</strong><span>{what}</span></li>)}</ul>}
        {wide && <div className="tour-live" onInput={() => setTouched(true)}><Markdown content={TOUCH} /></div>}
        {stop.live === 'approve' && !answer && (
          <div className="tour-practice"><code>Change menu.html</code><Button onClick={() => setAnswer('no')}>Not now</Button><Button variant="primary" onClick={() => setAnswer('yes')}>Allow once</Button></div>
        )}
        <div className="tour-foot">
          <span className="tour-steps" role="img" title={`${n + 1} of ${chapter.stops.length}`} aria-label={`Step ${n + 1} of ${chapter.stops.length}`}>{chapter.stops.length > 7 ? `${n + 1} of ${chapter.stops.length}` : chapter.stops.map((_, i) => <i key={i} className={i < n ? 'is-past' : i === n ? 'is-now' : undefined} />)}</span>
          {goBack && <Button variant="ghost" onClick={goBack}>Back</Button>}
          {stop.press && !cheer ? <><strong className="tour-say">{stop.say}</strong><Button variant="ghost" className="tour-next" onClick={goOn}>Next</Button></> : <Button variant={stop.live === 'approve' && !answer ? 'ghost' : 'primary'} className="tour-next" onClick={goOn}>Next</Button>}
        </div>
      </div>
      <div ref={he} className={`tour-milo${runs ? ' is-running' : ''}`}><span style={runs === 'left' ? { transform: 'scaleX(-1)' } : undefined}><Milo move={act[0]} look={act[1]} size={size} /></span></div>
    </>
  );
}

type Phase = { at: 'film' } | { at: 'ask' } | { at: 'map'; from: number; to: number } | { at: 'walk'; i: number; stop: number } | { at: 'end' };
/** The walkthrough for a new user. It lies over Milo and changes nothing in it, apart from light and dark when the user presses that. */
export function Tour({ phone = false }: { phone?: boolean }) {
  const all = phone ? PHONE : DESKTOP, few = phone ? SHORT_PHONE : SHORT_DESKTOP;
  const [phase, setPhase] = useState<Phase | null>(null);
  const [short, setShort] = useState(false);
  const [done, setDone] = useState<string[]>([]);
  const top = useRef<HTMLDivElement>(null);
  const chapters = useMemo(() => (short ? few : all), [short, few, all]);
  const whole = useWhole();
  useEffect(() => {
    const open = (e: Event) => {
      const id = (e as CustomEvent<{ chapter?: string }>).detail?.chapter, i = all.findIndex((c) => c.id === id);
      setDone(kept().done);
      setShort(false);
      setPhase(i >= 0 ? { at: 'map', from: i, to: i } : isStill() ? { at: 'ask' } : { at: 'film' });
    };
    window.addEventListener('milo:tour', open);
    return () => window.removeEventListener('milo:tour', open);
  }, [all]);
  useLayoutEffect(() => {
    if (phase && top.current && !top.current.matches(':popover-open')) top.current.showPopover();
  }, [phase]);
  if (!phase) return null;
  const close = () => {
    keep({ seen: true });
    setPhase(null);
  };
  const start = (basics: boolean) => {
    setShort(basics);
    setPhase({ at: 'map', from: 0, to: 0 });
  };
  const finished = (i: number) => {
    const list = [...new Set([...done, chapters[i].id])];
    setDone(list);
    keep({ done: list, at: i + 1 < chapters.length ? { short, chapter: chapters[i + 1].id, stop: 0 } : null });
    setPhase(i + 1 < chapters.length ? { at: 'map', from: i, to: i + 1 } : { at: 'end' });
  };
  // Where somebody stopped, unless that was at the very start.
  const last = phase.at === 'ask' ? kept().at : null, lastIn = last && (last.short ? few : all), lastAt = lastIn ? lastIn.findIndex((c) => c.id === last!.chapter) : -1;
  const again = lastIn && lastAt >= 0 && (lastAt || last!.stop) ? { name: lastIn[lastAt].name, go: () => (setShort(last!.short), setPhase({ at: 'walk', i: lastAt, stop: Math.min(last!.stop, lastIn[lastAt].stops.length - 1) })) } : null;
  const count = (of: Chapter[]) => of.reduce((n, c) => n + c.stops.length, 0);
  const begin = (what: 'chat' | 'milo' | 'videos') => {
    close();
    void prepare(what === 'videos' ? { page: 'videos' } : phone ? { page: what === 'milo' ? 'milo' : 'start' } : { newChat: true, press: what === 'milo' ? '.interface-mode button:nth-child(3)' : undefined }, phone);
  };
  return (
    <div ref={top} popover="manual" className={`tour${phone ? ' for-phone' : ''}`} data-at={phase.at}>
      {phase.at === 'film' && <Opening done={() => setPhase({ at: 'ask' })} />}
      {phase.at === 'ask' && (
        <div className="tour-middle">
          <div className="tour-veil is-plain" />
          <div className="tour-big" role="dialog" aria-labelledby="tour-ask">
            <Milo move="wave" size={phone ? 4 : 5} />
            <h2 id="tour-ask">Shall I show you around?</h2>
            <p>You can stop at any time and go on later from the same place.</p>
            {again && <Button variant="primary" className="tour-again" autoFocus onClick={again.go}>Go on with “{again.name}” <ArrowRight size={16} aria-hidden="true" /></Button>}
            <ul className="is-two">
              <li><button type="button" autoFocus={!again} onClick={() => start(true)}><Footprints size={22} aria-hidden="true" />The basics<small>{count(few)} short steps, one look at each thing</small></button></li>
              <li><button type="button" onClick={() => start(false)}><MapIcon size={22} aria-hidden="true" />Everything in detail<small>{all.length} parts, {count(all)} steps. Choose any part.</small></button></li>
            </ul>
            <div><Button variant="ghost" onClick={close}>I’ll look around myself</Button></div>
          </div>
        </div>
      )}
      {phase.at === 'map' && <Way key={`${phase.from}-${phase.to}`} chapters={chapters} from={phase.from} to={phase.to} done={done} go={(i) => setPhase({ at: 'walk', i, stop: 0 })} close={close} />}
      {phase.at === 'walk' && (
        <Walk key={chapters[phase.i].id} chapter={chapters[phase.i]} first={phase.stop} phone={phone} close={close} here={(stop) => keep({ at: { short, chapter: chapters[phase.i].id, stop } })} next={() => finished(phase.i)}
          back={phase.i ? () => setPhase({ at: 'walk', i: phase.i - 1, stop: chapters[phase.i - 1].stops.length - 1 }) : null} />
      )}
      {phase.at === 'end' && (
        <div className="tour-middle">
          <div className="tour-veil is-plain" />
          <div className="tour-confetti"><Film name="party" W={whole.W} H={whole.H} px={whole.px} /></div>
          <div className="tour-big" role="dialog" aria-labelledby="tour-end">
            <Milo move="yay" look="crown" size={phone ? 4 : 5} />
            <h2 id="tour-end">You know your way now</h2>
            <p>If you get stuck, press “Ask Milo how” on the start page. What shall we do first?</p>
            <ul>
              <li><button type="button" autoFocus onClick={() => begin('chat')}><MessageSquarePlus size={20} aria-hidden="true" />Ask something</button></li>
              <li><button type="button" onClick={() => begin('milo')}><Rocket size={20} aria-hidden="true" />Build something</button></li>
              <li><button type="button" onClick={() => begin('videos')}><Clapperboard size={20} aria-hidden="true" />Make a video</button></li>
            </ul>
            <div>{short && <Button onClick={() => start(false)}>Show me everything in detail</Button>}<Button variant="ghost" onClick={close}>Close</Button></div>
          </div>
        </div>
      )}
    </div>
  );
}
