import { PRIVACY } from '../../../shared/workModels';
import { useEffect, useState } from 'react';
import { Copy, Hand, MessageSquare, Pause, Play, Repeat, ShieldCheck } from 'lucide-react';
import { autoLabel, type AutoChoice, type AutoLive, type AutoLogin, type AutoRun, type AutoStep, type AutoView } from '../../../shared/auto';
import { numberOf } from '../../../shared/autoProgress';
import { onPhone } from '../device';
import { request } from '../state';
import { AgentCard } from './AgentCard';
import { MoreMenu } from './MoreMenu';
import { Button, Dialog } from './ui';

export type Act = (work: () => Promise<AutoView>) => Promise<boolean>;
const ROLE: Record<AutoLive['role'], string> = { lead: 'Primary agent', worker: 'Builder', tester: 'Tester', tryout: 'Small test', reader: 'Reader' };
const COST = ['Free', 'Low cost', 'Moderate cost', 'High cost', 'Last resort'];

/** Everyone who works right now, side by side, with what the user can do about each. */
export function LiveBoard({ chatId, view, run, act, openChat }: { chatId: string; view: AutoView; run: AutoRun; act: Act; openChat: (id: string) => void }) {
  const [choosing, setChoosing] = useState<{ step: AutoStep | null } | null>(null);
  const build = run.steps.filter((s) => s.kind === 'build' && s.status !== 'replaced');
  const stepOf = (id: string | null) => run.steps.find((s) => s.id === id) || null;
  // An agent the user just paused may need a moment to end; its step already shows as paused.
  const working = run.status === 'working' ? view.live.filter((l) => l.role !== 'worker' || !(stepOf(l.stepId)?.held || stepOf(l.stepId)?.mine)) : [];
  const step = (s: AutoStep, action: 'hold' | 'go' | 'take' | 'back') => void act(() => request('auto.step', { chatId, stepId: s.id, action }));
  const resting = ['finished', 'stopped'].includes(run.status) ? [] : build.filter((s) => (s.held || s.mine) && ['waiting', 'working'].includes(s.status));
  const checks = run.status === 'working' ? view.checking : [];
  if (!working.length && !resting.length && !checks.length) return null;
  return (
    <section className="agent-dock" aria-label="Working now">
      {working.map((l) => {
        const s = stepOf(l.stepId);
        const pick = l.role === 'lead' ? run.lead : s?.attempts.at(-1)?.pick;
        return (
          <AgentCard
            key={l.chatId} pill={!onPhone}
            runtime={l.runtime} role={ROLE[l.role]} who={l.who} busy startedAt={l.startedAt} doing={l.doing || 'Thinking'} before={l.before} files={l.files} contextPercent={l.contextPercent}
            task={s ? `${numberOf(run, s) && `${numberOf(run, s)}: `}${s.title}` : l.role === 'lead' ? leadTask(run) : l.role === 'tester' ? 'The final test' : l.role === 'reader' ? 'Reads a skill before anyone may use it' : 'Milo tests each model once'}
            tags={[pick?.cost !== undefined ? COST[pick.cost] : '', s?.place ? 'Own copy' : ''].filter(Boolean)}
            guide={l.role === 'tryout' || l.role === 'reader' ? undefined : (text) => act(() => request('auto.guide', { chatId, agent: l.chatId, text }))}
          >
            {s?.kind === 'build' && l.role === 'worker' && <Button type="button" onClick={() => step(s, 'hold')}><Pause size={13} aria-hidden="true" /> Pause step</Button>}
            {l.role !== 'tryout' && l.role !== 'reader' && (
              <MoreMenu
                label={`More for ${l.who}`}
                items={[
                  ...(l.role === 'lead' || s?.kind === 'build' ? [{ label: 'Change model', icon: <Repeat size={14} aria-hidden="true" />, action: () => setChoosing({ step: l.role === 'lead' ? null : s }) }] : []),
                  ...(s?.kind === 'build' && l.role === 'worker' ? [{ label: 'Take over', icon: <Hand size={14} aria-hidden="true" />, action: () => { step(s, 'take'); openChat(l.chatId); } }] : []),
                  { label: 'Open its conversation', icon: <MessageSquare size={14} aria-hidden="true" />, action: () => openChat(l.chatId) },
                ]}
              />
            )}
          </AgentCard>
        );
      })}
      {checks.map((c) => {
        const s = stepOf(c.stepId);
        return <AgentCard key={`check-${c.stepId}`} pill={!onPhone} runtime="milo" role="Milo checks" who={s ? s.title : 'The whole project'} busy startedAt={c.startedAt} doing={`> ${c.command}`} output={c.output.slice(-500).trim() || undefined} tags={['Uses no plan']} />;
      })}
      {resting.map((s) => (
        <AgentCard
          key={s.id} pill={!onPhone} runtime={s.attempts.at(-1)?.pick.runtime || 'milo'} role={s.mine ? 'In your hands' : 'Paused by you'} who={s.title} busy={false}
          doing={s.mine ? 'Work with its agent in its conversation, or edit the files on your computer. Milo checks everything when you hand it back.' : 'It rests until you let it go on. The others are not held up.'}
          tags={s.place && s.mine ? ['Own copy'] : []}
        >
          {s.mine ? <Button type="button" variant="primary" onClick={() => step(s, 'back')}><ShieldCheck size={13} aria-hidden="true" /> Hand back</Button> : <Button type="button" variant="primary" onClick={() => step(s, 'go')}><Play size={13} aria-hidden="true" /> Go on</Button>}
          {!s.mine && <Button type="button" onClick={() => setChoosing({ step: s })}>Change model</Button>}
          {s.mine && s.attempts.length > 0 && <Button type="button" onClick={() => openChat(s.attempts.at(-1)!.chatId)}>Open its conversation</Button>}
          {s.mine && s.place && !onPhone && <Button type="button" title={s.place} onClick={() => void navigator.clipboard.writeText(s.place!)}><Copy size={13} aria-hidden="true" /> Folder path</Button>}
        </AgentCard>
      ))}
      {choosing && <ChooseModel chatId={chatId} step={choosing.step} act={act} close={() => setChoosing(null)} />}
    </section>
  );
}
const leadTask = (run: AutoRun) => {
  const judged = run.steps.find((s) => s.phase === 'review' && s.status === 'working');
  return run.phase === 'discuss' ? 'Talks the project through' : run.phase === 'plan' ? 'Writes the plan' : run.phase === 'polish' ? 'Looks at the whole product' : judged ? `Judges “${judged.title}”` : 'Reads the project';
};

