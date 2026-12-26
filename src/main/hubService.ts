import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import nodePath from 'node:path';
import type { ConversationProject } from '../shared/conversationProject';
import type { Repository } from './database';
import { safeBranchName, safeHost, type HubAgent, type HubAgentState, type HubGit, type HubPending, type HubScope, type HubState } from '../shared/hub';
import type { CliRuntimeService } from './cliRuntimeService';
import type { ProjectIntelService } from './projectIntelService';
import type { TelemetryService } from './telemetryService';
import type { PreviewState } from '../shared/browser';
import type { AccountSnapshot } from '../shared/accounts';
import type { AutoRun } from '../shared/auto';
import { commandKind } from '../shared/telemetry';
import { profileSummary } from '../shared/projectIntel';

const execute = promisify(execFile);

type Deps = {
  workspace: () => { id: string; name: string; path: string } | null;
  cli: Pick<CliRuntimeService, 'activeRuns' | 'state'>;
  openCode: () => { chatId: string; state: string; model: string | null; title: string } | null;
  browserTabs: () => PreviewState[];
  terminals: () => { id: string; cwd: string; pid: number }[];
  intel: Pick<ProjectIntelService, 'profile' | 'freshness' | 'user'>;
  telemetry: Pick<TelemetryService, 'summary'>;
  accounts: () => AccountSnapshot | null;
  unsaved: () => number;
  /** Plugins (v0.10.5), absent in tests that do not need them. */
  plugins?: () => { list: () => Promise<{ plugins: import('../shared/plugins').PluginRecord[] }>; calls: (f: { chatId?: string }) => import('../shared/plugins').PluginToolCall[] } | null;
  /** The conversation's own project (v0.10.6); absent in tests that do not need it. */
  project?: (chatId: string) => ConversationProject & { key: string };
  /** Test seam. */
  git?: (root: string, args: string[]) => Promise<string>;
};

const norm = (p: string) => nodePath.resolve(p).toLowerCase().replace(/\\/g, '/').replace(/\/+$/, '');

const LABEL: Record<string, string> = { codex: 'Codex', 'claude-code': 'Claude Code', cursor: 'Cursor', opencode: 'OpenCode', antigravity: 'Antigravity', milo: 'tried in Milo' };

/**
 * The Workspace Hub's data: read-only, from existing services. Git is read with --no-optional-locks
 * and only on request (opening or refreshing the Hub), never polled in the background here.
 */
export class HubService {
  constructor(private repo: Repository, private deps: Deps) {}

  private git(root: string, args: string[]) {
    if (this.deps.git) return this.deps.git(root, args);
    return execute('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', root, ...args], {
      windowsHide: true,
      timeout: 8000,
      maxBuffer: 8 * 1024 * 1024,
      env: { PATH: process.env.PATH || '', SystemRoot: process.env.SystemRoot || '', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
    }).then((r) => r.stdout);
  }

