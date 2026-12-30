/**
 * Plugins (v0.10.5): one registry of tools for every coding agent Milo runs. MCP servers are the
 * common mechanism; Milo hands them to each runtime through that runtime's own documented per-session
 * interface (Claude Code `--mcp-config`, Codex thread `config.mcp_servers`, ACP `mcpServers`), so you
 * install a server once and choose which agents may use it. Nothing is written into the runtimes'
 * own configuration files unless you export it explicitly.
 */
import type { CodingRuntime } from './antigravity';

export type PluginRuntime = CodingRuntime;
export const PLUGIN_RUNTIMES: PluginRuntime[] = ['claude-code', 'codex', 'cursor', 'opencode', 'antigravity'];
export const pluginRuntimeLabel: Record<PluginRuntime, string> = { 'claude-code': 'Claude Code', codex: 'Codex', cursor: 'Cursor', opencode: 'OpenCode', antigravity: 'Antigravity' };

/** milo: a tool of Milo's own. It runs inside Milo, and agents reach it through Milo's gate. */
export type PluginTransport = 'stdio' | 'http' | 'milo';
/** Whether an agent that knows these can reach it. The gate speaks http. */
export const reaches = (known: PluginTransport[], transport: PluginTransport) => known.includes(transport === 'milo' ? 'http' : transport);
export type PluginTrust = 'official' | 'reference' | 'third-party' | 'community' | 'custom';
export type PluginKind = 'mcp-server' | 'native-plugin' | 'skill' | 'connector';

/** What a plugin can reach, declared by its catalog entry or by you; shown, and used to gate Side Chat and Jev. */
export type PluginCapability =
  | 'read-files'
  | 'modify-files'
  | 'execute-commands'
  | 'network'
  | 'read-repositories'
  | 'modify-repositories'
  | 'read-databases'
  | 'modify-databases'
  | 'send-messages'
  | 'browser'
  | 'deploy'
  | 'documentation'
  | 'design';
export const capabilityLabel: Record<PluginCapability, string> = {
  'read-files': 'Read files',
  'modify-files': 'Modify files',
  'execute-commands': 'Execute commands',
  network: 'Access the network',
  'read-repositories': 'Read repositories',
  'modify-repositories': 'Modify repositories',
  'read-databases': 'Read databases',
  'modify-databases': 'Modify databases',
  'send-messages': 'Send messages',
  browser: 'Control a browser',
  deploy: 'Deploy applications',
  documentation: 'Look up documentation',
  design: 'Read designs',
};
/** Capabilities that change something outside the conversation; never in Side Chat, always approved. */
export const WRITE_CAPABILITIES = new Set<PluginCapability>(['modify-files', 'execute-commands', 'modify-repositories', 'modify-databases', 'send-messages', 'browser', 'deploy']);

export type PluginState =
  | 'installed'
  | 'auth-required'
  | 'connecting'
  | 'ready'
  | 'dependency-missing'
  | 'invalid'
  | 'unsupported'
  | 'restart-required'
  | 'failed'
  | 'disconnected'
  | 'disabled';
export const stateLabel: Record<PluginState, string> = {
  installed: 'Installed',
  'auth-required': 'Authentication required',
  connecting: 'Connecting',
  ready: 'Ready',
  'dependency-missing': 'Dependency missing',
  invalid: 'Configuration invalid',
  unsupported: 'Runtime unsupported',
  'restart-required': 'Restart required',
  failed: 'Connection failed',
  disconnected: 'Disconnected',
  disabled: 'Disabled',
};

/** An environment variable or HTTP header a server needs. Secret values live in Windows DPAPI storage, never here. */
export type PluginSetting = { name: string; secret: boolean; value?: string; set?: boolean; description?: string; required?: boolean };

