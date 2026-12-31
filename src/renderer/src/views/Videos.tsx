import { ArrowDown, ArrowLeft, ArrowUp, Captions, Clapperboard, FolderOpen, ImagePlus, Play, Square, Trash2, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { VOICES } from '../../../shared/media';
import type { RoutineModels } from '../../../shared/routines';
import { VIDEO_ACTORS, VIDEO_KINDS, VIDEO_LENGTHS, VIDEO_SHAPES, VIDEO_TUNES, VIDEO_TURNS, type VideoKind, type VideoScene, type VideoShape, type VideoShown, type VideosView } from '../../../shared/videos';
import { SkillChoices, SkillReader } from '../components/Skills';
import { Button, Dialog } from '../components/ui';
import { onPhone } from '../device';
import { request } from '../state';
import { asBase64, pickPictures, useVideoFile } from '../videoFiles';
import { Models } from './Routines';

type Act = (work: Promise<VideosView>) => Promise<boolean>;
const IDEAS = [
  'Explain how compound interest works to somebody who starts their first job',
  'Three things people get wrong about sleep',
  'Show what my app does, with the pictures I add',
];
const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const size = (b: number) => `${(b / 1_000_000).toFixed(b < 10_000_000 ? 1 : 0)} MB`;
function Still({ v, scene, alt, className }: { v: VideoShown; scene: VideoScene; alt: string; className?: string }) {
  const src = useVideoFile(v.id, scene.id, scene.still);
  return <img className={className} src={src} alt={alt} />;
}
/** The phone sends the pictures themselves; the computer opens its own window for them. */
async function addPictures(id: string): Promise<VideosView> {
  if (!onPhone) return request('videos.pictures', { id });
  let view: VideosView | null = null;
  for (const file of await pickPictures()) view = await request('videos.addPicture', { id, name: file.name || 'picture.jpg', base64: await asBase64(file) });
  return view || request('videos.view', undefined);
}
const status = (v: VideoShown) =>
  v.work ? v.work.text : v.problem ? 'It stopped. Open it to see why.' : { new: 'Not begun', script: 'The words wait for your yes', drawing: 'Not all scenes are drawn', stills: v.old ? 'Changed since the last film' : 'The pictures wait for your yes', filming: 'Not filmed yet', done: 'Ready' }[v.state];

/** Short videos: an idea, the words to check, the pictures to check, and then the film. */
export function VideosPage() {
  const [view, setView] = useState<VideosView | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const act: Act = useCallback(async (work) => {
    setError('');
    try {
      setView(await work);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, []);
  useEffect(() => {
    const read = () => void request('videos.view', undefined).then(setView).catch((e: Error) => setError(e.message));
    read();
    return window.milo?.onPush?.((p) => p.type === 'videos' && read());
  }, []);
  const chosen = view?.videos.find((v) => v.id === open);
  const create = async (idea: string, shape: VideoShape, length: number, models: RoutineModels, kind?: VideoKind) => {
    const known = new Set(view?.videos.map((v) => v.id));
    const next = await request('videos.create', { idea, shape, length, models, kind }).catch((e: Error) => (setError(e.message), null));
    if (!next) return false;
    setError('');
    setView(next);
    setOpen(next.videos.find((v) => !known.has(v.id))?.id ?? null);
    return true;
  };
  return (
    <div className="plugins-view routines-page videos-page">
      <header className="plugins-head">
        {chosen ? (
          <Button variant="ghost" className="routine-back" onClick={() => (setOpen(null), setError(''))}><ArrowLeft size={15} aria-hidden="true" /> All videos</Button>
        ) : (
          <>
            <h1><Clapperboard size={20} aria-hidden="true" /> Videos</h1>
            <p className="muted">Short videos that explain or show something. You check the words and the pictures first, and then Milo speaks, films and joins it on {onPhone ? 'your' : 'this'} computer.</p>
          </>
        )}
      </header>
      <div key={chosen?.id ?? ''} className="plugins-body routines-body">
        {error && <p role="alert" className="inline-error">{error}</p>}
        {view && !chosen && (
          <>
            {view.videos.length > 0 && (
              <ul className="video-cards" aria-label="Your videos">
                {view.videos.map((v) => (
                  <li key={v.id}>
                    <button type="button" className="video-card" onClick={() => setOpen(v.id)} aria-label={`Open ${v.name}`}>
                      <span className={`video-frame is-${v.shape}`}>{v.scenes[0]?.still ? <Still v={v} scene={v.scenes[0]} alt="" /> : <Clapperboard size={22} aria-hidden="true" />}</span>
                      <strong>{v.name}</strong>
                      <small>{status(v)}{v.film && !v.work ? ` · ${clock(v.film.seconds)}` : ''}</small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <NewVideo create={create} last={view.videos[0]} />
            <Needs view={view} />
          </>
        )}
        {view && chosen && <One key={chosen.id} v={chosen} view={view} act={act} gone={() => setOpen(null)} />}
      </div>
    </div>
  );
}

function NewVideo({ create, last }: { create: (idea: string, shape: VideoShape, length: number, models: RoutineModels, kind?: VideoKind) => Promise<boolean>; last?: VideoShown }) {
  const [idea, setIdea] = useState('');
  const [shape, setShape] = useState<VideoShape>(last?.shape || 'tall');
  const [kind, setKind] = useState<VideoKind | ''>('');
  const [length, setLength] = useState<number>(last?.length || 45);
  const [models, setModels] = useState<RoutineModels>(last?.models || { team: 'free', share: false, budget: 10 });
  const [busy, setBusy] = useState(false);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    if (await create(idea.trim(), shape, length, models, kind || undefined)) setIdea('');
    setBusy(false);
  };
  return (
    <form className="routine-new" onSubmit={(e) => void send(e)}>
      <label htmlFor="video-idea">What should the video be about?</label>
      <textarea id="video-idea" rows={4} maxLength={8000} value={idea} placeholder="In your own words: what it says, who it is for, and facts or numbers that have to be in it" onChange={(e) => setIdea(e.target.value)} />
      {!idea && <div className="skill-kinds" role="group" aria-label="Examples">{IDEAS.map((i) => <button type="button" key={i} onClick={() => setIdea(i)}>{i}</button>)}</div>}
      <div className="routine-models">
        <label><span>Kind</span><select value={kind} onChange={(e) => setKind(e.target.value as VideoKind | '')}><option value="">Milo decides</option>{Object.entries(VIDEO_KINDS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label><span>Shape</span><select value={shape} onChange={(e) => setShape(e.target.value as VideoShape)}>{Object.entries(VIDEO_SHAPES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label><span>Length</span><select value={length} onChange={(e) => setLength(Number(e.target.value))}>{VIDEO_LENGTHS.map((n) => <option key={n} value={n}>about {n} seconds</option>)}</select></label>
      </div>
      <Models models={models} set={setModels} one="One script or drawing may use" />
      <Button type="submit" variant="primary" disabled={busy || idea.trim().length < 3}>Write the script</Button>
    </form>
  );
}

/** What is missing on this computer. A video without a voice works too. */
function Needs({ view }: { view: VideosView }) {
  const settings = <Button onClick={() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'models' } }))}>Open AI & Agents</Button>;
  return (
    <>
      {!view.editor && <section className="routine-needs" aria-label="FFmpeg is missing"><div><strong>FFmpeg is not on this computer</strong><span className="muted">Milo needs it to make the film. Words and pictures work without it.</span></div>{settings}</section>}
      {!view.speech && <section className="routine-needs" aria-label="The voice is missing"><div><strong>There is no speaking voice here yet</strong><span className="muted">Download the speech model in Settings. Until then, a video has captions and music, but nobody speaks.</span></div>{settings}</section>}
    </>
  );
}

function One({ v, view, act, gone }: { v: VideoShown; view: VideosView; act: Act; gone: () => void }) {
  const [sure, setSure] = useState(false);
  const last = v.talk.at(-1);
  const undrawn = v.scenes.filter((s) => !s.still || s.wish).length;
  const go = (label: string) => <Button variant="primary" onClick={() => void act(request('videos.go', { id: v.id }))}>{label}</Button>;
  return (
    <article className="routine-one" aria-label={v.name}>
      <header>
        <div>
          <h1>{v.name}</h1>
          <p className="muted">{v.shape === 'tall' ? 'Upright' : 'Wide'}, {v.film && !v.old ? clock(v.film.seconds) : `about ${v.length} seconds`}{v.kind ? `. ${VIDEO_KINDS[v.kind]}` : ''}</p>
        </div>
      </header>
      {v.work && (
        <section className="video-work" role="status" aria-label="At work">
          <div><strong>{v.work.text}</strong><span className="muted">{v.work.all > 1 ? `${Math.min(v.work.all, Math.floor(v.work.done) + 1)} of ${v.work.all}` : ''}</span></div>
          {v.work.all > 1 && <progress max={v.work.all} value={v.work.done} aria-label={v.work.text} />}
          <Button onClick={() => void act(request('videos.stop', { id: v.id }))}><Square size={13} aria-hidden="true" /> Stop</Button>
        </section>
      )}
      {!v.work && v.problem && (
        <section className="routine-change" role="alert">
          <p><TriangleAlert size={14} aria-hidden="true" /> {v.problem}</p>
          <div className="routine-choices">{go('Go on')}</div>
        </section>
      )}
      {v.film && !v.old && !v.work && <Film v={v} />}
      {!v.work && !v.problem && v.scenes.length > 0 && v.state !== 'done' && (
        <section className="routine-yes" aria-label="Your yes">
          {v.state === 'stills' && !undrawn ? (
            <>
              <h2>{v.old ? 'Something is different now' : 'Look at the pictures'}</h2>
              <p>{v.old ? 'Milo films only the scenes that changed, and joins everything again.' : 'Each one is from near the end of its scene. When they are right, Milo films them. That takes about as long as the video itself.'}</p>
              {go(v.old ? 'Make the film again' : 'Film it')}
            </>
          ) : (
            <>
              <h2>{undrawn === v.scenes.length ? 'Read the words' : 'Some scenes are drawn again'}</h2>
              <p>{undrawn === v.scenes.length ? 'This is what the voice will say. Change what you like, and then Milo draws the scenes. That is the part that uses your models the most.' : `${undrawn} of ${v.scenes.length} scenes are different now and need a new drawing.`}</p>
              {go(undrawn === v.scenes.length ? 'Draw the scenes' : 'Draw them')}
            </>
          )}
        </section>
      )}
      {last && <section className="routine-talk" aria-label="What was said"><ul>{v.talk.slice(-2).map((t, i) => <li key={i} className={`is-${t.by}`}>{t.text}</li>)}</ul></section>}
      {Boolean(v.facts?.length) && (
        <p className="muted video-facts">Milo looked facts up before it wrote this: {v.facts!.map((f, i) => <span key={f.url}>{i > 0 && ', '}<a href={f.url} onClick={(e) => (e.preventDefault(), void request('link.open', { url: f.url, external: true }).catch(() => {}))}>{f.title}</a></span>)}, all in Wikipedia.</p>
      )}
      {Boolean(v.skills?.length) && <Skills v={v} act={act} />}
      {v.scenes.length > 0 && <Say v={v} act={act} />}
      {v.scenes.length > 0 && (
        <ol className="video-scenes" aria-label="Scenes">
          {v.scenes.map((s, i) => <Scene key={s.id} v={v} s={s} i={i} act={act} />)}
        </ol>
      )}
      {v.scenes.length > 0 && <Sound v={v} view={view} act={act} />}
      <Pictures v={v} act={act} />
      <Needs view={view} />
      <footer>
        {!onPhone && <Button variant="ghost" onClick={() => void request('videos.open', { id: v.id }).catch(() => {})}><FolderOpen size={14} aria-hidden="true" /> Open its folder</Button>}
        <Button variant="ghost" onClick={() => setSure(true)}><Trash2 size={14} aria-hidden="true" /> Remove</Button>
      </footer>
      {sure && (
        <Dialog title={`Remove “${v.name}”?`} close={() => setSure(false)}>
          <p>It goes from this list. Its folder with everything in it stays on your computer.</p>
          <div className="dialog-actions">
            <Button onClick={() => setSure(false)}>Keep it</Button>
            <Button variant="danger" onClick={() => void act(request('videos.remove', { id: v.id })).then((ok) => ok && gone())}>Remove it</Button>
          </div>
        </Dialog>
      )}
    </article>
  );
}

function Film({ v }: { v: VideoShown }) {
  const [copied, setCopied] = useState(false);
  const film = useVideoFile(v.id, undefined, v.film!.rev);
  const poster = useVideoFile(v.id, v.scenes[0]?.id, v.scenes[0]?.still || 0);
  return (
    <section className="video-film" aria-label="The film">
      <video key={v.film!.rev} className={`is-${v.shape}`} controls preload="metadata" poster={v.scenes[0]?.still ? poster : undefined} src={film} aria-label={v.name} />
      <div>
        <h2>It is ready</h2>
        <p className="muted">{clock(v.film!.seconds)}, {size(v.film!.bytes)}. In its folder there are also a cover picture{v.captions ? ', the captions as a file' : ''} and the text below.</p>
        {onPhone
          ? <Button variant="primary" disabled={!film} onClick={() => window.dispatchEvent(new CustomEvent('milo:save-file', { detail: { name: `${v.name}.mp4`, url: film } }))}>{film ? 'Save on this phone' : 'Fetching the film…'}</Button>
          : <Button variant="primary" onClick={() => void request('videos.open', { id: v.id }).catch(() => {})}><FolderOpen size={14} aria-hidden="true" /> Show the file</Button>}
        {v.description && (
          <div className="video-text">
            <p>{v.description}</p>
            <Button onClick={() => void navigator.clipboard.writeText(v.description).then(() => setCopied(true)).catch(() => {})}>{copied ? 'Copied' : 'Copy the text'}</Button>
          </div>
        )}
      </div>
    </section>
  );
}

/** Guides that were found for this video. The yes to the words is the yes to the ones that are on. */
function Skills({ v, act }: { v: VideoShown; act: Act }) {
  const [reading, setReading] = useState<string | null>(null);
  // Only their text is used: whoever draws a scene runs nothing.
  const skills = v.skills!.map((k) => ({ ...k, code: 0 }));
  const read = skills.find((k) => k.id === reading);
  return (
    <section className="plan-skills" aria-label="Skills">
      <h2>Skills</h2>
      <p>Guides by experts that show the models how to draw this well. {v.scenes.some((s) => s.still) ? 'New drawings follow the ones that are on.' : 'When you draw the scenes, that is also your yes to the ones that are on.'}</p>
      <SkillChoices skills={skills} parts={() => ['Drawing the scenes']} busy={Boolean(v.work)} change={(id, { on }) => void (on !== undefined && act(request('videos.set', { id: v.id, skill: { id, on } })))} read={setReading} />
      {read && <SkillReader skill={read} video={v.id} close={() => setReading(null)} />}
    </section>
  );
}

function Say({ v, act }: { v: VideoShown; act: Act }) {
  const [text, setText] = useState('');
  return (
    <form className="routine-line routine-say" onSubmit={(e) => (e.preventDefault(), void act(request('videos.say', { id: v.id, text })).then((ok) => ok && setText('')))}>
      <input aria-label="What should be different?" value={text} maxLength={4000} disabled={Boolean(v.work)} placeholder="What should be different in the whole video?" onChange={(e) => setText(e.target.value)} />
      <Button type="submit" disabled={Boolean(v.work) || !text.trim()}>Change it</Button>
    </form>
  );
}

function Scene({ v, s, i, act }: { v: VideoShown; s: VideoScene; i: number; act: Act }) {
  const [say, setSay] = useState(s.say);
  const [show, setShow] = useState(s.show);
  const [wish, setWish] = useState('');
  const known = useRef(s);
  useEffect(() => {
    // Milo may have written other words meanwhile. What the user types is not lost to a progress message.
    if (known.current.say !== s.say) setSay(s.say);
    if (known.current.show !== s.show) setShow(s.show);
    known.current = s;
  }, [s]);
  const busy = Boolean(v.work);
  const other = say.trim() !== s.say || (show.trim() !== s.show && Boolean(show.trim()));
  const send = (change: { say?: string; show?: string; move?: -1 | 1; remove?: boolean }) => act(request('videos.scene', { id: v.id, scene: s.id, ...change }));
  return (
    <li aria-label={`Scene ${i + 1}`}>
      {s.still ? <Still v={v} scene={s} className={`video-frame is-${v.shape}`} alt={`Scene ${i + 1}: ${s.title}`} /> : null}
      <div className="video-words">
        <div className="video-title">
          <strong>{i + 1}. {s.title}</strong>
          <small>{s.seconds ? `${s.seconds.toFixed(1)} s` : ''}</small>
          <Button variant="ghost" aria-label={`Move scene ${i + 1} up`} disabled={busy || i === 0} onClick={() => void send({ move: -1 })}><ArrowUp size={14} aria-hidden="true" /></Button>
          <Button variant="ghost" aria-label={`Move scene ${i + 1} down`} disabled={busy || i === v.scenes.length - 1} onClick={() => void send({ move: 1 })}><ArrowDown size={14} aria-hidden="true" /></Button>
          <Button variant="ghost" aria-label={`Remove scene ${i + 1}`} disabled={busy || v.scenes.length < 2} onClick={() => void send({ remove: true })}><Trash2 size={14} aria-hidden="true" /></Button>
        </div>
        <label><span>The voice says</span><textarea rows={2} maxLength={700} value={say} disabled={busy} onChange={(e) => setSay(e.target.value)} /></label>
        <details>
          <summary>What is seen</summary>
          <textarea aria-label={`What is seen in scene ${i + 1}`} rows={4} maxLength={2500} value={show} disabled={busy} onChange={(e) => setShow(e.target.value)} />
        </details>
        {other && (
          <div className="routine-choices">
            <Button variant="primary" disabled={busy} onClick={() => void send({ say: say.trim(), ...(show.trim() ? { show: show.trim() } : {}) })}>Keep my words</Button>
            <Button onClick={() => (setSay(s.say), setShow(s.show))}>Undo</Button>
          </div>
        )}
        {s.wish && !busy && <small>It gets a new drawing.</small>}
        {Boolean(s.faults?.length) && <details className="video-faults"><summary><TriangleAlert size={13} aria-hidden="true" /> Milo is not sure about this one</summary><ul>{s.faults!.map((f) => <li key={f}>{f}</li>)}</ul></details>}
        {s.still > 0 && (
          <form className="routine-line" onSubmit={(e) => (e.preventDefault(), void act(request('videos.say', { id: v.id, text: wish, scene: s.id })).then((ok) => ok && setWish('')))}>
            <input aria-label={`What should be different in scene ${i + 1}?`} value={wish} maxLength={4000} disabled={busy} placeholder="What should be different here?" onChange={(e) => setWish(e.target.value)} />
            <Button type="submit" disabled={busy || !wish.trim()}>Change</Button>
          </form>
        )}
      </div>
    </li>
  );
}

function Sound({ v, view, act }: { v: VideoShown; view: VideosView; act: Act }) {
  const set = (change: { voice?: VideoShown['voice']; music?: VideoShown['music']; turn?: VideoShown['turn']; captions?: boolean; sounds?: boolean }) => void act(request('videos.set', { id: v.id, ...change }));
  const busy = Boolean(v.work);
  return (
    <section className="routine-new video-sound" aria-label="Voice, music and captions">
      <h2><Captions size={16} aria-hidden="true" /> Voice, music and captions</h2>
      <div className="routine-models">
        <label><span>Voice</span><select value={v.voice} disabled={busy || !(view.speech || view.acts)} onChange={(e) => set({ voice: e.target.value as VideoShown['voice'] })}>{VOICES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}{Object.entries(VIDEO_ACTORS).map(([k, t]) => <option key={k} value={k} disabled={!view.acts}>{t}{view.acts ? '' : ' (a download in Settings)'}</option>)}<option value="none">Nobody speaks</option></select></label>
        <label><span>Music</span><select value={v.music} disabled={busy} onChange={(e) => set({ music: e.target.value as VideoShown['music'] })}>{Object.entries(VIDEO_TUNES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label><span>Between scenes</span><select value={v.turn || 'cut'} disabled={busy} onChange={(e) => set({ turn: e.target.value as VideoShown['turn'] })}>{Object.entries(VIDEO_TURNS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label className="routine-check"><input type="checkbox" role="switch" checked={v.captions} disabled={busy} onChange={(e) => set({ captions: e.target.checked })} /><span>Captions<small>{view.listens || !view.speech ? 'The spoken word stands out.' : 'With the model for voice typing, they stand at the exact word. Without it, Milo works out the moments.'}</small></span></label>
        <label className="routine-check"><input type="checkbox" role="switch" checked={v.sounds} disabled={busy} onChange={(e) => set({ sounds: e.target.checked })} /><span>Small sounds when things appear</span></label>
      </div>
    </section>
  );
}

function Pictures({ v, act }: { v: VideoShown; act: Act }) {
  return (
    <section className="routine-needs" aria-label="Your pictures">
      <div>
        <strong>Your pictures</strong>
        <span className="muted">{v.pictures.length ? v.pictures.map((p) => p.file).join(', ') : 'Screenshots, photos or a logo that scenes may show. Then say where they belong.'}</span>
        {v.pictures.length > 0 && <div className="routine-choices">{v.pictures.map((p) => <Button key={p.file} variant="ghost" disabled={Boolean(v.work)} onClick={() => void act(request('videos.pictures', { id: v.id, remove: p.file }))}>Remove {p.file}</Button>)}</div>}
      </div>
      <Button disabled={Boolean(v.work)} onClick={() => void act(addPictures(v.id))}><ImagePlus size={14} aria-hidden="true" /> Add pictures</Button>
    </section>
  );
}