  async gitState(root: string): Promise<HubGit> {
    const empty: HubGit = { repository: false, error: '', root: '', subfolder: '', operation: null, conflicts: 0, nested: [], branch: '', head: null, headSubject: '', upstream: null, ahead: null, behind: null, staged: 0, unstaged: 0, untracked: 0, files: [], truncated: false, commits: [], branches: [], remoteBranches: [], worktrees: [] };
    // Repositories inside the project folder (first level only; dependencies and hidden folders skipped).
    const nested: string[] = [];
    try {
      for (const d of readdirSync(root, { withFileTypes: true })) {
        if (!d.isDirectory() || d.name.startsWith('.') || d.name === 'node_modules') continue;
        if (existsSync(nodePath.join(root, d.name, '.git'))) nested.push(d.name);
        if (nested.length >= 20) break;
      }
    } catch {
      /* unreadable folder: reported by Git below */
    }
    let top = '';
    try {
      top = (await this.git(root, ['rev-parse', '--show-toplevel'])).trim();
      if (!top) return { ...empty, nested, error: 'Not a Git repository.' };
    } catch (e) {
      const missing = (e as NodeJS.ErrnoException).code === 'ENOENT';
      return { ...empty, nested, error: missing ? 'Git is not installed.' : nested.length ? 'This folder is not a Git repository; it contains repositories (listed below).' : 'Not a Git repository.' };
    }
    const g: HubGit = { ...empty, repository: true, nested, root: nodePath.resolve(top) };
    const rel = nodePath.relative(nodePath.resolve(top), nodePath.resolve(root));
    g.subfolder = rel && !rel.startsWith('..') ? rel.replace(/\\/g, '/') : '';
    // A merge, rebase, cherry-pick, revert or bisect in progress.
    const gitDir = (await this.git(root, ['rev-parse', '--absolute-git-dir']).catch(() => '')).trim();
    if (gitDir) {
      const has = (f: string) => existsSync(nodePath.join(gitDir, f));
      g.operation = has('rebase-merge') || has('rebase-apply') ? 'rebase' : has('MERGE_HEAD') ? 'merge' : has('CHERRY_PICK_HEAD') ? 'cherry-pick' : has('REVERT_HEAD') ? 'revert' : has('BISECT_LOG') ? 'bisect' : null;
    }
    // Branch, upstream and ahead/behind in one porcelain v2 status.
    const status = await this.git(root, ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=normal']).catch(() => '');
    const entries = status.split('\0');
    for (let i = 0; i < entries.length; i++) {
      const line = entries[i];
      if (!line) continue;
      if (line.startsWith('# branch.head ')) g.branch = line.slice(14) === '(detached)' ? 'detached' : line.slice(14);
      else if (line.startsWith('# branch.oid ')) g.head = line.slice(13) === '(initial)' ? null : line.slice(13, 20);
      else if (line.startsWith('# branch.upstream ')) g.upstream = line.slice(18);
      else if (line.startsWith('# branch.ab ')) {
        const m = line.match(/\+(\d+) -(\d+)/);
        if (m) [g.ahead, g.behind] = [Number(m[1]), Number(m[2])];
      } else if (line.startsWith('? ')) {
        g.untracked++;
        if (g.files.length < 200) g.files.push({ path: line.slice(2), status: '??', staged: false });
      } else if (line[0] === '1' || line[0] === '2' || line[0] === 'u') {
        if (line[0] === 'u') g.conflicts++;
        const parts = line.split(' ');
        const xy = parts[1] || '..';
        const path = line[0] === '2' ? parts.slice(9).join(' ') : line[0] === 'u' ? parts.slice(10).join(' ') : parts.slice(8).join(' ');
        if (line[0] === '2') i++; // the original path follows a rename
        if (xy[0] !== '.') g.staged++;
        if (xy[1] !== '.') g.unstaged++;
        if (g.files.length < 200) g.files.push({ path, status: xy.replace(/\./g, ' ').trim() || 'M', staged: xy[0] !== '.' });
      }
    }
    g.truncated = g.staged + g.unstaged + g.untracked > g.files.length;
    const log = await this.git(root, ['log', '-12', '--format=%h%x1f%s%x1f%an%x1f%cI']).catch(() => '');
    g.commits = log.split('\n').filter(Boolean).map((l) => {
      const [hash, subject, author, at] = l.split('\x1f');
      return { hash, subject: subject.slice(0, 160), author: author.slice(0, 60), at };
    });
    g.headSubject = g.commits[0]?.subject || '';
    const branches = await this.git(root, ['for-each-ref', '--count=60', '--sort=-committerdate', '--format=%(refname:short)%1f%(HEAD)%1f%(upstream:short)', 'refs/heads']).catch(() => '');
    g.branches = branches.split('\n').filter(Boolean).map((l) => {
      const [name, head, upstream] = l.split('\x1f');
      return { name, current: head === '*', upstream: upstream || null };
    });
    const remotes = await this.git(root, ['for-each-ref', '--count=80', '--sort=-committerdate', '--format=%(refname:short)', 'refs/remotes']).catch(() => '');
    const locals = new Set(g.branches.map((b) => b.name));
    g.remoteBranches = remotes
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.endsWith('/HEAD') && l.includes('/'))
      .map((name) => {
        const short = name.slice(name.indexOf('/') + 1);
        return { name, local: locals.has(short) ? short : null };
      });
    const wt = await this.git(root, ['worktree', 'list', '--porcelain']).catch(() => '');
    g.worktrees = wt
      .split(/\r?\n\r?\n/)
      .map((b) => b.split(/\r?\n/))
      .filter((l) => l[0]?.startsWith('worktree '))
      .map((l) => {
        const path = l[0].slice(9);
        return { path, branch: l.find((x) => x.startsWith('branch '))?.slice(7).replace(/^refs\/heads\//, '') || null, current: path.toLowerCase().replace(/\\/g, '/') === root.toLowerCase().replace(/\\/g, '/') };
      });
    return g;
  }

  /**
   * Switch branches on your request. Refuses (and changes nothing) when there are staged or unstaged
   * changes, unsaved editor files or an agent at work; never forces, stashes, resets or merges. A
   * remote branch becomes a local tracking branch only when no local branch has its name.
   */
  async switchBranch(root: string, branch: string, remote: boolean, guard: { busy: string | null; unsaved: number }) {
    if (!safeBranchName(branch)) throw new Error('That is not a branch name Milo can switch to.');
    if (guard.busy) throw new Error(`${guard.busy} Stop it before switching branches.`);
    if (guard.unsaved) throw new Error(`Save or close ${guard.unsaved} unsaved editor file${guard.unsaved === 1 ? '' : 's'} before switching branches.`);
    const g = await this.gitState(root);
    if (!g.repository) throw new Error(g.error || 'Not a Git repository.');
    if (g.staged || g.unstaged)
      throw new Error(`This folder has ${g.staged + g.unstaged} uncommitted change${g.staged + g.unstaged === 1 ? '' : 's'}. Commit or stash them yourself first; Milo never stashes, discards or carries them over.`);
    if (remote) {
      const entry = g.remoteBranches.find((b) => b.name === branch);
      if (!entry) throw new Error('That remote branch is no longer listed. Refresh and try again.');
      if (entry.local) throw new Error(`A local branch “${entry.local}” already exists; switch to it instead.`);
      await this.git(root, ['switch', '--track', branch]);
    } else {
      const entry = g.branches.find((b) => b.name === branch);
      if (!entry) throw new Error('That branch is no longer listed. Refresh and try again.');
      if (entry.current) return g;
      await this.git(root, ['switch', branch]);
    }
    return this.gitState(root);
  }

  /** The diff of one changed file (relative to the project folder), read-only. */
  async diff(root: string, relative: string) {
    const parts = relative.split(/[\\/]/);
    if (!relative || nodePath.isAbsolute(relative) || parts.some((p) => p === '..' || p === '.git' || /^\.env(?:\.|$)/i.test(p))) throw new Error('That file’s diff is not available.');
    const g = await this.gitState(root);
    if (!g.repository) throw new Error(g.error || 'Not a Git repository.');
    const changed = g.files.find((f) => f.path === relative || (g.subfolder && f.path === `${g.subfolder}/${relative}`));
    if (!changed) return 'No changes reported for this file.';
    const full = nodePath.join(g.root, changed.path);
    if (!norm(full).startsWith(norm(g.root) + '/')) throw new Error('That file is outside the repository.');
    if (changed.status === '??') {
      const text = await readFile(full, 'utf8').catch(() => '');
      return `Untracked file: ${changed.path}\n\n${text.slice(0, 200_000)}`;
    }
    return (await this.git(g.root, ['diff', '--no-ext-diff', '--no-textconv', '--no-color', g.head ? 'HEAD' : '--cached', '--', changed.path]).catch((e) => (e as Error).message)).slice(0, 400_000);
  }

  /** The worktree at `target`, if `git worktree list` for this repository names it. */
  async worktree(root: string, target: string) {
    const g = await this.gitState(root);
    return g.worktrees.find((w) => norm(w.path) === norm(target)) || null;
  }

  private agentState(turn: string, approvals: number, questions: number, current: string | null): HubAgentState {
    if (questions) return 'waiting-for-user';
    if (approvals) return 'waiting-for-permission';
    if (turn === 'stopping') return 'cancelling';
    if (turn === 'running') {
      if (current?.startsWith('Running') && commandKind(current.slice(8)) === 'test') return 'running-tests';
      if (current?.startsWith('Running') || current?.startsWith('Editing') || current?.startsWith('Using')) return 'executing';
      if (current === 'Writing a reply') return 'streaming';
      return 'thinking';
    }
    if (turn === 'error') return 'failed';
    if (turn === 'stopped') return 'stopped';
    if (turn === 'complete') return 'completed';
    return 'idle';
  }

  private title(chatId: string) {
    try {
      return this.repo.chat(chatId).chat.title;
    } catch {
      return 'Conversation';
    }
  }

  /** The conversation's project as the Hub shows it. */
  scope(chatId?: string): HubScope | null {
    if (!chatId || !this.deps.project) return null;
    const p = this.deps.project(chatId);
    const tools = this.deps.workspace();
    if (p.kind === 'none') return { key: p.key, kind: 'none', name: 'No project', path: '', available: true, error: '', inTools: false, source: p.source };
    return { key: p.key, kind: 'folder', name: p.name, path: p.path, available: p.available, error: p.error, inTools: Boolean(tools && norm(tools.path) === norm(p.path)), source: p.source };
  }

  async state(chatId?: string, includeGit = true): Promise<HubState> {
    const tools = this.deps.workspace();
    const scope = this.scope(chatId);
    // Project-scoped data follows the conversation's project; the tools' folder is used only without one.
    const workspace = scope ? (scope.kind === 'folder' && scope.inTools ? tools : null) : tools;
    const gitRoot = scope ? (scope.kind === 'folder' && scope.available ? scope.path : null) : tools?.path || null;
    const parentOf = (id: string) => this.repo.setting<string | null>(`sidechat.parent/${id}`, null);
    // Agents: every Milo-managed turn that is running or waiting, main and side conversations alike.
    const agents: HubAgent[] = this.deps.cli.activeRuns().map((r) => ({
      chatId: r.chatId,
      parentId: parentOf(r.chatId),
      title: this.title(r.chatId),
      runtime: LABEL[r.runtime] || r.runtime,
      runtimeId: r.runtime,
      model: r.model,
      effort: r.effort,
      mode: r.mode,
      state: this.agentState(r.turn, r.approvals, r.questions, r.current),
      startedAt: r.startedAt ? new Date(r.startedAt).toISOString() : null,
      current: r.issue || r.current,
      approvals: r.approvals,
      questions: r.questions,
    }));
    const oc = this.deps.openCode();
    if (oc)
      agents.push({
        chatId: oc.chatId,
        parentId: null,
        title: oc.title,
        runtime: 'OpenCode',
        runtimeId: 'opencode',
        model: oc.model,
        effort: null,
        mode: 'work',
        state: oc.state === 'permission' ? 'waiting-for-permission' : oc.state === 'stopping' ? 'cancelling' : oc.state === 'running' ? 'thinking' : 'idle',
        startedAt: null,
        current: null,
        approvals: oc.state === 'permission' ? 1 : 0,
        questions: 0,
      });
    // Milo mode works around a helper that failed, and its project says so itself when it needs the user.
    const helper = (id: string) => Boolean(this.repo.setting<string | null>(`auto.parent/${id}`, null));
    const pending: HubPending[] = [];
    for (const id of this.repo.setting<string[]>('auto.runs', [])) {
      const run = this.repo.setting<AutoRun | null>(`auto.run/${id}`, null);
      if (run?.status === 'needs-you') pending.push({ kind: 'question', chatId: id, parentId: null, title: 'Milo needs you', detail: `${this.title(id)}: ${run.note.split('\n')[0].slice(0, 200)}`, runtime: 'Milo' });
    }
    for (const a of agents) {
      if (a.questions) pending.push({ kind: 'question', chatId: a.chatId, parentId: a.parentId, title: `${a.runtime} asked a question`, detail: a.title, runtime: a.runtime });
      if (a.approvals) pending.push({ kind: 'permission', chatId: a.chatId, parentId: a.parentId, title: `${a.runtime} is waiting for your approval`, detail: a.title, runtime: a.runtime });
      if (a.state === 'failed' && !helper(a.chatId)) pending.push({ kind: 'failed', chatId: a.chatId, parentId: a.parentId, title: `${a.runtime}’s last turn failed`, detail: `${a.title}: ${a.current || 'It gave no reason.'}`, runtime: a.runtime });
    }
    for (const acc of this.deps.accounts()?.accounts || [])
      if (acc.state === 'expired')
        pending.push({ kind: 'authentication', chatId: null, parentId: null, title: `${LABEL[acc.runtime] || acc.runtime} needs you to sign in again`, detail: 'Choose it in the model picker to reconnect.', runtime: LABEL[acc.runtime] || acc.runtime });
    // An interruption reported after a crash in this conversation (newest message only).
    if (chatId)
      try {
        const last = this.repo.chat(chatId).messages.at(-1);
        if (last?.state === 'error' && last.content.startsWith('_Interrupted:'))
          pending.push({ kind: 'interrupted', chatId, parentId: null, title: 'The last turn was interrupted', detail: 'Check the project state before continuing.', runtime: last.agentId || '' });
      } catch {}

    let project: HubState['project'] = null;
    let git: HubGit | null = null;
    if (gitRoot && includeGit) git = await this.gitState(gitRoot);
    if (scope?.kind === 'folder' && !workspace) project = { name: scope.name, facts: [], freshness: 'missing', lastCheck: null };
    if (workspace) {
      const profile = this.deps.intel.profile(workspace.id);
      const freshness = profile ? (await this.deps.intel.freshness(workspace.id, profile)).status : 'missing';
      const recent = this.deps.telemetry.summary({ workspaceId: workspace.id }).recent;
      // The latest turn that ran a check; whether files changed after it is said plainly.
      const checked = recent.find((r) => r.evidence.checks.length);
      const newer = checked ? recent.filter((r) => r.endedAt > checked.endedAt && r.filesChanged > 0).length > 0 : false;
      project = {
        name: workspace.name,
        facts: profile ? profileSummary(profile, true, this.deps.intel.user(workspace.id)).slice(0, 10) : [],
        freshness,
        lastCheck: checked ? { at: checked.endedAt, status: checked.evidence.status, reason: checked.evidence.reason, afterLaterChanges: newer } : null,
      };
    }
    // Plugins in scope: their state, which agents get them, and recent calls (running ones first).
    const plugins: HubState['plugins'] = [];
    let pluginCalls: HubState['pluginCalls'] = [];
    const service = this.deps.plugins?.();
    if (service) {
      const list = (await service.list().catch(() => ({ plugins: [] }))).plugins.filter((p) => p.scope.kind === 'global' || (Boolean(workspace) && p.scope.workspaceId === workspace?.id));
      for (const p of list) {
        plugins.push({ id: p.id, name: p.name, state: p.enabled ? p.health.state : 'disabled', enabled: p.enabled, agents: Object.entries(p.runtimes).filter(([, on]) => on).map(([r]) => LABEL[r] || r), tools: p.discovery?.tools.length || 0, error: p.health.error });
        // A plugin an agent should use but cannot is something only you can fix.
        if (p.enabled && Object.values(p.runtimes).some(Boolean) && (p.health.state === 'auth-required' || p.health.state === 'dependency-missing'))
          pending.push({ kind: 'authentication', chatId: null, parentId: null, pluginId: p.id, title: `${p.name} ${p.health.state === 'auth-required' ? 'needs a key or sign-in' : 'is missing a program it needs'}`, detail: 'Open Plugins to fix it.', runtime: 'Plugins' });
      }
      const recent = service.calls({});
      const cutoff = Date.now() - 30 * 60 * 1000;
      pluginCalls = recent
        .filter((c) => c.status === 'running' || Date.parse(c.at) > cutoff)
        .sort((a, b) => Number(b.status === 'running') - Number(a.status === 'running'))
        .slice(0, 12)
        .map((c) => ({ id: c.id, pluginId: c.pluginId, tool: c.tool, runtime: LABEL[c.runtime] || c.runtime, status: c.status, at: c.at, durationMs: c.durationMs }));
    }
    let usage: HubState['usage'] = null;
    if (chatId) {
      const runtime = this.repo.setting<string>(`chat.runtime/${chatId}`, 'opencode');
      if (runtime === 'codex' || runtime === 'claude-code' || runtime === 'cursor') {
        const s = await this.deps.cli.state(runtime, chatId).catch(() => null);
        if (s?.usage) usage = { runtime: LABEL[runtime], inputTokens: s.usage.inputTokens, outputTokens: s.usage.outputTokens, contextWindow: s.usage.contextWindow, source: `reported by ${LABEL[runtime]} for the last turn` };
      }
    }
    return {
      at: new Date().toISOString(),
      scope,
      workspace: tools,
      git,
      browserTabs: this.deps.browserTabs().map((t) => ({ id: t.id, title: (t.title || safeHost(t.url) || 'New tab').slice(0, 120), host: safeHost(t.url), loading: t.loading, error: t.error, favicon: t.favicon || null })),
      terminals: this.deps.terminals(),
      unsaved: this.deps.unsaved(),
      // Those that failed are named under what needs the user, once.
      agents: agents.filter((a) => a.state !== 'failed'),
      pending,
      project,
      usage,
      plugins,
      pluginCalls,
    };
  }
}
