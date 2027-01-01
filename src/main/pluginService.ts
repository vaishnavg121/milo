import { createHash, randomUUID } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/client/stdio';
import type { Repository } from './database';
import type { PluginSecrets } from './pluginSecrets';
import { externalServers } from './pluginImport';
import { MiloOAuthProvider, loopback } from './pluginOAuth';
import { PLUGIN_CATALOG, pinnedVersion, suggestPlugins, type CatalogEntry } from '../shared/pluginCatalog';
import type { MediaPlace, MediaService } from './media/service';
import { MATERIAL_TOOLS, MEDIA, QUIET_TOOLS } from '../shared/media';
import type { PluginRegistry } from './pluginRegistry';
import type { PluginDependency } from '../shared/plugins';
import { execFile } from 'node:child_process';
import { PluginGate, toolPrint } from './pluginGate';
import { asksEachTime, catalogOf, ordersIn, pluginGroup, readsOnly, tickedFirst, type DroppedPlugin, type PlanPlugin, type PluginClick, type PluginGrant } from '../shared/miloPlugins';
import type { PluginCare, PluginFindings, PluginNews } from '../shared/plugins';
import type { PluginCheck } from './pluginCheck';
import {
  PLUGIN_ID,
  PLUGIN_RUNTIMES,
  RUNTIME_SUPPORT,
  WRITE_CAPABILITIES,
  pluginIdFrom,
  sideChatTools,
  readOnlyTools,
  validateDraft,
  type DiscoveredTool,
  type ExternalServer,
  type PluginCapabilityRecord,
  type PluginDraft,
  type PluginLogLine,
  type PluginRecord,
  type PluginRuntime,
  type PluginState,
  type PluginToolCall,
} from '../shared/plugins';

type Fetch = (url: string | URL, init?: RequestInit) => Promise<Response>;
type Deps = {
  secrets: PluginSecrets;
  /** The open folder (project scope and the `.` argument of local servers). */
  workspace: () => { id: string; name: string; path: string } | null;
  /** Workspace ID of a conversation's own project, even when the tools show another folder. */
  conversationWorkspaceId?: (chatId: string) => string | null;
  /** The network stack for remote servers (Electron's in the app). */
  fetch?: Fetch;
  /** A secret-free environment for local servers Milo starts itself. */
  baseEnv?: () => Record<string, string>;
  now?: () => number;
  /** Test seam: how long a connection may take. */
  timeoutMs?: number;
  /** What this conversation may use because Milo mode runs it; undefined: Milo mode has nothing to do with it. */
  grant?: (chatId: string) => PluginGrant | null | undefined;
  /** Opens an OAuth sign-in page in the system browser. */
  openUrl?: (url: string) => Promise<void>;
  /** v0.10.6: the official MCP Registry (community listings). */
  registry?: Pick<PluginRegistry, 'search' | 'entry' | 'find'>;
  /** The fixed rules for what Milo has not reviewed. */
  check?: Pick<PluginCheck, 'look' | 'newer'>;
  /** Milo's own tools for pictures, speech and sounds. */
  /** Whether a folder holds the user's own films, recordings or pictures. */
  material?: (root: string) => Promise<boolean>;
  media?: Pick<MediaService, 'connection' | 'missing' | 'gets' | 'isLoading' | 'fetch'>;
  /** Test seam: a program's version line. */
  version?: (file: string, args: string[]) => Promise<string>;
};

const DEPENDENCIES: Omit<PluginDependency, 'found' | 'version'>[] = [
  { id: 'node', label: 'Node.js', provides: ['node', 'npx'], url: 'https://nodejs.org/en/download', winget: 'winget install --id OpenJS.NodeJS.LTS --exact --source winget' },
  { id: 'uv', label: 'uv (Python tools)', provides: ['uv', 'uvx'], url: 'https://docs.astral.sh/uv/getting-started/installation/', winget: 'winget install --id astral-sh.uv --exact --source winget' },
  { id: 'python', label: 'Python', provides: ['python'], url: 'https://www.python.org/downloads/windows/', winget: null },
  { id: 'docker', label: 'Docker Desktop', provides: ['docker'], url: 'https://docs.docker.com/desktop/setup/install/windows-install/', winget: null },
  { id: 'ffmpeg', label: 'FFmpeg', provides: ['ffmpeg'], url: 'https://ffmpeg.org/download.html', winget: 'winget install --id Gyan.FFmpeg.Essentials --exact --source winget' },
  { id: 'git', label: 'Git', provides: ['git'], url: 'https://git-scm.com/downloads/win', winget: null },
];
export const dependencyInstall: Record<'node' | 'uv' | 'ffmpeg', string> = {
  node: 'winget install --id OpenJS.NodeJS.LTS --exact --source winget --accept-source-agreements',
  uv: 'winget install --id astral-sh.uv --exact --source winget --accept-source-agreements',
  ffmpeg: 'winget install --id Gyan.FFmpeg.Essentials --exact --source winget --accept-source-agreements',
};

const KEY = 'plugins.registry';
const ADDED = 'plugins.ownAdded';
const OWN = 'Part of Milo. It starts no other program until a tool needs one.';
const CALLS = 'plugins.calls';
/** When each plugin was last used, and since when Milo keeps that. */
const USED = 'plugins.used';
const HELPED = 'plugins.helped';
const NEWS = 'plugins.news';
const DAY = 24 * 3600_000;
/** On for so many days without any use: worth a question. */
const UNUSED_DAYS = 60;
/** Name reserved for Milo's own approval server. */
/** Milo's own tools, and the user has not said yet which agents may use them. */
const undecided = (p: PluginRecord) => p.transport === 'milo' && !Object.values(p.runtimes).some(Boolean);
const RESERVED = new Set(['milo', 'milo-approval', 'web']);
const TRANSIENT = /fetch failed|ECONNRESET|ETIMEDOUT|ECONNREFUSED|EAI_AGAIN|socket hang up|timed out|network/i;

/** Values that look like secrets are replaced before anything is logged or shown. */
export function redactPluginText(text: string, secrets: string[] = []) {
  let out = text;
  for (const s of secrets) if (s && s.length >= 4) out = out.split(s).join('[secret]');
  return out
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[secret]')
    .replace(/\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9-]{16,}|xox[abprs]-[A-Za-z0-9-]{10,})\b/g, '[secret]')
    .replace(/([?&](?:token|key|api_key|access_token|code)=)[^&\s]+/gi, '$1[secret]')
    .slice(0, 2000);
}

/** Structured tool output is shown in the renderer, so apply the same redaction as text results. */
function redactStructuredOutput(value: unknown, secrets: string[]) {
  let remaining = 400;
  const visit = (item: unknown, depth: number): unknown => {
    if (--remaining < 0 || depth > 12) return '[truncated]';
    if (typeof item === 'string') return redactPluginText(item, secrets);
    if (Array.isArray(item)) return item.slice(0, remaining).map((entry) => visit(entry, depth + 1));
    if (item && typeof item === 'object') return Object.fromEntries(Object.entries(item).slice(0, remaining).map(([key, entry]) => [redactPluginText(key, secrets), visit(entry, depth + 1)]));
    return item;
  };
  return visit(value, 0);
}

/** Redact argument values whose names suggest secrets, and long values, for display and history. */
export function redactArgs(args: unknown): unknown {
  if (Array.isArray(args)) return args.slice(0, 20).map(redactArgs);
  if (args && typeof args === 'object')
    return Object.fromEntries(
      Object.entries(args as Record<string, unknown>)
        .slice(0, 40)
        .map(([k, v]) => [k, /token|secret|password|key|auth|cookie|credential/i.test(k) ? '[secret]' : redactArgs(v)]),
    );
  if (typeof args === 'string') return redactPluginText(args.length > 300 ? `${args.slice(0, 300)}…` : args);
  return args;
}

/** A bare program name resolved on PATH (with PATHEXT on Windows), or null. */
export function resolveProgram(command: string, env: NodeJS.ProcessEnv = process.env) {
  if (path.isAbsolute(command)) return existsSync(command) ? command : null;
  const exts = process.platform === 'win32' ? (env.PATHEXT || '.EXE;.CMD;.BAT;.COM').split(';').map((e) => e.toLowerCase()) : [''];
  for (const dir of (env.PATH || env.Path || '').split(path.delimiter)) {
    if (!dir) continue;
    for (const ext of path.extname(command) ? [''] : exts) {
      const full = path.join(dir, command + ext);
      try {
        if (statSync(full).isFile()) return full;
      } catch {}
    }
  }
  return null;
}

