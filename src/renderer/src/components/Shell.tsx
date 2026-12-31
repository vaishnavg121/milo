import { SidebarMenu } from './SidebarMenu';
import { useRef, useState, useEffect, useLayoutEffect } from 'react';
import {
  Bot,
  Puzzle,
  ChevronRight,
  Folder,
  GraduationCap,
  Clapperboard,
  Repeat,
  MessageSquarePlus,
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
} from 'lucide-react';
import { Milo } from '../mascot/Milo';
import { ChatKindIcon, ChatKindSelect, KIND, ofKind, type ChatFilter } from './ChatKind';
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
  newChat: () => void;
  search: () => void;
  openSidebarSettings?:()=>void;
};
export function Shell({ route, navigate, newChat, search, openSidebarSettings, news }: Props) {
  const { data, info, refresh, attempt } = useMilo(),
    mode =
      data.preferences.sidebarMode ||
      (data.preferences.sidebarCollapsed ? 'collapsed' : 'expanded');
  const [peek, setPeek] = useState(false),
    [layoutMenu, setLayoutMenu] = useState<{ x: number; y: number; project?: string } | null>(null);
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
    [menuAbove, setMenuAbove] = useState(false),
    [rename, setRename] = useState<{ id: string; title: string } | null>(null);
  /** Above the conversation only when it does not fit below, and the list has that much above it to scroll to. */
  const placeMenu = (row: Element) => {
    const list = row.closest('.sidebar-scroll')!,
      at = row.getBoundingClientRect(),
      around = list.getBoundingClientRect();
    setMenuAbove(at.bottom + 140 > around.bottom && at.top - around.top + list.scrollTop >= 140);
  };
  function openMenu(id: string, target: HTMLElement) {
    placeMenu(target.closest('.sidebar-chat-row')!);
    setMenu(id);
  }
  // A new title or message moves the conversation to the top, and its open menu with it.
  useLayoutEffect(() => {
    const row = menu && aside.current?.querySelector(`[data-chat-id="${CSS.escape(menu)}"]`);
    if (row) placeMenu(row);
  }, [menu, data.chats]);
  // In a low window the list is hardly higher than the menu.
  useLayoutEffect(() => {
    if (menu) aside.current?.querySelector('.sidebar-context')?.scrollIntoView({ block: 'nearest' });
  }, [menu, menuAbove, data.chats]);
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
  const pinned = shown.filter((c) => c.pinned),
    recent = shown
      .filter((c) => !c.pinned)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const hasPinned = pinned.length > 0 || data.projects.some((p) => p.pinned);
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
  const row = (chat: (typeof data.chats)[number]) => (
    <div
      className="sidebar-chat-row"
      key={chat.id}
      data-chat-id={chat.id}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setLayoutMenu(null);
        openMenu(chat.id, e.currentTarget);
      }}
    >
      <button
        className={`recent-item ${route.page === 'chat' && route.id === chat.id ? 'selected' : ''}`}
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
        onClick={(e) => (menu === chat.id ? setMenu(null) : openMenu(chat.id, e.currentTarget))}
      >
        ···
      </button>
      {menu === chat.id && (
        <>
          <div className="menu-dismiss" onClick={() => setMenu(null)} />
          <div
            role="menu"
            className={`dropdown-menu sidebar-context ${menuAbove ? 'opens-up' : ''}`}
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
          if (row?.dataset.chatId) {
            openMenu(row.dataset.chatId, row);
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
            layoutMenu.project
              ? [
                  {
                    label: 'Open project',
                    action: () => navigate({ page: 'project', id: layoutMenu.project! }),
                  },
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
        <button
          className="nav-item new-chat-action"
          aria-label="New chat"
          title="New chat · Ctrl+N"
          onClick={newChat}
        >
          <MessageSquarePlus size={18} />
          <span>New chat</span>
          <kbd>Ctrl N</kbd>
        </button>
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
          {pinned.map(row)}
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
                  className="recent-item"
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
        {hasPinned && <div className="sidebar-label">Recent</div>}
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
