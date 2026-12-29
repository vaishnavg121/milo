import { ExternalLink, Mic } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ONLINE_VOICES, VOICE_LANGUAGES, type OnlineVoiceId, type VoiceSetup } from '../../../shared/voice';
import { request, useMilo } from '../state';
import { ChoiceSelect } from './ChoiceSelect';
import { Key as CloudflareKey } from './MediaSettings';
import { SettingsGroup, SettingsRow } from './SettingsControls';
import { Button } from './ui';
import { VoiceDownload } from './VoiceDownload';

const HERE = 'here';
const NAMES = Object.keys(ONLINE_VOICES) as OnlineVoiceId[];

function GroqKey({ done, cancel }: { done: (view: VoiceSetup) => void; cancel: () => void }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form
      className="media-key"
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        void request('voice.groq', { key: key.trim() }).then(done).catch((x: Error) => setError(x.message)).finally(() => setBusy(false));
      }}
    >
      <label>Groq key<input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} maxLength={400} required /></label>
      <small>On Groq’s page choose “Create API Key”, give it any name, and copy what begins with gsk_. Milo keeps it encrypted on this computer.</small>
      {error && <p role="alert" className="inline-error">{error}</p>}
      <div className="free-actions">
        <Button type="submit" variant="primary" disabled={busy || !key.trim()} aria-busy={busy}>{busy ? 'Checking…' : 'Connect'}</Button>
        <Button type="button" variant="ghost" onClick={cancel}>Cancel</Button>
      </div>
    </form>
  );
}

/** Settings > General > Voice typing. */
export function VoiceSettings() {
  const { attempt } = useMilo();
  const [view, setView] = useState<VoiceSetup | null>(null);
  /** The service that was chosen but still needs its key. */
  const [asks, setAsks] = useState<OnlineVoiceId | null>(null);
  useEffect(() => void request('voice.view', undefined).then(setView).catch(() => {}), []);
  const use = (id: OnlineVoiceId | null, language?: string) => attempt(async () => setView(await request('voice.online', { use: id, ...(language === undefined ? {} : { language }) })));
  const online = view?.online;
  const choose = (id: string) => {
    if (id === HERE) return setAsks(null), void use(null);
    const service = id as OnlineVoiceId;
    if (!online?.ready[service]) return setAsks(service);
    setAsks(null);
    void use(service);
  };
  const now = online?.use;
  const shown = asks || now;
  return (
    <SettingsGroup
      icon={<Mic size={20} />}
      id="voice-typing"
      title="Voice typing"
      description="Speak your messages with the microphone in the message box, or press Ctrl+Shift+M."
      status={now ? `${ONLINE_VOICES[now].name} writes down what you say.` : view?.state === 'ready' ? 'Ready. Speak with the microphone in the message box.' : 'Speak your messages. Needs one download, or a free online service.'}
    >
      <SettingsRow title="Who writes it down" description="This computer is private and understands English. A free online service understands about 100 languages and needs no download, but the sound of your voice goes there while you speak.">
        {online && <ChoiceSelect below label="Who writes it down" value={shown || HERE} options={[{ id: HERE, label: 'This computer' }, ...NAMES.map((id) => ({ id, label: ONLINE_VOICES[id].name }))]} change={choose} />}
      </SettingsRow>
      {shown && (
        <div className="voice-online">
          <p>{ONLINE_VOICES[shown].about}{shown === now && ' Your words come a few seconds after you said them, at each pause.'}</p>
          {asks && (
            <>
              <p>Milo needs your {ONLINE_VOICES[asks].name} key for this. Until then this stays as it was.</p>
              <div className="free-actions">
                <Button variant="ghost" onClick={() => void attempt(() => (asks === 'cloudflare' ? request('media.page', { page: 'cloudflare' }) : request('free.page', { source: 'groq' })))}><ExternalLink size={14} aria-hidden="true" /> Open {ONLINE_VOICES[asks].name}</Button>
              </div>
              {asks === 'cloudflare'
                ? <CloudflareKey service="cloudflare" cancel={() => setAsks(null)} done={() => void use('cloudflare').then(() => setAsks(null))} />
                : <GroqKey cancel={() => setAsks(null)} done={() => void use('groq').then(() => setAsks(null))} />}
            </>
          )}
        </div>
      )}
      {now && !asks && (
        <SettingsRow title="Language you speak" description="The service finds it out by itself. Choosing one helps with short messages.">
          <ChoiceSelect below label="Language you speak" value={online!.language} options={[{ id: '', label: 'Find it out' }, ...VOICE_LANGUAGES.map((l) => ({ id: l.id, label: l.name }))]} change={(id) => void use(now, id)} />
        </SettingsRow>
      )}
      {online?.ready.groq && !asks && (
        <SettingsRow title="Groq key for voice typing" description="Kept encrypted on this computer. Removing it here leaves Groq’s models connected.">
          <Button data-tone="destructive" onClick={() => void attempt(async () => setView(await request('voice.groq', { key: null })))}>Remove key</Button>
        </SettingsRow>
      )}
      <SettingsRow title="Speech model" description="Runs on this computer and understands English. What you say is not sent anywhere or saved. NVIDIA Parakeet TDT 0.6B v2, CC BY 4.0, prepared by sherpa-onnx.">
        {view?.state === 'ready' ? (
          <Button data-tone="destructive" onClick={() => void attempt(async () => setView(await request('voice.remove', undefined)))}>Remove ({Math.round(view.total / 1e6)} MB)</Button>
        ) : (
          view && <VoiceDownload view={view} change={setView} />
        )}
      </SettingsRow>
    </SettingsGroup>
  );
}
