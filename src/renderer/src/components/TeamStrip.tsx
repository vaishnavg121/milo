import { Suspense, lazy, useCallback, useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { ArrowUp, Check, Columns2, FileDiff, FileText, MessageSquare, MessagesSquare, Square, X } from 'lucide-react';
import type { TeamHelper, TeamLive, TeamView } from '../../../shared/team';
import { plainly } from '../../../shared/doing';
import { request, useMilo } from '../state';
import { useWork } from '../work';
import { AgentCard, since } from './AgentCard';
import { AgentLogo } from './AgentLogo';
import { useBottomAnchor } from './ConversationFrame';
import { Button, Dialog, IconButton } from './ui';
const Markdown = lazy(() => import('./Markdown').then((m) => ({ default: m.Markdown })));

export type Team = { view: TeamView; act: (work: () => Promise<TeamView>) => Promise<boolean>; error: string };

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
export const matters = (h: TeamHelper) => h.status === 'working' || h.status === 'failed' || h.conflicts.length > 0 || (h.files.length > 0 && !h.addedAt) || (h.status === 'stopped' && !h.addedAt);
const COST = ['Free', 'Low cost', 'Moderate cost', 'High cost', 'Very high cost'];

/** What the user does about the work of these agents, the same in cards and side by side. */
function useTeamActions(chatId: string, team: Team) {
  const { notify } = useMilo();
  const { act } = team;
  const [shown, setShown] = useState<{ who: string; text: string } | null>(null);
  const [problem, setProblem] = useState('');
  return {
    problem,
    add: (h: TeamHelper, sort = false) =>
      void act(() => request('team.add', { chatId, helper: h.id, ...(sort ? { sort } : {}) }).then((v) => {
        const now = v.helpers.find((x) => x.id === h.id);
        if (now?.addedAt) notify(`${h.files.length} file${h.files.length === 1 ? '' : 's'} of ${h.who} added to the project.`);
        return v;
      })),
    changes: (h: TeamHelper) => {
      setProblem('');
      void request('team.diff', { chatId, helper: h.id }).then((text) => setShown({ who: h.who, text })).catch((e: Error) => setProblem(e.message));
    },
    stop: (h: TeamHelper) => void act(() => request('team.stop', { chatId, helper: h.id })),
    dismiss: (h: TeamHelper) => void act(() => request('team.dismiss', { chatId, helper: h.id })),
    tell: (h: TeamHelper, text: string) => act(() => request('team.tell', { chatId, helper: h.id, text })),
    dialog: shown && (
      <Dialog title={`Changes by ${shown.who}`} close={() => setShown(null)}>
        <pre className="team-diff">
          {shown.text.split('\n').map((line, i) => <span key={i} className={/^\+(?!\+\+)/.test(line) ? 'is-added' : /^-(?!--)/.test(line) ? 'is-removed' : /^(diff|@@)/.test(line) ? 'is-place' : undefined}>{line}{'\n'}</span>)}
        </pre>
      </Dialog>
    ),
  };
}
const roleOf = (h: TeamHelper) => (h.status === 'working' ? (h.mode === 'work' ? 'Working' : 'Answering') : h.status === 'done' ? 'Finished' : h.status === 'failed' ? 'Did not finish' : 'Stopped');
/** What stands between its changes and the project, or why there is nothing. Empty when all is well. */
const matterOf = (h: TeamHelper) =>
  h.conflicts.length ? `Nothing was added yet. The project changed on the same lines in ${h.conflicts.join(', ')}.`
  : h.status === 'failed' ? h.problem
  : h.status === 'stopped' ? h.problem || 'Stopped. Its work so far is kept.'
  : h.removed.length && !h.addedAt ? `It also removed ${h.removed.join(', ')}; Milo leaves that to you.` : '';

/** Those of the latest message, and whoever still has something to decide. Empty when nobody would stand beside another. */
export function sideBySide(view: TeamView): TeamHelper[] {
  const newest = view.helpers.filter((h) => h.round && h.round === view.helpers.at(-1)?.round);
  const all = view.helpers.filter((h) => newest.includes(h) || matters(h));
  return all.length > 1 ? all : [];
}

export function TeamBoard({ chatId, team, openChat }: { chatId: string; team: Team; openChat: (id: string) => void }) {
  const { view, error } = team;
  const { problem, add, changes, stop, dismiss, tell, dialog } = useTeamActions(chatId, team);
  const shownHelpers = view.helpers.filter(matters);
  const work = useWork(chatId);
  if (!shownHelpers.length && !work && !error && !problem) return null;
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
            const doing = busy ? live?.doing || 'Thinking' : (h.status === 'done' && !h.conflicts.length ? 'Done. Look at its changes, then add them to the project. ' : '') + matterOf(h);
            return (
              <AgentCard
                key={h.id} pill={busy} runtime={h.runtime} role={roleOf(h)}
                who={h.who} task={h.task} busy={busy} startedAt={h.startedAt} doing={doing} before={live?.before} files={h.files} contextPercent={live?.contextPercent}
                tags={[h.cost === null ? '' : COST[h.cost], h.mode === 'work' ? 'Own copy' : 'Reads only', h.refused.length ? `${h.refused.length} action${h.refused.length === 1 ? '' : 's'} not allowed` : ''].filter(Boolean)}
                guideLabel={busy ? 'Guide' : 'Next task'}
                guide={(text) => tell(h, text)}
              >
                {busy && <Button type="button" onClick={() => stop(h)}><Square size={12} aria-hidden="true" /> Stop</Button>}
                {!busy && h.files.length > 0 && !h.addedAt && (h.conflicts.length
                  ? <Button type="button" variant="primary" onClick={() => add(h, true)}>Let it bring both together</Button>
                  : <Button type="button" variant="primary" onClick={() => add(h)}><Check size={13} aria-hidden="true" /> Add to project</Button>)}
                {!busy && h.files.length > 0 && <Button type="button" onClick={() => changes(h)}><FileDiff size={13} aria-hidden="true" /> Changes</Button>}
                {busy && <Button type="button" aria-label={`Open the conversation of ${h.who}`} title="Open its conversation" onClick={() => openChat(h.id)}><MessageSquare size={13} aria-hidden="true" /></Button>}
                {!busy && <Button type="button" variant="ghost" onClick={() => dismiss(h)}>{h.files.length && !h.addedAt ? 'Discard' : 'Close'}</Button>}
              </AgentCard>
            );
          })}
        </section>
      )}
      {dialog}
    </>
  );
}

