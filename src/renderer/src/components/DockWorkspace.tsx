import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { takePendingFile } from '../openFile';
import {
  initialDock,
  addDockTab,
  closeDockTab,
  moveDockTab,
  dockTab,
  dockTree,
  dockGeometry,
  resizeDockSplit,
  type DockSplit,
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
import { AntigravityTerminal, WorkspaceTerminal } from './WorkspaceTerminal';
import { BrowserPreview } from './BrowserPreview';
import { Button, Dialog } from './ui';
import type { ToolLaunch } from '../../../shared/tools';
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
  launch,
}: {
  work: Work;
  workspace?: Workspace;
  tool: string | null | undefined;
  visible: boolean;
  mutate: (path: string, action: () => Promise<string | boolean>) => Promise<void>;
  launch?: ToolLaunch | null;
}) {
  const { data, refresh, notify } = useMilo(),
    agent = useAgent();
  const [layout, setLayout] = useState<DockLayout>(initialDock),
    [activePane, setActivePane] = useState(0),
    [focus, setFocus] = useState<number | null>(null),
    [actions, setActions] = useState<string | null>(null),
    [confirm, setConfirm] = useState<string | null>(null),
    [error, setError] = useState('');
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [dragged, setDragged] = useState<string | null>(null);
  const [preview, setPreview] = useState<DockLayout | null>(null);
  const [insertion, setInsertion] = useState<string | null>(null);
  const previewRef = useRef<DockLayout | null>(null);
  const pointer = useRef<{ id: string; x: number; y: number; pointerId: number } | null>(null);
  const suppressClick = useRef(false);
  const [undo, setUndo] = useState<DockLayout[]>([]);
  function endDrag() {
    drag.current = null;
    setDragged(null);
    setPreview(null);
    previewRef.current = null;
    setInsertion(null);
    pointer.current = null;
  }
  function dockMove(next: DockLayout) {
    if (next === current.current) {
      notify('This split would be too small. Group tabs here or widen the workspace.');
      return;
    }
    const previous = current.current;
    setUndo((old) => [...old.slice(-9), previous]);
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
    resizing = useRef<string | null>(null);
  const key = workspace?.id || 'no-workspace';
  const consumedLaunch = useRef('');
  const terminalSeeds = useRef(new Map<string, ToolLaunch>());
  // Changing a tab's token moves keyboard focus into its terminal.
  const [focusTokens, setFocusTokens] = useState<Record<string, string>>({});
  const [terminalMenu, setTerminalMenu] = useState(false);
  const [agyAvailability, setAgyAvailability] = useState<{ ready: boolean; reason: string } | null>(null);
  const [cliAvailability, setCliAvailability] = useState<Partial<Record<'codex' | 'claude-code' | 'cursor', boolean>>>({});
  useEffect(() => {
    let live=true,reading=false;
    const timer=setInterval(async()=>{
      if(reading||!current.current.tabs.some(t=>t.kind==='browser'))return;
      reading=true;
      try {
        const pages=await request('preview.tabs',undefined);
        if(!live)return;
        let changed=false;
        const tabs=current.current.tabs.map(t=>{
          const page=t.kind==='browser'&&t.id!=='browser'?pages.find(p=>p.id===t.id):undefined;
          const title=page?.title.slice(0,100);
          if(title&&title!==t.title){changed=true;return {...t,title};}return t;
        });
        if(changed)update({...current.current,tabs});
      } catch {} finally {reading=false;}
    },700);
    return()=>{live=false;clearInterval(timer);};
  },[]);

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
  const resetRevision = useRef(data.preferences.layoutResetRevision || 0);
  useEffect(() => {
    if (resetRevision.current === (data.preferences.layoutResetRevision || 0)) return;
    resetRevision.current = data.preferences.layoutResetRevision || 0;
    prefs.current = data.preferences.dockLayouts || {};
    if (loaded.current === key) {
      update(data.preferences.dockLayouts?.[key] || current.current, false);
      setFocus(null);
      setActivePane(0);
      setUndo([]);
    }
  }, [data.preferences.layoutResetRevision]);
  function update(next: DockLayout, persist = true) {
    next = {
      ...next,
      panes: next.panes.map((p) => (p.id ? p : { ...p, id: `pane:${p.tabs[0] || 'main'}` })),
      tree: dockTree(next),
    };
    current.current = next;
    setLayout(next);
    if (persist) {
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
    let next = data.preferences.dockLayouts?.[key] || initialDock();
    // Browser pages belong to the app session, even when a folder is opened later.
    for (const tab of current.current.tabs.filter(t=>t.kind==='browser'))
      if(!next.tabs.some(t=>t.id===tab.id)) next=addDockTab(next,tab,0);
    update(next, false);
    setActivePane(0);
    setFocus(null);
  }, [key, work.ready]);
  useEffect(() => {
    const requestKey = launch?.request || launch?.id;
    if (!launch || consumedLaunch.current === requestKey || !work.ready || (launch.workspaceId && launch.workspaceId !== workspace?.id)) return;
    consumedLaunch.current = requestKey!;
    if (launch.terminal) terminalSeeds.current.set(launch.id, launch);
    // Adding an existing tab only activates it, so a repeated request focuses instead of duplicating.
    const next = addDockTab(
      current.current,
      { id: launch.id, kind: launch.kind, title: launch.title, ...(launch.profile ? { profile: launch.profile } : {}) },
      activePane,
    );
    update(next);
    const pane = next.panes.findIndex((p) => p.tabs.includes(launch.id));
    if (pane >= 0) setActivePane(pane);
    if (launch.kind === 'terminal') setFocusTokens((tokens) => ({ ...tokens, [launch.id]: requestKey! }));
  }, [launch, work.ready, key]);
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
    });
    observer.observe(canvas.current);
    return () => observer.disconnect();
  }, []);
  function open(kind: ToolKind) {
    const next = current.current;
    // Prefer a tab of this kind that is already showing (for example one a launch just focused).
    const showing = next.panes
      .map((p) => next.tabs.find((t) => t.id === p.active))
      .find((t) => t?.kind === kind && (kind !== 'editor' || t.path === work.active));
    const existing =
      showing ||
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
  // Files named in chat (code blocks): open them here, also when the request came before this mounted.
  useEffect(() => {
    const take = () => {
      const path = takePendingFile();
      if (path) void work.operation(() => openFile(path)).catch(() => {});
    };
    take();
    window.addEventListener('milo:open-file', take);
    return () => window.removeEventListener('milo:open-file', take);
  }, []);
  // Workspace Hub: bring an existing tab (editor file, terminal, browser) to the front of its pane.
  useEffect(() => {
    const focus = (e: Event) => {
      const id = (e as CustomEvent<{ id: string }>).detail?.id;
      const layout = current.current;
      const pane = layout.panes.findIndex((p) => p.tabs.includes(id));
      if (pane < 0) return;
      setActivePane(pane);
      update({ ...layout, panes: layout.panes.map((p, n) => (n === pane ? { ...p, active: id } : p)) });
      const tab = layout.tabs.find((t) => t.id === id);
      if (tab?.path) work.setActive(tab.path);
    };
    window.addEventListener('milo:focus-tab', focus);
    return () => window.removeEventListener('milo:focus-tab', focus);
  }, []);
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
      terminalSeeds.current.delete(id);
    }
    if (tab.kind === 'browser') await request('preview.close', {id:tab.id});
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
    if (next.panes.length === 1 && next.panes[0].tabs.length === 1)
      next = addDockTab(next, { id: 'files', kind: 'files' });
    const source = next.panes.findIndex((p) => p.tabs.includes(id));
    const other = next.panes.findIndex((_, i) => i !== source);
    const target = other >= 0 ? other : source;
    const candidate =
      next.panes.length <= 2
        ? moveDockTab({ ...next, tree: undefined, direction }, id, 1)
        : dockTab(next, id, target, direction === 'horizontal' ? 'right' : 'bottom');
    if (fits(candidate)) {
      dockMove(candidate);
      setActivePane(candidate.panes.findIndex((p) => p.tabs.includes(id)));
    } else notify('Widen or maximize the tools before splitting.');
  }
  const baseGeometry = dockGeometry(layout);
  const needsFocus = baseGeometry.panes.some(
    (p) => (p.width * canvasSize.width) / 100 < 250 || (p.height * canvasSize.height) / 100 < 210,
  );
  const focused =
    focus !== null
      ? Math.min(focus, Math.max(0, layout.panes.length - 1))
      : needsFocus
        ? Math.min(activePane, Math.max(0, layout.panes.length - 1))
        : null;
  const shown = preview || layout;
  const geometry = dockGeometry(shown);
  const displayedFocus = preview && fits(preview) ? null : focused;
  function area(pane: number, header = false) {
    const group = shown.panes[pane];
    const r =
      displayedFocus !== null
        ? { x: 0, y: 0, width: 100, height: 100 }
        : geometry.panes.find((r) => r.id === group?.id) || { x: 0, y: 0, width: 100, height: 100 };
    return {
      position: 'absolute' as const,
      left: `${r.x}%`,
      width: `calc(${r.width}% - 3px)`,
      top: header ? `${r.y}%` : `calc(${r.y}% + 42px)`,
      height: header ? '42px' : `calc(${r.height}% - 45px)`,
    };
  }
  function fits(next: DockLayout) {
    return dockGeometry(next).panes.every(
      (r) =>
        (r.width * canvasSize.width) / 100 >= 250 && (r.height * canvasSize.height) / 100 >= 210,
    );
  }
  function hover(x: number, y: number) {
    if (!drag.current || !canvas.current) return;
    const b = canvas.current.getBoundingClientRect();
    if (x < b.left || x > b.right || y < b.top || y > b.bottom) {
      previewRef.current = null;
      setPreview(null);
      setInsertion(null);
      return;
    }
    const original = dockGeometry(current.current).panes;
    const target =
      focused !== null
        ? original[focused]
        : original.find(
            (r) =>
              x >= b.x + (r.x * b.width) / 100 &&
              x <= b.x + ((r.x + r.width) * b.width) / 100 &&
              y >= b.y + (r.y * b.height) / 100 &&
              y <= b.y + ((r.y + r.height) * b.height) / 100,
          );
    if (!target) return;
    const index = current.current.panes.findIndex((p) => p.id === target.id);
    const r = focused !== null ? { ...target, x: 0, y: 0, width: 100, height: 100 } : target;
    const left = b.x + (r.x * b.width) / 100,
      top = b.y + (r.y * b.height) / 100,
      w = (r.width * b.width) / 100,
      h = (r.height * b.height) / 100;
    const header = y - top < 42;
    const dx = (x - left) / w,
      dy = (y - top) / h;
    const candidates: [DockEdge, number][] = [
      ['left', dx],
      ['right', 1 - dx],
      ['top', dy],
      ['bottom', 1 - dy],
    ];
    candidates.sort((a, b) => a[1] - b[1]);
    const edge: DockEdge = header
      ? 'center'
      : candidates[0][1] < 0.22
        ? candidates[0][0]
        : 'center';
    let next = dockTab(current.current, drag.current, index, edge);
    let mark: string | null = null;
    if (header) {
      const header = [...document.querySelectorAll<HTMLElement>('.dock-tabs')].find(
        (el) => el.dataset.paneId === target.id,
      );
      const tabs = [...(header?.querySelectorAll<HTMLElement>('.dock-tab') || [])].filter(
        (el) => el.dataset.id !== drag.current,
      );
      const hit = tabs.find(
        (el) => x < el.getBoundingClientRect().x + el.getBoundingClientRect().width / 2,
      );
      const order = current.current.panes[index].tabs.filter((id) => id !== drag.current);
      const at = hit ? order.indexOf(hit.dataset.id!) : order.length;
      next = moveDockTab(current.current, drag.current, index, at);
      mark = hit ? hit.dataset.id! : 'end:' + target.id;
    }
    if (!fits(next)) next = moveDockTab(current.current, drag.current, index);
    if (!fits(next) && focused !== null) next = current.current;
    previewRef.current = next;
    setPreview(next);
    setInsertion(mark);
  }
  const dragHandlers = useRef({ move: (_e: PointerEvent) => {}, up: (_e: PointerEvent) => {} });
  dragHandlers.current = {
    move(e) {
      const p = pointer.current;
      // Native focus/capture changes can send a hover from the OS cursor during
      // a drag. Only the held primary pointer may change the proposed layout.
      if (!p || e.pointerId !== p.pointerId || !(e.buttons & 1)) return;
      if (!drag.current) {
        if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 7) return;
        drag.current = p.id;
        setDragged(p.id);
        canvas.current?.setPointerCapture(p.pointerId);
      }
      e.preventDefault();
      hover(e.clientX, e.clientY);
    },
    up(e) {
      if (!pointer.current || e.pointerId !== pointer.current.pointerId) return;
      if (drag.current) {
        suppressClick.current = true;
        e.preventDefault();
        if (previewRef.current && previewRef.current !== current.current)
          dockMove(previewRef.current);
        requestAnimationFrame(() => {
          suppressClick.current = false;
        });
      }
      endDrag();
    },
  };
  useEffect(() => {
    const move = (e: PointerEvent) => dragHandlers.current.move(e),
      up = (e: PointerEvent) => dragHandlers.current.up(e);
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && pointer.current) {
        e.preventDefault();
        endDrag();
      }
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', endDrag);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', endDrag);
      window.removeEventListener('keydown', escape, true);
    };
  }, []);
  function splitRatio(split: DockSplit, value: number) {
    const axis = split.direction === 'horizontal' ? 'width' : 'height';
    const available = (canvasSize[axis] * split[axis]) / 100;
    const min = Math.min(45, (100 * (axis === 'width' ? 250 : 210)) / Math.max(1, available));
    return Math.max(Math.max(20, min), Math.min(Math.min(80, 100 - min), value));
  }
  const tabName = (t: DockTab) =>
    t.title || t.path?.split('/').pop() ||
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
        <div className="terminal-profile-menu">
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
          <Button
            className="terminal-profile-toggle"
            aria-label="Terminal profiles"
            title="Terminal profiles"
            disabled={!workspace || layout.tabs.length >= 30}
            aria-haspopup="menu"
            aria-expanded={terminalMenu}
            onClick={() => {
              setTerminalMenu((v) => !v);
              setAgyAvailability(null);
              // Installation only (runs `--version`); no app-server or sign-in check starts.
              void request('accounts.status', undefined)
                .then((snapshot) => {
                  for (const runtime of ['codex', 'claude-code', 'cursor'] as const)
                    setCliAvailability((v) => ({ ...v, [runtime]: Boolean(snapshot.accounts.find((x) => x.runtime === runtime)?.installed) }));
                })
                .catch(() => setCliAvailability({ codex: false, 'claude-code': false, cursor: false }));
              void request('antigravity.detect', undefined)
                .then((d) =>
                  setAgyAvailability(
                    d.installed && d.compatible
                      ? { ready: true, reason: '' }
                      : {
                          ready: false,
                          reason: d.installed ? 'This Antigravity CLI needs an update.' : 'Antigravity CLI is not installed.',
                        },
                  ),
                )
                .catch(() => setAgyAvailability({ ready: false, reason: 'Antigravity CLI could not be checked.' }));
            }}
          >
            ▾
          </Button>
          {terminalMenu && (
            <div className="terminal-profile-list" role="menu" aria-label="Terminal profiles" onKeyDown={(e) => { if (e.key === 'Escape') setTerminalMenu(false); }}>
              <button
                role="menuitem"
                autoFocus
                onClick={() => {
                  setTerminalMenu(false);
                  const id = `terminal:${crypto.randomUUID()}`;
                  update(addDockTab(current.current, { id, kind: 'terminal' }, activePane));
                }}
              >
                PowerShell
              </button>
              <button
                role="menuitem"
                disabled={!agyAvailability?.ready}
                onClick={() => {
                  setTerminalMenu(false);
                  if (!workspace) return;
                  void work.operation(async () => {
                    await request('antigravity.terminal', { kind: 'interactive', workspaceId: workspace.id });
                  });
                }}
              >
                Antigravity CLI
              </button>
              {(['codex', 'claude-code', 'cursor'] as const).map((runtime) => (
                <button
                  key={runtime}
                  role="menuitem"
                  disabled={cliAvailability[runtime] === false}
                  title={cliAvailability[runtime] === false ? 'Not installed. See Settings → AI & Agents.' : undefined}
                  onClick={() => {
                    setTerminalMenu(false);
                    if (!workspace) return;
                    void work.operation(async () => {
                      await request('cliRuntime.terminal', { runtime, purpose: 'interactive', workspaceId: workspace.id });
                    });
                  }}
                >
                  {runtime === 'codex' ? 'Codex CLI' : runtime === 'cursor' ? 'Cursor' : 'Claude Code'}
                </button>
              ))}
              {agyAvailability && !agyAvailability.ready && (
                <p className="terminal-profile-reason">
                  {agyAvailability.reason}{' '}
                  <button
                    onClick={() => {
                      setTerminalMenu(false);
                      window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'models' } }));
                    }}
                  >
                    Installation settings
                  </button>
                </p>
              )}
            </div>
          )}
        </div>
        <Button disabled={layout.tabs.length >= 30} onClick={()=>void work.operation(async()=>{const tab=await request('preview.new',undefined);update(addDockTab(current.current,{id:tab.id,kind:'browser',title:'Browser'},activePane));})}>+ Browser</Button>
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
      {(focus !== null || (needsFocus && layout.panes.length > 1)) && (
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
          {needsFocus && focus === null && (
            <span>Focused layout · widen the tools to see all panes</span>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="dock-canvas" ref={canvas} data-dragging={dragged || undefined}>
        {shown.panes.map((pane, i) => (
          <div
            key={pane.id || `header-${i}`}
            className="dock-tabs"
            data-pane-id={pane.id}
            role="tablist"
            aria-label={`Tool pane ${i + 1}`}
            style={{
              ...area(i, true),
              display: displayedFocus !== null && displayedFocus !== i ? 'none' : undefined,
            }}
          >
            {pane.tabs.map((id) => {
              const tab = layout.tabs.find((t) => t.id === id)!;
              if (!tab) return null;
              return (
                <div
                  key={id}
                  className={`dock-tab ${pane.active === id ? 'active' : ''}`}
                  data-id={id}
                  draggable={false}
                  onPointerDown={(e) => {
                    if (e.button !== 0 || !(e.target as HTMLElement).closest('[role=tab]')) return;
                    pointer.current = { id, x: e.clientX, y: e.clientY, pointerId: e.pointerId };
                  }}
                  data-insertion={
                    insertion === id ||
                    (insertion === `end:${pane.id}` && id === dragged) ||
                    undefined
                  }
                >
                  <button
                    role="tab"
                    aria-selected={pane.active === id}
                    title={tab.path || tabName(tab)}
                    onClick={() => {
                      if (suppressClick.current) return;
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
        {dragged && preview && (
          <div
            className="dock-live-preview"
            aria-hidden
            data-preview-tab={dragged}
            style={(() => {
              const i = shown.panes.findIndex((p) => p.tabs.includes(dragged));
              const r = geometry.panes.find((r) => r.id === shown.panes[i]?.id)!;
              return displayedFocus !== null
                ? { left: '0%', top: '0%', width: '100%', height: '100%' }
                : r
                  ? {
                      left: `${r.x}%`,
                      top: `${r.y}%`,
                      width: `${r.width}%`,
                      height: `${r.height}%`,
                    }
                  : {};
            })()}
          />
        )}
        {displayedFocus === null &&
          geometry.splits.map((split, i) => {
            const horizontal = split.direction === 'horizontal',
              ratio = split.ratio;
            return (
              <div
                key={split.id}
                role="separator"
                aria-label={i === 0 ? 'Resize tool split' : `Resize tool split ${i + 1}`}
                aria-orientation={horizontal ? 'vertical' : 'horizontal'}
                aria-valuenow={Math.round(ratio)}
                aria-valuemin={20}
                aria-valuemax={80}
                tabIndex={0}
                className={`dock-divider ${horizontal ? 'vertical' : 'horizontal'}`}
                style={{
                  position: 'absolute',
                  left: horizontal
                    ? `calc(${split.x + (split.width * ratio) / 100}% - 3px)`
                    : `${split.x}%`,
                  top: horizontal
                    ? `${split.y}%`
                    : `calc(${split.y + (split.height * ratio) / 100}% - 3px)`,
                  width: horizontal ? '7px' : `${split.width}%`,
                  height: horizontal ? `${split.height}%` : '7px',
                  zIndex: 4,
                }}
                onPointerDown={(e) => {
                  resizing.current = split.id;
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (resizing.current !== split.id || !canvas.current) return;
                  const b = canvas.current.getBoundingClientRect();
                  const p = horizontal
                    ? ((e.clientX - b.x) / b.width) * 100
                    : ((e.clientY - b.y) / b.height) * 100;
                  const value =
                    (100 * (p - (horizontal ? split.x : split.y))) /
                    (horizontal ? split.width : split.height);
                  const next = resizeDockSplit(current.current, split.id, splitRatio(split, value));
                  if (fits(next)) update(next, false);
                }}
                onPointerUp={() => {
                  resizing.current = null;
                  update(current.current);
                }}
                onPointerCancel={() => {
                  resizing.current = null;
                  update(current.current);
                }}
                onKeyDown={(e) => {
                  if (['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(e.key)) {
                    e.preventDefault();
                    const next = resizeDockSplit(
                      current.current,
                      split.id,
                      splitRatio(
                        split,
                        ratio + (['ArrowLeft', 'ArrowUp'].includes(e.key) ? -2 : 2),
                      ),
                    );
                    if (fits(next)) update(next);
                  }
                }}
              />
            );
          })}
        {layout.tabs.map((tab) => {
          const pane = shown.panes.findIndex((p) => p.tabs.includes(tab.id));
          const active =
            pane >= 0 &&
            shown.panes[pane].active === tab.id &&
            (displayedFocus === null || displayedFocus === pane);
          const file = work.files.find((f) => f.path === tab.path);
          if (active && visible && file) visitedEditors.current.add(tab.id);
          return (
            <div
              key={tab.id}
              className={`dock-pane-content tool-${tab.kind}`}
              data-tab-id={tab.id}
              style={{ ...area(Math.max(0, pane)), display: active ? 'flex' : 'none' }}
              onFocusCapture={() => {
                if (drag.current) return;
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
                        visible={visible && active}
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
              {tab.kind === 'terminal' && tab.profile && (
                <AntigravityTerminal
                  profile={tab.profile}
                  tabId={tab.id}
                  workspaceId={workspace?.id || null}
                  visible={visible && active}
                  initialSession={terminalSeeds.current.get(tab.id)?.terminal}
                  focusToken={focusTokens[tab.id]}
                  closeTab={() => void work.operation(() => close(tab.id))}
                  ref={(handle) => {
                    if (handle) terminals.current.set(tab.id, handle);
                    else terminals.current.delete(tab.id);
                  }}
                />
              )}
              {tab.kind === 'terminal' && !tab.profile && (
                <WorkspaceTerminal
                  initialSession={terminalSeeds.current.get(tab.id)?.terminal}
                  setupCommand={terminalSeeds.current.get(tab.id)?.command}
                  interactiveCommand={terminalSeeds.current.get(tab.id)?.interactiveCommand}
                  ref={(handle) => {
                    if (handle) terminals.current.set(tab.id, handle);
                    else terminals.current.delete(tab.id);
                  }}
                  workspaceId={workspace?.id || null}
                  visible={visible && active}
                  single
                />
              )}
              {tab.kind === 'browser' && <BrowserPreview id={tab.id} visible={visible && active} onTitle={tab.id==='browser'?undefined:(title)=>{const label=title.slice(0,100);if(current.current.tabs.find(t=>t.id===tab.id)?.title!==label)update({...current.current,tabs:current.current.tabs.map(t=>t.id===tab.id?{...t,title:label}:t)});}} />}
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
