import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, FileDiff, MessageSquare, Plus, Square, Users, X } from 'lucide-react';
import { autoLabel } from '../../../shared/auto';
import { TEAM_MOST, readMentions, type TeamAgent, type TeamHelper, type TeamTask, type TeamView } from '../../../shared/team';
import { request, useMilo } from '../state';
import { useWork } from '../work';
import { AgentCard } from './AgentCard';
import { Button, Dialog } from './ui';

export type Team = { view: TeamView; act: (work: () => Promise<TeamView>) => Promise<boolean>; error: string };

/** A row whose agent is OpenCode, while that is still finding out which free models answer. */
const WAITS = 'opencode…';

/** Several agents of one conversation: what they do, kept fresh while anyone works. */
export function useTeam(chatId: string): Team {
  const { refresh } = useMilo();
  const [view, setView] = useState<TeamView>({ helpers: [], live: [] });
  const [error, setError] = useState('');
  const states = view.helpers.map((h) => `${h.id}${h.status}`).join();
  const busy = view.helpers.some((h) => h.status === 'working');
  useEffect(() => {
    let live = true;
    const read = () => {
      if (document.visibilityState === 'visible') void request('team.view', { chatId }).then((v) => live && setView(v)).catch(() => {});
    };
    read();
    const t = setInterval(read, busy ? 900 : 6000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [chatId, busy]);
  // Someone started or finished: there is something new in the conversation.
  const known = useRef('');
  useEffect(() => {
    if (states && known.current !== states) void refresh();
    known.current = states;
  }, [states]);
  const act = useCallback(async (work: () => Promise<TeamView>) => {
    setError('');
    try {
      setView(await work());
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, []);
  return { view, act, error };
}

/** Whoever works, and whoever has something for the user to decide. */
const matters = (h: TeamHelper) => h.status === 'working' || h.status === 'failed' || h.conflicts.length > 0 || (h.files.length > 0 && !h.addedAt) || (h.status === 'stopped' && !h.addedAt);
const COST = ['Free', 'Low cost', 'Moderate cost', 'High cost', 'Very high cost'];

export function TeamBoard({ chatId, team, openChat }: { chatId: string; team: Team; openChat: (id: string) => void }) {
  const { notify } = useMilo();
  const { view, act, error } = team;
  const [shown, setShown] = useState<{ who: string; text: string } | null>(null);
  const shownHelpers = view.helpers.filter(matters);
  const [problem, setProblem] = useState('');
  const work = useWork(chatId);
  if (!shownHelpers.length && !work && !error && !problem) return null;
  const add = (h: TeamHelper, sort = false) =>
    void act(() => request('team.add', { chatId, helper: h.id, ...(sort ? { sort } : {}) }).then((v) => {
      const now = v.helpers.find((x) => x.id === h.id);
      if (now?.addedAt) notify(`${h.files.length} file${h.files.length === 1 ? '' : 's'} of ${h.who} added to the project.`);
      return v;
    }));
  return (
    <>
      {(error || problem) && <p className="inline-error" role="alert">{error || problem}</p>}
      {(shownHelpers.length > 0 || work) && (
        <section className="agent-dock" aria-label="Agents at work">
          {work && (
            <AgentCard
              pill runtime={work.runtime} role={work.state === 'asks' ? 'Waits for you' : work.mode === 'work' ? 'In your conversation' : 'Answering you'} who={work.who} busy
              startedAt={work.startedAt} doing={work.doing} before={work.before} files={work.files} contextPercent={work.contextPercent}
            >
              <Button type="button" disabled={work.state === 'stopping'} aria-label={`Stop ${work.who}`} onClick={work.stop}><Square size={12} aria-hidden="true" /> Stop</Button>
            </AgentCard>
          )}
          {[...shownHelpers].sort((a, b) => Number(b.status === 'working') - Number(a.status === 'working')).map((h) => {
            const live = view.live.find((l) => l.id === h.id);
            const busy = h.status === 'working';
            const doing = busy ? live?.doing || 'Thinking'
              : h.conflicts.length ? `Nothing was added yet. The project changed on the same lines in ${h.conflicts.join(', ')}.`
              : h.status === 'failed' ? h.problem
              : h.status === 'stopped' ? h.problem || 'Stopped. Its work so far is kept.'
              : `Done. Look at its changes, then add them to the project.${h.removed.length ? ` It also removed ${h.removed.join(', ')}; Milo leaves that to you.` : ''}`;
            return (
              <AgentCard
                key={h.id} pill={busy} runtime={h.runtime} role={busy ? (h.mode === 'work' ? 'Working' : 'Answering') : h.status === 'done' ? 'Finished' : h.status === 'failed' ? 'Did not finish' : 'Stopped'}
                who={h.who} task={h.task} busy={busy} startedAt={h.startedAt} doing={doing} before={live?.before} files={h.files} contextPercent={live?.contextPercent}
                tags={[COST[h.cost], h.mode === 'work' ? 'Own copy' : 'Reads only', h.refused.length ? `${h.refused.length} action${h.refused.length === 1 ? '' : 's'} not allowed` : ''].filter(Boolean)}
                guideLabel={busy ? 'Guide' : 'Next task'}
                guide={(text) => act(() => request('team.tell', { chatId, helper: h.id, text }))}
              >
                {busy && <Button type="button" onClick={() => void act(() => request('team.stop', { chatId, helper: h.id }))}><Square size={12} aria-hidden="true" /> Stop</Button>}
                {!busy && h.files.length > 0 && !h.addedAt && (h.conflicts.length
                  ? <Button type="button" variant="primary" onClick={() => add(h, true)}>Let it bring both together</Button>
                  : <Button type="button" variant="primary" onClick={() => add(h)}><Check size={13} aria-hidden="true" /> Add to project</Button>)}
                {!busy && h.files.length > 0 && <Button type="button" onClick={() => { setProblem(''); void request('team.diff', { chatId, helper: h.id }).then((text) => setShown({ who: h.who, text })).catch((e: Error) => setProblem(e.message)); }}><FileDiff size={13} aria-hidden="true" /> Changes</Button>}
                {busy && <Button type="button" aria-label={`Open the conversation of ${h.who}`} title="Open its conversation" onClick={() => openChat(h.id)}><MessageSquare size={13} aria-hidden="true" /></Button>}
                {!busy && <Button type="button" variant="ghost" onClick={() => void act(() => request('team.dismiss', { chatId, helper: h.id }))}>{h.files.length && !h.addedAt ? 'Discard' : 'Close'}</Button>}
              </AgentCard>
            );
          })}
        </section>
      )}
      {shown && (
        <Dialog title={`Changes by ${shown.who}`} close={() => setShown(null)}>
          <pre className="team-diff">
            {shown.text.split('\n').map((line, i) => <span key={i} className={/^\+(?!\+\+)/.test(line) ? 'is-added' : /^-(?!--)/.test(line) ? 'is-removed' : /^(diff|@@)/.test(line) ? 'is-place' : undefined}>{line}{'\n'}</span>)}
          </pre>
        </Dialog>
      )}
    </>
  );
}

/** Names in the message box: says what will happen before anything is sent. */
export function MentionHint({ tasks, mode, busy, start, choose }: { tasks: TeamTask[]; mode: 'chat' | 'work'; busy: boolean; start: () => void; choose: () => void }) {
  const names = [...new Set(tasks.map((t) => autoLabel[t.runtime]))];
  return (
    <div className="team-hint" role="status">
      <Users size={15} aria-hidden="true" />
      <span>{names.join(' and ')} {tasks.length > 1 ? 'work at the same time' : 'works beside the main agent'}{mode === 'work' ? ', each in its own copy of the project.' : ' and read only.'}</span>
      <Button type="button" onClick={choose}>Choose models</Button>
      <Button type="button" variant="primary" disabled={busy} onClick={start}>Start {tasks.length === 1 ? names[0] : `${tasks.length} agents`}</Button>
    </div>
  );
}

type Row = { agent: string; model: string; effort: string; text: string };
const key = (a: TeamAgent) => `${a.runtime}/${a.route}`;
/** Who does what, chosen by hand. */
export function TeamDialog({ chatId, mode, first, team, close, started }: { chatId: string; mode: 'chat' | 'work'; first: string; team: Team; close: () => void; started: () => void }) {
  const [agents, setAgents] = useState<TeamAgent[] | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [asking, setAsking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    const row = (a: TeamAgent | undefined, text: string): Row => ({ agent: a ? key(a) : '', model: a?.usual || '', effort: '', text });
    const asked = readMentions(first);
    const read = async () => {
      // OpenCode tries its free models first, which can take a minute. The others are there meanwhile.
      const free = request('team.agents', { chatId, runtimes: ['opencode'] });
      free.catch(() => {});
      const plans = await request('team.agents', { chatId, runtimes: ['codex', 'claude-code'] });
      if (!live) return;
      const ready = plans.filter((a) => a.ready);
      setAgents(plans);
      setRows(asked
        ? asked.map((t) => (t.runtime === 'opencode' ? { ...row(undefined, t.text), agent: WAITS } : row(ready.find((a) => a.runtime === t.runtime) || ready[0], t.text)))
        : [row(ready[0], first), row(ready.find((a) => a.runtime !== ready[0]?.runtime) || ready[0], '')]);
      const all = [...plans, ...(await free)];
      if (!live) return;
      const now = all.filter((a) => a.ready);
      setAgents(all);
      setAsking(false);
      // Rows that waited for it, or had nobody, get an agent. What the user chose meanwhile stays.
      setRows((rows) => rows.map((r) => (r.agent && r.agent !== WAITS ? r : { ...row((r.agent === WAITS && now.find((a) => a.runtime === 'opencode')) || now[0], r.text) })));
    };
    void read().catch((e: Error) => {
      if (!live) return;
      setAsking(false);
      setError(e.message);
    });
    return () => void (live = false);
  }, [chatId]);
  const ready = agents?.filter((a) => a.ready) || [];
  const away = agents?.filter((a) => !a.ready) || [];
  const set = (i: number, change: Partial<Row>) => setRows(rows.map((r, n) => (n === i ? { ...r, ...change } : r)));
  async function start() {
    setBusy(true);
    setError('');
    const tasks: TeamTask[] = rows.map((r) => {
      const a = ready.find((x) => key(x) === r.agent)!;
      return { runtime: a.runtime, route: a.route, model: r.model, effort: r.effort || null, text: r.text.trim() };
    });
    try {
      const view = await request('team.start', { chatId, tasks });
      await team.act(async () => view);
      started();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Dialog title="Several agents at once" close={close}>
      <form className="team-form" onSubmit={(e) => { e.preventDefault(); void start(); }}>
        <p className="auto-quiet">{mode === 'work' ? 'Each works in its own copy of the project. You look at the changes and add them.' : 'Each reads the project and answers here. In Work mode they can change files.'}</p>
        {!agents && !error && <p className="auto-quiet">Asking the agents for their models…</p>}
        {agents && !asking && !ready.length && <p className="inline-error" role="alert">No agent is ready. {away.map((a) => `${a.name}: ${a.reason}`).join(' ')}</p>}
        {agents && (ready.length > 0 || asking) && rows.map((r, i) => {
          const a = ready.find((x) => key(x) === r.agent);
          const m = a?.models.find((x) => x.id === r.model);
          return (
            <fieldset key={i}>
              <legend>Agent {i + 1}</legend>
              <div>
                <select aria-label={`Agent ${i + 1}`} value={a ? key(a) : WAITS} onChange={(e) => { const next = ready.find((x) => key(x) === e.target.value); set(i, { agent: next ? key(next) : WAITS, model: next?.usual || '', effort: '' }); }}>
                  {ready.map((x) => <option key={key(x)} value={key(x)}>{x.name}</option>)}
                  {(asking || !a) && <option value={WAITS}>OpenCode, finding free models…</option>}
                </select>
                {a && <select aria-label={`Model of agent ${i + 1}`} value={r.model} onChange={(e) => set(i, { model: e.target.value, effort: '' })}>
                  {[...a.models].sort((x, y) => x.cost - y.cost).map((x) => <option key={x.id} value={x.id}>{x.name} · {COST[x.cost].toLowerCase()}</option>)}
                </select>}
                {m && m.efforts.length > 0 && (
                  <select aria-label={`Thinking of agent ${i + 1}`} value={r.effort} onChange={(e) => set(i, { effort: e.target.value })}>
                    <option value="">Usual thinking</option>
                    {m.efforts.map((x) => <option key={x} value={x}>{x}</option>)}
                  </select>
                )}
                {rows.length > 1 && <Button type="button" variant="ghost" aria-label={`Remove agent ${i + 1}`} onClick={() => setRows(rows.filter((_, n) => n !== i))}><X size={14} aria-hidden="true" /></Button>}
              </div>
              <textarea aria-label={`Task of agent ${i + 1}`} rows={3} value={r.text} onChange={(e) => set(i, { text: e.target.value })} placeholder="Its own task…" />
            </fieldset>
          );
        })}
        {asking && agents && <p className="auto-quiet" role="status">OpenCode is trying its free models, which can take a minute. You can start the others now.</p>}
        {away.length > 0 && ready.length > 0 && <p className="auto-quiet">Not available: {away.map((a) => `${a.name} (${a.reason.replace(/\.$/, '')})`).join(', ')}.</p>}
        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          {rows.length < TEAM_MOST && ready.length > 0 && <Button type="button" onClick={() => setRows([...rows, { agent: key(ready[0]), model: ready[0].usual, effort: '', text: '' }])}><Plus size={14} aria-hidden="true" /> Add agent</Button>}
          <Button variant="primary" disabled={busy || !ready.length || rows.some((r) => !r.text.trim() || !ready.some((x) => key(x) === r.agent))}>{rows.length === 1 ? 'Start' : `Start ${rows.length} agents`}</Button>
        </div>
      </form>
    </Dialog>
  );
}
