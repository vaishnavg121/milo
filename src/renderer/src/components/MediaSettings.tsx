import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioLines, ExternalLink, Play, RefreshCw } from 'lucide-react';
import { PICTURE_SERVICES, VOICES, type MediaView, type PictureService, type VoiceId } from '../../../shared/media';
import { request } from '../state';
import { SettingsGroup } from './SettingsControls';
import { Button } from './ui';

const mb = (bytes: number) => Math.round(bytes / 1e6);

function Key({ service, done, cancel }: { service: PictureService; done: (view: MediaView) => void; cancel: () => void }) {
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

function Speech({ view, act }: { view: MediaView['speech']; act: (work: Promise<MediaView>) => void }) {
  const [voice, setVoice] = useState<VoiceId>(VOICES[0].id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const playing = useRef<AudioContext | null>(null);
  const stop = () => {
    void playing.current?.close();
    playing.current = null;
  };
  useEffect(() => stop, []);
  const listen = async () => {
    setBusy(true);
    setError('');
    try {
      const data = await request('media.listen', { voice });
      stop();
      const audio = (playing.current = new AudioContext());
      const sound = audio.createBufferSource();
      sound.buffer = await audio.decodeAudioData(new Uint8Array(data).buffer);
      sound.connect(audio.destination);
      sound.start();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const loading = view.state === 'downloading' || view.state === 'checking';
  return (
    <div className="free-source">
      <div className="free-source-head">
        <div>
          <h3>Spoken texts{view.state === 'ready' && <span className="free-on">Ready</span>}</h3>
          <p>English voices that run on this computer, private and without limits. Kokoro 82M, Apache 2.0, prepared by sherpa-onnx.</p>
        </div>
        <div className="free-actions">
          {view.state === 'missing' && <Button onClick={() => act(request('media.download', { action: 'start' }))}>{view.done ? `Continue (${mb(view.total - view.done)} MB left)` : `Download (${mb(view.total)} MB)`}</Button>}
          {view.state === 'ready' && <Button data-tone="destructive" onClick={() => act(request('media.remove', undefined))}>Remove ({mb(view.total)} MB)</Button>}
        </div>
      </div>
      {loading && (
        <div className="free-download">
          <div role="status">{view.state === 'checking' ? 'Checking the file…' : `${mb(view.done)} of ${mb(view.total)} MB`}</div>
          <progress aria-label="Download of the voices" max={view.total} value={view.done} />
          <Button variant="ghost" onClick={() => act(request('media.download', { action: 'cancel' }))}>Pause</Button>
        </div>
      )}
      {view.state === 'ready' && (
        <div className="media-voice">
          <select aria-label="Voice to hear" value={voice} onChange={(e) => setVoice(e.target.value as VoiceId)}>{VOICES.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
          <Button onClick={() => void listen()} disabled={busy} aria-busy={busy}><Play size={14} aria-hidden="true" /> {busy ? 'Speaking…' : 'Listen'}</Button>
        </div>
      )}
      {(error || view.error) && <p role="alert" className="inline-error">{error || view.error}</p>}
    </div>
  );
}

/** Settings > AI & Agents > Pictures, voice and sound: what Milo's own media tools need, each only after a click. */
export function MediaSettings() {
  const [view, setView] = useState<MediaView | null>(null);
  const [open, setOpen] = useState<PictureService | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const act = useCallback((work: Promise<MediaView>) => {
    setError('');
    void work.then(setView).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => act(request('media.view', undefined)), [act]);
  const loading = view?.speech.state === 'downloading' || view?.speech.state === 'checking';
  useEffect(() => {
    if (!loading) return;
    const timer = setInterval(() => void request('media.view', undefined).then(setView).catch(() => {}), 1000);
    return () => clearInterval(timer);
  }, [loading]);
  const cloudflare = view?.services.find((s) => s.id === 'cloudflare')?.connected;
  return (
    <SettingsGroup
      id="media"
      icon={<AudioLines size={20} />}
      title="Pictures, voice and sound"
      description="What agents can make for a project with the plugin “Milo media”. In Milo mode a plan names it when a project needs it. For Work, allow it for your agents under Plugins."
    >
      <div className="free-part">
        <h3>Pictures</h3>
        <p className="muted">Milo uses the first service that you connect here, and goes on to the next when its free pictures of the day are used up. Without one, agents draw with SVG and CSS.</p>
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
                  <Button variant="ghost" onClick={() => void request('media.page', { page: s.id }).catch((e: Error) => setError(e.message))}><ExternalLink size={14} aria-hidden="true" /> Open {s.name}</Button>
                  {open !== s.id && <Button disabled={!view} aria-label={`${connected ? 'Change key for' : 'Connect'} ${s.name}`} onClick={() => setOpen(s.id)}>{connected ? 'Change key' : 'Connect'}</Button>}
                  {connected && <Button variant="ghost" aria-label={`Remove the key of ${s.name}`} onClick={() => act(request('media.forget', { service: s.id }))}>Remove</Button>}
                </div>
              </div>
              {open === s.id && <Key service={s.id} cancel={() => setOpen(null)} done={(v) => (setView(v), setOpen(null))} />}
            </div>
          );
        })}
      </div>
      <div className="free-part">
        <div className="free-part-head">
          <h3>On this computer</h3>
          <Button variant="ghost" onClick={() => (setNote(''), act(request('media.view', undefined)))}><RefreshCw size={14} aria-hidden="true" /> Check again</Button>
        </div>
        {view && <Speech view={view.speech} act={act} />}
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
                <Button variant="ghost" onClick={() => void request('media.page', { page: 'ffmpeg' }).catch((e: Error) => setError(e.message))}><ExternalLink size={14} aria-hidden="true" /> Its page</Button>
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
