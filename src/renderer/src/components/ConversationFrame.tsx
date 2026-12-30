import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ListPlus, Square } from 'lucide-react';
import { Button } from './ui';
import { VoiceButton } from './VoiceButton';

/** Within this many pixels of the end, the history counts as "at the bottom". */
const PINNED_PX = 32;
/** The button is of use once something is out of sight: the space under the last message alone is not. */
const FAR_PX = 140;
const RIDE_MS = 260;
/** A flick on a touchpad runs on after the click on the button. For this long it does not take the reader away again. */
const HOLD_MS = 700;

const reducedMotion = () =>
  document.documentElement.dataset.reducedMotion === 'true' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Keeps a scroll container at its newest content while the user is at the bottom. Once they
 * scroll up, new content does not move them; `below` turns true so a "Jump to latest" shows.
 */
export function useBottomAnchor<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const pinned = useRef(true);
  /** Until when a jump holds the end, whatever still scrolls. */
  const held = useRef(0);
  const ride = useRef(0);
  /** Where it was last put. A scroll that ends there was not the reader's. */
  const put = useRef(-1);
  const [below, setBelow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const distance = () => el.scrollHeight - el.clientHeight - el.scrollTop;
    /** A welcome is read from its beginning. */
    const greets = () => Boolean(el.querySelector(':scope > .conversation-welcome'));
    const toEnd = () => {
      el.scrollTop = greets() ? 0 : el.scrollHeight;
      put.current = el.scrollTop;
    };
    const onScroll = () => {
      // Folded away: nothing here was scrolled by anyone.
      if (!el.clientHeight || ride.current) return;
      if (performance.now() < held.current) {
        if (distance() > 1) toEnd();
        return;
      }
      // More came between being put at the end and hearing of it: the reader did not go anywhere.
      if (pinned.current && !greets() && Math.abs(el.scrollTop - put.current) < 1) return follow();
      pinned.current = distance() < PINNED_PX;
      setBelow(!greets() && distance() > FAR_PX);
    };
    const follow = () => {
      if (!el.clientHeight || ride.current) return;
      // A welcome stays where the user scrolled it.
      if (pinned.current && !greets()) toEnd();
      setBelow(!greets() && distance() > FAR_PX);
    };
    // The user takes over at any time, also in the middle of a jump.
    const takeOver = () => {
      held.current = 0;
      cancelAnimationFrame(ride.current);
      ride.current = 0;
    };
    const inputs = ['touchstart', 'pointerdown', 'keydown'] as const;
    for (const type of inputs) el.addEventListener(type, takeOver, { passive: true });
    el.addEventListener('scroll', onScroll, { passive: true });
    // Zoom and window size change the container itself; images, formulas and fonts change a message after it was added.
    const sizes = new ResizeObserver(follow);
    const watch = () => {
      sizes.observe(el);
      for (const child of el.children) sizes.observe(child);
    };
    const mutations = new MutationObserver((records) => {
      if (records.some((r) => r.target === el)) watch();
      follow();
    });
    mutations.observe(el, { childList: true, subtree: true, characterData: true });
    watch();
    toEnd();
    return () => {
      for (const type of inputs) el.removeEventListener(type, takeOver);
      el.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(ride.current);
      ride.current = 0;
      mutations.disconnect();
      sizes.disconnect();
    };
  }, []);
  const jump = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    pinned.current = true;
    held.current = performance.now() + HOLD_MS;
    setBelow(false);
    cancelAnimationFrame(ride.current);
    ride.current = 0;
    const end = () => el.scrollHeight - el.clientHeight;
    if (reducedMotion()) return void (el.scrollTop = end());
    // A long way down starts a screen before the end. The end may still move, so every step looks for it again.
    const from = Math.max(el.scrollTop, end() - el.clientHeight);
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / RIDE_MS));
      el.scrollTop = from + (end() - from) * (1 - (1 - t) ** 3);
      ride.current = t < 1 ? requestAnimationFrame(step) : 0;
    };
    ride.current = requestAnimationFrame(step);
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
          <ArrowDown size={15} aria-hidden="true" />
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

/** Send and Stop are one round button with a picture, of one size, so swapping them never moves anything. */
export function ComposerAction({
  live,
  stopping,
  disabled,
  stopDisabled,
  onStop,
  label = 'Send',
  next,
}: {
  live: boolean;
  stopping?: boolean;
  disabled?: boolean;
  stopDisabled?: boolean;
  onStop: () => void;
  label?: string;
  /** While the agent works: whether what is written can wait for it. */
  next?: boolean;
}) {
  // One group, so that a second row never holds Send without its microphone.
  return <div className="composer-end"><VoiceButton />{live && next !== undefined && (
    <Button type="submit" className="composer-next" disabled={!next} aria-label="Send when the agent is done" title="Send when the agent is done">
      <ListPlus size={18} aria-hidden="true" />
    </Button>
  )}{live ? (
    <Button type="button" className="composer-action" title={stopping ? 'Stopping…' : 'Stop'} disabled={stopDisabled || stopping} aria-busy={stopping || undefined} onClick={onStop}>
      <Square size={13} fill="currentColor" aria-hidden="true" />
      <span>{stopping ? 'Stopping…' : 'Stop'}</span>
    </Button>
  ) : (
    <Button variant="primary" type="submit" className="composer-action" title={label} disabled={disabled}>
      <ArrowUp size={19} strokeWidth={2.4} aria-hidden="true" />
      <span>{label}</span>
    </Button>
  )}</div>;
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
