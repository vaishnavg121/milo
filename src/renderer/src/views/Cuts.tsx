import { Captions, FileVideo, FolderOpen, Scissors, Square, Trash2, TriangleAlert, Undo2, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CUT_IDEAS, CUT_PAUSES, CUT_SHAPES, type CutChange, type CutPart, type CutPauses, type CutShape, type CutShown, type CutsView } from '../../../shared/cuts';
import type { RoutineModels } from '../../../shared/routines';
import { VIDEO_TUNES, type VideoTune } from '../../../shared/videos';
import { Button, Dialog } from '../components/ui';
import { onPhone } from '../device';
import { request } from '../state';
import { asBase64, pickPictures, useCutFile } from '../videoFiles';
import { Models } from './Routines';

type Act = (work: Promise<CutsView>) => Promise<boolean>;
const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const status = (c: CutShown) => (c.work ? c.work.text : c.problem ? 'It stopped. Open it to see why.' : { new: 'Not begun', plan: c.film ? 'Changed since it was cut' : 'Waits for your yes', done: 'Ready' }[c.state]);
const CHUNK = 6_000_000;

/** The user's own recordings: choose them, say what should happen, look at what stays, and get the finished file. */
export function Cuts({ given = '', open, setOpen, setError }: { given?: string; open: string | null; setOpen: (id: string | null) => void; setError: (text: string) => void }) {
  const [view, setView] = useState<CutsView | null>(null);
  const act: Act = useCallback(async (work) => {
    setError('');
    try {
      setView(await work);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, [setError]);
  useEffect(() => {
    const read = () => void request('cuts.view', undefined).then(setView).catch((e: Error) => setError(e.message));
    read();
    return window.milo?.onPush?.((p) => p.type === 'videos' && read());
  }, [setError]);
  const chosen = view?.cuts.find((c) => c.id === open);
  if (!view) return null;
  if (chosen) return <One key={chosen.id} c={chosen} act={act} gone={() => setOpen(null)} />;
  const created = async (work: Promise<CutsView>) => {
    const known = new Set(view.cuts.map((c) => c.id));
    let next: CutsView | null = null;
    if (!(await act(work.then((v) => (next = v))))) return false;
    const fresh = (next as CutsView | null)?.cuts.find((c) => !known.has(c.id));
    if (fresh) setOpen(fresh.id);
    return Boolean(fresh);
  };
  return (
    <>
      {view.cuts.length > 0 && (
        <ul className="cut-cards" aria-label="Your recordings">
          {view.cuts.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setOpen(c.id)} aria-label={`Open ${c.name}`}>
                {c.files.some((f) => f.video) || !c.files[0]?.seconds ? <FileVideo size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
                <span><strong>{c.name}</strong><small>{status(c)}{c.plan && !c.work ? `. ${clock(c.before)} becomes ${clock(c.after)}` : ''}</small></span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <New key={given} given={given} view={view} last={view.cuts[0]} created={created} setError={setError} />
      <Needs view={view} />
    </>
  );
}

function New({ given, view, last, created, setError }: { given: string; view: CutsView; last?: CutShown; created: (work: Promise<CutsView>) => Promise<boolean>; setError: (text: string) => void }) {
  const [wish, setWish] = useState(given);
  const [models, setModels] = useState<RoutineModels>(last?.models || { team: 'free', share: false, budget: 10 });
  const [busy, setBusy] = useState('');
  /** A phone sends the recording itself, in parts. */
  const fromPhone = async () => {
    const files = await pickPictures('video/*,audio/*');
    if (!files.length) return request('cuts.view', undefined);
    const key = crypto.randomUUID();
    for (const f of files) for (let at = 0; at < f.size; ) {
      setBusy(`Sends ${f.name}: ${Math.round((at / f.size) * 100)}%`);
      at = await request('cuts.bring', { key, name: f.name || 'recording.mp4', at, base64: await asBase64(f.slice(at, at + CHUNK)) });
    }
    return request('cuts.create', { wish: wish.trim(), models, key });
  };
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy('Choosing');
    if (await created(onPhone ? fromPhone() : request('cuts.create', { wish: wish.trim(), models }))) setWish('');
    setBusy('');
  };
  return (
    <form className="routine-new" onSubmit={(e) => void send(e)}>
      <label htmlFor="cut-wish">What should happen to your recording?</label>
      <textarea id="cut-wish" rows={3} maxLength={4000} value={wish} placeholder="In your own words: what goes, what stays, how long it should be, captions, music, upright" onChange={(e) => setWish(e.target.value)} />
      {!wish && <div className="skill-kinds" role="group" aria-label="Examples">{CUT_IDEAS.map((i) => <button type="button" key={i} onClick={() => setWish(i)}>{i}</button>)}</div>}
      <Models models={models} set={setModels} one="One decision may use" />
      <p className="muted cut-note">Your recording stays as it is and stays on your computer. Only its words, and for silent films a few small pictures, go to the model that decides what stays. Clear wishes, such as “cut the pauses”, need no model.</p>
      <Button type="submit" variant="primary" disabled={Boolean(busy) || wish.trim().length < 3 || !view.editor}>{busy.startsWith('Sends') ? busy : 'Choose the recording'}</Button>
    </form>
  );
}
function Needs({ view }: { view: CutsView }) {
  const settings = <Button onClick={() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'models' } }))}>Open AI & Agents</Button>;
  return (
    <>
      {!view.editor && <section className="routine-needs" aria-label="FFmpeg is missing"><div><strong>FFmpeg is not on this computer</strong><span className="muted">Milo needs it to cut.</span></div>{settings}</section>}
      {!view.listens && <section className="routine-needs" aria-label="The model for voice typing is missing"><div><strong>Milo cannot understand words yet</strong><span className="muted">Download voice typing in Settings. Until then, Milo finds pauses, but no sentences, and there are no captions.</span></div>{settings}</section>}
    </>
  );
}

