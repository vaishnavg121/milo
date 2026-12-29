import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, FileDiff, MessageSquare, Square, X } from 'lucide-react';
import type { TeamHelper, TeamView } from '../../../shared/team';
import { request, useMilo } from '../state';
import { useWork } from '../work';
import { AgentCard, since } from './AgentCard';
import { Button, Dialog } from './ui';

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
export function useTeamActions(chatId: string, team: Team) {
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
export const roleOf = (h: TeamHelper) => (h.status === 'working' ? (h.mode === 'work' ? 'Working' : 'Answering') : h.status === 'done' ? (h.mode === 'work' && h.refused.length && !h.files.length ? 'Finished, but changed nothing' : 'Finished') : h.status === 'failed' ? 'Did not finish' : 'Stopped');
/** What stands between its changes and the project, or why there is nothing. Empty when all is well. */
export const matterOf = (h: TeamHelper) =>
  h.conflicts.length ? `Nothing was added yet. The project changed on the same lines in ${h.conflicts.join(', ')}.`
  : h.status === 'failed' ? h.problem
  : h.status === 'stopped' ? h.problem || 'Stopped. Its work so far is kept.'
  : h.removed.length && !h.addedAt ? `It also removed ${h.removed.join(', ')}; Milo leaves that to you.` : '';

/** So many stand beside each other when they were called one after another. */
const BESIDE = 4;
/**
 * Those of the latest message, and whoever still has something to decide. Were they called one after another, the latest
 * four can stand beside each other as well. Empty when nobody would stand beside another.
 */
export function sideBySide(view: TeamView): TeamHelper[] {
  const { helpers } = view;
  const now = helpers.filter((h) => (h.round && h.round === helpers.at(-1)?.round) || matters(h));
  if (now.length > 1) return now;
  const all = new Set([...now, ...helpers.slice(-BESIDE)]);
  return all.size > 1 ? helpers.filter((h) => all.has(h)) : [];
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
