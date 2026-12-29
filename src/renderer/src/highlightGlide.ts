import { isStill } from './mascot/Milo';

/**
 * Where one of several things is chosen, the highlight goes from the old one to the new one like something elastic: its
 * front edge reaches the new one while its back edge still holds the old one, and then the back edge follows. This works
 * for every such group without its help: a click or a key notes where the highlight stands, and once another thing is
 * chosen, a stand-in for the highlight moves there, under the words. Everything is in its final state from the start, so
 * nothing waits for the movement, and the next click goes on from wherever it is.
 */
const GROUPS = [
  '.interface-mode', '.base-options', '.font-filters', '.segmented', '.perf-filters', '.model-filters', '.quick-segments', '.quick-efforts', '.thinking-levels', '.team-tabs',
  '.settings-categories', '.nav-group', '.sidebar-scroll', '.phone-bar', '[role="tablist"]', '[role="radiogroup"]',
].join(', ');
const CHOSEN = ['[aria-pressed="true"]', '[aria-selected="true"]', '[aria-checked="true"]', '[aria-current="page"]', '[aria-current="true"]', '.nav-item.active', '.recent-item.selected', '.segmented .selected'].join(', ');
/** What can be one of several. A switch and a box to tick stand alone. */
const ITEM = 'button, a, [role="tab"], [role="radio"], [role="option"], [role="menuitemradio"]';
/** Other groups are found around what was clicked, at most so far up. */
const UP = 5;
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
const clear = (colour: string) => /, 0\)$|^transparent$/.test(colour);
/** Nothing between the group and this thing covers a highlight that lies on the group's ground. */
const open = (group: Element, item: Element) => {
  for (let at = item.parentElement; at && at !== group; at = at.parentElement) if (!clear(getComputedStyle(at).backgroundColor)) return false;
  return true;
};
/** The things around the clicked one of which one is chosen, for a group that is not named above. */
function around(target: Element): { group: HTMLElement; before: HTMLElement } | null {
  const item = target.closest<HTMLElement>(ITEM);
  let group = item?.parentElement;
  for (let up = 0; item && group && group !== document.body && up < UP; up++, group = group.parentElement) {
    const chosen = [...group.querySelectorAll<HTMLElement>(CHOSEN)].filter((el) => el.matches(ITEM));
    // With several chosen at once these are switches of their own, not one choice.
    if (chosen.length > 1) return null;
    if (chosen[0] && chosen[0] !== item) return { group, before: chosen[0] };
  }
  return null;
}

const FRONT = 'cubic-bezier(0.25, 0.75, 0.3, 1)';
const BACK = 'cubic-bezier(0.45, 0, 0.15, 1)';
/** Where the highlight is on its way, and how long each part of it takes. */
export function wayBetween(from: Box, to: Box): { stretched: Box | null; front: number; back: number } {
  const overlap = (a: number, al: number, b: number, bl: number) => Math.min(a + al, b + bl) - Math.max(a, b) > Math.min(al, bl) / 2;
  const row = overlap(from.top, from.height, to.top, to.height);
  const column = !row && overlap(from.left, from.width, to.left, to.width);
  // To another place in another line it would cover everything between them, so it only goes there.
  if (!row && !column) return { stretched: null, front: 0, back: 300 };
  const [start, size] = row ? (['left', 'width'] as const) : (['top', 'height'] as const);
  const first = Math.min(from[start], to[start]);
  const last = Math.max(from[start] + from[size], to[start] + to[size]);
  const far = Math.max(from[start] - to[start], to[start] + to[size] - from[start] - from[size], 0);
  const rest = last - first - to[size];
  const time = (px: number, least: number) => (px < 1 ? 0 : least + Math.min(90, px / 5));
  return { stretched: { ...from, [start]: first, [size]: last - first }, front: time(far, 140), back: Math.max(120, time(rest, 160)) };
}

function glide(group: HTMLElement, item: HTMLElement, was: Box, before: HTMLElement) {
  const to = boxOf(item);
  // On its way already: it goes on from where it is now.
  const moving = group.querySelector(':scope > .glide');
  const from = moving ? boxOf(moving) : was;
  if (!to.width || !from.width || (Math.abs(from.left - to.left) < 2 && Math.abs(from.top - to.top) < 2)) return;
  // A colour that is still fading in is not the final one.
  for (const a of group.getAnimations({ subtree: true })) if (a instanceof CSSTransition && /background|shadow|border|color/.test(a.transitionProperty)) a.finish();
  const look = getComputedStyle(item);
  if (clear(look.backgroundColor) && look.boxShadow === 'none') return;
  group.querySelectorAll(':scope > .glide').forEach((old) => old.remove());
  const frame = boxOf(group);
  const light = document.createElement('i');
  light.className = 'glide';
  light.setAttribute('aria-hidden', 'true');
  light.dataset.decor = '';
  const at = (b: Box) => ({ left: `${b.left - frame.left - group.clientLeft + group.scrollLeft}px`, top: `${b.top - frame.top - group.clientTop + group.scrollTop}px`, width: `${b.width}px`, height: `${b.height}px` });
  // Its place is set here too: a rule for the icons of a group must never make it take up room.
  Object.assign(light.style, { position: 'absolute', zIndex: '-1', ...at(to), background: look.backgroundColor, boxShadow: look.boxShadow, borderRadius: look.borderRadius });
  group.dataset.glides = '';
  group.append(light);
  const plain = [...group.querySelectorAll<HTMLElement>('button, a')].find((b) => b !== item && !b.matches(CHOSEN));
  const words = plain ? getComputedStyle(plain).color : look.color;
  const still = { backgroundColor: 'transparent', boxShadow: 'none' };
  const { stretched, front, back } = wayBetween(from, to);
  const duration = front + back;
  const there = front / duration;
  // The new one's words change once the front is under them, the old one's when the back leaves them.
  const on = item.animate([{ ...still, color: words }, { ...still, color: look.color, offset: stretched ? there : 0.5 }, { ...still, color: look.color }], { duration });
  const off = plain === undefined || !before.isConnected ? null : before.animate([{ color: look.color }, { color: look.color, offset: there }, { color: words, offset: there + (1 - there) / 2 }, { color: words }], { duration });
  const move = light.animate(stretched && front ? [{ ...at(from), easing: FRONT }, { ...at(stretched), offset: there, easing: BACK }, at(to)] : [{ ...at(from), easing: BACK }, at(to)], { duration });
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
    const named = target.closest<HTMLElement>(GROUPS);
    const chosen = named && shown(named);
    const found = named && chosen ? { group: named, before: chosen } : around(target);
    if (!found) return;
    const { group, before } = found;
    const from = boxOf(before);
    const words = before.textContent;
    const name = nameOf(group);
    const until = performance.now() + WAIT_MS;
    const mine = ++watching;
    const look = () => {
      if (mine !== watching || performance.now() > until) return;
      const now = group.isConnected ? group : named && [...document.querySelectorAll<HTMLElement>(GROUPS)].find((g) => nameOf(g) === name);
      const item = now && [...now.querySelectorAll<HTMLElement>(CHOSEN)].find((el) => el !== before);
      // While the old one stays chosen, the new one is a switch of its own.
      if (now && item && !(before.isConnected && before.matches(CHOSEN)) && (group.isConnected || item.textContent !== words)) {
        if (open(now, item) && (!before.isConnected || open(now, before))) glide(now, item, from, before);
        return;
      }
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
