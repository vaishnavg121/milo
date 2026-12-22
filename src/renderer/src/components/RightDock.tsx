import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { request, useMilo } from '../state';
import { IconButton } from './ui';

export type DockTab = 'side' | 'hub';
const MIN = 300;
const MAX = 900;
/** Below this much room for the main conversation, the panel overlays it instead of squeezing it. */
const MAIN_MIN = 520;

/**
 * The right-hand panel beside a conversation: Side Chat and Workspace Hub as tabs. Resizable from
 * its left edge, remembered across restarts, an overlay when the window is too narrow.
 */
export function RightDock({ tab, tabs, onTab, onClose, children, attention }: { tab: DockTab; tabs: [DockTab, string][]; onTab: (t: DockTab) => void; onClose: () => void; children: ReactNode; attention?: Partial<Record<DockTab, number>> }) {
  const { data, attempt } = useMilo();
  const saved = data.preferences.rightPanel?.width || 420;
  const [width, setWidth] = useState(saved);
  const [overlay, setOverlay] = useState(false);
  const host = useRef<HTMLElement>(null);
  useEffect(() => setWidth(saved), [saved]);
  useEffect(() => {
    const measure = () => {
      const room = host.current?.parentElement?.getBoundingClientRect().width || innerWidth;
      setOverlay(room - width < MAIN_MIN);
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (host.current?.parentElement) observer.observe(host.current.parentElement);
    return () => observer.disconnect();
  }, [width]);
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    let next = startW;
    const move = (ev: PointerEvent) => {
      next = Math.round(Math.min(MAX, Math.max(MIN, startW + (startX - ev.clientX))));
      setWidth(next);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      void attempt(async () => {
        await request('preferences.update', { rightPanel: { open: true, tab, width: next } });
      });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const keyResize = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next = Math.min(MAX, Math.max(MIN, width + (e.key === 'ArrowLeft' ? 24 : -24)));
    setWidth(next);
    void attempt(async () => {
      await request('preferences.update', { rightPanel: { open: true, tab, width: next } });
    });
  };
  return (
    <aside ref={host} className={`right-dock${overlay ? ' is-overlay' : ''}`} style={{ width }} aria-label={tab === 'side' ? 'Side Chat panel' : 'Workspace Hub panel'}>
      <div
        className="right-dock-resize"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize panel"
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        aria-valuenow={width}
        tabIndex={0}
        onPointerDown={startResize}
        onKeyDown={keyResize}
      />
      <div className="right-dock-head">
        <div className="right-dock-tabs" role="tablist" aria-label="Panel">
          {tabs.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => onTab(id)}>
              {label}
              {attention?.[id] ? <span className="dock-badge" aria-label={`${attention[id]} need your attention`}>{attention[id]}</span> : null}
            </button>
          ))}
        </div>
        <IconButton label="Close panel" onClick={onClose}>
          <X size={16} />
        </IconButton>
      </div>
      <div className="right-dock-body">{children}</div>
    </aside>
  );
}
