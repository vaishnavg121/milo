import { useEffect, useState } from 'react';
import { ChevronDown, NotebookText } from 'lucide-react';
import type { VaultAnswer, VaultChat } from '../../../shared/vault';
import { request, useMilo } from '../state';
import { ChatNotice } from './ChatNotice';
import { Button } from './ui';

/** Which notes of the user's vault went along with the last message, and the one question for each Claude or ChatGPT account. */
export function VaultCard({ chatId, turn }: { chatId: string; turn: string }) {
  const { notify } = useMilo();
  const [view, setView] = useState<VaultChat | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(false);
    setView(null);
  }, [chatId]);
  useEffect(() => {
    let live = true;
    const read = () => void request('vault.chat', { chatId }).then((v) => live && setView(v)).catch(() => {});
    read();
    const off = window.milo?.onPush?.((p) => p.type === 'vault' && (!p.chatId || p.chatId === chatId) && read());
    return () => {
      live = false;
      off?.();
    };
  }, [chatId, turn]);
  const facts = view?.facts || [];
  if (!view || (!view.asks && !view.used.length && !facts.length)) return null;
  const asks = view.asks;
  const answer = (to: VaultAnswer) =>
    void request('vault.account', { key: asks!.key, answer: to, chatId }).then(() => {
      setView({ ...view, asks: null });
      notify(to === 'yes' ? `${asks!.name} gets fitting notes from your next message on. You can change it under Settings, Memory.` : `${asks!.name} gets no notes from your vault.`);
    }).catch((e: Error) => notify(e.message));
  return (
    <section className={`memory-cards${open ? ' is-open' : ''}`} aria-label="Your vault">
      {asks && (
        <ChatNotice tone="info" title={`May ${asks.name} read notes of your vault?`}>
          <p>{asks.notes ? `${asks.notes === 1 ? 'One note fits' : `${asks.notes} notes fit`} your message. It went without ${asks.notes === 1 ? 'it' : 'them'}.` : 'This conversation holds some already.'} Milo asks this once for each account.</p>
          <div className="memory-actions">
            <Button type="button" variant="primary" onClick={() => answer('yes')}>Yes, for this account</Button>
            <Button type="button" onClick={() => answer('no')}>No</Button>
          </div>
        </ChatNotice>
      )}
      {view.used.length + facts.length > 0 && (
        <>
          <button type="button" className="memory-line" aria-expanded={open} onClick={() => setOpen(!open)}>
            <NotebookText size={14} aria-hidden="true" />
            <span>{[view.used.length && `${view.used.length === 1 ? '1 note' : `${view.used.length} notes`} from your vault`, facts.length && (facts.length === 1 ? '1 fact about how you work' : `${facts.length} facts about how you work`)].filter(Boolean).join(' and ')}</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          {open && (
            <ul className="vault-used">
              {view.used.map((n) => (
                <li key={n.id}>
                  <button type="button" className="link-button" title="Open in Obsidian" onClick={() => void request('vault.open', { id: n.id }).catch((e: Error) => notify(e.message))}>{n.title}</button>
                  <small className="muted">{[n.from, n.at].filter(Boolean).join(', ')}</small>
                </li>
              ))}
              {facts.map((f) => <li key={f}><span>{f}</span></li>)}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
