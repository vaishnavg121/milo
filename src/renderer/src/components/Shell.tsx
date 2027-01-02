import { SidebarMenu } from './SidebarMenu';
import { useRef, useState, useEffect, useLayoutEffect } from 'react';
import {
  Bot,
  Puzzle,
  ChevronRight,
  Folder,
  FolderPlus,
  House,
  GraduationCap,
  Orbit,
  Clapperboard,
  Repeat,
  MessageSquarePlus,
  MessagesSquare,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  MoreHorizontal,
  Search,
  Settings2,
  Square,
  X,
  Copy,
  Users,
} from 'lucide-react';
import { Milo } from '../mascot/Milo';
import { IncognitoButton, useIncognito } from './Incognito';
import { ChatKindIcon, ChatKindSelect, KIND, ofKind, type ChatFilter } from './ChatKind';
import { ShareDialog, useShares } from './Sharing';
import { SharePageDialog } from './SharePage';
import type { ListedChat } from '../../../shared/contracts';
import { FolderName, FolderRow, MoveToFolder, sorted, useOpenFolders } from './ChatFolders';
import type { ChatFolder } from '../../../shared/folders';
import type { ShareGroup } from '../../../shared/share';
import { IconButton, Button, Dialog } from './ui';
import { MediaNews } from './MediaSettings';
import { UpdateNews } from './MiloUpdate';
import { request, useMilo, type Route } from '../state';
import { useAtWork } from '../atWork';

