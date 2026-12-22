/**
 * Workspace Hub (v0.10.4): one read-only view of what is happening in the open folder, built from
 * the services Milo already has (Git, browser tabs, terminals, runtimes, project intelligence,
 * telemetry). Nothing here stages, commits, pushes, pulls, resets, checks out, merges or deletes.
 */
export type HubGit = {
  repository: boolean;
  error: string;
  /** The repository's top folder (the project folder may be a subfolder of it). */
  root: string;
  /** The project folder relative to the repository root ('' when they are the same). */
  subfolder: string;
  /** An operation Git is in the middle of: say so before anything else. */
  operation: 'merge' | 'rebase' | 'cherry-pick' | 'revert' | 'bisect' | null;
  /** Files with merge conflicts. */
  conflicts: number;
  /** Git repositories inside the project folder (first level), relative paths. */
  nested: string[];
  branch: string;
  head: string | null;
  headSubject: string;
  upstream: string | null;
  ahead: number | null;
  behind: number | null;
  staged: number;
  unstaged: number;
  untracked: number;
  files: { path: string; status: string; staged: boolean }[];
  truncated: boolean;
  commits: { hash: string; subject: string; author: string; at: string }[];
  branches: { name: string; current: boolean; upstream: string | null }[];
  /** Remote-tracking branches (`origin/feature`), newest first; `HEAD` aliases left out. */
  remoteBranches: { name: string; local: string | null }[];
  worktrees: { path: string; branch: string | null; current: boolean }[];
};

export type HubAgentState =
  | 'idle'
  | 'thinking'
  | 'streaming'
  | 'executing'
  | 'running-tests'
  | 'waiting-for-user'
  | 'waiting-for-permission'
  | 'cancelling'
  | 'completed'
  | 'stopped'
  | 'failed';

export type HubAgent = {
  chatId: string;
  /** The main conversation a side conversation belongs to. */
  parentId: string | null;
  title: string;
  runtime: string;
  /** The runtime id (codex, claude-code, cursor, opencode), for Stop. */
  runtimeId: string;
  model: string | null;
  effort: string | null;
  mode: 'chat' | 'work';
  state: HubAgentState;
  startedAt: string | null;
  /** The runtime's latest reported activity (no invented progress). */
  current: string | null;
  approvals: number;
  questions: number;
};

export type HubPending = {
  kind: 'question' | 'permission' | 'authentication' | 'failed' | 'interrupted';
  /** A plugin that needs you (opens the Plugins page). */
  pluginId?: string;
  chatId: string | null;
  parentId: string | null;
  title: string;
  detail: string;
  runtime: string;
};

/** What the Hub describes: the conversation's own project (v0.10.6), never the last folder opened. */
export type HubScope = {
  /** Scope key: a response for another key is ignored. */
  key: string;
  kind: 'none' | 'folder';
  name: string;
  path: string;
  available: boolean;
  error: string;
  /** True when the shared tools (files, editor, terminals, OpenCode) show this same folder. */
  inTools: boolean;
  source: string;
};

/** The newest request each half of the Hub has shown: Git is slower than the rest, so they are ordered apart. */
export type HubOrder = { live: number; git: number };

/**
 * Decide what one answer may change. A light refresh (agents, tabs, terminals) can overtake a slower
 * Git one; the Git answer must still be shown, without bringing back older agents. Returns null when
 * the answer is out of date in every part.
 */
export function mergeHubAnswer(prev: HubState | null, order: HubOrder, n: number, git: boolean, next: HubState): { hub: HubState; order: HubOrder } | null {
  const live = n >= order.live;
  const newerGit = git && n >= order.git;
  if (!live && !newerGit) return null;
  const sameProject = prev?.scope?.key === next.scope?.key;
  if (!live && prev) return sameProject ? { hub: { ...prev, git: next.git }, order: { ...order, git: n } } : null;
  // Git from an earlier answer is kept only while the project is the same.
  const hub = prev && sameProject && !newerGit ? { ...next, git: prev.git } : next;
  return { hub, order: { live: n, git: newerGit ? n : order.git } };
}

export type HubState = {
  at: string;
  /** The conversation's project (null only for a Hub opened without a conversation). */
  scope: HubScope | null;
  workspace: { id: string; name: string; path: string } | null;
  git: HubGit | null;
  browserTabs: { id: string; title: string; host: string; loading: boolean; error: string; favicon: string | null }[];
  terminals: { id: string; cwd: string; pid: number }[];
  /** Unsaved editor buffers right now. */
  unsaved: number;
  agents: HubAgent[];
  pending: HubPending[];
  project: {
    name: string;
    facts: string[];
    freshness: 'fresh' | 'stale' | 'missing';
    lastCheck: { at: string; status: string; reason: string; afterLaterChanges: boolean } | null;
  } | null;
  usage: { runtime: string; inputTokens: number | null; outputTokens: number | null; contextWindow: number | null; source: string } | null;
  /** Plugins in scope for the open folder: state, agents and recent activity (no settings or values). */
  plugins: {
    id: string;
    name: string;
    state: string;
    enabled: boolean;
    agents: string[];
    tools: number;
    error: string;
  }[];
  pluginCalls: { id: string; pluginId: string; tool: string; runtime: string; status: string; at: string; durationMs: number | null }[];
};

export interface HubOperations {
  /** `git: false` skips Git (the frequent light refresh); Git is read on open, on Refresh and occasionally. */
  'hub.state': { input: { chatId?: string; git?: boolean }; output: HubState };
  /**
   * Switch the open folder to another branch, only when you asked for it here: never with
   * uncommitted changes, unsaved editor files or an agent at work; never forced, stashed or merged.
   */
  'hub.switchBranch': { input: { chatId?: string; branch: string; remote?: boolean }; output: HubGit };
  /** Use one of this repository's own worktrees (from `git worktree list`) for this conversation. */
  'hub.openWorktree': { input: { chatId?: string; path: string }; output: boolean };
  /** The diff of one changed file in this conversation's project. */
  'hub.diff': { input: { chatId: string; path: string }; output: string };
}

/** A branch name Milo will pass to Git: no options, no `..`, no control characters. */
export function safeBranchName(name: string) {
  return /^[A-Za-z0-9._/@+-]{1,200}$/.test(name) && !name.startsWith('-') && !name.includes('..') && !name.endsWith('/') && !name.endsWith('.lock') && !name.includes('@{');
}

/** A browser address shown without its query string, fragment or credentials (sign-in links carry secrets there). */
export function safeHost(url: string) {
  try {
    const u = new URL(url);
    if (u.protocol === 'about:') return url.slice(0, 40);
    return `${u.host}${u.pathname === '/' ? '' : u.pathname}`.slice(0, 120);
  } catch {
    return '';
  }
}