/** Between the agents side by side and the conversation. */
export function TeamSwitch({ team, split, set, main }: { team: TeamHelper[]; split: boolean; set: (split: boolean) => void; main: { who: string; asks: boolean } | null }) {
  const busy = team.filter((h) => h.status === 'working').length;
  return (
    <div className="team-switch">
      <div role="group" aria-label="What you see">
        <button type="button" aria-pressed={split} onClick={() => set(true)}><Columns2 size={15} aria-hidden="true" /> Side by side</button>
        <button type="button" aria-pressed={!split} onClick={() => set(false)}><MessagesSquare size={15} aria-hidden="true" /> Conversation</button>
      </div>
      <span role="status">{busy ? `${busy} of ${team.length} agents at work` : team.every((h) => h.status === 'done') ? `${team.length === 2 ? 'Both' : `All ${team.length}`} agents are done` : 'No agent is working'}</span>
      {split && main && <button type="button" className={main.asks ? 'is-asking' : undefined} onClick={() => set(false)}>{main.who} {main.asks ? 'waits for you' : 'works'} in the conversation</button>}
    </div>
  );
}

/** Every agent in a pane of its own: what it writes, what it changed, and a line to answer it. */
export function TeamSplit({ chatId, team, helpers, openChat }: { chatId: string; team: Team; helpers: TeamHelper[]; openChat: (id: string) => void }) {
  const actions = useTeamActions(chatId, team);
  return (
    <>
      {(team.error || actions.problem) && <p className="inline-error" role="alert">{team.error || actions.problem}</p>}
      <section className="team-split" aria-label="Agents side by side" data-count={helpers.length}>
        {helpers.map((h) => <TeamPane key={h.id} h={h} live={team.view.live.find((l) => l.id === h.id)} actions={actions} openChat={openChat} />)}
      </section>
      {actions.dialog}
    </>
  );
}

