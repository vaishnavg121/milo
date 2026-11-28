import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { HubAgentState, HubState } from '../../../shared/hub';
import type { DockTab as ToolTab } from '../../../shared/dock';
import { request, useMilo } from '../state';
import { requestOpenFile } from '../openFile';
import { Button, IconButton } from './ui';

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

/**
 * Workspace Hub: one compact, read-only view of the open folder — what needs you, running agents,
 * Git, open tabs and terminals, and project facts — with links to the existing tools. It changes
 * nothing by itself: no staging, commits, pushes, checkouts, merges or deletions.
 */
export function WorkspaceHub({ chatId, openTool, openChat, onAttention }: { chatId: string; openTool?: (tool: string | null) => void; openChat: (id: string) => void; onAttention?: (n: number) => void }) {
  const { data, attempt, notify } = useMilo();
  const [hub, setHub] = useState<HubState | null>(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const lastGit = useRef(0);
  const load = async (git: boolean) => {
    try {
      const next = await request('hub.state', { chatId, git });
      if (git) lastGit.current = Date.now();
      setHub((prev) => (git || !prev ? next : { ...next, git: prev.git }));
      onAttention?.(next.pending.length);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  };
  // Live while open: agents, tabs and terminals every 3 s (in memory, cheap); Git on open, on
  // Refresh, when the window regains focus, and at most every 20 s. Nothing runs when closed.
  useEffect(() => {
    void load(true);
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
    };
  }, [chatId]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const goTo = (target: { chatId: string | null; parentId: string | null }) => {
    if (!target.chatId) return openTool?.(null);
    if (target.parentId) {
      // A side conversation: open its main conversation with the side panel on it.
      void attempt(async () => {
        await request('preferences.update', { sideChatActive: { ...(data.preferences.sideChatActive || {}), [target.parentId!]: target.chatId! }, rightPanel: { open: true, tab: 'side', width: data.preferences.rightPanel?.width || 420 } });
        openChat(target.parentId!);
      });
    } else openChat(target.chatId);
  };
  const stop = (a: HubState['agents'][number]) =>
    void attempt(async () => {
      if (a.runtimeId === 'codex' || a.runtimeId === 'claude-code' || a.runtimeId === 'cursor') await request('cliRuntime.stop', { runtime: a.runtimeId, chatId: a.chatId });
      else notify('Stop OpenCode from its own conversation.', true);
      await load(false);
    });
  const layout = hub?.workspace ? data.preferences.dockLayouts?.[hub.workspace.id] : undefined;
  const toolTabs: ToolTab[] = layout?.tabs || [];
  const activeTabs = new Set((layout?.panes || []).map((p) => p.active));
  const editors = toolTabs.filter((t) => t.kind === 'editor');
  const terminalTabs = toolTabs.filter((t) => t.kind === 'terminal');
  const git = hub?.git;

  if (!hub) return <div className="workspace-hub" aria-label="Workspace Hub"><p className="muted hub-empty">{error || 'Loading the workspace…'}</p></div>;
  return (
    <div className="workspace-hub" aria-label="Workspace Hub">
      <div className="hub-bar">
        <strong title={hub.workspace?.path}>{hub.workspace?.name || 'No folder open'}</strong>
        <span className="muted">updated {new Date(hub.at).toLocaleTimeString()}</span>
        <IconButton label="Refresh workspace hub" onClick={() => void load(true)}>
          <RefreshCw size={14} />
        </IconButton>
      </div>
      {error && <p role="alert" className="inline-error">{error}</p>}

      <section className="hub-section" aria-label="Needs you">
        <h3>Needs you {hub.pending.length ? <span className="hub-count">{hub.pending.length}</span> : null}</h3>
        {hub.pending.length ? (
          <ul>
            {hub.pending.map((p, i) => (
              <li key={`${p.kind}-${p.chatId}-${i}`}>
                <button type="button" className="hub-row" onClick={() => goTo(p)}>
                  <span className={`hub-dot is-${p.kind}`} aria-hidden="true" />
                  <span><strong>{p.title}</strong><small>{p.detail}</small></span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Nothing is waiting for you.</p>
        )}
      </section>

      <section className="hub-section" aria-label="Active agents">
        <h3>Agents {hub.agents.length ? <span className="hub-count">{hub.agents.length}</span> : null}</h3>
        {hub.agents.length ? (
          <ul>
            {hub.agents.map((a) => (
              <li key={a.chatId} className="hub-agent">
                <button type="button" className="hub-row" onClick={() => goTo(a)}>
                  <span className={`hub-dot is-${a.state}`} aria-hidden="true" />
                  <span>
                    <strong>{a.runtime}{a.parentId ? ' · Side Chat' : ''} · {STATE_LABEL[a.state]}{a.startedAt && (a.state !== 'completed' && a.state !== 'failed' && a.state !== 'stopped') ? ` · ${elapsed(a.startedAt, now)}` : ''}</strong>
                    <small>{a.title}{a.model ? ` · ${a.model}` : ''}{a.effort ? ` · ${a.effort}` : ''} · {a.mode === 'work' ? 'Work' : 'Chat (read-only)'}</small>
                    {a.current && <small className="hub-current">{a.current}</small>}
                  </span>
                </button>
                {['thinking', 'streaming', 'executing', 'running-tests', 'waiting-for-user', 'waiting-for-permission'].includes(a.state) && (
                  <Button variant="ghost" onClick={() => stop(a)} aria-label={`Stop ${a.runtime} in ${a.title}`}>Stop</Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No agent is working right now.</p>
        )}
      </section>

      <section className="hub-section" aria-label="Git">
        <h3>Git</h3>
        {!git ? (
          <p className="muted">{hub.workspace ? 'Reading Git…' : 'Open a folder to see its Git state.'}</p>
        ) : !git.repository ? (
          <p className="muted">{git.error || 'Not a Git repository.'}</p>
        ) : (
          <>
            <p className="hub-git-head">
              <strong>{git.branch}</strong>
              {git.upstream ? <span className="muted"> → {git.upstream}{git.ahead !== null ? ` · ↑${git.ahead} ↓${git.behind}` : ''}</span> : <span className="muted"> · no upstream</span>}
              <br />
              <small className="muted">{git.head ? `${git.head} ${git.headSubject}` : 'No commits yet'}</small>
            </p>
            <p className="muted">
              {git.staged} staged · {git.unstaged} changed · {git.untracked} untracked{hub.unsaved ? ` · ${hub.unsaved} unsaved in the editor` : ''}
            </p>
            {git.files.length > 0 && (
              <ul aria-label="Changed files" className="hub-files">
                {git.files.slice(0, 40).map((f) => (
                  <li key={f.path}>
                    <button type="button" className="hub-row is-compact" title={`Open ${f.path}`} onClick={() => requestOpenFile(f.path)}>
                      <code className="hub-status">{f.status}</code> <span className="hub-path">{f.path}</span>
                    </button>
                  </li>
                ))}
                {git.truncated || git.files.length > 40 ? <li className="muted">… more in the Git view</li> : null}
              </ul>
            )}
            <div className="settings-actions">
              <Button onClick={() => openTool?.('git')}>Open Git view</Button>
            </div>
            <details>
              <summary>Recent commits ({git.commits.length})</summary>
              <ul aria-label="Recent commits">
                {git.commits.map((c) => (
                  <li key={c.hash}>
                    <code>{c.hash}</code> {c.subject} <small className="muted">· {c.author} · {ago(c.at)}</small>
                  </li>
                ))}
              </ul>
            </details>
            <details>
              <summary>Branches ({git.branches.length})</summary>
              <ul aria-label="Branches">
                {git.branches.map((b) => (
                  <li key={b.name}>
                    {b.current ? <strong>{b.name} (current)</strong> : b.name}
                    {b.upstream ? <small className="muted"> → {b.upstream}</small> : null}
                  </li>
                ))}
              </ul>
              <p className="muted">Switching branches stays in the Git view or terminal; the Hub never checks out.</p>
            </details>
            {git.worktrees.length > 1 && (
              <details>
                <summary>Worktrees ({git.worktrees.length})</summary>
                <ul aria-label="Worktrees">
                  {git.worktrees.map((w) => (
                    <li key={w.path}>
                      <code>{w.path}</code> {w.branch ? `· ${w.branch}` : ''} {w.current ? '(this folder)' : ''}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </section>

      <section className="hub-section" aria-label="Open tools">
        <h3>Open tools</h3>
        <h4>Editor files {editors.length ? `(${editors.length})` : ''}</h4>
        {editors.length ? (
          <ul aria-label="Editor files">
            {editors.map((t) => (
              <li key={t.id}>
                <button type="button" className="hub-row is-compact" onClick={() => (openTool?.('editor'), focusTab(t.id))}>
                  <span className="hub-path">{t.path}</span>{activeTabs.has(t.id) ? <small className="muted"> · active</small> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No files open.</p>
        )}
        <h4>Terminals {hub.terminals.length ? `(${hub.terminals.length} running)` : ''}</h4>
        {terminalTabs.length || hub.terminals.length ? (
          <ul aria-label="Terminals">
            {terminalTabs.map((t) => (
              <li key={t.id}>
                <button type="button" className="hub-row is-compact" onClick={() => (openTool?.('terminal'), focusTab(t.id))}>
                  {t.title || (t.profile ? 'Antigravity terminal' : 'PowerShell')}{activeTabs.has(t.id) ? <small className="muted"> · active</small> : null}
                </button>
              </li>
            ))}
            {hub.terminals.map((t) => (
              <li key={t.id} className="muted">
                <small>Process {t.pid} · {t.cwd}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No terminals running.</p>
        )}
        <h4>Browser tabs {hub.browserTabs.length ? `(${hub.browserTabs.length})` : ''}</h4>
        {hub.browserTabs.length ? (
          <ul aria-label="Browser tabs">
            {hub.browserTabs.map((t) => (
              <li key={t.id} className="hub-browser">
                <button type="button" className="hub-row is-compact" onClick={() => (openTool?.('browser'), focusTab(t.id))} title={t.host}>
                  <span><strong>{t.title}</strong>{t.loading ? <small className="muted"> · loading</small> : null}<small className="muted">{t.host}</small></span>
                </button>
                <Button variant="ghost" aria-label={`Close ${t.title}`} onClick={() => void attempt(async () => { await request('preview.close', { id: t.id }); await load(false); })}>Close</Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No browser tabs open.</p>
        )}
        <div className="settings-actions">
          <Button onClick={() => void attempt(async () => { await request('preview.new', undefined); openTool?.('browser'); await load(false); })}>New browser tab</Button>
        </div>
      </section>

      <section className="hub-section" aria-label="Project">
        <h3>Project</h3>
        {hub.project ? (
          <>
            {hub.project.facts.length ? (
              <ul className="hub-facts">
                {hub.project.facts.map((f) => (
                  <li key={f}>{f.replace(/^- /, '')}</li>
                ))}
              </ul>
            ) : (
              <p className="muted">No project profile yet (Settings → Workspace → Project intelligence).</p>
            )}
            {hub.project.freshness === 'stale' && <p className="muted">The profile is out of date: a manifest changed since it was made.</p>}
            <p>
              {hub.project.lastCheck ? (
                <>
                  Last reported check: <strong>{hub.project.lastCheck.status}</strong> · {ago(hub.project.lastCheck.at)}
                  {hub.project.lastCheck.afterLaterChanges && <span className="muted"> · files changed since, so it does not describe the current state</span>}
                </>
              ) : (
                <span className="muted">No test, build or lint result recorded for this folder.</span>
              )}
            </p>
          </>
        ) : (
          <p className="muted">Open a folder to see project facts.</p>
        )}
        <p className="muted">
          {hub.usage
            ? `Context: ${hub.usage.inputTokens?.toLocaleString('en-US') ?? '?'} in / ${hub.usage.outputTokens?.toLocaleString('en-US') ?? '?'} out tokens${hub.usage.contextWindow ? ` of a ${hub.usage.contextWindow.toLocaleString('en-US')}-token window` : ''} (${hub.usage.source}).`
            : 'Token use and quota: not reported for this conversation.'}
        </p>
      </section>
    </div>
  );
}
