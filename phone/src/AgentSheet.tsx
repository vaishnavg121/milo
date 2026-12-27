import { Check } from 'lucide-react';
import { useState } from 'react';
import type { CodingRuntime } from '../../src/shared/antigravity';
import type { PhoneAgent } from '../../src/shared/phone';
import { AgentLogo } from '../../src/renderer/src/components/AgentLogo';
import { Button, Dialog } from '../../src/renderer/src/components/ui';
import { ask, useWatch } from './bridge';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** What the next message will use. */
export const agentLabel = (a: PhoneAgent) => [a.name, a.modelName, a.effort && cap(a.effort)].filter(Boolean).join(' · ');

/** Agent, model and thinking level. Tapping an agent only shows it; nothing changes before a model or its button is chosen. */
export function AgentSheet({ chatId, agent, talked, close }: { chatId: string; agent: PhoneAgent; talked: boolean; close: () => void }) {
  const { value: agents } = useWatch('phone.agents', undefined);
  const [seen, setSeen] = useState<CodingRuntime>(agent.runtime);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function act(work: () => Promise<unknown>, done = false) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await work();
      if (done) close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const other = seen !== agent.runtime ? agents?.find((a) => a.runtime === seen) : null;
  const needle = query.trim().toLowerCase();
  const models = agent.models.filter((m) => `${m.name} ${m.id} ${m.group || ''}`.toLowerCase().includes(needle)).slice(0, 80);
  const chosen = agent.models.find((m) => m.id === agent.model) || agent.models.find((m) => m.isDefault);
  return (
    <Dialog title="Choose model" close={close}>
      <div className="quick-picker phone-picker">
        <div className="quick-segments runtime-switch" role="group" aria-label="Agent">
          {(agents || [{ runtime: agent.runtime, name: agent.name, ready: true, reason: '' }]).map((a) => (
            <button key={a.runtime} type="button" aria-pressed={a.runtime === seen} data-availability={a.ready ? 'ok' : 'off'} onClick={() => { setSeen(a.runtime); setError(''); }}>
              <AgentLogo runtime={a.runtime} size={28} /> {a.name}
            </button>
          ))}
        </div>
        {error && <p className="inline-error" role="alert">{error}</p>}
        {other ? (
          <div className="phone-other">
            <p>{other.reason || (talked ? `${other.name} can go on with this conversation. What was said so far goes along.` : `${other.name} can take this conversation. You choose its model next.`)}</p>
            <Button variant="primary" disabled={busy || !other.ready || agent.live} onClick={() => void act(() => ask('phone.switch', { chatId, runtime: other.runtime }))}>
              {busy ? 'One moment…' : `Use ${other.name}`}
            </Button>
            {agent.live && <small>{agent.name} is still working. Stop it first, or wait until it is done.</small>}
          </div>
        ) : (
          <>
            {chosen && chosen.efforts.length > 0 && (
              <div className="phone-efforts" role="group" aria-label="Thinking level">
                <small className="quick-group-label">Thinking level of {chosen.name}</small>
                <div className="quick-segments">
                  {chosen.efforts.map((e) => (
                    <button key={e} type="button" disabled={busy} aria-pressed={agent.effort === e} onClick={() => void act(() => ask('phone.choose', { chatId, model: agent.model, effort: e }))}>{cap(e)}</button>
                  ))}
                </div>
              </div>
            )}
            {agent.models.length > 8 && <input type="search" className="picker-search-input" aria-label="Search models" placeholder="Search models" value={query} onChange={(e) => setQuery(e.target.value)} />}
            <div className="quick-model-list" role="listbox" aria-label="Models">
              {models.map((m) => (
                <div className="quick-model-row" key={m.id}>
                  <button type="button" role="option" aria-selected={m.id === agent.model} disabled={busy} onClick={() => void act(() => ask('phone.choose', { chatId, model: m.id, effort: null }), !m.efforts.length)}>
                    <span>
                      <strong>{m.name}</strong>
                      {(m.group || m.isDefault) && <small>{[m.group, m.isDefault && 'default'].filter(Boolean).join(' · ')}</small>}
                    </span>
                    {m.id === agent.model && <Check size={16} aria-label="Current model" />}
                  </button>
                </div>
              ))}
              {!models.length && <p>{needle ? 'No matching models.' : agent.reason || `${agent.name} has not sent its models yet.`}</p>}
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
