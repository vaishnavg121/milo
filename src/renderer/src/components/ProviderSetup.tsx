import { useState } from 'react';
import type { AgentProviderInfo } from '../../../shared/agent';
import type { Readiness } from '../../../shared/readiness';
import { useAgent } from '../agentState';
import { request } from '../state';
import { ReadyDot } from './ReadyDot';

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

/**
 * Connect an OpenCode provider from the model picker. Sign-in (OAuth or API key) runs in
 * OpenCode's own `auth login` window, so keys are entered into and stored by OpenCode, never
 * shown to or kept by Milo. Afterwards Milo refreshes the provider's real model list.
 */
export function ProviderSetup({ onDone }: { onDone: (message: string) => void }) {
  const { workspace, state, run } = useAgent();
  const [query, setQuery] = useState('');
  const [waiting, setWaiting] = useState<AgentProviderInfo | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const providers = (state?.catalogue.providers || [])
    .filter((p) => p.integrationId && `${p.name} ${p.id}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(b.auth === 'configured') - Number(a.auth === 'configured') || a.name.localeCompare(b.name))
    .slice(0, 60);
  async function connect(p: AgentProviderInfo) {
    if (!workspace || busy) return;
    setBusy(true);
    setNotice('');
    try {
      const result = await request('agent.auth', { workspaceId: workspace.id, providerId: p.id, action: 'login' });
      setWaiting(p);
      setNotice(result.message || `Finish signing in to ${p.name} in the OpenCode window, then choose Done.`);
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function done() {
    if (!workspace || !waiting) return;
    setBusy(true);
    try {
      const snapshot = await run(() => request('agent.refresh', { workspaceId: workspace.id }));
      const fresh = snapshot?.catalogue.providers.find((p) => p.id === waiting.id);
      const count = snapshot?.catalogue.models.filter((m) => m.providerId === waiting.id).length ?? 0;
      onDone(
        !snapshot
          ? `Could not refresh models. Try again.`
          : fresh?.auth === 'configured'
            ? `${waiting.name} is signed in: ${count} model${count === 1 ? '' : 's'} available.`
            : `${waiting.name} still needs sign-in. Choose Connect a provider to try again.`,
      );
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
      setWaiting(null);
    }
  }
  return (
    <div className="provider-setup" aria-label="Connect a provider">
      {waiting ? (
        <div className="quick-empty" role="status">
          <p>{notice}</p>
          <p className="muted">Your API key or sign-in goes into OpenCode’s own window; Milo never sees it.</p>
          <button type="button" disabled={busy} onClick={() => void done()}>
            {busy ? 'Refreshing…' : 'Done, refresh models'}
          </button>
          <button type="button" disabled={busy} onClick={() => { setWaiting(null); setNotice('Cancelled. Your previous model is unchanged.'); }}>
            Cancel
          </button>
        </div>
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
                <button type="button" disabled={busy || !workspace} onClick={() => void connect(p)} aria-label={`${p.auth === 'configured' ? 'Reconnect' : 'Connect'} ${p.name}`}>
                  {p.auth === 'configured' ? 'Reconnect' : 'Connect'}
                </button>
              </div>
            ))}
            {!providers.length && <p>No matching providers.</p>}
          </div>
          {notice && <p className="selection-notice" role="status">{notice}</p>}
        </>
      )}
    </div>
  );
}