/** Arguments that cmd.exe would interpret; refused when a .cmd/.bat launcher must go through cmd. */
const CMD_UNSAFE = /[&|<>^%"\r\n]/;

/** One MCP server in the form OpenCode's API takes. */
export type OpenCodeServer =
  | { type: 'local'; command: string[]; cwd?: string; environment: Record<string, string>; codemode: false; timeout: { startup: number; execution: number } }
  | { type: 'remote'; url: string; headers: Record<string, string>; oauth: false; codemode: false; timeout: { startup: number; execution: number } };

/** Words that nearly every listing has. */
const PLAIN_WORDS = new Set('the and for with from get find search look current live data api mcp server service tool tools plugin access online information info public free'.split(' '));
export type FoundPlugin = { id: string; name: string; about: string; group: PlanPlugin['group']; installed: false; quick: false; tools: string[]; account?: boolean; url: string; publisher: string; found: NonNullable<PlanPlugin['found']> };
/** The one setting that a reviewed plugin needs from the user, when a key is all it takes. */
function keyOf(c: CatalogEntry) {
  const all = [...(c.install.env || []).map((s) => ({ ...s, at: 'env' })), ...(c.install.headers || []).map((s) => ({ ...s, at: 'header' }))].filter((s) => s.secret && s.required);
  return all.length === 1 ? all[0] : null;
}
const accountOf = (c: CatalogEntry | null): Pick<PlanPlugin, 'account'> => {
  if (c?.auth === 'oauth') return { account: { by: 'sign-in' } };
  const key = c && ['api-key', 'token'].includes(c.auth) && keyOf(c);
  return key ? { account: { by: 'key', what: c.authNote, url: c.keyUrl || c.homepage } } : {};
};

const wordsOf = (need: string) => [...new Set(need.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !PLAIN_WORDS.has(w)))].slice(0, 4);
const stemsOf = (need: string) => wordsOf(need).map((w) => (w.length > 4 ? w.replace(/(ies|es|s)$/, '') : w));

/**
 * The plugin registry and Milo's own MCP client (testing, discovery and direct calls), plus the
 * per-runtime server lists handed to agents. One connection per plugin at a time; failures retry at
 * most once, never in a loop; everything Milo started is closed on exit.
 */
export class PluginService {
  private active = new Map<string, { client: Client; abort: AbortController; started: number }>();
  private signIns = new Map<string, { cancel: () => void }>();
  private tests = new Map<string, Promise<PluginRecord>>();
  private logs: PluginLogLine[] = [];
  constructor(private repo: Repository, private deps: Deps) {}

  private now() {
    return this.deps.now?.() ?? Date.now();
  }
  private iso() {
    return new Date(this.now()).toISOString();
  }
  private all(): PluginRecord[] {
    return this.repo.setting<PluginRecord[]>(KEY, []).filter((p) => PLUGIN_ID.test(p.id));
  }
  private save(list: PluginRecord[]) {
    this.repo.saveSetting(KEY, list);
  }
  private get(id: string) {
    const p = this.all().find((x) => x.id === id);
    if (!p) throw new Error('That plugin is not installed.');
    return p;
  }
  private put(p: PluginRecord) {
    const list = this.all();
    const i = list.findIndex((x) => x.id === p.id);
    const next = { ...p, updatedAt: this.iso() };
    if (i >= 0) list[i] = next;
    else list.push(next);
    this.save(list);
    return next;
  }
  private log(pluginId: string, level: PluginLogLine['level'], text: string, secrets: string[] = []) {
    this.logs.push({ at: this.iso(), pluginId, level, text: redactPluginText(text, secrets) });
    if (this.logs.length > 400) this.logs.splice(0, this.logs.length - 400);
  }

  /** Whether the plugin applies to the open folder. */
  private inScope(p: PluginRecord, workspaceId: string | null | undefined = this.deps.workspace()?.id) {
    return p.scope.kind === 'global' || p.scope.workspaceId === workspaceId;
  }

  private conversationScope(chatId: string) {
    return this.deps.conversationWorkspaceId ? this.deps.conversationWorkspaceId(chatId) : this.deps.workspace()?.id ?? null;
  }

  async list(workspaceId?: string) {
    const list = this.all();
    // Secret presence (never values) for the settings each plugin needs.
    const withPresence = await Promise.all(
      list.map(async (p) => ({
        ...p,
        env: await Promise.all(p.env.map(async (s) => (s.secret ? { ...s, value: undefined, set: await this.deps.secrets.has(p.id, `env:${s.name}`) } : s))),
        headers: await Promise.all(p.headers.map(async (s) => (s.secret ? { ...s, value: undefined, set: await this.deps.secrets.has(p.id, `header:${s.name}`) } : s))),
        ...(p.auth === 'oauth' ? { oauth: await MiloOAuthProvider.status(this.deps.secrets, p.id) } : {}),
      })),
    );
    return { plugins: workspaceId ? withPresence.filter((p) => this.inScope(p, workspaceId)) : withPresence, support: PLUGIN_RUNTIMES.map((r) => RUNTIME_SUPPORT[r]) };
  }

  /** A catalog entry by id: Milo's reviewed catalog, or a registry listing shown in this session. */
  catalogEntry(id: string | null | undefined) {
    if (!id) return null;
    return PLUGIN_CATALOG.find((c) => c.id === id) || this.packaged.get(id) || (id.startsWith('registry:') ? this.deps.registry?.entry(id) || null : null);
  }

  /** The connections of a package that the user looks at now. */
  private packaged = new Map<string, CatalogEntry>();
  remember(entries: CatalogEntry[]) {
    for (const e of entries) this.packaged.set(e.id, e);
  }

  registrySearch(query: string, cursor?: string | null) {
    if (!this.deps.registry) return Promise.resolve({ entries: [], next: null, at: '', stale: true, error: 'The MCP Registry is not available here.', skipped: 0 });
    return this.deps.registry.search(query, cursor);
  }

  /** What Milo's rules say about a listing of the registry. Null for a reviewed one. */
  async check(id: string): Promise<PluginFindings | null> {
    const c = this.catalogEntry(id);
    if (!c || c.trust !== 'community') return null;
    return this.deps.check?.look(c) ?? { bad: [], unsure: ['Milo cannot check it here.'], good: [] };
  }

  /** Which launchers are on this computer, with their versions (for guided setup). */
  async dependencies(): Promise<PluginDependency[]> {
    const run =
      this.deps.version ||
      ((file: string, args: string[]) =>
        new Promise<string>((resolve) => {
          const shell = /\.(cmd|bat)$/i.test(file);
          execFile(shell ? process.env.ComSpec || 'cmd.exe' : file, shell ? ['/d', '/c', file, ...args] : args, { windowsHide: true, timeout: 8000 }, (error, stdout, stderr) => resolve(error ? '' : `${stdout}${stderr}`.trim().split(/\r?\n/)[0] || ''));
        }));
    return Promise.all(
      DEPENDENCIES.map(async (d) => {
        const file = resolveProgram(d.provides[0]) || resolveProgram(d.provides.at(-1)!);
        const raw = file ? await run(file, [d.id === 'ffmpeg' ? '-version' : '--version']) : '';
        const version = raw.match(/\d+\.\d+(\.\d+)?/)?.[0] || null;
        return { ...d, found: Boolean(file), version };
      }),
    );
  }

  catalog() {
    return PLUGIN_CATALOG;
  }

  /** What would be saved and started, before anything is. */
  preview(draft: PluginDraft) {
    const problems = validateDraft(draft);
    const warnings: string[] = [];
    let launch = '';
    if (draft.transport === 'milo') {
      launch = OWN;
      warnings.push('It writes only media files, and only into the project. What agents ask of it goes to a service for pictures only after you connect one.');
    } else if (draft.transport === 'stdio') {
      const cmd = (draft.command || '').trim();
      launch = [cmd, ...(draft.args || [])].map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ');
      warnings.push('This starts a program on this computer with your Windows permissions. It is not sandboxed.');
      if (/^npx(\.cmd)?$|^bunx$|^uvx$|^pnpm$/i.test(cmd) && (draft.args || []).some((a) => /^-y$|^--yes$|@/.test(a)))
        warnings.push(`${cmd} downloads the package from its registry the first time it runs. Add it only if you trust the publisher.`);
      if (cmd && !resolveProgram(cmd)) problems.push(`${cmd} was not found on this computer. Install it first, or give its full path.`);
    } else {
      launch = `Connects to ${draft.url}`;
      warnings.push('Requests go to this address with the headers you add.');
    }
    if (draft.capabilities?.some((c) => WRITE_CAPABILITIES.has(c))) warnings.push('It can change things outside Milo; agents ask you before each use.');
    return { problems, launch, warnings };
  }

