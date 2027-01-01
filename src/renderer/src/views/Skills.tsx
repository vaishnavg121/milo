import { GraduationCap, RefreshCw, Search, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CATALOGUE_STATES, repoOf, type Catalogue, type CatalogueItem, type CatalogueState } from '../../../shared/catalogue';
import list from '../../../shared/catalogue.json' with { type: 'json' };
import { SKILL_KINDS, skillKind, type DroppedSkill, type FetchedSkill, type Skill, type SkillNews, type SkillPlace, type SkillsView, type SkillUpdate } from '../../../shared/skills';
import { Checks, Dropped, first, from, Grade, helped, KeepSkill, SkillReader } from '../components/Skills';
import { Button, Dialog } from '../components/ui';
import { onPhone } from '../device';
import { request } from '../state';

type Listed = SkillsView['skills'][number];
const OTHER = { id: 'other', name: 'Other' };
const day = (at: string) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** All skills in one place: browse, search, read, switch, see where each one was used, and approve newer versions. */
export function SkillsPage() {
  const [tab, setTab] = useState<'mine' | 'more' | 'all'>('mine');
  /** A project from the catalogue whose guides are looked at. */
  const [from, setFrom] = useState('');
  const [view, setView] = useState<SkillsView | null>(null);
  const [error, setError] = useState('');
  const act = useCallback(async (work: Promise<SkillsView>) => {
    setError('');
    await work.then(setView).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => void act(request('skills.view', {})), [act]);
  // Newer versions are looked for once a day, when somebody opens this page.
  useEffect(() => void (request('skills.look', { now: false }).then(setView).catch(() => {})), []);
  return (
    <div className="plugins-view skills-page">
      {!onPhone && (
        <header className="plugins-head">
          <h1><GraduationCap size={20} aria-hidden="true" /> Skills</h1>
          <p className="muted">Guides that make agents better at one kind of work. Milo mode picks the ones that fit a project. In Work, you add them in the message box.</p>
        </header>
      )}
      <nav className="plugins-tabs" role="tablist" aria-label="Skills">
        <button role="tab" aria-selected={tab === 'mine'} onClick={() => setTab('mine')}>Your skills{view && view.skills.length > 0 && <span className="hub-count">{view.skills.length}</span>}</button>
        <button role="tab" aria-selected={tab === 'more'} onClick={() => (setFrom(''), setTab('more'))}>Find more</button>
        <button role="tab" aria-selected={tab === 'all'} onClick={() => setTab('all')}>Catalogue<span className="hub-count">{CATALOGUE.items.length}</span></button>
      </nav>
      <div className="plugins-body" role="tabpanel" aria-label={tab === 'mine' ? 'Your skills' : tab === 'all' ? 'Catalogue' : 'Find more'}>
        {error && <p role="alert" className="inline-error">{error}</p>}
        {tab === 'mine' ? view && <Mine view={view} act={act} more={() => setTab('more')} /> : tab === 'all' ? <CataloguePart open={(repo) => (setFrom(repo), setTab('more'))} /> : <FindMore from={from} done={(v) => (setView(v), setTab('mine'))} />}
      </div>
    </div>
  );
}

function Kinds({ kinds, value, change }: { kinds: { id: string; name: string; count?: number }[]; value: string | null; change: (id: string | null) => void }) {
  return (
    <div className="skill-kinds" role="group" aria-label="Kind of work">
      {kinds.map((k) => <button type="button" key={k.id} aria-pressed={value === k.id} onClick={() => change(value === k.id ? null : k.id)}>{k.name}{k.count ? <small>{k.count}</small> : null}</button>)}
    </div>
  );
}

function Mine({ view, act, more }: { view: SkillsView; act: (work: Promise<SkillsView>) => Promise<void>; more: () => void }) {
  const [query, setQuery] = useState('');
  const [chosen, setKind] = useState<string | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const needles = query.toLowerCase().split(/\s+/).filter(Boolean);
  const kinds = [...SKILL_KINDS, OTHER].map((k) => ({ id: k.id, name: k.name, count: view.skills.filter((s) => skillKind(s) === k.id).length })).filter((k) => k.count);
  // The last one of a kind may have been removed.
  const kind = kinds.some((k) => k.id === chosen) ? chosen : null;
  const shown = view.skills.filter((s) => (!kind || skillKind(s) === kind) && needles.every((n) => `${s.name} ${s.about} ${s.source}`.toLowerCase().includes(n)));
  const doubtful = view.skills.filter((s) => s.doubts?.length && !s.on);
  const open = view.skills.find((s) => s.id === reading);
  if (!view.skills.length)
    return (
      <div className="skills-empty">
        <p>No skills yet. Find one on the internet, or add a folder with skills in Settings. Skills that you approve in a plan are kept here too.</p>
        <Button variant="primary" onClick={more}>Find more</Button>
      </div>
    );
  return (
    <>
      <News view={view} act={act} />
      {doubtful.length > 0 && (
        <p role="note" className="skill-doubt"><TriangleAlert size={15} aria-hidden="true" /> <span>{doubtful.length === 1 ? 'One skill on your computer is off' : `${doubtful.length} skills on your computer are off`} in Milo, because something in {doubtful.length === 1 ? 'it' : 'them'} could be harmful. The reasons are below.</span></p>
      )}
      <input type="search" className="skills-search" aria-label="Search your skills" placeholder="Search your skills" value={query} onChange={(e) => setQuery(e.target.value)} />
      {kinds.length > 1 && <Kinds kinds={kinds} value={kind} change={setKind} />}
      {!shown.length && <p className="muted" role="status">None of your skills fits.</p>}
      <ul className="skill-list skills-mine" aria-label="Your skills">
        {shown.map((s) => <Row key={s.id} skill={s} act={act} read={() => setReading(s.id)} />)}
      </ul>
      {open && <SkillReader skill={open} chatId={null} close={() => setReading(null)} />}
    </>
  );
}

function Row({ skill: s, act, read }: { skill: Listed; act: (work: Promise<SkillsView>) => Promise<void>; read: () => void }) {
  return (
    <li>
      <input type="checkbox" role="switch" aria-label={`Agents may use ${s.name}`} checked={s.on} onChange={(e) => void act(request('skills.set', { id: s.id, on: e.target.checked }))} />
      <div>
        <strong>{s.name}</strong>
        <span>{first(s.about)}</span>
        <small>{from(s)}</small>
        <Grade skill={s} />
        <Checks skill={s} />
        {s.doubts && <ul className="skill-notes is-risky">{s.doubts.map((d) => <li key={d}><TriangleAlert size={14} aria-hidden="true" />{d}</li>)}</ul>}
        {s.places ? <Places skill={s} places={s.places} /> : <small>{helped(s) || 'Not used yet.'}</small>}
      </div>
      <span className="skill-actions">
        <Button variant="ghost" aria-label={`Read ${s.name}`} onClick={read}>Read</Button>
        {s.origin === 'approved' && <Button variant="ghost" aria-label={`Remove ${s.name}`} onClick={() => void act(request('skills.remove', { id: s.id }))}>Remove</Button>}
      </span>
    </li>
  );
}

/** The projects and conversations it was used in, and whether it helped there. */
function Places({ skill, places }: { skill: Skill; places: SkillPlace[] }) {
  return (
    <details className="skill-checks skill-places">
      <summary>{helped(skill) || `Used in ${places.length === 1 ? 'one place' : `${places.length} places`}.`}</summary>
      <ul>
        {places.map((p) => (
          <li key={`${p.chatId}/${p.step}`}>
            <button type="button" className="media-link" onClick={() => window.dispatchEvent(new CustomEvent('milo:go', { detail: { page: 'chat', id: p.chatId } }))}>{p.title}</button>
            {p.step && `, step “${p.step}”`}, {day(p.at)}{p.helped === null ? '' : p.helped ? '. It helped.' : '. It did not help.'}
          </li>
        ))}
      </ul>
    </details>
  );
}

function News({ view, act }: { view: SkillsView; act: (work: Promise<SkillsView>) => Promise<void> }) {
  const [looking, setLooking] = useState(false);
  const [open, setOpen] = useState<SkillNews | null>(null);
  if (!view.skills.some((s) => s.origin === 'approved')) return null;
  const name = (n: SkillNews) => view.skills.find((s) => s.id === n.id)?.name || n.id;
  const look = async () => {
    setLooking(true);
    await act(request('skills.look', { now: true }));
    setLooking(false);
  };
  return (
    <section className="skills-news" aria-label="Newer versions">
      <div>
        <p role="status">{looking ? 'Looking for newer versions…' : view.news.length ? 'Something changed with skills from the internet:' : view.looked ? `No newer versions${view.looked.problem ? ' found' : ''}. Looked on ${day(view.looked.at)}.` : 'Milo looks for newer versions of skills from the internet.'}{!looking && view.looked?.problem ? ` Some could not be looked up: ${view.looked.problem}.` : ''}</p>
        <Button variant="ghost" disabled={looking} onClick={() => void look()}><RefreshCw size={14} aria-hidden="true" /> Look now</Button>
      </div>
      {view.news.length > 0 && (
        <ul>
          {view.news.map((n) => (
            <li key={n.id}>
              <span><strong>{name(n)}</strong> <span>{n.state === 'waiting' ? 'has a newer version that passed Milo’s checks. Agents use the one you approved until you say yes.' : n.state === 'refused' ? `has a newer version that Milo does not take. ${n.why} The one you approved stays.` : `is not there any more. ${n.why}`}</span></span>
              {n.state === 'waiting' && <Button aria-label={`See what is new in ${name(n)}`} onClick={() => setOpen(n)}>See what is new</Button>}
            </li>
          ))}
        </ul>
      )}
      {open && <Update id={open.id} name={name(open)} close={() => setOpen(null)} act={act} />}
    </section>
  );
}
function Update({ id, name, close, act }: { id: string; name: string; close: () => void; act: (work: Promise<SkillsView>) => Promise<void> }) {
  const [news, setNews] = useState<SkillUpdate | null>(null);
  const [error, setError] = useState('');
  const [whole, setWhole] = useState(false);
  useEffect(() => {
    let live = true;
    void request('skills.news', { id }).then((n) => live && setNews(n)).catch((e: Error) => live && setError(e.message));
    return () => void (live = false);
  }, [id]);
  const changed = news?.lines.some((l) => l.is !== 'same');
  // Around each change a few lines that stayed.
  const near = (i: number) => news!.lines.slice(Math.max(0, i - 2), i + 3).some((l) => l.is !== 'same');
  return (
    <Dialog title={`What is new in ${name}`} close={close} wide>
      <div className="skill-reader">
        {error && <p role="alert" className="inline-error">{error}</p>}
        {news && (
          <>
            <p>{news.skill.reader ? '' : 'No model has read this version. Read what changed before you say yes. '}New lines are marked with +, removed ones with −.</p>
            <Grade skill={news.skill} />
            <Checks skill={news.skill} />
            {news.files.length > 0 && <details><summary>{news.files.length === 1 ? 'One other file differs' : `${news.files.length} other files differ`}</summary><ul>{news.files.map((f) => <li key={f.path}>{f.path}: {f.what === 'gone' ? 'removed' : f.what}</li>)}</ul></details>}
            {changed ? (
              <>
                <label className="skill-short"><input type="checkbox" role="switch" checked={whole} onChange={(e) => setWhole(e.target.checked)} /><span><strong>Show the whole guide</strong></span></label>
                <pre tabIndex={0} className="skill-diff" aria-label="What changed">{news.lines.map((l, i) => (whole || near(i) ? <span key={i} className={`is-${l.is}`}>{l.is === 'new' ? '+ ' : l.is === 'gone' ? '− ' : '  '}{l.text}{'\n'}</span> : near(i - 1) ? <span key={i} className="is-cut">…{'\n'}</span> : null))}</pre>
              </>
            ) : <p>The guide itself is the same.</p>}
          </>
        )}
      </div>
      <div className="skill-answer">
        <Button onClick={close}>Keep the one I have</Button>
        <Button variant="primary" disabled={!news} onClick={() => void act(request('skills.update', { id, hash: news!.hash })).then(close)}>Use the newer one</Button>
      </div>
    </Dialog>
  );
}

function FindMore({ done, from: project }: { done: (view: SkillsView) => void; from: string }) {
  const [words, setWords] = useState(project);
  const [found, setFound] = useState<{ skills: Skill[]; dropped: DroppedSkill[]; problem: string } | null>(null);
  const [looking, setLooking] = useState(false);
  const [busy, setBusy] = useState('');
  const [reading, setReading] = useState<FetchedSkill | null>(null);
  const [error, setError] = useState('');
  const asked = useRef(0);
  useEffect(() => () => void (asked.current = -1), []);
  const search = async (text: string) => {
    const mine = ++asked.current;
    setLooking(true);
    setError('');
    setFound(null);
    try {
      const got = await request('skills.find', { words: text.trim() });
      // An answer to an older search comes too late.
      if (mine === asked.current) setFound(got);
    } catch (e) {
      if (mine === asked.current) setError((e as Error).message);
    } finally {
      if (mine === asked.current) setLooking(false);
    }
  };
  const act = async (name: string, work: () => Promise<void>) => {
    setBusy(name);
    setError('');
    await work().catch((e: Error) => {
      setError(e.message);
      setReading(null);
    });
    setBusy('');
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void (project && search(project)), []);
  const kind = SKILL_KINDS.find((k) => k.words === words)?.id ?? null;
  return (
    <>
      <form className="skill-search" onSubmit={(e) => (e.preventDefault(), void search(words))}>
        <input type="search" aria-label="Search for skills" placeholder="Kind of work, such as dashboard design, or a project on GitHub" maxLength={60} value={words} onChange={(e) => setWords(e.target.value)} />
        <Button type="submit" variant="primary" disabled={looking || words.trim().length < 2}><Search size={14} aria-hidden="true" /> Search</Button>
      </form>
      <Kinds kinds={SKILL_KINDS} value={kind} change={(id) => {
        const next = SKILL_KINDS.find((k) => k.id === id)?.words;
        if (next) (setWords(next), void search(next));
      }} />
      <p className="muted">Only the words you search for are sent, to skills.sh and Skills Directory. Milo checks who made a skill, what security scanners say and every file. Then you read it before you keep it.</p>
      {error && <p role="alert" className="inline-error">{error}</p>}
      {looking && <p role="status">Looking for skills…</p>}
      {found && !found.skills.length && <p role="status">{found.problem ? `Milo could not look for skills: ${found.problem}.` : found.dropped.length ? 'Nothing that Milo would use.' : 'Nothing found that enough people use and that you do not have already. Try other words.'}</p>}
      {found && (
        <ul className="skill-list" aria-label="From the internet">
          {found.skills.map((s) => (
            <li key={s.id}>
              <GraduationCap size={16} aria-hidden="true" />
              <div><strong>{s.name}</strong><span>{first(s.about)}</span><small>{from(s)}</small><Grade skill={s} /></div>
              <span className="skill-actions"><Button aria-label={`Read ${s.name} before you keep it`} disabled={Boolean(busy)} onClick={() => void act(s.id, async () => setReading(await request('skills.open', { id: s.id })))}>{busy === s.id ? 'Checking…' : 'Read first'}</Button></span>
            </li>
          ))}
        </ul>
      )}
      <Dropped skills={found?.dropped} />
      {reading && <KeepSkill reading={reading} close={() => setReading(null)} kept={done} />}
    </>
  );
}

const CATALOGUE = list as Catalogue;
/** Which states each choice above the list shows. */
const SHOWN: { id: string; name: string; states: CatalogueState[] }[] = [
  { id: 'uses', name: 'Milo can use', states: ['ready', 'part', 'library'] },
  { id: 'you', name: 'Needs you', states: ['login', 'service', 'paid'] },
  { id: 'idea', name: 'Ideas', states: ['idea'] },
  { id: 'out', name: 'Not used', states: ['held', 'unknown', 'missing'] },
];

/** Everything that was looked through for Milo, also what it leaves alone, with the reason. */
function CataloguePart({ open }: { open: (repo: string) => void }) {
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const needles = query.toLowerCase().split(/\s+/).filter(Boolean);
  const states = SHOWN.find((s) => s.id === chosen)?.states;
  const items = CATALOGUE.items.filter((i) => (!states || states.includes(i.state)) && needles.every((n) => `${i.name} ${i.for} ${i.note || ''} ${CATALOGUE_STATES[i.state].name}`.toLowerCase().includes(n)));
  return (
    <>
      <p className="muted">Skills, libraries, services and ideas that were looked through on {day(`${CATALOGUE.looked}T12:00:00`)}. Milo picks from them by itself, one for each job, so that two never pull in different directions. Name one in your request and Milo looks at that one first.</p>
      <form className="skill-search" onSubmit={(e) => e.preventDefault()}>
        <input type="search" aria-label="Search the catalogue" placeholder="Search the catalogue" value={query} onChange={(e) => setQuery(e.target.value)} />
      </form>
      <Kinds kinds={SHOWN.map((s) => ({ ...s, count: CATALOGUE.items.filter((i) => s.states.includes(i.state)).length }))} value={chosen} change={setChosen} />
      {!items.length && <p role="status">Nothing here fits. Try other words.</p>}
      {CATALOGUE.groups.map((g) => {
        const mine = items.filter((i) => i.group === g.id);
        return mine.length > 0 && (
          <section key={g.id} aria-label={g.title} className="catalogue-group">
            <h3>{g.title}</h3>
            {g.rule && <p className="muted">{g.rule.charAt(0).toUpperCase() + g.rule.slice(1)}.</p>}
            <ul className="skill-list">{mine.map((i) => <Entry key={i.name} item={i} open={open} />)}</ul>
          </section>
        );
      })}
    </>
  );
}

function Entry({ item: i, open }: { item: CatalogueItem; open: (repo: string) => void }) {
  const state = CATALOGUE_STATES[i.state];
  const repo = repoOf(i.source);
  const readable = repo && (i.state === 'ready' || i.state === 'part');
  const out = ['held', 'unknown', 'missing'].includes(i.state);
  return (
    <li className={out ? 'is-out' : ''}>
      <GraduationCap size={16} aria-hidden="true" />
      <div>
        <strong>{i.name}</strong>
        <span>{i.for}{i.note ? `. ${i.note}` : ''}</span>
        <small title={state.says}>{[state.name, i.licence, i.price === 'free' ? 'Free' : i.price && `Price: ${i.price}`].filter(Boolean).join(' · ')}</small>
        {out && i.check && <small className="catalogue-why">Why: {i.check}</small>}
      </div>
      <span className="skill-actions">
        {i.source && <a href={i.source} target="_blank" rel="noreferrer" aria-label={`Open the page of ${i.name}`}>Page</a>}
        {readable && <Button aria-label={`Look at the guides of ${i.name}`} onClick={() => open(repo)}>Look inside</Button>}
      </span>
    </li>
  );
}