/** The user's own choice for one step, or for the primary agent. */
export function ChooseModel({ chatId, step, act, close }: { chatId: string; step: AutoStep | null; act: Act; close: () => void }) {
  const [all, setAll] = useState<AutoChoice[] | null>(null);
  const [error, setError] = useState('');
  const [effort, setEffort] = useState<Record<string, string>>({});
  useEffect(() => {
    void request('auto.models', { chatId, stepId: step?.id || null }).then((list) => setAll([...list].sort((a, b) => a.cost - b.cost || (b.points ?? 0) - (a.points ?? 0)))).catch((e: Error) => setError(e.message));
  }, [chatId, step?.id]);
  return (
    <Dialog title={step ? `Who builds “${step.title}”?` : 'Who leads this project?'} close={close}>
      <div className="auto-choose">
        {error && <p className="inline-error" role="alert">{error}</p>}
        {!all && !error && <p className="auto-quiet">Asking the agents for their models…</p>}
        <ul>
          {all?.map((m) => {
            const key = `${m.runtime}/${m.route}/${m.model}`;
            return (
              <li key={key}>
                <div>
                  <strong>{autoLabel[m.runtime]} {m.modelName}</strong>
                  <small>{[COST[m.cost], m.points === null ? 'not tested yet' : `${m.points} of 100 points`, m.usedPercent === null ? '' : `${Math.round(m.usedPercent)}% of its plan used`, m.privacy ? PRIVACY[m.privacy].name : ''].filter(Boolean).join(' · ')}</small>
                </div>
                {m.efforts.length > 0 && (
                  <select aria-label={`Thinking of ${m.modelName}`} value={effort[key] || ''} onChange={(e) => setEffort({ ...effort, [key]: e.target.value })}>
                    <option value="">Usual thinking</option>
                    {m.efforts.map((e) => <option key={e} value={e}>{e}</option>)}
                  </select>
                )}
                <Button type="button" onClick={() => void act(() => request('auto.model', { chatId, stepId: step?.id || null, runtime: m.runtime, route: m.route, model: m.model, effort: effort[key] || null })).then((ok) => ok && close())}>Use</Button>
              </li>
            );
          })}
        </ul>
        <p className="auto-quiet">An agent at work stops, and the chosen one goes on from what is in the folder.</p>
      </div>
    </Dialog>
  );
}

