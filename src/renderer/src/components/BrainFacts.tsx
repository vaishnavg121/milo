import { useEffect, useState } from 'react';
import type { FactsView, FactView } from '../../../shared/brain';
import { request } from '../state';
import { Button, Dialog } from './ui';

const SHOWN = 30;

/** What agents may know about how the user works. Each sentence that is not plainly harmless needs a yes of its own. */
export function BrainFacts({ close }: { close: () => void }) {
  const [view, setView] = useState<FactsView | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const ask = (input: Parameters<typeof request<'brain.facts'>>[1]) => {
    setBusy(true);
    setError('');
    void request('brain.facts', input).then(setView, (e: Error) => setError(e.message)).finally(() => setBusy(false));
  };
  useEffect(() => {
    ask({ do: 'look' });
    return window.milo?.onPush?.((p) => p.type === 'brain' && ask({ do: 'look' }));
  }, []);
  const row = (f: FactView, open: boolean) => (
    <li key={f.id}>
      <div><strong>{f.text}</strong><small>{f.why || (open ? f.subject : 'Nothing private was found in it.')}</small></div>
      <Button disabled={busy} aria-label={`${open ? 'Remove' : 'No'}: ${f.text}`} onClick={() => ask({ do: 'no', id: f.id })}>{open ? 'Remove' : 'No'}</Button>
      {!open && <Button disabled={busy} variant="primary" aria-label={`Allow: ${f.text}`} onClick={() => ask({ do: 'yes', id: f.id })}>Allow</Button>}
    </li>
  );
  return (
    <Dialog title="What agents may know" close={close} className="known-facts">
      <p>Agents never get your notes. They can get short facts about how you work, such as “Wants small changes, each one tested”. The agents you use and the companies behind them can read the facts they get.</p>
      {view && <p>Milo asks you about each of the first {view.most} facts. After that, facts that look harmless go to agents without a question. One that may be private always waits for your yes. Milo can miss something private, so look at the list now and then. You can remove any fact here. What an agent already got can’t be taken back.</p>}
      {view && (
        <label className="brain-switch">
          <span>Find such facts and give them to agents</span>
          <input type="checkbox" role="switch" aria-label="Find such facts and give them to agents" disabled={busy} checked={view.on} onChange={(e) => ask({ do: e.target.checked ? 'on' : 'off' })} />
        </label>
      )}
      {view?.on && !view.diary && <p className="muted">Milo looks for facts while it writes your nightly notes. Those are off now: Settings, Memory, Your vault.</p>}
      {view && (view.on || view.waits.length > 0 || view.open.length > 0) && (
        <div className="known-facts-lists">
          <h3>Waiting for you{view.waits.length ? ` (${view.waits.length})` : ''}</h3>
          <p className="muted">{view.first ? `${view.first} of the first ${view.most} questions to go.` : 'Only facts that may be private wait here now.'}</p>
          {view.waits.length ? <ul>{view.waits.slice(0, SHOWN).map((f) => row(f, false))}</ul> : <p className="muted">Nothing is waiting.</p>}
          {view.waits.length > SHOWN && <p className="muted">{view.waits.length - SHOWN} more come after these.</p>}
          <h3>Agents may know{view.open.length ? ` (${view.open.length})` : ''}</h3>
          {view.open.length ? <ul>{view.open.map((f) => row(f, true))}</ul> : <p className="muted">Nothing yet.</p>}
        </div>
      )}
      {error && <p className="inline-error" role="alert">{error}</p>}
    </Dialog>
  );
}
