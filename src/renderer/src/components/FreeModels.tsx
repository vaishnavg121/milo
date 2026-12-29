import { useCallback, useEffect, useState } from 'react';
import { Download, ExternalLink, RefreshCw, Gift } from 'lucide-react';
import { CARD_REST, LEAST_CONTEXT, LOCAL_PICKS, LOCAL_SOURCES, localPicks, ONLINE_SOURCES, SOURCES_CHECKED, roomName, roomOf, type CardRest, type FreeOperations, type FreeView, type LocalSource, type LocalState } from '../../../shared/freeSources';
import { termsWords } from '../../../shared/freeNotices';
import { PRIVACY, privacyOf } from '../../../shared/workModels';
import { useAgent } from '../agentState';
import { connectAll } from '../modelChoice';
import { request } from '../state';
import { ProviderConnect } from './ProviderSetup';
import { ChoiceSelect } from './ChoiceSelect';
import { ConnectFree } from './ConnectFree';
import { KeyEnds } from './KeyEnds';
import { SettingsGroup } from './SettingsControls';
import { Button } from './ui';

const thousands = (n: number) => n.toLocaleString('en-US');
const HOW: Record<LocalSource, { room: string; empty: string }> = {
  ollama: { room: 'Models that read too little cannot work with files and commands. “Set up for agents” makes a copy that reads more. It takes no extra space on your drive.', empty: 'Ollama is running but has no models yet. Download one below.' },
  lmstudio: { room: 'It was loaded by hand with too little room for an agent. Eject it in LM Studio, and Milo loads it with enough when you use it.', empty: 'LM Studio is running but has no models yet. Download one that can use tools in LM Studio.' },
};

type Change = (operation: 'free.download' | 'free.room' | 'free.cancel', model?: string) => void;
type Tell = <O extends 'free.rest' | 'free.card' | 'free.serve'>(operation: O, input: FreeOperations[O]['input']) => void;
const REST: Record<CardRest, string> = { now: 'Right after use', five: '5 minutes after use', keep: 'When Milo closes' };
/** Why a program on this computer does not answer, and what helps. */
const away = (s: LocalState) =>
  s.why === 'locked' ? 'It asks for a token, which Milo does not have. In LM Studio’s server settings, switch “Require Authentication” off, then check again.'
    : s.why !== 'off' ? 'Not found. Install and start it, then check again.'
      : s.id === 'lmstudio' ? 'Installed, but its server is off. Milo can turn it on, now and whenever you need it.'
        : 'Installed, but not running. Start it, then check again.';

/** Which models suit this computer. Nothing is downloaded before the click, and the button says how much it is. */
function Picks({ view, busy, change }: { view: FreeView; busy: boolean; change: Change }) {
  const { memory, download } = view;
  const ollama = view.local.find((s) => s.id === 'ollama')!;
  const loading = download?.state === 'loading';
  const there = (id: string) => ollama.models.some((m) => m.id === id || m.id.startsWith(`${id}-`) && LOCAL_PICKS.some((p) => p.id === id && m.id === roomName(id, p.context)));
  const picks = localPicks(memory).filter((p) => !there(p.id));
  if (!ollama.running || (!picks.length && !download && localPicks(memory).length)) return null;
  return (
    <div className="free-source">
      <div>
        <h3>Models for your computer</h3>
        <p className="free-hint">
          {memory === null
            ? `Milo could not tell how much memory your graphics card has${picks.length ? ', so these are small ones' : ''}.`
            : `Your graphics card has ${memory} GB of memory. ${picks.length ? 'These fit.' : localPicks(memory).length ? '' : 'That is too little for a model that can work as an agent. The free online models suit you better.'}`}
        </p>
      </div>
      <ul className="free-models">
        {picks.map((p) => (
          <li key={p.id}>
            <span>{p.name}<small> {p.good}</small></span>
            <Button disabled={busy || loading} onClick={() => change('free.download', p.id)}><Download size={14} aria-hidden="true" /> Download {p.name} ({p.download} GB)</Button>
          </li>
        ))}
      </ul>
      {download && (
        <div className="free-download">
          <div role="status">
            {loading
              ? `Downloading ${download.name}${download.part === null ? '…' : `: ${Math.floor(download.part * 100)}%`}`
              : download.state === 'done'
                ? `${download.name} is ready for agents. OpenCode lists it in Chat and Work within a minute.`
                : download.state === 'stopped'
                  ? `Stopped. A new download of ${download.name} goes on where it was.`
                  : `${download.name} was not downloaded. ${download.error}`}
          </div>
          {loading && <progress aria-label={`Download of ${download.name}`} max={1} {...(download.part === null ? {} : { value: download.part })} />}
          {loading && <Button variant="ghost" onClick={() => change('free.cancel')}>Stop</Button>}
        </div>
      )}
    </div>
  );
}

