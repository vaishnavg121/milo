import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, FolderOpen, FolderPlus, FolderX, Search } from 'lucide-react';
import type { ConversationProject, ProjectChoice } from '../../../shared/conversationProject';
import { AnchoredPopover } from './AnchoredPopover';
import { request, useMilo } from '../state';

export type ProjectView = ConversationProject & { toolsPath: string | null; key: string };

/** Fires when a conversation's project changes, so the Hub and composer reload their project data. */
export const PROJECT_CHANGED = 'milo:project-changed';

/**
 * The conversation's project (v0.10.6): a compact chip near the title that opens a picker with
 * search, Milo projects, recent folders, Open folder… and No Project. Choosing changes only this
 * conversation; it is refused while its agent is working.
 */
export function ProjectChip({ chatId, mode, locked }: { chatId: string; mode: 'chat' | 'work'; locked?: string }) {
  const { notify, refresh } = useMilo();
  const [project, setProject] = useState<ProjectView | null>(null);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const load = () =>
    request('project.forChat', { chatId })
      .then((p) => setProject((prev) => (prev && prev.key === p.key && JSON.stringify(prev) === JSON.stringify(p) ? prev : p)))
      .catch(() => {});
  useEffect(() => {
    setProject(null);
    void load();
    const changed = (e: Event) => (e as CustomEvent<{ chatId: string }>).detail?.chatId === chatId && void load();
    window.addEventListener(PROJECT_CHANGED, changed);
    const focus = () => void load();
    window.addEventListener('focus', focus);
    return () => {
      window.removeEventListener(PROJECT_CHANGED, changed);
      window.removeEventListener('focus', focus);
    };
  }, [chatId]);
  if (!project) return <span className="project-chip is-loading" aria-hidden="true" />;
  const toolsName = project.toolsPath ? project.toolsPath.split(/[\\/]/).filter(Boolean).at(-1) : null;
  // A conversation that never chose: Work mode will use the folder open in the tools (said so here).
  const pendingTools = project.kind === 'none' && project.source === 'default' && mode === 'work' && toolsName;
  const label = project.kind === 'folder' ? project.name : pendingTools ? `${toolsName} (open folder)` : 'No project';
  const title =
    project.kind === 'folder'
      ? `${project.name} — ${project.path}${project.available ? '' : ` (${project.error})`}${project.source === 'inferred' ? ' · from this conversation’s earlier work' : ''}`
      : pendingTools
        ? `Work mode will use ${project.toolsPath}, the folder open in the tools, when you send. Choose another project or No project here.`
        : 'This conversation has no project: agents work in an empty Milo folder of their own.';
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`project-chip${project.kind === 'folder' && !project.available ? ' is-missing' : ''}${project.kind === 'none' ? ' is-none' : ''}`}
        aria-label={`Project: ${label}. Change project`}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={title}
        onClick={() => setOpen((o) => !o)}
      >
        {project.kind === 'folder' && !project.available ? <AlertTriangle size={13} aria-hidden="true" /> : project.kind === 'folder' ? <FolderOpen size={13} aria-hidden="true" /> : <FolderX size={13} aria-hidden="true" />}
        <span>{label}</span>
      </button>
      {open && button.current && (
        <AnchoredPopover anchor={button.current} close={() => setOpen(false)} label="Choose project" width={380} align="start" className="project-popover">
          <ProjectMenu
            chatId={chatId}
            project={project}
            locked={locked}
            done={(next, message) => {
              setOpen(false);
              if (next) {
                setProject(next);
                window.dispatchEvent(new CustomEvent(PROJECT_CHANGED, { detail: { chatId } }));
                // The conversation shows the change (a project note) right away.
                void refresh();
              }
              if (message) notify(message);
              button.current?.focus({ preventScroll: true });
            }}
          />
        </AnchoredPopover>
      )}
    </>
  );
}

