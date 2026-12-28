import { ArrowLeft, Check, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { CodingRuntime } from '../../src/shared/antigravity';
import type { PhoneAgent } from '../../src/shared/phone';
import { AgentLogo } from '../../src/renderer/src/components/AgentLogo';
import { Button, Dialog } from '../../src/renderer/src/components/ui';
import { ask, useWatch } from './bridge';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export function shortEffort(value: string) {
  const labels: Record<string, string> = { minimal: 'Min', medium: 'Med', xhigh: 'XHigh', 'extra-high': 'XHigh', maximum: 'Max' };
  return labels[value.toLowerCase()] || cap(value);
}
type Model = PhoneAgent['models'][number];

/** Each page is a draft. The last tap applies the choice, including any handoff. */
export function AgentSheet({ chatId, agent, talked, close, free = false }: { /** Opens with the free models. */ free?: boolean; chatId: string; agent: PhoneAgent; talked: boolean; close: () => void }) {
  const { value: agents, error: listError } = useWatch('phone.agents', undefined);
  const [runtime, setRuntime] = useState<CodingRuntime | null>(free ? 'opencode' : null);
  const [picked, setPicked] = useState<Model | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const other = runtime && runtime !== agent.runtime;
  const name = agents?.find((a) => a.runtime === runtime)?.name || agent.name;
  async function apply(model: Model, effort: string | null) {
    if (busy || !runtime) return;
    setBusy(true);
    setError('');
    try {
      if (other) await ask('phone.switch', { chatId, runtime });
      await ask('phone.choose', { chatId, model: model.id, effort });
      close();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Dialog title="Choose model" close={() => { if (!busy) close(); }}>
      <div className="phone-picker">
        <header>
          {runtime && <Button disabled={busy} onClick={() => { setError(''); if (picked) setPicked(null); else setRuntime(null); }}><ArrowLeft size={16} /> Back</Button>}
          <h3>{picked ? 'Thinking level' : runtime ? name : 'Choose an agent'}</h3>
        </header>
        {error && <p className="inline-error" role="alert">{error}</p>}
        {!runtime ? (
          <div className="phone-options" role="group" aria-label="Agent">
            {agents?.map((a) => (
              <button key={a.runtime} type="button" aria-label={a.name} disabled={!a.ready && a.runtime !== agent.runtime} onClick={() => setRuntime(a.runtime)}>
                <AgentLogo runtime={a.runtime} size={32} />
                <span>{a.name}{a.reason && <small>{a.reason}</small>}</span>
                {a.runtime === agent.runtime ? <Check size={18} /> : <ChevronRight size={18} />}
              </button>
            ))}
            {!agents && <p>{listError || 'Getting your agents…'}</p>}
          </div>
        ) : (
          <>
            {other && talked && <p>Choosing a model moves this conversation and its history to {name}.</p>}
            {agent.live && <p>{agent.name} is working. Wait for it to finish before changing models.</p>}
            {picked ? (
              <div className="phone-options" role="group" aria-label="Thinking level">
                <strong>{picked.name}</strong>
                {picked.efforts.map((effort) => (
                  <button type="button" key={effort} disabled={busy || agent.live} aria-pressed={!other && agent.model === picked.id && agent.effort === effort} onClick={() => void apply(picked, effort)}>
                    {cap(effort)}
                  </button>
                ))}
              </div>
            ) : (
              <Models freeFirst={free} chatId={chatId} runtime={runtime} disabled={busy || agent.live} current={other ? null : agent.model}
                pick={(model) => model.efforts.length ? setPicked(model) : void apply(model, null)} />
            )}
          </>
        )}
        {busy && <p role="status">Applying your choice…</p>}
      </div>
    </Dialog>
  );
}

function Models({ chatId, runtime, current, disabled, pick, freeFirst }: { freeFirst: boolean; chatId: string; runtime: CodingRuntime; current: string | null; disabled: boolean; pick: (model: Model) => void }) {
  const { value, error } = useWatch('phone.catalog', { chatId, runtime });
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const models = value?.models || [];
  const [only, setOnly] = useState(freeFirst);
  const hasFree = models.some((m) => m.free);
  const found = models.filter((m) => [m.name, m.id, m.group].join(' ').toLowerCase().includes(needle));
  const free = only && hasFree;
  const shown = free ? found.filter((m) => m.free) : found;
  const row = (m: Model) => (
    <button type="button" role="option" key={m.id} aria-selected={m.id === current} disabled={disabled} onClick={() => pick(m)}>
      <AgentLogo runtime={runtime} model={m.id} size={26} />
      <span>{m.name}{free ? <small>{m.free!.good} {m.free!.privacy}.</small> : (m.group || m.isDefault) && <small>{[m.group, m.free && 'free', m.isDefault && 'default'].filter(Boolean).join(' · ')}</small>}</span>
      {m.id === current ? <Check size={18} /> : m.efforts.length > 0 && <ChevronRight size={18} />}
    </button>
  );
  return (
    <>
      {models.length > 8 && <input type="search" aria-label="Search models" placeholder="Search models" value={query} onChange={(e) => setQuery(e.target.value)} />}
      {hasFree && (
        <div className="quick-segments" role="group" aria-label="Model list">
          <button type="button" aria-pressed={!only} onClick={() => setOnly(false)}>All</button>
          <button type="button" aria-pressed={only} onClick={() => setOnly(true)}>Free</button>
        </div>
      )}
      <div className="phone-options" role="listbox" aria-label="Models">
        {!free && shown.map(row)}
        {free && [...new Set(shown.map((m) => m.group || ''))].map((group) => {
          const own = shown.filter((m) => (m.group || '') === group);
          const { rests, limits } = own[0].free!;
          return (
            <div role="group" aria-label={group} key={group} className="phone-free">
              <strong>{group}</strong>
              <small>{rests ? `Its free limit is used up until ${new Date(rests).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}.` : limits}</small>
              {own.map(row)}
            </div>
          );
        })}
        {!shown.length && <p>{error || (needle ? 'No matching models.' : value?.reason || 'Waiting for models from your computer…')}</p>}
      </div>
    </>
  );
}
