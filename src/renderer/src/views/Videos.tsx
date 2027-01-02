import { ArrowDown, ArrowLeft, ArrowUp, Captions, Clapperboard, FolderOpen, ImagePlus, Palette, Play, Scissors, Square, Trash2, TriangleAlert, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { VOICES } from '../../../shared/media';
import type { RoutineModels } from '../../../shared/routines';
import { VIDEO_ACTORS, VIDEO_CLIPS, VIDEO_KINDS, isDeep, isPaid, VIDEO_LENGTHS, VIDEO_SHAPES, VIDEO_STYLES, VIDEO_TUNES, VIDEO_TURNS, type VideoKind, type VideoLook, type VideoScene, type VideoShape, type VideoShown, type VideoStyle, type VideosView } from '../../../shared/videos';
import { SkillChoices, SkillReader } from '../components/Skills';
import { Button, Dialog } from '../components/ui';
import { onPhone } from '../device';
import { forVideos, takenByVideos } from '../askStart';
import { request } from '../state';
import { asBase64, pickPictures, useVideoFile } from '../videoFiles';
import { Cuts } from './Cuts';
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
  /** What the page is for: making a video, or cutting one that is there. `cut` is the opened recording. */
  const [own, setOwn] = useState(false);
  const [cut, setCut] = useState<string | null>(null);
  /** Words that came from “Ask Milo”. */
  const [given, setGiven] = useState<{ what: 'make' | 'edit'; words: string } | null>(null);
  useEffect(() => {
    const take = () => {
      const words = forVideos();
      if (!words) return;
      takenByVideos();
      setGiven(words);
      setOwn(words.what === 'edit');
      setOpen(null);
      setCut(null);
    };
    take();
    window.addEventListener('milo:videos-words', take);
    return () => window.removeEventListener('milo:videos-words', take);
  }, []);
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
  const create = async (idea: string, shape: VideoShape, length: number, models: RoutineModels, kind?: VideoKind, style?: VideoStyle, look?: string, blender?: boolean) => {
    const known = new Set(view?.videos.map((v) => v.id));
    const next = await request('videos.create', { idea, shape, length, models, kind, style, look, blender }).catch((e: Error) => (setError(e.message), null));
    if (!next) return false;
    setError('');
    setView(next);
    setOpen(next.videos.find((v) => !known.has(v.id))?.id ?? null);
    return true;
  };
  return (
    <div className="plugins-view routines-page videos-page">
      <header className="plugins-head">
        {cut ? (
          <Button variant="ghost" className="routine-back" onClick={() => (setCut(null), setError(''))}><ArrowLeft size={15} aria-hidden="true" /> All recordings</Button>
        ) : chosen ? (
          <Button variant="ghost" className="routine-back" onClick={() => (setOpen(null), setError(''))}><ArrowLeft size={15} aria-hidden="true" /> All videos</Button>
        ) : (
          <>
            <h1><Clapperboard size={20} aria-hidden="true" /> Videos</h1>
            <p className="muted">{own ? `Say what should happen to a film or a sound of yours. You look at what stays first, and then Milo cuts it on ${onPhone ? 'your' : 'this'} computer.` : `Short videos that explain or show something. You check the words and the pictures first, and then Milo speaks, films and joins it on ${onPhone ? 'your' : 'this'} computer.`}</p>
            <div className="skill-kinds video-ways" role="group" aria-label="What to do">
              <button type="button" aria-pressed={!own} onClick={() => (setOwn(false), setError(''))}><Clapperboard size={14} aria-hidden="true" /> Make a video</button>
              <button type="button" aria-pressed={own} onClick={() => (setOwn(true), setError(''))}><Scissors size={14} aria-hidden="true" /> Edit my recording</button>
            </div>
          </>
        )}
      </header>
      <div key={chosen?.id ?? cut ?? String(own)} className="plugins-body routines-body">
        {error && <p role="alert" className="inline-error">{error}</p>}
        {own && !chosen && <Cuts given={given?.what === 'edit' ? given.words : ''} open={cut} setOpen={setCut} setError={setError} />}
        {view && !chosen && !own && (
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
            <NewVideo key={given?.words || ''} given={given?.what === 'make' ? given.words : ''} create={create} last={view.videos[0]} view={view} act={act} />
            <Needs view={view} />
          </>
        )}
        {view && chosen && <One key={chosen.id} v={chosen} view={view} act={act} gone={() => setOpen(null)} />}
      </div>
    </div>
  );
}

