import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, Folder, Gauge, Github, LayoutGrid, Maximize2, Minimize2, Move, Plus, Users, X } from 'lucide-react';
import type { Operation, Operations } from '../../../shared/contracts';
import { moved, streak, WIDGETS, type GitHubDay, type GitHubGraph, type HomeWidget, type WidgetKind } from '../../../shared/home';
import { runtimeLabel, type CliRateLimit } from '../../../shared/runtimes';
import { date, request, useMilo, type Route } from '../state';
import { onPhone } from '../device';
import { AgentLogo } from './AgentLogo';
import { AnchoredPopover } from './AnchoredPopover';
import { AskMiloButton } from './AskMilo';
import { ChatKindIcon } from './ChatKind';
import { GitHubSignIn, useGitHubAccount } from './GitHubSignIn';
import { TourOffer } from '../tour/start';
import { Button, Dialog, IconButton } from './ui';

export const ABOUT: Record<WidgetKind, { name: string; about: string; icon: ReactNode; body: () => ReactNode }> = {
  github: { name: 'GitHub', about: 'Your contributions, day by day', icon: <Github size={17} aria-hidden="true" />, body: () => <Contributions /> },
  projects: { name: 'Projects', about: 'The ones you used last', icon: <Folder size={17} aria-hidden="true" />, body: () => <Projects /> },
  usage: { name: 'Plan usage', about: 'What is used and left of your plans', icon: <Gauge size={17} aria-hidden="true" />, body: () => <PlanUsage /> },
  agents: { name: 'Agents at work', about: 'Who works right now, and who waits for you', icon: <Users size={17} aria-hidden="true" />, body: () => <Agents /> },
};
const go = (route: Route) => window.dispatchEvent(new CustomEvent('milo:go', { detail: route }));
const calm = () => document.documentElement.dataset.reducedMotion === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The last answers, so that a new conversation shows them at once while Milo asks again. */
const kept = new Map<Operation, unknown>();
/** Asks now and then every `every` ms while the window is in sight. */
function useFresh<K extends 'home.agents' | 'home.usage' | 'github.graph'>(operation: K, every: number, on = true) {
  const [value, setValue] = useState((kept.get(operation) as Operations[K]['output'] | undefined) ?? null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!on) return;
    let live = true;
    const read = () => {
      if (document.visibilityState !== 'visible') return;
      void request(operation, (operation === 'github.graph' ? {} : undefined) as Operations[K]['input']).then(
        (next) => {
          kept.set(operation, next);
          if (live) (setValue(next), setError(''));
        },
        (e: Error) => live && setError(e.message),
      );
    };
    read();
    const t = setInterval(read, every);
    document.addEventListener('visibilitychange', read);
    return () => {
      live = false;
      clearInterval(t);
      document.removeEventListener('visibilitychange', read);
    };
  }, [operation, every, on]);
  return { value, error };
}

