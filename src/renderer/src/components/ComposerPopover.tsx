import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
export function ComposerPopover({
  anchor,
  close,
  title,
  children,
  heading,
  back,
}: {
  anchor: HTMLElement;
  close: () => void;
  title: string;
  children: ReactNode;
  heading?: string;
  back?: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    width: number;
    maxHeight: number;
  }>({ left: 8, bottom: 8, width: 360, maxHeight: 400 });
  useLayoutEffect(() => {
    const place = () => {
      const b = anchor.getBoundingClientRect();
      const width = Math.min(title === 'Choose model' ? 400 : 380, innerWidth - 16);
      const above = b.top - 16;
      const below = innerHeight - b.bottom - 16;
      const useAbove = above >= Math.min(300, below);
      setPosition({
        left: Math.max(8, Math.min(b.left, innerWidth - width - 8)),
        width,
        ...(useAbove ? { bottom: innerHeight - b.top + 8 } : { top: b.bottom + 8 }),
        maxHeight: Math.max(100, useAbove ? above : below),
      });
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(anchor);
    const dismiss = (e: PointerEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (!panel.current?.contains(e.target as Node) && !anchor.contains(e.target as Node)) close();
    };
    document.addEventListener('pointerdown', dismiss);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    panel.current?.focus();
    return () => {
      resize.disconnect();
      document.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      if (anchor.isConnected) anchor.focus({ preventScroll: true });
    };
  }, [anchor]);
  return createPortal(
    <div
      ref={panel}
      className="composer-popover"
      role="dialog"
      aria-label={title}
      tabIndex={-1}
      style={{ position: 'fixed', ...position }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
        if (e.key === 'Tab') {
          const nodes = [
            ...e.currentTarget.querySelectorAll<HTMLElement>(
              'button:not(:disabled),input:not(:disabled),[tabindex="0"]',
            ),
          ];
          const i = nodes.indexOf(document.activeElement as HTMLElement);
          if (e.shiftKey && i <= 0) {
            e.preventDefault();
            nodes.at(-1)?.focus();
          } else if (!e.shiftKey && i === nodes.length - 1) {
            e.preventDefault();
            nodes[0]?.focus();
          }
        }
      }}
    >
      <header>
        {back && (
          <button type="button" className="popover-back" aria-label="Back" onClick={back}>
            ←
          </button>
        )}
        <strong>{heading || title}</strong>
        <button type="button" aria-label={`Close ${title}`} onClick={close}>
          ×
        </button>
      </header>
      {children}
    </div>,
    document.body,
  );
}