/** When models leave the graphics card again, and a way to have it free at once. */
function Card({ view, busy, tell }: { view: FreeView; busy: boolean; tell: Tell }) {
  const { rest, loaded } = view.card;
  if (!loaded.length && !view.local.some((s) => s.running && s.models.length)) return null;
  return (
    <div className="free-source">
      <div className="free-source-head">
        <div>
          <h3>Your graphics card</h3>
          <p>Milo loads a model when you use it and takes it out again. What you loaded yourself stays as it is.</p>
        </div>
        <ChoiceSelect label="Take models out" below value={rest} options={CARD_REST.map((id) => ({ id, label: REST[id] }))} change={(id) => tell('free.rest', { rest: id as CardRest })} />
      </div>
      <div className="free-source-head">
        <p role="status">{loaded.length ? loaded.map((m) => `${m.name} is loaded${m.busy ? ' and working' : ''}.`).join(' ') : 'Milo has nothing loaded now.'}</p>
        {loaded.length > 0 && <Button disabled={busy || loaded.every((m) => m.busy)} title={loaded.every((m) => m.busy) ? 'It is working. Stop the agent first.' : undefined} onClick={() => tell('free.card', {})}>Free it now</Button>}
      </div>
    </div>
  );
}

function Local({ source, busy, serves, change, tell }: { source: LocalState; busy: boolean; /** Milo turns its server on by itself. */ serves: boolean; change: Change; tell: Tell }) {
  const about = LOCAL_SOURCES[source.id];
  const copied = new Set(source.models.map((m) => roomOf(m.id)));
  const small = source.models.some((m) => m.room || (m.context !== null && m.context < LEAST_CONTEXT && m.tools !== false && !copied.has(m.id)));
  return (
    <div className="free-source">
      <div className="free-source-head">
        <div>
          <h3>{about.name}</h3>
          <p>{source.running ? (source.models.length ? `Running, ${source.models.length} model${source.models.length === 1 ? '' : 's'}` : HOW[source.id].empty) : away(source)}</p>
        </div>
        {!source.running && source.why === 'off' && source.id === 'lmstudio' && <Button disabled={busy} aria-busy={busy} onClick={() => tell('free.serve', { on: true })}>Turn it on</Button>}
        {!source.running && !source.why && <Button onClick={() => void request('free.page', { source: source.id }).catch(() => {})}><ExternalLink size={14} aria-hidden="true" /> Get {about.name}</Button>}
      </div>
      {source.models.length > 0 && (
        <ul className="free-models">
          {source.models.map((m) => (
            <li key={m.id}>
              <span>{m.name}</span>
              <small>{m.tools === false ? 'Cannot use tools, so agents skip it' : copied.has(m.id) ? 'Agents use its copy, which reads more' : m.context === null ? 'Milo loads it when you use it' : m.context < LEAST_CONTEXT ? `Reads only ${thousands(m.context)} tokens at once: too little for an agent` : `Reads ${thousands(m.context)} tokens at once`}</small>
              {m.room && <Button disabled={busy} aria-label={`Set up ${m.name} for agents`} onClick={() => change('free.room', m.id)}>Set up for agents</Button>}
            </li>
          ))}
        </ul>
      )}
      {small && <p className="free-hint">{HOW[source.id].room}</p>}
      {source.id === 'lmstudio' && source.running && (
        <label className="free-plan">
          <span>Turn LM Studio’s server on by itself</span>
          <span className="control-value"><input type="checkbox" role="switch" checked={serves} onChange={(e) => tell('free.serve', { on: e.target.checked })} /></span>
        </label>
      )}
    </div>
  );
}

