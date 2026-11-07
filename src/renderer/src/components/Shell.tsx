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
import { Brand, IconButton } from './ui';
import { request, useMilo, type Route } from '../state';

type Props = {
  route: Route;
  navigate: (route: Route) => void;
  newChat: () => void;
  search: () => void;
};
export function Shell({ route, navigate, newChat, search }: Props) {
  const { data, info, refresh, attempt } = useMilo();
  const collapsed = data.preferences.sidebarCollapsed;
  const nav = [
    {
      name: 'Home',
      icon: Home,
      action: () => navigate({ page: 'home' }),
      active: route.page === 'home',
    },
    { name: 'New chat', icon: MessageSquarePlus, action: newChat, shortcut: 'Ctrl N' },
    { name: 'Search', icon: Search, action: search, shortcut: 'Ctrl K' },
    {
      name: 'Chats',
      icon: MessageCircle,
      action: () => navigate({ page: 'chats' }),
      active: ['chats', 'chat'].includes(route.page),
    },
    {
      name: 'Projects',
      icon: Folder,
      action: () => navigate({ page: 'projects' }),
      active: ['projects', 'project'].includes(route.page),
    },
  ];
  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-brand">
        <button
          className="brand-home"
          title="Milo home"
          aria-label="Milo home"
          onClick={() => navigate({ page: 'home' })}
        >
          <Brand size={33} />
          <span className="wordmark">
            milo<span className="wordmark-dot">.</span>
          </span>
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
      <div className="space-label">
        <span className="personal-avatar">M</span>
        <div>
          Personal space<small>On this device</small>
        </div>
        <span className="local-dot" />
      </div>
      <nav className="primary-nav" aria-label="Main navigation">
        {nav.map(({ name, icon: Icon, action, active, shortcut }) => (
          <button
            key={name}
            className={`nav-item ${active ? 'active' : ''}`}
            onClick={action}
            title={collapsed ? name : undefined}
            aria-label={name}
          >
            <Icon size={17} />
            <span>{name}</span>
            {shortcut && <kbd>{shortcut}</kbd>}
            {active && <i />}
          </button>
        ))}
      </nav>
      <div className="nav-divider" />
      <nav className="future-nav" aria-label="Development navigation">
        <button
          className={`nav-item ${route.page === 'workspace' ? 'active' : ''}`}
          onClick={() => navigate({ page: 'workspace' })}
          title="Working Mode · development workspace"
          aria-label="Workspace"
        >
          <TerminalSquare size={17} />
          <span>Workspace</span>
          <small>LOCAL</small>
        </button>
        <button
          className={`nav-item ${route.page === 'agents' ? 'active' : ''}`}
          onClick={() => navigate({ page: 'agents' })}
          title="Agents · integration roadmap"
          aria-label="Agents"
        >
          <Blocks size={17} />
          <span>Agents</span>
          <small>OpenCode</small>
        </button>
      </nav>
      <div className="sidebar-scroll">
        <div className="sidebar-label">RECENT CHATS</div>
        {data.chats.slice(0, 6).map((chat) => (
          <button
            key={chat.id}
            title={chat.title}
            className={`recent-item ${route.page === 'chat' && route.id === chat.id ? 'selected' : ''}`}
            onClick={() => navigate({ page: 'chat', id: chat.id })}
          >
            <MessageCircle size={13} />
            <span>{chat.title}</span>
            {chat.pinned && <Pin size={10} />}
          </button>
        ))}
        {!data.chats.length && (
          <p className="sidebar-hint">
            A little room for
            <br />
            your next big idea.
          </p>
        )}
        <div className="sidebar-label projects-label">
          PROJECTS <span>{data.projects.length}</span>
        </div>
        {data.projects.slice(0, 4).map((project) => (
          <button
            key={project.id}
            className={`recent-item ${route.page === 'project' && route.id === project.id ? 'selected' : ''}`}
            title={project.name}
            onClick={() => navigate({ page: 'project', id: project.id })}
          >
            <Folder size={13} />
            <span>{project.name}</span>
          </button>
        ))}
        {!data.projects.length && (
          <p className="sidebar-hint">
            Projects keep the
            <br />
            important things together.
          </p>
        )}
      </div>
      <div className="sidebar-bottom">
        <div className="local-card">
          <ShieldCheck size={17} />
          <div>
            Made for your machine.<small>Private by place. Local by default.</small>
          </div>
        </div>
        <button
          className={`nav-item settings-nav ${route.page === 'settings' ? 'active' : ''}`}
          onClick={() => navigate({ page: 'settings' })}
          title="Settings"
          aria-label="Settings"
        >
          <Settings2 size={17} />
          <span>Settings</span>
          <small>v{info?.version || '0.4.0'}</small>
        </button>
      </div>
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
        <strong>{title || 'Your space'}</strong>
      </div>
      <div className="mode-pill">
        <span />
        Manual mode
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
