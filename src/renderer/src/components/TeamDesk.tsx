import { shortWho } from '../../../shared/modelNames';
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type PointerEvent, type ReactNode } from 'react';
import { ArrowLeftRight, ArrowUp, Check, Columns2, FileDiff, FileText, LayoutGrid, Maximize2, MessageSquare, MessagesSquare, Minimize2, Minus, PanelLeft, Rows2, Square, X } from 'lucide-react';
import type { TeamHelper, TeamLive } from '../../../shared/team';
import { plainly } from '../../../shared/doing';
import { GAP, LEAST, arrange, bringBack, hasRoom, moveDivider, onDesk, putAside, readDesk, shapeOf, shapesFor, shareKey, sharesOf, swap, type Axis, type Cell, type Desk, type Shape } from '../desk';
import { AgentLogo } from './AgentLogo';
import { LiveTaskList } from './AgentEventView';
import { since } from './AgentCard';
import { useBottomAnchor } from './ConversationFrame';
import { MoreMenu } from './MoreMenu';
import { ResizeHandle } from './ResizeHandle';
import { matterOf, roleOf, useTeamActions, type Team } from './TeamStrip';
import { Button, IconButton } from './ui';
const Markdown = lazy(() => import('./Markdown').then((m) => ({ default: m.Markdown })));

const SHAPES: Record<Shape, { name: string; icon: ReactNode }> = {
  columns: { name: 'Next to each other', icon: <Columns2 size={15} aria-hidden="true" /> },
  grid: { name: 'In a grid', icon: <LayoutGrid size={15} aria-hidden="true" /> },
  main: { name: 'One large, the others beside it', icon: <PanelLeft size={15} aria-hidden="true" /> },
  rows: { name: 'Below each other', icon: <Rows2 size={15} aria-hidden="true" /> },
};
const keyOf = (chatId: string) => `milo.desk/${chatId}`;

