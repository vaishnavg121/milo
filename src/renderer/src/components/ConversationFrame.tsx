import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Square } from 'lucide-react';
import { Button } from './ui';

/** Within this many pixels of the end, the history counts as "at the bottom". */
const PINNED_PX = 32;

const reducedMotion = () =>
  document.documentElement.dataset.motion === 'reduced' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Keeps a scroll container at its newest content while the user is at the bottom. Once they
 * scroll up, new content does not move them; `below` turns true so a "Jump to latest" shows.
 */
export function useBottomAnchor<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const pinned = useRef(true);
  const [below, setBelow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const distance = () => el.scrollHeight - el.clientHeight - el.scrollTop;
    const onScroll = () => {
      pinned.current = distance() < PINNED_PX;
      setBelow(!pinned.current);
    };
    const follow = () => {
      if (pinned.current) el.scrollTop = el.scrollHeight;
      else setBelow(distance() >= PINNED_PX);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    const mutations = new MutationObserver(follow);
    mutations.observe(el, { childList: true, subtree: true, characterData: true });
    // Zoom and window size change the container itself.
    const sizes = new ResizeObserver(follow);
    sizes.observe(el);
    el.scrollTop = el.scrollHeight;
    return () => {
      el.removeEventListener('scroll', onScroll);
      mutations.disconnect();
      sizes.disconnect();
    };
  }, []);
  const jump = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    pinned.current = true;
    setBelow(false);
    el.scrollTo({ top: el.scrollHeight, behavior: reducedMotion() ? 'auto' : 'smooth' });
  }, []);
  return { ref, below, jump };
}

/**
 * The conversation history: fills the space above the composer and scrolls on its own, so
 * the composer never moves when content appears. Welcome text, approvals and errors live in
 * here too. "Jump to latest" floats over the history and takes no layout space.
 */
export function HistoryFrame({ children, label, attention }: { children: ReactNode; label: string; attention?: string }) {
  const { ref, below, jump } = useBottomAnchor<HTMLDivElement>();
  return (
    <div className="history-frame">
      <div ref={ref} className="agent-message-scroll history-scroll" role="log" aria-label={label} tabIndex={0}>
        {children}
      </div>
      {below && (
        <button type="button" className="jump-latest" onClick={jump}>
          <ArrowDown size={12} aria-hidden="true" />
          {attention ? `${attention} · Jump to latest` : 'Jump to latest'}
        </button>
      )}
    </div>
  );
}

/** The current time, ticking once a second while `active` (for "no response for N s" notices). */
export function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

/** Send and Stop share one fixed footprint, so swapping them never moves anything. */
export function ComposerAction({
  live,
  stopping,
  disabled,
  stopDisabled,
  onStop,
  label = 'Send',
}: {
  live: boolean;
  stopping?: boolean;
  disabled?: boolean;
  stopDisabled?: boolean;
  onStop: () => void;
  label?: string;
}) {
  return live ? (
    <Button type="button" className="composer-action" disabled={stopDisabled || stopping} aria-busy={stopping || undefined} onClick={onStop}>
      <Square size={12} aria-hidden="true" />
      <span>{stopping ? 'Stopping…' : 'Stop'}</span>
    </Button>
  ) : (
    <Button variant="primary" type="submit" className="composer-action" disabled={disabled}>
      <ArrowUp size={12} aria-hidden="true" />
      <span>{label}</span>
    </Button>
  );
}

/**
 * The status line under the composer. Its height is always reserved, so text appearing or
 * disappearing never changes the composer's size. Long text is truncated with a tooltip;
 * the full wording stays in the history.
 */
export function ComposerStatus({ text, tone = 'muted', actions }: { text: string; tone?: 'muted' | 'error' | 'warning'; actions?: ReactNode }) {
  return (
    <div className={`composer-status is-${tone}`} role="status" aria-live="polite">
      <span className="composer-status-text" title={text || undefined}>
        {text}
      </span>
      {actions && <span className="composer-status-actions">{actions}</span>}
    </div>
  );
}
