import { Clapperboard, FolderInput, FolderPlus, GraduationCap, House, MessageSquarePlus, MessagesSquare, MoreHorizontal, Orbit, PenLine, Pin, PinOff, Plug, Repeat, Search, Settings as Gear, SquarePen, Trash2, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ListedChat } from '../../src/shared/contracts';
import type { ChatFolder } from '../../src/shared/folders';
import type { ShareView } from '../../src/shared/share';
import { FolderName, FolderRow, MoveToFolder, sorted, useOpenFolders } from '../../src/renderer/src/components/ChatFolders';
import { ChatKindIcon, ChatKindSelect, KIND, ofKind, type ChatFilter } from '../../src/renderer/src/components/ChatKind';
import { IncognitoButton, useIncognito } from '../../src/renderer/src/components/Incognito';
import { Button, Dialog } from '../../src/renderer/src/components/ui';
import { Milo } from '../../src/renderer/src/mascot/Milo';
import { request, useMilo } from '../../src/renderer/src/state';
import { tell, usePlace, useWatch } from './bridge';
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
    if (e.matches('input, textarea, dialog, canvas.brain-view') || (e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(e).overflowX))) return true;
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
  const { attempt, data, refresh } = useMilo();
  const { host, link } = usePlace();
  const newer = useUpdate();
  const { value: working } = useWatch('phone.working', undefined);
  const news = useNews();
  const { value: shares } = useWatch('share.view' as never, undefined as never) as { value: ShareView | null };
  // The note in a conversation that others read hears of it here.
  useEffect(() => void (shares && tell({ type: 'share' })), [shares]);
  const answered = shares?.mine.filter((m) => m.answers) || [];
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const ready = link.at === 'ready';
  const told = host ? `${host.name}: ${ready ? 'connected' : 'not connected'}.` : 'no computer connected.';
  const needle = query.trim().toLowerCase();
  const found = useMemo(
    () => data.chats.filter(ofKind(filter)).filter((c) => c.title.toLowerCase().includes(needle)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [data.chats, filter, needle],
  );
  const parts = sorted(found, data);
  // A search looks into the folders too, and shows what it found in one list.
  const { pinned, recent } = needle ? { pinned: [], recent: found } : parts;
  const shown = all ? recent : recent.slice(0, FIRST);
  const opened = useOpenFolders();
  const [naming, setNaming] = useState<{ folder?: ChatFolder } | null>(null);
  const [acting, setActing] = useState<{ chat: string } | { folder: string } | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const chatOf = (id: string | null) => data.chats.find((c) => c.id === id);
  const actor = acting && 'chat' in acting ? chatOf(acting.chat) : undefined;
  const actedFolder = acting && 'folder' in acting ? data.folders?.find((f) => f.id === acting.folder) : undefined;
  const movingChat = chatOf(moving);
  const change = (work: () => Promise<unknown>) => {
    setActing(null);
    void attempt(async () => {
      await work();
      await refresh();
    });
  };
  const startIn = (f: ChatFolder) => {
    setActing(null);
    opened.set(f.id, true);
    void attempt(async () => to({ page: 'chat', id: (await request('chat.create', { draft: true, fresh: true, folder: f.id })).id }));
  };
  const folderRow = (f: ChatFolder) => (
    <div key={f.id} className="folder-block">
      <div className={`sidebar-folder-head${ready && opened.pill(f.id) ? ' has-pill' : ''}`}>
        <FolderRow
          folder={f} here={(at.page === 'folder' && at.id === f.id) || (!opened.isOpen(f.id) && at.page === 'chat' && parts.inside(f).some((c) => c.id === at.id))} chats={parts.inside(f)} open={opened.isOpen(f.id)} toggle={() => opened.click(f.id)} row={(c) => row(c)}
          pill={ready && opened.pill(f.id) && (
            <div className="folder-pill" role="group" aria-label={f.name}>
              <button type="button" aria-label={`Home page of ${f.name}`} onClick={() => to({ page: 'folder', id: f.id })}><House size={17} aria-hidden="true" /></button>
              <button type="button" aria-label={`New chat in ${f.name}`} onClick={() => startIn(f)}><MessageSquarePlus size={17} aria-hidden="true" /></button>
              <button type="button" aria-label={`Actions for the folder ${f.name}`} onClick={() => setActing({ folder: f.id })}><MoreHorizontal size={17} aria-hidden="true" /></button>
            </div>
          )}
        />
      </div>
    </div>
  );
  // The pill grows only when it has something to say, and "New chat" makes room for it.
  const wide = newer.state !== 'none' || Boolean(host && link.at === 'away');
  const states = new Map((ready && working ? working : []).map((w) => [w.chatId, w.state]));
  const incognito = useIncognito((id) => to({ page: 'chat', id }));
  // The same page again only closes the sidebar.
  const to = (page: Page) => (close(), go(page));
  const row = (chat: ListedChat) => {
    const state = states.get(chat.id);
    const here = at.page === 'chat' && at.id === chat.id;
    return (
      <button key={chat.id} type="button" className={`recent-item${here ? ' selected' : ''}`} aria-current={here ? 'page' : undefined} aria-label={`${chat.title}, ${KIND[chat.kind].name}${state === 'asks' ? ', needs you' : state === 'working' ? ', working' : ''}`} onClick={() => to({ page: 'chat', id: chat.id })} onContextMenu={(e) => { if (!ready || !data.folders) return; e.preventDefault(); setActing({ chat: chat.id }); }}>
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
      {/* An older Milo on the computer has only the skills. */}
      {ready && (
        <nav className="phone-pages" aria-label="Pages">
          <button type="button" onClick={() => to({ page: 'skills' })}><GraduationCap size={18} aria-hidden="true" /> Skills</button>
          {news && <button type="button" onClick={() => to({ page: 'plugins' })}><Plug size={18} aria-hidden="true" /> Plugins</button>}
          {news && <button type="button" onClick={() => to({ page: 'videos' })}><Clapperboard size={18} aria-hidden="true" /> Videos</button>}
          {news && <button type="button" onClick={() => to({ page: 'brain' })}><Orbit size={18} aria-hidden="true" /> Second brain</button>}
          {news && (
            <button type="button" aria-label={news.asks.length ? `Routines, ${news.asks.length === 1 ? 'one waits' : `${news.asks.length} things wait`} for you` : undefined} onClick={() => to({ page: 'routines' })}>
              <Repeat size={18} aria-hidden="true" /> Routines
              {news.asks.length > 0 && <b className="phone-dot is-asks" aria-hidden="true" />}
            </button>
          )}
        </nav>
      )}
      <section className="phone-scroll phone-chats" aria-label="Conversations">
        {!needle && pinned.length + parts.pinnedFolders.length > 0 && <h2 className="sidebar-label">Pinned</h2>}
        {pinned.map(row)}
        {!needle && parts.pinnedFolders.map(folderRow)}
        {!needle && data.folders && data.chats.length > 0 && (
          <h2 className="sidebar-label folders-label">
            Folders
            {ready && <button type="button" aria-label="New folder" onClick={() => setNaming({})}><FolderPlus size={18} aria-hidden="true" /></button>}
          </h2>
        )}
        {!needle && parts.folders.map(folderRow)}
        {!needle && ready && shares && shares.theirs.length + answered.length > 0 && <h2 className="sidebar-label">Shared with you</h2>}
        {!needle && ready && [...answered, ...(shares?.theirs || [])].map((s) => (
          <button key={s.box} type="button" className={`recent-item${at.page === 'shared' && at.id === s.box ? ' selected' : ''}`} aria-current={at.page === 'shared' && at.id === s.box ? 'page' : undefined} aria-label={`${s.title}, ${'by' in s ? `from ${s.by}` : 'answers to yours'}${s.news ? ', new' : ''}`} onClick={() => to({ page: 'shared', id: s.box })}>
            {'by' in s ? <Users size={17} aria-hidden="true" /> : <MessagesSquare size={17} aria-hidden="true" />}
            <span>{s.title}</span>
            {s.news && <i className="share-news" aria-hidden="true" />}
          </button>
        ))}
        {shown.map((chat, i) => (
          <div key={chat.id}>
            {(!i || dayOf(shown[i - 1].updatedAt) !== dayOf(chat.updatedAt)) && <h2 className="sidebar-label">{dayOf(chat.updatedAt)}</h2>}
            {row(chat)}
          </div>
        ))}
        {recent.length > shown.length && <Button onClick={() => setAll(true)}>Show {recent.length - shown.length} more</Button>}
        {!found.length && <p className="sidebar-hint">{!ready && !data.chats.length ? 'Your conversations appear here once your computer is connected.' : needle ? `Nothing matches “${query.trim()}”.` : filter === 'all' ? 'Your conversations appear here.' : KIND[filter].none}</p>}
      </section>
      <footer className="phone-foot">
        <div className="phone-find">
          <label className="phone-search">
            <Search size={16} aria-hidden="true" />
            <input type="search" aria-label="Search conversations" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <ChatKindSelect chats={data.chats} value={filter} change={setFilter} />
        </div>
        <div className={`phone-bottom${wide ? ' is-wide' : ''}`}>
          <Button variant="primary" aria-label="New chat" onClick={() => to({ page: 'start' })}><SquarePen size={20} aria-hidden="true" /> <span>New chat</span></Button>
          {ready && incognito && <IncognitoButton incognito={incognito} here={at.page === 'chat' && at.id === incognito.id} size={28} />}
          <button type="button" className="phone-me" aria-label={`Settings, ${told}`} onClick={() => to({ page: 'settings' })}>
            <Gear size={21} aria-hidden="true" />
            <span>
              <strong>Settings</strong>
              <small>{newer.state !== 'none' ? 'New version of this app' : ready ? 'Connected' : host ? 'Computer not connected' : 'No computer yet'}</small>
            </span>
            {newer.state !== 'none' ? <em>Update</em> : <i className={ready ? 'is-on' : undefined} aria-hidden="true" />}
          </button>
        </div>
      </footer>
      {naming && <FolderName folder={naming.folder} close={() => setNaming(null)} />}
      {movingChat && <MoveToFolder chat={movingChat} close={() => setMoving(null)} made={(id) => opened.set(id, true)} />}
      {actor && (
        <Dialog title={actor.title} close={() => setActing(null)}>
          <div className="folder-choice">
            <button type="button" onClick={() => change(() => request('chat.update', { id: actor.id, pinned: !actor.pinned }))}>{actor.pinned ? <PinOff size={17} aria-hidden="true" /> : <Pin size={17} aria-hidden="true" />} <span>{actor.pinned ? 'Unpin chat' : 'Pin chat'}</span></button>
            <button type="button" onClick={() => (setActing(null), setMoving(actor.id))}><FolderInput size={17} aria-hidden="true" /> <span>Move to folder</span></button>
          </div>
        </Dialog>
      )}
      {actedFolder && (
        <Dialog title={actedFolder.name} close={() => setActing(null)}>
          <div className="folder-choice">
            <button type="button" onClick={() => (setActing(null), to({ page: 'folder', id: actedFolder.id }))}><House size={17} aria-hidden="true" /> <span>Home page</span></button>
            <button type="button" onClick={() => startIn(actedFolder)}><MessageSquarePlus size={17} aria-hidden="true" /> <span>New chat in this folder</span></button>
            <button type="button" onClick={() => change(() => request('folder.pin', { id: actedFolder.id, pinned: !actedFolder.pinned }))}>{actedFolder.pinned ? <PinOff size={17} aria-hidden="true" /> : <Pin size={17} aria-hidden="true" />} <span>{actedFolder.pinned ? 'Unpin folder' : 'Pin folder'}</span></button>
            <button type="button" onClick={() => (setActing(null), setNaming({ folder: actedFolder }))}><PenLine size={17} aria-hidden="true" /> <span>Rename folder</span></button>
            <button type="button" onClick={() => change(() => request('folder.remove', { id: actedFolder.id }))}><Trash2 size={17} aria-hidden="true" /> <span>Remove folder, keep its chats</span></button>
          </div>
        </Dialog>
      )}
    </>
  );
}
