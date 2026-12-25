import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, Gift } from 'lucide-react';
import { GOOD_CONTEXT, LEAST_CONTEXT, LOCAL_SOURCES, ONLINE_SOURCES, SOURCES_CHECKED, type FreeView, type LocalSource, type LocalState } from '../../../shared/freeSources';
import { useAgent } from '../agentState';
import { request } from '../state';
import { ProviderConnect } from './ProviderSetup';
import { SettingsGroup } from './SettingsControls';
import { Button } from './ui';

const thousands = (n: number) => n.toLocaleString('en-US');
const HOW: Record<LocalSource, { room: string; empty: string }> = {
  ollama: { room: 'In Ollama’s settings, raise the context length to 64k, or as far as your graphics card allows.', empty: 'Ollama is running but has no models yet. Download one that can use tools in Ollama.' },
  lmstudio: { room: 'In LM Studio, load the model with a context length of 64k, or as far as your graphics card allows.', empty: 'LM Studio is running but has no models yet. Download one that can use tools in LM Studio.' },
};

function Local({ source }: { source: LocalState }) {
  const about = LOCAL_SOURCES[source.id];
  const small = source.models.some((m) => m.context !== null && m.context < GOOD_CONTEXT);
  return (
    <div className="free-source">
      <div className="free-source-head">
        <div>
          <h3>{about.name}</h3>
          <p>{source.running ? (source.models.length ? `Running, ${source.models.length} model${source.models.length === 1 ? '' : 's'}` : HOW[source.id].empty) : 'Not found. Install and start it, then check again.'}</p>
        </div>
        {!source.running && <Button onClick={() => void request('free.page', { source: source.id }).catch(() => {})}><ExternalLink size={14} aria-hidden="true" /> Get {about.name}</Button>}
      </div>
      {source.models.length > 0 && (
        <ul className="free-models">
          {source.models.map((m) => (
            <li key={m.id}>
              <span>{m.name}</span>
              <small>{m.tools === false ? 'Cannot use tools, so agents skip it' : m.context === null ? 'Not loaded now' : m.context < LEAST_CONTEXT ? `Reads only ${thousands(m.context)} tokens at once: too little for an agent` : `Reads ${thousands(m.context)} tokens at once`}</small>
            </li>
          ))}
        </ul>
      )}
      {small && <p className="free-hint">{HOW[source.id].room}</p>}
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
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const check = useCallback(async () => {
    setChecking(true);
    setError('');
    try {
      setView(await request('free.view', {}));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setChecking(false);
    }
  }, []);
  useEffect(() => void check(), [check]);
  const ready = Boolean(workspace && state?.phase === 'ready');
  const connectOpenCode = () =>
    void run(async () => {
      const id = workspace?.id || (await request('workspace.open', {}))?.activeId;
      if (id) await request('agent.connect', { workspaceId: id });
    });
  const plan = (provider: string, on: boolean) =>
    void request('free.plan', { provider, on }).then(setView).catch((e: Error) => setError(e.message));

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
        {view ? view.local.map((s) => <Local key={s.id} source={s} />) : !error && <p className="muted">Checking…</p>}
      </div>
      <div className="free-part">
        <div className="free-part-head">
          <h3>Online</h3>
          {!ready && <Button disabled={busy} aria-busy={busy} onClick={connectOpenCode}>Connect OpenCode</Button>}
        </div>
        <p className="muted">{ready ? 'You need a free key from the service. OpenCode stores it; Milo never keeps it.' : 'Connect OpenCode to add a key or see what is connected.'} Limits were checked on {new Date(SOURCES_CHECKED).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} and can change.</p>
        {ONLINE_SOURCES.map((s) => {
          const provider = ready ? state!.catalogue.providers.find((p) => p.id === s.id && p.integrationId) : undefined;
          const connected = provider?.auth === 'configured';
          return (
            <div className="free-source" key={s.id}>
              <div className="free-source-head">
                <div>
                  <h3>{s.name}{connected && <span className="free-on">Connected</span>}</h3>
                  <p>{s.limits} {s.data}</p>
                </div>
                <div className="free-actions">
                  <Button variant="ghost" onClick={() => void request('free.page', { source: s.id }).catch((e: Error) => setError(e.message))}><ExternalLink size={14} aria-hidden="true" /> Get a key</Button>
                  {provider && open !== s.id && <Button aria-label={`${connected ? 'Change key for' : 'Connect'} ${s.name}`} onClick={() => (setNotice(''), setOpen(s.id))}>{connected ? 'Change key' : 'Connect'}</Button>}
                </div>
              </div>
              {provider && open === s.id && <ProviderConnect provider={provider} onCancel={() => setOpen(null)} onDone={(message) => (setOpen(null), setNotice(message))} />}
              {s.free === 'plan' && (connected || view?.plans.includes(s.id)) && (
                <label className="free-plan">
                  <span className="control-value"><input type="checkbox" role="switch" checked={view?.plans.includes(s.id) ?? false} disabled={!view} onChange={(e) => plan(s.id, e.target.checked)} /></span>
                  <span>My {s.name} key is on the free plan <small>Without this, Milo mode does not use it, because the same key costs money on a paid account.</small></span>
                </label>
              )}
            </div>
          );
        })}
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className="inline-error">{error}</p>}
    </SettingsGroup>
  );
}
