import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AudioLines, Download, ExternalLink, Play, RefreshCw, X } from 'lucide-react';
import { LANGUAGES, LICENCE_NOTE, MEDIA_PARTS, MEDIA_WORDS, MOODS, PICTURE_SERVICES, VOICES, inBytes, wantsTo, type LanguageId, type MediaPart, type MoodId, type MediaView, type PartView, type PictureService, type VoiceId } from '../../../shared/media';
import { request } from '../state';
import { SettingsGroup } from './SettingsControls';
import { Button } from './ui';

export function Key({ service, done, cancel }: { service: PictureService; done: (view: MediaView) => void; cancel: () => void }) {
  const [key, setKey] = useState('');
  const [account, setAccount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cloudflare = service === 'cloudflare';
  return (
    <form
      className="media-key"
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        void request('media.connect', { service, key: key.trim(), ...(cloudflare ? { account: account.trim() } : {}) }).then(done).catch((x: Error) => setError(x.message)).finally(() => setBusy(false));
      }}
    >
      {cloudflare && (
        <>
          <ol>
            <li>Choose “Open Cloudflare” above, and sign in or make a free account.</li>
            <li>On its page “Workers AI”, choose “Use REST API”, then “Create a Workers AI API Token”.</li>
            <li>Copy the token and the account ID from there into these two fields.</li>
          </ol>
          <label>Account ID<input value={account} onChange={(e) => setAccount(e.target.value)} autoComplete="off" spellCheck={false} maxLength={40} required /></label>
        </>
      )}
      <label>{cloudflare ? 'API token' : 'Key'}<input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} maxLength={400} required /></label>
      <small>Milo checks the key with the service and keeps it encrypted on this computer. Agents never see it.</small>
      {error && <p role="alert" className="inline-error">{error}</p>}
      <div className="free-actions">
        <Button type="submit" variant="primary" disabled={busy || !key.trim() || (cloudflare && !account.trim())} aria-busy={busy}>{busy ? 'Checking…' : 'Connect'}</Button>
        <Button type="button" variant="ghost" onClick={cancel}>Cancel</Button>
      </div>
    </form>
  );
}

/** ElevenLabs: voices for videos with the credits of the user's own account. */
function Eleven({ view, setView, page }: { view: MediaView; setView: (view: MediaView) => void; page: () => void }) {
  const [asks, setAsks] = useState(false);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const e = view.eleven;
  const send = (value: string | null) => {
    setBusy(true);
    setError('');
    void request('media.eleven', { key: value }).then((v) => (setView(v), setAsks(false), setKey(''))).catch((x: Error) => setError(x.message)).finally(() => setBusy(false));
  };
  return (
    <div className="free-part">
      <div className="free-part-head"><h3>Voices of ElevenLabs</h3></div>
      <p className="muted">A choice for the voice of your videos. Milo’s own voices stay the standard: they are free and run on this computer.</p>
      <div className="free-source">
        <div className="free-source-head">
          <div>
            <h3>ElevenLabs{e && <span className="free-on">Connected</span>}</h3>
            <p>{e ? `${e.left.toLocaleString()} of ${e.all.toLocaleString()} credits left${e.again ? `, new ones on ${new Date(e.again).toLocaleDateString([], { day: 'numeric', month: 'long' })}` : ''}. Choose the voice in a video, under “Pictures, voice and music”.` : 'Uses the credits of your own account, about one for each letter. Before a video is spoken, Milo says what it costs. The words go to ElevenLabs.'}</p>
            <p>The free plan there is not for business, and you have to name elevenlabs.io when you publish the film.</p>
          </div>
          <div className="free-actions">
            <Button variant="ghost" onClick={page}><ExternalLink size={14} aria-hidden="true" /> Open ElevenLabs</Button>
            {!asks && <Button disabled={busy} aria-label={e ? 'Change key for ElevenLabs' : 'Connect ElevenLabs'} onClick={() => setAsks(true)}>{e ? 'Change key' : 'Connect'}</Button>}
            {e && <Button variant="ghost" disabled={busy} aria-label="Remove the key of ElevenLabs" onClick={() => send(null)}>Remove</Button>}
          </div>
        </div>
        {asks && (
          <form className="media-key" onSubmit={(x) => { x.preventDefault(); send(key.trim()); }}>
            <ol>
              <li>Choose “Open ElevenLabs” above, and sign in or make a free account.</li>
              <li>Create a key there with Text to Speech, and with reading for Voices and User.</li>
              <li>Copy it into this field.</li>
            </ol>
            <label>Key<input type="password" value={key} onChange={(x) => setKey(x.target.value)} autoComplete="off" spellCheck={false} maxLength={400} required /></label>
            <small>Milo checks the key with the service and keeps it encrypted on this computer. Agents never see it.</small>
            <div className="free-actions">
              <Button type="submit" variant="primary" disabled={busy || !key.trim()} aria-busy={busy}>{busy ? 'Checking…' : 'Connect'}</Button>
              <Button type="button" variant="ghost" onClick={() => (setAsks(false), setKey(''), setError(''))}>Cancel</Button>
            </div>
          </form>
        )}
        {error && <p role="alert" className="inline-error">{error}</p>}
      </div>
    </div>
  );
}