function ProjectMenu({ chatId, project, locked, done }: { chatId: string; project: ProjectView; locked?: string; done: (next: ProjectView | null, message?: string) => void }) {
  const [choices, setChoices] = useState<ProjectChoice | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void request('project.choices', undefined).then(setChoices).catch((e) => setError((e as Error).message));
  }, []);
  const q = query.trim().toLowerCase();
  const match = (s: string) => !q || s.toLowerCase().includes(q);
  const projects = useMemo(() => (choices?.projects || []).filter((p) => match(p.name) || match(p.path)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || Number(b.recent) - Number(a.recent)), [choices, q]);
  const folders = (choices?.folders || []).filter((f) => match(f.name) || match(f.path));
  const current = (path: string) => project.kind === 'folder' && project.path.toLowerCase() === path.toLowerCase();
  const choose = async (run: () => Promise<ProjectView | null>, message: (p: ProjectView) => string) => {
    setBusy(true);
    setError('');
    try {
      const next = await run();
      if (next) done(next, message(next));
      else setBusy(false);
    } catch (e) {
      setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
      setBusy(false);
    }
  };
  const named = (p: ProjectView) => (p.kind === 'folder' ? `This conversation now uses ${p.name}.` : 'This conversation now has no project.');
  return (
    <div className="project-menu">
      <header>
        <strong>Project for this conversation</strong>
        <small className="muted">Only this conversation changes. Agents work in the project’s folder; with No project they work in an empty folder of their own.</small>
      </header>
      {locked && <p className="muted project-locked">{locked}</p>}
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
      <label className="project-search">
        <Search size={13} aria-hidden="true" />
        <input autoFocus aria-label="Search projects" placeholder="Search projects and folders" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="project-list" role="listbox" aria-label="Projects">
        <button
          type="button"
          role="option"
          aria-selected={project.kind === 'none' && project.source === 'explicit'}
          className="project-option"
          disabled={busy || Boolean(locked)}
          onClick={() => void choose(() => request('project.setForChat', { chatId, target: { kind: 'none' } }), named)}
        >
          <FolderX size={14} aria-hidden="true" />
          <span>
            <strong>No project</strong>
            <small>General questions, study, research, documents. No project files or Git.</small>
          </span>
          {project.kind === 'none' && project.source === 'explicit' ? <Check size={14} aria-hidden="true" /> : null}
        </button>
        {projects.length > 0 && <div className="project-group">Milo projects</div>}
        {projects.map((p) => (
          <button
            key={p.id}
            type="button"
            role="option"
            aria-selected={current(p.path)}
            className="project-option"
            disabled={busy || Boolean(locked) || !p.available}
            title={p.path}
            onClick={() => void choose(() => request('project.setForChat', { chatId, target: { kind: 'project', projectId: p.id } }), named)}
          >
            <FolderOpen size={14} aria-hidden="true" />
            <span>
              <strong>{p.name}</strong>
              <small>{p.available ? p.path : `Folder missing: ${p.path}`}</small>
            </span>
            {current(p.path) ? <Check size={14} aria-hidden="true" /> : null}
          </button>
        ))}
        {folders.length > 0 && <div className="project-group">Recent folders</div>}
        {folders.map((f) => (
          <button
            key={f.path}
            type="button"
            role="option"
            aria-selected={current(f.path)}
            className="project-option"
            disabled={busy || Boolean(locked) || !f.available}
            title={f.path}
            onClick={() => void choose(() => request('project.setForChat', { chatId, target: { kind: 'path', path: f.path } }), named)}
          >
            <FolderOpen size={14} aria-hidden="true" />
            <span>
              <strong>{f.name}</strong>
              <small>{f.available ? f.path : `Missing: ${f.path}`}</small>
            </span>
            {current(f.path) ? <Check size={14} aria-hidden="true" /> : null}
          </button>
        ))}
        {choices && !projects.length && !folders.length && q && <p className="muted project-empty">Nothing matches “{query}”.</p>}
      </div>
      <footer className="project-actions">
        <button type="button" className="button button-secondary" disabled={busy || Boolean(locked)} onClick={() => void choose(() => request('project.chooseFolder', { chatId }), named)}>
          <FolderPlus size={14} aria-hidden="true" /> Open folder…
        </button>
        {project.kind === 'folder' && project.available && project.toolsPath?.toLowerCase() !== project.path.toLowerCase() && (
          <button
            type="button"
            className="button button-ghost"
            disabled={busy}
            title="Open this project in the files, editor and terminals"
            onClick={() =>
              void choose(
                async () => ((await request('project.showInTools', { chatId })) ? { ...project, toolsPath: project.path } : null),
                (p) => `${p.kind === 'folder' ? p.name : 'The project'} is open in the tools.`,
              )
            }
          >
            Show in tools
          </button>
        )}
      </footer>
    </div>
  );
}
