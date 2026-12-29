import { createContext, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AlertTriangle, ArrowLeft, Check, ChevronDown, FolderOpen, FolderPlus, FolderX, Search } from 'lucide-react';
import { projectFolderName, type ConversationProjectView, type ProjectChoice } from '../../../shared/conversationProject';
import { AnchoredPopover } from './AnchoredPopover';
import { onPhone } from '../device';
import { request, useMilo } from '../state';

export type ProjectView = ConversationProjectView;

/** In Work and Milo mode the project stands in the message box itself. The conversation gives it to whichever box is open. */
export const ComposerProject = createContext<ReactNode>(null);
export const ProjectInComposer = () => useContext(ComposerProject);

// Milo gave a conversation a folder by itself: whoever shows its project reads it again.
window.milo?.onPush?.((p) => void (p.type === 'project' && window.dispatchEvent(new CustomEvent(PROJECT_CHANGED, { detail: { chatId: p.chatId } }))));
/** Fires when a conversation's project changes, so the Hub and composer reload their project data. */
export const PROJECT_CHANGED = 'milo:project-changed';

/**
 * The conversation's project (v0.10.6): a compact chip near the title that opens a picker with
 * search, Milo projects, recent folders, New project…, Open folder… and No Project. It is the same in
 * Chat, Work, Auto and notes. Choosing changes only this conversation; it is refused while its agent
 * is working. A conversation that cannot leave its folder (`moved`, OpenCode) keeps it: choosing
 * another project starts a new conversation there and opens it.
 */
export function ProjectChip({ chatId, mode, locked, notes, moved }: { chatId: string; mode: 'chat' | 'work'; locked?: string; notes?: boolean; moved?: (chatId: string) => void }) {
  const { notify, refresh } = useMilo();
  const [project, setProject] = useState<ProjectView | null>(null);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const load = () =>
    request('project.forChat', { chatId })
      .then((p) => setProject((prev) => (prev && prev.key === p.key && JSON.stringify(prev) === JSON.stringify(p) ? prev : p)));
  useEffect(() => {
    setProject(null);
    // The phone may show a conversation before it has reached the computer.
    let again: ReturnType<typeof setTimeout>;
    let gone = false;
    const first = () => void load().catch(() => {
      if (!gone) again = setTimeout(first, 2000);
    });
    first();
    const changed = (e: Event) => (e as CustomEvent<{ chatId: string }>).detail?.chatId === chatId && void load().catch(() => {});
    window.addEventListener(PROJECT_CHANGED, changed);
    const focus = () => void load().catch(() => {});
    window.addEventListener('focus', focus);
    return () => {
      gone = true;
      clearTimeout(again);
      window.removeEventListener(PROJECT_CHANGED, changed);
      window.removeEventListener('focus', focus);
    };
  }, [chatId]);
  if (!project) return <span className="project-chip is-loading" aria-hidden="true" />;
  const toolsName = project.toolsPath ? project.toolsPath.split(/[\\/]/).filter(Boolean).at(-1) : null;
  // A conversation that never chose: Work mode will use the folder open in the tools (said so here).
  const pendingTools = project.kind === 'none' && project.source === 'default' && mode === 'work' && toolsName;
  const label = project.kind === 'folder' ? project.name : project.linked && !pendingTools ? project.linked : pendingTools ? `${toolsName} (open folder)` : 'No project';
  const title =
    project.kind === 'folder'
      ? `${project.name} — ${project.path}${project.available ? '' : ` (${project.error})`}${project.source === 'inferred' ? ' · from this conversation’s earlier work' : ''}`
      : pendingTools
        ? `Work mode will use ${project.toolsPath}, the folder open in the tools, when you send. Choose another project or No project here.`
        : project.linked
          ? `${project.linked} has no folder yet. Agents work in an empty Milo folder until you choose one here.`
          : mode === 'work' && project.source === 'default'
            ? 'No project yet: with your first message Milo makes a folder for this conversation in Documents > Milo Projects. Choose another one here.'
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
        <ChevronDown size={12} aria-hidden="true" />
      </button>
      {open && button.current && (
        <AnchoredPopover anchor={button.current} close={() => setOpen(false)} label="Choose project" width={380} align="start" className="project-popover">
          <ProjectMenu
            chatId={chatId}
            project={project}
            mode={mode}
            locked={locked}
            notes={notes}
            fresh={Boolean(moved)}
            done={(next, message, target) => {
              // Someone who already writes on keeps the focus.
              const elsewhere = document.activeElement !== document.body && !document.activeElement?.closest('.project-popover');
              setOpen(false);
              if (target !== chatId) {
                void refresh().then(() => moved?.(target));
                if (message) notify(message);
                return;
              }
              if (next) {
                setProject(next);
                window.dispatchEvent(new CustomEvent(PROJECT_CHANGED, { detail: { chatId } }));
                // The conversation shows the change (a project note) right away.
                void refresh();
              }
              if (message) notify(message);
              if (!elsewhere) button.current?.focus({ preventScroll: true });
            }}
          />
        </AnchoredPopover>
      )}
    </>
  );
}