/** How the user has arranged the agents of this conversation. It outlives a look at another page. */
export function useDesk(chatId: string, helpers: TeamHelper[]) {
  const [kept, setKept] = useState(() => ({ chatId, desk: readDesk(localStorage.getItem(keyOf(chatId))) }));
  const [width, setWidth] = useState(0);
  const area = useRef<HTMLElement>(null);
  if (kept.chatId !== chatId) setKept({ chatId, desk: readDesk(localStorage.getItem(keyOf(chatId))) });
  const { desk } = kept;
  const ids = helpers.map((h) => h.id);
  /** Where every pane was, to let it glide to its new place. */
  const from = useRef<Map<string, DOMRect> | null>(null);
  const change = (next: Desk, glide = true) => {
    if (glide) from.current = new Map([...(area.current?.querySelectorAll<HTMLElement>('.team-pane') || [])].map((p) => [p.dataset.id!, p.getBoundingClientRect()]));
    setKept({ chatId, desk: next });
    localStorage.setItem(keyOf(chatId), JSON.stringify(next));
  };
  useLayoutEffect(() => {
    const were = from.current;
    from.current = null;
    if (!were || document.documentElement.dataset.reducedMotion === 'true') return;
    for (const pane of area.current?.querySelectorAll<HTMLElement>('.team-pane') || []) {
      const was = were.get(pane.dataset.id!);
      const is = pane.getBoundingClientRect();
      if (!was?.width || !is.width || (Math.abs(was.left - is.left) < 2 && Math.abs(was.top - is.top) < 2)) continue;
      pane.animate([{ translate: `${was.left - is.left}px ${was.top - is.top}px` }, { translate: '0 0' }], { duration: 280, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    }
  }, [desk]);
  const now = onDesk(desk, ids);
  const count = now.shown.length;
  return {
    ...now,
    desk,
    width,
    setWidth,
    area,
    shape: shapeOf(desk, count, width || Infinity),
    setShape: (shape: Shape) => change({ ...desk, shape }),
    zoomTo: (zoom: string | null) => change({ ...desk, zoom }),
    swap: (a: string, b: string) => change(swap(desk, ids, a, b)),
    putAside: (id: string) => change(putAside(desk, ids, id)),
    bringBack: (id: string) => change(bringBack(desk, ids, id)),
    share: (key: string, shares: number[]) => change({ ...desk, shares: { ...desk.shares, [key]: shares } }, false),
  };
}
type DeskView = ReturnType<typeof useDesk>;

/** Between the agents side by side and the conversation, and how the agents stand. */
export function TeamSwitch({ team, desk, split, set, main }: { team: TeamHelper[]; desk: DeskView; split: boolean; set: (split: boolean) => void; main: { who: string; asks: boolean } | null }) {
  const busy = team.filter((h) => h.status === 'working').length;
  const count = desk.shown.length;
  return (
    <div className="team-switch">
      <div role="group" aria-label="What you see">
        <button type="button" aria-pressed={split} onClick={() => set(true)}><Columns2 size={15} aria-hidden="true" /> Side by side</button>
        <button type="button" aria-pressed={!split} onClick={() => set(false)}><MessagesSquare size={15} aria-hidden="true" /> Conversation</button>
      </div>
      <span role="status">{busy ? `${busy} of ${team.length} agents at work` : team.every((h) => h.status === 'done') ? `${team.length === 2 ? 'Both' : `All ${team.length}`} agents are done` : 'No agent is working'}</span>
      {split && main && <button type="button" className={main.asks ? 'is-asking' : undefined} onClick={() => set(false)}>{main.who} {main.asks ? 'waits for you' : 'works'} in the conversation</button>}
      {split && !desk.zoom && count > 1 && (
        <div role="group" aria-label="Arrange the agents" className="team-shapes">
          {shapesFor(count).map((shape) => {
            const room = hasRoom(shape, count, desk.width || Infinity);
            const { name, icon } = SHAPES[shape];
            return <button key={shape} type="button" aria-label={name} title={room ? name : `${name}: needs a wider window`} aria-pressed={desk.shape === shape} disabled={!room} onClick={() => desk.setShape(shape)}>{icon}</button>;
          })}
        </div>
      )}
    </div>
  );
}

type Drag = { id: string; x: number; y: number; over: string | null; /** Nothing is scrolled out of sight, so it may leave the desk while it is dragged. */ free: boolean };

/** Every agent in a pane of its own that can fill the desk, change places, be made larger or be put aside. */
export function TeamSplit({ chatId, team, helpers, desk, openChat }: { chatId: string; team: Team; helpers: TeamHelper[]; desk: DeskView; openChat: (id: string) => void }) {
  const actions = useTeamActions(chatId, team);
  const { area, shown, aside, zoom, shape, setWidth } = desk;
  const [drag, setDrag] = useState<Drag | null>(null);
  const count = shown.length;
  const { cells, dividers } = arrange(shape, count);
  const shares = { columns: sharesOf(desk.desk, shape, count, 'columns'), rows: sharesOf(desk.desk, shape, count, 'rows') };
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const look = () => {
      const { paddingLeft, paddingRight } = getComputedStyle(el);
      setWidth(el.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight));
    };
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const tracks = (axis: Axis) => shares[axis].map((n) => `minmax(${axis === 'columns' ? `min(100%, ${LEAST.columns}px)` : `${LEAST.rows}px`}, ${n}fr)`).join(' ');
  /** The tracks as they are drawn, in pixels. */
  const drawn = (axis: Axis) => getComputedStyle(area.current!)[axis === 'columns' ? 'gridTemplateColumns' : 'gridTemplateRows'].split(' ').map(parseFloat);
  /** How much of the two tracks beside a divider would be before the pointer, in percent. */
  const measure = (axis: Axis, at: number) => (client: number) => {
    const el = area.current!;
    const box = el.getBoundingClientRect();
    const css = getComputedStyle(el);
    const start = axis === 'columns' ? box.left + parseFloat(css.paddingLeft) - el.scrollLeft : box.top + parseFloat(css.paddingTop) - el.scrollTop;
    const sizes = drawn(axis);
    const before = sizes.slice(0, at).reduce((a, b) => a + b + GAP, 0);
    return ((client - GAP / 2 - start - before) / (sizes[at] + sizes[at + 1])) * 100;
  };
  const byId = new Map(helpers.map((h) => [h.id, h]));
  const whoOf = (id: string) => byId.get(id)?.who || '';
  const tab = (id: string, on: boolean, action: () => void) => {
    const h = byId.get(id)!;
    return (
      <button key={id} type="button" aria-pressed={on} title={h.task} className={h.status === 'failed' || h.conflicts.length ? 'is-asking' : undefined} onClick={action}>
        <AgentLogo runtime={h.runtime} model={h.who} size={22} busy={h.status === 'working'} />
        <strong>{shortWho(h.runtime, h.who)}</strong>
        <small>{roleOf(h)}</small>
      </button>
    );
  };
  return (
    <>
      {(team.error || actions.problem) && <p className="inline-error" role="alert">{team.error || actions.problem}</p>}
      {zoom ? (
        <div className="team-tabs" role="group" aria-label="Agents">
          {desk.all.map((id) => tab(id, id === zoom, () => desk.zoomTo(id)))}
          <Button type="button" onClick={() => desk.zoomTo(null)}><Minimize2 size={14} aria-hidden="true" /> Show all</Button>
        </div>
      ) : aside.length > 0 && (
        <div className="team-tabs" role="group" aria-label="Put aside">
          <span>Put aside</span>
          {aside.map((id) => tab(id, false, () => desk.bringBack(id)))}
        </div>
      )}
      <section
        ref={area}
        className={`team-split${zoom ? ' is-zoomed' : ''}${drag ? ' is-moving' : ''}${drag?.free ? ' is-free' : ''}`}
        aria-label="Agents side by side"
        style={zoom ? undefined : { gridTemplateColumns: tracks('columns'), gridTemplateRows: tracks('rows') }}
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || e.defaultPrevented || !zoom) return;
          e.preventDefault();
          desk.zoomTo(null);
        }}
      >
        {/* Read and reached with the keyboard in the order in which they stand. */}
        {desk.all.map((id) => {
          const at = shown.indexOf(id);
          return (
            <TeamPane
              key={id}
              h={byId.get(id)!}
              live={team.view.live.find((l) => l.id === id)}
              actions={actions}
              openChat={openChat}
              desk={desk}
              whoOf={whoOf}
              cell={zoom || at < 0 ? undefined : cells[at]}
              hidden={zoom ? id !== zoom : at < 0}
              drag={drag}
              setDrag={setDrag}
            />
          );
        })}
        {!zoom && dividers.map(({ axis, at, column, row }) => (
          <div key={`${axis}${at}`} className={`team-divider is-${axis}`} style={{ gridColumn: column, gridRow: row }}>
            <ResizeHandle
              axis={axis === 'columns' ? 'x' : 'y'}
              label={axis === 'columns' ? 'Share the width' : 'Share the height'}
              value={(shares[axis][at] / (shares[axis][at] + shares[axis][at + 1])) * 100}
              min={5}
              max={95}
              measure={measure(axis, at)}
              change={(percent) => desk.share(shareKey(shape, count, axis), moveDivider(drawn(axis), at, percent, LEAST[axis]))}
              commit={() => {}}
            />
          </div>
        ))}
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

