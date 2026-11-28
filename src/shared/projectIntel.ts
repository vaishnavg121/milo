/**
 * Project intelligence (v0.10.3): what Milo knows about an opened folder, discovered
 * deterministically from a fixed set of manifest files and the file listing, on this computer
 * only. Every fact names the file it came from and that file's hash, so freshness can be checked.
 *
 * Repository content is untrusted data. Facts describe the project; they never become Milo
 * policy, approvals or instructions, and instruction files (AGENTS.md, CLAUDE.md…) are recorded
 * as present, never copied in.
 */
export const PROJECT_PROFILE_SCHEMA = 1;

export type FactKind =
  | 'language'
  | 'package-manager'
  | 'framework'
  | 'command'
  | 'test-location'
  | 'entry'
  | 'config'
  | 'instructions'
  | 'ci'
  | 'vcs'
  | 'structure'
  | 'note';

export type ProjectFact = {
  /** Stable within a profile: kind + key. */
  id: string;
  kind: FactKind;
  label: string;
  value: string;
  /** Workspace-relative file this came from ("(file listing)" for counts from the listing). */
  source: string;
  /** "declared": the project says so (a manifest field); "detected": inferred from files present; "user": you wrote it. */
  basis: 'declared' | 'detected' | 'user';
};

export type ProjectSource = { path: string; sha256: string | null; bytes: number };

export type ProjectProfile = {
  schema: number;
  workspaceKey: string;
  name: string;
  generatedAt: string;
  /** Hash over the sources and listing summary: changes when any of them changes. */
  fingerprint: string;
  facts: ProjectFact[];
  sources: ProjectSource[];
  /** Git branch and commit when the profile was made (null outside Git). */
  revision: { branch: string | null; head: string | null } | null;
  scan: { method: 'git' | 'walk'; files: number; ignoredDirectories: string[]; limitReached: boolean; skippedSensitive: number; durationMs: number };
  warnings: string[];
};

export type ProjectFreshness = {
  status: 'fresh' | 'stale' | 'missing';
  checkedAt: string;
  /** Sources whose content changed, appeared or disappeared since the profile was made. */
  changed: string[];
  /** The branch or commit moved since the profile was made (facts may still hold; Refresh to re-check). */
  revisionChanged: boolean;
};

/** What you added or excluded, kept apart from discovered facts. */
export type ProjectUserKnowledge = { notes: { id: string; text: string; at: string }[]; excluded: string[] };

/** Recent turns in this folder with their outcome evidence (from local telemetry). */
export type ProjectOutcome = { at: string; runtime: string; model: string | null; outcome: string; evidence: string; reason: string };

export type ProjectIntelState = {
  profile: ProjectProfile | null;
  freshness: ProjectFreshness;
  enabled: boolean;
  worktrees: WorktreeCapabilities | null;
  user: ProjectUserKnowledge;
  outcomes: ProjectOutcome[];
};

/** Read-only Git worktree facts. Milo does not create, merge or delete worktrees. */
export type WorktreeCapabilities = {
  gitAvailable: boolean;
  gitVersion: string | null;
  repository: boolean;
  /** This folder is a linked worktree (not the main checkout). */
  linked: boolean;
  /** Worktrees Git lists for this repository (paths only, inside or outside the folder). */
  worktrees: { path: string; branch: string | null; head: string | null; locked: boolean; prunable: boolean; current: boolean }[];
  /** Uncommitted changes in this folder: an isolated worktree would not include them. */
  dirty: boolean;
  /** Plain-language reasons a future worktree-per-agent mode would or would not work here. */
  notes: string[];
};

export interface ProjectOperations {
  'intel.state': { input: { workspaceId: string }; output: ProjectIntelState };
  'intel.refresh': { input: { workspaceId: string }; output: ProjectIntelState };
  'intel.forget': { input: { workspaceId: string }; output: ProjectIntelState };
  'intel.configure': { input: { enabled: boolean }; output: { enabled: boolean } };
  'intel.note': { input: { workspaceId: string; action: 'add'; text: string } | { workspaceId: string; action: 'remove'; id: string }; output: ProjectIntelState };
  'intel.exclude': { input: { workspaceId: string; factId: string; excluded: boolean }; output: ProjectIntelState };
}

// ---- Pure helpers ----

/** Never read, whatever the project's own ignore rules say (credentials and private config). */
export function sensitivePath(relative: string) {
  const p = relative.replace(/\\/g, '/').toLowerCase();
  const name = p.split('/').pop() || '';
  return (
    /^\.env(\.|$)/.test(name) ||
    /\.(pem|key|p12|pfx|jks|keystore|kdbx|ppk|asc|gpg)$/.test(name) ||
    /^id_(rsa|dsa|ecdsa|ed25519)/.test(name) ||
    /(^|[._-])(secret|secrets|credential|credentials|token|tokens|password|passwords)([._-]|$)/.test(name) ||
    /^(\.npmrc|\.pypirc|\.netrc|_netrc|\.git-credentials|auth\.json|\.dockercfg)$/.test(name) ||
    /(^|\/)\.(ssh|aws|azure|gnupg|docker|kube)\//.test(p)
  );
}