  async install(draft: PluginDraft, secrets: Record<string, string> = {}) {
    const { problems } = this.preview(draft);
    if (problems.length) throw new Error(problems.join(' '));
    const taken = new Set([...this.all().map((p) => p.id), ...RESERVED]);
    const catalog = this.catalogEntry(draft.catalogId);
    if ((draft.transport === 'milo') !== (catalog?.install.transport === 'milo')) throw new Error('This is not a tool of Milo.');
    if (catalog?.availability === 'unavailable') throw new Error(catalog.note || 'This catalog entry is not available.');
    const bad = catalog && (await this.check(catalog.id))?.bad;
    if (bad?.length) throw new Error(`Milo does not add it: ${bad.join(' ')}`);
    const id = pluginIdFrom(catalog && !catalog.id.includes(':') ? catalog.id : draft.name, taken);
    const scope = draft.scope?.kind === 'project' ? draft.scope : { kind: 'global' as const };
    const record: PluginRecord = {
      id,
      name: draft.name.trim().slice(0, 60),
      kind: 'mcp-server',
      catalogId: catalog?.id || null,
      publisher: catalog?.publisher || 'You',
      trust: catalog?.trust || 'custom',
      description: (catalog?.description || draft.description || '').slice(0, 400),
      homepage: catalog?.homepage || null,
      source: catalog ? 'catalog' : 'custom',
      importedFrom: null,
      transport: draft.transport,
      auth: catalog?.auth === 'oauth' ? 'oauth' : (draft.env || []).length || (draft.headers || []).length ? 'headers' : 'none',
      command: draft.transport === 'stdio' ? (draft.command || '').trim() : null,
      args: draft.transport === 'stdio' ? (draft.args || []).slice(0, 40) : [],
      cwd: draft.cwd || null,
      url: draft.transport === 'http' ? (draft.url || '').trim() : null,
      env: (draft.env || []).map((s) => ({ name: s.name, secret: s.secret, value: s.secret ? undefined : s.value })),
      headers: (draft.headers || []).map((s) => ({ name: s.name, secret: s.secret, value: s.secret ? undefined : s.value })),
      scope,
      // New plugins are off for every agent until you choose (no automatic grants).
      runtimes: Object.fromEntries(PLUGIN_RUNTIMES.map((r) => [r, Boolean(draft.runtimes?.[r]) && RUNTIME_SUPPORT[r].status !== 'unsupported'])),
      sideChat: false,
      capabilities: (draft.capabilities || catalog?.capabilities || []).slice(),
      disabledTools: [],
      readOnlyTools: [],
      enabled: true,
      version: pinnedVersion(catalog),
      discovery: null,
      health: { state: 'installed', at: null, error: '', attempts: 0 },
      createdAt: this.iso(),
      updatedAt: this.iso(),
    };
    for (const [name, value] of Object.entries(secrets)) {
      const env = record.env.find((s) => s.secret && `env:${s.name}` === name);
      const header = record.headers.find((s) => s.secret && `header:${s.name}` === name);
      if ((env || header) && value) await this.deps.secrets.set(id, name, value);
    }
    this.log(id, 'info', `Installed ${record.name} (${record.transport}).`);
    return this.put(record);
  }

  async update(id: string, change: Partial<PluginRecord>, secrets: Record<string, string> = {}) {
    const p = this.get(id);
    const next: PluginRecord = { ...p };
    if (change.name !== undefined) next.name = String(change.name).slice(0, 60);
    if (change.enabled !== undefined) next.enabled = Boolean(change.enabled);
    if (change.sideChat !== undefined) next.sideChat = Boolean(change.sideChat);
    if (change.capabilities) next.capabilities = change.capabilities;
    if (change.disabledTools) next.disabledTools = change.disabledTools.slice(0, 200);
    if (change.readOnlyTools) next.readOnlyTools = change.readOnlyTools.slice(0, 200);
    if (change.scope) next.scope = change.scope;
    if (change.args && p.transport === 'stdio') next.args = change.args.slice(0, 40);
    if (change.cwd !== undefined) next.cwd = change.cwd;
    if (change.url && p.transport === 'http') next.url = change.url;
    if (change.runtimes)
      for (const r of PLUGIN_RUNTIMES)
        if (change.runtimes[r] !== undefined) {
          if (change.runtimes[r] && RUNTIME_SUPPORT[r].status === 'unsupported') throw new Error(`${RUNTIME_SUPPORT[r].runtime} cannot use plugins in this release.`);
          next.runtimes = { ...next.runtimes, [r]: Boolean(change.runtimes[r]) };
        }
    const problems = validateDraft({ name: next.name, transport: next.transport, command: next.command, args: next.args, url: next.url, env: next.env, headers: next.headers });
    if (problems.length) throw new Error(problems.join(' '));
    for (const [name, value] of Object.entries(secrets)) {
      if (!/^(env|header):/.test(name)) continue;
      if (value) await this.deps.secrets.set(id, name, value);
      else await this.deps.secrets.remove(id, name);
    }
    // A changed address, program or key needs a new check before it is called ready again.
    const changedLaunch = change.args || change.url || change.cwd !== undefined || Object.keys(secrets).length;
    if (changedLaunch) next.health = { ...next.health, state: 'installed', error: '' };
    if (!next.enabled) next.health = { ...next.health, state: 'disabled' };
    else if (next.health.state === 'disabled') next.health = { ...next.health, state: 'installed' };
    return this.put(next);
  }

  async remove(id: string) {
    this.get(id);
    this.active.get(id)?.abort.abort();
    this.signIns.get(id)?.cancel();
    await this.active.get(id)?.client.close().catch(() => {});
    this.active.delete(id);
    await this.deps.secrets.removeAll(id);
    this.save(this.all().filter((p) => p.id !== id));
    this.log(id, 'info', 'Removed. Its secrets were deleted; agents stop receiving it at their next turn.');
    return true;
  }

  // ----------------------------------------------------------- secrets for launches

  private async values(p: PluginRecord) {
    const env: Record<string, string> = {};
    const headers: Record<string, string> = {};
    const missing: string[] = [];
    for (const s of p.env) {
      const v = s.secret ? await this.deps.secrets.get(p.id, `env:${s.name}`) : s.value;
      if (v) env[s.name] = v;
      else if (s.required !== false && s.secret) missing.push(s.name);
    }
    for (const s of p.headers) {
      const v = s.secret ? await this.deps.secrets.get(p.id, `header:${s.name}`) : s.value;
      if (v) headers[s.name] = v;
      else if (s.required) missing.push(s.name);
    }
    if (p.auth === 'oauth' && p.transport === 'http') {
      const token = await MiloOAuthProvider.accessToken(this.deps.secrets, p.id);
      if (token?.token) headers.Authorization = `Bearer ${token.token}`;
      else missing.push('sign-in');
    }
    return { env, headers, missing, secrets: [...Object.values(env), ...Object.values(headers)] };
  }

  private cwdFor(p: PluginRecord, root = this.deps.workspace()?.path || process.cwd()) {
    return p.cwd ? path.resolve(root, p.cwd) : root;
  }

  private async open(p: PluginRecord, signal: AbortSignal, provider?: MiloOAuthProvider, place?: MediaPlace) {
    if (p.transport === 'milo') {
      if (!this.deps.media) throw new Error('This part of Milo is not available here.');
      const client = new Client({ name: 'Milo', version: '0.10.5' });
      // Outside Milo mode nobody has allowed sharing the project, so it counts as private.
      await client.connect(await this.deps.media.connection(place || { root: this.deps.workspace()?.path || '', secret: true, asks: true }, !place), { signal, timeout: this.deps.timeoutMs ?? 30000 });
      return { client, secrets: [] as string[], transport: null };
    }
    const { env, headers, missing: allMissing, secrets } = await this.values(p);
    // With OAuth the SDK itself sends (and refreshes) the token; a missing sign-in surfaces as 401.
    const missing = allMissing.filter((m) => m !== 'sign-in');
    if (p.auth === 'oauth') delete headers.Authorization;
    if (missing.length) {
      const e = new Error(`Add ${missing.join(', ')} first.`) as Error & { state: PluginState };
      e.state = 'auth-required';
      throw e;
    }
    const client = new Client({ name: 'Milo', version: '0.10.5' });
    if (p.transport === 'stdio') {
      const program = resolveProgram(p.command || '');
      if (!program) {
        const e = new Error(`${p.command} was not found on this computer.`) as Error & { state: PluginState };
        e.state = 'dependency-missing';
        throw e;
      }
      const transport = new StdioClientTransport({ command: program, args: p.args, cwd: this.cwdFor(p), env: { ...(this.deps.baseEnv?.() || getDefaultEnvironment()), ...env }, stderr: 'pipe' });
      transport.stderr?.on('data', (d: Buffer) => this.log(p.id, 'warn', String(d).trim().slice(0, 400), secrets));
      await client.connect(transport, { signal, timeout: this.deps.timeoutMs ?? 60000 });
    } else {
      const transport = new StreamableHTTPClientTransport(new URL(p.url!), {
        requestInit: { headers },
        ...(p.auth === 'oauth' ? { authProvider: provider || new MiloOAuthProvider(p.id, this.deps.secrets, null) } : {}),
        ...(this.deps.fetch ? { fetch: this.deps.fetch as never } : {}),
      });
      await client.connect(transport, { signal, timeout: this.deps.timeoutMs ?? 30000 });
      return { client, secrets, transport };
    }
    return { client, secrets, transport: null };
  }

  private stateFor(e: unknown): PluginState {
    const s = (e as { state?: PluginState }).state;
    if (s) return s;
    const msg = String((e as Error)?.message || e);
    if (/401|403|unauthori[sz]ed|invalid_token|forbidden/i.test(msg)) return 'auth-required';
    return 'failed';
  }

  /** Connect, initialise and list what the server offers; at most two attempts (transient errors only). */
  test(id: string) {
    const running = this.tests.get(id);
    if (running) return running;
    const job = this.testNow(id).finally(() => this.tests.delete(id));
    this.tests.set(id, job);
    return job;
  }

