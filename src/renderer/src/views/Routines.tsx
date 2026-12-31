import { ArrowLeft, Check, FolderOpen, Moon, Play, Repeat, Square, Trash2, TriangleAlert } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { AutoTeam } from '../../../shared/auto';
import type { RoutinePost } from '../../../shared/posts';
import { RULES, dayName, placesOf, rulesFor, ruleText, timeText, type RoutineAsk, type RoutineModels, type RoutineRun, type RoutineShown, type RoutineTime, type RoutinesView, type RuleKey } from '../../../shared/routines';
import { Markdown } from '../components/Markdown';
import { PostAccounts, PostCard, PostRulesNote, PostsOf } from '../components/Posts';
import { SkillChoices, SkillReader } from '../components/Skills';
import { Button, Dialog } from '../components/ui';
import { request } from '../state';

type Act = (work: Promise<RoutinesView>) => Promise<boolean>;
/** A phone may be newer than the computer it asks. */
const whole = (v: RoutinesView): RoutinesView => ({ ...v, posts: v.posts || [], accounts: v.accounts || [], money: v.money || { most: 0, spent: 0 } });
const IDEAS = [
  'Summarise the news about my field every morning at 7',
  'Three practice questions from my notes every weekday at 18:00',
  'Every Friday, a report about what changed in my project folder',
  'Three times a week, a LinkedIn post about what I am learning',
];
const TEAMS: Record<AutoTeam, string> = { free: 'Free models only', helped: 'Codex and Claude, helped by free models', paid: 'Codex and Claude only' };
const STATUS: Record<RoutineRun['status'], string> = { running: 'Working', waiting: 'Waits', asks: 'Needs you', done: 'Done', failed: 'Did not work', skipped: 'Skipped', stopped: 'Stopped' };
const when = (at: string) => new Date(at).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** "10 January to 20 January". */
const span = (p: { from: string; to: string }) => [p.from, p.to].map((d) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })).join(' to ');
const minutes = (ms: number) => (ms < 90_000 ? 'about a minute' : `${Math.round(ms / 60_000)} minutes`);
const atWork = (r: RoutineShown) => r.runs.find((x) => ['running', 'waiting', 'asks'].includes(x.status));

/** On a phone: folders are chosen and opened on the computer. */
const OnPhone = createContext(false);

