import { useEffect, useLayoutEffect, type RefObject } from 'react';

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

/** Draws a menu (`popover="manual"`) above everything, at its button and always inside the window, where something around it would cut it off. */
export function useTopLayer(root: RefObject<HTMLElement | null>, list: RefObject<HTMLElement | null>, shown: boolean, close: () => void) {
  useLayoutEffect(() => {
    const menu = list.current;
    if (!shown || !menu) return;
    menu.showPopover();
    const put = () => {
      const button = root.current!.getBoundingClientRect();
      if (!button.width) return close();
      menu.style.left = `${Math.max(8, Math.min(button.left, innerWidth - menu.offsetWidth - 8))}px`;
      const below = innerHeight - button.bottom - 18;
      const above = button.top - 18;
      // `scrollHeight` leaves the border out. A menu that doesn't fit below opens where there is more room.
      const up = menu.scrollHeight + 2 > below && above > below;
      menu.style.maxHeight = `${Math.max(160, up ? above : below)}px`;
      menu.style.top = `${up ? Math.max(8, button.top - 6 - menu.offsetHeight) : button.bottom + 6}px`;
      menu.style.transformOrigin = up ? 'bottom left' : 'top left';
    };
    put();
    const watch = new ResizeObserver(put);
    watch.observe(root.current!.closest('.dock-canvas, .team-split') || document.body);
    addEventListener('resize', put);
    return () => {
      watch.disconnect();
      removeEventListener('resize', put);
    };
  }, [shown]);
}
