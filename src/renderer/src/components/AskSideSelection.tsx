import { useEffect, useRef, useState } from 'react';
import { MessagesSquare } from 'lucide-react';

/**
 * "Ask Side Chat" (v0.10.6): select text in a Main Chat message (prose, code, a table, a formula) and
 * a small button appears beside it. It prepares the excerpt, with its source, in the Side Chat draft
 * and opens Side Chat; nothing is sent and Main Chat is not interrupted.
 */
export function AskSideSelection({ root, onAsk }: { root: HTMLElement | null; onAsk: (excerpt: string, source: string) => void }) {
  const [place, setPlace] = useState<{ x: number; y: number; text: string; source: string } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!root) return;
    const read = () => {
      const sel = window.getSelection();
      const text = sel?.toString().trim() || '';
      if (!sel || sel.rangeCount === 0 || text.length < 2) return setPlace(null);
      const range = sel.getRangeAt(0);
      const node = range.commonAncestorContainer instanceof Element ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
      const message = node?.closest('.message');
      // Only text inside this conversation's own messages (not the composer, not Side Chat).
      if (!message || !root.contains(message) || node?.closest('textarea, input, [contenteditable="true"]')) return setPlace(null);
      const author = message.querySelector('.message-meta strong, .message-meta .message-author')?.textContent?.trim() || 'a message';
      const r = range.getBoundingClientRect();
      if (!r.width && !r.height) return setPlace(null);
      const x = Math.min(Math.max(8, r.right - 120), document.documentElement.clientWidth - 160);
      const y = r.top > 48 ? r.top - 40 : r.bottom + 8;
      setPlace({ x, y, text: text.slice(0, 8000), source: author === 'You' ? 'your message' : author });
    };
    const up = () => requestAnimationFrame(read);
    const key = (e: KeyboardEvent) => (e.shiftKey || e.key === 'Escape' ? requestAnimationFrame(read) : undefined);
    const scroll = () => setPlace(null);
    root.addEventListener('mouseup', up);
    document.addEventListener('keyup', key);
    root.addEventListener('scroll', scroll, true);
    const change = () => {
      if (!window.getSelection()?.toString().trim()) setPlace(null);
    };
    document.addEventListener('selectionchange', change);
    return () => {
      root.removeEventListener('mouseup', up);
      document.removeEventListener('keyup', key);
      root.removeEventListener('scroll', scroll, true);
      document.removeEventListener('selectionchange', change);
    };
  }, [root]);
  if (!place) return null;
  return (
    <button
      ref={button}
      type="button"
      className="ask-side-button"
      style={{ left: place.x, top: place.y }}
      // Keep the selection while clicking.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        onAsk(place.text, place.source);
        setPlace(null);
      }}
      title="Prepare this excerpt in Side Chat (nothing is sent)"
    >
      <MessagesSquare size={14} aria-hidden="true" /> Ask Side Chat
    </button>
  );
}
