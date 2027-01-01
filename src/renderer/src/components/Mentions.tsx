import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import { TEAM_RUNTIMES, TOKEN, callLabel, freeToken, isCalled, mentionAt, mentionsIn, teamLabel, type Mention, type TeamAgent, type TeamRuntime, type TeamTask } from '../../../shared/team';
import { request } from '../state';
import { AgentLogo } from './AgentLogo';
import { AnchoredPopover } from './AnchoredPopover';
import { askMilo } from './AskMilo';
import { ChatKindIcon } from './ChatKind';
import { ThinkingLevels } from './ModelFacts';
import { getFreeModels } from '../modelChoice';
import { modelKeys } from './SessionToolbar';
import { Button } from './ui';

/** The agents named in the message stand in the message box itself, whichever box is open. */
export const ComposerMentions = createContext<React.ReactNode>(null);
export const MentionsInComposer = () => useContext(ComposerMentions);

/** Which account, model and thinking level a named agent works with. */
type Pick = { route: TeamAgent['route']; model: string; effort: string };
type Picks = Record<string, Pick>;
const LAST = 'milo.mention.last';
const restsUntil = (at: string) => `At its limit until ${new Date(at).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`;
const COST = ['Free', 'Low cost', 'Moderate cost', 'High cost', 'Very high cost'];
/** "Claude" however it was written, "Codex 2" for a second one. */
export const nameOf = (m: Mention) => (m.runtime === 'opencode' ? callLabel.opencode : TOKEN[m.runtime].slice(1)) + (/-([2-9])$/.test(m.token) ? ` ${m.token.at(-1)}` : '');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const kept = (key: string): Picks => {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}') || {};
  } catch {
    return {};
  }
};
/** Agents are asked again after this long: accounts and models change. */
const FRESH_MS = 60_000;

/** What `pick` means now. A model that is not offered any more gives way to the usual one. */
function settle(agents: TeamAgent[], runtime: TeamRuntime, pick?: Pick) {
  const mine = agents.filter((a) => a.runtime === runtime);
  const ready = mine.filter((a) => a.ready);
  const agent = ready.find((a) => a.route === pick?.route) || ready[0];
  if (!agent) return { mine, agent: undefined, model: undefined, effort: '', reason: mine[0]?.reason || '' };
  const model = agent.models.find((m) => m.id === pick?.model) || agent.models.find((m) => m.id === agent.usual)!;
  return { mine, agent, model, effort: pick && model.id === pick.model && model.efforts.includes(pick.effort) ? pick.effort : '', reason: '' };
}

/**
 * Calling agents from the message box: "@" lists them, choosing one asks for its model, and what follows is its task.
 * It works on whichever message box is inside `scope`.
 */
