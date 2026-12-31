import { Clapperboard, GraduationCap, Plug, Repeat, Search, Settings as Gear, SquarePen } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ListedChat } from '../../src/shared/contracts';
import { ChatKindIcon, ChatKindSelect, KIND, ofKind, type ChatFilter } from '../../src/renderer/src/components/ChatKind';
import { Button } from '../../src/renderer/src/components/ui';
import { Milo } from '../../src/renderer/src/mascot/Milo';
import { useMilo } from '../../src/renderer/src/state';
import { usePlace, useWatch } from './bridge';
import { useNews } from './newsApp';
import type { Page } from './pages';
import { useUpdate } from './update';

/** Shown at once; the rest comes with a tap, so that a long history opens as fast as a short one. */
const FIRST = 60;

function dayOf(value: string) {
  const start = new Date().setHours(0, 0, 0, 0);
  const delta = Math.round((start - new Date(value).setHours(0, 0, 0, 0)) / 86_400_000);
  return delta <= 0 ? 'Today' : delta === 1 ? 'Yesterday' : delta < 7 ? 'Previous 7 days' : 'Older';
}
/** Something under the finger that itself moves sideways. */
function slides(target: EventTarget | null) {
  for (let e = target instanceof Element ? target : null; e; e = e.parentElement)
    if (e.matches('input, textarea, dialog') || (e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(e).overflowX))) return true;
  return false;
}

/** The conversations, in a sidebar that slides over the page: with the menu button, or by a swipe to the right anywhere. */
export function Sidebar({ open, setOpen, go, at, children }: { open: boolean; setOpen: (open: boolean) => void; go: (page: Page) => void; at: Page; children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const drawer = useRef<HTMLElement>(null);
  const now = useRef(open);
  now.current = open;
  useEffect(() => {
    const el = frame.current!;
    let from: { x: number; y: number; at: number } | null = null;
    let share: number | null = null;
    const down = (e: TouchEvent) => {
      from = e.touches.length === 1 && !document.querySelector('dialog[open]') && (now.current || !slides(e.target)) ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp } : null;
      share = null;
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const x = e.touches[0].clientX - from.x;
      const y = e.touches[0].clientY - from.y;
      if (share === null) {
        if (Math.abs(x) < 10 && Math.abs(y) < 10) return;
        if (Math.abs(x) < Math.abs(y) * 1.4 || x > 0 === now.current) return void (from = null);
        el.classList.add('is-moving');
      }
      if (e.cancelable) e.preventDefault();
      share = Math.min(1, Math.max(0, (now.current ? 1 : 0) + x / drawer.current!.offsetWidth));
      el.style.setProperty('--out', String(share));
    };
    const up = (e: TouchEvent) => {
      if (share !== null && from) {
        const quick = Math.abs(e.changedTouches[0].clientX - from.x) / Math.max(1, e.timeStamp - from.at) > 0.4;
        setOpen(quick ? !now.current : share > 0.5);
      }
      el.classList.remove('is-moving');
      el.style.removeProperty('--out');
      from = share = null;
    };
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', up);
    el.addEventListener('touchcancel', up);
    return () => {
      el.removeEventListener('touchstart', down);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', up);
      el.removeEventListener('touchcancel', up);
    };
  }, []);
  useEffect(() => {
    // The keyboard goes down when the sidebar comes.
    if (open) (document.activeElement as HTMLElement | null)?.blur();
  }, [open]);
  return (
    <div ref={frame} className={`phone-frame${open ? ' is-open' : ''}`}>
      <div className="phone-under" inert={open}>{children}</div>
      <div className="phone-scrim" aria-hidden="true" onClick={() => setOpen(false)} />
      <aside ref={drawer} className="phone-drawer sidebar" aria-label="Menu" inert={!open} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
        <Menu go={go} at={at} close={() => setOpen(false)} />
      </aside>
    </div>
  );
}

