import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Check, CircleAlert, KeyRound, PartyPopper, Play, Plug, Wrench, X } from 'lucide-react';
import type { AutoNews } from '../../../shared/auto';
import { request } from '../state';

const ICON = { start: Play, done: Check, fix: Wrench, login: KeyRound, plugin: Plug, 'needs-you': CircleAlert, finished: PartyPopper };
const WORD: Record<AutoNews['kind'], string> = { start: 'Started', done: 'Step done', fix: 'Being repaired', login: 'Sign-in', plugin: 'Your word', 'needs-you': '', finished: '' };
const STAYS = ['login', 'plugin', 'needs-you', 'finished'];
/** What needs the user, or ends a project, stays until they saw it. An agent's answer in a chat does not. */
const stays = (i: Item) => STAYS.includes(i.kind) && (!i.team || i.kind === 'needs-you');
type Item = AutoNews & { chatId: string; project: string; team?: boolean };

/** The project whose stage is on the screen: Milo himself tells its news there, so it needs no popup. */
let watched = '';
const watchers = new Set<() => void>();
const watch = (id: string) => {
  watched = id;
  watchers.forEach((f) => f());
};
export function useOnStage(chatId: string) {
  useEffect(() => {
    watch(chatId);
    return () => watch('');
  }, [chatId]);
}

/**
 * News of Milo's projects while the user is somewhere else in Milo. It has its own place in the sidebar and takes room
 * there, so it never lies over a button. At most three at a time, newest at the bottom.
 */
export function AutoPopups({ open, shown }: { open: (chatId: string, team?: boolean) => void; /** The conversation on the screen: what its agent does is seen there. */ shown?: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const here = useSyncExternalStore((f) => (watchers.add(f), () => void watchers.delete(f)), () => watched);
  useEffect(() => {
    if (here) setItems((all) => all.filter((i) => i.team || i.chatId !== here));
  }, [here]);
  const onScreen = useRef(shown);
  onScreen.current = shown;
  useEffect(() => {
    if (shown) setItems((all) => all.filter((i) => !i.team || i.chatId !== shown));
  }, [shown]);
  const after = useRef(new Date().toISOString());
  useEffect(() => {
    let live = true;
    const read = async () => {
      if (document.visibilityState !== 'visible') return;
      const found = await request('auto.news', { after: after.current }).catch(() => []);
      const fresh = found.flatMap((f) => f.items.map((n) => ({ ...n, chatId: f.chatId, project: f.title, team: f.team }))).sort((a, b) => a.at.localeCompare(b.at));
      if (!live || !fresh.length) return;
      after.current = fresh.at(-1)!.at;
      const unseen = fresh.filter((f) => f.chatId !== (f.team ? onScreen.current : watched));
      if (!unseen.length) return;
      setItems((all) => {
        const next = [...all.filter((i) => !unseen.some((f) => f.chatId === i.chatId && (!f.team || f.kind === 'needs-you') && STAYS.includes(f.kind) && f.kind === i.kind)), ...unseen];
        return [...next.filter(stays).slice(-2), ...next.filter((i) => !stays(i)).slice(-2)].sort((a, b) => a.at.localeCompare(b.at)).slice(-3);
      });
    };
    const t = setInterval(() => void read(), 1500);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);
  const close = (id: string) => setItems((all) => all.filter((i) => i.id !== id));
  return (
    <div className="auto-popups" role="status" aria-live="polite">
      {items.map((i) => <Popup key={i.id} item={i} close={() => close(i.id)} open={() => { close(i.id); open(i.chatId, i.team); }} />)}
    </div>
  );
}
function Popup({ item, close, open }: { item: Item; close: () => void; open: () => void }) {
  const Icon = item.team && item.kind === 'finished' ? Check : ICON[item.kind];
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (stays(item) || over) return;
    const t = setTimeout(close, 6000);
    return () => clearTimeout(t);
  }, [item.id, over]);
  return (
    <article className={`auto-popup is-${item.kind}`} onMouseEnter={() => setOver(true)} onMouseLeave={() => setOver(false)}>
      <Icon size={16} aria-hidden="true" />
      <button type="button" className="auto-popup-body" onClick={open} title={`${WORD[item.kind] ? `${WORD[item.kind]}: ` : ''}${item.title}. Open ${item.project}`}>
        <strong>{WORD[item.kind] ? `${WORD[item.kind]}: ` : ''}{item.title}</strong>
        {item.text && item.kind !== 'start' && <span>{item.text}</span>}
      </button>
      <button type="button" className="auto-popup-close" onClick={close} aria-label="Dismiss"><X size={14} aria-hidden="true" /></button>
    </article>
  );
}