/** Videos at Agnes: its own key, because no other service makes videos for nothing. */
function Films({ view, setView, page }: { view: MediaView; setView: (view: MediaView) => void; page: () => void }) {
  const [asks, setAsks] = useState(false);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = (value: string | null) => {
    setBusy(true);
    setError('');
    void request('media.video', { key: value }).then((v) => (setView(v), setAsks(false), setKey(''))).catch((e: Error) => setError(e.message)).finally(() => setBusy(false));
  };
  return (
    <div className="free-part">
      <div className="free-part-head"><h3>Videos</h3></div>
      <p className="muted">The model below makes them on this computer. When it is not there, Agnes can make them online.</p>
      <div className="free-source">
        <div className="free-source-head">
          <div>
            <h3>Agnes{view.films && <span className="free-on">Connected</span>}</h3>
            <p>Short videos for nothing at the moment. Milo reads Agnes’ price page before it asks for one, and stops when it no longer says so. With a paid Agent Plan there, videos use up its credits. Agnes may train on what you send, so private projects never use it.</p>
          </div>
          <div className="free-actions">
            <Button variant="ghost" onClick={page}><ExternalLink size={14} aria-hidden="true" /> Open Agnes</Button>
            {!asks && <Button aria-label={`${view.films ? 'Change key for' : 'Connect'} Agnes`} onClick={() => setAsks(true)}>{view.films ? 'Change key' : 'Connect'}</Button>}
            {view.films && <Button variant="ghost" aria-label="Remove the key of Agnes" disabled={busy} onClick={() => send(null)}>Remove</Button>}
          </div>
        </div>
        {asks && (
          <form className="media-key" onSubmit={(e) => (e.preventDefault(), send(key.trim()))}>
            <label>Key<input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} maxLength={400} required /></label>
            <small>On Agnes’ page open “API Keys”, make a key and copy it. Milo keeps it encrypted on this computer. Agents never see it.</small>
            <div className="free-actions">
              <Button type="submit" variant="primary" disabled={busy || !key.trim()} aria-busy={busy}>{busy ? 'Checking…' : 'Connect'}</Button>
              <Button type="button" variant="ghost" onClick={() => setAsks(false)}>Cancel</Button>
            </div>
          </form>
        )}
        {error && <p role="alert" className="inline-error">{error}</p>}
      </div>
    </div>
  );
}

