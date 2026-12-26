import { isStill } from './mascot/Milo';

/**
 * The message box takes the space that is free for the conversation. When something beside it opens or closes, the
 * layout gives it a new width and place at once; here it glides there from where it was. It only follows single
 * jumps: while the sidebar slides, an edge is dragged or the window is resized, the box stays exactly on its layout.
 */
const FORMS = '.chat-composer, .agent-composer, .agent-configuration';
const MS = 240;
const JUMP = 14;
type Spot = { left: number; width: number; bottom: number };

const spotOf = (el: Element): Spot => {
  const r = el.getBoundingClientRect();
  return { left: r.left, width: r.width, bottom: r.bottom };
};

/** Whether the box is on its way; whoever measures it waits for `milo:composer-settled`. */
export const isGliding = (el: Element | null | undefined) => el instanceof HTMLElement && el.dataset.gliding === 'true';

export function watchComposers(): () => void {
  const seen = new Map<HTMLElement, { spot: Spot; glide?: Animation }>();
  let dragging = false;
  let view = `${innerWidth}x${innerHeight}`;

  const settle = (form: HTMLElement) => {
    const entry = seen.get(form);
    if (entry?.glide) {
      entry.glide.onfinish = null;
      entry.glide.cancel();
      entry.glide = undefined;
    }
    delete form.dataset.gliding;
  };
  const moved = (form: HTMLElement) => {
    const entry = seen.get(form)!;
    const from = entry.glide ? spotOf(form) : entry.spot;
    settle(form);
    const to = spotOf(form);
    entry.spot = to;
    // Hidden, or shown again: nothing to glide from.
    if (!from.width || !to.width) return;
    const far = Math.max(Math.abs(from.left - to.left), Math.abs(from.width - to.width), Math.abs(from.bottom - to.bottom));
    const now = `${innerWidth}x${innerHeight}`;
    const resized = now !== view;
    view = now;
    // The sidebar slides the whole layout; the box travels along with it.
    const sliding = document.querySelector('.desktop-shell')?.getAnimations().length;
    if (far < JUMP || dragging || resized || sliding || isStill()) return;
    // Both edges move by themselves, so the box is never stretched like a picture.
    // Where the layout would put it with the old width depends on what surrounds it, so that is measured.
    const free = { maxWidth: 'none', minWidth: '0' };
    const { width, maxWidth, minWidth } = form.style;
    Object.assign(form.style, free, { width: `${from.width}px` });
    const start = spotOf(form);
    Object.assign(form.style, { width, maxWidth, minWidth });
    form.dataset.gliding = 'true';
    entry.glide = form.animate(
      [
        { ...free, width: `${from.width}px`, transform: `translate(${from.left - start.left}px, ${from.bottom - start.bottom}px)` },
        { ...free, width: `${to.width}px`, transform: 'translate(0, 0)' },
      ],
      { duration: MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
    entry.glide.onfinish = () => {
      settle(form);
      entry.spot = spotOf(form);
      window.dispatchEvent(new Event('milo:composer-settled'));
    };
  };
  const sizes = new ResizeObserver((changes) => {
    for (const [form, entry] of seen) {
      const own = changes.some((c) => c.target === form);
      const around = changes.some((c) => c.target !== form && c.target.contains(form));
      // Its own size also changes on the way; only what happens around it gives it a new goal then.
      if (around || (own && !entry.glide)) moved(form);
    }
  });
  /** Before a click or a key takes effect: where every box stands now. */
  const look = () => {
    view = `${innerWidth}x${innerHeight}`;
    for (const form of seen.keys())
      if (!form.isConnected) {
        settle(form);
        sizes.unobserve(form);
        seen.delete(form);
      }
    for (const form of document.querySelectorAll<HTMLElement>(FORMS)) {
      const known = seen.get(form);
      if (known) {
        if (!known.glide) known.spot = spotOf(form);
        continue;
      }
      seen.set(form, { spot: spotOf(form) });
      // The box can move while it and its own frame keep their size, so everything around it counts.
      for (let el: HTMLElement | null = form; el && el !== document.body; el = el.parentElement) sizes.observe(el);
    }
  };
  const down = () => look();
  const move = (e: PointerEvent) => {
    dragging = e.buttons !== 0;
  };
  const up = () => {
    dragging = false;
  };
  const key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') look();
  };
  addEventListener('pointerdown', down, true);
  addEventListener('pointermove', move, true);
  addEventListener('pointerup', up, true);
  addEventListener('keydown', key, true);
  return () => {
    removeEventListener('pointerdown', down, true);
    removeEventListener('pointermove', move, true);
    removeEventListener('pointerup', up, true);
    removeEventListener('keydown', key, true);
    sizes.disconnect();
    for (const form of seen.keys()) settle(form);
  };
}