export type DiscoveredTool = {
  name: string;
  title?: string;
  description: string;
  /** Annotations as the server declared them: hints only, never trusted for permissions. */
  annotations: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean };
  inputs: string[];
  /** Changes with everything an agent reads of this tool. */
  print?: string;
  /** Its own words try to steer agents. */
  orders?: string;
};
/** One package of a list, such as Anthropic's official one. */
export type PackageChoice = { name: string; about: string; kind: string; maker: string; link: string };
/** What is in a package for coding agents, taken apart. Nothing of it is installed. */
export type PackageView = {
  name: string; about: string; version: string; source: string; link: string;
  /** Each one passes all checks for skills before the user reads and keeps it. */
  guides: import('./skills').Skill[];
  connections: { id: string; name: string; launch: string; /** It is a plugin that Milo has reviewed. */ reviewed: boolean; entry: import('./pluginCatalog').CatalogEntry }[];
  left: { what: string; why: string }[];
  note: string;
};
/** A newer version of a plugin that runs on this computer. The one the user has stays until they say yes. */
export type PluginNews = {
  id: string; from: string; to: string;
  /** Waiting for the user's yes; too new to be trusted yet; or not one that Milo would take. */
  state: 'waiting' | 'young' | 'refused';
  why: string;
};
/** Looking after the plugins that are here. */
export type PluginCare = {
  looked: { at: string; problem: string } | null;
  news: PluginNews[];
  /** On, and not used by any agent for a long time. */
  unused: { id: string; days: number }[];
  /** Steps in Milo mode that had it, and those of them in which the primary agent saw that it helped. */
  helped: Record<string, { times: number; helped: number }>;
};
/** What Milo's fixed rules found about a plugin that it has not reviewed. `bad` is never added; `unsure` is for the user to weigh. */
export type PluginFindings = { bad: string[]; unsure: string[]; good: string[] };
export type PluginDiscovery = {
  at: string;
  serverName: string;
  serverVersion: string;
  protocolVersion: string;
  capabilities: string[];
  instructions: string;
  tools: DiscoveredTool[];
  resources: { uri: string; name: string }[];
  prompts: { name: string; title?: string }[];
  /** Milliseconds from start to a listed catalog (connect + initialize + list). */
  latencyMs: number;
};
export type PluginHealth = { state: PluginState; at: string | null; error: string; attempts: number };

export type PluginScope = { kind: 'global' } | { kind: 'project'; workspaceId: string; name: string };

export type PluginRecord = {
  id: string;
  name: string;
  kind: PluginKind;
  catalogId: string | null;
  publisher: string;
  trust: PluginTrust;
  description: string;
  homepage: string | null;
  source: 'catalog' | 'custom' | 'imported';
  /** Where an imported entry came from (the runtime's own config file), kept for your reference. */
  importedFrom: { runtime: PluginRuntime; file: string; name: string } | null;
  transport: PluginTransport;
  /** How it authenticates: nothing, headers/variables you set, or OAuth sign-in (remote servers). */
  auth: 'none' | 'headers' | 'oauth';
  /** OAuth sign-in facts (never the token), filled when listed. */
  oauth?: { signedIn: boolean; expiresAt: string | null; refreshable: boolean };
  command: string | null;
  args: string[];
  cwd: string | null;
  url: string | null;
  env: PluginSetting[];
  headers: PluginSetting[];
  scope: PluginScope;
  /** Which agents may use it (only runtimes whose integration Milo supports can be on). */
  runtimes: Partial<Record<PluginRuntime, boolean>>;
  /** Available in Side Chat (read-only tools only, and only if its capabilities allow). */
  sideChat: boolean;
  capabilities: PluginCapability[];
  /** Tools you switched off; they are never offered to an agent. */
  disabledTools: string[];
  /** Tools you confirmed as read-only (Side Chat may use only these). */
  readOnlyTools: string[];
  enabled: boolean;
  /** Allowed for Milo mode projects without a plan, exactly as it was then. */
  quick?: import('./miloPlugins').QuickPlugin | null;
  version: string | null;
  discovery: PluginDiscovery | null;
  health: PluginHealth;
  createdAt: string;
  updatedAt: string;
};