/** Work that repeats: wish, a short talk, one page to check, a trial, and then Milo does it at its times. `at` and `to`: whoever shows it keeps the open one. */
export function RoutinesPage({ at, to }: { at?: string; to?: (id: string | null) => void }) {
  const [view, setView] = useState<RoutinesView | null>(null);
  const [error, setError] = useState('');
  const [own, setOwn] = useState<string | null>(null);
  const [open, setOpen] = to ? [at || null, to] : [own, setOwn];
  const act: Act = useCallback(async (work) => {
    setError('');
    try {
      setView(whole(await work));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, []);
  useEffect(() => {
    const read = () => void request('routines.view', undefined).then((v) => setView(whole(v))).catch((e: Error) => setError(e.message));
    read();
    return window.milo?.onPush?.((p) => p.type === 'routines' && read());
  }, []);
  const chosen = view?.routines.find((r) => r.id === open);
  const create = async (wish: string, models: RoutineModels) => {
    const known = new Set(view?.routines.map((r) => r.id));
    const next = await request('routines.create', { wish, models }).catch((e: Error) => (setError(e.message), null));
    if (!next) return false;
    setError('');
    setView(whole(next));
    setOpen(next.routines.find((r) => !known.has(r.id))?.id ?? null);
    return true;
  };
  return (
    <OnPhone.Provider value={Boolean(view?.away)}>
    <div className="plugins-view routines-page">
      <header className="plugins-head">
        {chosen ? (
          <Button variant="ghost" className="routine-back" onClick={() => (setOpen(null), setError(''))}><ArrowLeft size={15} aria-hidden="true" /> All routines</Button>
        ) : (
          <>
            <h1><Repeat size={20} aria-hidden="true" /> Routines</h1>
            <p className="muted">Work that Milo does again and again at the times you choose. You say what you want, answer a few questions once, and look at a trial before it starts.</p>
          </>
        )}
      </header>
      {/* A key of its own for each page, so that every page begins at its top. */}
      <div key={chosen?.id ?? ''} className="plugins-body routines-body">
        {error && <p role="alert" className="inline-error">{error}</p>}
        {view && !chosen && (
          <>
            <Asks asks={view.asks} view={view} act={act} />
            {view.routines.length > 0 && (
              <ul className="routine-cards" aria-label="Your routines">
                {view.routines.map((r) => <Card key={r.id} r={r} act={act} open={() => setOpen(r.id)} />)}
              </ul>
            )}
            <NewRoutine create={create} last={view.routines.find((r) => r.approved)?.models} />
            {!view.away && view.routines.some((r) => placesOf(r.steps).length > 0) && <PostAccounts view={view} act={act} />}
            {view.routines.some((r) => r.approved) && <Computer view={view} act={act} />}
          </>
        )}
        {view && chosen && <One key={chosen.id} r={chosen} asks={view.asks.filter((a) => a.routineId === chosen.id)} view={view} act={act} gone={() => setOpen(null)} />}
      </div>
    </div>
    </OnPhone.Provider>
  );
}

function NewRoutine({ create, last }: { create: (wish: string, models: RoutineModels) => Promise<boolean>; last?: RoutineModels }) {
  const [wish, setWish] = useState('');
  const [models, setModels] = useState<RoutineModels>(last || { team: 'free', share: false, budget: 10 });
  const [busy, setBusy] = useState(false);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    if (await create(wish.trim(), models)) setWish('');
    setBusy(false);
  };
  return (
    <form className="routine-new" onSubmit={(e) => void send(e)}>
      <label htmlFor="routine-wish">What should Milo do again and again?</label>
      <textarea id="routine-wish" rows={3} maxLength={8000} value={wish} placeholder="In your own words, with the time if you know it" onChange={(e) => setWish(e.target.value)} />
      {!wish && <div className="skill-kinds" role="group" aria-label="Examples">{IDEAS.map((i) => <button type="button" key={i} onClick={() => setWish(i)}>{i}</button>)}</div>}
      <Models models={models} set={setModels} />
      <Button type="submit" variant="primary" disabled={busy || wish.trim().length < 3}>Plan it with me</Button>
    </form>
  );
}
export function Models({ models, set, one = 'One run may use' }: { models: RoutineModels; set: (m: RoutineModels) => void; one?: string }) {
  return (
    <div className="routine-models">
      <label><span>Models</span>
        <select value={models.team} onChange={(e) => set({ ...models, team: e.target.value as AutoTeam })}>{Object.entries(TEAMS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
      </label>
      {models.team !== 'free' && (
        <label><span>{one}</span>
          <select value={models.budget} onChange={(e) => set({ ...models, budget: Number(e.target.value) })}>{[...new Set([3, 5, 10, 20, models.budget])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>up to {n}% of a week’s plan</option>)}</select>
        </label>
      )}
      {models.team !== 'paid' && <label className="routine-check"><input type="checkbox" role="switch" checked={models.share} onChange={(e) => set({ ...models, share: e.target.checked })} /><span>Also free services that may learn from what they read<small>Without them only a few small models are left, which make more mistakes. Leave it off for anything private.</small></span></label>}
    </div>
  );
}

/** Moves at once, and goes back if it did not work: Windows, or a busy Milo, may take a moment to answer. */
function Switch({ on, set, label }: { on: boolean; set: (on: boolean) => Promise<unknown>; label?: string }) {
  const [wish, setWish] = useState<boolean | null>(null);
  return <input type="checkbox" role="switch" aria-label={label} checked={wish ?? on} onChange={(e) => (setWish(e.target.checked), void set(e.target.checked).finally(() => setWish(null)))} />;
}

function Card({ r, act, open }: { r: RoutineShown; act: Act; open: () => void }) {
  const run = atWork(r);
  const last = r.runs.find((x) => !atWork(r) || x !== run);
  const plan = { planning: r.thinking ? 'Milo is planning it' : 'Not planned yet', asking: 'Milo has questions', summary: 'The plan is ready for you', off: 'Off', on: '' }[r.state];
  return (
    <li className="routine-card">
      <button type="button" className="routine-open" onClick={open} aria-label={`Open ${r.name}`}>
        <strong>{r.name}</strong>
        <span>{r.time ? timeText(r.time) : r.wish}</span>
        <small>{run ? `${STATUS[run.status]}${run.note ? `: ${run.note}` : ''}` : r.waits || (r.next ? `Next: ${when(r.next)}` : plan)}{!run && last ? ` · Last: ${STATUS[last.status].toLowerCase()}, ${when(last.slot)}` : ''}</small>
      </button>
      {r.approved && <Switch label={`${r.name} is on`} on={r.state === 'on'} set={(on) => act(request('routines.switch', { id: r.id, on }))} />}
    </li>
  );
}

/** Everything that waits for the user, of all routines, in one place. */
function Asks({ asks, view, act }: { asks: RoutineAsk[]; view: RoutinesView; act: Act }) {
  if (!asks.length) return null;
  return (
    <section className="routine-asks" aria-label="Waits for you">
      <h2>Waits for you <span className="hub-count">{asks.length}</span></h2>
      <ul>
        {asks.map((a) => {
          const post = a.kind === 'post' ? view.posts.find((p) => p.id === a.post) : undefined;
          const r = post && view.routines.find((x) => x.id === a.routineId);
          return post ? <PostCard key={post.id} post={post} name={r?.name || 'A routine'} rules={r?.rules} view={view} act={act} /> : <Ask key={a.id} ask={a} act={act} />;
        })}
      </ul>
    </section>
  );
}
function Ask({ ask, act }: { ask: RoutineAsk; act: Act }) {
  const [text, setText] = useState('');
  const send = (value: string) => void act(request('routines.decide', { ask: ask.id, value, ...(value === 'text' ? { text } : {}) }));
  return (
    <li>
      <p>{ask.text}</p>
      {ask.free && (
        <form className="routine-line" onSubmit={(e) => (e.preventDefault(), send('text'))}>
          <input aria-label="Your answer" value={text} maxLength={4000} placeholder={ask.kind === 'look' ? 'What should be different from now on?' : 'In your own words'} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" disabled={!text.trim()}>Send</Button>
        </form>
      )}
      <div className="routine-choices">{ask.options.map((o, i) => <Button key={o.value} variant={i || ask.free ? 'secondary' : 'primary'} onClick={() => send(o.value)}>{o.label}</Button>)}</div>
    </li>
  );
}

function Computer({ view, act }: { view: RoutinesView; act: Act }) {
  return (
    <section className="routine-computer" aria-label="So that they run">
      <p className="muted">Routines run while {view.away ? 'your' : 'this'} computer is on and Milo is open{view.away ? ' there' : ''}. Its window may be closed.</p>
      {view.startsWithWindows !== null && <label className="routine-check"><Switch on={view.startsWithWindows} set={(on) => act(request('routines.windows', { on }))} /><span>Start Milo together with Windows<small>Without a window. You find it by the clock.</small></span></label>}
    </section>
  );
}

// ---------- one routine ----------

function One({ r, asks, view, act, gone }: { r: RoutineShown; asks: RoutineAsk[]; view: RoutinesView; act: Act; gone: () => void }) {
  const [removing, setRemoving] = useState(false);
  const run = atWork(r);
  return (
    <article className="routine-one" aria-label={r.name}>
      <header>
        <div>
          <h1>{r.name}</h1>
          {r.about && <p>{r.about}</p>}
          {r.time && r.approved && <p className="muted">{timeText(r.time)}.{r.next ? ` Next: ${when(r.next)}.` : ' It is off.'}{r.begins ? ` The work begins around ${new Date(r.begins).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}.` : ''}{r.waits ? ` ${r.waits}` : ''}</p>}
        </div>
        {r.approved && <label className="routine-check"><Switch label="This routine is on" on={r.state === 'on'} set={(on) => act(request('routines.switch', { id: r.id, on }))} /><span>{r.state === 'on' ? 'On' : 'Off'}</span></label>}
      </header>
      <Asks asks={asks} view={view} act={act} />
      {(!r.approved || r.thinking || r.change || r.problem) && <Talk r={r} act={act} />}
      {r.needs && !r.approved && !r.thinking && <Needs r={r} act={act} />}
      {r.state === 'summary' && !r.thinking && (
        <section className="routine-yes" aria-label="Your yes">
          <p>This is the whole plan. Change anything below, or say it in your own words. Nothing runs before your yes.</p>
          <PostRulesNote places={placesOf(r.steps)} rules={r.rules} />
          <Button variant="primary" onClick={() => void act(request('routines.approve', { id: r.id }))}><Check size={15} aria-hidden="true" /> {r.needs && !r.sources.length ? 'This is right, without a folder' : 'This is right'}</Button>
        </section>
      )}
      {r.approved && (
        <section className="routine-now" aria-label="Run it">
          {run ? (
            <>
              <p role="status"><strong>{STATUS[run.status]}</strong>{run.note ? ` ${run.note}` : run.status === 'running' ? ` since ${new Date(run.startedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}. You can leave this page.` : ''}</p>
              {run.chatId && <Button variant="ghost" onClick={() => go(run.chatId!)}>Watch the work</Button>}
              <Button onClick={() => void act(request('routines.stop', { id: r.id }))}><Square size={13} aria-hidden="true" /> Stop</Button>
            </>
          ) : (
            <>
              <p>{r.runs.length ? 'Run it now, beside its planned times.' : 'Try it once. A trial stays in the routine’s own folder, so you can see what it makes before you switch it on.'}</p>
              {r.runs.length > 0 && <Button onClick={() => void act(request('routines.run', { id: r.id }))}><Play size={14} aria-hidden="true" /> Run now</Button>}
              <Button variant={r.runs.length ? 'secondary' : 'primary'} onClick={() => void act(request('routines.run', { id: r.id, trial: true }))}><Play size={14} aria-hidden="true" /> Trial run</Button>
            </>
          )}
        </section>
      )}
      {r.runs.length > 0 && <Runs r={r} posts={view.posts.filter((p) => p.routineId === r.id)} />}
      {r.approved && !view.away && placesOf(r.steps).length > 0 && <PostAccounts view={{ ...view, accounts: view.accounts.filter((a) => placesOf(r.steps).includes(a.place)) }} act={act} />}
      {r.steps.length > 0 && r.state !== 'asking' && <Plan r={r} act={act} />}
      {r.steps.length > 0 && r.state !== 'asking' && !r.change && <Say r={r} act={act} />}
      <footer>
        {r.folder && <Button variant="ghost" onClick={() => void act(request('routines.open', { id: r.id }).then(() => request('routines.view', undefined)))}><FolderOpen size={14} aria-hidden="true" /> Open its folder</Button>}
        <Button variant="ghost" onClick={() => setRemoving(true)}><Trash2 size={14} aria-hidden="true" /> Remove this routine</Button>
      </footer>
      {removing && (
        <Dialog title={`Remove ${r.name}?`} close={() => setRemoving(false)}>
          <p>It does not run any more, and its plan and history are gone. Its folder with the results stays on your computer.</p>
          <div className="skill-answer">
            <Button onClick={() => setRemoving(false)}>Keep it</Button>
            <Button variant="danger" onClick={() => void act(request('routines.remove', { id: r.id })).then((ok) => (setRemoving(false), ok && gone()))}>Remove it</Button>
          </div>
        </Dialog>
      )}
    </article>
  );
}
const go = (id: string) => window.dispatchEvent(new CustomEvent('milo:go', { detail: { page: 'chat', id } }));

/** The planning: what was said, and Milo's questions with an answer to tap for each. */
function Talk({ r, act }: { r: RoutineShown; act: Act }) {
  const last = useRef<HTMLLIElement>(null);
  const shown = r.talk.slice(r.approved ? -2 : -8);
  // What was said last stands at the top, with its questions below it. `void`: React would take the promise it gives back for a clean-up.
  useEffect(() => {
    if (shown.length > 1) void last.current?.scrollIntoView({ block: 'start' });
  }, [r.talk.length, r.questions.length]);
  const change = r.change;
  // Questions that wait for an answer stand below the words, so they are not said twice.
  const open = (text: string) => text.split('\n').filter((l) => !r.questions.some((q) => q.text === l)).join('\n');
  return (
    <section className="routine-talk" aria-label="Planning">
      <ul>{shown.map((t, i) => <li key={i} ref={i === shown.length - 1 ? last : undefined} className={`is-${t.by}`}>{open(t.text)}</li>)}</ul>
      {r.thinking && <p role="status" className="routine-thinking">{r.looking ? 'The plan is there. Milo looks for skills that make the results better, and checks each one…' : 'Milo is thinking…'}{' '}<Button variant="ghost" onClick={() => void act(request('routines.stop', { id: r.id }))}>{r.looking ? 'Go on without' : 'Stop'}</Button></p>}
      {r.problem && !r.thinking && (
        <div className="routine-change" role="alert">
          <p>{r.problem}{r.again && r.again > new Date().toISOString() ? ` Milo asks again by itself ${when(r.again)}. Other models may have room now.` : ''}</p>
          {r.again && <Models models={r.models} set={(models) => void act(request('routines.set', { id: r.id, models }))} />}
          <div className="routine-choices"><Button onClick={() => void act(request('routines.again', { id: r.id }))}>Try again now</Button></div>
        </div>
      )}
      {!r.thinking && r.questions.length > 0 && <Questions key={r.questions.map((q) => q.id).join()} r={r} act={act} />}
      {!r.thinking && change && (
        <div className="routine-change">
          <ul>
            {change.name && <li>Name: {change.name}</li>}
            {change.about && <li>{change.about}</li>}
            {change.time && <li>{timeText(change.time)}{change.time.pauses.length ? `, not from ${change.time.pauses.map(span).join(' and ')}` : ''}</li>}
            {Object.entries(change.rules || {}).map(([k, v]) => <li key={k}>{RULES[k as RuleKey].name}: {ruleText(k as RuleKey, v!)}</li>)}
          </ul>
          {(change.steps || change.style) && <details><summary>The new words for the agents</summary><ul>{change.steps?.map((s) => <li key={s.file}><strong>{s.title}.</strong> {s.goal}</li>)}{change.style && <li className="is-style"><strong>Style.</strong>{'\n'}{change.style}</li>}</ul></details>}
          <div className="routine-choices">
            <Button variant="primary" onClick={() => void act(request('routines.approve', { id: r.id, change: 'yes' }))}>Yes, from the next run on</Button>
            <Button onClick={() => void act(request('routines.approve', { id: r.id, change: 'no' }))}>Leave it as it was</Button>
          </div>
        </div>
      )}
      {!r.steps.length && !r.thinking && <Say r={r} act={act} />}
    </section>
  );
}
/** A folder of the user's that the work cannot do without: asked for in the talk, not only in the plan. */
function Needs({ r, act }: { r: RoutineShown; act: Act }) {
  const onPhone = useContext(OnPhone);
  return (
    <section className="routine-needs" aria-label="Your files">
      <div>
        <strong>{r.sources.length ? `Your files: ${r.sources.map((s) => s.split(/[\\/]/).at(-1)).join(', ')}` : `It needs ${r.needs!.replace(/[.!]+$/, '')}`}</strong>
        <small>{r.sources.length ? 'Each run gets a fresh copy of them.' : onPhone ? 'Choose the folder they are in on your computer. Each run gets a fresh copy, and your own files are never changed.' : 'Choose the folder they are in. Each run gets a fresh copy, and your own files are never changed.'}</small>
      </div>
      {!onPhone && <Button variant={r.sources.length ? 'ghost' : 'secondary'} onClick={() => void act(request('routines.source', { id: r.id }))}><FolderOpen size={14} aria-hidden="true" /> {r.sources.length ? 'Add another folder' : 'Choose the folder'}</Button>}
    </section>
  );
}
function Questions({ r, act }: { r: RoutineShown; act: Act }) {
  const [answers, setAnswers] = useState<Record<string, string>>(() => Object.fromEntries(r.questions.map((q) => [q.id, q.answer || ''])));
  // Two or three at a time; the rest comes when those are answered.
  const [seen, setSeen] = useState(3);
  const all = r.questions.slice(0, seen);
  const ready = all.every((q) => answers[q.id]?.trim());
  const send = (rest: boolean) => {
    if (!rest && seen < r.questions.length) return setSeen(seen + 3);
    void act(request('routines.answer', { id: r.id, answers: Object.entries(answers).filter(([, t]) => t.trim()).map(([id, text]) => ({ id, text })), ...(rest ? { rest } : {}) }));
  };
  return (
    <form className="routine-questions" onSubmit={(e) => (e.preventDefault(), send(false))}>
      {all.map((q) => (
        <fieldset key={q.id}>
          <legend>{q.text}</legend>
          <div className="routine-options">
            {q.options.map((o, i) => <label key={o}><input type="radio" name={q.id} checked={answers[q.id] === o} onChange={() => setAnswers({ ...answers, [q.id]: o })} /><span>{o}{i === 0 && <small>Milo’s suggestion</small>}</span></label>)}
          </div>
          {!q.rule && <input aria-label={`Another answer: ${q.text}`} placeholder="Or in your own words" maxLength={2000} value={q.options.includes(answers[q.id]) ? '' : answers[q.id]} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} />}
        </fieldset>
      ))}
      <div className="routine-choices">
        <Button type="submit" variant="primary" disabled={!ready}>Go on</Button>
        <Button type="button" onClick={() => send(true)}>Use your suggestions for the rest</Button>
      </div>
    </form>
  );
}
function Say({ r, act }: { r: RoutineShown; act: Act }) {
  const [text, setText] = useState('');
  return (
    <form className="routine-line routine-say" onSubmit={(e) => (e.preventDefault(), void act(request('routines.say', { id: r.id, text })).then((ok) => ok && setText('')))}>
      <input aria-label="Change it in your own words" value={text} maxLength={8000} disabled={r.thinking} placeholder={r.steps.length ? 'Change it by saying so, such as “not during my exams, 10 to 20 January”' : 'Say it again, or say it differently'} onChange={(e) => setText(e.target.value)} />
      <Button type="submit" disabled={r.thinking || !text.trim()}>Send</Button>
    </form>
  );
}

/** The plan on one page. Everything in it can be changed here. */
function Plan({ r, act }: { r: RoutineShown; act: Act }) {
  const onPhone = useContext(OnPhone);
  const [open, setOpen] = useState(!r.approved);
  const [reading, setReading] = useState<string | null>(null);
  const skills = (r.skills || []).filter((k) => r.steps.some((s) => s.skills?.includes(k.id)));
  const read = skills.find((k) => k.id === reading);
  const set = (change: Omit<Parameters<typeof request<'routines.set'>>[1], 'id'>) => void act(request('routines.set', { id: r.id, ...change }));
  const row = (name: string, body: ReactNode) => <div className="routine-row"><dt>{name}</dt><dd>{body}</dd></div>;
  return (
    <details className="routine-plan" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>The plan</summary>
      <dl>
        {r.time && row('When', <Time time={r.time} set={(time) => set({ time })} />)}
        {row('What it does', <ol className="routine-steps">{r.steps.map((s) => <li key={s.file}><strong>{s.title}</strong><span>{s.goal}</span><small>Writes {s.file}{s.plugins?.length ? `, with ${s.plugins.map((p) => r.plugins.find((x) => x.id === p)?.name || p).join(' and ')}` : ''}</small></li>)}</ol>)}
        {row('Style', <Style r={r} save={(style) => set({ style })} />)}
        {r.plugins.length > 0 && row('Tools', <ul className="routine-tools">{r.plugins.map((p) => <li key={p.id}><label className="routine-check"><input type="checkbox" role="switch" checked={p.on} onChange={(e) => set({ plugin: { id: p.id, on: e.target.checked } })} /><span>{p.name}{p.group === 'outside' && <small>Reads your account there and changes nothing. It stays off until you switch it on. While it is on, only models that do not learn from what they read work on this routine.</small>}</span></label></li>)}</ul>)}
        {skills.length > 0 && row('Skills', <div className="plan-skills"><p>Guides that show the agents how to do this kind of work well. {r.approved ? 'Every run gets the ones that are on.' : 'Your yes to the plan is also your yes to the ones that are on. Every run gets them.'}</p>
          <SkillChoices skills={skills} parts={(id) => r.steps.filter((s) => s.skills?.includes(id)).map((s) => s.title)} busy={Boolean(r.thinking)} change={(id, to) => set({ skill: { id, ...to } })} read={setReading} /></div>)}
        {row('It may read', <div className="routine-folders">
          {r.sources.map((s) => <span key={s}><code>{s}</code>{!onPhone && <Button variant="ghost" aria-label={`Do not read ${s}`} onClick={() => void act(request('routines.source', { id: r.id, remove: s }))}>Remove</Button>}</span>)}
          {!onPhone && <Button onClick={() => void act(request('routines.source', { id: r.id }))}>Add a folder</Button>}
          <small>{onPhone ? `${r.sources.length ? '' : 'No folder. '}Folders are chosen on your computer. ` : ''}Each run gets a fresh copy. Your own files are never changed.</small>
        </div>)}
        {row('Results', <div className="routine-folders">
          <span>{r.deliver ? <>Here in Milo, and copied to <code>{r.deliver}</code></> : 'Here in Milo, and in the routine’s own folder'}</span>
          {!onPhone && <Button onClick={() => void act(request('routines.deliver', { id: r.id, on: !r.deliver }))}>{r.deliver ? 'Do not copy them' : 'Copy them to a folder too'}</Button>}
        </div>)}
        {row('Models', <Models models={r.models} set={(models) => set({ models })} />)}
        {row('Rules', <div className="routine-rules">{rulesFor(r).map((k) => (
          <label key={k}><span>{RULES[k].name}</span>
            <select value={r.rules[k]} onChange={(e) => set({ rules: { [k]: e.target.value } })}>{Object.entries(RULES[k].options).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
          </label>
        ))}<small>Milo keeps these rules itself, whichever model does the work.</small>{r.approved && <PostRulesNote places={placesOf(r.steps)} rules={r.rules} />}</div>)}
      </dl>
      {read && <SkillReader skill={read} routine={r.id} close={() => setReading(null)} />}
    </details>
  );
}
function Style({ r, save }: { r: RoutineShown; save: (text: string) => void }) {
  const [text, setText] = useState(r.style);
  useEffect(() => setText(r.style), [r.style]);
  return (
    <div className="routine-style">
      <textarea aria-label="Style" rows={4} maxLength={6000} value={text} placeholder="Tone, length, words to avoid, an example" onChange={(e) => setText(e.target.value)} />
      {text !== r.style && <Button onClick={() => save(text)}>Save the style</Button>}
    </div>
  );
}
function Time({ time: t, set }: { time: RoutineTime; set: (t: RoutineTime) => void }) {
  const [pause, setPause] = useState<{ from: string; to: string } | null>(null);
  const days = t.repeat === 'week' ? [1, 2, 3, 4, 5, 6, 7] : Array.from({ length: 31 }, (_, i) => i + 1);
  const toggle = (d: number) => {
    const next = t.days.includes(d) ? t.days.filter((x) => x !== d) : [...t.days, d];
    if (next.length) set({ ...t, days: next.sort((a, b) => a - b) });
  };
  return (
    <div className="routine-time">
      <div className="routine-choices">
        <select aria-label="What the time means" value={t.mode} onChange={(e) => set({ ...t, mode: e.target.value as RoutineTime['mode'] })}><option value="ready">Ready by</option><option value="start">Starts at</option></select>
        {t.times.map((x, i) => (
          // Saved when the field is left: a half typed time is none.
          <span key={`${x}/${i}`}><input type="time" aria-label={`Time ${i + 1}`} defaultValue={x} onBlur={(e) => e.target.value && e.target.value !== x && set({ ...t, times: t.times.map((y, n) => (n === i ? e.target.value : y)) })} />{t.times.length > 1 && <Button variant="ghost" aria-label={`Remove ${x}`} onClick={() => set({ ...t, times: t.times.filter((_, n) => n !== i) })}>Remove</Button>}</span>
        ))}
        {t.times.length < 6 && <Button variant="ghost" onClick={() => set({ ...t, times: [...t.times, ['12:00', '18:00', '21:00', '09:00', '15:00', '06:00'].find((x) => !t.times.includes(x))!] })}>Add a time</Button>}
        <select aria-label="How it repeats" value={t.repeat} onChange={(e) => set({ ...t, repeat: e.target.value as RoutineTime['repeat'], days: e.target.value === 'week' ? [1, 2, 3, 4, 5] : [1] })}><option value="week">On days of the week</option><option value="month">On days of the month</option></select>
      </div>
      <div className="skill-kinds routine-days" role="group" aria-label="Days">{days.map((d) => <button type="button" key={d} aria-pressed={t.days.includes(d)} aria-label={t.repeat === 'week' ? dayName(d) : `Day ${d}`} onClick={() => toggle(d)}>{t.repeat === 'week' ? dayName(d).slice(0, 3) : d}</button>)}</div>
      {t.pauses.map((p) => <span key={p.from} className="routine-pause"><Moon size={13} aria-hidden="true" /> No runs from {span(p)} <Button variant="ghost" aria-label={`Remove the pause from ${p.from}`} onClick={() => set({ ...t, pauses: t.pauses.filter((x) => x !== p) })}>Remove</Button></span>)}
      {pause ? (
        <div className="routine-choices">
          <input type="date" aria-label="First day without runs" value={pause.from} onChange={(e) => setPause({ ...pause, from: e.target.value })} />
          <input type="date" aria-label="Last day without runs" value={pause.to} min={pause.from} onChange={(e) => setPause({ ...pause, to: e.target.value })} />
          <Button disabled={!pause.from || !pause.to || pause.to < pause.from} onClick={() => (set({ ...t, pauses: [...t.pauses, pause] }), setPause(null))}>Add this pause</Button>
          <Button variant="ghost" onClick={() => setPause(null)}>Cancel</Button>
        </div>
      ) : <Button variant="ghost" onClick={() => setPause({ from: '', to: '' })}>Pause it for some days</Button>}
    </div>
  );
}

function Runs({ r, posts }: { r: RoutineShown; posts: RoutinePost[] }) {
  const onPhone = useContext(OnPhone);
  const [most, setMost] = useState(8);
  const [reading, setReading] = useState<{ run: RoutineRun; file: string } | null>(null);
  return (
    <section className="routine-runs" aria-label="What it did">
      <h2>What it did</h2>
      <ul>
        {r.runs.slice(0, most).map((x) => (
          <li key={x.id} className={`is-${x.status}`}>
            <div>
              <strong>{when(x.slot)}{x.trial ? ', trial' : ''}</strong>
              <span>{x.status === 'failed' && <TriangleAlert size={13} aria-hidden="true" />} {STATUS[x.status]}{x.ms && x.status === 'done' ? ` in ${minutes(x.ms)}` : ''}{x.note ? `. ${x.note}` : ''}</span>
              {x.text && <p>{x.text.replace(/[#*_>`]/g, '').replace(/\s+/g, ' ').slice(0, 240)}</p>}
              <PostsOf posts={posts.filter((p) => p.runId === x.id)} />
              {x.used && x.used.length > 0 && <small>By {x.used.join(', ')}</small>}
            </div>
            <div className="routine-choices">
              {x.files.filter((f) => /\.(md|txt|csv|json|html?)$/i.test(f)).slice(-3).reverse().map((f, i) => <Button key={f} variant={i ? 'ghost' : 'secondary'} aria-label={`Read ${f} of ${when(x.slot)}`} onClick={() => setReading({ run: x, file: f })}>{i ? f : 'Read'}</Button>)}
              {x.files.length > 0 && !onPhone && <Button variant="ghost" onClick={() => void request('routines.open', { id: r.id, run: x.id, file: x.files.at(-1) }).catch(() => {})}>Show in folder</Button>}
              {x.chatId && <Button variant="ghost" onClick={() => go(x.chatId!)}>How it was made</Button>}
            </div>
          </li>
        ))}
      </ul>
      {r.runs.length > most && <Button variant="ghost" onClick={() => setMost(most + 20)}>Show older ones</Button>}
      {reading && <Reader id={r.id} run={reading.run} file={reading.file} close={() => setReading(null)} />}
    </section>
  );
}
function Reader({ id, run, file, close }: { id: string; run: RoutineRun; file: string; close: () => void }) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let live = true;
    void request('routines.read', { id, run: run.id, file }).then((t) => live && setText(t)).catch((e: Error) => live && setError(e.message));
    return () => void (live = false);
  }, [id, run.id, file]);
  return (
    <Dialog title={`${file}, ${when(run.slot)}`} close={close} wide>
      <div className="routine-reader">
        {error && <p role="alert" className="inline-error">{error}</p>}
        {text !== null && (/\.md$/i.test(file) ? <Markdown content={text} /> : <pre tabIndex={0}>{text}</pre>)}
      </div>
      {text && <div className="skill-answer"><Button onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true)).catch(() => setError('It could not be copied.'))}>{copied ? 'Copied' : 'Copy the text'}</Button></div>}
    </Dialog>
  );
}
