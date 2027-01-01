import { FilePath } from './FilePath';
import { GitHubBar } from './GitHubBar';
import { takeRepo } from '../openRepo';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GitBranch, ArrowLeftRight, ExternalLink, Globe, Maximize2, RefreshCw, X } from 'lucide-react';
import { mergeHubAnswer, type HubAgentState, type HubOrder, type HubState } from '../../../shared/hub';
import type { DockTab as ToolTab } from '../../../shared/dock';
import { request, useMilo } from '../state';
import { requestOpenFile } from '../openFile';
import { Button, IconButton } from './ui';
import { PROJECT_CHANGED } from './ProjectPicker';

const STATE_LABEL: Record<HubAgentState, string> = {
  idle: 'Idle',
  thinking: 'Thinking',
  streaming: 'Writing',
  executing: 'Executing',
  'running-tests': 'Running tests',
  'waiting-for-user': 'Waiting for you',
  'waiting-for-permission': 'Waiting for approval',
  cancelling: 'Stopping',
  completed: 'Completed',
  stopped: 'Stopped',
  failed: 'Failed',
};
const LIVE: HubAgentState[] = ['thinking', 'streaming', 'executing', 'running-tests', 'waiting-for-user', 'waiting-for-permission'];
const elapsed = (iso: string | null, now: number) => {
  if (!iso) return '';
  const s = Math.max(0, Math.floor((now - Date.parse(iso)) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
};
const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString();
};

/** Bring a tool's existing tab to the front (never a duplicate instance). */
const focusTab = (id: string) =>
  // After the tool has opened (two frames), so the requested tab wins over the tool's default one.
  requestAnimationFrame(() => requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('milo:focus-tab', { detail: { id } }))));

export type HubView = 'overview' | 'git' | 'workspace' | 'activity' | 'plugins';
const VIEWS: [HubView, string][] = [
  ['overview', 'Overview'],
  ['git', 'Git'],
  ['workspace', 'Workspace'],
  ['activity', 'Activity'],
  ['plugins', 'Plugins'],
];
const remembered = (): HubView => {
  try {
    const v = sessionStorage.getItem('milo.hub.view') as HubView | null;
    return v && VIEWS.some(([id]) => id === v) ? v : 'overview';
  } catch {
    return 'overview';
  }
};

/** A small diff preview: the first lines of `git diff` for one file of this conversation's project. */
function DiffPreview({ chatId, path }: { chatId: string; path: string }) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void request('hub.diff', { chatId, path })
      .then((d) => live && setText(d || 'No textual difference (new, binary or staged-only file).'))
      .catch((e) => live && setText((e as Error).message));
    return () => void (live = false);
  }, [chatId, path]);
  if (text === null) return <p className="muted hub-diff">Reading the diff…</p>;
  const lines = text.split(/\r?\n/);
  return (
    <pre className="hub-diff" aria-label={`Changes in ${path}`}>
      {lines.slice(0, 160).map((l, i) => (
        <span key={i} className={l.startsWith('+') && !l.startsWith('+++') ? 'is-add' : l.startsWith('-') && !l.startsWith('---') ? 'is-del' : l.startsWith('@@') ? 'is-hunk' : ''}>
          {l || ' '}
          {'\n'}
        </span>
      ))}
      {lines.length > 160 ? <span className="muted">… {lines.length - 160} more lines in the Git view</span> : null}
    </pre>
  );
}

function Section({ label, title, count, children, action }: { label: string; title: string; count?: number; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="hub-section" aria-label={label}>
      <h3>
        <span>{title}</span>
        {count ? <span className="hub-count">{count}</span> : null}
        {action ? <span className="hub-section-action">{action}</span> : null}
      </h3>
      {children}
    </section>
  );
}

/**
 * Workspace Hub: one compact view of the open folder — what needs you, agents, Git, open tabs and
 * terminals, plugins and project facts — with links to the existing tools. Opened as a pop-up from
 * the toolbar (or as a full view in the side panel). It reads only; the one change it offers,
 * switching branches, happens only when you confirm it and only with a clean working tree.
 */