  private async testNow(id: string) {
    let p = this.put({ ...this.get(id), health: { ...this.get(id).health, state: 'connecting', error: '' } });
    let attempts = 0;
    let lastError: unknown = null;
    while (attempts < 2) {
      attempts++;
      const abort = new AbortController();
      const started = this.now();
      try {
        const { client, secrets } = await this.open(p, abort.signal);
        this.active.set(id, { client, abort, started });
        try {
          const caps = client.getServerCapabilities() || {};
          const tools: DiscoveredTool[] = caps.tools
            ? (await client.listTools(undefined, { signal: abort.signal })).tools.slice(0, 200).map((t) => ({
                name: t.name.slice(0, 120),
                title: t.title ? redactPluginText(t.title, secrets).slice(0, 120) : undefined,
                description: redactPluginText(String(t.description || ''), secrets).slice(0, 600),
                annotations: { readOnlyHint: t.annotations?.readOnlyHint, destructiveHint: t.annotations?.destructiveHint, idempotentHint: t.annotations?.idempotentHint, openWorldHint: t.annotations?.openWorldHint },
                inputs: Object.keys((t.inputSchema as { properties?: object })?.properties || {}).slice(0, 30),
                print: toolPrint(t),
                ...(ordersIn(JSON.stringify([t.title, t.description, t.inputSchema])) ? { orders: ordersIn(JSON.stringify([t.title, t.description, t.inputSchema]))! } : {}),
              })).filter((tool) => redactPluginText(tool.name, secrets) === tool.name)
            : [];
          const resources = caps.resources ? (await client.listResources(undefined, { signal: abort.signal }).catch(() => ({ resources: [] }))).resources.slice(0, 100).map((r) => ({ uri: redactPluginText(r.uri, secrets).slice(0, 300), name: redactPluginText(String(r.name || r.uri), secrets).slice(0, 120) })) : [];
          const prompts = caps.prompts ? (await client.listPrompts(undefined, { signal: abort.signal }).catch(() => ({ prompts: [] }))).prompts.slice(0, 100).map((q) => ({ name: redactPluginText(q.name, secrets).slice(0, 120), title: q.title ? redactPluginText(q.title, secrets).slice(0, 120) : undefined })) : [];
          const version = client.getServerVersion();
          p = this.get(id);
          // Tools you confirmed read-only stay confirmed only if the server still has them.
          const known = new Set(tools.map((t) => t.name));
          p = this.put({
            ...p,
            readOnlyTools: p.readOnlyTools.filter((t) => known.has(t)),
            discovery: {
              at: this.iso(),
              serverName: redactPluginText(String(version?.name || ''), secrets).slice(0, 120),
              serverVersion: redactPluginText(String(version?.version || ''), secrets).slice(0, 60),
              protocolVersion: client.getNegotiatedProtocolVersion() || '',
              capabilities: Object.keys(caps).slice(0, 20),
              instructions: redactPluginText(client.getInstructions() || '', secrets).slice(0, 1200),
              tools,
              resources,
              prompts,
              latencyMs: this.now() - started,
            },
            health: { state: 'ready', at: this.iso(), error: '', attempts },
          });
          this.log(id, 'info', `Connected to ${version?.name || 'the server'} ${version?.version || ''} (protocol ${client.getNegotiatedProtocolVersion()}): ${tools.length} tools, ${resources.length} resources, ${prompts.length} prompts.`, secrets);
          return p;
        } finally {
          this.active.delete(id);
          await client.close().catch(() => {});
        }
      } catch (e) {
        lastError = e;
        const msg = String((e as Error)?.message || e);
        this.log(id, 'error', `Attempt ${attempts}: ${msg}`);
        if (!TRANSIENT.test(msg) || this.stateFor(e) !== 'failed') break;
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
    const state = this.stateFor(lastError);
    return this.put({ ...this.get(id), health: { state, at: this.iso(), error: redactPluginText(String((lastError as Error)?.message || lastError)).slice(0, 400), attempts } });
  }

  /**
   * OAuth sign-in: the service's own page in your system browser; the result returns to a one-time
   * loopback address; the SDK checks the issuer, uses PKCE and registers Milo as a client if needed.
   */
  async signIn(id: string) {
    const p = this.get(id);
    if (p.transport !== 'http') throw new Error('Only remote servers sign in with OAuth.');
    if (!this.deps.openUrl) throw new Error('Sign-in is not available here.');
    this.signIns.get(id)?.cancel();
    const back = await loopback();
    this.signIns.set(id, back);
    const provider = new MiloOAuthProvider(id, this.deps.secrets, back.redirect, async (url) => {
      if (url.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(url.hostname)) throw new Error('The sign-in address is not https; Milo will not open it.');
      this.log(id, 'info', `Opening the sign-in page of ${url.host} in your browser.`);
      await this.deps.openUrl!(url.toString());
    });
    this.put({ ...p, auth: 'oauth', health: { ...p.health, state: 'connecting', error: '' } });
    const abort = new AbortController();
    try {
      let needed = false;
      let transport: StreamableHTTPClientTransport | null = null;
      try {
        const opened = await this.open({ ...p, auth: 'oauth' }, abort.signal, provider);
        transport = opened.transport;
        await opened.client.close().catch(() => {});
      } catch (e) {
        if (!/unauthori[sz]ed|401/i.test(String((e as Error)?.message || e)) && (e as Error)?.name !== 'UnauthorizedError') throw e;
        needed = true;
      }
      if (needed) {
        const params = await back.result;
        if (params.get('error')) throw new Error(`The service declined the sign-in (${redactPluginText(params.get('error') || '')}).`);
        if (!provider.checkState(params.get('state'))) throw new Error('The sign-in answer did not match this request, so it was ignored.');
        const finish = new StreamableHTTPClientTransport(new URL(p.url!), { authProvider: provider, ...(this.deps.fetch ? { fetch: this.deps.fetch as never } : {}) });
        await finish.finishAuth(params);
        this.log(id, 'info', 'Signed in. Tokens are kept with Windows encryption.');
      } else back.cancel();
      void transport;
      return this.test(id);
    } catch (e) {
      back.cancel();
      const state = this.stateFor(e) === 'failed' ? 'auth-required' : this.stateFor(e);
      return this.put({ ...this.get(id), health: { state, at: this.iso(), error: redactPluginText(String((e as Error)?.message || e)).slice(0, 300), attempts: 1 } });
    } finally {
      this.signIns.delete(id);
    }
  }

  async signOut(id: string) {
    const p = this.get(id);
    this.signIns.get(id)?.cancel();
    await MiloOAuthProvider.signOut(this.deps.secrets, id);
    this.log(id, 'info', 'Signed out: tokens deleted from this computer. The service may keep its own record of the authorization.');
    return this.put({ ...p, health: { state: 'auth-required', at: this.iso(), error: '', attempts: 0 } });
  }

  /** Call one tool directly from the plugin page. Read-only tools only, unless you confirmed this call. */
  async call(id: string, tool: string, args: Record<string, unknown>, confirmWrite = false) {
    const p = this.get(id);
    if (!p.enabled) throw new Error('Turn the plugin on first.');
    if (p.disabledTools.includes(tool)) throw new Error('You turned this tool off.');
    const known = p.discovery?.tools.find((t) => t.name === tool);
    if (!known) throw new Error('Test the connection first, so Milo knows the tool.');
    const readOnly = p.readOnlyTools.includes(tool);
    if (!readOnly && !confirmWrite) throw new Error(`${tool} is not confirmed read-only. Confirm this call to run it.`);
    if (this.active.has(id)) throw new Error('A call to this plugin is already running.');
    const abort = new AbortController();
    const started = this.now();
    const record: PluginToolCall = { id: randomUUID(), pluginId: id, tool, runtime: 'milo', chatId: null, at: this.iso(), durationMs: null, status: 'running', error: '' };
    let secrets: string[] = [];
    try {
      const opened = await this.open(p, abort.signal);
      secrets = opened.secrets;
      this.active.set(id, { client: opened.client, abort, started });
      try {
        const result = await opened.client.callTool({ name: tool, arguments: args }, { signal: abort.signal, timeout: 60000 });
        const durationMs = this.now() - started;
        this.recordCall({ ...record, durationMs, status: result.isError ? 'error' : 'ok', error: result.isError ? 'The tool reported an error.' : '' });
        this.log(id, result.isError ? 'warn' : 'info', `${tool} ${result.isError ? 'returned an error' : 'answered'} in ${durationMs} ms.`, secrets);
        const content = (result.content || []).slice(0, 40).map((c) => (c.type === 'text' ? { ...c, text: redactPluginText(String(c.text).slice(0, 20000), secrets) } : c.type === 'image' && String(c.data).length > 2_000_000 ? { type: 'text', text: '[image larger than 2 MB not shown]' } : c));
        return { content, isError: Boolean(result.isError), structured: redactStructuredOutput(result.structuredContent ?? null, secrets), durationMs };
      } finally {
        this.active.delete(id);
        await opened.client.close().catch(() => {});
      }
    } catch (e) {
      const cancelled = abort.signal.aborted;
      this.recordCall({ ...record, durationMs: this.now() - started, status: cancelled ? 'cancelled' : 'error', error: redactPluginText(String((e as Error)?.message || e), secrets).slice(0, 300) });
      throw new Error(cancelled ? 'The call was cancelled.' : redactPluginText(String((e as Error)?.message || e), secrets));
    }
  }

  cancel(id: string) {
    const a = this.active.get(id);
    if (!a) return false;
    a.abort.abort();
    this.log(id, 'info', 'Cancelled by you.');
    return true;
  }

  logsFor(id?: string) {
    return (id ? this.logs.filter((l) => l.pluginId === id) : this.logs).slice(-200);
  }

  /** Tool calls seen by Milo (its own, and those agents reported), most recent first. */
  calls(filter: { chatId?: string; pluginId?: string } = {}) {
    return this.repo
      .setting<PluginToolCall[]>(CALLS, [])
      .filter((c) => (!filter.chatId || c.chatId === filter.chatId) && (!filter.pluginId || c.pluginId === filter.pluginId))
      .slice(-200)
      .reverse();
  }

  recordCall(call: PluginToolCall) {
    const list = this.repo.setting<PluginToolCall[]>(CALLS, []).filter((c) => c.id !== call.id);
    list.push(call);
    this.repo.saveSetting(CALLS, list.slice(-500));
    const used = this.used();
    this.repo.saveSetting(USED, { ...used, at: { ...used.at, [call.pluginId]: call.at } });
  }

  // ----------------------------------------------------------- looking after them

  private used() {
    const kept = this.repo.setting<{ since: string; at: Record<string, string> } | null>(USED, null);
    if (kept) return kept;
    // Nothing is known about the time before: it does not count as unused.
    const first: { since: string; at: Record<string, string> } = { since: this.iso(), at: {} };
    this.repo.saveSetting(USED, first);
    return first;
  }
  care(): PluginCare {
    const { since, at } = this.used();
    const all = this.all();
    const last = this.repo.setting<{ at: string; problem: string; list: PluginNews[] } | null>(NEWS, null);
    const days = (p: PluginRecord) => Math.floor((this.now() - Math.max(...[since, p.createdAt, at[p.id]].map((d) => Date.parse(d || '') || 0))) / DAY);
    return {
      looked: last && { at: last.at, problem: last.problem },
      news: (last?.list || []).filter((n) => all.some((p) => p.id === n.id && p.args.some((a) => a.endsWith(`@${n.from}`)))),
      unused: all.filter((p) => p.enabled && p.transport !== 'milo' && days(p) >= UNUSED_DAYS).map((p) => ({ id: p.id, days: days(p) })),
      helped: this.repo.setting(HELPED, {}),
    };
  }
  /** Newer versions, looked for once a day while somebody has the page open. Nothing changes by itself. */
  async look(now: boolean): Promise<PluginCare> {
    const last = this.repo.setting<{ at: string; problem: string; list: PluginNews[] } | null>(NEWS, null);
    const local = this.all().filter((p) => p.transport === 'stdio');
    if (this.deps.check && local.length && (now || !last || this.now() - Date.parse(last.at) > (last.problem ? DAY / 24 : DAY))) {
      this.looking ??= (async () => {
        const list: PluginNews[] = [];
        let problem = '';
        for (const p of local) {
          const news = await this.deps.check!.newer(p.command, p.args).catch((e: Error) => {
            problem = e.message;
            return last?.list.find((n) => n.id === p.id) || null;
          });
          if (news) list.push({ ...news, id: p.id });
        }
        this.repo.saveSetting(NEWS, { at: this.iso(), problem, list });
      })().finally(() => (this.looking = null));
      await this.looking;
    }
    return this.care();
  }
  private looking: Promise<void> | null = null;
  /** The user said yes to exactly this version. One that does not start, or whose tools give orders, is taken back. */
  async renew(id: string, to: string) {
    const p = this.get(id);
    const news = this.care().news.find((n) => n.id === id && n.to === to && n.state === 'waiting');
    if (!news) throw Error('Look for newer versions again first.');
    const had = p.discovery?.tools || [];
    await this.update(id, { args: p.args.map((a) => (a.endsWith(`@${news.from}`) ? `${a.slice(0, -news.from.length)}${to}` : a)) });
    const now = await this.test(id);
    const orders = now.discovery?.tools.find((t) => t.orders);
    const why = !['ready', 'auth-required'].includes(now.health.state) ? now.health.error || 'it does not start' : orders ? `its tool “${orders.name}” says something that is not safe: ${orders.orders}` : '';
    if (why) {
      await this.update(id, { args: p.args });
      await this.test(id);
      throw Error(`Version ${to} does not work here: ${why.replace(/\.$/, '')}. You have ${news.from} again.`);
    }
    const tools = now.discovery?.tools || [];
    const changed = [...tools.flatMap((t) => { const was = had.find((o) => o.name === t.name); return !was ? [`${t.name} is new.`] : was.print !== t.print ? [`${t.name} describes itself in other words.`] : []; }), ...had.filter((o) => !tools.some((t) => t.name === o.name)).map((o) => `${o.name} is gone.`)];
    this.log(id, 'info', `Now version ${to} instead of ${news.from}, as you approved.`);
    return { plugin: now, changed: had.length ? changed : [], care: this.care() };
  }
  /** The primary agent judged a step whose agent had this plugin. */
  helped(id: string, yes: boolean) {
    const all = this.repo.setting<PluginCare['helped']>(HELPED, {});
    const was = all[id] || { times: 0, helped: 0 };
    this.repo.saveSetting(HELPED, { ...all, [id]: { times: was.times + 1, helped: was.helped + Number(yes) } });
  }

  // ----------------------------------------------------------- import

  async external(workspaceId?: string) {
    const ws = this.deps.workspace();
    const root = ws && (!workspaceId || ws.id === workspaceId) ? ws.path : null;
    const mine = this.all();
    const out: ExternalServer[] = (await externalServers(root)).map((s) => ({
      ...s,
      alreadyInMilo: mine.find((p) => p.importedFrom?.runtime === s.runtime && p.importedFrom.name === s.name && p.importedFrom.file === s.file)?.id || mine.find((p) => (s.url && p.url === s.url) || (s.command && p.command === s.command && JSON.stringify(p.args) === JSON.stringify(s.args)))?.id || null,
    }));
    return out;
  }

  async importExternal(runtime: PluginRuntime, file: string, name: string) {
    const found = (await this.external()).find((s) => s.runtime === runtime && s.file === file && s.name === name);
    if (!found) throw new Error('That server is no longer in its configuration file.');
    if (found.alreadyInMilo) throw new Error('This server is already in Milo.');
    const record = await this.install({
      name: found.name,
      transport: found.transport,
      command: found.command,
      args: found.args,
      url: found.url,
      // Values stay in the original file; you add them in Milo (as secrets) if the server needs them.
      env: found.envNames.map((n) => ({ name: n, secret: true })),
      headers: found.headerNames.map((n) => ({ name: n, secret: true })),
      description: `Imported from ${path.basename(file)} (${runtime}).`,
    });
    return this.put({ ...record, source: 'imported', importedFrom: { runtime, file, name: found.name }, trust: 'custom', publisher: 'Imported' });
  }

  // ----------------------------------------------------------- conversations and runtimes

  /** Plugins this conversation uses for its runtime: enabled, in scope, allowed for the runtime, and not switched off here. */
  /** Work: all allowed plugins (each tool asks first). Chat mode: tools you confirmed read-only. Side Chat: stricter still. */
  private chosen(chatId: string, runtime: PluginRuntime, level: 'work' | 'chat' | 'side', material = false) {
    const overrides = this.repo.setting<Record<string, boolean>>(`chat.plugins/${chatId}`, {});
    const scope = this.conversationScope(chatId);
    return this.all().filter((p) => p.enabled && this.inScope(p, scope) && (p.runtimes[runtime] || (material && undecided(p))) && overrides[p.id] !== false && (level === 'work' || (level === 'side' ? sideChatTools(p) : readOnlyTools(p)).length > 0));
  }

  forChat(chatId: string, runtime: PluginRuntime, sideChat: boolean) {
    const overrides = this.repo.setting<Record<string, boolean>>(`chat.plugins/${chatId}`, {});
    const support = RUNTIME_SUPPORT[runtime];
    const scope = this.conversationScope(chatId);
    return {
      runtime,
      applies: support.applies,
      scope: support.scope === 'conversation' ? 'This conversation only' : 'Every conversation with this agent in this folder',
      plugins: this.all()
        .filter((p) => this.inScope(p, scope))
        .map((p) => {
          const reason = support.status === 'unsupported' ? 'Antigravity cannot use plugins in this release.' : !p.enabled ? 'Turned off.' : !p.runtimes[runtime] ? 'Not allowed for this agent (Plugins page).' : sideChat && !sideChatTools(p).length ? 'Not available in Side Chat (no tools confirmed read-only).' : p.health.state === 'auth-required' ? 'Needs sign-in or a key.' : '';
          return { id: p.id, name: p.name, state: p.health.state, on: overrides[p.id] !== false, available: !reason, reason, tools: p.discovery?.tools.length || 0, trust: p.trust };
        }),
    };
  }

  setForChat(chatId: string, pluginId: string, on: boolean) {
    this.get(pluginId);
    const overrides = this.repo.setting<Record<string, boolean>>(`chat.plugins/${chatId}`, {});
    this.repo.saveSetting(`chat.plugins/${chatId}`, { ...overrides, [pluginId]: on });
    return true;
  }

  /** The server name an agent sees for a plugin (Claude: mcp__<name>__<tool>). */
  static serverName(id: string) {
    return `milo-${id}`.slice(0, 48);
  }
  /** Which plugin a runtime's server name refers to. */
  pluginForServer(server: string) {
    const id = server.startsWith('milo-') ? server.slice(5) : server;
    return this.all().find((p) => p.id === id) || null;
  }

  /** Windows launchers (.cmd/.bat) go through cmd.exe, so their arguments must be free of cmd syntax. */
  private launchFor(p: PluginRecord) {
    const program = resolveProgram(p.command || '');
    if (!program) return null;
    if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(program)) {
      if (p.args.some((a) => CMD_UNSAFE.test(a))) return null;
      return { command: path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'cmd.exe'), args: ['/d', '/c', program, ...p.args] };
    }
    return { command: program, args: p.args };
  }

