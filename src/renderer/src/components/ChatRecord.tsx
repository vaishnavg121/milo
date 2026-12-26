import { Check, RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { POINT_LABEL, type Point, type PointChange, type PointKind, type Unfinished } from '../../../shared/notebook';
import { request, useMilo } from '../state';
import { ChatNotice } from './ChatNotice';
import { MemoryLine } from './MemorySettings';
import { Button, Dialog } from './ui';

const KINDS = Object.keys(POINT_LABEL) as PointKind[];

/** What was decided, corrected, turned down and left open in one conversation. */
export function ChatRecord({ chatId }: { chatId: string }) {
  const { notify } = useMilo();
  const [points, setPoints] = useState<Point[] | null>(null);
  const [kind, setKind] = useState<PointKind>('open');
  const [text, setText] = useState('');
  const act = (work: Promise<Point[]>) => work.then((p) => (setPoints(p), true)).catch((e: Error) => (notify(e.message), false));
  useEffect(() => void act(request('record.points', { chatId })), [chatId]);
  const change = (c: PointChange) => act(request('record.change', { chatId, change: c }));
  if (!points) return null;
  const past = points.filter((p) => p.state !== 'holds');
  const line = (p: Point) => {
    const name = p.text.slice(0, 40);
    return (
      <MemoryLine
        key={p.id}
        text={p.text}
        about={[p.state === 'done' && 'Done', p.state === 'outdated' && 'No longer true', p.by === 'You' && !p.n ? 'Added by you' : p.by, p.n && `#${p.n}`, new Date(p.at).toLocaleDateString()].filter(Boolean).join(', ')}
        edit={p.state === 'holds' ? (next) => void change({ action: 'edit', id: p.id, text: next }) : undefined}
        remove={() => void change({ action: 'remove', id: p.id })}
        extra={
          p.state !== 'holds' ? (
            <Button type="button" variant="ghost" aria-label={`Bring back: ${name}`} title="Bring back" onClick={() => void change({ action: 'state', id: p.id, state: 'holds' })}><RotateCcw size={16} aria-hidden="true" /></Button>
          ) : p.kind === 'open' ? (
            <Button type="button" variant="ghost" aria-label={`Done: ${name}`} title="Done" onClick={() => void change({ action: 'state', id: p.id, state: 'done' })}><Check size={16} aria-hidden="true" /></Button>
          ) : (
            <Button type="button" variant="ghost" aria-label={`No longer true: ${name}`} title="No longer true" onClick={() => void change({ action: 'state', id: p.id, state: 'outdated' })}><X size={16} aria-hidden="true" /></Button>
          )
        }
      />
    );
  };
  return (
    <div className="chat-record">
      {!points.length && <p className="muted">Nothing yet. Milo fills this while you work: your corrections, what was decided or turned down, and what is left to do.</p>}
      {KINDS.map((k) => [k, points.filter((p) => p.kind === k && p.state === 'holds')] as const).filter(([, all]) => all.length).map(([k, all]) => (
        <section key={k} className="memory-part" aria-label={POINT_LABEL[k]}>
          <h3>{POINT_LABEL[k]}</h3>
          <ul className="memory-lines">{all.map(line)}</ul>
        </section>
      ))}
      {past.length > 0 && (
        <details className="notebook-conversation">
          <summary>Done or no longer true ({past.length})</summary>
          <ul className="memory-lines">{past.map(line)}</ul>
        </details>
      )}
      <form
        className="memory-form"
        onSubmit={(e) => {
          e.preventDefault();
          void change({ action: 'add', kind, text }).then((ok) => ok && setText(''));
        }}
      >
        <select aria-label="Kind of line" value={kind} onChange={(e) => setKind(e.target.value as PointKind)}>
          {KINDS.map((k) => <option key={k} value={k}>{POINT_LABEL[k]}</option>)}
        </select>
        <input aria-label="New line" placeholder="Add something yourself" maxLength={400} value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" disabled={!text.trim()}>Add</Button>
      </form>
    </div>
  );
}
export function ChatRecordDialog({ chatId, close }: { chatId: string; close: () => void }) {
  return (
    <Dialog title="Decisions and open work" close={close} wide>
      <div className="dialog-form">
        <p className="muted">The next agent of this conversation gets this, so it does not repeat what you turned down.</p>
        <ChatRecord chatId={chatId} />
      </div>
    </Dialog>
  );
}

/** What was left open, when the user comes back after a while. */
export function UnfinishedCard({ chatId, turn, goOn, showAll }: { chatId: string; turn: string; goOn: (text: string) => void; showAll: () => void }) {
  const [view, setView] = useState<Unfinished>(null);
  useEffect(() => {
    let live = true;
    setView(null);
    void request('record.unfinished', { chatId }).then((v) => live && setView(v)).catch(() => {});
    return () => void (live = false);
  }, [chatId, turn]);
  if (!view) return null;
  const close = () => {
    setView(null);
    void request('record.close', { chatId, last: view.last }).catch(() => {});
  };
  const few = view.points.slice(0, 4);
  return (
    <section className="memory-cards" aria-label="Unfinished work">
      <ChatNotice tone="info" title="Still open from last time">
        <ul>{few.map((p) => <li key={p.id}>{p.text}</li>)}</ul>
        {view.points.length > few.length && <p className="muted">and {view.points.length - few.length} more</p>}
        <div className="memory-actions">
          <Button type="button" variant="primary" onClick={() => { goOn(`Go on with what is still open here:\n${view.points.map((p) => `- ${p.text}`).join('\n')}`); close(); }}>Go on with it</Button>
          <Button type="button" onClick={showAll}>Show all</Button>
          <Button type="button" variant="ghost" onClick={close}>Close</Button>
        </div>
      </ChatNotice>
    </section>
  );
}
