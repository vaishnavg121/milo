import { isStill } from './mascot/Milo';

/**
 * Where one of several things is chosen, the highlight glides from the old one to the new one. This works for every
 * such group without its help: a click or a key notes where the highlight stands, and once another thing is chosen, a
 * stand-in for the highlight moves there, under the words. Everything is in its final state from the start, so nothing
 * waits for the movement, and it can be interrupted at any time.
 */
const GROUPS = [
  '.interface-mode', '.base-options', '.font-filters', '.segmented', '.perf-filters', '.model-filters', '.quick-segments', '.quick-efforts', '.thinking-levels', '.team-tabs',
  '.settings-categories', '.nav-group', '.sidebar-scroll', '.phone-bar', '[role="tablist"]', '[role="radiogroup"]',
].join(', ');
const CHOSEN = ['[aria-pressed="true"]', '[aria-selected="true"]', '[aria-checked="true"]', '[aria-current="page"]', '.nav-item.active', '.recent-item.selected', '.segmented .selected'].join(', ');
const MS = 320;
/** Changing the mode asks the main process first, and can build the whole view again. */
const WAIT_MS = 2500;

type Box = { left: number; top: number; width: number; height: number };
const boxOf = (el: Element): Box => {
  const { left, top, width, height } = el.getBoundingClientRect();
  return { left, top, width, height };
};
const shown = (group: Element) => group.querySelector<HTMLElement>(CHOSEN);
/** The same group again after its view was built anew. */
const nameOf = (group: Element) => `${group.getAttribute('aria-label') || ''}|${group.className}`;

function glide(group: HTMLElement, item: HTMLElement, from: Box, before: HTMLElement) {
  const to = boxOf(item);
  if (!to.width || !from.width || (Math.abs(from.left - to.left) < 2 && Math.abs(from.top - to.top) < 2)) return;
  // A colour that is still fading in is not the final one.
  for (const a of group.getAnimations({ subtree: true })) if (a instanceof CSSTransition && /background|shadow|border|color/.test(a.transitionProperty)) a.finish();
  const look = getComputedStyle(item);
  if (/, 0\)$|^transparent$/.test(look.backgroundColor) && look.boxShadow === 'none') return;
  group.querySelectorAll(':scope > .glide').forEach((old) => old.remove());
  const frame = boxOf(group);
  const light = document.createElement('i');
  light.className = 'glide';
  light.setAttribute('aria-hidden', 'true');
  light.dataset.decor = '';
  const at = (b: Box) => ({ left: `${b.left - frame.left - group.clientLeft + group.scrollLeft}px`, top: `${b.top - frame.top - group.clientTop + group.scrollTop}px`, width: `${b.width}px`, height: `${b.height}px` });
  Object.assign(light.style, { ...at(to), background: look.backgroundColor, boxShadow: look.boxShadow, borderRadius: look.borderRadius });
  group.dataset.glides = '';
  group.append(light);
  const plain = [...group.querySelectorAll<HTMLElement>('button, a')].find((b) => b !== item && !b.matches(CHOSEN));
  const words = plain ? getComputedStyle(plain).color : look.color;
  const still = { backgroundColor: 'transparent', boxShadow: 'none' };
  const on = item.animate([{ ...still, color: words }, { ...still, color: look.color, offset: 0.55 }, { ...still, color: look.color }], { duration: MS });
  // The old one's words keep their colour until the highlight has left them.
  const off = plain === undefined || !before.isConnected ? null : before.animate([{ color: look.color }, { color: words }], { duration: MS / 3 });
  const move = light.animate([at(from), at(to)], { duration: MS, easing: 'cubic-bezier(0.3, 1.25, 0.5, 1)' });
  const end = () => {
    on.cancel();
    off?.cancel();
    light.remove();
    if (!group.querySelector(':scope > .glide')) delete group.dataset.glides;
  };
  move.onfinish = end;
  move.oncancel = end;
}

export function watchGroups(): () => void {
  let watching = 0;
  const note = (target: EventTarget | null) => {
    if (isStill() || !(target instanceof Element)) return;
    const group = target.closest<HTMLElement>(GROUPS);
    const before = group && shown(group);
    if (!group || !before) return;
    // On its way already: it goes on from where it is.
    const from = boxOf(group.querySelector(':scope > .glide') || before);
    const words = before.textContent;
    const name = nameOf(group);
    const until = performance.now() + WAIT_MS;
    const mine = ++watching;
    const look = () => {
      if (mine !== watching || performance.now() > until) return;
      const now = group.isConnected ? group : [...document.querySelectorAll<HTMLElement>(GROUPS)].find((g) => nameOf(g) === name);
      const item = now && shown(now);
      if (now && item && item !== before && (group.isConnected || item.textContent !== words)) return glide(now, item, from, before);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  };
  const down = (e: Event) => note(e.target);
  const key = (e: KeyboardEvent) => {
    if (/^(Enter| |Arrow|Home|End)/.test(e.key)) note(e.target);
  };
  addEventListener('click', down, true);
  addEventListener('keydown', key, true);
  return () => {
    watching++;
    removeEventListener('click', down, true);
    removeEventListener('keydown', key, true);
  };
}
