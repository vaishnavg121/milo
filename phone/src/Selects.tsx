import { useEffect, useState } from 'react';
import { PickSheet, type PickGroup } from '../../src/renderer/src/components/PickMenu';

const name = (at: HTMLSelectElement) => at.getAttribute('aria-label') || at.labels?.[0]?.textContent?.replace(at.textContent || '', '').trim() || 'Choose';
const items = (list: Iterable<Element>) => [...list].filter((o): o is HTMLOptionElement => o instanceof HTMLOptionElement && !o.hidden).map((o) => ({ id: String(o.index), label: o.label, disabled: o.disabled }));
/** Every drop-down of the app opens as Milo's own sheet, and never as Android's grey list. */
export function Selects() {
  const [at, setAt] = useState<HTMLSelectElement | null>(null);
  useEffect(() => {
    const press = (e: MouseEvent) => {
      const select = (e.target as Element).closest?.('select');
      if (!select || select.disabled || select.multiple) return;
      // This is what keeps the system's list away.
      e.preventDefault();
      setAt(select);
    };
    document.addEventListener('mousedown', press, true);
    return () => document.removeEventListener('mousedown', press, true);
  }, []);
  if (!at) return null;
  const loose = items(at.children);
  const groups: PickGroup[] = [...(loose.length ? [{ items: loose }] : []), ...[...at.querySelectorAll('optgroup')].map((g) => ({ name: g.label, items: items(g.children) }))];
  return (
    <PickSheet
      label={name(at)} value={String(at.selectedIndex)} groups={groups} search={at.options.length > 14 ? 'Search' : undefined} close={() => setAt(null)}
      choose={(id) => {
        if (Number(id) === at.selectedIndex) return;
        // As if it had been chosen in the list itself, so that React hears of it.
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex')!.set!.call(at, Number(id));
        at.dispatchEvent(new Event('change', { bubbles: true }));
      }}
    />
  );
}
