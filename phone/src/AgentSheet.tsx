import { ArrowLeft, Check, ChevronRight, Gift } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { CodingRuntime } from '../../src/shared/antigravity';
import type { PhoneAccount, PhoneAgent } from '../../src/shared/phone';
import { AgentLogo } from '../../src/renderer/src/components/AgentLogo';
import { Button, Dialog } from '../../src/renderer/src/components/ui';
import { ask, useWatch } from './bridge';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
type Model = PhoneAgent['models'][number];
/** Who offers the model: an agent with its plan, the free services, or the services that cost money. */
type Who = Exclude<CodingRuntime, 'opencode' | 'antigravity'> | 'free' | 'paid';
/** The steps so far. Each one is a page of its own, and Back takes the last one away. */
type Way = { who?: Who; account?: PhoneAccount; service?: string; model?: Model };
const time = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const many = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

/**
 * Choosing a model as on the computer: who offers it, the account or the service, the model, and how hard it thinks.
 * Each page is a draft. Only the last tap changes something, including any handoff.
 */
export function AgentSheet({ chatId, agent, talked, close, free = false }: { /** Opens with the free models. */ free?: boolean; chatId: string; agent: PhoneAgent; talked: boolean; close: () => void }) {
  const { value: agents, error: listError } = useWatch('phone.agents', undefined);
  const services = useWatch('phone.catalog', { chatId, runtime: 'opencode' });
  const [way, setWay] = useState<Way>(free ? { who: 'free' } : {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { who, account, service, model } = way;
  const cli = who && who !== 'free' && who !== 'paid' ? who : null;
  const runtime: CodingRuntime | null = cli || (who ? 'opencode' : null);
  const other = runtime && runtime !== agent.runtime;
  const name = cli ? agents?.find((a) => a.runtime === cli)?.name || agent.name : who === 'free' ? 'Free models' : 'Other providers';
  const accounts = (cli && agents?.find((a) => a.runtime === cli)?.accounts) || [];
  const online = services.value?.models || [];
  const groups = (paid: boolean) => {
    const found = new Map<string, Model[]>();
    for (const m of online) if (Boolean(m.free) !== paid) found.set(m.group || 'Models', [...(found.get(m.group || 'Models') || []), m]);
    return [...found];
  };
  const mine = online.find((m) => agent.runtime === 'opencode' && m.id === agent.model);

  // The computer makes a folder and starts OpenCode, if nothing else is open there.
  const asked = useRef(false);
  const [starting, setStarting] = useState(false);
  const start = () => {
    asked.current = true;
    setStarting(true);
    setError('');
    void ask('phone.free', { chatId }).catch((e: Error) => setError(e.message)).finally(() => setStarting(false));
  };
  useEffect(() => {
    if (who === 'free' && !asked.current && services.value && !online.length && services.value.startable) start();
  }, [who, services.value]);

  const go = (next: Way) => { setError(''); setWay(next); };
  const back = () => go(model ? { ...way, model: undefined } : service ? { who } : account && accounts.length > 1 ? { who } : {});
  async function apply(chosen: Model, effort: string | null) {
    if (busy || !runtime) return;
    setBusy(true);
    setError('');
    try {
      if (other) await ask('phone.switch', { chatId, runtime });
      await ask('phone.choose', { chatId, model: chosen.id, effort, ...(account ? { route: account.route } : {}) });
      close();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  const pick = (m: Model) => (m.efforts.length ? go({ ...way, model: m }) : void apply(m, null));
  const row = (key: string, logo: ReactNode, title: string, about: string, now: boolean, on: () => void, disabled = false) => (
    <button key={key} type="button" aria-label={title} disabled={disabled} onClick={on}>
      {logo}
      <span>{title}{about && <small>{about}</small>}</span>
      {now ? <Check size={18} /> : <ChevronRight size={18} />}
    </button>
  );
  const picksAccount = cli && accounts.length > 1 && !account;
  const heading = model ? 'Thinking level' : service || (picksAccount ? 'Choose an account' : who ? name : 'Choose an agent');

  return (
    <Dialog title="Choose model" close={() => { if (!busy) close(); }}>
      <div className="phone-picker">
        <header>
          {who && <Button disabled={busy} onClick={back}><ArrowLeft size={16} /> Back</Button>}
          <h3>{heading}</h3>
        </header>
        {error && <p className="inline-error" role="alert">{error}</p>}
        {who && other && talked && <p>Choosing a model moves this conversation and its history to {cli ? name : 'OpenCode, which runs these models'}.</p>}
        {who && agent.live && <p>{agent.name} is working. Wait for it to finish before changing models.</p>}
        {!who ? (
          <div className="phone-options" role="group" aria-label="Agent">
            {agents?.filter((a) => a.runtime !== 'opencode' && a.runtime !== 'antigravity').map((a) => {
              const now = a.runtime === agent.runtime;
              const about = a.reason || (now ? agent.modelName : (a.accounts?.length || 0) > 1 ? many(a.accounts!.length, 'account') : a.accounts?.[0]?.name || '');
              return row(a.runtime, <AgentLogo runtime={a.runtime} size={32} />, a.name, about, now, () => go({ who: a.runtime as Who }), !a.ready && !now);
            })}
            {agents && row('free', <span className="agent-logo phone-gift"><Gift size={20} /></span>, 'Free models', mine?.free ? agent.modelName : groups(false).map(([g]) => g).slice(0, 3).join(', ') || 'No plan needed', Boolean(mine?.free), () => go({ who: 'free' }))}
            {agents && groups(true).length > 0 && row('paid', <AgentLogo runtime="opencode" size={32} />, 'Other providers', mine && !mine.free ? agent.modelName : groups(true).map(([g]) => g).slice(0, 3).join(', '), Boolean(mine && !mine.free), () => go({ who: 'paid' }))}
            {!agents && <p>{listError || 'Getting your agents…'}</p>}
          </div>
        ) : model ? (
          <div className="phone-options" role="group" aria-label="Thinking level">
            <strong>{model.name}</strong>
            {model.efforts.map((effort) => (
              <button type="button" key={effort} disabled={busy || agent.live} aria-pressed={!other && agent.model === model.id && agent.effort === effort && (!account || account.route === agent.route)} onClick={() => void apply(model, effort)}>
                {cap(effort)}
              </button>
            ))}
          </div>
        ) : picksAccount ? (
          <div className="phone-options" role="group" aria-label="Account">
            {accounts.map((a) => row(a.route, <AgentLogo runtime={cli} size={32} />, a.name, a.about, !other && a.route === agent.route, () => go({ who, account: a })))}
          </div>
        ) : cli ? (
          <CliModels key={account?.route} chatId={chatId} runtime={cli} route={account?.route} disabled={busy || agent.live} current={other || (account && account.route !== agent.route) ? null : agent.model} pick={pick} />
        ) : service ? (
          <Models runtime="opencode" models={groups(who === 'paid').find(([g]) => g === service)?.[1] || []} empty="This service has no models right now." disabled={busy || agent.live} current={agent.model} pick={pick} />
        ) : (
          <div className="phone-options" role="group" aria-label="Services">
            {groups(who === 'paid').map(([group, models]) => {
              const f = models[0].free;
              return row(group, <AgentLogo runtime="opencode" model={group} size={32} />, group, f?.rests ? `Its free limit is used up until ${time(f.rests)}` : [many(models.length, 'model'), models.every((m) => m.free?.privacy === f?.privacy) ? f?.privacy : ''].filter(Boolean).join(' · '), Boolean(mine && models.includes(mine)), () => go({ who, service: group }));
            })}
            {!groups(who === 'paid').length && (
              starting ? <p role="status">Your computer is starting OpenCode, which runs the free models…</p>
                : <p>{services.error || services.value?.reason || (services.value ? 'No free service is connected yet. On your computer, open Free models and choose “Connect free models”.' : 'Waiting for models from your computer…')}</p>
            )}
            {!online.length && services.value?.startable && !starting && <Button onClick={start}>Look for free models</Button>}
          </div>
        )}
        {busy && <p role="status">Applying your choice…</p>}
      </div>
    </Dialog>
  );
}

function CliModels({ chatId, runtime, route, ...rest }: { chatId: string; runtime: CodingRuntime; route?: PhoneAccount['route']; current: string | null; disabled: boolean; pick: (model: Model) => void }) {
  const { value, error } = useWatch('phone.catalog', { chatId, runtime, ...(route ? { route } : {}) });
  return <Models runtime={runtime} models={value?.models || []} empty={error || value?.reason || 'Waiting for models from your computer…'} {...rest} />;
}

function Models({ runtime, models, empty, current, disabled, pick }: { runtime: CodingRuntime; models: Model[]; empty: string; current: string | null; disabled: boolean; pick: (model: Model) => void }) {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const shown = models.filter((m) => [m.name, m.id].join(' ').toLowerCase().includes(needle));
  const limits = models[0]?.free;
  return (
    <>
      {limits && <p>{limits.rests ? `Its free limit is used up until ${time(limits.rests)}.` : limits.limits}</p>}
      {models.length > 8 && <input type="search" aria-label="Search models" placeholder="Search models" value={query} onChange={(e) => setQuery(e.target.value)} />}
      <div className="phone-options" role="listbox" aria-label="Models">
        {shown.map((m) => (
          <button type="button" role="option" key={m.id} aria-selected={m.id === current} disabled={disabled} onClick={() => pick(m)}>
            <AgentLogo runtime={runtime} model={m.id} size={26} />
            <span>{m.name}{m.free ? <small>{`${m.free.good} ${m.free.privacy}.`.trim()}</small> : m.isDefault && <small>default</small>}</span>
            {m.id === current ? <Check size={18} /> : m.efforts.length > 0 && <ChevronRight size={18} />}
          </button>
        ))}
        {!shown.length && <p>{needle ? 'No matching models.' : empty}</p>}
      </div>
    </>
  );
}
