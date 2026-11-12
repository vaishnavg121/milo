import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
export function SidebarMenu({
  x,
  y,
  close,
  items,
}: {
  x: number;
  y: number;
  close: () => void;
  items: { label: string; action: () => void; checked?: boolean }[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prior = document.activeElement as HTMLElement;
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    const dismiss = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('pointerdown', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      if (prior?.isConnected) prior.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div
      ref={ref}
      className="sidebar-layout-menu dropdown-menu"
      role="menu"
      aria-label="Sidebar controls"
      style={{
        position: 'fixed',
        left: Math.max(8, Math.min(x, innerWidth - 232)),
        top: Math.max(8, Math.min(y, innerHeight - items.length * 38 - 20)),
        width: 224,
        zIndex: 300,
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
          e.preventDefault();
          const b = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
          const i = b.indexOf(document.activeElement as HTMLButtonElement);
          b[
            e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? b.length - 1
                : (i + (e.key === 'ArrowDown' ? 1 : b.length - 1)) % b.length
          ]?.focus();
        }
      }}
    >
      {items.map((item) => (
        <button
          key={item.label}
          role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
          aria-checked={item.checked}
          onClick={() => {
            close();
            item.action();
          }}
        >
          {item.label}
          {item.checked ? ' ✓' : ''}
        </button>
      ))}
    </div>,
    document.body,
  );
}
