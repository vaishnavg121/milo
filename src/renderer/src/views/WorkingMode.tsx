import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  Code2,
  Folder,
  Globe,
  Maximize2,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  TerminalSquare,
} from 'lucide-react';
import { defaultLayout, type WorkspaceLayout } from '../../../shared/appearance';
import { Button } from '../components/ui';
import { request, useMilo, type Route } from '../state';

type Dimension = 'explorer' | 'agent' | 'terminal';
const limits = { explorer: [15, 32], agent: [20, 38], terminal: [18, 48] };
export function WorkingMode({
  navigate,
  newChat,
}: {
  navigate: (route: Route) => void;
  newChat: (projectId?: string) => void;
}) {
  const { data, refresh } = useMilo();
  const [layout, setLayout] = useState<WorkspaceLayout>(() => ({
    ...defaultLayout,
    ...data.preferences.workspaceLayout,
  }));
  const current = useRef(layout);
  current.current = layout;
  const [saveError, setSaveError] = useState(''),
    [saving, setSaving] = useState(false);
  const queue = useRef(Promise.resolve());
  const saveGeneration = useRef(0);
  const body = useRef<HTMLDivElement>(null),
    grid = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    axis: Dimension;
    x: number;
    y: number;
    value: number;
    span: number;
  } | null>(null);
  const selected = data.projects.find((p) => p.id === layout.projectId);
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
      if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        change({ focus: !current.current.focus });
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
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
    const direction = ['ArrowLeft', 'ArrowDown'].includes(event.key)
      ? -1
      : ['ArrowRight', 'ArrowUp'].includes(event.key)
        ? 1
        : 0;
    if (!direction) return;
    event.preventDefault();
    const delta = direction * (axis === 'agent' ? -2 : 2);
    change({
      [axis]: Math.min(limits[axis][1], Math.max(limits[axis][0], current.current[axis] + delta)),
    });
  }
  function separator(axis: Dimension) {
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
  return (
    <div className={`working-mode ${layout.focus ? 'focus-mode' : ''} page-enter`}>
      <header className="working-toolbar">
        <div>
          <span className="eyebrow">WORKING MODE</span>
          <h1>Room to build.</h1>
        </div>
        <div className="workspace-toolbar-actions">
          <Button
            aria-pressed={layout.preview}
            onClick={() => change({ preview: !layout.preview })}
            disabled={layout.focus}
          >
            <Globe size={13} />
            Preview
          </Button>
          <Button aria-pressed={layout.focus} onClick={() => change({ focus: !layout.focus })}>
            <Maximize2 size={13} />
            {layout.focus ? 'Exit Focus Mode' : 'Focus Mode'}
          </Button>
          <Button onClick={() => change({ ...defaultLayout, projectId: layout.projectId })}>
            <RotateCcw size={12} />
            Reset layout
          </Button>
        </div>
      </header>
      <div className="workspace-banner">
        <ShieldCheck size={14} />
        <span>
          Layout foundation · Editor, file access, terminal, browser, and agents are not connected
          yet.
        </span>
      </div>
      <div
        className="working-body"
        ref={body}
        style={{
          gridTemplateRows: layout.focus
            ? 'minmax(0,1fr)'
            : `minmax(180px,1fr) 6px minmax(95px,${layout.terminal}%)`,
        }}
      >
        <div
          className="working-grid"
          ref={grid}
          style={{
            gridTemplateColumns: layout.focus
              ? 'minmax(0,1fr)'
              : `minmax(120px,${layout.explorer}fr) 6px minmax(210px,${100 - layout.explorer - layout.agent}fr) 6px minmax(165px,${layout.agent}fr)`,
          }}
        >
          {!layout.focus && (
            <>
              <section className="work-panel explorer-panel">
                <header>
                  <Folder size={13} />
                  <h2>Explorer</h2>
                  <span className="neutral-badge">Metadata only</span>
                </header>
                <label className="workspace-project-label">
                  Project
                  <select
                    aria-label="Working project"
                    value={selected?.id || ''}
                    onChange={(e) => change({ projectId: e.target.value || null })}
                  >
                    <option value="">Choose a project</option>
                    {data.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                {selected ? (
                  <div className="project-root-row">
                    <Folder size={15} />
                    <strong>{selected.name}</strong>
                    <small>{selected.directory || 'No linked directory'}</small>
                  </div>
                ) : (
                  <p className="panel-help">
                    Select an existing project to keep your context close.
                  </p>
                )}
                <div className="explorer-unavailable">
                  <span className="disabled-tree-line" />
                  <span className="disabled-tree-line short" />
                  <p>
                    File browsing is not enabled.
                    <br />
                    Your source files stay untouched.
                  </p>
                </div>
              </section>
              {separator('explorer')}
            </>
          )}
          <section className="work-panel editor-panel">
            <header>
              <Code2 size={13} />
              <h2>Editor</h2>
              <span className="neutral-badge">Setup required · M1B</span>
            </header>
            <div className="editor-surface">
              <span className="editor-symbol">
                <Code2 size={35} />
              </span>
              <h2>A clear view of the work.</h2>
              <p>
                The editor will live here. No files are open,
                <br />
                and no code is being edited or executed.
              </p>
              <span className="editor-caption">
                {selected?.name || 'Your next project'} <span>·</span> Local workspace foundation
              </span>
            </div>
            {layout.preview && !layout.focus && (
              <section className="browser-placeholder">
                <div>
                  <Globe size={13} />
                  <h3>Browser preview</h3>
                  <span className="neutral-badge">Unavailable</span>
                </div>
                <input
                  aria-label="Browser preview address"
                  disabled
                  placeholder="Browser integration required"
                />
                <p>No preview server or embedded website is running.</p>
              </section>
            )}
          </section>
          {!layout.focus && (
            <>
              {separator('agent')}
              <section className="work-panel agent-panel">
                <header>
                  <MessageCircle size={13} />
                  <h2>Agent conversation</h2>
                </header>
                <div className="agent-setup">
                  <span className="neutral-badge">No agent connected</span>
                  <h3>
                    Context first.
                    <br />
                    Connection next.
                  </h3>
                  <p>
                    No sessions, models, or accounts are active. Saved project notes remain
                    available.
                  </p>
                  <Button onClick={() => newChat(selected?.id)}>
                    <MessageCircle size={13} />
                    Open a local note
                  </Button>
                  <button className="arrow-link" onClick={() => navigate({ page: 'agents' })}>
                    Integration roadmap
                  </button>
                </div>
                <textarea
                  aria-label="Agent message"
                  disabled
                  placeholder="Connect an agent in a later milestone to start a coding session."
                  rows={3}
                />
              </section>
            </>
          )}
        </div>
        {!layout.focus && (
          <>
            {separator('terminal')}
            <section className="work-panel terminal-panel">
              <header>
                <TerminalSquare size={13} />
                <h2>Terminal</h2>
                <span className="neutral-badge">Execution disabled</span>
              </header>
              <div className="terminal-surface">
                <span>Terminal integration is not enabled in this milestone.</span>
                <p>No shell process is running. Commands cannot be entered or executed.</p>
              </div>
            </section>
          </>
        )}
      </div>
      <footer className="working-status">
        <span>
          <span className="local-dot" />
          {selected?.name || 'No project selected'}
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
  );
}
