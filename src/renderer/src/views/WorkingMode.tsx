import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  Code2,
  Folder,
  FolderOpen,
  GitBranch,
  Globe,
  Maximize2,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Save,
  TerminalSquare,
  X,
} from 'lucide-react';
import { defaultLayout, type WorkspaceLayout } from '../../../shared/appearance';
import type { GitInfo } from '../../../shared/workspace';
import { Button, Dialog, IconButton } from '../components/ui';
import { BrowserPreview } from '../components/BrowserPreview';
import { AgentPanel } from '../components/AgentPanel';
import { useAgent } from '../agentState';
import { FileExplorer } from '../components/FileExplorer';
import { WorkspaceTerminal } from '../components/WorkspaceTerminal';
import { DockWorkspace } from '../components/DockWorkspace';
import { useWorkspaceBuffers } from '../workspaceState';
import { request, useMilo, type Route } from '../state';
import type { ToolLaunch } from '../../../shared/tools';
const CodeEditor = lazy(() => import('../components/CodeEditor'));
const CompareEditor = lazy(() =>
  import('../components/CodeEditor').then((m) => ({ default: m.CompareEditor })),
);
type Dimension = 'explorer' | 'agent' | 'terminal';
const limits = { explorer: [15, 32], agent: [20, 38], terminal: [18, 48] };
export function WorkingMode({
  navigate,
  newChat,
  visible,
  contextTool,
  selectTool,
  toolLaunch,
  toolControls,
}: {
  navigate: (route: Route) => void;
  newChat: (projectId?: string) => void;
  visible: boolean;
  contextTool?: string | null;
  selectTool?: (tool: string) => void;
  toolLaunch?: ToolLaunch | null;
  /** Maximize and close, shown at the end of the tools' own row. */
  toolControls?: React.ReactNode;
}) {
  const { data, refresh, notify } = useMilo();
  const agent = useAgent();
  const legacyVisited = useRef(false);
  if (visible && !contextTool) legacyVisited.current = true;
  const work = useWorkspaceBuffers(agent.workspace);
  const workspace = work.state.recent.find((w) => w.id === work.state.activeId);
  const file = work.files.find((f) => f.path === work.active);
  useEffect(() => {
    if (!work.broughtBack.length) return;
    notify(`Milo brought back what you had not saved in ${work.broughtBack.join(', ')}.`);
    work.setBroughtBack([]);
  }, [work.broughtBack]);
  const [layout, setLayout] = useState<WorkspaceLayout>(() => ({
    ...defaultLayout,
    ...data.preferences.workspaceLayout,
  }));
  const dockLayout = useRef<WorkspaceLayout | null>(null);
  const resetRevision = useRef(data.preferences.layoutResetRevision || 0);
  useEffect(() => {
    if (resetRevision.current !== (data.preferences.layoutResetRevision || 0)) {
      resetRevision.current = data.preferences.layoutResetRevision || 0;
      dockLayout.current = null;
      setLayout({ ...defaultLayout, ...data.preferences.workspaceLayout });
    }
  }, [data.preferences.layoutResetRevision]);
  useEffect(() => {
    if (contextTool) {
      if (!dockLayout.current) dockLayout.current = { ...current.current };
      change(
        {
          terminalHidden: contextTool !== 'terminal',
          preview: contextTool === 'browser',
          assistantHidden: true,
          explorerHidden: !['files', 'git'].includes(contextTool),
          focus: false,
        },
        false,
      );
    } else if (dockLayout.current) {
      change(dockLayout.current, false);
      dockLayout.current = null;
    }
  }, [contextTool]);
  const current = useRef(layout);
  current.current = layout;
  const [saveError, setSaveError] = useState(''),
    [saving, setSaving] = useState(false);
  const [gitDiff, setGitDiff] = useState<{ path: string; text: string } | null>(null);
  const [git, setGit] = useState<GitInfo | null>(null);
  const queue = useRef(Promise.resolve()),
    saveGeneration = useRef(0);
  const body = useRef<HTMLDivElement>(null),
    grid = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    axis: Dimension;
    x: number;
    y: number;
    value: number;
    span: number;
  } | null>(null);
  function change(patch: Partial<WorkspaceLayout>, persist = true) {
    const next = { ...current.current, ...patch };
    current.current = next;
    setLayout(next);
    if (!persist) return;
    setSaving(true);
    setSaveError('');
    const generation = ++saveGeneration.current;
    queue.current = queue.current
      .catch(() => {})
      .then(async () => {
        if (generation !== saveGeneration.current) return;
        try {
          await request('preferences.update', { workspaceLayout: next });
          await refresh();
          if (generation === saveGeneration.current) setSaving(false);
        } catch (e) {
          if (generation === saveGeneration.current) {
            setSaveError((e as Error).message);
            setSaving(false);
          }
        }
      });
  }
  useEffect(() => {
    const key = (event: globalThis.KeyboardEvent) => {
      if (!visible) return;
      if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        change({ focus: !current.current.focus });
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [visible]);
  async function refreshGit() {
    if (!workspace) {
      setGit(null);
      return;
    }
    const result = await request('workspace.git', { workspaceId: workspace.id });
    setGit(result);
  }
  useEffect(() => {
    setGit(null);
    if (workspace) void work.background(refreshGit);
  }, [workspace?.id, agent.state?.filesRevision]);
  function begin(event: PointerEvent<HTMLDivElement>, axis: Dimension) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      axis,
      x: event.clientX,
      y: event.clientY,
      value: current.current[axis],
      span: axis === 'terminal' ? body.current!.clientHeight : grid.current!.clientWidth,
    };
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start) return;
    const delta =
      start.axis === 'terminal'
        ? start.y - event.clientY
        : (event.clientX - start.x) * (start.axis === 'agent' ? -1 : 1);
    change(
      {
        [start.axis]: Math.min(
          limits[start.axis][1],
          Math.max(limits[start.axis][0], start.value + (delta / start.span) * 100),
        ),
      },
      false,
    );
  }
  function end() {
    if (drag.current) {
      drag.current = null;
      change({});
    }
  }
  function resizeKey(event: KeyboardEvent<HTMLDivElement>, axis: Dimension) {
    if (
      axis === 'terminal'
        ? !['ArrowUp', 'ArrowDown'].includes(event.key)
        : !['ArrowLeft', 'ArrowRight'].includes(event.key)
    )
      return;
    event.preventDefault();
    const direction = ['ArrowLeft', 'ArrowDown'].includes(event.key) ? -1 : 1;
    change({
      [axis]: Math.min(
        limits[axis][1],
        Math.max(limits[axis][0], current.current[axis] + direction * (axis === 'agent' ? -2 : 2)),
      ),
    });
  }
  function separator(axis: Dimension, shown: boolean) {
    return (
      <div
        role="separator"
        tabIndex={0}
        aria-label={`Resize ${axis} panel`}
        aria-orientation={axis === 'terminal' ? 'horizontal' : 'vertical'}
        aria-valuenow={Math.round(layout[axis])}
        aria-valuemin={limits[axis][0]}
        aria-valuemax={limits[axis][1]}
        className={`panel-resizer ${axis === 'terminal' ? 'horizontal' : ''}`}
        style={{ display: shown ? undefined : 'none' }}
        onPointerDown={(e) => begin(e, axis)}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyDown={(e) => resizeKey(e, axis)}
      >
        <i />
      </div>
    );
  }
  async function mutate(path: string, action: () => Promise<string | boolean>) {
    const affected = work.files.filter((f) => f.path === path || f.path.startsWith(path + '/'));
    const dirty = affected.filter((f) => f.value !== f.content).map((f) => f.path);
    if (dirty.length && !(await request('workspace.discard', { paths: dirty }))) return;
    const result = await action();
    if (result) {
      // Buffers close only after the filesystem operation succeeds. A declined deletion preserves them.
      await work.closeFiles(
        affected.map((f) => f.path),
        true,
      );
      if (typeof result === 'string' && affected.some((f) => f.path === path))
        await work.openFile(result);
      await refreshGit();
    }
  }
  const explorerShown = !layout.focus && !layout.explorerHidden,
    assistantShown = !layout.focus && !layout.assistantHidden;
  const terminalShown = !layout.focus && !layout.terminalHidden;
  const columns = contextTool
    ? 'minmax(0,1fr)'
    : `${explorerShown ? `${layout.explorer}fr 6px ` : ''}minmax(0,${100 - (explorerShown ? layout.explorer : 0) - (assistantShown ? layout.agent : 0)}fr)${assistantShown ? ` 6px ${layout.agent}fr` : ''}`;
  return (
    <div
      className={`working-mode functional-workspace ${layout.focus ? 'focus-mode' : ''} ${contextTool ? 'contextual context-' + contextTool : ''}`}
      style={{ display: visible ? 'flex' : 'none' }}
    >
      <DockWorkspace
        launch={toolLaunch}
        controls={toolControls}
        work={work}
        workspace={workspace}
        tool={contextTool}
        visible={visible && Boolean(contextTool)}
        mutate={mutate}
      />
      <div className="legacy-workspace" style={{ display: contextTool ? 'none' : 'contents' }}>
        <header className="working-toolbar">
          <div>
            <span className="eyebrow">WORKING MODE</span>
            <h1>{workspace?.name || 'Room to build.'}</h1>
          </div>
          <div className="workspace-toolbar-actions">
            <Button
              disabled={work.busy || !work.ready}
              onClick={() => void work.operation(() => work.openWorkspace())}
            >
              <FolderOpen size={13} />
              Open Folder
            </Button>
            <Button
              aria-pressed={explorerShown}
              onClick={() => change({ explorerHidden: !layout.explorerHidden })}
              disabled={layout.focus}
            >
              Explorer
            </Button>
            <Button
              aria-pressed={assistantShown}
              onClick={() => change({ assistantHidden: !layout.assistantHidden })}
              disabled={layout.focus}
            >
              Assistant
            </Button>
            <Button
              aria-pressed={terminalShown}
              onClick={() => change({ terminalHidden: !layout.terminalHidden })}
              disabled={layout.focus}
            >
              <TerminalSquare size={12} />
              Terminal
            </Button>
            <Button
              aria-pressed={layout.preview}
              onClick={() => change({ preview: !layout.preview })}
              disabled={layout.focus}
            >
              <Globe size={12} />
              Preview
            </Button>
            <Button aria-pressed={layout.focus} onClick={() => change({ focus: !layout.focus })}>
              <Maximize2 size={12} />
              {layout.focus ? 'Exit Focus Mode' : 'Focus Mode'}
            </Button>
            <IconButton
              label="Reset layout"
              onClick={() =>
                change({
                  ...defaultLayout,
                  explorerHidden: false,
                  assistantHidden: false,
                  terminalHidden: false,
                })
              }
            >
              <RotateCcw size={13} />
            </IconButton>
          </div>
        </header>
        {contextTool && (
          <div className="context-workspace">
            <span title={workspace?.path}>{workspace?.name || 'No folder selected'}</span>
            <Button
              disabled={work.busy || !work.ready}
              onClick={() => void work.operation(() => work.openWorkspace())}
            >
              <FolderOpen size={12} />
              Open Folder
            </Button>
          </div>
        )}
        <div className="workspace-pathbar">
          <span title={workspace?.path}>
            {workspace?.path || 'Open a folder to browse, edit, and start a terminal.'}
          </span>
          <select
            aria-label="Recent workspaces"
            value=""
            disabled={work.busy}
            onChange={(e) => {
              if (e.target.value) void work.operation(() => work.openWorkspace(e.target.value));
            }}
          >
            <option value="">Recent folders</option>
            {work.state.recent.map((w) => (
              <option key={w.id} value={w.id}>
                {w.path}
              </option>
            ))}
          </select>
        </div>
        {work.error && (
          <div className="workspace-error" role="alert">
            <span>{work.error}</span>
            <IconButton label="Dismiss workspace error" onClick={() => work.setError('')}>
              <X size={12} />
            </IconButton>
          </div>
        )}
        <div
          className="working-body"
          ref={body}
          style={{
            gridTemplateRows: contextTool
              ? 'minmax(0,1fr)'
              : terminalShown
                ? `minmax(120px,1fr) 6px minmax(120px,${layout.terminal}%)`
                : 'minmax(0,1fr)',
          }}
        >
          <div className="working-grid" ref={grid} style={{ gridTemplateColumns: columns }}>
            <section
              className="work-panel explorer-panel"
              style={{ display: explorerShown ? undefined : 'none' }}
            >
              <header>
                <Folder size={13} />
                <h2>Explorer</h2>
              </header>
              {workspace ? (
                <FileExplorer
                  key={workspace.id + workspace.openedAt}
                  workspaceId={workspace.id}
                  externalRevision={agent.state?.filesRevision || 0}
                  openFile={(p) =>
                    void work.operation(async () => {
                      await work.openFile(p);
                      if (contextTool === 'files') selectTool?.('editor');
                    })
                  }
                  mutate={mutate}
                  report={work.operation}
                />
              ) : (
                <p className="panel-help">
                  Open a local folder using the native picker. Recent workspace paths remain on this
                  device.
                </p>
              )}
              <div className="git-panel">
                <div>
                  <GitBranch size={12} />
                  <strong>
                    {git?.branch || (git?.available === false ? 'Git unavailable' : 'Git')}
                  </strong>
                  <IconButton
                    label="Refresh Git status"
                    disabled={!workspace}
                    onClick={() => void work.operation(refreshGit)}
                  >
                    <RefreshCw size={11} />
                  </IconButton>
                </div>
                {git?.repository ? (
                  <>
                    <small title={git.root}>{git.root}</small>
                    <span>
                      {git.files.length
                        ? `${git.files.length} changed / untracked`
                        : 'Working tree clean'}
                    </span>
                    <ul>
                      {git.files.map((f) => (
                        <li key={f.path} title={f.path}>
                          <code>{f.status}</code>
                          <button
                            title={`View diff for ${f.path}`}
                            onClick={() =>
                              void request('workspace.gitDiff', {
                                workspaceId: workspace!.id,
                                path: f.path,
                              })
                                .then((text) => setGitDiff({ path: f.path, text }))
                                .catch((e) => setSaveError(e.message))
                            }
                          >
                            {f.path}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <small>{git?.error || 'Read-only repository awareness'}</small>
                )}
              </div>
            </section>
            {separator('explorer', explorerShown)}
            <section className="work-panel editor-panel">
              <header>
                <Code2 size={13} />
                <h2>Editor</h2>
                <div className="editor-actions">
                  <Button
                    disabled={!file || work.busy || file.readOnly}
                    onClick={() => void work.operation(() => work.save())}
                  >
                    <Save size={12} />
                    Save
                  </Button>
                  <Button
                    disabled={!file || work.busy}
                    onClick={() => void work.operation(() => work.save(true))}
                  >
                    Save As…
                  </Button>
                </div>
              </header>
              <div className="file-tabs" role="tablist" aria-label="Open files">
                {work.files.map((f) => (
                  <div
                    key={f.path}
                    className={work.active === f.path ? 'active' : ''}
                    title={f.path}
                  >
                    <button
                      role="tab"
                      aria-selected={work.active === f.path}
                      onClick={() => work.setActive(f.path)}
                    >
                      {f.value !== f.content && <span aria-label="Unsaved changes">● </span>}
                      {f.path.split('/').pop()}
                    </button>
                    <IconButton
                      label={`Close ${f.path}`}
                      onClick={() =>
                        void work.operation(async () => {
                          await work.closeFiles([f.path]);
                        })
                      }
                    >
                      <X size={11} />
                    </IconButton>
                  </div>
                ))}
              </div>
              {file?.external !== undefined && (
                <div className="external-change" role="status">
                  <span>
                    {file.external === null
                      ? 'File missing or inaccessible on disk.'
                      : 'File changed outside Milo.'}
                  </span>
                  <button onClick={() => void work.operation(() => work.reload(file.path))}>
                    Reload
                  </button>
                  <button onClick={() => void work.operation(() => work.compare(file.path))}>
                    Compare
                  </button>
                  <button
                    onClick={() =>
                      work.setError(
                        'Local edits are retained. Saving will check the disk revision again.',
                      )
                    }
                  >
                    Keep editing
                  </button>
                </div>
              )}
              {work.files.length > 0 && legacyVisited.current ? (
                <Suspense fallback={<p className="panel-help">Loading local Monaco editor…</p>}>
                  <CodeEditor
                    key={workspace?.id}
                    visible={visible && !contextTool}
                    files={work.files}
                    active={work.active}
                    edit={work.edit}
                    save={() => void work.operation(() => work.save())}
                  />
                </Suspense>
              ) : (
                <div className="editor-surface">
                  <span className="editor-symbol">
                    <Code2 size={30} />
                  </span>
                  <h2>A clear view of the work.</h2>
                  <p>
                    Open a file from the explorer.
                    <br />
                    Your edits stay local until you save.
                  </p>
                  <span className="editor-caption">Monaco · UTF-8 / UTF-16 · Ctrl+S to save</span>
                </div>
              )}
              {file && (
                <div className="editor-status">
                  <span title={file.path}>{file.path}</span>
                  <span>
                    {file.readOnly ? 'Read-only · ' : ''}
                    {file.encoding.toUpperCase()} · {file.eol}
                    {file.value !== file.content ? ' · Unsaved' : ' · Saved'}
                  </span>
                </div>
              )}
              <div
                className="browser-container"
                style={{ display: layout.preview && !layout.focus ? undefined : 'none' }}
              >
                <BrowserPreview
                  visible={visible && !contextTool && layout.preview && !layout.focus}
                />
              </div>
            </section>
            {separator('agent', assistantShown)}
            <section
              className="work-panel agent-panel"
              style={{ display: assistantShown ? undefined : 'none' }}
            >
              <header>
                <MessageCircle size={13} />
                <h2>Assistant / context</h2>
              </header>
              <AgentPanel
                compact
                openChat={(id) => navigate({ page: 'chat', id })}
                openFile={(p) => void work.operation(() => work.openFile(p))}
              />
            </section>
          </div>
          {separator('terminal', terminalShown)}
          <section
            className="work-panel terminal-panel"
            style={{ display: terminalShown ? undefined : 'none' }}
          >
            <header>
              <TerminalSquare size={13} />
              <h2>Terminal</h2>
              <span className="neutral-badge">User-controlled · PowerShell / ConPTY</span>
            </header>
            <WorkspaceTerminal
              key={workspace ? workspace.id + workspace.openedAt : 'none'}
              workspaceId={workspace?.id || null}
              visible={visible && !contextTool && terminalShown}
            />
          </section>
        </div>
        {gitDiff && (
          <Dialog title={`Git diff: ${gitDiff.path}`} wide close={() => setGitDiff(null)}>
            <pre className="git-diff-preview">{gitDiff.text}</pre>
          </Dialog>
        )}
        <footer className="working-status">
          <span>
            <span className="local-dot" />
            {work.dirtyCount ? `${work.dirtyCount} unsaved file(s)` : 'Local workspace'}
            {git?.branch ? ` · ${git.branch}` : ''}
          </span>
          <span>
            {saveError ? (
              <button onClick={() => change({})}>Layout not saved · Retry</button>
            ) : saving ? (
              'Saving layout…'
            ) : (
              'Layout saved locally'
            )}{' '}
            <i>·</i> Ctrl Shift F · Focus Mode
          </span>
        </footer>
        {saveError && (
          <p className="inline-error" role="alert">
            {saveError}
          </p>
        )}
      </div>
      {work.comparison && (
        <Dialog title="File changed on disk" wide close={() => work.setComparison(null)}>
          <div className="conflict-content">
            <p>
              Disk version is on the left; your local buffer is on the right.{' '}
              {work.comparison.disk
                ? 'Reload discards local edits. Overwrite replaces only this disk revision.'
                : 'The file is missing or inaccessible. Your buffer is retained; use Save As to make a new copy.'}
            </p>
            <Suspense fallback={<p>Loading comparison…</p>}>
              <CompareEditor
                disk={work.comparison.disk?.content || '[Missing or inaccessible file]'}
                local={work.files.find((f) => f.path === work.comparison!.path)?.value || ''}
              />
            </Suspense>
            <div className="dialog-actions">
              <Button onClick={() => work.setComparison(null)}>Cancel · keep editing</Button>
              <Button
                disabled={!work.comparison.disk || work.busy}
                onClick={() => void work.operation(() => work.reload(work.comparison!.path))}
              >
                Reload from disk
              </Button>
              <Button
                variant="danger"
                disabled={!work.comparison.disk || work.busy}
                onClick={() => void work.operation(() => work.save(false, true))}
              >
                Overwrite disk with my version
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