/** How the pictures are made. Blender takes longer and looks better, and is offered only where it is on the computer. */
function Drawn({ value, blender, there, paints, disabled, change }: { /** A model for pictures is there. */ paints: boolean; value: VideoStyle; blender?: boolean; there?: boolean; disabled: boolean; change: (style: VideoStyle, blender: boolean) => void }) {
  const by = value === 'solid' && Boolean(blender);
  return (
    <select value={by ? 'blender' : value} disabled={disabled} onChange={(e) => change(e.target.value === 'blender' ? 'solid' : (e.target.value as VideoStyle), e.target.value === 'blender')}>
      {Object.entries(VIDEO_STYLES).map(([k, t]) => <option key={k} value={k} disabled={k === 'painted' && !paints && value !== k}>{k === 'painted' && !paints ? `${t} (needs a model for pictures, see Settings)` : t}</option>)}
      {(there || by) && <option value="blender">3D by Blender (slower, finest)</option>}
    </select>
  );
}

function NewVideo({ given, create, last, view, act }: { view: VideosView; act: Act; given: string; create: (idea: string, shape: VideoShape, length: number, models: RoutineModels, kind?: VideoKind, style?: VideoStyle, look?: string, blender?: boolean) => Promise<boolean>; last?: VideoShown }) {
  const [idea, setIdea] = useState(given);
  const [shape, setShape] = useState<VideoShape>(last?.shape || 'tall');
  const [kind, setKind] = useState<VideoKind | ''>('');
  const [style, setStyle] = useState<VideoStyle>(last?.style || 'solid');
  const [blender, setBlender] = useState(Boolean(last?.blender && view.blender));
  const [length, setLength] = useState<number>(last?.length || 45);
  const [models, setModels] = useState<RoutineModels>(last?.models || { team: 'free', share: false, budget: 10 });
  const [busy, setBusy] = useState(false);
  const [look, setLook] = useState('');
  const learned = view.looks.find((l) => l.id === look);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    if (await create(idea.trim(), shape, length, models, kind || undefined, learned ? undefined : style, learned?.id, !learned && style === 'solid' && blender ? true : undefined)) setIdea('');
    setBusy(false);
  };
  return (
    <form className="routine-new" onSubmit={(e) => void send(e)}>
      <label htmlFor="video-idea">What should the video be about?</label>
      <textarea id="video-idea" rows={4} maxLength={8000} value={idea} placeholder="In your own words: what it says, who it is for, and facts or numbers that have to be in it" onChange={(e) => setIdea(e.target.value)} />
      {!idea && <div className="skill-kinds" role="group" aria-label="Examples">{IDEAS.map((i) => <button type="button" key={i} onClick={() => setIdea(i)}>{i}</button>)}</div>}
      <div className="routine-models">
        <label><span>Kind</span><select value={kind} onChange={(e) => setKind(e.target.value as VideoKind | '')}><option value="">Milo decides</option>{Object.entries(VIDEO_KINDS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label><span>Look</span><select value={learned ? look : ''} onChange={(e) => setLook(e.target.value)}><option value="">Milo decides</option>{view.looks.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label><span>Pictures</span><Drawn value={learned ? learned.style : style} blender={!learned && blender} there={view.blender} paints={Boolean(view.painters?.length)} disabled={Boolean(learned)} change={(s, b) => (setStyle(s), setBlender(b))} /></label>
        <label><span>Shape</span><select value={shape} onChange={(e) => setShape(e.target.value as VideoShape)}>{Object.entries(VIDEO_SHAPES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label><span>Length</span><select value={length} onChange={(e) => setLength(Number(e.target.value))}>{VIDEO_LENGTHS.map((n) => <option key={n} value={n}>about {n} seconds</option>)}</select></label>
      </div>
      {learned && <LookCard look={learned} forget={() => void act(request('videos.forget', { look: learned.id }))} />}
      <Learn view={view} models={models} act={act} done={setLook} />
      <Models models={models} set={setModels} one="One script or drawing may use" />
      <Button type="submit" variant="primary" disabled={busy || idea.trim().length < 3}>Write the script</Button>
    </form>
  );
}

const ROLES = ['sky', 'back', 'ground', 'main', 'accent', 'water', 'ink'] as const;
/** What was learned, so that the person sees whether it is right. */
function LookCard({ look, forget }: { look: VideoLook; forget: () => void }) {
  return (
    <section className="video-look" aria-label={`The look “${look.name}”`}>
      <div className="video-look-colours" role="img" aria-label="Its colours">{ROLES.map((r) => <span key={r} style={{ background: look.colours[r] }} />)}</div>
      <div>
        <strong>{look.name}</strong>
        <small className="muted">Learned from {look.from}. Letters like {look.font}, {look.style === 'solid' ? '3D' : 'flat'}, {VIDEO_TUNES[look.music].toLowerCase()} music.</small>
        <ul>{look.lines.map((l) => <li key={l}>{l}</li>)}</ul>
      </div>
      <Button variant="ghost" aria-label={`Remove the look ${look.name}`} onClick={forget}><Trash2 size={14} aria-hidden="true" /></Button>
    </section>
  );
}
function Learn({ view, models, act, done }: { view: VideosView; models: RoutineModels; act: Act; done: (look: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const learn = async (work: Promise<VideosView>) => {
    const known = new Set(view.looks.map((l) => l.id));
    let next: VideosView | null = null;
    if (!(await act(work.then((v) => (next = v))))) return;
    const fresh = (next as VideosView | null)?.looks.find((l) => !known.has(l.id));
    if (!fresh) return;
    done(fresh.id);
    setOpen(false);
    setText('');
  };
  const file = async () => {
    if (!onPhone) return learn(request('videos.learn', { from: 'file', models }));
    const [one] = await pickPictures();
    if (one) await learn(asBase64(one).then((base64) => request('videos.learnPicture', { name: one.name || 'look.jpg', base64, models })));
  };
  if (view.learning) return <p className="video-learning" role="status"><Palette size={14} aria-hidden="true" /> Learning a look: {view.learning}…</p>;
  if (!open) return <Button className="video-learn-open" onClick={() => setOpen(true)}><Palette size={14} aria-hidden="true" /> Learn a look</Button>;
  const site = /^(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:[/?#:]\S*)?$/i.test(text.trim());
  // Enter here must not send the form around it.
  const go = () => void (text.trim() && learn(request('videos.learn', { from: site ? 'web' : 'words', text: text.trim(), models })));
  return (
    <section className="video-learn" aria-label="Learn a look">
      <div><strong>Learn a look</strong><small className="muted">Milo learns colours, letters, movement and mood. Words, logos, characters and music of the original are never taken.</small></div>
      <div className="routine-line">
        <input aria-label="A website, or how it should look" value={text} maxLength={2000} placeholder="A website, a public reel, or your words: dark, glowing, calm, like a planetarium" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), go())} />
        <Button disabled={!text.trim()} onClick={go}>{site ? 'Open and learn' : 'Learn'}</Button>
      </div>
      <div className="routine-choices">
        <Button disabled={!view.editor} onClick={() => void file()}><ImagePlus size={14} aria-hidden="true" /> {onPhone ? 'Choose a picture' : 'Choose a video or a picture'}</Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>Close</Button>
      </div>
    </section>
  );
}

/** What is missing on this computer. A video without a voice works too. */
function Needs({ view }: { view: VideosView }) {
  const settings = <Button onClick={() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'models' } }))}>Open AI & Agents</Button>;
  return (
    <>
      {!view.editor && <section className="routine-needs" aria-label="FFmpeg is missing"><div><strong>FFmpeg is not on this computer</strong><span className="muted">Milo needs it to make the film. Words and pictures work without it.</span></div>{settings}</section>}
      {!view.speech && !view.eleven && <section className="routine-needs" aria-label="The voice is missing"><div><strong>There is no speaking voice here yet</strong><span className="muted">Download the speech model in Settings. Until then, a video has captions and music, but nobody speaks.</span></div>{settings}</section>}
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
          <p className="muted">{v.shape === 'tall' ? 'Upright' : 'Wide'}, {v.film && !v.old ? clock(v.film.seconds) : `about ${v.length} seconds`}{v.kind ? `. ${VIDEO_KINDS[v.kind]}` : ''}{v.style === 'solid' ? '. In 3D' : v.style === 'anime' ? '. Anime' : v.style === 'painted' ? '. Painted anime' : ''}</p>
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
              <Paid v={v} view={view} />
              {go(v.old ? 'Make the film again' : 'Film it')}
            </>
          ) : (
            <>
              <h2>{undrawn === v.scenes.length ? 'Read the words' : 'Some scenes are drawn again'}</h2>
              <p>{undrawn === v.scenes.length ? 'This is what the voice will say. Change what you like, and then Milo draws the scenes. That is the part that uses your models the most.' : `${undrawn} of ${v.scenes.length} scenes are different now and need a new drawing.`}</p>
              <Paid v={v} view={view} />
              {go(undrawn === v.scenes.length ? 'Draw the scenes' : 'Draw them')}
            </>
          )}
        </section>
      )}
      {v.back !== null && !v.work && v.scenes.length > 0 && <Button variant="ghost" className="video-back" onClick={() => void act(request('videos.back', { id: v.id }))}><Undo2 size={14} aria-hidden="true" /> Take back “{v.back.length > 60 ? `${v.back.slice(0, 57)}…` : v.back}”</Button>}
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
      <input aria-label="What should be different?" value={text} maxLength={4000} disabled={Boolean(v.work)} placeholder={v.scenes.some((s) => s.still) ? 'What should be different? For example: the music quieter, a bit faster, in 3D' : 'What should be different in the whole video?'} onChange={(e) => setText(e.target.value)} />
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
            <input aria-label={`What should be different in scene ${i + 1}?`} value={wish} maxLength={4000} disabled={busy} placeholder="What should be different here? For example: darker, or a dog instead of a cat" onChange={(e) => setWish(e.target.value)} />
            <Button type="submit" disabled={busy || !wish.trim()}>Change</Button>
          </form>
        )}
      </div>
    </li>
  );
}

