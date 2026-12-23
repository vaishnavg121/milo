import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { lstat, opendir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Repository } from './database';
import {
  IGNORED_DIRECTORIES,
  PROJECT_PROFILE_SCHEMA,
  languages,
  makefileTargets,
  packageJsonFacts,
  pythonFacts,
  sensitivePath,
  testLocations,
  type ProjectFact,
  type ProjectFreshness,
  type ProjectIntelState,
  type ProjectOutcome,
  type ProjectProfile,
  type ProjectSource,
  type ProjectUserKnowledge,
  type WorktreeCapabilities,
} from '../shared/projectIntel';

const execute = promisify(execFile);
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const MAX_FILES = 20_000;
const MAX_SOURCE_BYTES = 512 * 1024;
const MAX_DEPTH = 8;

/** Manifest files read for declared facts (workspace root and, for monorepos, one level down). */
const MANIFESTS = ['package.json', 'pyproject.toml', 'requirements.txt', 'Makefile', 'Cargo.toml', 'go.mod'];
/** Files whose presence alone is a fact (content not read). */
const PRESENCE: [RegExp, ProjectFact['kind'], string, string][] = [
  [/^pnpm-lock\.yaml$/, 'package-manager', 'Package manager', 'pnpm (lockfile)'],
  [/^yarn\.lock$/, 'package-manager', 'Package manager', 'Yarn (lockfile)'],
  [/^package-lock\.json$/, 'package-manager', 'Package manager', 'npm (lockfile)'],
  [/^bun\.lockb?$/, 'package-manager', 'Package manager', 'Bun (lockfile)'],
  [/^poetry\.lock$/, 'package-manager', 'Package manager', 'Poetry (lockfile)'],
  [/^uv\.lock$/, 'package-manager', 'Package manager', 'uv (lockfile)'],
  [/^Pipfile$/, 'package-manager', 'Package manager', 'Pipenv'],
  [/^Cargo\.toml$/, 'package-manager', 'Package manager', 'Cargo'],
  [/^go\.mod$/, 'package-manager', 'Package manager', 'Go modules'],
  [/^pom\.xml$/, 'package-manager', 'Build tool', 'Maven'],
  [/^build\.gradle(\.kts)?$/, 'package-manager', 'Build tool', 'Gradle'],
  [/\.sln$/, 'package-manager', 'Build tool', '.NET solution'],
  [/^CMakeLists\.txt$/, 'package-manager', 'Build tool', 'CMake'],
  [/^tsconfig(\.[\w-]+)?\.json$/, 'config', 'TypeScript config', 'present'],
  [/^(\.eslintrc(\.\w+)?|eslint\.config\.\w+)$/, 'config', 'ESLint config', 'present'],
  [/^(\.prettierrc(\.\w+)?|prettier\.config\.\w+)$/, 'config', 'Prettier config', 'present'],
  [/^(Dockerfile|docker-compose\.ya?ml|compose\.ya?ml)$/, 'config', 'Container config', 'present'],
  [/^(AGENTS|CLAUDE|GEMINI)\.md$/, 'instructions', 'Agent instructions file', 'present (contents not copied; agents read it themselves)'],
  [/^\.cursorrules$|^\.cursor\/rules\//, 'instructions', 'Cursor rules', 'present (contents not copied)'],
  [/^README(\.\w+)?$/i, 'instructions', 'README', 'present'],
  [/^\.github\/workflows\/[^/]+\.ya?ml$/, 'ci', 'GitHub Actions workflow', ''],
  [/^\.gitlab-ci\.yml$/, 'ci', 'GitLab CI', 'present'],
  [/^azure-pipelines\.yml$/, 'ci', 'Azure Pipelines', 'present'],
];

type Deps = {
  root: (workspaceId: string) => string;
  redact: (s: string) => string;
  event?: (workspaceId: string, type: 'project.refreshed', detail: Record<string, string | number | boolean | null>) => void;
  /** Test seam. */
  git?: (root: string, args: string[]) => Promise<string>;
  /** Recent turns in this folder with their evidence (local telemetry), newest first. */
  outcomes?: (workspaceId: string) => ProjectOutcome[];
};

/** A remote URL without credentials, query or fragment (https://user:token@host/x → https://host/x). */
export function safeRemote(url: string) {
  const u = url.trim();
  const scp = u.match(/^[\w.-]+@([\w.-]+):(.+)$/);
  if (scp) return `${scp[1]}:${scp[2]}`.replace(/\.git$/, '');
  try {
    const parsed = new URL(u);
    if (!/^(https?|ssh|git):$/.test(parsed.protocol)) return null;
    return `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\.git$/, '');
  } catch {
    return null;
  }
}

/**
 * Deterministic, local project discovery for an explicitly opened folder. Reads only the listing
 * and a fixed set of manifests (never credentials, private config, dependencies or build output),
 * and stores facts with their source file and hash. Nothing leaves this computer.
 */
export class ProjectIntelService {
  constructor(private repo: Repository, private deps: Deps) {}

  private git(root: string, args: string[]) {
    if (this.deps.git) return this.deps.git(root, args);
    return execute('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', root, ...args], {
      windowsHide: true,
      timeout: 8000,
      maxBuffer: 16 * 1024 * 1024,
      env: { PATH: process.env.PATH || '', SystemRoot: process.env.SystemRoot || '', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
    }).then((r) => r.stdout);
  }

  static key(root: string) {
    return sha(path.resolve(root).toLowerCase()).slice(0, 32);
  }

  enabled() {
    return this.repo.setting<boolean>('project.intel.enabled', true);
  }

  configure(enabled: boolean) {
    this.repo.saveSetting('project.intel.enabled', enabled);
    return { enabled };
  }

  /** The stored profile for this folder, or null (never builds one). */
  profile(workspaceId: string): ProjectProfile | null {
    const key = ProjectIntelService.key(this.deps.root(workspaceId));
    const row = this.repo.db.prepare('SELECT profile FROM project_profiles WHERE workspaceKey=?').get(key) as { profile: string } | undefined;
    if (!row) return null;
    try {
      const p = JSON.parse(row.profile) as ProjectProfile;
      return p.schema === PROJECT_PROFILE_SCHEMA ? p : null;
    } catch {
      return null;
    }
  }

  async state(workspaceId: string): Promise<ProjectIntelState> {
    const profile = this.profile(workspaceId);
    return {
      profile,
      freshness: await this.freshness(workspaceId, profile),
      enabled: this.enabled(),
      worktrees: await this.worktrees(workspaceId).catch(() => null),
      user: this.user(workspaceId),
      outcomes: this.deps.outcomes?.(workspaceId).slice(0, 8) || [],
    };
  }

  /** Your notes and exclusions for this folder (kept even when the profile is rebuilt). */
  user(workspaceId: string): ProjectUserKnowledge {
    return this.userOf(this.deps.root(workspaceId));
  }
  /** The same by folder, whether or not the tools show it now. */
  userOf(root: string): ProjectUserKnowledge {
    const k = this.repo.setting<Partial<ProjectUserKnowledge>>(`project.intel.user/${ProjectIntelService.key(root)}`, {});
    return { notes: Array.isArray(k.notes) ? k.notes : [], excluded: Array.isArray(k.excluded) ? k.excluded : [] };
  }
  private saveUser(root: string, k: ProjectUserKnowledge) {
    this.repo.saveSetting(`project.intel.user/${ProjectIntelService.key(root)}`, k);
  }
  note(workspaceId: string, change: { action: 'add'; text: string } | { action: 'remove'; id: string }) {
    this.noteFor(this.deps.root(workspaceId), change);
  }
  noteFor(root: string, change: { action: 'add'; text: string } | { action: 'remove'; id: string }) {
    const k = this.userOf(root);
    if (change.action === 'add') {
      const text = this.deps.redact(change.text.trim()).slice(0, 500);
      if (!text) throw Error('Write the note first.');
      if (k.notes.some((n) => n.text === text)) return;
      if (k.notes.length >= 50) throw Error('Up to 50 notes per folder. Remove one first.');
      k.notes.push({ id: createHash('sha256').update(`${Date.now()}:${text}`).digest('hex').slice(0, 12), text, at: new Date().toISOString() });
    } else k.notes = k.notes.filter((n) => n.id !== change.id);
    this.saveUser(root, k);
  }
  exclude(workspaceId: string, factId: string, excluded: boolean) {
    const k = this.user(workspaceId);
    k.excluded = excluded ? [...new Set([...k.excluded, factId])].slice(-500) : k.excluded.filter((x) => x !== factId);
    this.saveUser(this.deps.root(workspaceId), k);
  }

  forget(workspaceId: string) {
    this.repo.db.prepare('DELETE FROM project_profiles WHERE workspaceKey=?').run(ProjectIntelService.key(this.deps.root(workspaceId)));
  }

  /** Re-hash the recorded sources (cheap: manifests only) and compare the listing's source set. */
  async freshness(workspaceId: string, profile = this.profile(workspaceId)): Promise<ProjectFreshness> {
    const checkedAt = new Date().toISOString();
    if (!profile) return { status: 'missing', checkedAt, changed: [], revisionChanged: false };
    const root = this.deps.root(workspaceId);
    const changed: string[] = [];
    for (const s of profile.sources) {
      const now = await this.hash(root, s.path);
      if ((now?.sha256 ?? null) !== s.sha256) changed.push(s.path);
    }
    // New manifests at the top level count as a change too.
    for (const name of MANIFESTS)
      if (!profile.sources.some((s) => s.path === name) && (await this.hash(root, name))) changed.push(`${name} (new)`);
    let revisionChanged = false;
    if (profile.revision) {
      const now = await this.revision(root);
      revisionChanged = Boolean(now && (now.branch !== profile.revision.branch || now.head !== profile.revision.head));
    }
    return { status: changed.length ? 'stale' : 'fresh', checkedAt, changed, revisionChanged };
  }

  private async revision(root: string): Promise<ProjectProfile['revision']> {
    try {
      const head = (await this.git(root, ['rev-parse', '--short=12', 'HEAD'])).trim() || null;
      const branch = (await this.git(root, ['symbolic-ref', '--quiet', '--short', 'HEAD']).catch(() => '')).trim() || null;
      return { branch, head };
    } catch {
      return null;
    }
  }

  private async hash(root: string, relative: string): Promise<ProjectSource | null> {
    if (sensitivePath(relative)) return null;
    const full = path.resolve(root, relative);
    const within = path.relative(root, full);
    if (!within || within.startsWith('..') || path.isAbsolute(within)) return null;
    try {
      const st = await lstat(full);
      if (!st.isFile() || st.isSymbolicLink() || st.size > MAX_SOURCE_BYTES) return null;
      return { path: relative, sha256: sha(await readFile(full)), bytes: st.size };
    } catch {
      return null;
    }
  }

  /** The file listing: Git's own view (respects .gitignore) when this folder is a repository, else a bounded walk. */
  private async listing(root: string): Promise<{ method: 'git' | 'walk'; files: string[]; limitReached: boolean }> {
    try {
      const top = (await this.git(root, ['rev-parse', '--show-toplevel'])).trim();
      if (path.resolve(top).toLowerCase() === path.resolve(root).toLowerCase()) {
        const out = await this.git(root, ['ls-files', '--cached', '--others', '--exclude-standard', '-z']);
        const files = out.split('\0').filter(Boolean).filter((f) => !f.split('/').some((p) => IGNORED_DIRECTORIES.includes(p)));
        return { method: 'git', files: files.slice(0, MAX_FILES), limitReached: files.length > MAX_FILES };
      }
    } catch {}
    const files: string[] = [];
    let limitReached = false;
    const walk = async (dir: string, rel: string, depth: number) => {
      if (depth > MAX_DEPTH || limitReached) return;
      let handle;
      try {
        handle = await opendir(dir);
      } catch {
        return;
      }
      for await (const entry of handle) {
        if (files.length >= MAX_FILES) {
          limitReached = true;
          break;
        }
        const r = rel ? `${rel}/${entry.name}` : entry.name;
        if (entry.isSymbolicLink()) continue; // Links and junctions are never followed.
        if (entry.isDirectory()) {
          if (!IGNORED_DIRECTORIES.includes(entry.name)) await walk(path.join(dir, entry.name), r, depth + 1);
        } else if (entry.isFile()) files.push(r);
      }
    };
    await walk(root, '', 0);
    return { method: 'walk', files: files.sort(), limitReached };
  }

  /** Build the profile from scratch (the Refresh action). */
  async refresh(workspaceId: string): Promise<ProjectProfile> {
    if (!this.enabled()) throw Error('Project intelligence is turned off. Turn it on in Settings → Workspace.');
    const started = Date.now();
    const root = this.deps.root(workspaceId);
    const listed = await this.listing(root);
    const skippedSensitive = listed.files.filter(sensitivePath).length;
    const files = listed.files.filter((f) => !sensitivePath(f));
    const facts: ProjectFact[] = [];
    const sources: ProjectSource[] = [];
    const warnings: string[] = [];
    const LISTING = '(file listing)';
    const add = (f: Omit<ProjectFact, 'id'> & { id?: string }) => {
      const id = f.id || `${f.kind}:${f.source}:${f.label}:${f.value}`;
      if (!facts.some((x) => x.id === id)) facts.push({ ...f, id });
    };

    for (const l of languages(files)) add({ kind: 'language', label: l.name, value: `${l.share}% of code files (${l.files})`, source: LISTING, basis: 'detected' });
    for (const t of testLocations(files)) add({ kind: 'test-location', label: 'Tests', value: `${t.dir} (${t.files} file${t.files === 1 ? '' : 's'})`, source: LISTING, basis: 'detected' });
    for (const f of files) {
      for (const [re, kind, label, value] of PRESENCE)
        if (re.test(f) && f.split('/').length <= (kind === 'ci' || label === 'Cursor rules' ? 4 : 1)) {
          add({ kind, label, value: value || f.split('/').pop()!, source: f, basis: 'detected' });
          if (kind !== 'instructions' && kind !== 'ci') {
            const h = await this.hash(root, f);
            if (h && !sources.some((s) => s.path === f)) sources.push(h);
          }
        }
    }
    const top = [...new Set(files.filter((f) => f.includes('/')).map((f) => f.split('/')[0]))].sort();
    if (top.length) add({ kind: 'structure', label: 'Top-level folders', value: top.slice(0, 20).join(', ') + (top.length > 20 ? ', …' : ''), source: LISTING, basis: 'detected' });

    // Manifests: the root, and one level down for monorepos (at most 12 packages).
    const manifests = files.filter((f) => MANIFESTS.includes(f.split('/').pop()!) && f.split('/').length <= 3).slice(0, 24);
    for (const m of manifests) {
      const h = await this.hash(root, m);
      if (!h) {
        warnings.push(`${m} was not read (too large, a link, or unreadable).`);
        continue;
      }
      if (!sources.some((s) => s.path === m)) sources.push(h);
      const text = await readFile(path.resolve(root, m), 'utf8').catch(() => '');
      const name = m.split('/').pop()!;
      if (name === 'package.json') for (const f of packageJsonFacts(text, m, this.deps.redact)) add(f);
      else if (name === 'pyproject.toml' || name === 'requirements.txt') for (const f of pythonFacts(text, m)) add(f);
      else if (name === 'Makefile') {
        const targets = makefileTargets(text);
        if (targets.length) add({ kind: 'command', label: 'Make targets', value: targets.join(', '), source: m, basis: 'declared' });
      } else if (name === 'Cargo.toml') {
        const edition = text.match(/^edition\s*=\s*"(\d{4})"/m);
        if (edition) add({ kind: 'config', label: 'Rust edition', value: edition[1], source: m, basis: 'declared' });
      } else if (name === 'go.mod') {
        const go = text.match(/^go\s+([\d.]+)/m);
        if (go) add({ kind: 'config', label: 'Go version', value: go[1], source: m, basis: 'declared' });
      }
    }
    const revision = listed.method === 'git' ? await this.revision(root) : null;
    if (revision) {
      add({ kind: 'vcs', label: 'Git branch', value: revision.branch || 'detached', source: '(git)', basis: 'detected' });
      if (revision.head) add({ kind: 'vcs', label: 'Commit', value: revision.head, source: '(git)', basis: 'detected' });
      const remote = await this.git(root, ['remote', 'get-url', 'origin']).then((r) => safeRemote(r), () => null);
      if (remote) add({ kind: 'vcs', label: 'Remote "origin"', value: remote, source: '(git)', basis: 'detected' });
      const primary = await this.git(root, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD']).then((r) => r.trim().replace(/^origin\//, ''), () => '');
      if (primary) add({ kind: 'vcs', label: 'Primary branch', value: primary, source: '(git)', basis: 'detected' });
    } else add({ kind: 'vcs', label: 'Version control', value: 'not a Git repository (or Git unavailable)', source: '(git)', basis: 'detected' });
    if (listed.limitReached) warnings.push(`Only the first ${MAX_FILES.toLocaleString('en-US')} files were listed; counts are partial.`);
    if (skippedSensitive) warnings.push(`${skippedSensitive} ${skippedSensitive === 1 ? 'file that looks' : 'files that look'} like credentials or private config ${skippedSensitive === 1 ? 'was' : 'were'} skipped (not read).`);

    sources.sort((a, b) => a.path.localeCompare(b.path));
    // Stable order: by kind, what the project declares before what Milo detected, then source.
    const KINDS: ProjectFact['kind'][] = ['language', 'package-manager', 'framework', 'command', 'test-location', 'entry', 'config', 'instructions', 'ci', 'vcs', 'structure'];
    facts.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || Number(a.basis === 'detected') - Number(b.basis === 'detected') || a.source.localeCompare(b.source));
    const profile: ProjectProfile = {
      schema: PROJECT_PROFILE_SCHEMA,
      workspaceKey: ProjectIntelService.key(root),
      name: path.basename(root),
      generatedAt: new Date().toISOString(),
      fingerprint: sha(JSON.stringify({ sources, facts: facts.map((f) => f.id) })).slice(0, 16),
      facts,
      sources,
      revision,
      scan: { method: listed.method, files: files.length, ignoredDirectories: IGNORED_DIRECTORIES, limitReached: listed.limitReached, skippedSensitive, durationMs: Date.now() - started },
      warnings,
    };
    this.repo.db
      .prepare('INSERT INTO project_profiles(workspaceKey,generatedAt,profile) VALUES(?,?,?) ON CONFLICT(workspaceKey) DO UPDATE SET generatedAt=excluded.generatedAt, profile=excluded.profile')
      .run(profile.workspaceKey, profile.generatedAt, JSON.stringify(profile));
    this.deps.event?.(workspaceId, 'project.refreshed', { facts: facts.length, files: files.length, method: listed.method });
    return profile;
  }

  /** Read-only worktree facts; Milo never creates, merges or deletes a worktree. */
  async worktrees(workspaceId: string): Promise<WorktreeCapabilities> {
    const root = this.deps.root(workspaceId);
    const result: WorktreeCapabilities = { gitAvailable: false, gitVersion: null, repository: false, linked: false, worktrees: [], dirty: false, notes: [] };
    try {
      result.gitVersion = (await this.git(root, ['--version'])).trim().replace(/^git version\s*/, '');
      result.gitAvailable = true;
    } catch {
      result.notes.push('Git is not available, so worktrees cannot be used.');
      return result;
    }
    try {
      const top = (await this.git(root, ['rev-parse', '--show-toplevel'])).trim();
      const gitDir = path.resolve(root, (await this.git(root, ['rev-parse', '--git-dir'])).trim());
      const common = path.resolve(root, (await this.git(root, ['rev-parse', '--git-common-dir'])).trim());
      result.repository = true;
      result.linked = gitDir.toLowerCase() !== common.toLowerCase();
      result.dirty = Boolean((await this.git(root, ['status', '--porcelain=v1', '--untracked-files=normal'])).trim());
      const list = await this.git(root, ['worktree', 'list', '--porcelain']);
      for (const block of list.split(/\r?\n\r?\n/)) {
        const lines = block.split(/\r?\n/).filter(Boolean);
        const wt = lines.find((l) => l.startsWith('worktree '))?.slice(9);
        if (!wt) continue;
        result.worktrees.push({
          path: wt,
          branch: lines.find((l) => l.startsWith('branch '))?.slice(7).replace(/^refs\/heads\//, '') || null,
          head: lines.find((l) => l.startsWith('HEAD '))?.slice(5, 17) || null,
          locked: lines.some((l) => l.startsWith('locked')),
          prunable: lines.some((l) => l.startsWith('prunable')),
          current: path.resolve(wt).toLowerCase() === path.resolve(top).toLowerCase(),
        });
      }
      if (path.resolve(top).toLowerCase() !== path.resolve(root).toLowerCase()) result.notes.push('The open folder is inside a larger repository; a worktree would contain the whole repository.');
      if (result.linked) result.notes.push('This folder is itself a linked worktree.');
      if (result.dirty) result.notes.push('This folder has uncommitted changes. A new worktree starts from a commit, so it would not include them.');
      const [major, minor] = (result.gitVersion.match(/^(\d+)\.(\d+)/) || []).slice(1).map(Number);
      if (major < 2 || (major === 2 && minor < 17)) result.notes.push('This Git version is older than 2.17; some worktree commands are missing.');
      result.notes.push('Milo does not create, merge or delete worktrees. That stays your decision (see the Auto Mode next decisions).');
    } catch {
      result.notes.push('Not a Git repository: worktrees need one.');
    }
    return result;
  }
}