/** So far the pointer may slip in a click. */
const SLIP = 6;

function TeamPane({ h, live, actions, openChat, desk, whoOf, cell, hidden, drag, setDrag }: {
  h: TeamHelper;
  live?: TeamLive;
  actions: ReturnType<typeof useTeamActions>;
  openChat: (id: string) => void;
  desk: DeskView;
  whoOf: (id: string) => string;
  cell?: Cell;
  hidden: boolean;
  drag: Drag | null;
  setDrag: (d: Drag | null) => void;
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const grip = useRef<{ x: number; y: number; free: boolean } | null>(null);
  const busy = h.status === 'working';
  const words = busy ? live?.text || '' : h.text;
  const matter = busy ? '' : matterOf(h);
  const undecided = !busy && h.files.length > 0 && !h.addedAt;
  const zoomed = desk.zoom === h.id;
  const movable = !desk.zoom && desk.shown.length > 1;
  const mine = drag?.id === h.id ? drag : null;
  // One after another of the same kind is said once.
  const steps = busy ? [...(live?.before || [])].reverse().map((b) => plainly(b).words).filter((w, i, all) => w !== all[i - 1]) : [];
  async function send() {
    if (!text.trim() || sending) return;
    setSending(true);
    const sent = await actions.tell(h, text.trim());
    setSending(false);
    if (sent) setText('');
  }
  const letGo = useCallback(() => {
    grip.current = null;
    setDrag(null);
  }, [setDrag]);
  // Escape puts it back where it was.
  useEffect(() => {
    if (!mine) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      letGo();
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [Boolean(mine), letGo]);
  const move = (e: PointerEvent<HTMLElement>) => {
    const start = grip.current;
    if (!start) return;
    const [x, y] = [e.clientX - start.x, e.clientY - start.y];
    if (!mine && Math.hypot(x, y) < SLIP) return;
    const others = [...desk.area.current!.querySelectorAll<HTMLElement>('.team-pane:not([hidden])')].filter((p) => p.dataset.id !== h.id);
    const over = others.find((p) => {
      const b = p.getBoundingClientRect();
      return e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom;
    });
    setDrag({ id: h.id, x, y, over: over?.dataset.id || null, free: start.free });
  };
  return (
    <article
      data-id={h.id}
      hidden={hidden}
      className={`team-pane${busy ? ' is-busy' : ''}${mine ? ' is-dragged' : ''}${drag?.over === h.id ? ' is-target' : ''}`}
      style={{ gridColumn: cell?.column, gridRow: cell?.row, translate: mine ? `${mine.x}px ${mine.y}px` : undefined }}
      aria-label={`${roleOf(h)}: ${h.who}`}
    >
      <header
        className={movable ? 'is-movable' : undefined}
        onDoubleClick={(e) => {
          if (!(e.target as HTMLElement).closest('button, [role="menu"]')) desk.zoomTo(zoomed ? null : h.id);
        }}
        onPointerDown={(e) => {
          if (!movable || e.button !== 0 || (e.target as HTMLElement).closest('button, [role="menu"]')) return;
          const room = desk.area.current!;
          grip.current = { x: e.clientX, y: e.clientY, free: room.scrollHeight <= room.clientHeight + 1 };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={move}
        onPointerUp={() => {
          if (mine?.over) desk.swap(h.id, mine.over);
          letGo();
        }}
        onPointerCancel={letGo}
      >
        <AgentLogo runtime={h.runtime} model={h.who} size={34} busy={busy} />
        <div>
          <strong title={h.who}>{shortWho(h.runtime, h.who)}</strong>
          <small>{roleOf(h)} · {since(h.startedAt, h.endedAt)}</small>
        </div>
        {busy && <IconButton label={`Stop ${h.who}`} title="Stop" onClick={() => actions.stop(h)}><Square size={13} /></IconButton>}
        <IconButton label={zoomed ? 'Show all agents' : `Zoom in on ${h.who}`} title={zoomed ? 'Show all agents' : 'Zoom in'} onClick={() => desk.zoomTo(zoomed ? null : h.id)}>{zoomed ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</IconButton>
        <MoreMenu
          above
          label={`More for ${h.who}`}
          items={[
            { label: 'Everything it did', icon: <MessageSquare size={15} aria-hidden="true" />, action: () => openChat(h.id) },
            ...(movable ? [
              ...desk.shown.filter((id) => id !== h.id).map((id) => ({ label: `Swap with ${whoOf(id)}`, icon: <ArrowLeftRight size={15} aria-hidden="true" />, action: () => desk.swap(h.id, id) })),
              { label: 'Put aside', icon: <Minus size={15} aria-hidden="true" />, action: () => desk.putAside(h.id) },
            ] : []),
          ]}
        />
      </header>
      <p className="team-pane-task" title={h.task}>{h.task}</p>
      <PaneBody busy={busy} who={h.who}>
        {busy && live?.tasks && live.tasks.length >= 2 ? (
          <LiveTaskList
            compact
            view={{
              source: live.taskSource || 'plan',
              steps: live.tasks,
              live: true,
              startedAt: live.taskStartedAt ?? Date.parse(h.startedAt),
            }}
          />
        ) : busy ? (
          <ol className="team-pane-steps">
            {!words && steps.map((w, i) => <li key={`${w}${i}`}>{w}</li>)}
            <li className="is-now">{plainly(live?.doing || 'Thinking').words}</li>
          </ol>
        ) : null}
        {words && <Suspense fallback={<p className="cli-stream">{words}</p>}><Markdown content={words} /></Suspense>}
        {matter && <p className="team-pane-matter">{matter}</p>}
        {h.refused.length > 0 && <details><summary>{h.refused.length} action{h.refused.length === 1 ? '' : 's'} not allowed</summary><ul>{h.refused.map((r, i) => <li key={i}>{r}</li>)}</ul></details>}
      </PaneBody>
      {!busy && h.files.length > 0 && (
        <footer>
          <span title={h.files.join('\n')}><FileText size={13} aria-hidden="true" /> {h.files.length === 1 ? h.files[0].split('/').at(-1) : `${h.files.length} files changed`}{h.addedAt ? ', in the project' : ''}</span>
          {undecided && <IconButton label={`Discard the changes of ${h.who}`} title="Discard" onClick={() => actions.dismiss(h)}><X size={14} /></IconButton>}
          <Button type="button" title={h.files.join('\n')} onClick={() => actions.changes(h)}><FileDiff size={13} aria-hidden="true" /> Changes</Button>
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