const PARTS: Record<MediaPart, { name: string; about: string }> = {
  speech: { name: 'Spoken texts', about: 'English voices, on the processor. Kokoro 82M, Apache 2.0, prepared by sherpa-onnx.' },
  moods: { name: 'A voice with moods', about: 'An English man and woman who act what they say: sad, overjoyed, whispering, furious. For games, stories and videos. Uses the graphics card, and takes about as long as the speech is. Qwen3-TTS 1.7B, Apache 2.0, run by speech.cpp.' },
  voices: { name: 'Other languages', about: `Voices for ${LANGUAGES.length} languages, among them Hindi, Spanish, Arabic and Japanese, on the processor. Supertonic 3, prepared by sherpa-onnx.` },
  music: { name: 'Music', about: 'Up to two minutes without singing, on the processor. Stable Audio 3 Small.' },
  effects: { name: 'Sound effects', about: 'Real sounds from a description, such as a creaking door or thunder, up to 30 seconds, on the processor. Stable Audio 3 Small SFX. It shares files with the music model, so the second of the two is a smaller download.' },
  drawing: { name: 'Pictures without a service', about: 'Takes over when no service above can make a picture, also for private projects. Uses the graphics card. Z-Image-Turbo, Apache 2.0, run by stable-diffusion.cpp.' },
  anime: { name: 'Pictures like an anime film', about: 'Paints the shots of “Painted anime” videos, in 15 to 45 seconds each. Uses the graphics card, and nothing leaves this computer. Without it, a service above or the model for pictures paints them. Anima Turbo, run by stable-diffusion.cpp.' },
  depth: { name: 'Depth for photos', about: 'Your own photos in the videos that Milo makes become deep: the camera moves past what is near. A second or two for a photo, on the processor. Depth Anything V2 Small, Apache 2.0.' },
  video: { name: 'Videos', about: 'Up to 5 seconds without sound. Uses the graphics card for several minutes. FastWan 2.2, Apache 2.0, run by stable-diffusion.cpp.' },
  reels: { name: 'Public reels and YouTube', about: 'Milo reads public posts from their link without this: LinkedIn, X, Instagram and more. With it, Milo also gets the reels whose film is not in the page, and what is said in YouTube films. Never with an account, slowly, and nothing of it is kept. When a site says no, Milo leaves it alone for an hour. The rules of each site apply to you as well. yt-dlp, a free program by its own project.' },
};
/** The model for other languages has voices of its own. */
const PEOPLE: [VoiceId, string][] = [['heart', 'A woman'], ['bella', 'A woman, higher'], ['nicole', 'A woman, lower'], ['michael', 'A man'], ['george', 'A man, higher'], ['fenrir', 'A man, lower']];
const busy = (view: PartView) => view.state === 'downloading' || view.state === 'checking';

/** One model on this computer: why it cannot run here, its download, or that it is there. */
function Part({ part, view, act, open, children }: { part: MediaPart; view: PartView; act: (work: Promise<MediaView>) => void; open: (page: 'music-licence' | 'voices-licence' | 'anime-licence') => void; children?: ReactNode }) {
  const { name, about } = PARTS[part];
  return (
    <div className="free-source">
      <div className="free-source-head">
        <div>
          <h3>{name}{view.state === 'ready' && !view.blocked && <span className="free-on">Ready</span>}</h3>
          <p>{about}</p>
          {part === 'voices' && <p>You may also use it to earn money, but not to harm or deceive anybody. Downloading it means that you accept its <button type="button" className="media-link" onClick={() => open('voices-licence')}>licence</button> (OpenRAIL-M).</p>}
          {part === 'anime' && (
            <p>
              The pictures may be used for anything. The model itself is only for uses that earn no money. Downloading it from Hugging Face means that you accept its{' '}
              <button type="button" className="media-link" onClick={() => open('anime-licence')}>licence</button>. <small>The CircleStone Model is licensed by CircleStone Labs LLC under the CircleStone Non-Commercial License. Copyright CircleStone Labs LLC. IN NO EVENT SHALL CIRCLESTONE LABS LLC BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH USE OF THIS MODEL. Here in a smaller form (GGUF). Built on NVIDIA Cosmos.</small>
            </p>
          )}
          {(part === 'music' || part === 'effects') && (
            <p>
              Powered by Stability AI. Free for people and companies below 1 million US dollars of income a year; whoever earns money with it has to register there, which costs nothing. Downloading it means that you accept its{' '}
              <button type="button" className="media-link" onClick={() => open('music-licence')}>licence</button>. <small>This Stability AI Model is licensed under the Stability AI Community License, Copyright © Stability AI Ltd. All Rights Reserved.</small>
            </p>
          )}
          {view.blocked && <p><strong>Not on this computer.</strong> {view.blocked}</p>}
        </div>
        <div className="free-actions">
          {view.state === 'missing' && !view.blocked && <Button aria-label={`Download ${name.toLowerCase()}`} onClick={() => act(request('media.download', { part, action: 'start' }))}>{view.done ? `Continue (${inBytes(view.total - view.done)} left)` : `Download (${inBytes(view.total)})`}</Button>}
          {(view.state === 'ready' || (view.state === 'missing' && view.done > 0)) && <Button data-tone="destructive" aria-label={`Remove ${name.toLowerCase()}`} onClick={() => act(request('media.remove', { part }))}>Remove ({inBytes(view.done)})</Button>}
        </div>
      </div>
      {busy(view) && <Progress part={part} view={view} act={act} />}
      {view.state === 'ready' && !view.blocked && children}
      {view.error && <p role="alert" className="inline-error">{view.error}</p>}
    </div>
  );
}
function Progress({ part, view, act }: { part: MediaPart; view: PartView; act: (work: Promise<MediaView>) => void }) {
  return (
    <div className="free-download">
      <div role="status">{view.state === 'checking' ? 'Checking the file…' : `${inBytes(view.done)} of ${inBytes(view.total)}`}</div>
      <progress aria-label={`Download of ${PARTS[part].name.toLowerCase()}`} max={view.total} value={view.done} />
      <Button variant="ghost" onClick={() => act(request('media.download', { part, action: 'cancel' }))}>Pause</Button>
    </div>
  );
}