function One({ c, act, gone }: { c: CutShown; act: Act; gone: () => void }) {
  const [sure, setSure] = useState(false);
  const go = (label: string) => <Button variant="primary" onClick={() => void act(request('cuts.go', { id: c.id }))}>{label}</Button>;
  return (
    <article className="routine-one" aria-label={c.name}>
      <header>
        <div>
          <h1>{c.name}</h1>
          <p className="muted">{c.files.map((f) => f.name).join(', ')}{c.plan ? `. ${clock(c.before)} becomes ${clock(c.after)}` : ''}</p>
        </div>
      </header>
      {c.work && (
        <section className="video-work" role="status" aria-label="At work">
          <div><strong>{c.work.text}</strong></div>
          {c.work.all > 1 && <progress max={c.work.all} value={c.work.done} aria-label={c.work.text} />}
          <Button onClick={() => void act(request('cuts.stop', { id: c.id }))}><Square size={13} aria-hidden="true" /> Stop</Button>
        </section>
      )}
      {!c.work && (c.problem || c.undecided) && (
        <section className="routine-change" role="alert">
          <p><TriangleAlert size={14} aria-hidden="true" /> {c.problem || 'No model has decided yet what stays.'}{c.undecided && ' You can also choose the parts yourself below.'}</p>
          <div className="routine-choices">
            {go(c.undecided ? 'Ask again' : 'Go on')}
            {c.undecided && <Button onClick={() => void act(request('cuts.set', { id: c.id, change: {} }))}>I choose myself</Button>}
          </div>
        </section>
      )}
      {c.film && c.state === 'done' && !c.work && <Film c={c} />}
      {!c.work && !c.problem && !c.undecided && c.plan && c.state === 'plan' && (
        <section className="routine-yes" aria-label="Your yes">
          <h2>{c.film ? 'Something is different now' : 'Look at what stays'}</h2>
          <p>{c.film ? 'Milo makes a new file. The one before stays in the folder.' : `${clock(c.before)} becomes ${clock(c.after)}. You can put parts back in or take them out below. Your recording itself is not changed.`}</p>
          {go(c.film ? 'Cut it again' : 'Cut it')}
        </section>
      )}
      {c.back !== null && !c.work && <Button variant="ghost" className="video-back" onClick={() => void act(request('cuts.back', { id: c.id }))}><Undo2 size={14} aria-hidden="true" /> Take back “{c.back.length > 60 ? `${c.back.slice(0, 57)}…` : c.back}”</Button>}
      {c.talk.length > 0 && <section className="routine-talk" aria-label="What was said"><ul>{c.talk.slice(-2).map((t, i) => <li key={i} className={`is-${t.by}`}>{t.text}</li>)}</ul></section>}
      {c.plan && <Say c={c} act={act} />}
      {c.plan && <Settings c={c} act={act} />}
      {c.plan && <Parts c={c} act={act} />}
      <footer>
        {!onPhone && <Button variant="ghost" onClick={() => void request('cuts.open', { id: c.id }).catch(() => {})}><FolderOpen size={14} aria-hidden="true" /> Open its folder</Button>}
        <Button variant="ghost" onClick={() => setSure(true)}><Trash2 size={14} aria-hidden="true" /> Remove</Button>
      </footer>
      {sure && (
        <Dialog title={`Remove “${c.name}”?`} close={() => setSure(false)}>
          <p>It goes from this list. Your recording and the folder with the results stay on your computer.</p>
          <div className="dialog-actions">
            <Button onClick={() => setSure(false)}>Keep it</Button>
            <Button variant="danger" onClick={() => void act(request('cuts.remove', { id: c.id })).then((ok) => ok && gone())}>Remove it</Button>
          </div>
        </Dialog>
      )}
    </article>
  );
}

