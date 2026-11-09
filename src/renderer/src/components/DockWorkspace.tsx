import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  initialDock,
  addDockTab,
  closeDockTab,
  moveDockTab,
  dockTab,
  type DockEdge,
  type DockLayout,
  type DockTab,
  type ToolKind,
} from '../../../shared/dock';
import type { Workspace, GitInfo } from '../../../shared/workspace';
import type { useWorkspaceBuffers } from '../workspaceState';
import { request, useMilo } from '../state';
import { useAgent } from '../agentState';
import { FileExplorer } from './FileExplorer';
import { WorkspaceTerminal } from './WorkspaceTerminal';
import { BrowserPreview } from './BrowserPreview';
import { Button, Dialog } from './ui';
const CodeEditor = lazy(() => import('./CodeEditor'));
type Work = ReturnType<typeof useWorkspaceBuffers>;
const names: Record<ToolKind, string> = {
  files: 'Files',
  editor: 'Editor',
  terminal: 'Terminal',
  browser: 'Browser',
  git: 'Git',
};
export function DockWorkspace({
  work,
  workspace,
  tool,
  visible,
  mutate,
}: {
  work: Work;
  workspace?: Workspace;
  tool: string | null | undefined;
  visible: boolean;
  mutate: (path: string, action: () => Promise<string | boolean>) => Promise<void>;
}) {
  const { data, refresh, notify } = useMilo(),
    agent = useAgent();
  const [layout, setLayout] = useState<DockLayout>(initialDock),
    [activePane, setActivePane] = useState(0),
    [focus, setFocus] = useState<number | null>(null),
    [narrow, setNarrow] = useState(false),
    [actions, setActions] = useState<string | null>(null),
    [confirm, setConfirm] = useState<string | null>(null),
    [error, setError] = useState('');
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [dragged, setDragged] = useState<string | null>(null);
  const [dropPreview, setDropPreview] = useState<string | null>(null);
  const [undo, setUndo] = useState<DockLayout[]>([]);
  function endDrag() {
    drag.current = null;
    setDragged(null);
    setDropPreview(null);
  }
  function dockMove(next: DockLayout) {
    if (next === current.current) {
      notify(
        'Two panes are supported. Merge a group or move its last tab to create a different split.',
      );
      return;
    }
    setUndo((old) => [...old.slice(-9), current.current]);
    update(next);
    setFocus(null);
    setActivePane(
      Math.max(
        0,
        next.panes.findIndex((p) => p.tabs.includes(drag.current || '')),
      ),
    );
  }
  const current = useRef(layout),
    prefs = useRef(data.preferences.dockLayouts || {}),
    queue = useRef(Promise.resolve()),
    canvas = useRef<HTMLDivElement>(null),
    loaded = useRef<string | null>(null),
    terminals = useRef(new Map<string, { count: () => number; close: () => Promise<void> }>()),
    drag = useRef<string | null>(null),
    resizing = useRef(false);
  const key = workspace?.id || 'no-workspace';
  useEffect(() => {
    document.body.toggleAttribute('data-docking', Boolean(dragged));
    return () => document.body.removeAttribute('data-docking');
  }, [dragged]);
  useEffect(() => {
    setUndo([]);
    endDrag();
  }, [
    key,
    layout.tabs
      .map((t) => t.id)
      .sort()
      .join('|'),
  ]);
  const visitedEditors = useRef(new Set<string>());
  function update(next: DockLayout, persist = true) {
    next = {
      ...next,
      panes: next.panes.map((p) => (p.id ? p : { ...p, id: `pane:${p.tabs[0] || 'main'}` })),
    };
    current.current = next;
    setLayout(next);
    if (persist && workspace) {
      prefs.current = { ...prefs.current, [key]: next };
      queue.current = queue.current
        .catch(() => {})
        .then(async () => {
          try {
            await request('preferences.update', { dockLayouts: prefs.current });
            await refresh();
          } catch (e) {
            setError((e as Error).message);
          }
        });
    }
  }
  useEffect(() => {
    if (!work.ready || loaded.current === key) return;
    loaded.current = key;
    update(data.preferences.dockLayouts?.[key] || initialDock(), false);
    setActivePane(0);
    setFocus(null);
  }, [key, work.ready]);
  useEffect(() => {
    if (!tool || !visible || !(tool in names)) return;
    open(tool as ToolKind);
  }, [tool, visible, key]);
  useEffect(() => {
    if (!work.ready || loaded.current !== key) return;
    let next = current.current;
    for (const file of work.files)
      if (!next.tabs.some((t) => t.kind === 'editor' && t.path === file.path))
        next = addDockTab(
          next,
          { id: `file:${file.path}`, kind: 'editor', path: file.path },
          activePane,
        );
    for (const tab of next.tabs)
      if (tab.path && !work.files.some((f) => f.path === tab.path))
        next = closeDockTab(next, tab.id);
    if (next !== current.current) update(next);
  }, [work.files.map((f) => f.path).join('|'), key, work.ready]);
  useEffect(() => {
    if (!canvas.current) return;
    const observer = new ResizeObserver((entries) => {
      const b = entries[0].contentRect;
      setCanvasSize((old) =>
        old.width === b.width && old.height === b.height
          ? old
          : { width: b.width, height: b.height },
      );
      setNarrow(
        layout.direction === 'horizontal'
          ? b.width < 620 || b.height < 260
          : b.width < 300 || b.height < 470,
      );
    });
    observer.observe(canvas.current);
    return () => observer.disconnect();
  }, [layout.direction]);
  function open(kind: ToolKind) {
    const next = current.current;
    const existing =
      next.tabs.find((t) => t.kind === kind && (kind !== 'editor' || t.path === work.active)) ||
      next.tabs.find((t) => t.kind === kind);
    const tab = existing || { id: kind, kind };
    update(addDockTab(next, tab, activePane));
    const pane = next.panes.findIndex((p) => p.tabs.includes(tab.id));
    if (pane >= 0) setActivePane(pane);
  }
  async function openFile(path: string) {
    await work.openFile(path);
    update(addDockTab(current.current, { id: `file:${path}`, kind: 'editor', path }, activePane));
  }
  async function close(id: string, confirmed = false) {
    const tab = current.current.tabs.find((t) => t.id === id);
    if (!tab) return;
    if (tab.kind === 'terminal') {
      const terminal = terminals.current.get(id);
      if (terminal?.count() && !confirmed) {
        setConfirm(id);
        return;
      }
      await terminal?.close();
    }
    if (tab.path && !(await work.closeFiles([tab.path]))) return;
    update(closeDockTab(current.current, id));
    setFocus(null);
    setActivePane(0);
    setConfirm(null);
  }
  async function reopen() {
    const tab = current.current.closed[0];
    if (!tab) return;
    if (tab.path) await work.openFile(tab.path);
    update(addDockTab(current.current, tab, activePane));
    if (tab.kind === 'terminal')
      notify('Terminal tab reopened with no running command. Start a new shell when ready.');
  }
  function split(id: string, direction: 'horizontal' | 'vertical') {
    let next = current.current;
    if (next.panes.length === 1 && next.panes[0].tabs.length === 1) {
      const kind = next.tabs.find((t) => t.id === id)?.kind === 'files' ? 'editor' : 'files';
      next = addDockTab(next, { id: kind, kind });
    }
    update(moveDockTab({ ...next, direction }, id, 1));
    setActivePane(1);
    setFocus(null);
  }
  const focused =
    focus !== null
      ? Math.min(focus, Math.max(0, layout.panes.length - 1))
      : narrow
        ? Math.min(activePane, Math.max(0, layout.panes.length - 1))
        : null;
  const two = layout.panes.length === 2 && focused === null,
    horizontal = layout.direction === 'horizontal';
  const splitMin = Math.min(
    45,
    Math.max(
      20,
      (100 * (horizontal ? 260 : 180)) /
        Math.max(1, horizontal ? canvasSize.width - 7 : canvasSize.height - 91),
    ),
  );
  const displayRatio = Math.max(splitMin, Math.min(100 - splitMin, layout.ratio));
  function area(pane: number, header = false) {
    return two
      ? horizontal
        ? { gridColumn: pane ? 3 : 1, gridRow: header ? 1 : 2 }
        : { gridColumn: 1, gridRow: pane ? (header ? 4 : 5) : header ? 1 : 2 }
      : { gridColumn: 1, gridRow: header ? 1 : 2 };
  }
  const tabName = (t: DockTab) =>
    t.path?.split('/').pop() ||
    (t.kind === 'terminal' && t.id !== 'terminal'
      ? `Terminal ${layout.tabs.filter((x) => x.kind === 'terminal').findIndex((x) => x.id === t.id) + 1}`
      : names[t.kind]);
  const selectedAction = layout.tabs.find((t) => t.id === actions);
  return (
    <section
      className="dock-workspace"
      aria-label="Dockable workspace"
      style={{ display: tool ? 'flex' : 'none' }}
    >
      <div className="dock-tool-strip">
        <nav aria-label="Work tools">
          {(Object.keys(names) as ToolKind[]).map((kind) => (
            <button
              key={kind}
              aria-pressed={
                layout.tabs.find((t) => t.id === layout.panes[activePane]?.active)?.kind === kind
              }
              onClick={() => open(kind)}
            >
              {names[kind]}
            </button>
          ))}
        </nav>
        <Button
          disabled={!workspace || layout.tabs.length >= 30}
          onClick={() =>
            update(
              addDockTab(
                current.current,
                { id: `terminal:${crypto.randomUUID()}`, kind: 'terminal' },
                activePane,
              ),
            )
          }
        >
          + Terminal
        </Button>
      </div>
      <div className="dock-workspace-context">
        <span title={workspace?.path}>{workspace?.name || 'Choose a workspace'}</span>
        <button onClick={() => void work.operation(() => work.openWorkspace())}>Open Folder</button>
        <button disabled={!layout.closed.length} onClick={() => void work.operation(reopen)}>
          Reopen closed tab
        </button>
        <button
          disabled={!undo.length}
          onClick={() => {
            const previous = undo.at(-1);
            if (previous) {
              update(previous);
              setUndo((old) => old.slice(0, -1));
              setFocus(null);
              setActivePane(0);
            }
          }}
        >
          Undo docking
        </button>
      </div>
      {(focus !== null || (narrow && layout.panes.length === 2)) && (
        <div className="dock-focus-controls">
          {layout.panes.map((p, i) => (
            <button
              key={i}
              aria-pressed={(focus ?? activePane) === i}
              onClick={() => {
                setActivePane(i);
                if (focus !== null) setFocus(i);
              }}
            >
              Pane {i + 1}
            </button>
          ))}
          {focus !== null && <Button onClick={() => setFocus(null)}>Restore panes</Button>}
          {narrow && focus === null && (
            <span>Focused layout · widen the tools to see both panes</span>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <div
        className="dock-canvas"
        ref={canvas}
        style={{
          gridTemplateColumns:
            two && horizontal
              ? `minmax(0,${displayRatio}fr) 7px minmax(0,${100 - displayRatio}fr)`
              : 'minmax(0,1fr)',
          gridTemplateRows:
            two && !horizontal
              ? `42px minmax(0,${displayRatio}fr) 7px 42px minmax(0,${100 - displayRatio}fr)`
              : '42px minmax(0,1fr)',
        }}
      >
        {layout.panes.map((pane, i) => (
          <div
            key={pane.id || `header-${i}`}
            className="dock-tabs"
            role="tablist"
            aria-label={`Tool pane ${i + 1}`}
            style={{
              ...area(i, true),
              display: focused !== null && focused !== i ? 'none' : undefined,
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (drag.current) dockMove(moveDockTab(current.current, drag.current, i));
              endDrag();
            }}
          >
            {pane.tabs.map((id) => {
              const tab = layout.tabs.find((t) => t.id === id)!;
              if (!tab) return null;
              return (
                <div
                  key={id}
                  className={`dock-tab ${pane.active === id ? 'active' : ''}`}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-milo-tab', id);
                    e.dataTransfer.effectAllowed = 'move';
                    drag.current = id;
                    setDragged(id);
                  }}
                  onDragEnd={endDrag}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropPreview(`insert:${id}`);
                  }}
                  data-insertion={dropPreview === `insert:${id}` || undefined}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (drag.current)
                      dockMove(
                        moveDockTab(current.current, drag.current, i, pane.tabs.indexOf(id)),
                      );
                    endDrag();
                  }}
                >
                  <button
                    role="tab"
                    aria-selected={pane.active === id}
                    title={tab.path || tabName(tab)}
                    onClick={() => {
                      setActivePane(i);
                      update({
                        ...current.current,
                        panes: current.current.panes.map((p, n) =>
                          n === i ? { ...p, active: id } : p,
                        ),
                      });
                      if (tab.path) work.setActive(tab.path);
                    }}
                  >
                    {tab.path &&
                    work.files.find((f) => f.path === tab.path)?.value !==
                      work.files.find((f) => f.path === tab.path)?.content
                      ? '● '
                      : ''}
                    {tabName(tab)}
                  </button>
                  <button aria-label={`Actions for ${tabName(tab)}`} onClick={() => setActions(id)}>
                    ⋯
                  </button>
                  <button
                    aria-label={`Close ${tab.path || tabName(tab)}`}
                    onClick={() => void work.operation(() => close(id))}
                  >
                    ×
                  </button>
                </div>
              );
            })}
            <button
              className="maximize-pane"
              aria-label={`Maximize pane ${i + 1}`}
              onClick={() => setFocus(i)}
            >
              ⛶
            </button>
          </div>
        ))}
        {dragged &&
          layout.panes.map((pane, i) => (
            <div
              key={`drop-${pane.id || i}`}
              className="dock-drop-layer"
              style={{
                ...area(i),
                display: focused !== null && focused !== i ? 'none' : undefined,
              }}
              aria-label={`Dock targets pane ${i + 1}`}
            >
              {(['center', 'left', 'right', 'top', 'bottom'] as DockEdge[]).map((edge) => (
                <div
                  key={edge}
                  className={`dock-drop-zone drop-${edge}`}
                  data-preview={dropPreview === `${i}:${edge}` || undefined}
                  role="group"
                  aria-label={`Dock ${edge} in pane ${i + 1}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = 'move';
                    setDropPreview(`${i}:${edge}`);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (drag.current) dockMove(dockTab(current.current, drag.current, i, edge));
                    endDrag();
                  }}
                >
                  {edge === 'center' ? 'Group tabs' : `Split ${edge}`}
                </div>
              ))}
            </div>
          ))}
        {two && (
          <div
            role="separator"
            aria-label="Resize tool split"
            aria-orientation={horizontal ? 'vertical' : 'horizontal'}
            aria-valuenow={Math.round(displayRatio)}
            aria-valuemin={Math.ceil(splitMin)}
            aria-valuemax={Math.floor(100 - splitMin)}
            tabIndex={0}
            className={`dock-divider ${horizontal ? 'vertical' : 'horizontal'}`}
            style={
              horizontal ? { gridColumn: 2, gridRow: '1 / span 2' } : { gridColumn: 1, gridRow: 3 }
            }
            onPointerDown={(e) => {
              resizing.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!resizing.current || !canvas.current) return;
              const b = canvas.current.getBoundingClientRect();
              update(
                {
                  ...current.current,
                  ratio: Math.max(
                    splitMin,
                    Math.min(
                      100 - splitMin,
                      (100 * (horizontal ? e.clientX - b.x : e.clientY - b.y)) /
                        (horizontal ? b.width : b.height),
                    ),
                  ),
                },
                false,
              );
            }}
            onPointerUp={() => {
              resizing.current = false;
              update(current.current);
            }}
            onPointerCancel={() => {
              resizing.current = false;
              update(current.current);
            }}
            onKeyDown={(e) => {
              if (['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(e.key)) {
                e.preventDefault();
                update({
                  ...current.current,
                  ratio: Math.max(
                    splitMin,
                    Math.min(
                      100 - splitMin,
                      displayRatio + (['ArrowLeft', 'ArrowUp'].includes(e.key) ? -2 : 2),
                    ),
                  ),
                });
              }
            }}
          />
        )}
        {layout.tabs.map((tab) => {
          const pane = layout.panes.findIndex((p) => p.tabs.includes(tab.id));
          const active =
            pane >= 0 &&
            layout.panes[pane].active === tab.id &&
            (focused === null || focused === pane);
          const file = work.files.find((f) => f.path === tab.path);
          if (active && visible && file) visitedEditors.current.add(tab.id);
          return (
            <div
              key={tab.id}
              className={`dock-pane-content tool-${tab.kind}`}
              data-tab-id={tab.id}
              style={{ ...area(Math.max(0, pane)), display: active ? 'flex' : 'none' }}
              onFocusCapture={() => {
                setActivePane(Math.max(0, pane));
                if (tab.path) work.setActive(tab.path);
              }}
            >
              {tab.kind === 'files' &&
                (workspace ? (
                  <FileExplorer
                    workspaceId={workspace.id}
                    externalRevision={agent.state?.filesRevision || 0}
                    openFile={(p) => void work.operation(() => openFile(p))}
                    mutate={mutate}
                    report={work.operation}
                  />
                ) : (
                  <p className="panel-help">Open a local folder to browse files.</p>
                ))}
              {tab.kind === 'editor' &&
                (visitedEditors.current.has(tab.id) || (active && visible)) &&
                (file ? (
                  <>
                    <div className="dock-editor-actions">
                      <span title={file.path}>
                        {file.encoding.toUpperCase()} · {file.eol}
                        {file.value !== file.content ? ' · Unsaved' : ''}
                      </span>
                      <Button
                        disabled={work.busy || file.readOnly}
                        onClick={() =>
                          void work.operation(() => work.save(false, false, file.path))
                        }
                      >
                        Save
                      </Button>
                      <Button
                        onClick={() => void work.operation(() => work.save(true, false, file.path))}
                      >
                        Save As…
                      </Button>
                    </div>
                    {file.external !== undefined && (
                      <div className="external-change">
                        File changed outside Milo.{' '}
                        <button onClick={() => void work.operation(() => work.compare(file.path))}>
                          Compare
                        </button>
                        <button onClick={() => void work.operation(() => work.reload(file.path))}>
                          Reload
                        </button>
                      </div>
                    )}
                    <Suspense fallback={<p>Loading local editor…</p>}>
                      <CodeEditor
                        files={[file]}
                        active={file.path}
                        edit={work.edit}
                        save={() => void work.operation(() => work.save(false, false, file.path))}
                      />
                    </Suspense>
                  </>
                ) : (
                  <div className="dock-empty">
                    <p>Open a file to begin editing.</p>
                    <Button onClick={() => open('files')}>Browse Files</Button>
                  </div>
                ))}
              {tab.kind === 'terminal' && (
                <WorkspaceTerminal
                  ref={(handle) => {
                    if (handle) terminals.current.set(tab.id, handle);
                    else terminals.current.delete(tab.id);
                  }}
                  workspaceId={workspace?.id || null}
                  visible={visible && active}
                  single
                />
              )}
              {tab.kind === 'browser' && <BrowserPreview visible={visible && active} />}
              {tab.kind === 'git' && (
                <DockGit workspace={workspace} revision={agent.state?.filesRevision || 0} />
              )}
            </div>
          );
        })}
        {!layout.tabs.length && (
          <div className="dock-empty" style={{ gridRow: 2 }}>
            <p>No open tools.</p>
            <Button onClick={() => open('files')}>Open Files</Button>
            <Button onClick={() => void work.operation(reopen)}>Reopen closed tab</Button>
          </div>
        )}
      </div>
      {selectedAction && (
        <Dialog title={`Tab actions: ${tabName(selectedAction)}`} close={() => setActions(null)}>
          <div className="tab-action-grid">
            {[
              ['Split Right', () => split(selectedAction.id, 'horizontal')],
              ['Split Down', () => split(selectedAction.id, 'vertical')],
              ...(['left', 'top'] as const).map((edge) => [
                edge === 'left' ? 'Split Left' : 'Split Up',
                () =>
                  dockMove(
                    dockTab(
                      current.current,
                      selectedAction.id,
                      layout.panes.findIndex((p) => p.tabs.includes(selectedAction.id)),
                      edge,
                    ),
                  ),
              ]),
              [
                'Move to Other Pane',
                () => {
                  const i = layout.panes.findIndex((p) => p.tabs.includes(selectedAction.id));
                  update(moveDockTab(current.current, selectedAction.id, i === 0 ? 1 : 0));
                },
              ],
              [
                'Move Left',
                () => {
                  const i = layout.panes.findIndex((p) => p.tabs.includes(selectedAction.id));
                  update(
                    moveDockTab(
                      current.current,
                      selectedAction.id,
                      i,
                      Math.max(0, layout.panes[i].tabs.indexOf(selectedAction.id) - 1),
                    ),
                  );
                },
              ],
              [
                'Move Right',
                () => {
                  const i = layout.panes.findIndex((p) => p.tabs.includes(selectedAction.id));
                  update(
                    moveDockTab(
                      current.current,
                      selectedAction.id,
                      i,
                      layout.panes[i].tabs.indexOf(selectedAction.id) + 1,
                    ),
                  );
                },
              ],
              [
                'Maximize Pane',
                () => setFocus(layout.panes.findIndex((p) => p.tabs.includes(selectedAction.id))),
              ],
              ['Close', () => void work.operation(() => close(selectedAction.id))],
            ].map(([label, fn]) => (
              <Button
                key={label as string}
                onClick={() => {
                  (fn as () => void)();
                  setActions(null);
                }}
              >
                {label as string}
              </Button>
            ))}
          </div>
        </Dialog>
      )}
      {confirm && (
        <Dialog title="Close running terminal?" close={() => setConfirm(null)}>
          <p>
            Closing this tab stops its shell and running commands. Hiding or moving it keeps them
            running.
          </p>
          <div className="dialog-actions">
            <Button onClick={() => setConfirm(null)}>Keep terminal</Button>
            <Button
              variant="danger"
              onClick={() => void work.operation(() => close(confirm, true))}
            >
              Close terminal
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
function DockGit({ workspace, revision }: { workspace?: Workspace; revision: number }) {
  const [git, setGit] = useState<GitInfo | null>(null),
    [diff, setDiff] = useState<{ path: string; text: string } | null>(null),
    [error, setError] = useState('');
  async function refresh() {
    if (!workspace) return;
    try {
      setGit(await request('workspace.git', { workspaceId: workspace.id }));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    setGit(null);
    void refresh();
  }, [workspace?.id, revision]);
  return (
    <div className="dock-git">
      <header>
        <strong>{git?.branch || 'Git'}</strong>
        <Button onClick={() => void refresh()} disabled={!workspace}>
          Refresh Git status
        </Button>
      </header>
      {error && <p role="alert">{error}</p>}
      {git?.repository ? (
        <>
          <p>
            {git.files.length ? `${git.files.length} changed / untracked` : 'Working tree clean'}
          </p>
          {git.files.map((f) => (
            <button
              key={f.path}
              title={`View diff for ${f.path}`}
              onClick={() =>
                void request('workspace.gitDiff', { workspaceId: workspace!.id, path: f.path })
                  .then((text) => setDiff({ path: f.path, text }))
                  .catch((e) => setError(e.message))
              }
            >
              <code>{f.status}</code> {f.path}
            </button>
          ))}
        </>
      ) : (
        <p>{git?.error || 'Read-only repository awareness'}</p>
      )}
      {diff && (
        <Dialog title={`Git diff: ${diff.path}`} wide close={() => setDiff(null)}>
          <pre className="git-diff-preview">{diff.text}</pre>
        </Dialog>
      )}
    </div>
  );
}
