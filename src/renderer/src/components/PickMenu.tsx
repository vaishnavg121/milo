import { Check, ChevronDown, Search } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { onPhone } from '../device';
import { AnchoredPopover } from './AnchoredPopover';
import { Dialog } from './ui';

export type Pick = { id: string; label: string; icon?: ReactNode; /** A line below the name. */ about?: string; /** A short addition at the end, such as a number. */ note?: string; /** It lies inside the one above it. */ inner?: boolean; disabled?: boolean };
export type PickGroup = { name?: string; items: Pick[] };
type Menu = {
  label: string;
  value: string;
  groups: PickGroup[];
  choose: (id: string) => void;
  /** What an empty search field says. Without it there is none. */
  search?: string;
  /** More choices, which only the search brings up. */
  others?: PickGroup[];
  /** Large pictures side by side instead of rows. */
  tiles?: boolean;
  /** The choice under the pointer, to show it before it is chosen. */
  tryOut?: (id: string | null) => void;
  /** What it changes is seen beside it, or above it on the phone: it covers nothing of that, and stays open on the phone. */
  stays?: boolean;
};
const bare = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** The choices themselves, for a menu on the computer and a sheet on the phone. */
function PickList({ label, value, groups, choose, search, others, tiles, tryOut }: Menu) {
  const [query, setQuery] = useState('');
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const at = list.current?.querySelector<HTMLElement>('[aria-selected=true]');
    at?.scrollIntoView({ block: 'center' });
    // On the phone the cursor would bring up the keyboard.
    if (!search && !onPhone) (at || list.current?.querySelector<HTMLElement>('[role=option]'))?.focus({ preventScroll: true });
  }, []);
  const wanted = bare(query);
  const shown = (wanted && others ? [...groups, ...others] : groups)
    .map((g) => ({ ...g, items: wanted && !bare(g.name || '').includes(wanted) ? g.items.filter((i) => bare(i.label).includes(wanted)) : g.items }))
    .filter((g) => g.items.length);
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1, ArrowRight: tiles ? 1 : 0, ArrowLeft: tiles ? -1 : 0 }[e.key];
    const inField = e.target instanceof HTMLInputElement;
    if (!(step || (!inField && (e.key === 'Home' || e.key === 'End'))) || (inField && /Left|Right/.test(e.key))) return;
    e.preventDefault();
    const all = [...list.current!.querySelectorAll<HTMLElement>('[role=option]:not(:disabled)')];
    const now = all.indexOf(document.activeElement as HTMLElement);
    (e.key === 'Home' ? all[0] : e.key === 'End' ? all.at(-1) : now < 0 ? all[0] : all[(now + step! + all.length) % all.length])?.focus();
  };
  return (
    <div className="pick" onKeyDown={keys}>
      {search && (
        <label className="pick-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" data-first={onPhone ? undefined : true} aria-label={search} placeholder={search} value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      )}
      <div ref={list} role="listbox" aria-label={label} className={`pick-list${tiles ? ' is-tiles' : ''}`}>
        {shown.map((g, i) => (
          <div key={g.name || i} role="group" aria-label={g.name}>
            {g.name && <h3 aria-hidden="true">{g.name}</h3>}
            {g.items.map((o) => (
              <button key={o.id} type="button" role="option" aria-label={o.label} aria-selected={o.id === value} data-value={o.id} disabled={o.disabled} className={o.inner ? 'is-inner' : undefined} onPointerEnter={onPhone ? undefined : () => tryOut?.(o.id)} onFocus={onPhone ? undefined : (e) => e.currentTarget.matches(':focus-visible') && tryOut?.(o.id)} onClick={() => choose(o.id)}>
                {o.icon}
                <span><strong>{o.label}</strong>{o.about && <small>{o.about}</small>}</span>
                {o.note !== undefined && <small>{o.note}</small>}
                {o.id === value && <Check className="pick-check" size={17} aria-hidden="true" />}
              </button>
            ))}
          </div>
        ))}
        {!shown.length && <p role="status">Nothing is called that.</p>}
      </div>
    </div>
  );
}
/** The choices as a sheet from the bottom of the phone. */
export const PickSheet = ({ close, choose, ...menu }: Menu & { close: () => void }) => (
  <Dialog title={menu.label} className={`pick-sheet${menu.stays ? ' is-low' : ''}`} close={close}>
    <PickList {...menu} choose={(id) => (menu.stays || close(), choose(id))} />
  </Dialog>
);

/** A button that says what is chosen and opens everything there is to choose from, in Milo's own look on both devices. */
export function PickMenu({ none, disabled, opens, icon, caption, ...menu }: Menu & { /** What the button says while nothing is chosen. */ none?: string; disabled?: boolean; opens?: () => void; icon?: ReactNode; /** What it chooses, in small letters above the choice. */ caption?: string }) {
  const [at, setAt] = useState<HTMLElement | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const chosen = menu.groups.flatMap((g) => g.items).find((i) => i.id === menu.value);
  const name = chosen?.label || none || menu.label;
  const close = () => {
    setAt(null);
    menu.tryOut?.(null);
    button.current?.focus({ preventScroll: true });
  };
  return (
    <>
      <button
        ref={button} type="button" className="pick-button" aria-label={`${menu.label}: ${name}`} aria-haspopup="listbox" aria-expanded={Boolean(at)} data-value={menu.value} disabled={disabled}
        onClick={(e) => (at ? close() : (opens?.(), setAt(e.currentTarget)))}
        onKeyDown={(e) => { if (!at && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) (e.preventDefault(), opens?.(), setAt(e.currentTarget)); }}
      >
        {icon ?? chosen?.icon}
        <span>{caption && <small>{caption}</small>}{name}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {at && (onPhone ? <PickSheet {...menu} close={close} /> : (
        <AnchoredPopover anchor={at} label={menu.label} align={menu.stays ? 'end' : 'start'} width={menu.stays ? Math.max(250, at.offsetWidth) : Math.max(menu.tiles ? 430 : 300, at.offsetWidth)} className="pick-popover" close={(why) => (why === 'escape' ? close() : (setAt(null), menu.tryOut?.(null)))}>
          <PickList {...menu} choose={(id) => (close(), menu.choose(id))} />
        </AnchoredPopover>
      ))}
    </>
  );
}