function Film({ c }: { c: CutShown }) {
  const film = c.film!;
  const url = useCutFile(c.id, film.sound, film.rev);
  const tall = c.plan?.shape === 'tall' || (c.plan?.shape === 'same' && (c.files.find((f) => f.video)?.video?.height ?? 0) > (c.files.find((f) => f.video)?.video?.width ?? 0));
  return (
    <section className="video-film" aria-label="The result">
      {film.sound ? <audio controls preload="metadata" src={url} aria-label={c.name} /> : <video key={film.rev} className={tall ? 'is-tall' : 'cut-film'} controls preload="metadata" src={url} aria-label={c.name} />}
      <div>
        <h2>It is ready</h2>
        <p className="muted">{clock(film.seconds)} instead of {clock(c.before)}, {(film.bytes / 1_000_000).toFixed(film.bytes < 10_000_000 ? 1 : 0)} MB. {film.file}</p>
        {onPhone
          ? <Button variant="primary" disabled={!url} onClick={() => window.dispatchEvent(new CustomEvent('milo:save-file', { detail: { name: film.file, url } }))}>{url ? 'Save on this phone' : 'Fetching it…'}</Button>
          : <Button variant="primary" onClick={() => void request('cuts.open', { id: c.id }).catch(() => {})}><FolderOpen size={14} aria-hidden="true" /> Show the file</Button>}
      </div>
    </section>
  );
}
function Say({ c, act }: { c: CutShown; act: Act }) {
  const [text, setText] = useState('');
  return (
    <form className="routine-line routine-say" onSubmit={(e) => (e.preventDefault(), void act(request('cuts.say', { id: c.id, text })).then((ok) => ok && setText('')))}>
      <input aria-label="What should be different?" value={text} maxLength={4000} disabled={Boolean(c.work)} placeholder="What should be different? For example: a bit faster, or leave out the part about the price" onChange={(e) => setText(e.target.value)} />
      <Button type="submit" disabled={Boolean(c.work) || !text.trim()}>Change it</Button>
    </form>
  );
}
const SPEEDS: [number, string][] = [[0.8, 'Slow'], [0.9, 'A little slower'], [1, 'Normal'], [1.1, 'A little faster'], [1.25, 'Fast'], [1.5, 'Very fast']];
const FOCUS: [number, string][] = [[0.2, 'The left side'], [0.5, 'The middle'], [0.8, 'The right side']];
const near = (all: [number, string][], x: number) => all.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a))[0];
function Settings({ c, act }: { c: CutShown; act: Act }) {
  const p = c.plan!;
  const busy = Boolean(c.work);
  const set = (change: CutChange) => void act(request('cuts.set', { id: c.id, change }));
  const film = c.files.some((f) => f.video);
  const sounds = film ? c.files.filter((f) => !f.video) : [];
  const music = p.song ? `file:${p.song}` : p.music;
  return (
    <section className="routine-new video-sound" aria-label="Picture and sound">
      <h2><Captions size={16} aria-hidden="true" /> Picture and sound</h2>
      <div className="routine-models">
        <label><span>Pauses</span><select value={p.pauses} disabled={busy} onChange={(e) => set({ pauses: e.target.value as CutPauses })}>{Object.entries(CUT_PAUSES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        {film && <label><span>Shape</span><select value={p.shape} disabled={busy} onChange={(e) => set({ shape: e.target.value as CutShape })}>{Object.entries(CUT_SHAPES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>}
        {film && p.shape !== 'same' && <label><span>In this shape</span><select value={p.whole ? 'whole' : near(FOCUS, p.focus)} disabled={busy} onChange={(e) => set(e.target.value === 'whole' ? { whole: true } : { whole: false, focus: Number(e.target.value) })}>{FOCUS.map(([n, t]) => <option key={n} value={n}>{t} fills it</option>)}<option value="whole">The whole picture is seen</option></select></label>}
        <label><span>Speed</span><select value={near(SPEEDS, p.speed)} disabled={busy} onChange={(e) => set({ speed: Number(e.target.value) })}>{SPEEDS.map(([n, t]) => <option key={n} value={n}>{t}</option>)}</select></label>
        <label><span>Music</span><select value={music} disabled={busy} onChange={(e) => set(e.target.value.startsWith('file:') ? { song: e.target.value.slice(5) } : { music: e.target.value as VideoTune, song: null })}>{Object.entries(VIDEO_TUNES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}{sounds.map((f) => <option key={f.id} value={`file:${f.id}`}>{f.name}</option>)}</select></label>
        {music !== 'none' && <label><span>Loudness of the music</span><select value={near(LOUD, p.loud)} disabled={busy} onChange={(e) => set({ loud: Number(e.target.value) })}>{LOUD.map(([n, t]) => <option key={n} value={n}>{t}</option>)}</select></label>}
        {film && <label className="routine-check"><input type="checkbox" role="switch" checked={p.captions} disabled={busy || !c.heard} onChange={(e) => set({ captions: e.target.checked })} /><span>Captions<small>{c.heard ? 'The spoken word stands out. They also lie beside the film as a file.' : 'Milo understood no words in it. It understands English.'}</small></span></label>}
        <label className="routine-check"><input type="checkbox" role="switch" checked={p.clean} disabled={busy} onChange={(e) => set({ clean: e.target.checked })} /><span>Make the voice clear<small>Less noise behind it, and always about equally loud.</small></span></label>
      </div>
    </section>
  );
}
const LOUD: [number, string][] = [[-10, 'Very quiet'], [-5, 'Quieter'], [0, 'Normal'], [4, 'Louder'], [8, 'Loud']];

/** The recording as a text. What is struck through is left out, and a click brings it back. */
function Parts({ c, act }: { c: CutShown; act: Act }) {
  const p = c.plan!;
  const stays = new Set(p.order);
  const rest = c.parts.filter((x) => !stays.has(x.n));
  const by = new Map(c.parts.map((x) => [x.n, x]));
  const moved = p.order.some((n, i) => i > 0 && n < p.order[i - 1]);
  // In the order of the recording, or, when it was changed, in the new one with what is left out behind it.
  const shown: CutPart[] = moved ? [...p.order.map((n) => by.get(n)!), ...rest] : c.parts;
  const many = c.files.filter((f) => f.seconds).length > 1;
  return (
    <section className="cut-parts" aria-label="What stays">
      <h2><Scissors size={16} aria-hidden="true" /> What stays</h2>
      <p className="muted">{stays.size} of {c.parts.length} parts{moved ? ', in a new order' : ''}. Click a part to leave it out or to bring it back.</p>
      <ol>
        {shown.map((x) => {
          const on = stays.has(x.n);
          return (
            <li key={x.n}>
              <button type="button" className={on ? '' : 'is-out'} aria-pressed={on} disabled={Boolean(c.work) || (on && stays.size === 1)} onClick={() => void act(request('cuts.set', { id: c.id, part: { n: x.n, on: !on } }))}>
                <small>{many ? `${c.files.find((f) => f.id === x.file)?.name}, ` : ''}{clock(x.from)}</small>
                <span>{x.text ? (on ? x.text : <s>{x.text}</s>) : <em>{on ? 'Nobody speaks' : 'Nobody speaks, left out'} ({(x.to - x.from).toFixed(0)} s)</em>}{!on && p.why[x.n] && <small>{p.why[x.n]}</small>}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
