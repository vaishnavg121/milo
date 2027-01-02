import { ChevronLeft, ChevronRight, ExternalLink, LayoutGrid, Orbit, Pause, Play, Search, SlidersHorizontal, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { BRAIN_KINDS, type BrainView } from '../../../shared/brain';
import { brainData, type BrainData, type Dot } from '../brain/form';
import { colours, stage, type ColourBy, type Shown, type Stage } from '../brain/stage';
import { ALL, GROUPS, NOTES, type Place } from '../brain/inside';
import { BrainFacts } from '../components/BrainFacts';
import { ConnectObsidian } from '../components/ConnectObsidian';
import { DayNight } from '../components/DayNight';
import { useBattery } from '../components/MovingBackground';
import { Button, Empty, IconButton } from '../components/ui';
import { onPhone } from '../device';
import { request, useMilo } from '../state';

const PICTURES = import.meta.glob<string>('../assets/brain/*.webp', { eager: true, query: '?url', import: 'default' });
const pictureOf = (id: string) => PICTURES[`../assets/brain/${id}.webp`];
const ONE = ['Topic', 'Note', 'Project', 'Day', 'Chat'];
const BY: [ColourBy, string, string][] = [
  ['subject', 'Subject', ''],
  ['kind', 'Kind', 'Each layer has its own colour.'],
  ['age', 'Age', 'The brighter, the newer.'],
  ['see', 'Who can see it', 'Bright: Milo may give it to agents, as your vault’s settings say. Grey: only you.'],
];
/** What the page remembers on this device. */
type Kept = { design: string; by: ColourBy; kinds: boolean[]; links: boolean; names: boolean; move: boolean; apart: boolean };
const FIRST: Kept = { design: 'nebula', by: 'subject', kinds: [true, true, true, true, true], links: true, names: true, move: true, apart: false };
const kept = (): Kept => {
  try {
    const k = { ...FIRST, ...(JSON.parse(localStorage.getItem('milo.brain') || '{}') as Partial<Kept>) };
    return BY.some(([by]) => by === k.by) && k.kinds.length === 5 ? k : FIRST;
  } catch {
    return FIRST;
  }
};
const dayOf = (first: string, day: number) => new Date(Date.parse(`${first}T12:00:00Z`) + Math.round(day) * 86_400_000).toLocaleDateString([], { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
const count = (n: number, one: string) => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`;

/** The note that the user asked for in Obsidian, until the picture shows it. */
let wanted = 0, wantedAt = 0;
export function wantNote(id: number) {
  wanted = id;
  wantedAt = Date.now();
  window.dispatchEvent(new Event('milo:brain-note'));
}
/** The user's notes as a picture that moves. Nobody but the user sees it. */
export function BrainPage() {
  const [view, setView] = useState<BrainView | null>(null);
  const [error, setError] = useState('');
  const known = useRef('');
  const read = useCallback(() => {
    void request('brain.view', undefined).then(
      (v) => {
        // The same notes again: the picture goes on as it is.
        const now = JSON.stringify(v);
        setError('');
        if (now === known.current) return;
        known.current = now;
        setView(v);
      },
      (e: Error) => setError(/unknown|not allowed|operation/i.test(e.message) && onPhone ? 'This needs the newest Milo on your computer.' : e.message),
    );
  }, []);
  useEffect(() => {
    read();
    return window.milo?.onPush?.((p) => p.type === 'brain' && read());
  }, [read]);
  // A phone is not told when the reading has ended.
  const waiting = onPhone && (view?.reading || Boolean(error));
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(read, 3000);
    return () => clearInterval(timer);
  }, [waiting, read]);
  const shown = useMemo(() => view && { ...view, reading: false }, [view]);
  const same = useRef<{ key: string; data: BrainData } | null>(null);
  const [joining, setJoining] = useState(false);
  const [knowing, setKnowing] = useState(false);
  // It keeps its place on the page while the first notes come in, or it would begin anew.
  const steps = joining && <ConnectObsidian from={view?.state === 'none' ? 'start' : 'folders'} close={() => (setJoining(false), read())} />;
  if (!view || !shown) return <div className="brain is-empty">{error ? <p role="alert">{error}</p> : <p role="status" className="muted">Opening your second brain…</p>}</div>;
  const factsBox = knowing && <BrainFacts close={() => setKnowing(false)} />;
  let page;
  if (!view.notes.length)
    page = (
      <div className="brain is-empty">
        <Empty
          icon={<Orbit size={28} aria-hidden="true" />}
          title={view.reading ? 'Reading your notes' : view.state === 'away' ? 'Your vault cannot be reached right now' : 'Your second brain'}
          action={view.reading || view.state === 'away' || onPhone ? undefined : <Button variant="primary" onClick={() => setJoining(true)}>{view.state === 'none' ? 'Connect your vault' : 'Choose folders'}</Button>}
        >
          {view.reading
            ? 'The first time takes a moment. Titles, days, links and a list of words for the search are kept, only on this computer.'
            : view.state === 'away'
              ? 'The picture comes back with the folder.'
              : view.state === 'none'
                ? `All notes of your Obsidian vault in one moving picture, with the links between them. Only you see it.${onPhone ? ' Connect the vault in Milo on your computer.' : ''}`
                : view.state === 'folders'
                  ? `Choose what the picture shows.${onPhone ? ' You do that in Milo on your computer.' : ''}`
                  : 'There are no notes in the folders that you chose.'}
        </Empty>
      </div>
    );
  else {
    const key = JSON.stringify(shown);
    if (same.current?.key !== key) same.current = { key, data: brainData(shown) };
    page = <Picture data={same.current.data} reread={read} join={() => setJoining(true)} know={() => setKnowing(true)} />;
  }
  return <>{page}{steps}{factsBox}</>;
}

function Picture({ data, reread, join, know }: { data: BrainData; reread: () => void; join: () => void; know: () => void }) {
  const { look, data: milo, notify } = useMilo();
  const battery = useBattery();
  const canvas = useRef<HTMLCanvasElement>(null), names = useRef<HTMLDivElement>(null), root = useRef<HTMLDivElement>(null);
  const play = useRef<Stage | null>(null);
  const [keep, setKeep] = useState(kept);
  const [until, setUntil] = useState(data.days);
  const [growing, setGrowing] = useState(false);
  const [find, setFind] = useState('');
  const [texts, setTexts] = useState<number[] | null>(null);
  const [pick, setPick] = useState(-1);
  const [place, setPlace] = useState<Place>(ALL);
  const go = (to: Place) => (setPick(-1), setPlace(to));
  const [open, setOpen] = useState<'' | 'options' | 'designs'>('');
  /** Turned off where the browser cannot draw: the lists stay. After a graphics driver starts anew, a new canvas is made. */
  const [can, setCan] = useState(true);
  const [round, setRound] = useState(0);
  // New notes came while the page was open: the picture is made anew, and the chosen note stays chosen.
  const [last, setLast] = useState(data);
  if (last !== data) {
    const id = last.dots[pick]?.id;
    setLast(data);
    setRound((n) => n + 1);
    setUntil(data.days);
    setGrowing(false);
    setPick(id ? data.dots.findIndex((n) => n.id === id) : -1);
    setPlace(ALL);
    setTexts(null);
  }
  const calm = milo.preferences.motion === 'reduced' || document.documentElement.dataset.reducedMotion === 'true';
  const words = find.trim();
  // Titles are searched here and at once, the texts of the notes a moment later on the computer.
  useEffect(() => {
    setTexts(null);
    if (words.length < 2) return;
    let old = false;
    const timer = setTimeout(() => void request('brain.find', { words, notes: data.dots.length }).then((hits) => old || (hits ? setTexts(hits) : reread()), () => old || setTexts([])), 220);
    return () => ((old = true), clearTimeout(timer));
  }, [words, data, reread]);
  const hits = useMemo(() => (words.length < 2 ? null : [...new Set([...data.inside.search(words), ...(texts || [])])]), [words, texts, data]);
  const found = useMemo(() => hits && new Set(hits), [hits]);
  const where = useMemo(() => (hits ? data.inside.places(hits) : []), [hits, data]);
  const shown: Shown = useMemo(() => ({ by: keep.by, kinds: keep.kinds, links: keep.links, names: keep.names, move: keep.move, apart: keep.apart, until, found, pick, place }), [keep, until, found, pick, place]);
  const now = useRef({ shown, look, calm });
  now.current = { shown, look, calm };
  const change = (to: Partial<Kept>) =>
    setKeep((was) => {
      const next = { ...was, ...to };
      localStorage.setItem('milo.brain', JSON.stringify(next));
      return next;
    });

  useEffect(() => {
    const free = () => {
      // A last picture may still be on its way when the page is left.
      if (!canvas.current) return { left: 0, right: 0, top: 0, bottom: 0 };
      const box = canvas.current.getBoundingClientRect(), rect = (s: string) => root.current?.querySelector(s)?.getBoundingClientRect();
      const wide = box.width >= 900, panel = wide ? rect('.brain-options') : null, foot = rect('.brain-foot');
      const top = (rect('.brain-head')?.bottom ?? box.top) - box.top + 12, bottom = Math.min(box.height - 12, foot?.height ? foot.top - box.top - 8 : box.height);
      return { left: 0, right: panel ? panel.left - box.left - 8 : box.width, top: bottom - top < 140 ? 8 : top, bottom };
    };
    // React starts an effect twice while Milo is built, and a canvas that was given up stays dark.
    if (canvas.current!.dataset.ended) return setRound((n) => n + 1);
    let made: Stage | null = null;
    try {
      made = stage(canvas.current!, names.current!, data, { free, phone: onPhone, until: (day, done) => (setUntil(day), setGrowing(!done)) }, { design: 0, ...now.current });
    } catch (e) {
      console.warn(`Milo: the second brain was not drawn: ${(e as Error).message}`);
    }
    setCan(Boolean(made));
    play.current = made;
    if (made) {
      const first = made.designs.findIndex((d) => d.id === kept().design);
      if (first > 0) made.show(first);
      Object.assign(canvas.current!, { stage: made });
    }
    const back = () => setRound((n) => n + 1);
    const el = canvas.current!;
    el.addEventListener('webglcontextrestored', back);
    return () => {
      el.dataset.ended = 'yes';
      el.removeEventListener('webglcontextrestored', back);
      made?.end();
      play.current = null;
    };
  }, [data, round]);
  useEffect(() => play.current?.set(shown), [shown]);
  useEffect(() => play.current?.look(look), [look]);
  useEffect(() => play.current?.calm(calm), [calm]);
  useEffect(() => play.current?.saving(battery === 'low'), [battery]);
  useEffect(() => play.current?.wake(), [open]);

  const designs = play.current?.designs || [];
  const at = Math.max(0, designs.findIndex((d) => d.id === keep.design));
  const design = designs[at];
  // The stage is made after the first drawing of the page; then its names are there.
  const [, again] = useState(0);
  useEffect(() => again((n) => n + 1), [data, round]);
  const show = (to: number) => {
    const next = designs[(to + designs.length) % designs.length];
    if (!next) return;
    go(ALL);
    change({ design: next.id });
    play.current?.show(to);
  };

  // ---- fingers, mouse and keys ----
  // The button that was pressed may be gone in the next place. Then the picture has the keys, so that Escape goes on working.
  useEffect(() => {
    if (!onPhone && document.activeElement === document.body) canvas.current?.focus({ preventScroll: true });
  }, [place, pick]);
  const back = () => (pick >= 0 ? setPick(-1) : setPlace((p) => data.inside.back(p)));
  const down = useRef(new Map<number, [number, number]>()), moved = useRef(0), gap = useRef(0);
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    down.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (down.current.size === 1) moved.current = 0;
    gap.current = 0;
    play.current?.hold(true);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const was = down.current.get(e.pointerId);
    if (!was) return play.current?.wake();
    const dx = e.clientX - was[0], dy = e.clientY - was[1];
    down.current.set(e.pointerId, [e.clientX, e.clientY]);
    moved.current += Math.abs(dx) + Math.abs(dy);
    if (down.current.size === 2) {
      const [a, b] = [...down.current.values()], far = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap.current) play.current?.zoom(far / gap.current);
      gap.current = far;
      moved.current = 99;
      return;
    }
    play.current?.turn(dx * 0.007, dy * 0.006);
  };
  const onUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!down.current.delete(e.pointerId)) return;
    gap.current = 0;
    if (down.current.size) return;
    play.current?.hold(false);
    if (moved.current > 9 || e.type === 'pointercancel') return;
    const box = e.currentTarget.getBoundingClientRect();
    const to = play.current?.tap(e.clientX - box.left, e.clientY - box.top) ?? null;
    if (typeof to === 'number') setPick(to);
    else if (to) go(to);
    else back();
  };
  // React listens to the wheel without being able to stop the page from scrolling.
  useEffect(() => {
    const el = canvas.current!;
    const wheel = (e: WheelEvent) => (e.preventDefault(), play.current?.zoom(Math.exp(-e.deltaY * 0.0012)));
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [round]);
  const onKey = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const turn = ({ ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] } as Record<string, [number, number]>)[e.key];
    if (turn) (e.preventDefault(), play.current?.turn(...turn));
    else if (e.key === '+' || e.key === '=') play.current?.zoom(1.2);
    else if (e.key === '-') play.current?.zoom(0.83);
    else if (e.key === 'Home') play.current?.home();
  };
  const escape = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    if (open) setOpen('');
    else if (pick < 0 && place.sub < 0) setFind('');
    else back();
  };
  const colour = useMemo(() => colours(look, data.subjects, keep.apart), [look, data, keep.apart]);
  const note = data.dots[pick] as Dot | undefined;
  const group = data.inside.groupAt(place);
  /** A note is shown where it lies: in its topic. */
  const show1 = (i: number) => (setPlace(data.inside.placeOf(data.dots[i])), setPick(i));
  useEffect(() => {
    const look = () => {
      // A new note may need a moment until it is in the picture. Much later it would only surprise.
      const i = wanted && Date.now() - wantedAt < 20_000 ? data.dots.findIndex((n) => n.id === wanted) : -1;
      if (i < 0) return;
      wanted = 0;
      setOpen('');
      setFind('');
      show1(i);
    };
    look();
    window.addEventListener('milo:brain-note', look);
    return () => window.removeEventListener('milo:brain-note', look);
  }, [data]);
  const inSub = place.sub >= 0 ? data.inside.groups(place.sub) : [];
  const title = group?.name || data.subjects[place.sub]?.name || design?.name || 'Second brain';
  const line = !can
    ? 'This device cannot draw the picture. All notes are in the options.'
    : group
      ? `${count(group.its.length, 'note')}${group.its.length > NOTES ? `, the ${NOTES} most useful are shown` : ''}. The ring outside is what they link to.`
      : place.sub >= 0
        ? `${count(inSub.reduce((n, g) => n + g.its.length + Number(Boolean(g.hub)), 0), 'note')} in ${inSub.length} ${data.subjects[place.sub].topics.length ? 'topics' : 'months'}. ${onPhone ? 'Tap' : 'Click'} one to go in.`
        : `${onPhone ? 'Tap' : 'Click'} a subject to go in.`;
  const bar = (
    <div className="brain-bar" role="group" aria-label="Designs and options">
      <IconButton label="Design before" onClick={() => show(at - 1)}><ChevronLeft size={20} aria-hidden="true" /></IconButton>
      <Button aria-label={`All designs, now ${design?.name || 'none'}`} aria-expanded={open === 'designs'} onClick={() => setOpen('designs')}><LayoutGrid size={17} aria-hidden="true" /> {design?.name || 'Designs'}</Button>
      <IconButton label="Next design" onClick={() => show(at + 1)}><ChevronRight size={20} aria-hidden="true" /></IconButton>
      <Button aria-expanded={open === 'options'} onClick={() => setOpen(open === 'options' ? '' : 'options')}><SlidersHorizontal size={17} aria-hidden="true" /> Options</Button>
      {!onPhone && <DayNight />}
    </div>
  );

  return (
    <div className={`brain${open === 'options' ? ' has-options' : ''}`} ref={root} onKeyDown={escape}>
      <canvas key={round} ref={canvas} className="brain-view" tabIndex={0} role="img" aria-label={`Your second brain: ${count(data.dots.length, 'note')} in ${count(data.subjects.length, 'subject')}. Drag to turn it, scroll to come closer. The names are also buttons below, and the options hold all notes as a list.`} data-design={design?.id} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onDoubleClick={() => play.current?.home()} onKeyDown={onKey} />
      <div className="brain-names" ref={names} aria-hidden="true" />
      <header className="brain-head">
        {onPhone ? <h2>{title}</h2> : <h1>{title}</h1>}
        <p>{line}</p>
      </header>
      {!onPhone && bar}
      <div className="brain-foot">
        {note ? (
          <section className="brain-card" aria-label="The chosen note" aria-live="polite">
            <IconButton label="Close" onClick={() => setPick(-1)}><X size={18} aria-hidden="true" /></IconButton>
            <h2>{note.title}</h2>
            <p>{[ONE[note.kind], data.subjects[note.sub].name, dayOf(data.first, note.day)].join(' · ')}</p>
            <div className="brain-facts">
              <div>
                <h3>Linked to</h3>
                {data.near[pick].length ? <ul>{data.near[pick].slice(0, 4).map((i) => <li key={i}><button type="button" className="link-button" onClick={() => show1(i)}>{data.dots[i].title}</button></li>)}{data.near[pick].length > 4 && <li className="muted">and {data.near[pick].length - 4} more</li>}</ul> : <p>No other note</p>}
              </div>
              <div>
                <h3>Agents</h3>
                <p>{note.open ? 'Milo may give it to an agent when it fits your message.' : 'Get nothing. Only you can open it.'}</p>
              </div>
            </div>
            {note.id > 0 && !onPhone && <Button onClick={() => void request('brain.open', { id: note.id }).catch((e: Error) => notify(e.message))}><ExternalLink size={16} aria-hidden="true" /> Open in Obsidian</Button>}
          </section>
        ) : (
          hits && place.group < 0 && (
            <section className="brain-card" aria-label="What was found">
              <h2 role="status">{hits.length ? `Yes, ${count(hits.length, 'note')} in ${count(where.length, 'place')}` : texts ? `Nothing about “${words}”` : 'Looking…'}</h2>
              <p>{hits.length ? 'Lit up in the picture. Choose a place to go there.' : texts ? 'No note has these words in its title or text.' : 'In the titles and texts of your notes.'}</p>
              {where.length > 0 && (
                <ul className="brain-hits">
                  {where.slice(0, 12).map((p) => (
                    <li key={`${p.place.sub} ${p.place.group}`}><button type="button" onClick={() => go(p.place)}><span><strong>{p.name}</strong><small>{[data.subjects[p.place.sub].name, p.best.title].filter((t) => t !== p.name).join(' · ')}</small></span><small>{p.n.toLocaleString()}</small></button></li>
                  ))}
                </ul>
              )}
            </section>
          )
        )}
        <div className="brain-dock">
          <nav aria-label="Where you are">
            {[{ name: 'All', to: ALL }, ...(place.sub >= 0 ? [{ name: data.subjects[place.sub].name, to: { sub: place.sub, group: -1, part: 0 } }] : []), ...(group && data.inside.groups(place.sub).length > 1 ? [{ name: group.name, to: place }] : [])].map(({ name, to }, i, path) => (
              <span key={i}>{i > 0 && <ChevronRight size={14} aria-hidden="true" />}<button type="button" aria-current={i === path.length - 1 ? 'page' : undefined} onClick={() => go(to)}>{name}</button></span>
            ))}
          </nav>
          <div className="brain-chips" role="group" aria-label={place.sub < 0 ? 'Subjects' : group ? 'Notes' : 'Topics'} key={`${place.sub} ${place.group} ${place.part}`}>
            {place.sub < 0
              ? data.subjects.map((s, k) => <button key={k} type="button" onClick={() => go(data.inside.into(k))}><i style={{ background: colour.subjects[k] }} aria-hidden="true" />{s.name}</button>)
              : group
                ? [...(group.hub ? [group.hub] : []), ...group.its.slice(0, NOTES)].map((n) => <button key={n.i} type="button" aria-pressed={n.i === pick} onClick={() => setPick(n.i)}>{n.title}</button>)
                : <>
                    {place.part > 0 && <button type="button" onClick={() => go({ ...place, part: place.part - 1 })}>Before</button>}
                    {data.inside.groups(place.sub).slice(place.part * GROUPS, (place.part + 1) * GROUPS).map((g) => <button key={g.key} type="button" onClick={() => go({ sub: place.sub, group: g.key, part: 0 })}>{g.name}</button>)}
                    {data.inside.groups(place.sub).length > (place.part + 1) * GROUPS && <button type="button" onClick={() => go({ ...place, part: place.part + 1 })}>More</button>}
                  </>}
          </div>
          <label className="brain-find"><Search size={17} aria-hidden="true" /><input type="search" aria-label="Is it in my notes?" value={find} placeholder="Is it in my notes?" onChange={(e) => (setFind(e.target.value.slice(0, 80)), go(ALL))} /></label>
        </div>
        {onPhone && bar}
      </div>
      {open === 'options' && (
        <aside className="brain-options" aria-label="Options">
          <header><h2>Options</h2><IconButton label="Close the options" onClick={() => setOpen('')}><X size={18} aria-hidden="true" /></IconButton></header>
          <h3 id="brain-by">Colour by</h3>
          <div className="brain-by" role="group" aria-labelledby="brain-by">
            {BY.map(([by, label]) => <Button key={by} aria-pressed={keep.by === by} onClick={() => change({ by })}>{label}</Button>)}
          </div>
          {BY.find(([by]) => by === keep.by)![2] && <p className="muted">{BY.find(([by]) => by === keep.by)![2]}</p>}
          <h3>Layers</h3>
          {BRAIN_KINDS.map((name, k) => (
            <Switch key={name} label={name} note={data.dots.filter((n) => n.kind === k).length.toLocaleString()} colour={keep.by === 'kind' ? colour.kinds[k] : undefined} on={keep.kinds[k]} set={(on) => change({ kinds: keep.kinds.map((v, i) => (i === k ? on : v)) })} />
          ))}
          {!onPhone && <Button onClick={join}>Choose folders</Button>}
          {!onPhone && <Button className="brain-know" onClick={know}>What agents may know</Button>}
          <h3>Show</h3>
          <Switch label="Links" on={keep.links} set={(links) => change({ links })} />
          <Switch label="Names" on={keep.names} set={(name) => change({ names: name })} />
          <Switch label="Movement" on={keep.move && !calm} disabled={calm} set={(move) => change({ move })} />
          {calm && <p className="muted">Milo’s settings ask for less motion.</p>}
          <Switch label="Subjects easier to tell apart" on={keep.apart} set={(apart) => change({ apart })} />
          <h3>Time</h3>
          <div className="brain-time">
            <Button disabled={!can} onClick={() => play.current?.grow()}>{growing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />} {growing ? 'Stop' : 'Grow'}</Button>
            <input type="range" aria-label="Show the notes up to this day" aria-valuetext={dayOf(data.first, until)} min={0} max={data.days} value={Math.round(until)} onChange={(e) => setUntil(Number(e.target.value))} />
          </div>
          <p className="muted">{until >= data.days ? `From ${dayOf(data.first, 0)} until now` : `Up to ${dayOf(data.first, until)}`}</p>
          <h3>All notes as a list</h3>
          <Notes data={data} found={found} colour={colour.subjects} pick={(i) => (show1(i), onPhone && setOpen(''))} />
        </aside>
      )}
      {open === 'designs' && (
        <section className="brain-designs" aria-label="All designs">
          <header><h2>All designs</h2><IconButton label="Close the designs" autoFocus onClick={() => setOpen('')}><X size={18} aria-hidden="true" /></IconButton></header>
          <div>
            {designs.map((d, i) => (
              <button key={d.id} type="button" aria-pressed={d.id === design?.id} onClick={() => (setOpen(''), show(i))}>
                <i style={{ maskImage: `url(${pictureOf(d.id)})`, WebkitMaskImage: `url(${pictureOf(d.id)})` }} aria-hidden="true" />
                <strong>{d.name}</strong>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Switch({ label, note, colour, on, disabled, set }: { label: string; note?: string; colour?: string; on: boolean; disabled?: boolean; set: (on: boolean) => void }) {
  return (
    <label className="brain-switch">
      {colour && <i style={{ background: colour }} aria-hidden="true" />}
      <span>{label}</span>
      {note && <small>{note}</small>}
      <input type="checkbox" role="switch" aria-label={label} checked={on} disabled={disabled} onChange={(e) => set(e.target.checked)} />
    </label>
  );
}

const MORE = 30;
/** All notes as words: for the keyboard, for a screen reader, and for who knows what they look for. */
function Notes({ data, found, colour, pick }: { data: BrainData; found: Set<number> | null; colour: string[]; pick: (i: number) => void }) {
  const [most, setMost] = useState<Record<number, number>>({});
  const [open, setOpen] = useState(-1);
  // The newest first, and pages before all.
  const sorted = useMemo(() => [...data.dots].sort((a, b) => Number(b.kind === 0) - Number(a.kind === 0) || b.day - a.day), [data]);
  const list = (notes: Dot[], key: number) => (
    <ul>
      {notes.slice(0, most[key] || MORE).map((n) => <li key={n.i}><button type="button" onClick={() => pick(n.i)}>{n.title}<small>{ONE[n.kind]}</small></button></li>)}
      {notes.length > (most[key] || MORE) && <li><button type="button" className="link-button" onClick={() => setMost({ ...most, [key]: (most[key] || MORE) + 100 })}>Show more of {notes.length.toLocaleString()}</button></li>}
    </ul>
  );
  if (found) return <div className="brain-notes"><p className="muted" role="status">{found.size ? `${found.size.toLocaleString()} found` : 'Nothing found'}</p>{list(sorted.filter((n) => found.has(n.i)), -1)}</div>;
  return (
    <div className="brain-notes">
      {data.subjects.map((s, k) => {
        const notes = open === k ? sorted.filter((n) => n.sub === k) : [];
        return (
          <div key={s.name}>
            <button type="button" aria-expanded={open === k} onClick={() => setOpen(open === k ? -1 : k)}><i style={{ background: colour[k] }} aria-hidden="true" /><span>{s.name}</span><small>{data.dots.filter((n) => n.sub === k).length.toLocaleString()}</small></button>
            {open === k && list(notes, k)}
          </div>
        );
      })}
    </div>
  );
}
