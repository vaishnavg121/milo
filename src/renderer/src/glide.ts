import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { isStill } from './mascot/Milo';

/**
 * A part that takes another size when `when` changes goes there smoothly, from the size it has at that moment, also in the
 * middle of an earlier way. In width it grows to the left: its right end stays under the finger.
 */
export function useGlide(part: RefObject<HTMLElement | null>, when: unknown, side: 'width' | 'height') {
  const was = useRef(0);
  const first = useRef(true);
  const size = (e: HTMLElement) => e.getBoundingClientRect()[side];
  useEffect(() => {
    const e = part.current;
    if (!e) return;
    // It tells of a change after it was drawn, so `was` is still the old size when the change begins.
    const watch = new ResizeObserver(() => void (was.current = size(e)));
    watch.observe(e);
    return () => watch.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (first.current) return void (first.current = false);
    // Everything that follows from the change is in place by then, and nothing of it was drawn yet.
    const frame = requestAnimationFrame(() => {
      const e = part.current;
      if (!e) return;
      const from = was.current;
      for (const a of e.getAnimations()) if (a.id === 'glide') a.cancel();
      const to = size(e);
      if (!from || Math.abs(from - to) < 3 || isStill()) return;
      const at = (n: number) => (side === 'width' ? { flex: 'none', width: `${n}px`, marginLeft: `${to - n}px` } : { height: `${n}px` });
      e.animate([at(from), at(to)], { id: 'glide', duration: to > from ? 340 : 300, easing: to > from ? 'cubic-bezier(0.2, 0.85, 0.25, 1)' : 'cubic-bezier(0.35, 0.1, 0.2, 1)' });
    });
    return () => cancelAnimationFrame(frame);
  }, [when]);
}