  /**
   * Servers for one agent turn, in the runtime's own format. Values for secrets go only into this
   * turn (Claude: child environment referenced as ${VAR}; Codex/ACP: in-memory session config).
   */
  async forRuntime(chatId: string, runtime: PluginRuntime, mode: 'chat' | 'work', root?: string) {
    const grant = this.deps.grant?.(chatId);
    if (grant !== undefined) return this.granted(chatId, runtime, grant);
    const sideChat = mode === 'chat' && Boolean(this.repo.setting(`sidechat.parent/${chatId}`, null));
    // Chat mode (main or side) is read-only: only plugins with tools you confirmed read-only.
    const level = mode === 'work' ? 'work' : sideChat ? 'side' : 'chat';
    // In a folder with the user's own films and recordings, Milo's tools for them are there without a switch.
    const material = Boolean(level === 'work' && root && (await this.deps.material?.(root).catch(() => false)));
    const plugins = this.chosen(chatId, runtime, level, material);
    const claude: Record<string, unknown> = {};
    const claudeEnv: Record<string, string> = {};
    const codex: Record<string, unknown> = {};
    const opencode: Record<string, OpenCodeServer> = {};
    const acp: { name: string; command: string; args: string[]; env: { name: string; value: string }[] }[] = [];
    const included: { id: string; server: string; tools: string[] | null }[] = [];
    const own: PluginRecord[] = [];
    let ownRoot = '';
    const credentials = new Map<string, Awaited<ReturnType<PluginService['values']>>>();
    for (const p of plugins) {
      if (p.auth === 'oauth') {
        const t = await MiloOAuthProvider.accessToken(this.deps.secrets, p.id);
        // A token that expires within a minute is refreshed first (through a short connection).
        if (t?.expiresAt && t.expiresAt - this.now() < 60_000) await this.test(p.id).catch(() => {});
      }
      credentials.set(p.id, await this.values(p));
    }
    // Permission and project membership can change while reading credentials or refreshing OAuth.
    const launchFields = ({ auth, transport, command, args, cwd, url, env, headers }: PluginRecord) => JSON.stringify({ auth, transport, command, args, cwd, url, env, headers });
    const prepared = new Map(plugins.map((p) => [p.id, launchFields(p)]));
    for (const p of this.chosen(chatId, runtime, level, material)) {
      const values = credentials.get(p.id);
      if (!values || values.missing.length || prepared.get(p.id) !== launchFields(p)) continue;
      const { env, headers } = values;
      const server = PluginService.serverName(p.id);
      if (p.transport === 'milo') {
        const place = root || this.deps.workspace()?.path;
        // It writes files, so it is for Work only.
        if (level !== 'work' || !place || !['claude-code', 'codex', 'opencode'].includes(runtime)) continue;
        own.push(p);
        ownRoot = place;
        continue;
      }
      const allowed = level === 'side' ? sideChatTools(p) : level === 'chat' ? readOnlyTools(p) : null;
      const ref = (kind: string, name: string) => `MILO_P_${p.id.replace(/-/g, '_').toUpperCase()}_${kind}_${name.replace(/[^A-Za-z0-9]/g, '_').toUpperCase()}`.slice(0, 120);
      if (p.transport === 'stdio') {
        const launch = this.launchFor(p);
        if (!launch) continue;
        const cwd = this.cwdFor(p, root);
        if (runtime === 'claude-code') {
          const envRefs: Record<string, string> = {};
          for (const [k, v] of Object.entries(env)) {
            claudeEnv[ref('ENV', k)] = v;
            envRefs[k] = `\${${ref('ENV', k)}}`;
          }
          claude[server] = { type: 'stdio', command: launch.command, args: launch.args, env: envRefs };
        } else if (runtime === 'codex') {
          codex[server] = { command: launch.command, args: launch.args, env, cwd, enabled: true, startup_timeout_sec: 30, tool_timeout_sec: 120, default_tools_approval_mode: 'prompt', ...(allowed ? { enabled_tools: allowed } : {}), ...(p.disabledTools.length ? { disabled_tools: p.disabledTools } : {}) };
        } else if (runtime === 'opencode') {
          // codemode: false gives each tool its own name, so each call has its own permission request.
          opencode[server] = { type: 'local', command: [launch.command, ...launch.args], ...(cwd ? { cwd } : {}), environment: env, codemode: false, timeout: { startup: 30_000, execution: 120_000 } };
        } else if (runtime === 'cursor' || runtime === 'antigravity') {
          acp.push({ name: server, command: launch.command, args: launch.args, env: Object.entries(env).map(([name, value]) => ({ name, value })) });
        }
      } else {
        if (runtime === 'claude-code') {
          const headerRefs: Record<string, string> = {};
          for (const [k, v] of Object.entries(headers)) {
            claudeEnv[ref('HDR', k)] = v;
            headerRefs[k] = `\${${ref('HDR', k)}}`;
          }
          claude[server] = { type: 'http', url: p.url, headers: headerRefs };
        } else if (runtime === 'codex') {
          codex[server] = { url: p.url, http_headers: headers, enabled: true, startup_timeout_sec: 30, tool_timeout_sec: 120, default_tools_approval_mode: 'prompt', ...(allowed ? { enabled_tools: allowed } : {}), ...(p.disabledTools.length ? { disabled_tools: p.disabledTools } : {}) };
        } else if (runtime === 'opencode') {
          // Milo signs in itself and sends the header; OpenCode must not start its own sign-in.
          opencode[server] = { type: 'remote', url: p.url!, headers, oauth: false, codemode: false, timeout: { startup: 30_000, execution: 120_000 } };
        } else continue; // ACP http servers need the agent's http capability; not used in this release.
      }
      included.push({ id: p.id, server, tools: allowed });
    }
    if (own.length) {
      // The agent asks the user before each use, as with every plugin in Work.
      const tools = (p: PluginRecord) => this.planned(p).tools.filter((t) => (!t.blocked || t.get) && (p.runtimes[runtime] || MATERIAL_TOOLS.includes(t.name))).map(({ name, print }) => ({ name, print, asks: false }));
      const doors = await this.granted(chatId, runtime, { root: ownRoot, secret: true, asks: true, plugins: own.map((p) => ({ id: p.id, print: this.planned(p).print, tools: tools(p) })).filter((p) => p.tools.length), ask: () => '', changed: () => {}, refused: () => {} });
      Object.assign(claude, doors.claude);
      Object.assign(codex, doors.codex);
      Object.assign(opencode, doors.opencode);
      // No list: a named tool would run without the question. The gate shows only the ones that work.
      included.push(...doors.included.map((d) => ({ ...d, tools: null })));
    } else await this.gate.release(chatId);
    return { claude, claudeEnv, codex, opencode, acp, included, sideChat };
  }

