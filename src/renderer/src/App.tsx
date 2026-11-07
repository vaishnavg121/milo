import { useCallback, useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { MiloProvider, request, useMilo, type Route } from './state';
import { ErrorBoundary, Brand, Button } from './components/ui';
import { Shell, TitleBar } from './components/Shell';
import { ProjectDialog, type ProjectDraft } from './components/ProjectDialog';
import { SearchDialog } from './components/SearchDialog';
import { Home } from './views/Home';
import { ChatView } from './views/Chat';
import { Library } from './views/Library';
import { ProjectView } from './views/Project';
import { SettingsView } from './views/Settings';
import { AgentProvider } from './agentState';
import { AgentPanel } from './components/AgentPanel';
import { WorkingMode } from './views/WorkingMode';
function Desktop() {
  const { data, loading, error, refresh, attempt } = useMilo();
  const [route, setRoute] = useState<Route>({ page: 'home' });
  const [routeReady, setRouteReady] = useState(false);
  useEffect(() => {
    if (!loading && !routeReady) {
      setRoute(data.route || { page: 'home' });
      setRouteReady(true);
    }
  }, [loading]);
  useEffect(() => {
    if (routeReady) void request('ui.route', route).catch(() => {});
  }, [route, routeReady]);
  const [tool, setTool] = useState<string | null>(null);
  const [projectDraft, setProjectDraft] = useState<ProjectDraft | null>(null),
    [search, setSearch] = useState(false);
  const [creatingChat, setCreatingChat] = useState(false);
  const newChat = useCallback(
    (projectId?: string) => {
      if (creatingChat) return;
      setCreatingChat(true);
      void attempt(async () => {
        try {
          const chat = await request('chat.create', { projectId });
          await refresh();
          setRoute({ page: 'chat', id: chat.id });
        } finally {
          setCreatingChat(false);
        }
      });
    },
    [attempt, refresh, creatingChat],
  );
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
        if (action === 'search') setSearch(true);
        else if (action === 'new-chat') newChat();
        else setRoute({ page: action });
      }),
    [newChat],
  );
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const letter = event.key.toLowerCase();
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
        newChat();
      } else if (letter === ',') {
        event.preventDefault();
        setRoute({ page: 'settings' });
      } else if (letter === 'h' && event.shiftKey) {
        event.preventDefault();
        setRoute({ page: 'home' });
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [newChat]);
  if (loading || error)
    return (
      <div className="boot-screen">
        <Brand size={64} />
        <h1>
          milo<span>.</span>
        </h1>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <Button onClick={() => location.reload()}>Try reopening the interface</Button>
          </>
        ) : (
          <>
            <p>Making a little space.</p>
            <LoaderCircle size={17} className="spin" />
          </>
        )}
      </div>
    );
  const selectedProject =
    route.page === 'project' ? data.projects.find((p) => p.id === route.id) : undefined;
  return (
    <div className={`desktop-shell ${data.preferences.sidebarCollapsed ? 'is-collapsed' : ''}`}>
      <div className="ambient-background" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <Shell
        route={route}
        navigate={setRoute}
        newChat={() => newChat()}
        search={() => setSearch(true)}
      />
      <div className="desktop-main">
        <TitleBar route={route} />
        <main
          className={`main-content ${['chat', 'workspace'].includes(route.page) ? 'main-chat' : ''}`}
          id="main-content"
        >
          {route.page === 'home' && (
            <Home
              navigate={setRoute}
              newChat={() => newChat()}
              newProject={() => setProjectDraft({})}
              openProject={openProject}
              saveNote={async (content, projectId) => {
                const chat = await request('chat.create', { projectId });
                await request('message.save', { chatId: chat.id, content });
                await refresh();
                setRoute({ page: 'chat', id: chat.id });
              }}
            />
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
              opened={(id) => setRoute({ page: 'chat', id })}
              openTool={setTool}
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
          {route.page === 'settings' && (
            <SettingsView openWorkspace={() => setRoute({ page: 'workspace' })} />
          )}
          <div className={tool && route.page === 'chat' ? 'conversation-dock' : 'workspace-host'}>
            {tool && route.page === 'chat' && (
              <header className="dock-heading">
                <strong>Work tools</strong>
                <Button onClick={() => setTool(null)}>Close tools</Button>
              </header>
            )}
            <WorkingMode
              navigate={setRoute}
              newChat={newChat}
              visible={route.page === 'workspace' || Boolean(tool && route.page === 'chat')}
              contextTool={route.page === 'chat' ? tool : null}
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
        </AgentProvider>
      </MiloProvider>
    </ErrorBoundary>
  );
}
