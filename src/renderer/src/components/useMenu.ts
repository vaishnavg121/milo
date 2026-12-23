import { useEffect, type RefObject } from 'react';

/**
 * Keyboard and pointer behaviour of a small pop-up menu: focus moves to the first item, arrows, Home
 * and End move between items, and Escape, Tab or a click outside close it. `root` holds both the
 * button (`aria-haspopup="menu"`) and the menu.
 */
export function useMenu(root: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open || !root.current) return;
    const element = root.current;
    const entries = () => [...element.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')];
    entries()[0]?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
        element.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')?.focus();
      } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        const items = entries(),
          index = items.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? items.length - 1
              : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items[next]?.focus();
      } else if (event.key === 'Tab') close();
    };
    const outside = (event: PointerEvent) => {
      if (!element.contains(event.target as Node)) close();
    };
    document.addEventListener('keydown', key, true);
    document.addEventListener('pointerdown', outside);
    return () => {
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('pointerdown', outside);
    };
  }, [open]);
}