type Props = {
  /** What happened in projects that are not on the screen. */
  news?: React.ReactNode;
  route: Route;
  navigate: (route: Route) => void;
  /** With a folder: the chat belongs to it from the start. */
  newChat: (folder?: string) => void;
  search: () => void;
  openSidebarSettings?:()=>void;
};
const CHAT_DRAG = 'application/x-milo-chat';
export function Shell({ route, navigate, newChat, search, openSidebarSettings, news }: Props) {
  const incognito = useIncognito((id) => navigate({ page: 'chat', id }));
  const { data, info, refresh, attempt } = useMilo(),
    mode =
      data.preferences.sidebarMode ||
      (data.preferences.sidebarCollapsed ? 'collapsed' : 'expanded');
  const [peek, setPeek] = useState(false),
    [layoutMenu, setLayoutMenu] = useState<{ x: number; y: number; project?: string; folder?: ChatFolder } | null>(null);
  const collapsed = mode !== 'expanded' && !peek;
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    dragging = useRef(false),
    aside = useRef<HTMLElement>(null);
  const clearTimer = () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
  };
  function hover(open: boolean) {
    clearTimer();
    if (mode !== 'hover' || dragging.current || document.querySelector('.dock-canvas[data-dragging]')) return;
    hoverTimer.current = setTimeout(() => {if(!dragging.current&&!document.querySelector('.dock-canvas[data-dragging]'))setPeek(open);}, open ? 160 : 280);
  }
  const setMode = (next: 'expanded' | 'collapsed' | 'hover') =>
    void attempt(async () => {
      setPeek(false);
      await request('preferences.update', { sidebarMode: next });
      await refresh();
    });
  useEffect(() => {
    setPeek(false);
    clearTimer();
  }, [mode]);
  useEffect(() => {
    const start = () => {
        dragging.current = true;
        clearTimer();
        setPeek(false);
      },
      end = () => {
        dragging.current = false;
      };
    document.addEventListener('dragstart', start);
    document.addEventListener('dragend', end);
    document.addEventListener('drop', end);
    return () => {
      clearTimer();
      document.removeEventListener('dragstart', start);
      document.removeEventListener('dragend', end);
      document.removeEventListener('drop', end);
    };
  }, []);
  useEffect(() => {
    if (peek)
      aside.current?.querySelector('.recent-item.selected')?.scrollIntoView({ block: 'nearest' });
  }, [peek]);
  const atWork = useAtWork();
  const [menu, setMenu] = useState<string | null>(null),
    [rename, setRename] = useState<{ id: string; title: string } | null>(null);
  // The menu lies above everything: in a low window the list is lower than the menu, and would cut it off.
  useLayoutEffect(() => {
    const row = menu && aside.current?.querySelector(`[data-row="${CSS.escape(menu)}"]`);
    const box = row && row.querySelector<HTMLElement>('.sidebar-context');
    if (!box) return;
    const list = row.closest('.sidebar-scroll')!;
    const place = () => {
      const at = row.getBoundingClientRect(),
        end = list.getBoundingClientRect().bottom,
        high = box.offsetHeight;
      const below = at.bottom + high <= end;
      box.classList.toggle('opens-up', !below);
      box.style.top = `${Math.max(8, below ? at.bottom : Math.min(at.top, end) - high)}px`;
      box.style.left = `${at.right - box.offsetWidth}px`;
    };
    if (!box.matches(':popover-open')) box.showPopover();
    place();
    list.addEventListener('scroll', place);
    window.addEventListener('resize', place);
    return () => {
      list.removeEventListener('scroll', place);
      window.removeEventListener('resize', place);
    };
    // A new title or message moves the conversation to the top, and its open menu with it.
  }, [menu, data.chats]);
  useEffect(() => {
    if (!menu) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(null);
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [menu]);
  const update = (id: string, input: { pinned?: boolean; title?: string }) =>
    attempt(async () => {
      await request('chat.update', { id, ...input });
      await refresh();
    });
  // Every conversation is shown whenever Milo starts; the choice holds until it is closed.
  const [filter, setFilter] = useState<ChatFilter>('all');
  const shown = data.chats.filter(ofKind(filter));
  const { pinned, pinnedFolders, folders, inside, recent } = sorted(shown, data);
  const hasPinned = pinned.length > 0 || pinnedFolders.length > 0 || data.projects.some((p) => p.pinned);
  const opened = useOpenFolders();
  const [shares] = useShares();
  const [sharing, setSharing] = useState<{ id: string; title: string; group?: ShareGroup } | null>(null);
  const [page, setPage] = useState<{ id: string; title: string } | null>(null);
  const sharedGroup = (id: string) => shares?.mine.some((m) => m.group && m.chatId === id && !m.ending);
  const [naming, setNaming] = useState<{ folder?: ChatFolder } | null>(null),
    [moving, setMoving] = useState<string | null>(null),
    [over, setOver] = useState<string | null>(null);
  /** The list may scroll between the press and the first move. The browser then drags the row that came under the pointer. */
  const pressed = useRef('');
  const movingChat = data.chats.find((c) => c.id === moving);
  /** A conversation is dropped on a folder, or beside the folders to take it out. */
  const drop = (to: string | null) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(CHAT_DRAG)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move' as const;
      setOver(to || 'out');
    },
    onDragLeave: () => setOver(null),
    onDrop: (e: React.DragEvent) => {
      const chatId = e.dataTransfer.getData(CHAT_DRAG);
      setOver(null);
      if (!chatId) return;
      e.preventDefault();
      e.stopPropagation();
      dragging.current = false;
      if ((data.chats.find((c) => c.id === chatId)?.folder || null) === to) return;
      void attempt(async () => {
        await request('folder.move', { chatId, folder: to });
        await refresh();
      });
    },
  });
  const group = (value: string) => {
    const now = new Date(),
      day = new Date(value);
    now.setHours(0, 0, 0, 0);
    day.setHours(0, 0, 0, 0);
    const delta = Math.round((+now - +day) / 86400000);
    return delta === 0
      ? 'Today'
      : delta === 1
        ? 'Yesterday'
        : delta < 7
          ? 'Previous 7 Days'
          : 'Older';
  };
  // The home page of a folder opens the same menu as its row here.
  useEffect(() => {
    const at = (e: Event) => {
      const { id, x, y } = (e as CustomEvent<{ id: string; x: number; y: number }>).detail;
      const folder = data.folders?.find((f) => f.id === id);
      if (folder) setLayoutMenu({ x, y, folder });
    };
    window.addEventListener('milo:folder-menu', at);
    return () => window.removeEventListener('milo:folder-menu', at);
  }, [data.folders]);
  const startIn = (f: ChatFolder) => {
    opened.set(f.id, true);
    newChat(f.id);
  };
  const folderRow = (f: ChatFolder) => {
    const at = (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setMenu(null);
      const r = e.currentTarget.getBoundingClientRect();
      setLayoutMenu({ x: e.clientX || r.left, y: e.clientY || r.bottom, folder: f });
    };
    return (
      <div className={`folder-block${over === f.id ? ' is-over' : ''}`} key={f.id} data-folder-id={f.id} {...drop(f.id)} onContextMenu={at}>
        <div className={`sidebar-folder-head${opened.pill(f.id) ? ' has-pill' : ''}`}>
          <FolderRow
            folder={f} here={(route.page === 'folder' && route.id === f.id) || (!opened.isOpen(f.id) && route.page === 'chat' && inside(f).some((c) => c.id === route.id))} shared={sharedGroup(f.id)} chats={inside(f)} open={opened.isOpen(f.id)} toggle={() => opened.click(f.id)} row={(c) => row(c, f.id)}
            pill={opened.pill(f.id) && (
            <div className="folder-pill" role="group" aria-label={f.name}>
              <button type="button" title="Home page of this folder" aria-label={`Home page of ${f.name}`} onClick={() => navigate({ page: 'folder', id: f.id })}><House size={15} aria-hidden="true" /></button>
              <button type="button" title="New chat in this folder" aria-label={`New chat in ${f.name}`} onClick={() => startIn(f)}><MessageSquarePlus size={15} aria-hidden="true" /></button>
              <button type="button" title={`Actions for ${f.name}`} aria-label={`Actions for the folder ${f.name}`} onClick={at}><MoreHorizontal size={15} aria-hidden="true" /></button>
            </div>
            )}
          />
        </div>
      </div>
    );
  };
  const row = (chat: (typeof data.chats)[number], place = '') => {
    const id = `${place}/${chat.id}`;
    return (
    <div
      className="sidebar-chat-row"
      key={id}
      data-chat-id={chat.id}
      data-row={id}
      draggable
      onPointerDown={() => (pressed.current = chat.id)}
      onDragStart={(e) => {
        e.dataTransfer.setData(CHAT_DRAG, pressed.current || chat.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setLayoutMenu(null);
        setMenu(id);
      }}
    >
      <button
        className={`recent-item ${route.page === 'chat' && route.id === chat.id ? 'selected' : ''}`}
        aria-current={route.page === 'chat' && route.id === chat.id ? 'page' : undefined}
        title={`${chat.title} · ${KIND[chat.kind].name}${atWork[chat.id] === 'asks' ? ' · waits for you' : atWork[chat.id] ? ' · at work' : ''}`}
        onClick={() => navigate({ page: 'chat', id: chat.id })}
      >
        <ChatKindIcon kind={chat.kind} size={14} />
        {atWork[chat.id] && <i className={`work-dot is-${atWork[chat.id]}`} aria-hidden="true" />}
        <span>{chat.title}</span>
      </button>
      <button
        className="chat-row-menu"
        title={`Actions for ${chat.title}`}
        aria-label={`Actions for ${chat.title}`}
        onClick={() => setMenu(menu === id ? null : id)}
      >
        ···
      </button>
      {menu === id && (
        <>
          <div className="menu-dismiss" onClick={() => setMenu(null)} />
          <div
            role="menu"
            popover="manual"
            className="dropdown-menu sidebar-context"
          >
            <button
              role="menuitem"
              onClick={() => {
                setRename({ id: chat.id, title: chat.title });
                setMenu(null);
              }}
            >
              Rename
            </button>
            <button
              role="menuitem"
              onClick={() => {
                setMenu(null);
                void update(chat.id, { pinned: !chat.pinned });
              }}
            >
              {chat.pinned ? 'Unpin' : 'Pin'}
            </button>
            <button
              role="menuitem"
              onClick={() => {
                setMenu(null);
                setMoving(chat.id);
              }}
            >
              Move to folder
            </button>
            <button role="menuitem" onClick={() => { setMenu(null); setPage(chat); }}>
              Share
            </button>
            <button role="menuitem" onClick={() => { setMenu(null); setSharing(chat); }}>
              Collaborators
            </button>
            {chat.projectId && (
              <button
                role="menuitem"
                onClick={() => {
                  setMenu(null);
                  navigate({ page: 'project', id: chat.projectId! });
                }}
              >
                Open in Project
              </button>
            )}
            <button
              role="menuitem"
              className="danger-text"
              onClick={() => {
                setMenu(null);
                void attempt(async () => {
                  if (await request('chat.remove', { id: chat.id })) {
                    await refresh();
                    if (route.page === 'chat' && route.id === chat.id) navigate({ page: 'home' });
                  }
                });
              }}
            >
              Delete
            </button>
          </div>
        </>
      )}
    </div>
    );
  };
  return (
    <aside
      ref={aside}
      data-sidebar-mode={mode}
      data-peek={peek}
      className={`sidebar ${collapsed ? 'collapsed' : ''}`}
      onMouseEnter={(e) => {
        if (!e.buttons) hover(true);
      }}
      onMouseLeave={() => {
        if (!layoutMenu && !menu) hover(false);
      }}
      onFocusCapture={() => {
        if (mode === 'hover') {
          clearTimer();
          setPeek(true);
        }
      }}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node) && !layoutMenu && !menu)
          hover(false);
      }}
      onDragEnter={() => {
        clearTimer();
        setPeek(false);
      }}
      onContextMenu={(e) => {
        if ((e.target as Element).closest('input,textarea,[contenteditable=true]')) return;
        e.preventDefault();
        setMenu(null);
        setLayoutMenu({ x: e.clientX, y: e.clientY });
      }}
      onKeyDown={(e) => {
        if((e.target as Element).closest('input,textarea,[contenteditable=true]'))return;
        if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
          e.preventDefault();
          const target = e.target as HTMLElement;
          const row = target.closest<HTMLElement>('.sidebar-chat-row');
          if (row?.dataset.row) {
            setMenu(row.dataset.row);
            return;
          }
          const r = target.getBoundingClientRect();
          setLayoutMenu({
            x: r.left,
            y: r.bottom,
            ...(row?.dataset.projectId ? { project: row.dataset.projectId } : {}),
          });
        }
      }}
    >
      {layoutMenu && (
        <SidebarMenu
          {...layoutMenu}
          close={() => {
            setLayoutMenu(null);
            hover(false);
          }}
          items={
            layoutMenu.folder
              ? [
                  ...(route.page === 'folder' && route.id === layoutMenu.folder.id ? [] : [{ label: 'Home page', action: () => navigate({ page: 'folder', id: layoutMenu.folder!.id }) }]),
                  { label: 'New chat in this folder', action: () => startIn(layoutMenu.folder!) },
                  { label: 'Rename folder', action: () => setNaming({ folder: layoutMenu.folder }) },
                  {
                    label: layoutMenu.folder.pinned ? 'Unpin folder' : 'Pin folder',
                    action: () =>
                      void attempt(async () => {
                        await request('folder.pin', { id: layoutMenu.folder!.id, pinned: !layoutMenu.folder!.pinned });
                        await refresh();
                      }),
                  },
                  { label: sharedGroup(layoutMenu.folder.id) ? 'Collaborators' : 'Add collaborators', action: () => setSharing({ id: layoutMenu.folder!.id, title: layoutMenu.folder!.name, group: 'folder' }) },
                  {
                    label: 'Remove folder, keep its chats',
                    action: () =>
                      void attempt(async () => {
                        await request('folder.remove', { id: layoutMenu.folder!.id });
                        await refresh();
                      }),
                  },
                ]
              : layoutMenu.project
              ? [
                  {
                    label: 'Open project',
                    action: () => navigate({ page: 'project', id: layoutMenu.project! }),
                  },
                  { label: sharedGroup(layoutMenu.project) ? 'Collaborators' : 'Add collaborators', action: () => setSharing({ id: layoutMenu.project!, title: data.projects.find((p) => p.id === layoutMenu.project)?.name || 'Project', group: 'project' }) },
                  {
                    label: 'Unpin project',
                    action: () =>
                      void attempt(async () => {
                        await request('project.pin', { id: layoutMenu.project!, pinned: false });
                        await refresh();
                      }),
                  },
                ]
              : [
                  {
                    label: 'Keep Expanded',
                    checked: mode === 'expanded',
                    action: () => setMode('expanded'),
                  },
                  {
                    label: 'Collapse Sidebar',
                    checked: mode === 'collapsed',
                    action: () => setMode('collapsed'),
                  },
                  {
                    label: 'Expand on Hover',
                    checked: mode === 'hover',
                    action: () => setMode('hover'),
                  },
                  {
                    label: mode === 'expanded' ? 'Unpin Sidebar' : 'Pin Sidebar',
                    action: () => setMode(mode === 'expanded' ? 'hover' : 'expanded'),
                  },
                  {
                    label: 'Sidebar Settings',
                    action: () => {
                      if(openSidebarSettings)openSidebarSettings();
                      else navigate({page:'settings'});
                    },
                  },
                ]
          }
        />
      )}
      <div className="sidebar-brand">
        <button
          className="brand-home"
          title="Milo home"
          aria-label="Milo home"
          onClick={() => navigate({ page: 'home' })}
        >
          <Milo face size={2} />
          <span className="wordmark">Milo</span>
        </button>
        <IconButton
          label={
            mode === 'hover' ? 'Pin sidebar' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'
          }
          onClick={() => setMode(mode === 'hover' || collapsed ? 'expanded' : 'collapsed')}
        >
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </IconButton>
        {!collapsed && (
          <IconButton
            label="Sidebar options"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setLayoutMenu({ x: r.left, y: r.bottom });
            }}
          >
            <MoreHorizontal size={16} />
          </IconButton>
        )}
      </div>
      <nav className="primary-nav" aria-label="Main navigation">
        <div className="new-chat-line">
          <button
            className="nav-item new-chat-action"
            aria-label="New chat"
            title="New chat · Ctrl+N"
            onClick={() => newChat()}
          >
            <MessageSquarePlus size={18} />
            <span>New chat</span>
            <kbd>Ctrl N</kbd>
          </button>
          {incognito && <IncognitoButton incognito={incognito} here={route.page === 'chat' && route.id === incognito.id} size={24} />}
        </div>
        <div className="nav-group">
          <button
            className={`nav-item ${route.page === 'projects' ? 'active' : ''}`}
            aria-label="Projects"
            title="Projects"
            onClick={() => navigate({ page: 'projects' })}
          >
            <Folder size={18} />
            <span>Projects</span>
          </button>
          <button
            className={`nav-item ${route.page === 'plugins' ? 'active' : ''}`}
            aria-label="Plugins"
            title="Plugins: tools for your coding agents"
            onClick={() => navigate({ page: 'plugins' })}
          >
            <Puzzle size={18} />
            <span>Plugins</span>
          </button>
          <button
            className={`nav-item ${route.page === 'routines' ? 'active' : ''}`}
            aria-label="Routines"
            title="Routines: work that repeats"
            onClick={() => navigate({ page: 'routines' })}
          >
            <Repeat size={18} />
            <span>Routines</span>
          </button>
          <button
            className={`nav-item ${route.page === 'videos' ? 'active' : ''}`}
            aria-label="Videos"
            title="Videos: short films from an idea"
            onClick={() => navigate({ page: 'videos' })}
          >
            <Clapperboard size={18} />
            <span>Videos</span>
          </button>
          <button
            className={`nav-item ${route.page === 'skills' ? 'active' : ''}`}
            aria-label="Skills"
            title="Skills: guides for your agents"
            onClick={() => navigate({ page: 'skills' })}
          >
            <GraduationCap size={18} />
            <span>Skills</span>
          </button>
          <button
            className={`nav-item ${route.page === 'brain' ? 'active' : ''}`}
            aria-label="Second brain"
            title="Second brain: your notes as a picture"
            onClick={() => navigate({ page: 'brain' })}
          >
            <Orbit size={18} />
            <span>Second brain</span>
          </button>
          <button className="nav-item" aria-label="Search" title="Search · Ctrl+K" onClick={search}>
            <Search size={18} />
            <span>Search</span>
            <kbd>Ctrl K</kbd>
          </button>
        </div>
      </nav>
      {/* Outside the list, so that only conversations scroll. */}
      {!collapsed && data.chats.length > 0 && (
        <div className="sidebar-filter">
          <ChatKindSelect chats={data.chats} value={filter} change={setFilter} />
        </div>
      )}
      <div className="sidebar-scroll">
        {hasPinned && <details className="pinned-section" open>
          <summary className="sidebar-label">Pinned</summary>
          {pinned.map((c) => row(c, 'pinned'))}
          {pinnedFolders.map(folderRow)}
          {data.projects
            .filter((p) => p.pinned)
            .map((p) => (
              <div
                className="sidebar-chat-row"
                key={p.id}
                data-project-id={p.id}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setMenu(null);
                  setLayoutMenu({ x: e.clientX, y: e.clientY, project: p.id });
                }}
              >
                <button
                  className={`recent-item${route.page === 'project' && route.id === p.id ? ' selected' : ''}`}
                  aria-current={route.page === 'project' && route.id === p.id ? 'page' : undefined}
                  onClick={() => navigate({ page: 'project', id: p.id })}
                >
                  <Folder size={14} />
                  <span>{p.name}</span>
                </button>
                <button
                  title={`Unpin ${p.name}`}
                  aria-label={`Unpin ${p.name}`}
                  onClick={() =>
                    void attempt(async () => {
                      await request('project.pin', { id: p.id, pinned: false });
                      await refresh();
                    })
                  }
                >
                  <Pin size={12} />
                </button>
              </div>
            ))}
        </details>}
        {!collapsed && data.chats.length > 0 && (
          <div className="sidebar-label folders-label">
            Folders
            <button type="button" aria-label="New folder" title="New folder" onClick={() => setNaming({})}><FolderPlus size={15} aria-hidden="true" /></button>
          </div>
        )}
        {!collapsed && folders.map(folderRow)}
        {!collapsed && Boolean(shares && (shares.theirs.length || shares.mine.some((m) => m.answers))) && <>
          <div className="sidebar-label">Shared with you</div>
          {shares!.mine.filter((m) => m.answers).map((m) => (
            <button key={m.box} type="button" className={`recent-item ${route.page === 'shared' && route.id === m.box ? 'selected' : ''}`} title={`Answers to your ${m.group || 'chat'} “${m.title}”`} onClick={() => navigate({ page: 'shared', id: m.box })}>
              <MessagesSquare size={14} aria-hidden="true" />
              <span>{m.title}</span>
              {m.news && !(route.page === 'shared' && route.id === m.box) && <i className="share-news" aria-label="New answers" />}
            </button>
          ))}
          {shares!.theirs.map((t) => (
            <button key={t.box} type="button" className={`recent-item ${route.page === 'shared' && route.id === t.box ? 'selected' : ''}`} title={`${t.title}, from ${t.by}`} onClick={() => navigate({ page: 'shared', id: t.box })}>
              <Users size={14} aria-hidden="true" />
              <span>{t.title}</span>
              {t.news && !(route.page === 'shared' && route.id === t.box) && <i className="share-news" aria-label="New messages" />}
            </button>
          ))}
        </>}
        <div className={`sidebar-recent${over === 'out' ? ' is-over' : ''}`} {...drop(null)}>
        {recent.map((chat, index) => (
          <div key={chat.id}>
            {(!index || group(recent[index - 1].updatedAt) !== group(chat.updatedAt)) && (
              <div className="history-date">{group(chat.updatedAt)}</div>
            )}
            {row(chat)}
          </div>
        ))}
        {!recent.length && <p className="sidebar-hint">{filter === 'all' || shown.length ? 'Your conversations appear here.' : KIND[filter].none}</p>}
        </div>
      </div>
      {news}
      <div className="sidebar-bottom">
        <MediaNews collapsed={collapsed} />
        <UpdateNews collapsed={collapsed} />
        <div className="nav-group">
          <button
            className="nav-item"
            title="Agents: accounts, models and how each one works"
            aria-label="Agents"
            onClick={() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'models' } }))}
          >
            <Bot size={18} />
            <span>Agents</span>
          </button>
          <button
            className={`nav-item settings-nav ${route.page === 'settings' ? 'active' : ''}`}
            title="Settings"
            aria-label="Settings"
            onClick={() => navigate({ page: 'settings' })}
          >
            <Settings2 size={18} />
            <span>Settings</span>
            <small>v{info?.version || '0.5.0'}</small>
          </button>
        </div>
      </div>
      {naming && <FolderName folder={naming.folder} close={() => setNaming(null)} />}
      {movingChat && <MoveToFolder chat={movingChat} close={() => setMoving(null)} made={(id) => opened.set(id, true)} />}
      {page && <SharePageDialog chat={page} close={() => setPage(null)} collaborators={() => { setSharing(page); setPage(null); }} />}
      {sharing && <ShareDialog chat={sharing} group={sharing.group} close={() => setSharing(null)} />}
      {rename && (
        <Dialog title="Rename conversation" close={() => setRename(null)}>
          <form
            className="dialog-form"
            onSubmit={(e) => {
              e.preventDefault();
              void update(rename.id, { title: rename.title }).then(() => setRename(null));
            }}
          >
            <label>
              Chat title
              <input
                autoFocus
                value={rename.title}
                maxLength={100}
                required
                onChange={(e) => setRename({ ...rename, title: e.target.value })}
              />
            </label>
            <div className="dialog-actions">
              <Button type="button" onClick={() => setRename(null)}>
                Cancel
              </Button>
              <Button variant="primary">Save title</Button>
            </div>
          </form>
        </Dialog>
      )}
    </aside>
  );
}
export function TitleBar({ route }: { route: Route }) {
  const { data, attempt } = useMilo();
  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    const update = () => {
      void request('window.state', undefined).then((s) => setMaximized(s.maximized));
    };
    window.addEventListener('resize', update);
    update();
    return () => window.removeEventListener('resize', update);
  }, []);
  const title =
    route.page === 'chat'
      ? data.chats.find((c) => c.id === route.id)?.title
      : route.page === 'project'
        ? data.projects.find((p) => p.id === route.id)?.name
        : (
            {
              home: 'Home',
              chats: 'Conversations',
              projects: 'Projects',
              workspace: 'Workspace',
              agents: 'Agents',
              settings: 'Settings',
              plugins: 'Plugins',
              shared: 'A shared chat',
              folder: 'Folder',
            } as Record<string, string>
          )[route.page];
  const control = (action: 'minimize' | 'maximize' | 'close') =>
    void attempt(async () => {
      await request('window.control', { action });
    });
  return (
    <header className="titlebar">
      <div className="titlebar-breadcrumb">
        <span>Milo</span>
        <ChevronRight size={11} />
        <strong>{route.page === 'chat' ? 'Conversation' : title || 'Your space'}</strong>
      </div>
      <div className="window-controls">
        <button aria-label="Minimize window" title="Minimize" onClick={() => control('minimize')}>
          <Minus size={14} />
        </button>
        <button
          aria-label={maximized ? 'Restore window' : 'Maximize window'}
          title={maximized ? 'Restore' : 'Maximize'}
          onClick={() => control('maximize')}
        >
          {maximized ? <Copy size={12} /> : <Square size={12} />}
        </button>
        <button
          aria-label="Close window"
          title="Close"
          className="window-close"
          onClick={() => control('close')}
        >
          <X size={17} />
        </button>
      </div>
    </header>
  );
}