/** Sign-ins the project needs. They open in Milo's browser, in the user's own session, which agents cannot see. */
export function Logins({ chatId, run, act }: { chatId: string; run: AutoRun; act: Act }) {
  const open = ['finished', 'stopped'].includes(run.status) ? [] : (run.logins || []).filter((l) => l.state === 'open');
  if (!open.length) return null;
  return (
    <section className="auto-logins" aria-label="Sign-ins">
      {open.map((l) => <Login key={l.id} chatId={chatId} login={l} waits={run.steps.filter((s) => s.login === l.id).map((s) => s.title)} act={act} />)}
    </section>
  );
}
function Login({ chatId, login, waits, act }: { chatId: string; login: AutoLogin; waits: string[]; act: Act }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [opened, setOpened] = useState(false);
  const asks = login.values.length > 0;
  const [writing, setWriting] = useState(false);
  const send = (action: 'open' | 'done' | 'skip') => act(() => request('auto.login', { chatId, loginId: login.id, action, ...(action === 'done' ? { values } : {}) }));
  return (
    <article>
      <div>
        <strong>{login.service} needs your sign-in</strong>
        <p>{login.why} Do it whenever it suits you: only {waits.map((w) => `“${w}”`).join(', ')} waits for it.</p>
      </div>
      {onPhone && <p>Open this project on your computer to sign in or provide a key.</p>}
      {!onPhone && asks && writing && (
        <div className="auto-login-values">
          {login.values.map((v) => (
            <label key={v.name}>
              <span>{v.name}</span>
              <input type="password" autoComplete="off" spellCheck={false} value={values[v.name] || ''} onChange={(e) => setValues({ ...values, [v.name]: e.target.value })} />
              {v.about && <small>{v.about}</small>}
            </label>
          ))}
          <small>Saved only in the project’s .env file, outside Git. Agents cannot read it.</small>
        </div>
      )}
      {!onPhone && <footer>
        <Button type="button" variant={opened ? 'secondary' : 'primary'} onClick={() => void send('open').then((ok) => { if (!ok) return; setOpened(true); setWriting(true); })}>Open {login.service}</Button>
        <Button type="button" variant={opened ? 'primary' : 'secondary'} onClick={() => (asks && !writing ? setWriting(true) : void send('done').then((ok) => ok && setValues({})))}>{!asks ? 'I am signed in' : writing ? 'Save and go on' : 'Enter its values'}</Button>
        <Button type="button" variant="ghost" onClick={() => void send('skip')}>Go on without it</Button>
      </footer>}
    </article>
  );
}

/** What the project used so far, next to what it may use. */
export function Usage({ chatId, run, act }: { chatId: string; run: AutoRun; act: Act }) {
  const used = Object.entries(run.spent || {}) as [AutoLive['runtime'], NonNullable<NonNullable<AutoRun['spent']>['codex']>][];
  const budget = run.options.budget || 0;
  return (
    <section className="auto-usage" aria-label="Usage">
      <h3>Usage of this project</h3>
      {!used.length && <p className="auto-quiet">Nothing yet.</p>}
      {used.map(([runtime, s]) => (
        <div key={runtime}>
          <span>{autoLabel[runtime]}</span>
          <small>{runtime === 'opencode' ? `${s.turns} turn${s.turns === 1 ? '' : 's'}, free` : s.known ? `about ${s.week}% of a week${budget ? ` of ${budget}% allowed` : ''}, ${s.turns} turn${s.turns === 1 ? '' : 's'}` : `${s.turns} turn${s.turns === 1 ? '' : 's'}, limits not reported`}</small>
          {s.known && <progress max={budget || 100} value={Math.min(budget || 100, s.week)} aria-label={`${autoLabel[runtime]} usage`} />}
        </div>
      ))}
      {!run.options.free && !['finished', 'stopped'].includes(run.status) && (
        <label>
          Allowed per service
          <select value={budget} onChange={(e) => void act(() => request('auto.budget', { chatId, budget: Number(e.target.value) }))}>
            {[...new Set([5, 10, 15, 25, 40, 60, budget])].filter(Boolean).sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n}% of a week</option>)}
            <option value={0}>No limit</option>
          </select>
        </label>
      )}
    </section>
  );
}
