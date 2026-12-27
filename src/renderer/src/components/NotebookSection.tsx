import { Pin, PinOff, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { NotebookChange, NotebookConversation, NotebookNote, NotebookPage } from '../../../shared/notebook';
import { request, useMilo } from '../state';
import { ChatRecord } from './ChatRecord';
import { MemoryLine } from './MemorySettings';
import { Button } from './ui';

const FIRST = 8;
const day = (at: string) => new Date(at).toLocaleDateString();

/** The notes of one conversation, read when it is opened. */
function Notes({ chatId }: { chatId: string }) {
  const { notify } = useMilo();
  const [notes, setNotes] = useState<NotebookNote[] | null>(null);
  const act = (work: Promise<NotebookNote[]>) => void work.then(setNotes).catch((e: Error) => notify(e.message));
  useEffect(() => act(request('notebook.notes', { chatId })), [chatId]);
  const change = (c: NotebookChange) => act(request('notebook.change', { chatId, change: c }));
  if (!notes) return null;
  return (
    <ul className="memory-lines">
      {notes.map((n) => {
        const short = `#${n.n} ${n.text.slice(0, 40)}`;
        return (
          <MemoryLine
            key={n.id}
            text={n.text}
            max={700}
            name={short}
            about={[`#${n.n}`, n.by, day(n.at), n.edited && 'changed by you'].filter(Boolean).join(', ')}
            edit={(text) => change({ action: 'edit', id: n.id, text })}
            extra={
              <>
                {n.edited && <Button type="button" variant="ghost" aria-label={`Put back: ${short}`} title="Put back Milo’s note" onClick={() => change({ action: 'reset', id: n.id })}><RotateCcw size={16} aria-hidden="true" /></Button>}
                <Button type="button" variant="ghost" aria-pressed={n.pinned} aria-label={`${n.pinned ? 'Unpin' : 'Pin'}: ${short}`} title={n.pinned ? 'Unpin' : 'Pin'} onClick={() => change({ action: 'pin', id: n.id, pinned: !n.pinned })}>
                  {n.pinned ? <PinOff size={16} aria-hidden="true" /> : <Pin size={16} aria-hidden="true" />}
                </Button>
              </>
            }
          />
        );
      })}
    </ul>
  );
}
function Conversation({ c, keep }: { c: NotebookConversation; keep: (out: boolean) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="notebook-conversation" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="memory-text">{c.title}<small className="muted">{c.notes} {c.notes === 1 ? 'note' : 'notes'}, {day(c.at)}{c.out ? ', kept from other conversations' : ''}</small></span>
      </summary>
      {open && (
        <>
          <label className="check-row">
            <input type="checkbox" checked={!c.out} onChange={(e) => keep(!e.target.checked)} />
            Agents in other conversations may use it
          </label>
          <details className="notebook-conversation">
            <summary>Decisions and open work</summary>
            <ChatRecord chatId={c.id} />
          </details>
          <Notes chatId={c.id} />
        </>
      )}
    </details>
  );
}

/** The notebook of a project: search all of its conversations, and read, correct or pin the notes. */
export function NotebookSection({ project }: { project: string }) {
  const { notify } = useMilo();
  const [page, setPage] = useState<NotebookPage | null>(null);
  const [search, setSearch] = useState('');
  const [all, setAll] = useState(false);
  const load = (text = '') => void request('notebook.page', { project, ...(text.trim() ? { search: text } : {}) }).then(setPage).catch((e: Error) => notify(e.message));
  useEffect(() => load(), [project]);
  if (!page) return null;
  const shown = all ? page.conversations : page.conversations.slice(0, FIRST);
  return (
    <section className="memory-part" aria-label="Notebook">
      <h3>Notebook</h3>
      <p className="muted">A short note on every answer, and the whole conversations to search. A new agent gets only the parts that fit your message. Pinned notes always go along.</p>
      {!page.total ? <p className="muted">Nothing yet.</p> : (
        <>
          <form className="memory-form" role="search" onSubmit={(e) => { e.preventDefault(); load(search); }}>
            <input
              type="search"
              aria-label="Search the notebook"
              placeholder="For example: why did we pick this database?"
              maxLength={400}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (!e.target.value) load();
              }}
            />
            <Button type="submit" disabled={!search.trim()}>Search</Button>
          </form>
          {page.hits ? (
            page.hits.length ? (
              <ul className="memory-lines" aria-label="Found in the notebook">
                {page.hits.map((h, i) => <li key={i}><span className="memory-text">{h.text}<small className="muted">{h.title}, #{h.n}, {h.by}, {day(h.at)}</small></span></li>)}
              </ul>
            ) : <p className="muted">Nothing fits. Milo looks for the words you use, so try another word for it.</p>
          ) : (
            <>
              {shown.map((c) => <Conversation key={c.id} c={c} keep={(out) => void request('notebook.keep', { chatId: c.id, out }).then(() => load()).catch((e: Error) => notify(e.message))} />)}
              {page.conversations.length > shown.length && <Button type="button" onClick={() => setAll(true)}>Show all {page.conversations.length}</Button>}
              {all && page.total > page.conversations.length && <p className="muted">Search finds the {page.total - page.conversations.length} older ones too.</p>}
            </>
          )}
        </>
      )}
    </section>
  );
}