export function WorkspaceHub({
  chatId,
  openTool,
  openChat,
  onAttention,
  variant = 'full',
  onClose,
  onOpenFull,
  plugins,
}: {
  chatId: string;
  openTool?: (tool: string | null) => void;
  openChat: (id: string) => void;
  onAttention?: (n: number) => void;
  variant?: 'popover' | 'full';
  onClose?: () => void;
  onOpenFull?: () => void;
  /** The Plugins view (supplied by the plugin system). */
  plugins?: ReactNode;
}) {
  const { data, attempt, notify } = useMilo();
  const [hub, setHub] = useState<HubState | null>(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const [view, setViewState] = useState<HubView>(remembered);
  const [diff, setDiff] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ branch: string; remote: boolean } | null>(null);
  const [switching, setSwitching] = useState(false);
  const lastGit = useRef(0);
  // Stale answers are ignored: each request is numbered, and an answer for another conversation or
  // project (or older than one already shown) is dropped, so nothing from a previous project appears.
  // Git answers are ordered apart from the light ones, which can overtake them.
  const seq = useRef(0);
  const shown = useRef<HubOrder>({ live: 0, git: 0 });
  const latest = useRef<HubState | null>(null);
  latest.current = hub;
  const scopeFor = useRef(chatId);
  scopeFor.current = chatId;
  const setView = (v: HubView) => {
    setViewState(v);
    try {
      sessionStorage.setItem('milo.hub.view', v);
    } catch {}
  };
  const load = async (git: boolean) => {
    const n = ++seq.current;
    const asked = chatId;
    try {
      const next = await request('hub.state', { chatId, git });
      if (asked !== scopeFor.current) return;
      const merged = mergeHubAnswer(latest.current, shown.current, n, git, next);
      if (!merged) return;
      if (merged.order.git === n) lastGit.current = Date.now();
      shown.current = merged.order;
      // Kept at once: another answer can arrive before the next render.
      latest.current = merged.hub;
      setHub(merged.hub);
      if (merged.order.live !== n) return;
      onAttention?.(next.pending.length);
      setError('');
    } catch (e) {
      if (asked === scopeFor.current) setError((e as Error).message);
    }
  };
  // Live while open: agents, tabs and terminals every 3 s (in memory, cheap); Git on open, on
  // Refresh, when the window regains focus, and at most every 20 s. Nothing runs when closed.
  useEffect(() => {
    // Also drops answers still on their way for the previous conversation or project.
    const restart = () => {
      latest.current = null;
      shown.current = { live: seq.current + 1, git: seq.current + 1 };
      setHub(null);
      setDiff(null);
      setConfirm(null);
      void load(true);
    };
    restart();
    const changed = (e: Event) => {
      if ((e as CustomEvent<{ chatId: string }>).detail?.chatId !== chatId) return;
      restart();
    };
    window.addEventListener(PROJECT_CHANGED, changed);
    const tick = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void load(Date.now() - lastGit.current > 20000);
      setNow(Date.now());
    }, 3000);
    const focus = () => void load(true);
    window.addEventListener('focus', focus);
    return () => {
      clearInterval(tick);
      window.removeEventListener('focus', focus);
      window.removeEventListener(PROJECT_CHANGED, changed);
    };
  }, [chatId]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const openPlugins = (detail: { tab?: string; id?: string } = {}) => {
    window.dispatchEvent(new CustomEvent('milo:open-plugins', { detail }));
    if (variant === 'popover') onClose?.();
  };
  const goTo = (target: { chatId: string | null; parentId: string | null; pluginId?: string }) => {
    if (target.pluginId) return openPlugins({ tab: 'installed', id: target.pluginId });
    if (!target.chatId) return openTool?.(null);
    if (target.parentId) {
      // A side conversation: open its main conversation with the side panel on it.
      void attempt(async () => {
        await request('preferences.update', { sideChatActive: { ...(data.preferences.sideChatActive || {}), [target.parentId!]: target.chatId! }, rightPanel: { open: true, tab: 'side', width: data.preferences.rightPanel?.width || 420 } });
        openChat(target.parentId!);
      });
    } else openChat(target.chatId);
    if (variant === 'popover') onClose?.();
  };
  const tool = (name: string, tab?: string) => {
    openTool?.(name);
    if (tab) focusTab(tab);
    if (variant === 'popover') onClose?.();
  };
  const stop = (a: HubState['agents'][number]) =>
    void attempt(async () => {
      if (a.runtimeId === 'codex' || a.runtimeId === 'claude-code' || a.runtimeId === 'cursor') await request('cliRuntime.stop', { runtime: a.runtimeId, chatId: a.chatId });
      else notify('Stop OpenCode from its own conversation.', true);
      await load(false);
    });
  const switchBranch = async () => {
    if (!confirm) return;
    setSwitching(true);
    try {
      const git = await request('hub.switchBranch', { chatId, branch: confirm.branch, remote: confirm.remote });
      // A Git answer asked for before the switch must not bring the old branch back.
      shown.current = { ...shown.current, git: seq.current + 1 };
      setHub((h) => (h ? { ...h, git } : h));
      notify(`Switched to ${git.branch}.`);
      setConfirm(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSwitching(false);
    }
  };
  const layout = hub?.workspace ? data.preferences.dockLayouts?.[hub.workspace.id] : undefined;
  const toolTabs: ToolTab[] = layout?.tabs || [];
  const activeTabs = new Set((layout?.panes || []).map((p) => p.active));
  const editors = toolTabs.filter((t) => t.kind === 'editor');
  const terminalTabs = toolTabs.filter((t) => t.kind === 'terminal');
  const git = hub?.git;
  const live = hub?.agents.filter((a) => LIVE.includes(a.state)) || [];
  const scope = hub?.scope;
  // The conversation's project; without a conversation scope, the folder open in the tools.
  const projectName = scope ? scope.name : hub?.workspace?.name || 'No folder open';
  const noProject = scope?.kind === 'none';
  const missing = scope?.kind === 'folder' && !scope.available;
  const gitEmpty = noProject
    ? 'No project selected. Select a project to view Git status.'
    : missing
      ? scope!.error || 'This project’s folder is missing.'
      : !scope && !hub?.workspace
        ? 'Open a folder to see its Git state.'
        : 'Reading Git…';
  const canOpenFiles = !scope || scope.inTools;
  const toolsName = hub?.workspace?.name || null;
  const showInTools = () =>
    void attempt(async () => {
      if (await request('project.showInTools', { chatId })) {
        notify(`${projectName} is open in the tools.`);
        await load(false);
      }
    });

  const head = (
    <div className="hub-bar">
      <strong title={scope ? scope.path || 'This conversation has no project' : hub?.workspace?.path}>{hub ? projectName : 'Workspace'}</strong>
      {git?.repository && view !== 'git' ? <span className="hub-branch-chip" title="Current branch">{git.branch}</span> : null}
      <span className="hub-bar-actions">
        <IconButton label="Refresh workspace hub" onClick={() => void load(true)}>
          <RefreshCw size={14} />
        </IconButton>
        {variant === 'popover' && onOpenFull ? (
          <IconButton label="Open full view" onClick={onOpenFull}>
            <Maximize2 size={14} />
          </IconButton>
        ) : null}
        {variant === 'popover' && onClose ? (
          <IconButton label="Close workspace hub" onClick={onClose}>
            <X size={14} />
          </IconButton>
        ) : null}
      </span>
    </div>
  );
  if (!hub)
    return (
      <div className={`workspace-hub is-${variant}`} aria-label="Workspace Hub">
        {head}
        <p className="muted hub-empty">{error || 'Loading the workspace…'}</p>
      </div>
    );

  const pending = (
    <Section label="Needs you" title="Needs you" count={hub.pending.length}>
      {hub.pending.length ? (
        <ul>
          {hub.pending.map((p, i) => (
            <li key={`${p.kind}-${p.chatId}-${i}`}>
              <button type="button" className="hub-row" onClick={() => goTo(p)}>
                <span className={`hub-dot is-${p.kind}`} aria-hidden="true" />
                <span>
                  <strong>{p.title}</strong>
                  <small>{p.detail}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nothing is waiting for you.</p>
      )}
    </Section>
  );
  const agentRows = (list: HubState['agents'], compact: boolean) => (
    <ul>
      {list.map((a) => (
        <li key={a.chatId} className="hub-agent">
          <button type="button" className="hub-row" onClick={() => goTo(a)}>
            <span className={`hub-dot is-${a.state}`} aria-hidden="true" />
            <span>
              <strong>
                {a.runtime}
                {a.parentId ? ' · Side Chat' : ''} · {STATE_LABEL[a.state]}
                {a.startedAt && LIVE.includes(a.state) ? ` · ${elapsed(a.startedAt, now)}` : ''}
              </strong>
              <small>
                {a.title}
                {a.model ? ` · ${a.model}` : ''}
                {a.effort ? ` · ${a.effort}` : ''} · {a.mode === 'work' ? 'Work' : 'Chat (read-only)'}
              </small>
              {!compact && a.current && <small className="hub-current">{a.current}</small>}
            </span>
          </button>
          {LIVE.includes(a.state) && (
            <Button variant="ghost" onClick={() => stop(a)} aria-label={`Stop ${a.runtime} in ${a.title}`}>
              Stop
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
  const gitLine = git?.repository ? (
    <>
      <strong>{git.branch}</strong>
      {git.upstream ? (
        <span className="muted">
          {' '}
          → {git.upstream}
          {git.ahead !== null ? ` · ↑${git.ahead} ↓${git.behind}` : ''}
        </span>
      ) : (
        <span className="muted"> · only on this computer</span>
      )}
    </>
  ) : null;
  const counts = git?.repository ? [[git.staged, 'staged'], [git.unstaged, 'changed'], [git.untracked, 'new']].filter(([n]) => n).map((c) => c.join(' ')).join(' · ') || 'Everything is saved in Git' : '';

  const pluginsReady = hub.plugins.filter((p) => p.state === 'ready').length;
  const pluginsAsking = hub.plugins.filter((p) => !['ready', 'installed', 'disabled'].includes(p.state)).length;
  const openProfile = () => {
    window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'workspace', target: '#project-intelligence', returnToConversation: true } }));
    if (variant === 'popover') onClose?.();
  };
  const overview = (
    <>
      {hub.pending.length ? pending : null}
      <Section label="Active agents" title="Agents" count={hub.agents.length}>
        {hub.agents.length ? agentRows(hub.agents.slice(0, 3), true) : <p className="muted">No agent is working right now.</p>}
        {hub.agents.length > 3 ? (
          <button type="button" className="hub-link" onClick={() => setView('activity')}>
            All {hub.agents.length} in Activity
          </button>
        ) : null}
      </Section>
      <Section label="Git summary" title="Git">
        {git?.repository ? (
          <button type="button" className="hub-row" onClick={() => setView('git')}>
            <span>
              <span>{gitLine}</span>
              <small>
                {counts}
                {git.head ? ` · ${git.head} ${git.headSubject}` : ''}
              </small>
            </span>
          </button>
        ) : (
          <p className="muted">{git ? git.error || 'Not a Git repository.' : gitEmpty}</p>
        )}
      </Section>
      <Section label="Workspace summary" title="Workspace">
        <button type="button" className="hub-row" onClick={() => setView('workspace')}>
          <span>
            <span>
              {editors.length} file{editors.length === 1 ? '' : 's'} open{hub.unsaved ? ` (${hub.unsaved} unsaved)` : ''} · {hub.terminals.length} terminal{hub.terminals.length === 1 ? '' : 's'} · {hub.browserTabs.length} browser tab{hub.browserTabs.length === 1 ? '' : 's'}
            </span>
          </span>
        </button>
      </Section>
      <Section label="Plugins summary" title="Plugins">
        {hub.plugins.length ? (
          <button type="button" className="hub-row" onClick={() => setView('plugins')}>
            <span>
              <span>
                {pluginsReady ? `${pluginsReady} ready to use` : `${hub.plugins.length} installed, not ready yet`}
                {pluginsAsking ? ` · ${pluginsAsking} need${pluginsAsking === 1 ? 's' : ''} your attention` : ''}
                {hub.pluginCalls.some((c) => c.status === 'running') ? ' · one is working' : ''}
              </span>
              <small>{hub.plugins.map((p) => p.name).join(', ')}</small>
            </span>
          </button>
        ) : (
          <p className="muted">
            No plugins. <button type="button" className="hub-link" onClick={() => openPlugins({ tab: 'discover' })}>Browse plugins</button>
          </p>
        )}
      </Section>
      {hub.project && (
        <Section label="Project" title="Project">
          {hub.project.facts.length ? (
            <ul className="hub-facts">
              {hub.project.facts.slice(0, variant === 'popover' ? 4 : 10).map((f) => (
                <li key={f}>{f.replace(/^- /, '')}</li>
              ))}
            </ul>
          ) : (
            <p className="muted">
              Milo can look through this project once and tell every agent what it is made of.{' '}
              <button type="button" className="hub-link" onClick={openProfile}>Describe this project</button>
            </p>
          )}
          {hub.project.facts.length > 0 && hub.project.freshness === 'stale' && (
            <p className="muted">
              The project has changed since this was written. <button type="button" className="hub-link" onClick={openProfile}>Update it</button>
            </p>
          )}
        </Section>
      )}
      {hub.usage && (
        <Section label="Usage" title="This conversation">
          <p className="muted hub-usage">
            {`${hub.usage.inputTokens?.toLocaleString('en-US') ?? 'An unknown number of'} tokens read, ${hub.usage.outputTokens?.toLocaleString('en-US') ?? 'an unknown number'} written${hub.usage.contextWindow ? `. The model can hold ${hub.usage.contextWindow.toLocaleString('en-US')}` : ''}.`}
          </p>
        </Section>
      )}
    </>
  );

  const groups: [string, (f: NonNullable<typeof git>['files'][number]) => boolean][] = [
    ['Staged', (f) => f.staged],
    ['Changed', (f) => !f.staged && f.status !== '??'],
    ['New', (f) => f.status === '??'],
  ];
  const nestedList = git?.nested.length ? (
    <Section label="Nested repositories" title="Repositories inside this folder" count={git.nested.length}>
      <ul aria-label="Nested repositories">
        {git.nested.map((n) => (
          <li key={n} className="hub-line">
            <code className="hub-path">{n}</code>
          </li>
        ))}
      </ul>
      <p className="muted">Choose one of them as the project (Open folder… in the project picker) to see its Git state.</p>
    </Section>
  ) : null;
  const gitView = !git ? (
    <p className="muted hub-empty">{gitEmpty}</p>
  ) : !git.repository ? (
    <>
      <p className="muted hub-empty">{git.error || 'Not a Git repository.'}</p>
      {chatId && scope?.kind === 'folder' && scope.available && !git.nested.length ? <GitHubBar target={{ chatId }} changed={() => void load(true)} /> : null}
      {nestedList}
    </>
  ) : (
    <>
      <section className="hub-git" aria-label="Git status">
        <GitBranch size={18} aria-hidden="true" />
        <div>
          <p className="hub-git-head">{git.upstream ? gitLine : <strong>{git.branch}</strong>}</p>
          <small className="muted">{git.head ? `${git.head} ${git.headSubject}` : 'No commits yet'}</small>
          {!git.files.length && <small className="muted">{hub.unsaved ? `${hub.unsaved} unsaved in the editor` : 'Everything is saved in Git'}</small>}
        </div>
        {canOpenFiles && <button type="button" className="hub-link" onClick={() => tool('git')}>Open Git view</button>}
      </section>
      {git.operation || git.conflicts || git.branch === 'detached' ? (
        <p className="hub-state-warning" role="status" aria-label="Repository state">
          {git.operation ? `A ${git.operation} is in progress. Finish or abort it in Git before switching branches. ` : ''}
          {git.conflicts ? `${git.conflicts} file${git.conflicts === 1 ? ' has' : 's have'} merge conflicts. ` : ''}
          {git.branch === 'detached' ? `Detached HEAD at ${git.head || 'an unknown commit'}: commits here are not on a branch.` : ''}
        </p>
      ) : null}
      {scope?.kind === 'folder' && (git.subfolder || !canOpenFiles) ? (
        <p className="muted hub-scope-note" aria-label="Project and repository">
          {git.subfolder ? `${scope.name} is the folder ${git.subfolder} inside the repository at ${git.root}. ` : ''}
          {!canOpenFiles ? (
            <>
              The tools show {toolsName || 'no folder'}.{' '}
              <button type="button" className="hub-link" onClick={showInTools}>
                Show {scope.name} in tools
              </button>
            </>
          ) : null}
        </p>
      ) : null}
      {chatId && scope?.kind === 'folder' && scope.available ? (
        <GitHubBar
          target={{ chatId }}
          revision={Number(Boolean(git.head)) + git.staged + git.unstaged + git.untracked}
          changed={() => void load(true)}
          openRepo={openTool && ((repo) => {
            takeRepo(repo);
            tool('github');
          })}
        />
      ) : null}
      {git.files.length > 0 && (
        <Section label="Changed files" title="Changes" count={git.staged + git.unstaged + git.untracked}>
          {groups.map(([name, test]) => {
            const files = git.files.filter(test);
            if (!files.length) return null;
            return (
              <div key={name} className="hub-file-group">
                <h4>
                  {name} ({files.length})
                </h4>
                <ul className="hub-files">
                  {files.slice(0, 40).map((f) => (
                    <li key={`${name}-${f.path}`}>
                      <div className="hub-file">
                        <button type="button" className="hub-row is-compact" aria-label={f.path} title={canOpenFiles ? `Open ${f.path}` : `${f.path} (show the project in the tools to open it)`} disabled={!canOpenFiles} onClick={() => (requestOpenFile(git.subfolder && f.path.startsWith(`${git.subfolder}/`) ? f.path.slice(git.subfolder.length + 1) : f.path), variant === 'popover' && onClose?.())}>
                          <FilePath path={f.path} />
                        </button>
                        {f.status !== '??' && (
                          <button type="button" className="hub-mini" aria-expanded={diff === f.path} aria-label={`Diff of ${f.path}`} onClick={() => setDiff(diff === f.path ? null : f.path)}>
                            Diff
                          </button>
                        )}
                      </div>
                      {diff === f.path && <DiffPreview chatId={chatId} path={git.subfolder && f.path.startsWith(`${git.subfolder}/`) ? f.path.slice(git.subfolder.length + 1) : f.path} />}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {git.truncated ? <p className="muted">… more in the Git view</p> : null}
        </Section>
      )}
      <Section label="Branches" title="Branches" count={git.branches.length}>
        {confirm && (
          <div className="hub-confirm" role="group" aria-label="Confirm branch switch">
            <p>
              Switch <strong>{projectName}</strong> from <strong>{git.branch}</strong> to <strong>{confirm.branch}</strong>
              {confirm.remote ? ' as a new local tracking branch' : ''}? Milo refuses if anything is uncommitted or unsaved, or an agent is working; it never stashes or discards.
            </p>
            <div className="hub-actions">
              <Button variant="primary" disabled={switching} onClick={() => void switchBranch()}>
                {switching ? 'Switching…' : 'Switch branch'}
              </Button>
              <Button onClick={() => setConfirm(null)}>Cancel</Button>
            </div>
          </div>
        )}
        <ul aria-label="Local branches">
          {git.branches.map((b) => (
            <li key={b.name} className="hub-line">
              <span className="hub-path">
                {b.current ? <strong>{b.name} (current)</strong> : b.name}
                {b.upstream ? <small className="muted"> → {b.upstream}</small> : null}
              </span>
              {!b.current && (
                <button type="button" className="hub-mini" aria-label={`Switch to ${b.name}`} onClick={() => setConfirm({ branch: b.name, remote: false })}>
                  <ArrowLeftRight size={12} /> Switch
                </button>
              )}
            </li>
          ))}
        </ul>
        {git.remoteBranches.length > 0 && (
          <details>
            <summary>Remote branches ({git.remoteBranches.length})</summary>
            <ul aria-label="Remote branches">
              {git.remoteBranches.map((b) => (
                <li key={b.name} className="hub-line">
                  <span className="hub-path">
                    {b.name}
                    {b.local ? <small className="muted"> · local {b.local}</small> : null}
                  </span>
                  {!b.local && (
                    <button type="button" className="hub-mini" aria-label={`Track ${b.name}`} onClick={() => setConfirm({ branch: b.name, remote: true })}>
                      Track
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </details>
        )}
      </Section>
      <Section label="Recent commits" title="Recent commits" count={git.commits.length}>
        <ul aria-label="Commit history">
          {git.commits.map((c) => (
            <li key={c.hash} className="hub-commit">
              <code>{c.hash}</code> <span>{c.subject}</span> <small className="muted">· {c.author} · {ago(c.at)}</small>
            </li>
          ))}
        </ul>
      </Section>
      <Section label="Worktrees" title="Worktrees" count={git.worktrees.length}>
        <ul aria-label="Worktree list">
          {git.worktrees.map((w) => (
            <li key={w.path} className="hub-line">
              <span className="hub-path" title={w.path}>
                <code>{w.path}</code> {w.branch ? `· ${w.branch}` : ''}
              </span>
              {w.current ? (
                <small className="muted">this folder</small>
              ) : (
                <button
                  type="button"
                  className="hub-mini"
                  aria-label={`Use worktree ${w.path} for this conversation`}
                  title="Use this worktree as this conversation’s project (refused while its agent works)"
                  onClick={() =>
                    void attempt(async () => {
                      if (await request('hub.openWorktree', { chatId, path: w.path })) {
                        window.dispatchEvent(new CustomEvent(PROJECT_CHANGED, { detail: { chatId } }));
                        notify('This conversation now uses that worktree.');
                      }
                    })
                  }
                >
                  Use here
                </button>
              )}
            </li>
          ))}
        </ul>
      </Section>
      {nestedList}
    </>
  );

  const workspaceView = (
    <section className="hub-section" aria-label="Open tools">
      <p className="muted hub-scope-note" aria-label="Tools scope">
        Shared tools{toolsName ? ` · ${toolsName}` : ' · no folder open'}. Files, editor and terminals belong to the folder open in the tools{scope?.kind === 'folder' && !scope.inTools ? `, not to ${scope.name}` : ''}; browser tabs are shared by every conversation.
        {scope?.kind === 'folder' && scope.available && !scope.inTools ? (
          <>
            {' '}
            <button type="button" className="hub-link" onClick={showInTools}>
              Show {scope.name} in tools
            </button>
          </>
        ) : null}
      </p>
      <h3>
        <span>Editor files</span>
        {editors.length ? <span className="hub-count">{editors.length}</span> : null}
      </h3>
      {hub.unsaved ? <p className="muted">{hub.unsaved} unsaved change{hub.unsaved === 1 ? '' : 's'} in the editor.</p> : null}
      {editors.length ? (
        <ul aria-label="Editor files">
          {editors.map((t) => (
            <li key={t.id}>
              <button type="button" className="hub-row is-compact" onClick={() => tool('editor', t.id)}>
                <span className="hub-path">{t.path}</span>
                {activeTabs.has(t.id) ? <small className="muted"> · active</small> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No files open.</p>
      )}
      <h3>
        <span>Terminals</span>
        {hub.terminals.length ? <span className="hub-count">{hub.terminals.length}</span> : null}
      </h3>
      {terminalTabs.length || hub.terminals.length ? (
        <ul aria-label="Terminals">
          {terminalTabs.map((t) => (
            <li key={t.id}>
              <button type="button" className="hub-row is-compact" onClick={() => tool('terminal', t.id)}>
                {t.title || (t.profile ? 'Antigravity terminal' : 'PowerShell')}
                {activeTabs.has(t.id) ? <small className="muted"> · active</small> : null}
              </button>
            </li>
          ))}
          {hub.terminals.map((t) => (
            <li key={t.id} className="muted">
              <small>
                Process {t.pid} · {t.cwd}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No terminals running.</p>
      )}
      <h3>
        <span>Browser tabs</span>
        {hub.browserTabs.length ? <span className="hub-count">{hub.browserTabs.length}</span> : null}
      </h3>
      {hub.browserTabs.length ? (
        <ul aria-label="Browser tabs">
          {hub.browserTabs.map((t) => (
            <li key={t.id} className="hub-browser">
              <button type="button" className="hub-row is-compact" onClick={() => tool('browser', t.id)} title={t.host}>
                {t.favicon ? <img className="hub-favicon" src={t.favicon} alt="" width={14} height={14} /> : <Globe size={14} className="hub-favicon" aria-hidden="true" />}
                <span>
                  <strong>{t.title}</strong>
                  {activeTabs.has(t.id) ? <small className="muted"> · active</small> : null}
                  {t.loading ? <small className="muted"> · loading</small> : null}
                  {t.error ? <small className="muted"> · {t.error}</small> : null}
                  <small className="muted">{t.host}</small>
                </span>
              </button>
              <button type="button" className="hub-mini" aria-label={`Close ${t.title}`} onClick={() => void attempt(async () => { await request('preview.close', { id: t.id }); await load(false); })}>
                Close
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No browser tabs open.</p>
      )}
      <div className="hub-actions">
        <Button onClick={() => tool('browser')}>Browser</Button>
        <Button onClick={() => tool('files')}>Files</Button>
        <Button onClick={() => tool('terminal')}>Terminal</Button>
      </div>
    </section>
  );

  const STATE: Record<string, string> = { ready: 'Ready', installed: 'Not tested', 'auth-required': 'Needs a key or sign-in', 'dependency-missing': 'Program missing', failed: 'Connection failed', disabled: 'Off', connecting: 'Connecting', invalid: 'Configuration invalid', disconnected: 'Disconnected', 'restart-required': 'Restart required', unsupported: 'Unsupported' };
  const pluginsView = (
    <>
      <Section label="Plugins" title="Plugins" count={hub.plugins.length} action={<button type="button" className="hub-link" onClick={() => openPlugins({ tab: 'installed' })}>Manage</button>}>
        {hub.plugins.length ? (
          <ul aria-label="Plugin status">
            {hub.plugins.map((p) => (
              <li key={p.id}>
                <button type="button" className="hub-row" onClick={() => openPlugins({ tab: 'installed', id: p.id })}>
                  <span className={`hub-dot is-${p.state === 'ready' ? 'completed' : p.state === 'auth-required' || p.state === 'dependency-missing' ? 'authentication' : p.state === 'failed' ? 'failed' : 'idle'}`} aria-hidden="true" />
                  <span>
                    <strong>
                      {p.name} · {STATE[p.state] || p.state}
                    </strong>
                    <small>
                      {p.agents.length ? p.agents.join(', ') : 'No agent allowed yet'}
                      {p.tools ? ` · ${p.tools} tools` : ''}
                    </small>
                    {p.error && <small className="hub-current">{p.error}</small>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">
            No plugins installed. <button type="button" className="hub-link" onClick={() => openPlugins({ tab: 'discover' })}>Browse plugins</button>
          </p>
        )}
      </Section>
      <Section label="Plugin tool calls" title="Recent tool calls" count={hub.pluginCalls.length}>
        {hub.pluginCalls.length ? (
          <ul aria-label="Recent plugin calls">
            {hub.pluginCalls.map((c) => (
              <li key={c.id} className="hub-line">
                <span className="hub-path">
                  {hub.plugins.find((p) => p.id === c.pluginId)?.name || c.pluginId} · <code>{c.tool}</code> <small className="muted">· {c.runtime}</small>
                </span>
                <small className="muted">
                  {c.status === 'running' ? 'running' : c.status}
                  {c.durationMs != null ? ` · ${c.durationMs} ms` : ''}
                </small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No plugin tools used in the last 30 minutes.</p>
        )}
      </Section>
    </>
  );

  const activityView = (
    <>
      {pending}
      <Section label="Active agents" title="Agents" count={hub.agents.length}>
        {hub.agents.length ? agentRows(hub.agents, false) : <p className="muted">No agent is working right now. Main and side conversations appear here while they run.</p>}
      </Section>
      <Section label="Checks" title="Builds and tests">
        {hub.project?.lastCheck ? (
          <p>
            Last reported check: <strong>{hub.project.lastCheck.status}</strong> · {ago(hub.project.lastCheck.at)}
            {hub.project.lastCheck.afterLaterChanges && <span className="muted"> · files changed since, so it does not describe the current state</span>}
            {hub.project.lastCheck.reason ? <small className="muted hub-block">{hub.project.lastCheck.reason}</small> : null}
          </p>
        ) : (
          <p className="muted">No test, build or lint result recorded for this folder.</p>
        )}
      </Section>
    </>
  );

  return (
    <div className={`workspace-hub is-${variant}`} aria-label="Workspace Hub">
      {head}
      {error && (
        <p role="alert" className="inline-error hub-error">
          {error}
        </p>
      )}
      <div className="hub-tabs" role="tablist" aria-label="Workspace Hub views">
        {VIEWS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}>
            {label}
            {id === 'activity' && live.length ? <span className="hub-count">{live.length}</span> : null}
            {id === 'overview' && hub.pending.length ? <span className="hub-attention" aria-label={`${hub.pending.length} need you`} /> : null}
          </button>
        ))}
      </div>
      <div className="hub-body" role="tabpanel" aria-label={VIEWS.find(([id]) => id === view)?.[1]}>
        {view === 'overview' ? overview : view === 'git' ? gitView : view === 'workspace' ? workspaceView : view === 'activity' ? activityView : pluginsView}
      </div>
      {variant === 'popover' && (
        <footer className="hub-foot muted">
          Updated {new Date(hub.at).toLocaleTimeString()}
          {onOpenFull ? (
            <button type="button" className="hub-link" onClick={onOpenFull}>
              Open full view <ExternalLink size={11} />
            </button>
          ) : null}
        </footer>
      )}
    </div>
  );
}
