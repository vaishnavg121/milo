import { useEffect, useRef, useState } from 'react';
import type { AgentProviderInfo } from '../../../shared/agent';
import type { Readiness } from '../../../shared/readiness';
import { useAgent } from '../agentState';
import { request } from '../state';
import { ReadyDot } from './ReadyDot';
import { Button } from './ui';

const providerReadiness = (p: AgentProviderInfo): Readiness => {
  const level = p.auth === 'configured' ? 'ready' : p.auth === 'required' ? 'auth' : 'pending';
  return {
    level,
    label: level === 'ready' ? 'Signed in' : level === 'auth' ? 'Sign-in needed' : 'Not checked',
    layers: [
      { name: 'Signed in with OpenCode', ok: p.auth === 'configured' ? true : p.auth === 'required' ? false : null },
      { name: 'Enabled for this project', ok: p.inProject && p.enabled !== false },
    ],
  };
};

type Attempt = { attemptId: string; mode: 'auto' | 'code'; instructions: string };

/** One provider's sign-in, inline: API key, browser sign-in, or OpenCode's own window as a fallback. */
export function ProviderConnect({ provider, onDone, onCancel }: { provider: AgentProviderInfo; onDone: (message: string) => void; onCancel: () => void }) {
  const { workspace, run } = useAgent();
  const [key, setKey] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [code, setCode] = useState('');
  const [terminal, setTerminal] = useState(false);
  const live = useRef(true);
  useEffect(() => () => void (live.current = false), []);
  const ws = workspace?.id;
  const keyMethod = provider.methods.find((m) => m.type === 'key');
  const asked = keyMethod?.fields || [];
  const oauth = provider.methods.filter((m) => m.type === 'oauth' && m.id);
  const other = provider.methods.filter((m) => !['key', 'oauth', 'env'].includes(m.type));
  const models = (s: { catalogue: { models: { providerId: string }[] } } | undefined) => s?.catalogue.models.filter((m) => m.providerId === provider.id).length ?? 0;

  async function act(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      if (live.current) setError((e as Error).message);
    } finally {
      if (live.current) setBusy(false);
    }
  }
  const saveKey = () =>
    act(async () => {
      const snapshot = await request('agent.connectKey', { workspaceId: ws!, providerId: provider.id, key: key.trim(), ...(asked.length ? { fields } : {}) });
      setKey('');
      onDone(`${provider.name} is connected: ${models(snapshot)} model${models(snapshot) === 1 ? '' : 's'} available.`);
    });
  const startOauth = (methodId: string) =>
    act(async () => {
      const r = await request('agent.oauth', { workspaceId: ws!, providerId: provider.id, action: 'start', methodId });
      setAttempt({ attemptId: r.attemptId, mode: r.mode || 'auto', instructions: r.instructions || '' });
    });
  // Browser sign-in that completes on its own: ask OpenCode for the status until it is no longer pending.
  useEffect(() => {
    if (!attempt || attempt.mode !== 'auto' || !ws) return;
    let stop = false;
    const tick = async () => {
      if (stop) return;
      try {
        const s = await request('agent.oauth', { workspaceId: ws, providerId: provider.id, action: 'status', attemptId: attempt.attemptId });
        if (stop || !live.current) return;
        if (s.status === 'complete') {
          const snapshot = await run(() => request('agent.state', { workspaceId: ws }));
          return onDone(`${provider.name} is connected${snapshot ? `: ${models(snapshot)} models available` : ''}.`);
        }
        if (s.status !== 'pending') {
          setAttempt(null);
          return setError(s.status === 'failed' ? `Sign-in failed: ${s.message || 'no reason given'}` : 'The sign-in expired. Start again.');
        }
      } catch (e) {
        if (!stop) setError((e as Error).message);
        return;
      }
      setTimeout(tick, 2000);
    };
    const first = setTimeout(tick, 2000);
    return () => {
      stop = true;
      clearTimeout(first);
    };
  }, [attempt?.attemptId]);
  const complete = () =>
    act(async () => {
      const s = await request('agent.oauth', { workspaceId: ws!, providerId: provider.id, action: 'complete', attemptId: attempt!.attemptId, code: code.trim() });
      if (s.status === 'complete') onDone(`${provider.name} is connected.`);
      else setError(s.status === 'pending' ? 'OpenCode is still waiting for the sign-in.' : `Sign-in ${s.status}${s.message ? `: ${s.message}` : ''}.`);
    });
  const cancel = () => {
    if (attempt && ws) void request('agent.oauth', { workspaceId: ws, providerId: provider.id, action: 'cancel', attemptId: attempt.attemptId }).catch(() => {});
    onCancel();
  };
  const openTerminal = () =>
    act(async () => {
      await request('agent.auth', { workspaceId: ws!, providerId: provider.id, action: 'login' });
      setTerminal(true);
    });

  return (
    <div className="provider-connect" aria-label={`Connect ${provider.name}`}>
      {attempt ? (
        <>
          <p role="status">Your browser opened {provider.name}’s sign-in.{attempt.instructions ? ` ${attempt.instructions}` : ''}</p>
          {attempt.mode === 'code' ? (
            <form className="connect-key" onSubmit={(e) => (e.preventDefault(), void complete())}>
              <input aria-label="Sign-in code" autoComplete="off" spellCheck={false} placeholder="Paste the code" value={code} onChange={(e) => setCode(e.target.value)} />
              <Button type="submit" variant="primary" aria-busy={busy} disabled={busy || !code.trim()}>Finish</Button>
            </form>
          ) : (
            <p className="muted">Waiting for the sign-in to finish…</p>
          )}
        </>
      ) : terminal ? (
        <>
          <p role="status">Finish signing in in OpenCode’s window, then choose Done.</p>
          <Button variant="primary" aria-busy={busy} disabled={busy} onClick={() => void act(async () => {
            const snapshot = await run(() => request('agent.refresh', { workspaceId: ws! }));
            const p = snapshot?.catalogue.providers.find((x) => x.id === provider.id);
            onDone(p?.auth === 'configured' ? `${provider.name} is connected: ${models(snapshot)} models available.` : `${provider.name} still needs sign-in.`);
          })}>Done</Button>
        </>
      ) : (
        <>
          {keyMethod && (
            <form className="connect-key" onSubmit={(e) => (e.preventDefault(), void saveKey())}>
              {asked.map((f) => (
                <input key={f.key} autoComplete="off" spellCheck={false} aria-label={f.title} placeholder={f.title} title={f.placeholder} value={fields[f.key] || ''} disabled={busy} onChange={(e) => setFields({ ...fields, [f.key]: e.target.value })} />
              ))}
              <input type="password" autoComplete="off" spellCheck={false} aria-label={`${provider.name} API key`} placeholder={keyMethod.label && keyMethod.label !== 'key' ? keyMethod.label : 'API key'} value={key} disabled={busy} onChange={(e) => setKey(e.target.value)} />
              <Button type="submit" variant="primary" aria-busy={busy} disabled={busy || key.trim().length < 8 || asked.some((f) => !fields[f.key]?.trim())}>Connect</Button>
            </form>
          )}
          {oauth.map((m) => (
            <Button key={m.id} disabled={busy} onClick={() => void startOauth(m.id!)}>{m.label || 'Sign in with browser'}</Button>
          ))}
          {(other.length > 0 || (!keyMethod && !oauth.length)) && (
            <Button variant="ghost" disabled={busy} onClick={() => void openTerminal()}>Sign in in OpenCode’s window</Button>
          )}
          <p className="muted">Keys and sign-ins go to OpenCode’s own credential store; Milo never keeps them.</p>
        </>
      )}
      {error && <p role="alert" className="inline-error">{error}</p>}
      <div className="settings-actions">
        <Button variant="ghost" className="push-end" onClick={cancel}>Cancel</Button>
      </div>
    </div>
  );
}