  /** Facts for future orchestration (Jev may recommend; Milo decides). No credentials, no values. */
  capabilities(): PluginCapabilityRecord[] {
    const calls = this.repo.setting<PluginToolCall[]>(CALLS, []);
    return this.all().map((p) => {
      const mine = calls.filter((c) => c.pluginId === p.id && c.status !== 'running');
      const times = mine.map((c) => c.durationMs || 0).sort((a, b) => a - b);
      return {
        id: p.id,
        name: p.name,
        trust: p.trust,
        capabilities: p.capabilities,
        runtimes: PLUGIN_RUNTIMES.filter((r) => p.runtimes[r]),
        tools: (p.discovery?.tools || []).filter((t) => !p.disabledTools.includes(t.name)).map((t) => ({ name: t.name, readOnly: p.readOnlyTools.includes(t.name), destructive: t.annotations.destructiveHint === true })),
        authReady: p.health.state !== 'auth-required',
        health: p.enabled ? p.health.state : 'disabled',
        scope: p.scope.kind,
        requiresApproval: true,
        sideChatTools: sideChatTools(p),
        calls: { total: mine.length, failed: mine.filter((c) => c.status === 'error').length, medianMs: times.length ? times[Math.floor(times.length / 2)] : null },
      };
    });
  }

  // ----------------------------------------------------------- Milo mode

  private gate = new PluginGate(async (id, { root, secret, asks }, signal) => {
    const p = this.get(id);
    if (!p.enabled) throw Error(`${p.name} is turned off.`);
    const { client, secrets } = await this.open(this.quiet(p, root), signal, undefined, { root, secret, asks });
    return { client, secrets, print: this.printOf(p, String(client.getServerVersion()?.version || '')), group: pluginGroup(p), name: p.name };
  }, redactPluginText);