/** What is being written is followed to its end; a finished answer is read from its beginning. */
function PaneBody({ busy, who, children }: { busy: boolean; who: string; children: ReactNode }) {
  const label = { className: 'team-pane-body', role: 'log', 'aria-label': `Output of ${who}`, tabIndex: 0 };
  return busy ? <Followed {...label}>{children}</Followed> : <div {...label}>{children}</div>;
}
function Followed(props: HTMLAttributes<HTMLDivElement>) {
  const { ref } = useBottomAnchor<HTMLDivElement>();
  return <div ref={ref} {...props} />;
}

function TeamPane({ h, live, actions, openChat }: { h: TeamHelper; live?: TeamLive; actions: ReturnType<typeof useTeamActions>; openChat: (id: string) => void }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const busy = h.status === 'working';
  const words = busy ? live?.text || '' : h.text;
  const matter = busy ? '' : matterOf(h);
  const undecided = !busy && h.files.length > 0 && !h.addedAt;
  // One after another of the same kind is said once.
  const steps = busy ? [...(live?.before || [])].reverse().map((b) => plainly(b).words).filter((w, i, all) => w !== all[i - 1]) : [];
  async function send() {
    if (!text.trim() || sending) return;
    setSending(true);
    const sent = await actions.tell(h, text.trim());
    setSending(false);
    if (sent) setText('');
  }
  return (
    <article className={`team-pane${busy ? ' is-busy' : ''}`} aria-label={`${roleOf(h)}: ${h.who}`}>
      <header>
        <AgentLogo runtime={h.runtime} model={h.who} size={34} busy={busy} />
        <div>
          <strong title={h.who}>{h.who}</strong>
          <small>{roleOf(h)} · {since(h.startedAt, h.endedAt)}</small>
        </div>
        <IconButton label={`Open the conversation of ${h.who}`} title="Everything it did, step by step" onClick={() => openChat(h.id)}><MessageSquare size={15} /></IconButton>
        {busy && <IconButton label={`Stop ${h.who}`} title="Stop" onClick={() => actions.stop(h)}><Square size={13} /></IconButton>}
      </header>
      <p className="team-pane-task" title={h.task}>{h.task}</p>
      <PaneBody busy={busy} who={h.who}>
        {words && <Suspense fallback={<p className="cli-stream">{words}</p>}><Markdown content={words} /></Suspense>}
        {busy && (
          <ol className="team-pane-steps">
            {!words && steps.map((w, i) => <li key={`${w}${i}`}>{w}</li>)}
            <li className="is-now">{plainly(live?.doing || 'Thinking').words}</li>
          </ol>
        )}
        {matter && <p className="team-pane-matter">{matter}</p>}
        {h.refused.length > 0 && <details><summary>{h.refused.length} action{h.refused.length === 1 ? '' : 's'} not allowed</summary><ul>{h.refused.map((r, i) => <li key={i}>{r}</li>)}</ul></details>}
      </PaneBody>
      {!busy && h.files.length > 0 && (
        <footer>
          <span title={h.files.join('\n')}><FileText size={13} aria-hidden="true" /> {h.files.length === 1 ? h.files[0].split('/').at(-1) : `${h.files.length} files changed`}{h.addedAt ? ', in the project' : ''}</span>
          {undecided && <IconButton label={`Discard the changes of ${h.who}`} title="Discard" onClick={() => actions.dismiss(h)}><X size={14} /></IconButton>}
          <Button type="button" onClick={() => actions.changes(h)}><FileDiff size={13} aria-hidden="true" /> Changes</Button>
          {undecided && <Button type="button" variant="primary" onClick={() => actions.add(h, h.conflicts.length > 0)}>{h.conflicts.length ? 'Let it bring both together' : <><Check size={13} aria-hidden="true" /> Add to project</>}</Button>}
        </footer>
      )}
      <form onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input aria-label={`Tell ${h.who}`} value={text} onChange={(e) => setText(e.target.value)} placeholder={busy ? 'It stops, reads this and goes on…' : 'Its next task…'} />
        <button aria-label={`Send to ${h.who}`} title="Send" disabled={sending || !text.trim()}><ArrowUp size={15} aria-hidden="true" /></button>
      </form>
    </article>
  );
}