/**
 * Settings → AI & Agents → Free models: every source that costs nothing, what it allows, and how to connect it.
 * Milo mode and the agents named in Chat and Work use what is connected here.
 */
export function FreeModels() {
  const { state, workspace, run, busy } = useAgent();
  const [view, setView] = useState<FreeView | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  /** The same for the part about this computer, which stands further up. */
  const [trouble, setTrouble] = useState('');
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(connectAll.wanted);
  useEffect(() => void (connectAll.wanted = false), []);
  const check = useCallback(async () => {
    setChecking(true);
    setTrouble('');
    try {
      setView(await request('free.view', {}));
    } catch (e) {
      setTrouble((e as Error).message);
    } finally {
      setChecking(false);
    }
  }, []);
  useEffect(() => void check(), [check]);
  const [changing, setChanging] = useState(false);
  const [looking, setLooking] = useState(false);
  const change: Change = (operation, model) => {
    setTrouble('');
    setChanging(true);
    void (operation === 'free.cancel' ? request(operation, {}) : request(operation, { model: model! }))
      .then(setView)
      .catch((e: Error) => setTrouble(e.message))
      .finally(() => setChanging(false));
  };
  const tell: Tell = (operation, input) => {
    setTrouble('');
    setChanging(true);
    void request(operation, input)
      .then(setView)
      .catch((e: Error) => setTrouble(e.message))
      .finally(() => setChanging(false));
  };
  // What is on its way, or loaded, changes without a click here.
  const every = view?.download?.state === 'loading' ? 1000 : view?.card.loaded.length ? 3000 : 0;
  useEffect(() => {
    if (!every) return;
    const timer = setInterval(() => void request('free.view', {}).then(setView).catch(() => {}), every);
    return () => clearInterval(timer);
  }, [every]);
  const ready = Boolean(workspace && state?.phase === 'ready');
  const connectOpenCode = () =>
    void run(async () => {
      const id = workspace?.id || (await request('workspace.open', {}))?.activeId;
      if (id) await request('agent.connect', { workspaceId: id });
    });
  const plan = (provider: string, on: boolean) =>
    void request('free.plan', { provider, on }).then(setView).catch((e: Error) => setError(e.message));

  const service = (provider: string, on: boolean) => {
    if (!on && open === provider) setOpen(null);
    void request('free.service', { provider, on }).then(setView).catch((e: Error) => setError(e.message));
  };
  const look = () => {
    setLooking(true);
    setError('');
    void request('free.look', {})
      .then((next) => (setView(next), setNotice(next.news.length ? '' : 'All the free models that you have still exist and cost nothing.')))
      .catch(() => setError('Milo could not read the public list of models. Check your connection and try again.'))
      .finally(() => setLooking(false));
  };

  return (
    <SettingsGroup
      id="free-models"
      icon={<Gift size={20} />}
      title="Free models"
      description="Models that use no Codex or Claude plan. Milo mode, and OpenCode agents in Chat and Work, can use everything connected here."
    >
      <div className="free-part">
        <div className="free-part-head">
          <h3>On this computer</h3>
          <Button variant="ghost" aria-busy={checking} disabled={checking} onClick={() => void check()}><RefreshCw size={14} aria-hidden="true" /> Check again</Button>
        </div>
        <p className="muted">Private and without limits. How good and how fast they are depends on your graphics card.</p>
        {view ? <>{view.local.map((s) => <Local key={s.id} source={s} busy={changing} serves={view.card.serves} change={change} tell={tell} />)}<Card view={view} busy={changing} tell={tell} /><Picks view={view} busy={changing} change={change} /></> : !trouble && <p className="muted">Checking…</p>}
        {trouble && <p role="alert" className="inline-error">{trouble}</p>}
      </div>
      <div className="free-part">
        <div className="free-part-head">
          <h3>Online</h3>
          <span className="free-actions">
            <Button variant="ghost" aria-busy={looking} disabled={looking} title={view?.looked ? `Last looked ${new Date(view.looked).toLocaleString()}` : undefined} onClick={look}><RefreshCw size={14} aria-hidden="true" /> Are they still free?</Button>
            {!ready && <Button disabled={busy} aria-busy={busy} onClick={connectOpenCode}>Connect OpenCode</Button>}
            <Button variant="primary" disabled={!view} onClick={() => (setNotice(''), setAll(true))}>Connect all</Button>
          </span>
        </div>
        {Boolean(view?.news.length) && (
          <div className="free-news" role="status">
            <strong>{view!.news.length === 1 ? 'A free model changed' : 'Free models changed'}</strong>
            <ul>{view!.news.map((n) => <li key={n.model}>{n.name} from {n.service} {n.what === 'gone' ? 'does not exist any more' : 'costs money now, so Milo does not use it as a free model'}.</li>)}</ul>
            <Button onClick={() => void request('free.read', {}).then(setView).catch((e: Error) => setError(e.message))}>OK</Button>
          </div>
        )}
        {Boolean(view?.terms.length) && (
          <div className="free-news" role="status">
            <strong>Services changed their rules</strong>
            <ul>{view!.terms.map((n) => <li key={n.url}>{termsWords(n)}. <button type="button" className="arrow-link" onClick={() => void request('free.page', { source: n.service, terms: n.url }).catch((e: Error) => setError(e.message))}>Read them</button></li>)}</ul>
            <Button onClick={() => void request('free.read', {}).then(setView).catch((e: Error) => setError(e.message))}>OK</Button>
          </div>
        )}
        <p className="muted">{ready ? 'You need a free key from the service. OpenCode stores it; Milo never keeps it.' : 'Connect OpenCode to add a key or see what is connected.'} Limits were checked on {new Date(SOURCES_CHECKED).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} and can change.</p>
        <p className="muted">Each project starts private: Milo mode then uses only services marked “{PRIVACY.private.name}”, and models on this computer. You allow the others for a project when you set it up. OpenCode’s own free models are marked one by one, because some of them may learn from what you send.</p>
        {ONLINE_SOURCES.map((s) => {
          const provider = ready ? state!.catalogue.providers.find((p) => p.id === s.id && p.integrationId) : undefined;
          const connected = provider?.auth === 'configured';
          const label = privacyOf(`${s.id}/`);
          const on = view?.on.includes(s.id) ?? !s.startsOff;
          return (
            <div className={`free-source${on ? '' : ' is-off'}`} key={s.id}>
              <div className="free-source-head">
                <div>
                  <h3>{s.name}{on && connected && <span className="free-on">Connected</span>}<span className={`free-label is-${label}`} title={PRIVACY[label].about}>{PRIVACY[label].name}</span></h3>
                  <p>{s.limits} {s.data}</p>
                </div>
                <div className="free-actions">
                  <Button variant="ghost" onClick={() => void request('free.page', { source: s.id }).catch((e: Error) => setError(e.message))}><ExternalLink size={14} aria-hidden="true" /> Get a key</Button>
                  {on && provider && open !== s.id && <Button aria-label={`${connected ? 'Change key for' : 'Connect'} ${s.name}`} onClick={() => (setNotice(''), setOpen(s.id))}>{connected ? 'Change key' : 'Connect'}</Button>}
                  <span className="control-value"><input type="checkbox" role="switch" aria-label={`Use ${s.name}`} title={on ? 'On' : 'Off: Milo uses nothing of it'} checked={on} disabled={!view} onChange={(e) => service(s.id, e.target.checked)} /></span>
                </div>
              </div>
              {on && provider && open === s.id && <ProviderConnect provider={provider} onCancel={() => setOpen(null)} onDone={(message) => (setOpen(null), setNotice(message), void check())} />}
              {on && connected && open !== s.id && view && <KeyEnds source={s} view={view} setView={setView} failed={setError} />}
              {on && s.free === 'plan' && (connected || view?.plans.includes(s.id)) && (
                <label className="free-plan">
                  <span className="control-value"><input type="checkbox" role="switch" checked={view?.plans.includes(s.id) ?? false} disabled={!view} onChange={(e) => plan(s.id, e.target.checked)} /></span>
                  <span>My {s.name} key is on the free plan <small>Without this, Milo mode does not use it, because the same key costs money on a paid account.</small></span>
                </label>
              )}
            </div>
          );
        })}
      </div>
      {all && view && <ConnectFree view={view} setView={setView} close={() => setAll(false)} />}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className="inline-error">{error}</p>}
    </SettingsGroup>
  );
}
