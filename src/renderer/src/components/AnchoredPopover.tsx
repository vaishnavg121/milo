import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * A native-feeling popover anchored to a toolbar button (Workspace Hub, composer tools): rendered in
 * a portal so no parent clips it, fixed-positioned so nothing behind it moves or scrolls, closed by
 * Escape, by clicking outside or by its own button, and never dimming the window.
 */
export function AnchoredPopover({
  anchor,
  close,
  label,
  children,
  width = 420,
  className = '',
  align = 'end',
  takesFocus = true,
}: {
  anchor: HTMLElement;
  close: (reason: 'escape' | 'outside') => void;
  label: string;
  children: ReactNode;
  /** Preferred width in CSS pixels; it shrinks to fit the window. */
  width?: number;
  className?: string;
  /** Which edge of the button the popover lines up with. */
  align?: 'start' | 'end';
  /** Off while the user goes on writing beside it. */
  takesFocus?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number; sheet: boolean; origin: string } | null>(null);
  useLayoutEffect(() => {
    const position = () => {
      const b = anchor.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const vh = document.documentElement.clientHeight;
      // Narrow windows: a sheet across the window (8 px gutters) so every control stays reachable.
      const sheet = vw < 520;
      const w = sheet ? vw - 16 : Math.min(width, vw - 16);
      const below = vh - b.bottom - 12;
      const above = b.top - 12;
      const useBelow = below >= 260 || below >= above;
      const room = useBelow ? below : above;
      // A very low window (large zoom): too little room on either side, so it may cover its button.
      const tight = room < 200;
      const maxHeight = Math.min(tight ? Math.min(vh - 16, 320) : room, 720);
      const ideal = align === 'end' ? b.right - w : b.left;
      const left = sheet ? 8 : Math.max(8, Math.min(ideal, vw - w - 8));
      setPlace({
        left,
        width: w,
        sheet,
        ...(tight ? { top: vh - 8 - maxHeight } : useBelow ? { top: b.bottom + 6 } : { bottom: vh - b.top + 6 }),
        maxHeight,
        origin: `${useBelow ? 'top' : 'bottom'} ${align === 'end' && !sheet ? 'right' : 'left'}`,
      });
    };
    position();
    const watch = new ResizeObserver(position);
    watch.observe(anchor);
    const outside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (panel.current?.contains(target) || anchor.contains(target)) return;
      // A dialog opened from inside the popover (a confirmation) is part of it.
      const dialog = (target as Element).closest?.('dialog[open], .dialog-backdrop');
      if (dialog && dialog !== anchor.closest('dialog')) return;
      close('outside');
    };
    const key = (e: KeyboardEvent) => {
      const inside = anchor.closest('dialog');
      if (e.key !== 'Escape' || e.defaultPrevented || [...document.querySelectorAll('dialog[open]')].some((d) => d !== inside)) return;
      e.preventDefault();
      close('escape');
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', key);
    window.addEventListener('resize', position);
    return () => {
      watch.disconnect();
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', key);
      window.removeEventListener('resize', position);
    };
  }, [anchor, width, align]);
  useLayoutEffect(() => {
    // Focus moves into the popover (to the part marked data-first, if there is one) without scrolling anything behind it.
    if (place && takesFocus && !panel.current?.contains(document.activeElement)) (panel.current?.querySelector<HTMLElement>('[data-first]') || panel.current)?.focus({ preventScroll: true });
  }, [Boolean(place)]);
  return createPortal(
    <div
      ref={panel}
      className={`anchored-popover${place?.sheet ? ' is-sheet' : ''}${className ? ` ${className}` : ''}`}
      role="dialog"
      aria-modal="false"
      aria-label={label}
      tabIndex={-1}
      style={place ? { position: 'fixed', left: place.left, top: place.top, bottom: place.bottom, width: place.width, maxHeight: place.maxHeight, transformOrigin: place.origin } : { position: 'fixed', visibility: 'hidden', top: 0, left: 0 }}
    >
      {children}
    </div>,
    // While a dialog is open, everything outside it is out of reach, so its popovers open inside it.
    anchor.closest('dialog') || document.body,
  );
}