/** Directories never walked: dependencies, caches, build output, VCS internals. */
export const IGNORED_DIRECTORIES = [
  '.git', 'node_modules', 'bower_components', 'vendor', '.venv', 'venv', 'env', '__pycache__', '.mypy_cache', '.pytest_cache', '.ruff_cache', '.tox',
  'dist', 'build', 'out', 'release', 'target', 'bin', 'obj', '.next', '.nuxt', '.svelte-kit', '.turbo', '.cache', '.parcel-cache', 'coverage', '.gradle', '.idea', '.vs',
  'Pods', 'DerivedData', '.dart_tool', '.terraform', 'artifacts', 'tmp', 'temp', 'logs',
];

const LANG: Record<string, string> = {
  ts: 'TypeScript', tsx: 'TypeScript', mts: 'TypeScript', cts: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', rs: 'Rust', go: 'Go', java: 'Java', kt: 'Kotlin', kts: 'Kotlin', cs: 'C#', fs: 'F#', cpp: 'C++', cc: 'C++', cxx: 'C++', hpp: 'C++', c: 'C', h: 'C',
  rb: 'Ruby', php: 'PHP', swift: 'Swift', m: 'Objective-C', scala: 'Scala', dart: 'Dart', lua: 'Lua', r: 'R', jl: 'Julia', ex: 'Elixir', exs: 'Elixir', erl: 'Erlang',
  hs: 'Haskell', ml: 'OCaml', clj: 'Clojure', vue: 'Vue', svelte: 'Svelte', ps1: 'PowerShell', sh: 'Shell', sql: 'SQL', zig: 'Zig', nim: 'Nim',
};

/** Languages by file count from the listing (top 6, at least 1% of code files). */
export function languages(paths: string[]) {
  const counts = new Map<string, number>();
  for (const p of paths) {
    const ext = p.split('/').pop()!.split('.').slice(1).pop()?.toLowerCase();
    const lang = ext ? LANG[ext] : undefined;
    if (lang) counts.set(lang, (counts.get(lang) || 0) + 1);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  return [...counts.entries()]
    .filter(([, n]) => n / total >= 0.01)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([name, files]) => ({ name, files, share: Math.round((files / total) * 100) }));
}

/** Directories that hold tests, from the listing. */
export function testLocations(paths: string[]) {
  const dirs = new Map<string, number>();
  for (const p of paths) {
    const parts = p.split('/');
    const i = parts.findIndex((x) => /^(tests?|__tests__|spec|specs|e2e|testing)$/i.test(x));
    const file = parts[parts.length - 1];
    const key = i >= 0 ? parts.slice(0, i + 1).join('/') : /(\.|_)(test|spec)\.[a-z]+$|^test_.*\.py$/i.test(file) ? parts.slice(0, -1).join('/') || '.' : null;
    if (key) dirs.set(key, (dirs.get(key) || 0) + 1);
  }
  return [...dirs.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6).map(([dir, files]) => ({ dir, files }));
}

const FRAMEWORKS: [string, string][] = [
  ['react', 'React'], ['next', 'Next.js'], ['vue', 'Vue'], ['nuxt', 'Nuxt'], ['svelte', 'Svelte'], ['@sveltejs/kit', 'SvelteKit'], ['@angular/core', 'Angular'],
  ['electron', 'Electron'], ['express', 'Express'], ['fastify', 'Fastify'], ['@nestjs/core', 'NestJS'], ['vite', 'Vite'], ['electron-vite', 'electron-vite'],
  ['jest', 'Jest'], ['vitest', 'Vitest'], ['mocha', 'Mocha'], ['@playwright/test', 'Playwright'], ['cypress', 'Cypress'], ['typescript', 'TypeScript compiler'],
  ['tailwindcss', 'Tailwind CSS'], ['prisma', 'Prisma'], ['react-native', 'React Native'],
];
const PY_FRAMEWORKS: [RegExp, string][] = [
  [/\bdjango\b/i, 'Django'], [/\bflask\b/i, 'Flask'], [/\bfastapi\b/i, 'FastAPI'], [/\bpytest\b/i, 'pytest'], [/\bnumpy\b/i, 'NumPy'], [/\bpandas\b/i, 'pandas'],
  [/\btorch\b/i, 'PyTorch'], [/\btensorflow\b/i, 'TensorFlow'], [/\bstreamlit\b/i, 'Streamlit'],
];

