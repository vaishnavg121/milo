import { useEffect, useState } from 'react';
import { ChevronDown, Lightbulb } from 'lucide-react';
import type { MemoryView } from '../../../shared/projectMemory';
import { request, useMilo } from '../state';
import { ChatNotice } from './ChatNotice';
import { Button } from './ui';

/** What the last answer added to the project's memory, and lasting rules an agent would like to keep. Nothing becomes a rule without a yes. */
export function MemoryCard({ chatId, turn }: { chatId: string; /** Changes when an answer has ended. */ turn: string }) {
  const { notify } = useMilo();
  const [view, setView] = useState<MemoryView | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [chatId]);
  useEffect(() => {
    let live = true;
    const read = () => {
      if (document.visibilityState === 'visible') void request('memory.state', { chatId }).then((v) => live && setView(v)).catch(() => {});
    };
    read();
    const t = setInterval(read, 5000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [chatId, turn]);
  const act = (work: Promise<MemoryView>, done?: string) =>
    void work.then((v) => {
      setView(v);
      if (done) notify(done);
    }).catch((e: Error) => notify(e.message));
  if (!view || (!view.proposals.length && !view.saved)) return null;
  const asks = view.proposals.length;
  const lines = view.saved?.lines.length || 0;
  // The memory works in the background: one quiet line until the user wants to see more.
  const line = [asks ? `${asks} ${asks === 1 ? 'suggestion' : 'suggestions'} for Milo to remember` : '', lines ? `${lines} ${lines === 1 ? 'thing' : 'things'} noted` : ''].filter(Boolean).join(' · ');
  return (
    <section className={`memory-cards${open ? ' is-open' : ''}`} aria-label="Memory">
      <button type="button" className="memory-line" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Lightbulb size={14} aria-hidden="true" />
        <span>{line}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && view.proposals.map((p) => (
        <ChatNotice key={p.id} tone="info" title={p.about === 'user' ? 'Should Milo remember this about you, in every project?' : `Should every agent in ${view.project} follow this?`}>
          <p>{p.text}</p>
          <div className="memory-actions">
            <Button type="button" variant="primary" onClick={() => act(request('memory.answer', { chatId, id: p.id, yes: true }), p.about === 'user' ? 'Saved. You can change it under Settings, Memory.' : 'Saved as a rule of this project.')}>Remember it</Button>
            <Button type="button" onClick={() => act(request('memory.answer', { chatId, id: p.id, yes: false }))}>No</Button>
            <small className="muted">Suggested by {p.by}</small>
          </div>
        </ChatNotice>
      ))}
      {open && view.saved && (
        <ChatNotice tone="info" title={view.project ? 'Saved to this project’s memory' : 'Saved to the main notebook'}>
          <ul>{view.saved.lines.map((l) => <li key={l}>{l}</li>)}</ul>
          <div className="memory-actions">
            <Button type="button" onClick={() => act(request('memory.saved', { chatId, action: 'undo' }))}>Undo</Button>
            <Button type="button" variant="ghost" onClick={() => act(request('memory.saved', { chatId, action: 'close' }))}>Close</Button>
          </div>
        </ChatNotice>
      )}
    </section>
  );
}
