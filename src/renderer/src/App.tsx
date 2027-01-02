import { FirstTime } from './tour/start';
import { Tour } from './tour/Tour';
import { wheelZoom } from '../../shared/zoom';
import { watchComposers } from './composerGlide';
import { watchGroups } from './highlightGlide';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LoaderCircle, Maximize2, Minimize2, X } from 'lucide-react';
import { useIncognito } from './components/Incognito';
import { MiloProvider, request, useMilo, type Route } from './state';
import { ErrorBoundary, Brand, Button } from './components/ui';
import { MovingBackground } from './components/MovingBackground';
import { Shell, TitleBar } from './components/Shell';
import { ProjectDialog, type ProjectDraft } from './components/ProjectDialog';
import { AutoPopups } from './components/AutoPopups';
import { FreeNotices } from './components/FreeNotices';
import { UPDATE_SETTINGS } from './components/MiloUpdate';
import { SearchDialog } from './components/SearchDialog';
import { ChatView } from './views/Chat';
import { Library } from './views/Library';
import { PluginsView, type PluginsTab } from './views/Plugins';
import { FolderPage } from './views/Folder';
import { ProjectView } from './views/Project';
import { SettingsView } from './views/Settings';
import { AgentProvider } from './agentState';
import { AgentPanel } from './components/AgentPanel';
import { RoutinesPage } from './views/Routines';
import { SharedView } from './views/Shared';
import { VideosPage } from './views/Videos';
import { BrainPage, wantNote } from './views/Brain';
import { SkillsPage } from './views/Skills';
import { WorkingMode } from './views/WorkingMode';
import { ResizeHandle } from './components/ResizeHandle';
import type { ToolLaunch } from '../../shared/tools';
import type { CodingRuntime } from '../../shared/antigravity';
import { AskMilo } from './components/AskMilo';
import { Asks } from './components/Asks';
import { UpdateLeaving } from './components/MiloUpdate';
function Desktop() {
  const { data, loading, error, refresh, attempt, studio } = useMilo();
  const [route, setRoute] = useState<Route>({ page: 'home' });
  // Other screens (composer, Workspace Hub, Settings) open the Plugins page at a tab or plugin.
  const [fresh, setFresh] = useState(0);
  const [pluginsTarget, setPluginsTarget] = useState<{ tab?: PluginsTab; id?: string; at: number }>({ at: 0 });
  useEffect(() => {
    const open = (e: Event) => {
      const d = (e as CustomEvent<{ tab?: PluginsTab; id?: string }>).detail || {};
      setPluginsTarget({ ...d, at: Date.now() });
      setRoute({ page: 'plugins' });
    };
    window.addEventListener('milo:open-plugins', open);
    return () => window.removeEventListener('milo:open-plugins', open);
  }, []);
  useEffect(watchComposers, []);
  useEffect(watchGroups, []);
  // A widget on Milo's home opens a project, a conversation or a page.
  useEffect(() => {
    const go = (e: Event) => setRoute((e as CustomEvent<Route>).detail);
    window.addEventListener('milo:go', go);
    return () => window.removeEventListener('milo:go', go);
  }, []);
  // A click on a notification, or on a conversation in the menu by the clock.
  useEffect(
    () =>
      window.milo?.onPush((p) => {
        if (p.type === 'updates') window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: UPDATE_SETTINGS }));
        // A phone changed something: these pages read it again.
        if (p.type === 'settings') setFresh((n) => n + 1);
        if (p.type === 'page') setRoute({ page: p.page });
        if (p.type === 'brain-note') {
          wantNote(p.id);
          setRoute({ page: 'brain' });
        }
        if (p.type !== 'open') return;
        if (p.auto) void request('auto.open', { chatId: p.chatId, open: true }).catch(() => {});
        setRoute({ page: 'chat', id: p.chatId });
      }),
    [],
  );
  const [routeReady, setRouteReady] = useState(false);
  const lastConversation = useRef<string | null>(null);
  if (route.page === 'chat') lastConversation.current = route.id;
  const launchStarted = useRef(false);
  const [launchError, setLaunchError] = useState('');
  useEffect(() => {
    if (loading || launchStarted.current) return;
    launchStarted.current = true;
    const saved = data.route?.page === 'chat' ? data.route.id : data.lastConversationId;
    const chat =
      data.chats.find((c) => c.id === saved) ||
      [...data.chats].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (chat && data.preferences.startup !== 'new-chat') {
      setRoute({ page: 'chat', id: chat.id });
      setRouteReady(true);
      return;
    }
    const projectId = data.projects.find(project => project.id === data.preferences.defaultProjectId)?.id;
    void request('chat.create', { draft: true, fresh: data.preferences.startup === 'new-chat', projectId })
      .then(async (chat) => {
        await refresh();
        setRoute({ page: 'chat', id: chat.id });
        setRouteReady(true);
      })
      .catch((e) => setLaunchError(e.message));
  }, [loading]);
  useEffect(() => {
    if (routeReady && route.page !== 'shared') void request('ui.route', route).catch(() => {});
  }, [route, routeReady]);
  const [tool, setTool] = useState<string | null>(null);
  const [toolLaunch, setToolLaunch] = useState<ToolLaunch | null>(null);
  const [dockMax, setDockMax] = useState(false),
    [dockSize, setDockSize] = useState<number | null>(null),
    [sidebarSize, setSidebarSize] = useState<number | null>(null),
    [stacked, setStacked] = useState(innerWidth <= 1200);
  const mainRef = useRef<HTMLElement>(null),
    sizes = useRef({ dock: 50, sidebar: 230 });
  sizes.current = {
    dock: dockSize ?? data.preferences.dockSize ?? 50,
    // Narrower than this, its names and shortcuts have no room (older versions allowed 170).
    sidebar: Math.max(200, sidebarSize ?? data.preferences.sidebarWidth ?? 230),
  };
  useEffect(() => {
    setDockSize(null);
    setDockMax(false);
  }, [data.preferences.layoutResetRevision]);
  useEffect(() => {
    const resize = () => setStacked(innerWidth <= 1200);
    window.addEventListener('resize', resize);
    const step = wheelZoom();
    const wheel = (event: WheelEvent) => {
      if (
        !event.ctrlKey ||
        (event.target instanceof Element && event.target.closest('.monaco-editor,.xterm'))
      )
        return;
      event.preventDefault();
      // Lines and pages (some mice) count as a full notch each.
      const action = step(event.deltaMode ? Math.sign(event.deltaY) * 100 : event.deltaY, event.timeStamp);
      if (action) void request('app.zoom', { action });
    };
    window.addEventListener('wheel', wheel, { passive: false });
    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('wheel', wheel);
    };
  }, []);
  const [settingsSection, setSettingsSection] = useState<string | undefined>();
  const [settingsTarget, setSettingsTarget] = useState<string | undefined>();
  const [pickerSettings, setPickerSettings] = useState<{ id: string; runtime: CodingRuntime; connect: boolean } | null>(null);
  const [reopenPicker, setReopenPicker] = useState<string | null>(null);
  const returnToPicker = () => {
    if (!pickerSettings) return;
    setRoute({ page: 'chat', id: pickerSettings.id });
    setReopenPicker(pickerSettings.id);
    setPickerSettings(null);
  };
  async function finishAntigravity(profileId: string, workspaceId: string) {
    if (!pickerSettings) return;
    const chatId = pickerSettings.id;
    if (await request('connections.current', { chatId }) !== profileId)
      await request('connections.bind', { chatId, profileId });
    const result = await request('antigravity.connect', { workspaceId, chatId });
    if (result.phase !== 'connected') throw Error(result.error || 'The Antigravity session could not be opened.');
    returnToPicker();
  }
  useEffect(() => {
    if (!tool) setDockMax(false);
  }, [tool]);
  useEffect(() => setTool(null), [route.page, route.page === 'chat' ? route.id : null]);
  useEffect(() => {
    let live = true, reading = false;
    const timer = setInterval(async () => {
      if (reading) return;
      reading = true;
      try {
        const launch = await request('tools.take', undefined);
        if (launch && live) {
          const chatId = lastConversation.current;
          // Antigravity CLI tabs belong to Work mode: switch the conversation before showing them.
          if (launch.profile && chatId) {
            await request('chat.mode', { id: chatId, mode: 'work' }).catch(() => {});
            window.dispatchEvent(new CustomEvent('milo:interface-mode', { detail: { id: chatId, mode: 'work' } }));
          }
          setToolLaunch(launch);
          if (chatId) setRoute({ page: 'chat', id: chatId });
          else setRoute({ page: 'workspace' });
        }
      } catch {} finally { reading = false; }
    }, 250);
    return () => { live = false; clearInterval(timer); };
  }, []);
  useEffect(() => { if (toolLaunch) setTool(toolLaunch.kind); }, [toolLaunch]);
  useEffect(() => {
    const openSettings = (event: Event) => {
      const detail = (event as CustomEvent<{ section?: string; target?: string; returnToConversation?: boolean; runtime?: CodingRuntime }>).detail;
      const section = detail?.section || 'models';
      // Opened from a conversation's picker: keep a way back to it (the picker reopens, the draft stays).
      const back = detail?.returnToConversation ? lastConversation.current : null;
      setPickerSettings(back ? { id: back, runtime: detail?.runtime || 'opencode', connect: false } : null);
      setSettingsSection(section);
      setSettingsTarget(detail?.target);
      setRoute({ page: 'settings' });
    };
    const openShared = (event: Event) => setRoute({ page: 'shared', id: (event as CustomEvent<{ box: string }>).detail.box });
    window.addEventListener('milo:open-settings', openSettings);
    window.addEventListener('milo:shared', openShared);
    // A file named in chat: show the editor tool; the dock opens the file.
    const openFile = () => setTool('editor');
    window.addEventListener('milo:open-file', openFile);
    return () => {
      window.removeEventListener('milo:open-settings', openSettings);
      window.removeEventListener('milo:shared', openShared);
      window.removeEventListener('milo:open-file', openFile);
    };
  }, []);
  const [projectDraft, setProjectDraft] = useState<ProjectDraft | null>(null),
    [search, setSearch] = useState(false);
  const creatingChat = useRef(false);
  const newChat = useCallback(
    (projectId?: string, folder?: string) => {
      if (creatingChat.current) return;
      creatingChat.current = true;
      void attempt(async () => {
        try {
          const defaultProjectId = data.projects.find(project => project.id === data.preferences.defaultProjectId)?.id;
          const chat = await request('chat.create', { projectId: projectId || defaultProjectId, draft: true, fresh: true, folder });
          await refresh();
          setRoute({ page: 'chat', id: chat.id });
        } finally {
          creatingChat.current = false;
        }
      });
    },
    [attempt, refresh, data.projects, data.preferences.defaultProjectId],
  );
  const incognito = useIncognito((id) => setRoute({ page: 'chat', id }));
  const openConversation = () => {
    const id = lastConversation.current || data.lastConversationId;
    const chat =
      data.chats.find((c) => c.id === id) ||
      [...data.chats].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (lastConversation.current && !data.chats.some((c) => c.id === lastConversation.current))
      setRoute({ page: 'chat', id: lastConversation.current });
    else if (chat) setRoute({ page: 'chat', id: chat.id });
    else newChat();
  };
  const openProject = () =>
    void attempt(async () => {
      const chosen = await request('directory.choose', undefined);
      if (chosen) {
        const existing = data.projects.find(
          (p) => p.directory?.toLowerCase() === chosen.path.toLowerCase(),
        );
        if (existing) setRoute({ page: 'project', id: existing.id });
        else setProjectDraft({ chosen });
      }
    });
  useEffect(
    () =>
      window.milo?.onShortcut((action) => {
        if (action === 'preferences') {
          void refresh();
          return;
        }
        if (action === 'side-chat' || action === 'workspace-hub') {
          // The open conversation's right-hand panel handles these (Side Chat, Workspace Hub).
          window.dispatchEvent(new CustomEvent('milo:toggle-panel', { detail: { tab: action === 'side-chat' ? 'side' : 'hub' } }));
          return;
        }
        if (action === 'search') setSearch(true);
        else if (action === 'new-chat') newChat();
        else if (action === 'home') openConversation();
        else setRoute({ page: action });
      }),
    [newChat, data],
  );
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const letter = event.key.toLowerCase();
      // Native input is consumed in before-input-event. This fallback covers
      // renderer-dispatched keys (including CDP) that bypass that Electron hook.
      if (!event.defaultPrevented && ['+', '=', '-', '0'].includes(letter)) {
        event.preventDefault();
        void request('app.zoom', {
          action: letter === '0' ? 'reset' : letter === '-' ? 'out' : 'in',
        });
        return;
      }

      if (event.shiftKey && letter === 'w') {
        event.preventDefault();
        setRoute({ page: 'workspace' });
        return;
      }
      if (event.shiftKey && letter === 'l') {
        event.preventDefault();
        setRoute({ page: 'chats' });
        return;
      }
      if (letter === 'k') {
        event.preventDefault();
        setSearch(true);
      } else if (letter === 'n' && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        if (event.shiftKey) incognito?.open();
        else newChat();
      } else if (letter === ',') {
        event.preventDefault();
        setRoute({ page: 'settings' });
      } else if (letter === 'h' && event.shiftKey) {
        event.preventDefault();
        openConversation();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [newChat, data]);
  if (loading || !routeReady || error)
    return (
      <div className="boot-screen">
        <Brand size={64} />
        <h1>
          milo<span>.</span>
        </h1>
        {error || launchError ? (
          <>
            <p role="alert">{error || launchError}</p>
            <Button onClick={() => location.reload()}>Try reopening the interface</Button>
          </>
        ) : (
          <>
            <p>Opening your conversation.</p>
            <LoaderCircle size={17} className="spin" />
          </>
        )}
      </div>
    );
  const selectedProject =
    route.page === 'project' ? data.projects.find((p) => p.id === route.id) : undefined;
  return (
    <div
      className={`desktop-shell ${data.preferences.sidebarCollapsed ? 'is-collapsed' : ''}`}
      style={
        {
          gridTemplateColumns: `${data.preferences.sidebarCollapsed ? 68 : sizes.current.sidebar}px minmax(0,1fr)`,
          '--sidebar-position': `${sizes.current.sidebar}px`,
        } as import('react').CSSProperties
      }
    >
      <AskMilo to={{ chat: (id) => setRoute({ page: 'chat', id }), page: (page) => setRoute({ page }), settings: (section, target) => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section, target } })), incognito: () => incognito?.open() }} />
      {/* Milo's landscape is drawn here, behind everything. */}
      <div className="milo-scene" aria-hidden="true" />
      {studio.moving.on && route.page === 'chat' && <MovingBackground moving={studio.moving} />}
      <Shell
        openSidebarSettings={()=>{setPickerSettings(null);setSettingsSection('general');setRoute({page:'settings'});}}
        route={route}
        navigate={(next) => (next.page === 'home' ? openConversation() : setRoute(next))}
        newChat={(folder) => newChat(undefined, folder)}
        search={() => setSearch(true)}
        news={<><FreeNotices /><AutoPopups shown={route.page === 'chat' ? route.id : undefined} open={(id, team) => { if (!team) void request('auto.open', { chatId: id, open: true }); setRoute({ page: 'chat', id }); }} /></>}
      />
      {!data.preferences.sidebarCollapsed && (
        <ResizeHandle
          label="Resize sidebar"
          axis="x"
          value={sizes.current.sidebar}
          min={200}
          max={320}
          className="sidebar-resizer"
          measure={(v) => v}
          change={(v) => {
            sizes.current.sidebar = Math.round(v);
            setSidebarSize(Math.round(v));
          }}
          commit={() =>
            void attempt(async () => {
              await request('preferences.update', { sidebarWidth: sizes.current.sidebar });
              await refresh();
            })
          }
        />
      )}
      <div className="desktop-main">
        <TitleBar route={route} />
        <main
          ref={mainRef}
          style={
            { '--chat-share': `${100 - sizes.current.dock}%` } as import('react').CSSProperties
          }
          className={`main-content ${['chat', 'workspace'].includes(route.page) ? 'main-chat' : ''} ${tool && route.page === 'chat' ? 'has-dock' : ''} ${dockMax && tool ? 'dock-maximized' : ''}`}
          id="main-content"
        >
          {route.page === 'home' && (
            <div className="conversation-reset">
              <Brand size={40} />
              <h1>New conversation</h1>
              <Button onClick={() => newChat()}>Start a chat</Button>
            </div>
          )}
          {(route.page === 'chats' || route.page === 'projects') && (
            <Library
              key={route.page}
              kind={route.page}
              navigate={setRoute}
              create={() => (route.page === 'chats' ? newChat() : setProjectDraft({}))}
              openProject={openProject}
            />
          )}
          {route.page === 'chat' && (
            <ChatView
              key={route.id}
              id={route.id}
              removed={() => setRoute({ page: 'chats' })}
              closed={() => newChat()}
              opened={(id) => setRoute({ page: 'chat', id })}
              openTool={setTool}
              activeTool={tool}
              openSettings={(runtime, connect = false) => {
                setPickerSettings({ id: route.id, runtime, connect });
                setSettingsSection(runtime === 'antigravity' ? 'accounts' : 'models');
                // Land on that runtime's own section, not the top of the page.
                setSettingsTarget(runtime === 'antigravity' ? undefined : runtime === 'opencode' ? '#runtime-management' : `#${runtime}-management`);
                setRoute({ page: 'settings' });
              }}
              reopenPicker={reopenPicker === route.id ? () => setReopenPicker(null) : undefined}
            />
          )}
          {route.page === 'project' &&
            (selectedProject ? (
              <ProjectView
                project={selectedProject}
                navigate={setRoute}
                newChat={() => newChat(selectedProject.id)}
                edit={() => setProjectDraft({ project: selectedProject })}
                removed={() => setRoute({ page: 'projects' })}
              />
            ) : (
              <div className="view-loading">
                <h2>This project is no longer in Milo.</h2>
                <Button onClick={() => setRoute({ page: 'projects' })}>Open projects</Button>
              </div>
            ))}
          {route.page === 'folder' && (
            <FolderPage
              key={route.id}
              id={route.id}
              open={(id) => setRoute({ page: 'chat', id })}
              newChat={() => newChat(undefined, route.id)}
              menu={(at) => window.dispatchEvent(new CustomEvent('milo:folder-menu', { detail: { ...at, id: route.id } }))}
              gone={openConversation}
            />
          )}
          {route.page === 'skills' && <SkillsPage />}
          {route.page === 'routines' && <RoutinesPage />}
          {route.page === 'videos' && <VideosPage />}
          {route.page === 'brain' && <BrainPage />}
          {route.page === 'shared' && <SharedView key={route.id} box={route.id} left={() => setRoute({ page: 'home' })} open={(id) => setRoute({ page: 'chat', id })} />}
          {route.page === 'plugins' && <PluginsView key={`${pluginsTarget.at}/${fresh}`} initialTab={pluginsTarget.tab} focus={pluginsTarget.id} />}
          {route.page === 'settings' && (
            <SettingsView
              initialSection={settingsSection}
              initialTarget={settingsTarget}
              sectionConsumed={() => {
                setSettingsSection(undefined);
                setSettingsTarget(undefined);
              }}
              openWorkspace={() => setRoute({ page: 'workspace' })}
              chatId={pickerSettings?.id || lastConversation.current || undefined}
              connectRuntime={pickerSettings?.connect ? pickerSettings.runtime : undefined}
              returnToPicker={pickerSettings ? returnToPicker : undefined}
              finishAntigravity={pickerSettings?.runtime === 'antigravity' ? finishAntigravity : undefined}
            />
          )}
          {tool && route.page === 'chat' && !dockMax && (
            <ResizeHandle
              label="Resize chat and work tools"
              axis={stacked ? 'y' : 'x'}
              value={100 - sizes.current.dock}
              min={30}
              max={70}
              className="main-splitter"
              measure={(v) => {
                const b = mainRef.current!.getBoundingClientRect();
                return ((v - (stacked ? b.y : b.x)) / (stacked ? b.height : b.width)) * 100;
              }}
              change={(v) => {
                sizes.current.dock = 100 - v;
                setDockSize(100 - v);
              }}
              commit={() =>
                void attempt(async () => {
                  await request('preferences.update', { dockSize: sizes.current.dock });
                  await refresh();
                })
              }
            />
          )}
          <div className={tool && route.page === 'chat' ? 'conversation-dock' : 'workspace-host'}>
            <WorkingMode
              navigate={setRoute}
              newChat={newChat}
              visible={route.page === 'workspace' || Boolean(tool && route.page === 'chat')}
              contextTool={route.page === 'chat' ? tool : null}
              toolLaunch={toolLaunch}
              selectTool={setTool}
              toolControls={
                <>
                  <Button
                    aria-label={dockMax ? 'Restore chat and tools' : 'Maximize work area'}
                    title={dockMax ? 'Show the chat again' : 'Maximize the tools'}
                    onClick={() => setDockMax((v) => !v)}
                  >
                    {dockMax ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
                  </Button>
                  <Button aria-label="Close tools" title="Close the tools" onClick={() => setTool(null)}>
                    <X size={16} aria-hidden="true" />
                  </Button>
                </>
              }
            />
          </div>
          {route.page === 'agents' && (
            <div className="agent-page page-enter">
              <span className="eyebrow">CODING AGENT</span>
              <h1>Build with OpenCode.</h1>
              <p>Open a folder in Working Mode, then connect its managed service.</p>
              <Button onClick={() => setRoute({ page: 'workspace' })}>Open Working Mode</Button>
              <AgentPanel openChat={(id) => setRoute({ page: 'chat', id })} />
            </div>
          )}
        </main>
      </div>
      {projectDraft && (
        <ProjectDialog
          draft={projectDraft}
          close={() => setProjectDraft(null)}
          saved={(project) => {
            setProjectDraft(null);
            setRoute({ page: 'project', id: project.id });
          }}
        />
      )}
      {search && <SearchDialog close={() => setSearch(false)} navigate={setRoute} />}
    </div>
  );
}
export function App() {
  return (
    <ErrorBoundary>
      <MiloProvider>
        <AgentProvider>
          <Desktop />
          <Asks />
          <UpdateLeaving />
          <Tour />
          <FirstTime />
        </AgentProvider>
      </MiloProvider>
    </ErrorBoundary>
  );
}
