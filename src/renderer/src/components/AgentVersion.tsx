import { useCallback, useEffect, useState } from 'react';
import type { AgentVersionView, VersionedAgent } from '../../../shared/agentVersions';
import { request } from '../state';
import { Button } from './ui';

/** What Milo found out about the installed version of an agent, and what the user can do about it. */
export function AgentVersion({ agent, version, onChange }: { agent: VersionedAgent; /** Look again when this changes. */ version?: string; onChange?: () => void }) {
  const [view, setView] = useState<AgentVersionView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ask = useCallback((action: 'look' | 'again' | 'allow') => request('agents.version', { agent, action }).then(setView), [agent]);
  useEffect(() => void ask('look').catch(() => {}), [ask, version]);
  // The check ends by itself after some seconds.
  useEffect(() => {
    if (view?.state !== 'checking') return;
    const timer = setInterval(() => void ask('look').catch(() => {}), 1000);
    return () => clearInterval(timer);
  }, [ask, view?.state]);
  if (!view?.text) return null;
  const act = async (action: 'again' | 'allow') => {
    setBusy(true);
    setError('');
    try {
      await ask(action);
      onChange?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const stuck = ['blocked', 'limited', 'unfinished'].includes(view.state);
  return (
    <div className="agent-version">
      <p role="status" className={stuck ? undefined : 'muted'}>{busy ? 'Milo is trying this version again. This takes a few seconds.' : view.text}</p>
      {stuck && (
        <div className="settings-actions">
          <Button disabled={busy} onClick={() => void act('again')}>Try this version again</Button>
          {view.state === 'unfinished' && <Button variant="ghost" disabled={busy} onClick={() => void act('allow')}>Use it anyway…</Button>}
        </div>
      )}
      {error && <p role="alert" className="inline-error">{error}</p>}
    </div>
  );
}