export function useMentions({ chatId, mode, text, setText, scope, off }: { chatId: string; mode: 'chat' | 'work'; text: string; setText: (text: string) => void; scope: RefObject<HTMLDivElement | null>; off: boolean }) {
  const [agents, setAgents] = useState<TeamAgent[]>([]);
  const [asking, setAsking] = useState<TeamRuntime[]>([]);
  const asked = useRef(new Map<TeamRuntime, number>());
  const [picks, setPicks] = useState<Picks>(() => kept(`milo.mention/${chatId}`));
  const [list, setList] = useState<{ start: number; end: number; query: string } | null>(null);
  const [at, setAt] = useState(0);
  const [choosing, setChoosing] = useState<{ token: string; runtime: TeamRuntime } | null>(null);
  /** The "@" that the user closed the list for. */
  const dismissed = useRef(-1);
  const cursor = useRef<number | null>(null);
  const mentions = off ? [] : mentionsIn(text);
  const names = mentions.map((m) => m.runtime).join();
  const box = useCallback(() => scope.current?.querySelector<HTMLTextAreaElement>(':is(.agent-configuration, .agent-composer) textarea') || null, [scope]);

  const ask = useCallback((wanted: TeamRuntime[]) => {
    const due = wanted.filter((r) => Date.now() - (asked.current.get(r) ?? 0) > FRESH_MS);
    if (!due.length) return;
    for (const r of due) asked.current.set(r, Date.now());
    setAsking((now) => [...new Set([...now, ...due])]);
    void Promise.all(due.map(async (runtime) => {
      const found = await request('team.agents', { chatId, runtimes: [runtime] }).catch((e: Error): TeamAgent[] => [
        { runtime, route: 'subscription', name: teamLabel[runtime], account: '', ready: false, reason: e.message, models: [], usual: '' },
      ]);
      // Whoever could not start is asked again the next time.
      if (!found.some((a) => a.ready)) asked.current.delete(runtime);
      setAgents((now) => [...now.filter((a) => a.runtime !== runtime), ...found]);
      setAsking((now) => now.filter((r) => r !== runtime));
    }));
  }, [chatId]);
  // Cursor is there in Chat mode only.
  useEffect(() => {
    asked.current.clear();
    setAgents([]);
  }, [mode, chatId]);
  // OpenCode tries its free models first, which takes up to a minute: only when it is really called.
  const open = Boolean(list);
  useEffect(() => {
    if (open) ask(['codex', 'claude-code', 'cursor']);
    if (names) ask([...new Set(names.split(',') as TeamRuntime[])]);
  }, [open, names, ask, mode]);

  const rows = list ? TEAM_RUNTIMES.filter((r) => isCalled(r, list.query)).filter((r) => r !== 'cursor' || mode === 'chat') : [];
  /** “@Milo” is no agent: he says how to get something done with Milo. */
  const milo = Boolean(list && 'milo'.startsWith(list.query.toLowerCase()));
  const count = rows.length + (milo ? 1 : 0);
  const askHim = (from: number, to: number) => {
    const words = `${text.slice(0, from)}${text.slice(to)}`.replace(/\s+/g, ' ').trim();
    dismissed.current = from;
    setList(null);
    askMilo(words);
  };
  const chosen = (token: string, runtime: TeamRuntime) => settle(agents, runtime, picks[token.toLowerCase()] || kept(LAST)[runtime]);

  const change = (next: string, to: number) => {
    cursor.current = to;
    setText(next);
  };
  // The cursor is put where it belongs once the new text is in the box.
  useLayoutEffect(() => {
    const node = box();
    if (cursor.current === null || !node) return;
    node.focus({ preventScroll: true });
    node.setSelectionRange(cursor.current, cursor.current);
    cursor.current = null;
  }, [text]);

  const look = (node: HTMLTextAreaElement) => {
    if (off) return;
    const found = document.activeElement === node && node.selectionStart === node.selectionEnd ? mentionAt(node.value, node.selectionStart) : null;
    if (!found) dismissed.current = -1;
    if (!found || found.start === dismissed.current) return setList(null);
    setList((now) => {
      if (now?.start !== found.start || now.query !== found.query) setAt(0);
      return { ...found, end: node.selectionStart };
    });
  };
  const pick = (runtime: TeamRuntime) => {
    if (!list) return;
    const rest = text.slice(list.end);
    const token = freeToken(text.slice(0, list.start) + rest, runtime);
    const before = `${text.slice(0, list.start)}${token} `;
    setList(null);
    setChoosing({ token, runtime });
    change(before + rest.replace(/^ /, ''), before.length);
  };
  const choose = (next: Partial<Pick>) => {
    if (!choosing) return;
    const now = chosen(choosing.token, choosing.runtime);
    if (!now.agent || !now.model) return;
    const one: Pick = { route: now.agent.route, model: now.model.id, effort: now.effort, ...next };
    setPicks((all) => {
      const changed = { ...all, [choosing.token.toLowerCase()]: one };
      localStorage.setItem(`milo.mention/${chatId}`, JSON.stringify(changed));
      return changed;
    });
    localStorage.setItem(LAST, JSON.stringify({ ...kept(LAST), [choosing.runtime]: one }));
  };
  const remove = (m: Mention) => {
    const i = text.search(new RegExp(`${m.token}(?![\\w-])`));
    if (i >= 0) change(text.slice(0, i) + text.slice(i + m.token.length).replace(/^[\s,:]+/, ''), i);
  };

  return {
    mentions,
    /** Null while someone has nothing to do yet. */
    tasks: mentions.length && mentions.every((m) => m.text)
      ? mentions.map((m): TeamTask => {
          const { agent, model, effort } = chosen(m.token, m.runtime);
          return { runtime: m.runtime, text: m.text, ...(agent && model ? { route: agent.route, model: model.id, effort: effort || null } : {}) };
        })
      : null,
    /** The message was sent: the next one starts afresh, with the models used last. */
    sent() {
      setPicks({});
      localStorage.removeItem(`milo.mention/${chatId}`);
    },
    /** Puts an "@" where the cursor is, for the button. */
    call() {
      const node = box();
      const to = node && document.activeElement === node ? node.selectionStart : text.length;
      const add = to && !/[\s(]/.test(text[to - 1]) ? ' @' : '@';
      dismissed.current = -1;
      setAt(0);
      setList({ start: to + add.length - 1, end: to + add.length, query: '' });
      change(text.slice(0, to) + add + text.slice(to), to + add.length);
    },
    handlers: {
      onInput(e: React.FormEvent) {
        const node = e.target as HTMLElement;
        if (off || !(node instanceof HTMLTextAreaElement) || node !== box()) return;
        const typed = (e.nativeEvent as InputEvent).data;
        // After the box itself has taken the change: a new drawing in between would put its old text back.
        queueMicrotask(() => {
          look(node);
          // "@codex " written by hand asks for the model too. Whoever just goes on writing is not held up.
          if (typed !== ' ') return;
          const m = mentionsIn(node.value.slice(0, node.selectionStart)).at(-1);
          if (m && node.value.slice(0, node.selectionStart).endsWith(`${m.token} `)) setChoosing({ token: m.token, runtime: m.runtime });
        });
      },
      onSelect(e: React.SyntheticEvent) {
        const node = e.target;
        // The cursor moves before the box hears of the new letter.
        if (node instanceof HTMLTextAreaElement && node === box()) setTimeout(() => look(node));
      },
    },
    /** True when the key belonged to the list. */
    key(e: KeyboardEvent): boolean {
      if (!list || !count || e.nativeEvent.isComposing) return false;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') setAt((at + (e.key === 'ArrowDown' ? 1 : count - 1)) % count);
      else if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') (milo && at >= rows.length ? askHim(list.start, list.end) : pick(rows[at] || rows[0]));
      else if (e.key === 'Escape') {
        dismissed.current = list.start;
        setList(null);
      } else return false;
      return true;
    },
    popups: (
      <>
        {list && count > 0 && box() && (
          <AnchoredPopover anchor={box()!} close={() => setList(null)} label="Call an agent" width={340} align="start" takesFocus={false} className="mention-list">
            <div role="listbox" aria-label="Agents">
              {rows.map((r, i) => {
                const { mine, agent, model, effort, reason } = settle(agents, r, kept(LAST)[r]);
                return (
                  <button key={r} type="button" role="option" aria-selected={i === at} onMouseDown={(e) => e.preventDefault()} onMouseMove={() => i !== at && setAt(i)} onClick={() => pick(r)}>
                    <AgentLogo runtime={r} size={32} />
                    <span>
                      <strong>{callLabel[r]}</strong>
                      <small>{agent?.full ? restsUntil(agent.full) : agent ? [model!.name, effort && cap(effort)].filter(Boolean).join(' · ') : reason || (r === 'opencode' ? 'NVIDIA, Google and more. No plan needed' : mine.length ? '' : 'Looking for its models…')}</small>
                    </span>
                  </button>
                );
              })}
              {milo && (
                <button type="button" role="option" aria-selected={at >= rows.length} onMouseDown={(e) => e.preventDefault()} onMouseMove={() => at !== rows.length && setAt(rows.length)} onClick={() => askHim(list.start, list.end)}>
                  <ChatKindIcon kind="milo" size={32} />
                  <span><strong>Milo</strong><small>Says how to get something done with Milo</small></span>
                </button>
              )}
            </div>
          </AnchoredPopover>
        )}
        {choosing && !list && box() && mentions.some((m) => m.token.toLowerCase() === choosing.token.toLowerCase()) && (
          <Chooser
            key={choosing.token} anchor={box()!} runtime={choosing.runtime} asking={asking.includes(choosing.runtime)} {...chosen(choosing.token, choosing.runtime)} choose={choose}
            close={(back) => {
              setChoosing(null);
              if (back) box()?.focus({ preventScroll: true });
            }}
          />
        )}
      </>
    ),
    /** One chip for each named agent, with its model. */
    chips: mentions.length > 0 && (
      <div className="mention-chips" role="group" aria-label="Agents called">
        {mentions.map((m, i) => {
          const { agent, model, effort, reason } = chosen(m.token, m.runtime);
          const what = agent ? [agent.account && agents.filter((a) => a.runtime === m.runtime).length > 1 ? agent.account : '', model!.name, effort && cap(effort)].filter(Boolean).join(' · ') : reason || 'Looking for its models…';
          return (
            <span className={`mention-chip${reason ? ' is-away' : ''}`} key={`${m.token}${i}`}>
              <button type="button" aria-label={`${nameOf(m)}: ${what}. Change`} title={reason || 'Change account, model and thinking'} onClick={() => setChoosing({ token: m.token, runtime: m.runtime })}>
                <AgentLogo runtime={m.runtime} size={24} />
                <strong>{nameOf(m)}</strong>
                <small>{what}</small>
                <ChevronDown size={14} aria-hidden="true" />
              </button>
              <button type="button" aria-label={`Leave ${nameOf(m)} out`} title="Leave it out" onClick={() => remove(m)}><X size={13} aria-hidden="true" /></button>
            </span>
          );
        })}
      </div>
    ),
  };
}

/** Which account, model and thinking level. It stands over the message box until the user goes on writing. */
function Chooser({ anchor, runtime, asking, mine, agent, model, effort, reason, choose, close }: { anchor: HTMLElement; runtime: TeamRuntime; asking: boolean; choose: (next: Partial<Pick>) => void; close: (back: boolean) => void } & ReturnType<typeof settle>) {
  const models = useRef<HTMLDivElement>(null);
  const ready = mine.filter((a) => a.ready);
  useEffect(() => {
    if (agent) models.current?.querySelector<HTMLElement>('[aria-selected=true]')?.focus({ preventScroll: false });
  }, [agent?.route]);
  const sorted = agent ? [...agent.models].sort((a, b) => (a.cost ?? 0) - (b.cost ?? 0)) : [];
  return (
    <AnchoredPopover anchor={anchor} close={(why) => close(why === 'escape')} label={`Model of ${callLabel[runtime]}`} width={400} align="start" className="mention-chooser">
      <div
        className="quick-picker"
        onKeyDown={(e) => {
          const on = document.activeElement as HTMLElement;
          if (e.key === 'Enter') {
            e.preventDefault();
            if (on.matches('[role=option], .mention-accounts button')) on.click();
            close(true);
          } else if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
            const row = on.closest('[role=listbox], .mention-accounts');
            const all = [...(row?.querySelectorAll<HTMLElement>('button:not(:disabled)') || [])];
            if (!all.length) return;
            e.preventDefault();
            all[(all.indexOf(on) + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length].focus();
          } else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
            // Whoever writes on means the message: this letter goes there too.
            close(true);
          }
        }}
      >
        <header><AgentLogo runtime={runtime} size={30} /><strong>{callLabel[runtime]}</strong></header>
        {agent && ready.length > 1 && (
          <div className="mention-accounts" role="group" aria-label="Account">
            {ready.map((a) => <button key={a.route} type="button" aria-pressed={a.route === agent.route} onClick={() => choose({ route: a.route })}>{a.account}</button>)}
          </div>
        )}
        {agent?.full && <p role="status">{restsUntil(agent.full)}. Better call another one.</p>}
        {agent ? (
          <div className="mention-models" role="listbox" aria-label="Model" ref={models} onKeyDown={modelKeys}>
            {sorted.map((m) => (
              <button key={m.id} type="button" role="option" aria-selected={m.id === model!.id} data-first={m.id === model!.id || undefined} onClick={() => choose({ model: m.id, effort: m.efforts.includes(effort) ? effort : '' })}>
                <span>{m.name}</span>
                {m.service ? <small>{m.service}</small> : m.cost !== null && <small>{COST[m.cost]}</small>}
              </button>
            ))}
          </div>
        ) : (
          <p role="status">{asking ? (runtime === 'opencode' ? 'Looking for the free models. You can write the task meanwhile.' : 'Looking for its models…') : reason}</p>
        )}
        {runtime === 'opencode' && !agent && !asking && <button type="button" className="step-more" onClick={() => { close(false); getFreeModels(runtime); }}><Plus size={15} aria-hidden="true" /> Connect free models</button>}
        {model && model.efforts.length > 0 && <ThinkingLevels levels={[{ id: '', name: 'Default' }, ...model.efforts.map((e) => ({ id: e, name: cap(e) }))]} value={effort} disabled={false} choose={(id) => choose({ effort: id })} />}
        <footer><Button type="button" variant="primary" onClick={() => close(true)}>Write its task</Button></footer>
      </div>
    </AnchoredPopover>
  );
}