const SPEEDS: [number, string][] = [[0.8, 'Slow'], [0.9, 'A little slower'], [1, 'Normal'], [1.12, 'A little faster'], [1.25, 'Fast']];
const LOUD: [number, string][] = [[-10, 'Very quiet'], [-5, 'Quieter'], [0, 'Normal'], [4, 'Louder'], [8, 'Loud']];
const near = (all: [number, string][], x: number) => all.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a))[0];
/** What a voice of ElevenLabs costs, before it is used. */
function Paid({ v, view }: { v: VideoShown; view: VideosView }) {
  if (!isPaid(v.voice)) return null;
  const e = view.eleven;
  if (!e) return <p className="muted">ElevenLabs is not connected now, so a free voice speaks the words.</p>;
  const some = (n: number) => n.toLocaleString();
  return (
    <p className={v.unspoken > e.left ? 'inline-error' : 'muted'}>
      {v.unspoken ? `The voice costs about ${some(v.unspoken)} of the ${some(e.left)} credits that you have left at ElevenLabs. Words that you change later cost again.` : 'The voice is made already and costs no more credits.'}
      {e.free && ' On the free plan there, the film is not for business, and you have to name elevenlabs.io when you publish it.'}
    </p>
  );
}
function Sound({ v, view, act }: { v: VideoShown; view: VideosView; act: Act }) {
  const set = (change: { voice?: VideoShown['voice']; music?: VideoShown['music']; turn?: VideoShown['turn']; style?: VideoStyle; look?: string; mix?: VideoShown['mix']; captions?: boolean; sounds?: boolean; blender?: boolean; clips?: VideoShown['clips'] | 'none' }) => void act(request('videos.set', { id: v.id, ...change }));
  const busy = Boolean(v.work);
  return (
    <section className="routine-new video-sound" aria-label="Pictures, voice and music">
      <h2><Captions size={16} aria-hidden="true" /> Pictures, voice and music</h2>
      <div className="routine-models">
        {(view.looks.length > 0 || v.learned) && <label><span>Look</span><select value={v.learned?.id || ''} disabled={busy} onChange={(e) => e.target.value && set({ look: e.target.value })}>{!v.learned && <option value="">Milo’s own</option>}{v.learned && !view.looks.some((l) => l.id === v.learned!.id) && <option value={v.learned.id}>{v.learned.name}</option>}{view.looks.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
        <label><span>Pictures</span><Drawn value={v.style || 'flat'} blender={v.blender} there={view.blender} paints={Boolean(view.painters?.length)} disabled={busy} change={(style, blender) => set({ style, blender })} /></label>
        {v.style !== 'painted' && (isDeep(v.style) || v.models.team === 'free') && (view.clips?.length || v.clips) && <label><span>Short clips by AI, at most two</span><select value={v.clips || 'none'} disabled={busy} onChange={(e) => set({ clips: e.target.value as 'none' })}><option value="none">None</option>{Object.entries(VIDEO_CLIPS).map(([k, t]) => (view.clips?.includes(k as 'here') || v.clips === k) && <option key={k} value={k}>{t}</option>)}</select></label>}
        <label><span>Voice</span><select value={v.voice} disabled={busy || !(view.speech || view.acts || view.eleven)} onChange={(e) => set({ voice: e.target.value as VideoShown['voice'] })}>{VOICES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}{Object.entries(VIDEO_ACTORS).map(([k, t]) => <option key={k} value={k} disabled={!view.acts}>{t}{view.acts ? '' : ' (a download in Settings)'}</option>)}{(view.eleven || isPaid(v.voice)) && <optgroup label="ElevenLabs, with your credits">{isPaid(v.voice) && !view.eleven?.voices.some((x) => `eleven:${x.id}` === v.voice) && <option value={v.voice}>A voice that is not there now</option>}{view.eleven?.voices.map((x) => <option key={x.id} value={`eleven:${x.id}`}>{x.name}</option>)}</optgroup>}<option value="none">Nobody speaks</option></select></label>
        <label><span>Music</span><select value={v.music} disabled={busy} onChange={(e) => set({ music: e.target.value as VideoShown['music'] })}>{Object.entries(VIDEO_TUNES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label><span>Between scenes</span><select value={v.turn || 'cut'} disabled={busy} onChange={(e) => set({ turn: e.target.value as VideoShown['turn'] })}>{Object.entries(VIDEO_TURNS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label><span>Speed</span><select value={near(SPEEDS, v.mix?.speed ?? 1)} disabled={busy} onChange={(e) => set({ mix: { speed: Number(e.target.value) } })}>{SPEEDS.map(([n, t]) => <option key={n} value={n}>{t}</option>)}</select></label>
        {v.music !== 'none' && <label><span>Loudness of the music</span><select value={near(LOUD, v.mix?.music ?? 0)} disabled={busy} onChange={(e) => set({ mix: { music: Number(e.target.value) } })}>{LOUD.map(([n, t]) => <option key={n} value={n}>{t}</option>)}</select></label>}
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