/**
 * Connect an OpenCode provider from the model picker: an API key or a browser sign-in through
 * OpenCode's own endpoints, or OpenCode's sign-in window for other methods. Afterwards the
 * provider's real model list is refreshed.
 */
export function ProviderSetup({ onDone, initialProvider = null }: { onDone: (message: string) => void; initialProvider?: string | null }) {
  const { state } = useAgent();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(initialProvider);
  const providers = (state?.catalogue.providers || [])
    .filter((p) => p.integrationId && `${p.name} ${p.id}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(b.auth === 'configured') - Number(a.auth === 'configured') || a.name.localeCompare(b.name))
    .slice(0, 60);
  const selected = providers.find((p) => p.id === open);
  return (
    <div className="provider-setup" aria-label="Connect a provider">
      {selected ? (
        <>
          <p className="provider-heading">
            <ReadyDot readiness={providerReadiness(selected)} /> <strong>{selected.name}</strong>
          </p>
          <ProviderConnect provider={selected} onDone={onDone} onCancel={() => setOpen(null)} />
        </>
      ) : (
        <>
          <input className="picker-search-input" aria-label="Search providers" placeholder="Search providers…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="quick-model-list" role="list" aria-label="Providers">
            {providers.map((p) => (
              <div className="quick-model-row provider-row" role="listitem" key={p.id}>
                <span className="provider-name">
                  <ReadyDot readiness={providerReadiness(p)} />
                  <span>
                    <strong>{p.name}</strong>
                    <small>{p.auth === 'configured' ? 'Signed in' : p.methods.map((m) => m.label).join(' or ') || 'Sign in with OpenCode'}</small>
                  </span>
                </span>
                <button type="button" onClick={() => setOpen(p.id)} aria-label={`${p.auth === 'configured' ? 'Reconnect' : 'Connect'} ${p.name}`}>
                  {p.auth === 'configured' ? 'Reconnect' : 'Connect'}
                </button>
              </div>
            ))}
            {!providers.length && <p>No matching providers.</p>}
          </div>
        </>
      )}
    </div>
  );
}