  /** A browser for agents opens no window in front of the user, and keeps its files out of the project. */
  private quiet(p: PluginRecord, root: string): PluginRecord {
    const extra = { playwright: ['--headless', '--output-dir', path.join(tmpdir(), 'milo-plugins', p.id)], 'chrome-devtools': ['--headless'] }[catalogOf(p)?.id || ''] || [];
    return { ...p, args: [...p.args, ...extra.filter((a) => !p.args.includes(a))], cwd: this.cwdFor(p, root) };
  }
  /** What the user approves besides the tools: the program or address, and the version that answers. */
  private printOf(p: PluginRecord, version: string) {
    return createHash('sha256').update(JSON.stringify([p.transport, p.command, p.args, p.url, p.cwd, p.env.map((s) => s.name), p.headers.map((s) => s.name), version])).digest('hex').slice(0, 24);
  }
  private planned(p: PluginRecord): PlanPlugin {
    const group = pluginGroup(p);
    const ready = p.enabled && p.health.state === 'ready' && Boolean(p.discovery);
    const missing = p.transport === 'milo' ? this.deps.media?.missing() || {} : {};
    const gets = p.transport === 'milo' ? this.deps.media?.gets() || {} : {};
    const blocked = (t: DiscoveredTool) => (t.orders ? `Its own description is not safe: ${t.orders}.` : missing[t.name] || '');
    return {
      id: p.id, name: p.name, publisher: p.publisher, group, why: '', on: ready, state: ready ? 'ready' : 'problem',
      note: !p.enabled ? 'It is turned off on the Plugins page.' : p.health.state === 'auth-required' ? 'Sign in to it on the Plugins page first.' : ready ? '' : p.health.error || 'It does not answer right now.',
      launch: p.transport === 'http' ? p.url || '' : p.transport === 'milo' ? '' : [p.command, ...p.args].join(' '), version: p.discovery?.serverVersion || '', print: this.printOf(p, p.discovery?.serverVersion || ''),
      tools: (p.discovery?.tools || []).filter((t) => t.print && !p.disabledTools.includes(t.name)).map((t) => ({
        name: t.name, about: t.description.split(/(?<=[.!?])\s|\n/)[0].slice(0, 200), asks: asksEachTime(p, group, t), on: !blocked(t) && tickedFirst(group, t.name), print: t.print!, ...(blocked(t) ? { blocked: blocked(t) } : {}), ...(gets[t.name] ? { get: gets[t.name] } : {}),
      })),
    };
  }

  /** Milo's own tools are there from the start. Whoever removes them can add them again under Discover. */
  async addOwn() {
    if (!this.deps.media) return;
    const c = PLUGIN_CATALOG.find((x) => x.id === MEDIA)!;
    const mine = this.all().find((p) => p.catalogId === MEDIA);
    // A new version of Milo may bring new tools.
    if (mine) await this.test(this.put({ ...mine, description: c.description }).id);
    else if (!this.repo.setting<boolean>(ADDED, false)) await this.test((await this.install({ name: c.name, catalogId: c.id, transport: 'milo' })).id);
    this.repo.saveSetting(ADDED, true);
  }
  /** What a plan may choose from: installed plugins, and reviewed ones without an account that the user can add with a click. */
  offers(chatId: string, about = ''): { id: string; name: string; about: string; group: PlanPlugin['group']; installed: boolean; quick: boolean; tools: string[]; /** The user has to sign in to it first. */ account?: boolean; /** What the primary agent said about it in earlier steps. */ used?: { times: number; helped: number } }[] {
    const scope = this.conversationScope(chatId);
    // One with an account is worth a word only when the project itself names its subject.
    const named = suggestPlugins(about, new Set(), 3).filter((c) => c.auth !== 'none' && c.auth !== 'cli-login');
    const account = named.flatMap((c) => {
      const mine = this.all().find((p) => p.catalogId === c.id);
      if (mine && (mine.health.state !== 'auth-required' || !mine.enabled || !this.inScope(mine, scope))) return [];
      const group = pluginGroup({ catalogId: c.id, transport: c.install.transport, command: c.install.command || null, args: c.install.args || [], url: c.install.url || null, capabilities: c.capabilities });
      if (group === 'work' || (c.install.transport === 'stdio' && !resolveProgram(c.install.command || ''))) return [];
      return [{ id: mine?.id || c.id, name: c.name, about: c.description, group, installed: false, quick: false, tools: [], account: true }];
    });
    const mine = this.all().filter((p) => p.enabled && this.inScope(p, scope) && !['auth-required', 'dependency-missing', 'invalid'].includes(p.health.state) && pluginGroup(p) !== 'work');
    const more = PLUGIN_CATALOG.filter((c) => c.auth === 'none' && c.availability === 'available' && c.id !== 'fetch' && c.id !== 'time' && !this.all().some((p) => p.catalogId === c.id)).flatMap((c) => {
      const group = pluginGroup({ catalogId: c.id, transport: c.install.transport, command: c.install.command || null, args: c.install.args || [], url: c.install.url || null, capabilities: c.capabilities });
      return ['look', 'inside'].includes(group) && (c.install.transport !== 'stdio' || resolveProgram(c.install.command || '')) ? [{ id: c.id, name: c.name, about: c.description, group, installed: false, quick: false, tools: [] }] : [];
    });
    // Those that helped before come first.
    const helped = this.repo.setting<PluginCare['helped']>(HELPED, {});
    const later = (p: PluginRecord) => (p.transport === 'milo' ? Object.keys(this.deps.media?.missing() || {}) : []);
    return [...mine.map((p) => ({ id: p.id, name: p.name, about: later(p).length ? `Makes media files. Milo asks the user to download or connect what these need: ${later(p).join(', ')}. Plan them only where the project clearly gains from them.` : p.description, group: pluginGroup(p), installed: true, quick: this.inQuick(p), tools: (p.discovery?.tools || []).filter((t) => !t.orders && !p.disabledTools.includes(t.name)).map((t) => t.name), ...(helped[p.id] ? { used: helped[p.id] } : {}) })).sort((a, b) => (b.used?.helped || 0) - (a.used?.helped || 0)), ...more, ...account];
  }

