import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, FileText, Folder, LoaderCircle, MessageCircle, Search } from 'lucide-react';
import type { SearchResult } from '../../../shared/contracts';
import { request, useMilo, type Route } from '../state';
import { ChatKindIcon } from './ChatKind';
import { Dialog } from './ui';
export function SearchDialog({
  close,
  navigate,
}: {
  close: () => void;
  navigate: (route: Route) => void;
}) {
  const { data } = useMilo();
  const [query, setQuery] = useState(''),
    [results, setResults] = useState<SearchResult[]>([]),
    [selected, setSelected] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let current = true;
    setSelected(0);
    setResults([]);
    setError('');
    if (!query.trim()) {
      setResults([]);
      setBusy(false);
      return;
    }
    setBusy(true);
    const timer = setTimeout(() => {
      request('search', { query })
        .then((value) => {
          if (current) setResults(value);
        })
        .catch((e) => {
          if (current) setError(e.message);
        })
        .finally(() => {
          if (current) setBusy(false);
        });
    }, 140);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);
  useEffect(() => {
    setSelected(0);
  }, [results]);
  function open(result: SearchResult) {
    navigate(
      result.kind === 'project'
        ? { page: 'project', id: result.projectId! }
        : { page: 'chat', id: result.chatId! },
    );
    close();
  }
  return (
    <Dialog title="Find a thought. Pick up a thread." close={close} wide>
      <div
        className="search-dialog"
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelected((i) => Math.min(results.length - 1, i + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelected((i) => Math.max(0, i - 1));
          } else if (e.key === 'Enter' && results[selected]) {
            e.preventDefault();
            open(results[selected]);
          }
        }}
      >
        <div className="search-input">
          <Search size={20} />
          <input
            autoFocus
            aria-label="Search Milo"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="search-results"
            aria-activedescendant={results[selected] ? `search-result-${selected}` : undefined}
            placeholder="Search conversations, notes, and projects…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            maxLength={200}
          />
          {busy && <LoaderCircle size={16} className="spin" />}
          <kbd>ESC</kbd>
        </div>
        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}
        <div
          className="search-results"
          id="search-results"
          role="listbox"
          aria-label="Search results"
        >
          {results.map((result, index) => {
            const kind = result.kind === 'chat' ? data.chats.find((c) => c.id === result.chatId)?.kind : undefined;
            const Icon =
              result.kind === 'project'
                ? Folder
                : result.kind === 'message'
                  ? FileText
                  : MessageCircle;
            return (
              <button
                type="button"
                key={`${result.kind}-${result.id}`}
                id={`search-result-${index}`}
                role="option"
                aria-selected={index === selected}
                ref={index === selected ? active : undefined}
                className={`search-result ${index === selected ? 'selected' : ''}`}
                onMouseMove={() => setSelected(index)}
                onClick={() => open(result)}
              >
                {kind ? <ChatKindIcon kind={kind} size={18} /> : <Icon size={18} />}
                <span>
                  <small>
                    {result.kind === 'message'
                      ? 'SAVED NOTE'
                      : result.kind === 'chat'
                        ? 'CONVERSATION'
                        : 'PROJECT'}
                  </small>
                  <strong>{result.title}</strong>
                  <p>{result.excerpt}</p>
                </span>
                <ArrowUpRight size={15} />
              </button>
            );
          })}
          {!busy && !results.length && (
            <div className="search-empty">
              <Search size={28} />
              <h3>{query.trim() ? 'Nothing here just yet.' : 'Good ideas are worth finding.'}</h3>
              <p>
                {query.trim()
                  ? 'Try a different phrase. Search checks saved titles, notes, names, and descriptions.'
                  : 'Search your local conversations, saved notes, and project context.'}
              </p>
            </div>
          )}
        </div>
        <footer className="search-footer">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> navigate <kbd>↵</kbd> open
          </span>
          <span>SQLite search · on this device</span>
        </footer>
      </div>
    </Dialog>
  );
}