/** What the user put on Milo's home. Until then only a small button, so that the page stays clean. */
export function HomeWidgets() {
  const { data, refresh, notify } = useMilo();
  const [own, setOwn] = useState<HomeWidget[] | null>(null);
  const [arranging, setArranging] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [dragged, setDragged] = useState<WidgetKind | null>(null);
  const dropped = useRef(false);
  const settled = useRef(0);
  const saves = useRef(0);
  const add = useRef<HTMLButtonElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const widgets = own ?? data.preferences.homeWidgets ?? [];
  const order = widgets.map((w) => `${w.kind}${w.wide}`).join();
  const save = async (next: HomeWidget[]) => {
    const mine = ++saves.current;
    setOwn(next);
    try {
      await request('preferences.update', { homeWidgets: next });
      await refresh();
    } catch (e) {
      notify((e as Error).message, true);
    }
    if (mine === saves.current) setOwn(null);
  };
  const toggle = (kind: WidgetKind) => save(widgets.some((w) => w.kind === kind) ? widgets.filter((w) => w.kind !== kind) : [...widgets, { kind, wide: kind === 'github' }]);

  // Cards glide to their new places.
  const places = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const before = places.current;
    const now = new Map<string, DOMRect>();
    for (const card of grid.current?.querySelectorAll<HTMLElement>('.home-widget') || []) {
      const to = card.getBoundingClientRect();
      const kind = card.dataset.kind!;
      now.set(kind, to);
      const from = before.get(kind);
      if (calm()) continue;
      if (!from) card.animate([{ opacity: 0, transform: 'translateY(8px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
      else if (before.size && (Math.abs(from.x - to.x) > 1 || Math.abs(from.y - to.y) > 1)) card.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    places.current = now;
  }, [order]);
  // The page may have scrolled or grown since the last change: measure again just before the next one.
  const measure = () => {
    for (const card of grid.current?.querySelectorAll<HTMLElement>('.home-widget') || []) places.current.set(card.dataset.kind!, card.getBoundingClientRect());
  };
  const change = (next: HomeWidget[]) => {
    measure();
    void save(next);
  };

  return (
    <section className={`home-widgets${arranging ? ' is-arranging' : ''}`} aria-label="Your widgets">
      <TourOffer />
      {widgets.length > 0 && (
        <div
          className="home-widget-grid"
          ref={grid}
          // Also between the cards. The conversation around it takes files, and this is none.
          onDragOver={(e) => {
            if (!dragged) return;
            e.preventDefault();
            e.stopPropagation();
          }}
          onDrop={(e) => {
            if (!dragged) return;
            e.preventDefault();
            e.stopPropagation();
            dropped.current = true;
            void save(widgets);
          }}
        >
          {widgets.map(({ kind, wide }, i) => {
            const { name, icon, body } = ABOUT[kind];
            return (
              <article
                key={kind}
                data-kind={kind}
                aria-label={name}
                className={`home-widget${wide ? ' is-wide' : ''}${dragged === kind ? ' is-dragged' : ''}`}
                draggable={arranging}
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/x-milo-widget', kind);
                  e.dataTransfer.effectAllowed = 'move';
                  dropped.current = false;
                  setOwn(widgets);
                  setDragged(kind);
                }}
                onDragOver={(e) => {
                  // The cards are still gliding: what is under the pointer now is not what the user means.
                  if (!dragged || dragged === kind || e.timeStamp - settled.current < 280) return;
                  settled.current = e.timeStamp;
                  measure();
                  setOwn(moved(widgets, dragged, i));
                }}
                onDragEnd={() => {
                  setDragged(null);
                  if (!dropped.current) setOwn(null);
                }}
              >
                <header>
                  {icon}
                  <h3>{name}</h3>
                  {arranging && (
                    <div className="home-widget-tools">
                      <IconButton label={`Move ${name} back`} disabled={i === 0} onClick={() => change(moved(widgets, kind, i - 1))}><ArrowLeft size={15} aria-hidden="true" /></IconButton>
                      <IconButton label={`Move ${name} on`} disabled={i === widgets.length - 1} onClick={() => change(moved(widgets, kind, i + 1))}><ArrowRight size={15} aria-hidden="true" /></IconButton>
                      <IconButton label={wide ? `Make ${name} smaller` : `Make ${name} wider`} onClick={() => change(widgets.map((w) => (w.kind === kind ? { ...w, wide: !wide } : w)))}>{wide ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}</IconButton>
                      <IconButton label={`Remove ${name}`} onClick={() => { change(widgets.filter((w) => w.kind !== kind)); if (widgets.length === 1) setArranging(false); }}><X size={15} aria-hidden="true" /></IconButton>
                    </div>
                  )}
                </header>
                <div className="home-widget-body" inert={arranging}>{body()}</div>
              </article>
            );
          })}
        </div>
      )}
      <div className="home-widget-actions">
        {!arranging && <AskMiloButton />}
        {arranging && <Button type="button" variant="primary" onClick={() => setArranging(false)}><Check size={15} aria-hidden="true" /> Done</Button>}
        <button type="button" ref={add} className="button button-ghost" aria-haspopup="dialog" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
          {widgets.length ? <LayoutGrid size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />} {widgets.length ? 'Widgets' : 'Add widgets'}
        </button>
        {widgets.length > 0 && !arranging && <Button type="button" variant="ghost" onClick={() => setArranging(true)}><Move size={15} aria-hidden="true" /> Arrange</Button>}
      </div>
      {choosing && add.current && (
        <AnchoredPopover anchor={add.current} close={(why) => { setChoosing(false); if (why === 'escape') add.current?.focus(); }} label="Choose widgets" width={340} align="start" className="home-widget-choices">
          {WIDGETS.map((kind) => {
            const on = widgets.some((w) => w.kind === kind);
            return (
              <button key={kind} type="button" aria-pressed={on} onClick={() => { measure(); void toggle(kind); }}>
                {ABOUT[kind].icon}
                <span><strong>{ABOUT[kind].name}</strong><small>{ABOUT[kind].about}</small></span>
                {on ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
              </button>
            );
          })}
        </AnchoredPopover>
      )}
    </section>
  );
}

// ---------- GitHub ----------

const dayOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const said = (d: GitHubDay) => `${d.count === 0 ? 'No contributions' : `${d.count} contribution${d.count === 1 ? '' : 's'}`} on ${dayOf(d.date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}`;
/** Today as this computer counts days. GitHub may not have begun it yet: then there is nothing in it. */
export const dayHere = (now = new Date()) => [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
const GAP = 3;

function Contributions() {
  const account = useGitHubAccount();
  const [signing, setSigning] = useState(false);
  const { value, error } = useFresh('github.graph', 10 * 60_000, Boolean(account?.signedIn));
  if (!account) return <p className="home-quiet">Looking for your sign-in…</p>;
  if (!account.signedIn)
    return (
      <>
        <p className="home-quiet">{account.note || 'Sign in to GitHub to see your contributions here.'}</p>
        <Button type="button" onClick={() => setSigning(true)}>Sign in to GitHub</Button>
        {signing && <Dialog title="Sign in to GitHub" close={() => setSigning(false)}><GitHubSignIn note={account.note} /></Dialog>}
      </>
    );
  const graph = value?.login === account.login ? value : null;
  if (!graph) return error ? <p className="home-quiet" role="alert">{error}</p> : <p className="home-quiet">Asking GitHub…</p>;
  return (
    <>
      <Calendar graph={graph} account={<button type="button" className="home-link" onClick={() => window.dispatchEvent(new CustomEvent('milo:open-plugins', { detail: { tab: 'github' } }))}>{graph.login}</button>} />
      {error && <p className="home-quiet" role="alert">{error}</p>}
    </>
  );
}

export function Calendar({ graph, account }: { graph: Pick<GitHubGraph, 'weeks' | 'total'>; account?: ReactNode }) {
  const [width, setWidth] = useState(0);
  const [over, setOver] = useState<GitHubDay | null>(null);
  const watch = useCallback((box: HTMLDivElement | null) => {
    if (!box) return;
    const size = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    size.observe(box);
    return () => size.disconnect();
  }, []);
  // As many weeks as fit, up to today.
  const weeks = graph.weeks.slice(-Math.max(1, Math.min(graph.weeks.length, Math.floor((width + GAP) / 13))));
  const step = Math.min(17, (width + GAP) / weeks.length);
  const row = streak(graph.weeks);
  const months = weeks.flatMap((week, x) => {
    const month = week[0] && dayOf(week[0].date).getMonth();
    return week[0] && (x === 0 || dayOf(weeks[x - 1][0].date).getMonth() !== month) ? [{ x, text: dayOf(week[0].date).toLocaleDateString(undefined, { month: 'short' }) }] : [];
  }).filter((m, i, all) => (all[i + 1]?.x ?? weeks.length) - m.x > 2);
  const today = graph.weeks.flat().find((d) => d.date === dayHere())?.count ?? 0;
  const total = `${graph.total.toLocaleString()} contribution${graph.total === 1 ? '' : 's'} in the last year`;
  return (
    <>
      <div ref={watch} className="home-graph">
        {width > 0 && (
          <svg width={weeks.length * step - GAP} height={18 + 7 * step - GAP} role="img" aria-label={`${today} today, ${total}${row > 1 ? `, ${row} days in a row` : ''}`} onPointerLeave={() => setOver(null)}>
            {months.map((m) => <text key={m.x} x={m.x * step} y={11}>{m.text}</text>)}
            {weeks.map((week, x) => week.map((d) => (
              <g key={d.date} onPointerEnter={() => setOver(d)}>
                {/* The gap belongs to the day too, so the words do not flicker on the way. */}
                <rect x={x * step} y={18 + dayOf(d.date).getDay() * step} width={step} height={step} fill="transparent" />
                <rect className={`is-${d.level}${over?.date === d.date ? ' is-over' : ''}`} x={x * step} y={18 + dayOf(d.date).getDay() * step} width={step - GAP} height={step - GAP} rx={3} />
              </g>
            )))}
          </svg>
        )}
      </div>
      <footer>
        {account}
        <span>{over ? said(over) : <><strong className="home-today">{today.toLocaleString()} today</strong>{` · ${total}${row > 1 ? ` · ${row} days in a row` : ''}`}</>}</span>
      </footer>
    </>
  );
}

// ---------- Projects ----------

function Projects() {
  const { data } = useMilo();
  const used = new Map(data.projects.map((p) => [p.id, p.updatedAt]));
  for (const c of data.chats) if (c.projectId && c.messageCount && c.updatedAt > (used.get(c.projectId) || '~')) used.set(c.projectId, c.updatedAt);
  const shown = [...data.projects].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || used.get(b.id)!.localeCompare(used.get(a.id)!)).slice(0, 4);
  if (!shown.length) return <p className="home-quiet">No projects yet. Make one with the project button above the conversation.</p>;
  return (
    <ul className="home-rows">
      {shown.map((p) => {
        const chats = data.chats.filter((c) => c.projectId === p.id && c.messageCount).length;
        return (
          <li key={p.id}>
            <button type="button" onClick={() => go({ page: 'project', id: p.id })}>
              <span><strong>{p.name}</strong><small>{chats ? `${chats} conversation${chats === 1 ? '' : 's'}` : 'No conversations yet'}</small></span>
              <time dateTime={used.get(p.id)}>{date(used.get(p.id)!)}</time>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// ---------- Plan usage ----------

const resets = (iso: string) => {
  const at = new Date(iso);
  const time = at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return at.getTime() - Date.now() < 20 * 3600_000 ? `Resets at ${time}` : `Resets on ${at.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}`;
};
function Limit({ limit }: { limit: CliRateLimit }) {
  const used = limit.usedPercent === null ? null : Math.round(Math.min(100, Math.max(0, limit.usedPercent)));
  const full = limit.reached || used === 100;
  return (
    <div className="home-limit">
      <span>{limit.label}</span>
      <span>{full ? 'Used up' : used === null ? 'Not reported' : `${used}% used, ${100 - used}% left`}</span>
      {(used !== null || full) && <div className={`home-meter${full || used! >= 90 ? ' is-low' : ''}`} role="meter" aria-label={limit.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={full ? 100 : used!}><i style={{ width: `${full ? 100 : used}%` }} /></div>}
      {limit.resetsAt && <small>{resets(limit.resetsAt)}</small>}
    </div>
  );
}
export function PlanUsage() {
  const { value, error } = useFresh('home.usage', 60_000);
  if (!value) return <p className="home-quiet" role={error ? 'alert' : undefined}>{error || 'Asking your agents…'}</p>;
  if (!value.length) return <p className="home-quiet">Sign in to Codex or Claude Code {onPhone ? 'in Settings, AI & Agents' : 'in the model picker'} to see your plan here.</p>;
  return (
    <ul className="home-plans">
      {value.map((a) => (
        <li key={`${a.runtime}${a.route}`}>
          <div className="home-plan">
            <AgentLogo runtime={a.runtime} size={24} />
            <strong>{runtimeLabel[a.runtime]}</strong>
            <small>{[a.name, a.plan && a.plan.replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase())].filter(Boolean).join(' · ')}</small>
          </div>
          {a.limits.length ? a.limits.map((l) => <Limit key={l.label} limit={l} />) : <p className="home-quiet">{a.runtime === 'claude-code' ? 'Claude Code tells its limits with its next answer.' : 'Codex gave no limits.'}</p>}
        </li>
      ))}
    </ul>
  );
}

// ---------- Agents at work ----------

export function Agents({ open = (id) => go({ page: 'chat', id }) }: { open?: (id: string) => void } = {}) {
  const { value, error } = useFresh('home.agents', 2000);
  if (!value) return <p className="home-quiet" role={error ? 'alert' : undefined}>{error || 'Looking…'}</p>;
  if (!value.length) return <p className="home-quiet">Nobody is at work right now.</p>;
  return (
    <ul className="home-rows">
      {value.map((a) => (
        <li key={a.key}>
          <button type="button" className={a.asks ? 'is-asking' : undefined} onClick={() => open(a.chatId)}>
            {a.runtime === 'milo' ? <ChatKindIcon kind="milo" size={24} /> : <AgentLogo runtime={a.runtime} model={a.who} size={26} busy={!a.asks} />}
            <span><strong>{a.title}</strong><small>{[a.who, a.doing || (a.asks ? '' : 'Working')].filter(Boolean).join(' · ')}</small></span>
            {a.asks && <em>Waits for you</em>}
          </button>
        </li>
      ))}
    </ul>
  );
}