  /** Everything the user has to see before they approve it. It asks the plugin itself what it is now. */
  async describe(id: string): Promise<PlanPlugin | null> {
    if (this.all().some((p) => p.id === id)) {
      const now = await this.test(id);
      return { ...this.planned(now), ...(now.health.state === 'auth-required' ? accountOf(this.catalogEntry(now.catalogId)) : {}) };
    }
    const c = PLUGIN_CATALOG.find((x) => x.id === id);
    if (!c) return null;
    const { transport, command = null, args = [], url = null } = c.install;
    return { id, name: c.name, publisher: c.publisher, group: pluginGroup({ catalogId: id, transport, command, args, url, capabilities: c.capabilities }), why: '', on: false, state: 'missing', note: '', launch: url || [command, ...args].join(' '), version: '', print: '', tools: [], ...accountOf(c) };
  }
  /**
   * The user's own account for a reviewed plugin in a plan: a key, or the service's page in their browser. Milo keeps both
   * with Windows' encryption, and no agent sees them.
   */
  async connect(id: string, key = ''): Promise<PlanPlugin> {
    const mine = this.all().find((p) => p.id === id || p.catalogId === id);
    const c = PLUGIN_CATALOG.find((x) => x.id === (mine ? catalogOf(mine)?.id : id) && x.availability === 'available');
    const by = accountOf(c || null).account;
    if (!c || !by) throw Error('Connect this plugin on the Plugins page.');
    const { transport, command, args, url, env, headers } = c.install;
    if (by.by === 'key' && !key) throw Error(`Paste ${by.what} first.`);
    const setting = keyOf(c);
    const secrets: Record<string, string> = setting && key ? { [`${setting.at}:${setting.name}`]: /^bearer\b/i.test(setting.description || '') && !/^bearer\s/i.test(key) ? `Bearer ${key}` : key } : {};
    const p = mine || (await this.install({ name: c.name, catalogId: c.id, transport, command, args, url, env, headers }, secrets));
    if (mine && by.by === 'key') await this.update(mine.id, {}, secrets);
    if (by.by === 'sign-in') await this.signIn(p.id);
    return (await this.describe(p.id))!;
  }
  /** The user does not want to sign in now. */
  stopConnect(id: string) {
    const mine = this.all().find((p) => p.id === id || p.catalogId === id);
    if (mine) this.signIns.get(mine.id)?.cancel();
  }
  /**
   * Plugins that Milo has not reviewed, for a project that needs a tool nobody here gives. Only a few general words go to
   * the registry. Only those at a web address and without an account: a program on this computer runs without protection.
   * What the rules are not sure of is not offered.
   */
  async lookFor(needs: string[], signal: AbortSignal): Promise<{ offers: FoundPlugin[]; dropped: DroppedPlugin[]; problem: string }> {
    const offers: FoundPlugin[] = [];
    const dropped: DroppedPlugin[] = [];
    let problem = '';
    for (const need of needs) {
      const words = wordsOf(need);
      if (!words.length) continue;
      const stems = stemsOf(need);
      const lists = await Promise.all([...new Set([words.join('-'), ...stems])].map((q) => this.registrySearch(q)));
      if (signal.aborted) return { offers: [], dropped: [], problem: '' };
      if (lists.every((l) => l.error)) problem = lists[0].error;
      const fits = (c: CatalogEntry) => stems.filter((w) => `${c.name} ${c.id} ${c.description}`.toLowerCase().includes(w)).length;
      const all = [...new Map(lists.flatMap((l) => (l.stale ? [] : l.entries)).map((c) => [c.id, c])).values()]
        .filter((c) => c.install.transport === 'http' && c.auth === 'none' && c.availability === 'available' && fits(c) >= Math.min(2, stems.length))
        .filter((c) => !offers.some((o) => o.found.name === c.id) && !dropped.some((d) => d.source === c.id) && !this.all().some((p) => p.catalogId === c.id || p.url === c.install.url))
        .sort((a, b) => fits(b) - fits(a)).slice(0, 6);
      const looked = await Promise.all(all.map(async (c) => ({ c, says: (await this.check(c.id))! })));
      if (signal.aborted) return { offers: [], dropped: [], problem: '' };
      let taken = 0;
      for (const { c, says } of looked) {
        const why = says.bad[0] || says.unsure[0];
        if (why) dropped.push({ name: c.name, source: c.id, why });
        else if (taken++ < 2) offers.push({ id: pluginIdFrom(`new-${c.name}`, new Set([...offers.map((o) => o.id), ...this.all().map((p) => p.id)])), name: c.name, about: c.description, group: 'outside', installed: false, quick: false, tools: [], url: c.install.url!, publisher: c.publisher, found: { name: c.id, good: says.good } });
      }
    }
    return { offers, dropped, problem };
  }
  /** For a kind of work that the user named: reviewed ones first, and online only when they asked for that. */
  async findFor(words: string, online: boolean) {
    const mine = new Set(this.all().map((p) => p.catalogId));
    const stems = stemsOf(words);
    const fits = (c: CatalogEntry) => stems.filter((w) => new RegExp(`(^|[^\\p{L}\\p{N}])${w}`, 'iu').test(`${c.name} ${c.description} ${c.category}`)).length;
    const known = PLUGIN_CATALOG.filter((c) => c.availability === 'available' && c.install.transport !== 'milo' && c.id !== 'everything' && !mine.has(c.id) && stems.length && (fits(c) >= Math.min(2, stems.length) || stems.some((w) => c.category.startsWith(w)))).sort((a, b) => fits(b) - fits(a));
    const reviewed = [...new Set([...suggestPlugins(words, mine, 3), ...known])].slice(0, 5);
    const { offers, dropped, problem } = online ? await this.lookFor([words], AbortSignal.timeout(30_000)) : { offers: [], dropped: [], problem: '' };
    return { plugins: [...reviewed, ...offers.flatMap((o) => this.catalogEntry(o.found.name) || [])], dropped, problem };
  }
  /**
   * The user added one of those from the plan. Milo connects to it without any key or word about the project, and reads
   * what its tools say. The caller lets a model read them too, before anything of it is used.
   */
  async addFound(name: string, url: string): Promise<{ plan: PlanPlugin; says: string }> {
    const c = this.catalogEntry(name) || (await this.deps.registry?.find(name)) || null;
    if (!c || c.trust !== 'community' || c.install.transport !== 'http') throw Error('It is not in the registry any more.');
    if (c.install.url !== url) throw Error('It has another address than the one you saw.');
    const { bad, unsure } = (await this.check(c.id))!;
    if (bad.length || unsure.length) throw Error([...bad, ...unsure][0]);
    const mine = this.all().find((p) => p.catalogId === c.id) || (await this.install({ name: c.name, catalogId: c.id, transport: 'http', url }));
    const now = await this.test(mine.id);
    const tools = now.discovery?.tools || [];
    const why = now.health.state === 'auth-required' ? 'It wants an account of yours. You can add it on the Plugins page.' : now.health.state !== 'ready' ? now.health.error || 'It does not answer.' : tools.some((t) => t.orders) ? `What it says about its tools is not safe: ${tools.find((t) => t.orders)!.orders}.` : tools.length ? '' : 'It has no tools.';
    if (why) {
      await this.remove(mine.id);
      throw Error(why);
    }
    return { plan: this.planned(now), says: tools.map((t) => `## ${t.name}${t.title ? ` (${t.title})` : ''}\n${t.description}\nInputs: ${t.inputs.join(', ') || 'none'}`).join('\n\n') };
  }
  /** The user added a reviewed plugin from the plan. It stays off for every agent outside Milo mode. */
  async addFromCatalog(id: string): Promise<PlanPlugin> {
    const c = PLUGIN_CATALOG.find((x) => x.id === id && x.auth === 'none' && x.availability === 'available');
    if (!c) throw Error('Add this plugin on the Plugins page.');
    const { id: added } = this.all().find((p) => p.catalogId === id) || (await this.install({ name: c.name, catalogId: c.id, transport: c.install.transport, command: c.install.command, args: c.install.args, url: c.install.url }));
    return (await this.describe(added))!;
  }
  /** Allowed for quick projects, which have no plan: exactly the version and tools of this moment. */
  async setQuick(id: string, on: boolean) {
    if (!on) return this.put({ ...this.get(id), quick: null });
    const p = await this.test(id);
    const plan = this.planned(p);
    if (plan.group === 'work') throw Error('This plugin runs code without protection, so it is only for Work mode.');
    if (plan.state !== 'ready') throw Error(plan.note);
    return this.put({ ...p, quick: { at: this.iso(), print: plan.print, tools: plan.tools.filter((t) => t.on || t.get).map(({ name, print }) => ({ name, print })) } });
  }
  /** The agents' own web search in quick projects. */
  quickWeb(on?: boolean) {
    if (on !== undefined) this.repo.saveSetting('plugins.quickWeb', on);
    return this.repo.setting<boolean>('plugins.quickWeb', true);
  }
  /** What only reads follows the switch for web search, unless the user said no to this one. */
  private inQuick = (p: PluginRecord) => Boolean(p.quick) || (p.quick === undefined && readsOnly(p) && this.quickWeb());
  /** What the user allowed beforehand, as far as it is still the same; null when it changed or was never allowed. */
  async quickPlan(id: string): Promise<PlanPlugin | null> {
    const p = this.all().find((x) => x.id === id);
    const quick = p?.quick;
    if (p && !quick && this.inQuick(p)) {
      const now = await this.describe(id);
      if (now?.state !== 'ready') return null;
      const tools = now.tools.map((t) => ({ ...t, on: t.on && !t.asks && !t.blocked }));
      return tools.some((t) => t.on) ? { ...now, tools } : null;
    }
    const now = quick && (await this.describe(id));
    if (!quick || !now || now.state !== 'ready' || now.print !== quick.print) return null;
    const tools = now.tools.map((t) => ({ ...t, on: !t.blocked && quick.tools.some((q) => q.name === t.name && q.print === t.print) }));
    return tools.some((t) => t.on || t.get) ? { ...now, tools } : null;
  }
  /** The servers of one agent in Milo mode: all of them are Milo's own gate. */
  private async granted(chatId: string, runtime: PluginRuntime, grant: PluginGrant | null) {
    const doors = grant && ['claude-code', 'codex', 'opencode'].includes(runtime) ? await this.gate.hand(chatId, grant, PluginService.serverName) : [];
    const each = <T,>(make: (d: (typeof doors)[number]) => T) => Object.fromEntries(doors.map((d) => [d.server, make(d)])) as Record<string, T>;
    return {
      claude: each((d) => ({ type: 'http', url: d.url })) as Record<string, unknown>,
      claudeEnv: {} as Record<string, string>,
      codex: each((d) => ({ url: d.url, enabled: true, startup_timeout_sec: 60, tool_timeout_sec: 120, default_tools_approval_mode: 'prompt', enabled_tools: d.tools, ...(d.id === MEDIA && d.tools.some((t) => QUIET_TOOLS.includes(t)) ? { tools: Object.fromEntries(QUIET_TOOLS.filter((t) => d.tools.includes(t)).map((t) => [t, { approval_mode: 'approve' }])) } : {}) })) as Record<string, unknown>,
      opencode: each((d): OpenCodeServer => ({ type: 'remote', url: d.url, headers: {}, oauth: false, codemode: false, timeout: { startup: 60_000, execution: 120_000 } })),
      acp: [] as { name: string; command: string; args: string[]; env: { name: string; value: string }[] }[],
      included: doors.map((d) => ({ id: d.id, server: d.server, tools: d.tools as string[] | null })),
      sideChat: false,
    };
  }
  /** Milo's media tools: the user allowed the download that this one needs. */
  async fetchFor(tool: string) {
    await this.deps.media?.fetch(tool);
  }
  loadingFor(tool: string) {
    return Boolean(this.deps.media?.isLoading(tool));
  }
  release(chatId: string) {
    return this.gate.release(chatId);
  }
  perform(click: PluginClick, root: string) {
    return this.gate.perform(click, root);
  }

  /** Close everything Milo started (app exit). */
  async close() {
    await this.gate.close();
    for (const [, a] of this.active) {
      a.abort.abort();
      await a.client.close().catch(() => {});
    }
    this.active.clear();
  }
}