function Menu({ go, at, close }: { go: (page: Page) => void; at: Page; close: () => void }) {
  const { data } = useMilo();
  const { host, link } = usePlace();
  const newer = useUpdate();
  const { value: working } = useWatch('phone.working', undefined);
  const news = useNews();
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const ready = link.at === 'ready';
  const needle = query.trim().toLowerCase();
  const found = useMemo(
    () => data.chats.filter(ofKind(filter)).filter((c) => c.title.toLowerCase().includes(needle)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [data.chats, filter, needle],
  );
  const pinned = found.filter((c) => c.pinned);
  const recent = found.filter((c) => !c.pinned);
  const shown = all ? recent : recent.slice(0, FIRST);
  const states = new Map((ready && working ? working : []).map((w) => [w.chatId, w.state]));
  // The same page again only closes the sidebar.
  const to = (page: Page) => (close(), go(page));
  const row = (chat: ListedChat) => {
    const state = states.get(chat.id);
    const here = at.page === 'chat' && at.id === chat.id;
    return (
      <button key={chat.id} type="button" className={`recent-item${here ? ' active' : ''}`} aria-current={here ? 'page' : undefined} aria-label={`${chat.title}, ${KIND[chat.kind].name}${state === 'asks' ? ', needs you' : state === 'working' ? ', working' : ''}`} onClick={() => to({ page: 'chat', id: chat.id })}>
        <ChatKindIcon kind={chat.kind} size={17} />
        <span>{chat.title}</span>
        {(state === 'asks' || state === 'working') && <b className={`phone-dot is-${state}`} aria-hidden="true" />}
      </button>
    );
  };
  return (
    <>
      <header className="phone-top">
        <Milo face size={2} />
        <span className="wordmark">Milo</span>
      </header>
      <div className="phone-find">
        <Button variant="primary" onClick={() => to({ page: 'start' })}><SquarePen size={18} aria-hidden="true" /> New chat</Button>
        <label className="phone-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" aria-label="Search conversations" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <ChatKindSelect chats={data.chats} value={filter} change={setFilter} />
      </div>
      <section className="phone-scroll phone-chats" aria-label="Conversations">
        {pinned.length > 0 && <h2 className="sidebar-label">Pinned</h2>}
        {pinned.map(row)}
        {shown.map((chat, i) => (
          <div key={chat.id}>
            {(!i || dayOf(shown[i - 1].updatedAt) !== dayOf(chat.updatedAt)) && <h2 className="sidebar-label">{dayOf(chat.updatedAt)}</h2>}
            {row(chat)}
          </div>
        ))}
        {recent.length > shown.length && <Button onClick={() => setAll(true)}>Show {recent.length - shown.length} more</Button>}
        {!found.length && <p className="sidebar-hint">{!ready && !data.chats.length ? 'Your conversations appear here once your computer is connected.' : needle ? `Nothing matches “${query.trim()}”.` : filter === 'all' ? 'Your conversations appear here.' : KIND[filter].none}</p>}
      </section>
      <footer>
        {/* An older Milo on the computer has only the skills. */}
        {ready && (
          <nav className="phone-pages" aria-label="Pages">
            <button type="button" onClick={() => to({ page: 'skills' })}><GraduationCap size={18} aria-hidden="true" /> Skills</button>
            {news && <button type="button" onClick={() => to({ page: 'plugins' })}><Plug size={18} aria-hidden="true" /> Plugins</button>}
            {news && <button type="button" onClick={() => to({ page: 'videos' })}><Clapperboard size={18} aria-hidden="true" /> Videos</button>}
            {news && (
              <button type="button" aria-label={news.asks.length ? `Routines, ${news.asks.length === 1 ? 'one waits' : `${news.asks.length} things wait`} for you` : undefined} onClick={() => to({ page: 'routines' })}>
                <Repeat size={18} aria-hidden="true" /> Routines
                {news.asks.length > 0 && <b className="phone-dot is-asks" aria-hidden="true" />}
              </button>
            )}
          </nav>
        )}
        <button type="button" className="phone-me" onClick={() => to({ page: 'settings' })}>
          <Gear size={20} aria-hidden="true" />
          <span>
            <strong>Settings</strong>
            <small className={ready ? 'is-on' : undefined}>{host ? `${host.name}: ${ready ? 'connected' : 'not connected'}` : 'No computer connected'}</small>
          </span>
          {newer.state !== 'none' && <em>Update</em>}
        </button>
      </footer>
    </>
  );
}
