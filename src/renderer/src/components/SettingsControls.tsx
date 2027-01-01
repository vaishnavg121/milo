import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { Button } from './ui';

/**
 * Settings open like pages: a section first lists what it holds, and a row opens it alone. `path` names what is open,
 * outermost first. Everything stays mounted, so searches, links and unsaved entries keep working behind the rows.
 */
type Pages = { path: string[]; depth: number; open: (path: string[]) => void };
const PagesContext = createContext<Pages | null>(null);
export function SettingsPages({ path, open, children }: { path: string[]; open: (path: string[]) => void; children: ReactNode }) {
  const value = useMemo(() => ({ path, open, depth: 0 }), [path]);
  return <PagesContext.Provider value={value}>{children}</PagesContext.Provider>;
}
/** The pages an element lies in, for links straight to a setting. */
export function pagesAround(target: Element) {
  const path: string[] = [];
  for (let at: Element | null = target.closest('[data-page]'); at; at = at.parentElement?.closest('[data-page]') || null) path.unshift(at.getAttribute('data-page')!);
  return path;
}

/** Opens a page of the section that is shown. */
export function useOpenPage() {
  const pages = useContext(PagesContext);
  return (key: string) => pages?.open([...pages.path.slice(0, pages.depth), key]);
}

export function SettingsGroup({
  title,
  description,
  children,
  id,
  icon,
  status,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
  id?: string;
  icon?: ReactNode;
  /** What its row says about it, when that is more useful than the description. */
  status?: ReactNode;
}) {
  const pages = useContext(PagesContext);
  const key = id || title;
  const inside = useMemo(() => (pages ? { ...pages, depth: pages.depth + 1 } : null), [pages]);
  // A group without content only explains something: it has no page of its own.
  if (!pages || !children)
    return (
      <section className="control-group" id={id} tabIndex={-1}>
        <h2>{title}</h2>
        {description && <p className="group-description">{description}</p>}
        {children && <div className="control-card">{children}</div>}
      </section>
    );
  const { path, depth, open } = pages;
  const shown = path[depth] === key;
  const last = shown && path.length === depth + 1;
  return (
    <section className={`control-group is-page${shown ? ' is-open' : ''}`} id={id} data-page={key} data-title={title} tabIndex={-1}>
      {!shown && path.length <= depth && (
        <button type="button" className="page-row" onClick={() => open([...path.slice(0, depth), key])}>
          {icon && <span className="page-icon" aria-hidden="true">{icon}</span>}
          <span className="page-row-text">
            <strong>{title}</strong>
            {(status || description) && <small>{status || description}</small>}
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      )}
      {last && (
        <header className="page-head">
          <Button type="button" variant="ghost" aria-label="Back to the list" title="Back" onClick={() => open(path.slice(0, depth))}>
            <ArrowLeft size={18} aria-hidden="true" />
          </Button>
          {icon && <span className="page-icon" aria-hidden="true">{icon}</span>}
          <div>
            <h2>{title}</h2>
            {description && <p className="group-description">{description}</p>}
          </div>
        </header>
      )}
      <div className="control-card" hidden={!shown}>
        <PagesContext.Provider value={inside}>{children}</PagesContext.Provider>
      </div>
    </section>
  );
}
export function SettingsRow({
  title,
  description,
  children,
  id,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
  id?: string;
}) {
  return (
    <div className="control-row" id={id} tabIndex={-1}>
      <div className="control-label">
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
      <div className="control-value">{children}</div>
    </div>
  );
}