/** Plays one WAV file that Milo makes when it is asked for. */
function useListen() {
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState('');
  const playing = useRef<AudioContext | null>(null);
  const stop = () => {
    void playing.current?.close();
    playing.current = null;
  };
  useEffect(() => stop, []);
  const listen = async (make: () => Promise<Uint8Array>) => {
    setSpeaking(true);
    setError('');
    try {
      const data = await make();
      stop();
      const audio = (playing.current = new AudioContext());
      const sound = audio.createBufferSource();
      sound.buffer = await audio.decodeAudioData(new Uint8Array(data).buffer);
      sound.connect(audio.destination);
      sound.start();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSpeaking(false);
    }
  };
  return { speaking, error, listen };
}
/** The moods to hear, spoken by the man or the woman. */
function Actors() {
  const [who, setWho] = useState<'woman' | 'man'>('woman');
  const [mood, setMood] = useState<MoodId>(MOODS[0].id);
  const { speaking, error, listen } = useListen();
  return (
    <>
      <div className="media-voice">
        <select aria-label="Who speaks" value={who} onChange={(e) => setWho(e.target.value as 'woman' | 'man')}><option value="woman">A woman</option><option value="man">A man</option></select>
        <select aria-label="Mood to hear" value={mood} onChange={(e) => setMood(e.target.value as MoodId)}>{MOODS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        <Button aria-label="Listen to this mood" onClick={() => void listen(() => request('media.act', { who, mood }))} disabled={speaking} aria-busy={speaking}><Play size={14} aria-hidden="true" /> {speaking ? 'Speaking…' : 'Listen'}</Button>
      </div>
      {error && <p role="alert" className="inline-error">{error}</p>}
    </>
  );
}
function Voices({ tongues = false }: { tongues?: boolean }) {
  const [language, setLanguage] = useState<LanguageId>(LANGUAGES[0].id);
  const [voice, setVoice] = useState<VoiceId>(VOICES[0].id);
  const { speaking, error, listen } = useListen();
  return (
    <>
      <div className="media-voice">
        {tongues && <select aria-label="Language to hear" value={language} onChange={(e) => setLanguage(e.target.value as LanguageId)}>{LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}
        <select aria-label="Voice to hear" value={voice} onChange={(e) => setVoice(e.target.value as VoiceId)}>{tongues ? PEOPLE.map(([id, name]) => <option key={id} value={id}>{name}</option>) : VOICES.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
        <Button aria-label={tongues ? 'Listen to this language' : undefined} onClick={() => void listen(() => request('media.listen', { voice, ...(tongues ? { language } : {}) }))} disabled={speaking} aria-busy={speaking}><Play size={14} aria-hidden="true" /> {speaking ? 'Speaking…' : 'Listen'}</Button>
      </div>
      {error && <p role="alert" className="inline-error">{error}</p>}
    </>
  );
}

/** Follows the downloads closely while one runs, and hears from the main process when something begins. */
export function useMedia() {
  const [view, setView] = useState<MediaView | null>(null);
  const loading = Boolean(view && Object.values(view.parts).some(busy));
  useEffect(() => {
    let live = true;
    const read = () => void request('media.view', undefined).then((v) => live && setView(v)).catch(() => {});
    read();
    const off = window.milo?.onPush((p) => p.type === 'media' && read());
    const timer = loading ? setInterval(read, 1000) : undefined;
    return () => {
      live = false;
      off?.();
      clearInterval(timer);
    };
  }, [loading]);
  return [view, setView] as const;
}

/** In the sidebar: an agent in Work asks for a model, and how far an allowed download is. */
export function MediaNews({ collapsed }: { collapsed: boolean }) {
  const [view, setView] = useMedia();
  const [error, setError] = useState('');
  const settings = () => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'models', target: '#media' } }));
  if (!view) return null;
  const loading = MEDIA_PARTS.filter((p) => busy(view.parts[p]));
  const [asked] = view.asks;
  if (!asked && !loading.length) return null;
  const percent = loading.length ? Math.floor((100 * loading.reduce((n, p) => n + view.parts[p].done, 0)) / loading.reduce((n, p) => n + view.parts[p].total, 0)) : 0;
  if (!asked || collapsed)
    return (
      <button type="button" className="nav-item update-button" aria-label={asked ? `An agent asks for ${MEDIA_WORDS[asked].thing}` : 'Downloading a model'} title={asked ? `An agent asks for ${MEDIA_WORDS[asked].thing}` : `Downloading ${loading.map((p) => MEDIA_WORDS[p].model).join(', ')}`} onClick={settings}>
        <Download size={18} />
        <span>{asked ? `May I ${wantsTo(asked)}?` : `Downloading ${MEDIA_WORDS[loading[0]].model}`}</span>
        {!asked && <small>{percent}%</small>}
      </button>
    );
  const { total, done } = view.parts[asked];
  const say = (yes: boolean) => {
    setError('');
    void request('media.answer', { part: asked, yes }).then(setView).catch((e: Error) => setError(e.message));
  };
  return (
    <section className="update-popup" aria-label="An agent asks for a download">
      <Download size={16} aria-hidden="true" />
      <div>
        <strong role="status">An agent wants to {wantsTo(asked)}</strong>
        <small>{MEDIA_WORDS[asked].model}, {inBytes(total - done)}, once. It runs on this computer.{LICENCE_NOTE[asked]}</small>
      </div>
      <button type="button" className="auto-popup-close" onClick={() => say(false)} aria-label="Dismiss"><X size={14} aria-hidden="true" /></button>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <footer>
        <Button variant="primary" onClick={() => say(true)}>Download</Button>
        <Button variant="ghost" onClick={() => say(false)}>Not now</Button>
        {asked === 'drawing' && <Button variant="ghost" onClick={settings}>Use a free service</Button>}
      </footer>
    </section>
  );
}