function ProjectMenu({
  chatId,
  project,
  mode,
  locked,
  notes,
  fresh,
  done,
}: {
  chatId: string;
  project: ProjectView;
  mode: 'chat' | 'work';
  locked?: string;
  notes?: boolean;
  /** Choosing starts a new conversation instead of changing this one. */
  fresh: boolean;
  done: (next: ProjectView, message: string, chatId: string) => void;
}) {
  const [creating, setCreating] = useState(false);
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
  // Folders are chosen on the computer.
  const unlinked = (choices?.unlinked || []).filter((p) => match(p.name) && (!onPhone || notes));
  /** The conversation the choice applies to: this one, or a new one in the same mode. */
  const choose = async (run: (chatId: string) => Promise<ProjectView | null>, message: (p: ProjectView) => string, here = false) => {
    setBusy(true);
    setError('');
    try {
      const target = fresh && !here ? (await request('chat.create', { draft: true, fresh: true })).id : chatId;
      const next = await run(target);
      if (!next) return setBusy(false);
      if (target !== chatId) await request('chat.mode', { id: target, mode });
      done(next, message(next), target);
    } catch (e) {
      setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
      setBusy(false);
    }
  };
  const named = (p: ProjectView) =>
    fresh ? (p.kind === 'folder' ? `New conversation in ${p.name}.` : 'New conversation without a project.') : p.kind === 'folder' ? `This conversation now uses ${p.name}.` : p.linked ? `This conversation now belongs to ${p.linked}.` : 'This conversation now has no project.';
  if (creating) return <NewProject initial={query.trim()} busy={busy} error={error} back={() => { setError(''); setCreating(false); }} create={(name, locationToken) => void choose((id) => request('project.createForChat', { chatId: id, name, locationToken }), named)} />;
  return (
    <div className="project-menu">
      <header>
        <strong>{fresh ? 'Start in another project' : 'Project for this conversation'}</strong>
        <small className="muted">
          {fresh
            ? 'This OpenCode conversation stays in its folder. Choosing another project opens a new conversation there.'
            : 'Only this conversation changes. Agents work in the project’s folder; with No project they work in an empty folder of their own.'}
        </small>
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
          onClick={() => void choose((id) => request('project.setForChat', { chatId: id, target: { kind: 'none' } }), named)}
        >
          <FolderX size={14} aria-hidden="true" />
          <span>
            <strong>No project</strong>
            <small>General questions, study, research, documents. No project files or Git.</small>
          </span>
          {project.kind === 'none' && project.source === 'explicit' ? <Check size={14} aria-hidden="true" /> : null}
        </button>
        {projects.length + unlinked.length > 0 && <div className="project-group">Milo projects</div>}
        {projects.map((p) => (
          <button
            key={p.id}
            type="button"
            role="option"
            aria-selected={current(p.path)}
            className="project-option"
            disabled={busy || Boolean(locked) || !p.available}
            title={p.path}
            onClick={() => void choose((id) => request('project.setForChat', { chatId: id, target: { kind: 'project', projectId: p.id } }), named)}
          >
            <FolderOpen size={14} aria-hidden="true" />
            <span>
              <strong>{p.name}</strong>
              <small>{p.available ? p.path : `Folder missing: ${p.path}`}</small>
            </span>
            {current(p.path) ? <Check size={14} aria-hidden="true" /> : null}
          </button>
        ))}
        {unlinked.map((p) => (
          <button
            key={p.id}
            type="button"
            role="option"
            aria-selected={project.kind === 'none' && project.linked === p.name}
            className="project-option"
            disabled={busy || Boolean(locked)}
            onClick={() =>
              void choose(async (id) => {
                if (!notes) return request('project.chooseFolder', { chatId: id, projectId: p.id });
                // Notes need no folder: the project keeps them together.
                await request('project.setForChat', { chatId: id, target: { kind: 'none' } });
                await request('chat.update', { id, projectId: p.id });
                return request('project.forChat', { chatId: id });
              }, named)
            }
          >
            <FolderPlus size={14} aria-hidden="true" />
            <span>
              <strong>{p.name}</strong>
              <small>{notes ? 'No folder yet' : 'No folder yet. Choose its folder…'}</small>
            </span>
            {project.kind === 'none' && project.linked === p.name ? <Check size={14} aria-hidden="true" /> : null}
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
            onClick={() => void choose((id) => request('project.setForChat', { chatId: id, target: { kind: 'path', path: f.path } }), named)}
          >
            <FolderOpen size={14} aria-hidden="true" />
            <span>
              <strong>{f.name}</strong>
              <small>{f.available ? f.path : `Missing: ${f.path}`}</small>
            </span>
            {current(f.path) ? <Check size={14} aria-hidden="true" /> : null}
          </button>
        ))}
        {choices && !projects.length && !folders.length && !unlinked.length && q && <p className="muted project-empty">Nothing matches “{query}”.</p>}
      </div>
      {!onPhone && <footer className="project-actions">
        <button type="button" className="button button-primary" disabled={busy || Boolean(locked)} onClick={() => setCreating(true)}>
          <FolderPlus size={14} aria-hidden="true" /> New project…
        </button>
        <button type="button" className="button button-secondary" disabled={busy || Boolean(locked)} onClick={() => void choose((id) => request('project.chooseFolder', { chatId: id }), named)}>
          <FolderOpen size={14} aria-hidden="true" /> Open folder…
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
                true,
              )
            }
          >
            Show in tools
          </button>
        )}
      </footer>}
    </div>
  );
}