/** Facts from package.json (declared). Script commands are recorded as data, never run by Milo. */
export function packageJsonFacts(text: string, source: string, redact: (s: string) => string = (s) => s): ProjectFact[] {
  let pkg: any;
  try {
    pkg = JSON.parse(text);
  } catch {
    return [];
  }
  if (!pkg || typeof pkg !== 'object') return [];
  const facts: ProjectFact[] = [];
  const add = (kind: FactKind, key: string, label: string, value: string) => facts.push({ id: `${kind}:${source}:${key}`, kind, label, value: value.slice(0, 300), source, basis: 'declared' });
  if (typeof pkg.packageManager === 'string') add('package-manager', 'declared', 'Package manager', pkg.packageManager.split('+')[0]);
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  for (const [dep, name] of FRAMEWORKS) if (typeof deps[dep] === 'string') add('framework', dep, name, String(deps[dep]).slice(0, 40));
  const scripts = pkg.scripts && typeof pkg.scripts === 'object' ? pkg.scripts : {};
  const order = ['test', 'typecheck', 'type-check', 'lint', 'build', 'dev', 'start'];
  const names = Object.keys(scripts).filter((n) => typeof scripts[n] === 'string');
  names.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b));
  for (const name of names.slice(0, 16)) add('command', name, `Script "${name}"`, redact(String(scripts[name])));
  if (typeof pkg.main === 'string') add('entry', 'main', 'Entry point', pkg.main);
  if (pkg.workspaces) add('structure', 'workspaces', 'Workspaces', JSON.stringify(Array.isArray(pkg.workspaces) ? pkg.workspaces : pkg.workspaces.packages || []).slice(0, 200));
  if (pkg.engines?.node) add('config', 'engines.node', 'Node.js version', String(pkg.engines.node));
  return facts;
}

/** Facts from pyproject.toml / requirements.txt (declared), by line patterns only (no TOML eval). */
export function pythonFacts(text: string, source: string): ProjectFact[] {
  const facts: ProjectFact[] = [];
  const add = (kind: FactKind, key: string, label: string, value: string) => facts.push({ id: `${kind}:${source}:${key}`, kind, label, value: value.slice(0, 300), source, basis: 'declared' });
  if (/\[tool\.poetry\]/.test(text)) add('package-manager', 'poetry', 'Package manager', 'Poetry');
  else if (/\[tool\.uv\]/.test(text)) add('package-manager', 'uv', 'Package manager', 'uv');
  else if (/\[tool\.pdm\]/.test(text)) add('package-manager', 'pdm', 'Package manager', 'PDM');
  else if (/\[tool\.hatch/.test(text)) add('package-manager', 'hatch', 'Package manager', 'Hatch');
  const requires = text.match(/requires-python\s*=\s*["']([^"']{1,40})["']/);
  if (requires) add('config', 'python', 'Python version', requires[1]);
  for (const [re, name] of PY_FRAMEWORKS) if (re.test(text)) add('framework', name.toLowerCase(), name, 'listed');
  if (/\[tool\.pytest/.test(text)) add('command', 'pytest', 'Test runner configured', 'pytest');
  if (/\[tool\.ruff/.test(text)) add('config', 'ruff', 'Linter configured', 'ruff');
  if (/\[tool\.mypy/.test(text)) add('config', 'mypy', 'Type checker configured', 'mypy');
  return facts;
}

/** Make targets (declared), names only. */
export function makefileTargets(text: string) {
  return [...new Set([...text.matchAll(/^([A-Za-z0-9][\w.-]*)\s*:(?!=)/gm)].map((m) => m[1]).filter((t) => !t.startsWith('.')))].slice(0, 20);
}

/** A compact, line-per-fact summary for a handoff or Jev. `compact` keeps only the key kinds. */
export function profileSummary(profile: ProjectProfile, compact = false, user: ProjectUserKnowledge = { notes: [], excluded: [] }): string[] {
  const keep: FactKind[] = compact ? ['language', 'package-manager', 'command', 'test-location', 'note'] : ['language', 'package-manager', 'framework', 'command', 'test-location', 'entry', 'config', 'instructions', 'ci', 'vcs', 'structure', 'note'];
  const notes: ProjectFact[] = user.notes.map((n) => ({ id: `note:${n.id}`, kind: 'note', label: 'Your note', value: n.text, source: 'you', basis: 'user' }));
  const facts = [...profile.facts, ...notes].filter((f) => keep.includes(f.kind) && !user.excluded.includes(f.id));
  const commands = facts.filter((f) => f.kind === 'command');
  const shown = compact ? [...facts.filter((f) => f.kind !== 'command'), ...commands.filter((f) => /test|typecheck|type-check|lint|build|pytest/i.test(f.label)).slice(0, 6)] : facts.slice(0, 60);
  return shown.map((f) => `- ${f.label}: ${f.value} (from ${f.source})`);
}

/**
 * What Jev may read about a project, when the user includes it: facts only (no file content),
 * marked as untrusted repository data.
 */
export function jevProjectState(profile: ProjectProfile | null, user: ProjectUserKnowledge = { notes: [], excluded: [] }) {
  if (!profile) return null;
  return {
    kind: 'project-profile' as const,
    schema: profile.schema,
    trust: 'untrusted-repository-data' as const,
    generatedAt: profile.generatedAt,
    fingerprint: profile.fingerprint,
    facts: profile.facts.filter((f) => !user.excluded.includes(f.id)).map(({ kind, label, value, source, basis }) => ({ kind, label, value, source, basis })),
    notes: user.notes.map((n) => n.text),
  };
}