/** Settings > AI & Agents > Pictures, voice and video: what Milo's own media tools need, each only after a click. */
export function MediaSettings() {
  const [view, setView] = useMedia();
  const [open, setOpen] = useState<PictureService | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const act = useCallback((work: Promise<MediaView>) => {
    setError('');
    void work.then(setView).catch((e: Error) => setError(e.message));
  }, [setView]);
  const page = (to: PictureService | 'agnes' | 'elevenlabs' | 'ffmpeg' | 'music-licence' | 'voices-licence' | 'anime-licence') => void request('media.page', { page: to }).catch((e: Error) => setError(e.message));
  const cloudflare = view?.services.find((s) => s.id === 'cloudflare')?.connected;
  return (
    <SettingsGroup
      id="media"
      icon={<AudioLines size={20} />}
      title="Pictures, voice and video"
      description="What agents can make for a project with the plugin “Milo media”. In Milo mode a plan names it when a project needs it. For Work, allow it for your agents under Plugins."
    >
      <div className="free-part">
        <div className="free-part-head"><h3>Pictures</h3></div>
        <p className="muted">Milo uses the first service that you connect here, and goes on to the next when its free pictures of the day are used up. Without one, agents use the model below, or draw with SVG and CSS.</p>
        {PICTURE_SERVICES.map((s) => {
          const connected = view?.services.find((x) => x.id === s.id)?.connected;
          return (
            <div className="free-source" key={s.id}>
              <div className="free-source-head">
                <div>
                  <h3>{s.name}{connected && <span className="free-on">Connected</span>}</h3>
                  <p>{s.about}</p>
                  {s.id === 'cloudflare' && cloudflare && view && <p>About {view.left} left today. Milo stops before they end, so a paid account is not charged for them. New ones come at {new Date(view.again).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.</p>}
                </div>
                <div className="free-actions">
                  <Button variant="ghost" onClick={() => page(s.id)}><ExternalLink size={14} aria-hidden="true" /> Open {s.name}</Button>
                  {open !== s.id && <Button disabled={!view} aria-label={`${connected ? 'Change key for' : 'Connect'} ${s.name}`} onClick={() => setOpen(s.id)}>{connected ? 'Change key' : 'Connect'}</Button>}
                  {connected && <Button variant="ghost" aria-label={`Remove the key of ${s.name}`} onClick={() => act(request('media.forget', { service: s.id }))}>Remove</Button>}
                </div>
              </div>
              {open === s.id && <Key service={s.id} cancel={() => setOpen(null)} done={(v) => (setView(v), setOpen(null))} />}
            </div>
          );
        })}
      </div>
      {view && <Films view={view} setView={setView} page={() => page('agnes')} />}
      {view && <Eleven view={view} setView={setView} page={() => page('elevenlabs')} />}
      <div className="free-part">
        <div className="free-part-head">
          <h3>On this computer</h3>
          <Button variant="ghost" onClick={() => (setNote(''), act(request('media.view', undefined)))}><RefreshCw size={14} aria-hidden="true" /> Check again</Button>
        </div>
        <p className="muted">
          These run here, private and without limits. Each needs one download, which begins only when you choose it here or in a project that asks for it.
          {view && ` ${view.card ? `Your graphics card: ${view.card}.` : 'Milo found no graphics card with memory of its own.'}${view.free === null ? '' : ` Free on this disk: ${inBytes(view.free)}.`}`}
        </p>
        {view && MEDIA_PARTS.map((p) => <Part key={p} part={p} view={view.parts[p]} act={act} open={page}>{p === 'speech' ? <Voices /> : p === 'moods' ? <Actors /> : p === 'voices' && <Voices tongues />}</Part>)}
        <div className="free-source">
          <div className="free-source-head">
            <div>
              <h3>Small sounds<span className="free-on">Ready</span></h3>
              <p>Clicks, messages, coins, wind and more. Milo makes them itself, without a download.</p>
            </div>
          </div>
        </div>
        <div className="free-source">
          <div className="free-source-head">
            <div>
              <h3>Cutting and mixing{view?.editor.found && <span className="free-on">Ready</span>}</h3>
              <p>{view?.editor.found ? `Uses FFmpeg${/\d/.test(view.editor.version) ? ` ${view.editor.version}` : ''} on this computer.` : 'Cuts, joins, mixes and converts sounds and videos. Needs FFmpeg, a free program.'}</p>
            </div>
            {view && !view.editor.found && (
              <div className="free-actions">
                <Button variant="ghost" onClick={() => page('ffmpeg')}><ExternalLink size={14} aria-hidden="true" /> Its page</Button>
                <Button onClick={() => void request('plugins.installDependency', { id: 'ffmpeg' }).then((r) => setNote(r.status === 'started' ? 'FFmpeg is being installed in a terminal tab. Choose “Check again” when it is done.' : '')).catch((e: Error) => setError(e.message))}>Install FFmpeg (120 MB)…</Button>
              </div>
            )}
          </div>
        </div>
      </div>
      {note && <p role="status">{note}</p>}
      {error && <p role="alert" className="inline-error">{error}</p>}
    </SettingsGroup>
  );
}