/** Per-runtime integration facts (from each runtime's official documentation, Nov 2026) and what Milo does with them. */
export type RuntimeSupport = {
  runtime: PluginRuntime;
  /** How Milo hands servers to it. */
  mechanism: string;
  transports: PluginTransport[];
  status: 'supported' | 'experimental' | 'unsupported';
  /** When a change takes effect. */
  applies: string;
  /** Narrowest scope Milo can enforce. */
  scope: 'conversation' | 'workspace';
  permissions: string;
  nativeConfig: string;
  extensions: string;
};
export const RUNTIME_SUPPORT: Record<PluginRuntime, RuntimeSupport> = {
  'claude-code': {
    runtime: 'claude-code',
    mechanism: 'A per-turn --mcp-config with --strict-mcp-config (only Milo\'s list loads)',
    transports: ['stdio', 'http'],
    status: 'supported',
    applies: 'Next message (each turn starts Claude Code with the current list)',
    scope: 'conversation',
    permissions: 'Every MCP tool call goes through Milo\'s approval tool; Side Chat allows only tools you confirmed as read-only',
    nativeConfig: '.mcp.json (project), ~/.claude.json (user/local); Milo starts Claude Code with no setting sources',
    extensions: 'Plugins (.claude-plugin), skills (SKILL.md), marketplaces: not loaded in Milo sessions (no setting sources)',
  },
  codex: {
    runtime: 'codex',
    mechanism: 'Thread config mcp_servers.<id> on thread/start and thread/resume (your own Codex servers stay off)',
    transports: ['stdio', 'http'],
    status: 'supported',
    applies: 'Next thread start or resume (Milo resumes the thread with the new list)',
    scope: 'conversation',
    permissions: 'default_tools_approval_mode = prompt: Codex asks before each tool (an MCP elicitation, shown as a Milo approval; verified live with Codex on 2026-11-28); Chat mode and Side Chat get enabled_tools = confirmed read-only tools',
    nativeConfig: '~/.codex/config.toml [mcp_servers.*] and .codex/config.toml (trusted projects)',
    extensions: 'Plugins and skills: not exposed by Milo (connectors and plugins stay off)',
  },
  cursor: {
    runtime: 'cursor',
    mechanism: 'ACP session/new and session/load mcpServers',
    transports: ['stdio'],
    status: 'supported',
    applies: 'Next session load. Cursor calls plugin tools in Work (Agent) mode only; its read-only Ask mode does not use MCP tools (verified live on 2026-11-28)',
    scope: 'conversation',
    permissions: 'Cursor asks through ACP before each plugin tool, shown as a Milo approval; Side Chat declines every request',
    nativeConfig: '~/.cursor/mcp.json and .cursor/mcp.json',
    extensions: 'Cursor Marketplace plugins: not managed by Milo',
  },
  opencode: {
    runtime: 'opencode',
    mechanism: 'OpenCode\'s server API (mcp.add, mcp.remove, mcp.list) on the OpenCode server Milo starts; nothing is written to your OpenCode configuration',
    transports: ['stdio', 'http'],
    status: 'supported',
    applies: 'Next message (Milo adds the servers to its own OpenCode before sending)',
    scope: 'conversation',
    permissions: 'A per-conversation rule makes OpenCode ask before every plugin tool, shown as a Milo approval; a tool without a rule is not offered at all (checked with OpenCode 2.0.32 on 2026-12-23). Chat mode gets confirmed read-only tools only',
    nativeConfig: 'opencode.json(c): mcp.servers (global ~/.config/opencode, project)',
    extensions: 'plugins and skills in opencode.json; not managed by Milo',
  },
  antigravity: {
    runtime: 'antigravity',
    mechanism: 'ACP session/new mcpServers',
    transports: ['stdio'],
    status: 'unsupported',
    applies: 'Blocked: coding with Antigravity stays off in Milo until its workspace and tool restrictions are verified for the installed version, so plugins cannot run there either.',
    scope: 'conversation',
    permissions: 'Antigravity policies; Milo would decline in Side Chat',
    nativeConfig: '~/.gemini/config/mcp_config.json and <workspace>/.agents/mcp_config.json',
    extensions: 'Plugins with mcp_config.json; not managed by Milo',
  },
};

export const PLUGIN_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const SETTING_NAME = /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/;
/** Programs Milo may start for a local server without a full path (looked up on PATH). */
export const KNOWN_LAUNCHERS = new Set(['npx', 'npx.cmd', 'node', 'uvx', 'uv', 'python', 'python3', 'docker', 'deno', 'bunx', 'pnpm', 'dotnet']);

export type PluginDraft = {
  name: string;
  transport: PluginTransport;
  command?: string | null;
  args?: string[];
  cwd?: string | null;
  url?: string | null;
  env?: { name: string; secret: boolean; value?: string }[];
  headers?: { name: string; secret: boolean; value?: string }[];
  scope?: PluginScope;
  runtimes?: Partial<Record<PluginRuntime, boolean>>;
  capabilities?: PluginCapability[];
  catalogId?: string | null;
  description?: string;
};