/** A name is enough: Milo makes the folder and shows where before it does. */
function NewProject({ initial, busy, error, back, create }: { initial: string; busy: boolean; error: string; back: () => void; create: (name: string, locationToken?: string) => void }) {
  const [name, setName] = useState(initial);
  const [place, setPlace] = useState<{ path: string; token?: string } | null>(null);
  const [failed, setFailed] = useState('');
  useEffect(() => {
    void request('project.newLocation', undefined).then((path) => setPlace((p) => p || { path })).catch((e) => setFailed((e as Error).message));
  }, []);
  const folder = projectFolderName(name);
  const slash = place?.path.includes('\\') ? '\\' : '/';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (folder && place && !busy) create(name.trim(), place.token);
  };
  return (
    <form className="project-menu project-new" onSubmit={submit}>
      <header>
        <strong>New project</strong>
        <small className="muted">Milo makes an empty folder with this name, and this conversation works in it.</small>
      </header>
      {(error || failed) && (
        <p className="inline-error" role="alert">
          {error || failed}
        </p>
      )}
      <label className="project-search">
        <input autoFocus aria-label="Project name" placeholder="Project name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="project-place">
        <span>
          <small>Folder</small>
          <span title={place?.path}>{place ? `${place.path.replace(/[\\/]+$/, '')}${slash}${folder || '…'}` : '…'}</span>
        </span>
        <button
          type="button"
          className="button button-ghost"
          disabled={busy}
          onClick={() => void request('directory.choose', undefined).then((chosen) => chosen && setPlace(chosen)).catch((e) => setFailed((e as Error).message))}
        >
          Change…
        </button>
      </div>
      <footer className="project-actions">
        <button type="submit" className="button button-primary" disabled={busy || !folder || !place}>
          <FolderPlus size={14} aria-hidden="true" /> Create project
        </button>
        <button type="button" className="button button-ghost" disabled={busy} onClick={back}>
          <ArrowLeft size={14} aria-hidden="true" /> Back
        </button>
      </footer>
    </form>
  );
}
