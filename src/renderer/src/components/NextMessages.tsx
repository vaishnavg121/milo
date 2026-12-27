import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, CornerDownRight, LoaderCircle, Paperclip, Pencil, X } from 'lucide-react';
import type { NextView } from '../../../shared/nextMessages';
import { request } from '../state';
import { attachmentsChanged } from './AttachmentTray';

const NONE: NextView = { items: [], held: '', sending: null };

/** The messages that wait behind the agent of this conversation. `sent` runs when Milo has sent one of them. */
export function useNextMessages(chatId: string | undefined, sent: () => void) {
  const [view, setView] = useState<NextView>(NONE);
  const [error, setError] = useState('');
  const onSent = useRef(sent);
  onSent.current = sent;
  useEffect(() => {
    setView(NONE);
    setError('');
    if (!chatId) return;
    let live = true;
    const read = () => void request('next.view', { chatId }).then((v) => live && setView(v)).catch(() => {});
    read();
    const off = window.milo?.onPush((p) => {
      if (p.type !== 'next' || p.chatId !== chatId) return;
      read();
      if (p.sent) onSent.current();
    });
    return () => {
      live = false;
      off?.();
    };
  }, [chatId]);
  const act = useCallback(async <T,>(work: () => Promise<T>) => {
    setError('');
    try {
      return await work();
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  return {
    view,
    error,
    /** True when it waits now, so the message box can be emptied. */
    add: async (text: string, workspaceId?: string, attachments: string[] = []) => {
      const next = await act(() => request('next.add', { chatId: chatId!, text, ...(workspaceId ? { workspaceId } : {}), ...(attachments.length ? { attachments } : {}) }));
      if (next) setView(next);
      if (next && attachments.length) attachmentsChanged();
      return Boolean(next);
    },
    take: async (id: string, edit: boolean) => {
      const taken = await act(() => request('next.take', { chatId: chatId!, id, edit }));
      if (!taken) return null;
      setView(taken.view);
      if (edit) attachmentsChanged();
      return taken.text;
    },
    send: async () => {
      const next = await act(() => request('next.send', { chatId: chatId! }));
      if (next) setView(next);
    },
  };
}

/** Above the message box: what goes to the agent next. */
export function NextMessages({ next, live, edit }: { next: ReturnType<typeof useNextMessages>; live: boolean; /** Puts a message back into the box. */ edit: (text: string) => void }) {
  const { view, error } = next;
  if (!view.items.length && !error) return null;
  return (
    <div className="next-messages" role="group" aria-label="Next messages">
      {view.items.length > 0 && (
        <div className="next-head">
          <span role="status">{view.sending ? 'On its way to the agent.' : view.held && !live ? `Still waiting. ${view.held}` : view.items.length === 1 ? 'Goes when the agent is done' : 'Go one after the other when the agent is done'}</span>
          {!live && !view.sending && (
            <button type="button" className="next-send" onClick={() => void next.send()}>
              <ArrowUp size={14} aria-hidden="true" /> Send now
            </button>
          )}
        </div>
      )}
      {view.items.length > 0 && (
        <ul>
          {view.items.map((item) => (
            <li key={item.id}>
              {view.sending === item.id ? <LoaderCircle size={15} className="spin" aria-hidden="true" /> : <CornerDownRight size={15} aria-hidden="true" />}
              <span className="next-text" title={item.text}>{item.text}</span>
              {item.attachments.length > 0 && (
                <span className="next-files" title={item.attachments.map((a) => a.name).join(', ')}>
                  <Paperclip size={13} aria-hidden="true" /> {item.attachments.length}
                </span>
              )}
              <button type="button" aria-label="Edit this message" title="Edit" disabled={view.sending === item.id} onClick={() => void next.take(item.id, true).then((text) => text !== null && edit(text))}>
                <Pencil size={14} aria-hidden="true" />
              </button>
              <button type="button" aria-label="Remove this message" title="Remove" disabled={view.sending === item.id} onClick={() => void next.take(item.id, false)}>
                <X size={15} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="inline-error" role="alert">{error}</p>}
    </div>
  );
}
