import { useRef, useState, type ReactNode } from 'react';
import { Ellipsis } from 'lucide-react';
import { Button } from './ui';
import { useMenu, useTopLayer } from './useMenu';

export type MenuItem = { label: string; icon: ReactNode; disabled?: boolean; hint?: string; action: () => void };

/** A "⋯" button for actions that are needed too rarely for a row of their own. */
export function MoreMenu({ label, heading, note, items, above = false }: { label: string; heading?: ReactNode; note?: string; items: MenuItem[]; /** Drawn above everything, where what is around it scrolls. */ above?: boolean }) {
  const [shown, setShown] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useMenu(root, shown, () => setShown(false));
  useTopLayer(root, list, shown && above, () => setShown(false));
  return (
    <div className="work-tool-menu" ref={root}>
      <Button type="button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={shown} onClick={() => setShown(!shown)}>
        <Ellipsis size={16} aria-hidden="true" />
      </Button>
      {shown && (
        <div ref={list} popover={above ? 'manual' : undefined} className="work-tool-list" role="menu" aria-label={label}>
          {heading && <span className="work-tool-heading">{heading}</span>}
          {items.map((item) => (
            <button key={item.label} type="button" role="menuitem" disabled={item.disabled} onClick={() => { setShown(false); item.action(); }}>
              {item.icon} {item.label} {item.hint && <small>{item.hint}</small>}
            </button>
          ))}
          {note && <span className="work-tool-heading work-tool-note">{note}</span>}
        </div>
      )}
    </div>
  );
}