/** Validation that names every problem (shown before anything is saved or started). */
export function validateDraft(d: PluginDraft): string[] {
  const problems: string[] = [];
  if (!d.name || d.name.trim().length < 2 || d.name.length > 60) problems.push('Give it a name (2–60 characters).');
  if (d.transport === 'stdio') {
    const cmd = (d.command || '').trim();
    if (!cmd) problems.push('A local server needs the program to start.');
    else if (/[|&;<>`$\r\n]/.test(cmd)) problems.push('The program must be a single executable, not a shell command line.');
    else if (!/^[A-Za-z]:\\/.test(cmd) && !KNOWN_LAUNCHERS.has(cmd.toLowerCase()) && !/^[A-Za-z0-9._-]+$/.test(cmd)) problems.push('Use a full path to the program, or a launcher such as npx, node, uvx or docker.');
    if ((d.args || []).some((a) => a.length > 1000 || /[\r\n\0]/.test(a))) problems.push('An argument is too long or contains a line break.');
    if ((d.args || []).length > 40) problems.push('At most 40 arguments.');
  } else if (d.transport === 'http') {
    try {
      const u = new URL(d.url || '');
      if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname))) problems.push('A remote server must use https (plain http only on this computer).');
      if (u.username || u.password) problems.push('Do not put credentials in the address; add them as a header.');
    } catch {
      problems.push('Enter the server\'s full https address.');
    }
  }
  for (const s of [...(d.env || []), ...(d.headers || [])]) {
    if (!SETTING_NAME.test(s.name)) problems.push(`“${s.name}” is not a valid variable or header name.`);
    if (s.value && s.value.length > 4096) problems.push(`The value of ${s.name} is too long.`);
  }
  const names = [...(d.env || []), ...(d.headers || [])].map((s) => s.name.toLowerCase());
  if (new Set(names).size !== names.length) problems.push('A setting name is listed twice.');
  return problems;
}

/** A runtime-safe id from a name (letters, digits and dashes). */
export function pluginIdFrom(name: string, taken: Set<string>) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'server';
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
  return id;
}

/** Whether Milo treats a discovered tool as read-only for Side Chat: you confirmed it, and nothing contradicts it. */
export function readOnlyTools(p: PluginRecord) {
  const known = new Map((p.discovery?.tools || []).map((t) => [t.name, t]));
  return p.readOnlyTools.filter((name) => !p.disabledTools.includes(name) && known.has(name) && known.get(name)?.annotations.destructiveHint !== true);
}

/** Side Chat is stricter: only plugins you allowed there, never one that can change or drive anything. */
export function sideChatTools(p: PluginRecord) {
  if (!p.sideChat || p.capabilities.some((c) => WRITE_CAPABILITIES.has(c))) return [];
  return readOnlyTools(p);
}

/** The view of one plugin a future Jev evaluation may use: facts only, never credentials. */
export type PluginCapabilityRecord = {
  id: string;
  name: string;
  trust: PluginTrust;
  capabilities: PluginCapability[];
  runtimes: PluginRuntime[];
  tools: { name: string; readOnly: boolean; destructive: boolean }[];
  authReady: boolean;
  health: PluginState;
  scope: 'global' | 'project';
  requiresApproval: boolean;
  sideChatTools: string[];
  calls: { total: number; failed: number; medianMs: number | null };
};

export type PluginToolCall = {
  id: string;
  pluginId: string;
  tool: string;
  runtime: PluginRuntime | 'milo';
  chatId: string | null;
  at: string;
  durationMs: number | null;
  status: 'ok' | 'error' | 'cancelled' | 'denied' | 'running';
  error: string;
};

export type ExternalServer = {
  runtime: PluginRuntime;
  file: string;
  scope: 'global' | 'project';
  name: string;
  transport: PluginTransport;
  command: string | null;
  args: string[];
  url: string | null;
  /** Names only: values in the original file are never copied into Milo. */
  envNames: string[];
  headerNames: string[];
  disabled: boolean;
  alreadyInMilo: string | null;
};

export type PluginDependency = {
  id: 'node' | 'uv' | 'python' | 'docker' | 'git' | 'ffmpeg';
  label: string;
  /** Launchers it provides. */
  provides: string[];
  found: boolean;
  version: string | null;
  /** The official download page. */
  url: string;
  /** A winget command Milo can run for you (after you confirm), when there is one that needs no administrator rights. */
  winget: string | null;
};

/** Which dependency a launcher needs. */
export function dependencyFor(command: string | null | undefined): PluginDependency['id'] | null {
  const c = (command || '').toLowerCase().replace(/\.(exe|cmd)$/, '');
  if (c === 'npx' || c === 'node' || c === 'npm' || c === 'pnpm') return 'node';
  if (c === 'uvx' || c === 'uv') return 'uv';
  if (c === 'python' || c === 'py' || c === 'python3') return 'python';
  if (c === 'docker') return 'docker';
  if (c === 'git') return 'git';
  return null;
}

export type PluginLogLine = { at: string; pluginId: string; level: 'info' | 'warn' | 'error'; text: string };

export interface PluginOperations {
  'plugins.list': { input: { workspaceId?: string } | undefined; output: { plugins: PluginRecord[]; support: RuntimeSupport[] } };
  'plugins.catalog': { input: undefined; output: import('./pluginCatalog').CatalogEntry[] };
  /** What would be saved and started (shown before you confirm). */
  'plugins.preview': { input: { draft: PluginDraft }; output: { problems: string[]; launch: string; warnings: string[] } };
  'plugins.install': { input: { draft: PluginDraft; secrets?: Record<string, string> }; output: PluginRecord };
  'plugins.update': { input: { id: string; change: Partial<Pick<PluginRecord, 'name' | 'runtimes' | 'sideChat' | 'enabled' | 'capabilities' | 'disabledTools' | 'readOnlyTools' | 'scope' | 'args' | 'cwd' | 'url'>>; secrets?: Record<string, string> }; output: PluginRecord };
  'plugins.remove': { input: { id: string }; output: boolean };
  /** Connect, initialise, list tools/resources/prompts, disconnect. */
  'plugins.test': { input: { id: string }; output: PluginRecord };
  /** Call one tool directly (from the plugin page; read-only tools only unless you confirm). */
  'plugins.call': { input: { id: string; tool: string; args: Record<string, unknown>; confirmWrite?: boolean }; output: { content: unknown[]; isError: boolean; structured: unknown; durationMs: number } };
  'plugins.cancel': { input: { id: string }; output: boolean };
  /** OAuth sign-in in the system browser (remote servers); returns after the connection is tested. */
  'plugins.signIn': { input: { id: string }; output: PluginRecord };
  'plugins.signOut': { input: { id: string }; output: PluginRecord };
  'plugins.logs': { input: { id?: string }; output: PluginLogLine[] };
  'plugins.calls': { input: { chatId?: string; pluginId?: string } | undefined; output: PluginToolCall[] };
  'plugins.external': { input: { workspaceId?: string } | undefined; output: ExternalServer[] };
  'plugins.import': { input: { runtime: PluginRuntime; file: string; name: string }; output: PluginRecord };
  /** Conversation scope: which installed plugins this conversation uses (default: all enabled for its runtime). */
  'plugins.forChat': { input: { chatId: string; runtime?: PluginRuntime }; output: { runtime: PluginRuntime; plugins: { id: string; name: string; state: PluginState; on: boolean; available: boolean; reason: string; tools: number; trust: PluginTrust }[]; applies: string; scope: string } };
  'plugins.setForChat': { input: { chatId: string; pluginId: string; on: boolean }; output: boolean };
  /** Allow it for quick Milo mode projects, which have no plan to approve; or take that back. */
  'plugins.quick': { input: { id: string; on: boolean }; output: PluginRecord };
  /** The same for the agents' own web search. Without `on` it only says how it is. */
  'plugins.quickWeb': { input: { on?: boolean }; output: boolean };
  /** Facts for future orchestration (no credentials). */
  'plugins.capabilities': { input: undefined; output: PluginCapabilityRecord[] };
  /** The official MCP Registry, searched live (community listings, not reviewed by Milo). */
  'plugins.registry': {
    input: { query: string; cursor?: string | null };
    output: { entries: import('./pluginCatalog').CatalogEntry[]; next: string | null; at: string; stale: boolean; error: string; skipped: number };
  };
  /** Packages for coding agents: Anthropic's official list, and what is in one of them. */
  'plugins.packages': { input: Record<string, never>; output: PackageChoice[] };
  'plugins.package': { input: { link: string }; output: { choices: PackageChoice[]; found: PackageView | null } };
  /** What is new with the plugins here. Milo looks once a day, or now. */
  'plugins.look': { input: { now: boolean }; output: PluginCare };
  /** The user's yes to a newer version. When it does not work, the one before comes back. */
  'plugins.renew': { input: { id: string; to: string }; output: { plugin: PluginRecord; changed: string[]; care: PluginCare } };
  /** Plugins for a kind of work that are not here yet: those that Milo reviewed, and with `online` also those of the registry that pass its rules. */
  'plugins.find': { input: { words: string; online: boolean }; output: { plugins: import('./pluginCatalog').CatalogEntry[]; dropped: { name: string; source: string; why: string }[]; problem: string } };
  /** What Milo's rules say about a listing of the registry; null for one that Milo has reviewed. */
  'plugins.check': { input: { id: string }; output: PluginFindings | null };
  /** Programs local servers need (Node.js, uv, Python, Docker): found or not, and how to get them. */
  'plugins.dependencies': { input: undefined; output: PluginDependency[] };
  /** Install Node.js, uv or FFmpeg with winget, in a terminal tab you can watch (after you confirm). */
  'plugins.installDependency': { input: { id: 'node' | 'uv' | 'ffmpeg' }; output: { status: 'started' | 'cancelled' | 'present'; tabId: string | null } };
}
