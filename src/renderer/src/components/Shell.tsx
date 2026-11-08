import { useState, useEffect } from 'react';
import {
  Blocks,
  ChevronRight,
  Folder,
  Home,
  MessageCircle,
  MessageSquarePlus,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Search,
  Settings2,
  ShieldCheck,
  Square,
  TerminalSquare,
  X,
  Copy,
} from 'lucide-react';
import { Brand, IconButton, Button, Dialog } from './ui';
import { request, useMilo, type Route } from '../state';

type Props = {
  route: Route;
  navigate: (route: Route) => void;
  newChat: () => void;
  search: () => void;
};
export function Shell({ route, navigate, newChat, search }: Props) {
  const { data, info, refresh, attempt } = useMilo(),
    collapsed = data.preferences.sidebarCollapsed;
  const [menu, setMenu] = useState<string | null>(null),
    [menuAbove, setMenuAbove] = useState(false),
    [rename, setRename] = useState<{ id: string; title: string } | null>(null);
  function openMenu(id: string, target: HTMLElement) {
    const row = target.closest('.sidebar-chat-row')!;
    const scroll = row.closest('.sidebar-scroll')!;
    setMenuAbove(row.getBoundingClientRect().bottom + 130 > scroll.getBoundingClientRect().bottom);
    setMenu(id);
  }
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
  const pinned = data.chats.filter((c) => c.pinned),
    recent = data.chats
      .filter((c) => !c.pinned)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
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
      onContextMenu={(e) => {
        e.preventDefault();
        openMenu(chat.id, e.currentTarget);
      }}
    >
      <button
        className={`recent-item ${route.page === 'chat' && route.id === chat.id ? 'selected' : ''}`}
        title={chat.title}
        onClick={() => navigate({ page: 'chat', id: chat.id })}
      >
        <MessageCircle size={14} />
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
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-brand">
        <button
          className="brand-home"
          title="Milo home"
          aria-label="Milo home"
          onClick={() => navigate({ page: 'home' })}
        >
          <Brand size={28} />
          <span className="wordmark">Milo</span>
        </button>
        <IconButton
          label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={() =>
            void attempt(async () => {
              await request('preferences.update', { sidebarCollapsed: !collapsed });
              await refresh();
            })
          }
        >
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </IconButton>
      </div>
      <nav className="primary-nav" aria-label="Main navigation">
        <button
          className="nav-item new-chat-action"
          aria-label="New chat"
          title="New chat · Ctrl+N"
          onClick={newChat}
        >
          <MessageSquarePlus size={17} />
          <span>New chat</span>
          <kbd>Ctrl N</kbd>
        </button>
        <button
          className={`nav-item ${route.page === 'projects' ? 'active' : ''}`}
          aria-label="Projects"
          title="Projects"
          onClick={() => navigate({ page: 'projects' })}
        >
          <Folder size={17} />
          <span>Projects</span>
        </button>
        <button className="nav-item" aria-label="Search" title="Search · Ctrl+K" onClick={search}>
          <Search size={17} />
          <span>Search</span>
          <kbd>Ctrl K</kbd>
        </button>
      </nav>
      <div className="sidebar-scroll">
        <details className="pinned-section" open>
          <summary className="sidebar-label">PINNED</summary>
          {pinned.map(row)}
          {data.projects
            .filter((p) => p.pinned)
            .map((p) => (
              <div className="sidebar-chat-row" key={p.id}>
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
          {!pinned.length && !data.projects.some((p) => p.pinned) && (
            <p className="sidebar-hint">Pin a conversation or project for quick access.</p>
          )}
        </details>
        <div className="sidebar-label">RECENT CHATS</div>
        {recent.map((chat, index) => (
          <div key={chat.id}>
            {(!index || group(recent[index - 1].updatedAt) !== group(chat.updatedAt)) && (
              <div className="history-date">{group(chat.updatedAt)}</div>
            )}
            {row(chat)}
          </div>
        ))}
        {!recent.length && <p className="sidebar-hint">Your conversations appear here.</p>}
      </div>
      <div className="sidebar-bottom">
        <button
          className={`nav-item settings-nav ${route.page === 'settings' ? 'active' : ''}`}
          title="Settings"
          aria-label="Settings"
          onClick={() => navigate({ page: 'settings' })}
        >
          <Settings2 size={17} />
          <span>Settings</span>
          <small>v{info?.version || '0.5.0'}</small>
        </button>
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
