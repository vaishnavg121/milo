import { useEffect, useState } from 'react';
import type { MemoryView } from '../../../shared/projectMemory';
import { request, useMilo } from '../state';
import { ChatNotice } from './ChatNotice';
import { Button } from './ui';

/** What the last answer added to the project's memory, and lasting rules an agent would like to keep. Nothing becomes a rule without a yes. */
export function MemoryCard({ chatId, turn }: { chatId: string; /** Changes when an answer has ended. */ turn: string }) {
  const { notify } = useMilo();
  const [view, setView] = useState<MemoryView | null>(null);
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
  return (
    <section className="memory-cards" aria-label="Memory">
      {view.proposals.map((p) => (
        <ChatNotice key={p.id} tone="info" title={p.about === 'user' ? 'Should Milo remember this about you, in every project?' : `Should every agent in ${view.project} follow this?`}>
          <p>{p.text}</p>
          <div className="memory-actions">
            <Button type="button" variant="primary" onClick={() => act(request('memory.answer', { chatId, id: p.id, yes: true }), p.about === 'user' ? 'Saved. You can change it under Settings, Memory.' : 'Saved as a rule of this project.')}>Remember it</Button>
            <Button type="button" onClick={() => act(request('memory.answer', { chatId, id: p.id, yes: false }))}>No</Button>
            <small className="muted">Suggested by {p.by}</small>
          </div>
        </ChatNotice>
      ))}
      {view.saved && (
        <ChatNotice tone="info" title={view.project ? 'Saved to this project’s memory' : 'Saved to the main notebook'}>
          <details>
            <summary>{view.saved.lines.length === 1 ? '1 thing' : `${view.saved.lines.length} things`}</summary>
            <ul>{view.saved.lines.map((l) => <li key={l}>{l}</li>)}</ul>
          </details>
          <div className="memory-actions">
            <Button type="button" onClick={() => act(request('memory.saved', { chatId, action: 'undo' }))}>Undo</Button>
            <Button type="button" variant="ghost" onClick={() => act(request('memory.saved', { chatId, action: 'close' }))}>Close</Button>
          </div>
        </ChatNotice>
      )}
    </section>
  );
}
