import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, LayoutDashboard, MessagesSquare, X } from 'lucide-react';
import type { Work } from '../work';
import { request, useMilo } from '../state';
import { IconButton } from './ui';

export type DockTab = 'side' | 'hub';
const MIN = 300;
const MAX = 900;
/** The main conversation always keeps this much width; without it, the panel goes below the conversation. */
const MAIN_MIN = 520;
const NARROWEST = 340;

/**
 * The panel of a conversation: Side Chat and Workspace Hub as tabs. It stands beside the conversation, or below it
 * where there is no width for both, and folds into a pill. It never covers the conversation: that makes room.
 */
export function RightDock({ tab, tabs, folded, onFold, onTab, onClose, children, attention, work, news }: { tab: DockTab; tabs: [DockTab, string][]; folded: boolean; /** `auto`: there was no width left for it, for example because the work tools opened. */ onFold: (folded: boolean, auto?: boolean) => void; onTab: (t: DockTab) => void; onClose: () => void; children: ReactNode; attention?: Partial<Record<DockTab, number>>; work?: Work | null; news?: boolean }) {
  const { data, attempt } = useMilo();
  const saved = data.preferences.rightPanel?.width || 420;
  const [width, setWidth] = useState(saved);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [share, setShare] = useState(0.54);
  const host = useRef<HTMLElement>(null);
  useEffect(() => setWidth(saved), [saved]);
  useLayoutEffect(() => {
    const parent = host.current?.parentElement;
    if (!parent) return;
    const measure = () => {
      const r = parent.getBoundingClientRect();
      if (r.width) setRoom((now) => (now.width === r.width && now.height === r.height ? now : { width: r.width, height: r.height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);
  const below = room.width > 0 && room.width - NARROWEST < MAIN_MIN;
  const shown = Math.min(width, Math.max(NARROWEST, room.width - MAIN_MIN));
  // Too little height for two conversations: the open one has it all, and the pill brings the other back.
  const alone = below && room.height < 640;
  const was = useRef<boolean | null>(null);
  useEffect(() => {
    if (!room.width) return;
    if (was.current !== null && was.current !== below) onFold(below, true);
    was.current = below;
  }, [below, Boolean(room.width)]);
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const [startX, startY, startW, startS] = [e.clientX, e.clientY, shown, share];
    let next = startW;
    const move = (ev: PointerEvent) => {
      if (below) return setShare(Math.min(0.7, Math.max(0.36, startS + (startY - ev.clientY) / room.height)));
      next = Math.round(Math.min(MAX, room.width - MAIN_MIN, Math.max(MIN, startW + (startX - ev.clientX))));
      setWidth(next);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (!below) keep(next);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const keep = (next: number) =>
    void attempt(async () => {
      await request('preferences.update', { rightPanel: { open: true, tab, width: next } });
    });
  const keyResize = (e: React.KeyboardEvent) => {
    const [more, less] = below ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
    if (e.key !== more && e.key !== less) return;
    e.preventDefault();
    if (below) return setShare((s) => Math.min(0.7, Math.max(0.36, s + (e.key === more ? 0.04 : -0.04))));
    const next = Math.min(MAX, Math.max(MIN, shown + (e.key === more ? 24 : -24)));
    setWidth(next);
    keep(next);
  };
  const name = tabs.find(([id]) => id === tab)![1];
  const says = work ? (work.state === 'asks' ? 'needs your answer' : `${work.who} is ${work.state === 'answering' ? 'answering' : 'thinking'}…`) : news ? 'has a new answer' : tab === 'hub' && attention?.hub ? `${attention.hub} waiting for you` : '';
  return (
    <>
      {folded && (
        <div className="side-pill-row">
          <button type="button" className={`side-pill${news || work?.state === 'asks' ? ' has-news' : ''}`} aria-expanded={false} aria-label={`Expand ${name}${says ? `: ${says}` : ''}`} title={`Open ${name}`} onClick={() => onFold(false)}>
            {tab === 'side' ? <MessagesSquare size={17} aria-hidden="true" /> : <LayoutDashboard size={17} aria-hidden="true" />}
            <strong>{name}</strong>
            {says && <span>{says}</span>}
            <ChevronUp size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      <aside ref={host} hidden={folded} className={`right-dock${below ? ' is-below' : ''}${alone ? ' is-alone' : ''}`} style={below ? (alone ? undefined : { height: `${share * 100}%` }) : { width: room.width ? shown : width }} aria-label={tab === 'side' ? 'Side Chat panel' : 'Workspace Hub panel'}>
        {!alone && (
          <div
            className="right-dock-resize"
            role="separator"
            aria-orientation={below ? 'horizontal' : 'vertical'}
            aria-label="Resize panel"
            aria-valuemin={below ? 36 : MIN}
            aria-valuemax={below ? 70 : MAX}
            aria-valuenow={Math.round(below ? share * 100 : shown)}
            tabIndex={0}
            onPointerDown={startResize}
            onKeyDown={keyResize}
          />
        )}
        <div className="right-dock-head">
          <div className="right-dock-tabs" role="tablist" aria-label="Panel">
            {tabs.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => onTab(id)}>
                {label}
                {attention?.[id] ? <span className="dock-badge" aria-label={`${attention[id]} need your attention`}>{attention[id]}</span> : null}
              </button>
            ))}
          </div>
          <IconButton label="Collapse panel" title="Collapse into a pill. It keeps working." onClick={() => onFold(true)}>
            <ChevronDown size={18} />
          </IconButton>
          <IconButton label="Close panel" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </div>
        <div className="right-dock-body">{children}</div>
      </aside>
    </>
  );
}
