import { createContext, useContext, useEffect, useState } from 'react';
import { request } from './state';

/**
 * The conversation a piece of UI belongs to (v0.10.6). Images and files an agent mentions are read
 * from that conversation's own folder (its project, or its private folder), not from whichever
 * folder is open in the tools.
 */
export const ChatScope = createContext<string | null>(null);
export const useChatScope = () => useContext(ChatScope);

// One lookup per conversation, refreshed when its project changes.
const roots = new Map<string, Promise<string | null>>();
/** What they said, so that a card that comes later has its short names at once. */
const known = new Map<string, string | null>();
if (typeof window !== 'undefined')
  window.addEventListener('milo:project-changed', (e) => roots.delete((e as CustomEvent<{ chatId: string }>).detail?.chatId));

/** The conversation's project folder (null without a project). */
export function useConversationRoot(chatId: string | null) {
  const [root, setRoot] = useState<string | null>(() => (chatId && known.get(chatId)) || null);
  useEffect(() => {
    if (!chatId) return setRoot(null);
    let live = true;
    if (!roots.has(chatId)) roots.set(chatId, request('project.forChat', { chatId }).then((p) => (p.kind === 'folder' ? p.path : null)).catch(() => null));
    void roots.get(chatId)!.then((r) => (known.set(chatId, r), live && setRoot(r)));
    return () => void (live = false);
  }, [chatId]);
  return root;
}

/** Paths in the conversation's folder, the folder open in the tools, or Milo's private folder are shown relative. */
export function relativeTo(p: string, ...bases: (string | null | undefined)[]) {
  const normal = p.replace(/\\/g, '/');
  for (const base of bases) {
    const root = base?.replace(/[\\/]+$/, '').replace(/\\/g, '/').toLowerCase();
    if (root && normal.toLowerCase().startsWith(`${root}/`)) return normal.slice(root.length + 1);
  }
  const isolated = normal.match(/^.*\/cli-runtimes\/sessions\/[0-9a-f-]{8,64}\/(.+)$/i);
  return isolated ? isolated[1] : p;
}
