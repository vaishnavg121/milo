import { spawn, execFile, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';
import type { CliAccount, CliModel, CliRateLimit, CliRoute } from '../shared/runtimes';
import { assertSafeArguments, runtimeEnvironment, type RouteCredential } from './cliRuntimeEnv';
import { APPROVAL_SERVER, APPROVAL_TOOL, CLAUDE_PLAN_TOOL } from './approvalMcp';
import { planNote } from '../shared/planNote';
const execute = promisify(execFile);

/** Documented Claude Code efforts (`claude --help`, 2.1.332). */
export const CLAUDE_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
/**
 * Claude Code has no model-list command. These are the aliases its help documents; they are
 * labelled "confirmed after its first reply" until a turn reports the model it actually used.
 */
export function claudeModels(verified: Set<string> = new Set()): CliModel[] {
  return [
    ['default', 'Default model'],
    ['fable', 'Fable (alias)'],
    ['opus', 'Opus (alias)'],
    ['sonnet', 'Sonnet (alias)'],
    ['haiku', 'Haiku (alias)'],
  ].map(([id, name]) => ({ id, name, efforts: CLAUDE_EFFORTS, defaultEffort: null, verified: verified.has(id), images: false, isDefault: id === 'default' }));
}

export type ClaudeTurnOptions = {
  route: CliRoute;
  mode: 'chat' | 'work';
  model: string | null;
  effort: string | null;
  sessionId: string;
  resume: boolean;
  mcpConfig: string;
  /** Plugin secrets for this turn only, referenced from the MCP config as ${MILO_P_…}. */
  pluginEnv?: Record<string, string>;
  /** The user watches: show the whole plan first, then tick it off. */
  plan?: boolean;
};

/**
 * Arguments for one headless turn. Containment on Windows relies on these rules and Milo's
 * approval tool, not on an OS sandbox:
 * - `manual` (ask first) in both modes; Chat mode (v0.10.6: a general assistant, not Plan mode) has
 *   only read-only tools plus web search and fetch, each of which Milo asks you about first;
 * - no user or project settings, so `apiKeyHelper`, hooks and allow rules cannot load;
 * - only Milo's approval MCP server; every prompt goes to Milo.
 */
/** Chat mode and Side Chat: nothing that writes files or runs commands. */
export const CLAUDE_CHAT_TOOLS = ['Read', 'Grep', 'Glob', 'WebSearch', 'WebFetch'];

/** Said once per Chat turn, so a request to change something gets a useful answer instead of a command to run by hand. */
const CLAUDE_CHAT_NOTE =
  'This conversation is in Chat mode in the Milo app: you can read files but not change them or run commands. If the user asks for a change, tell them to switch the conversation to Work (the button at the top of the chat) and ask again. Do not give them commands to run by hand instead.';

const NO_ATTRIBUTION = JSON.stringify({ attribution: { commit: '', pr: '' } });

/**
 * Claude Code offers its list of steps to newer models only when asked, and never with `--bare`. `TodoWrite` takes the
 * whole list in one call. https://code.claude.com/docs/en/agent-sdk/todo-tracking
 */
const CLAUDE_LIST = 'TodoWrite';
const CLAUDE_LIST_ENV = { CLAUDE_CODE_ENABLE_TODO_TOOLS: '1', CLAUDE_CODE_ENABLE_TASKS: '0' };

export function claudeArguments(o: ClaudeTurnOptions) {
  const own = o.plan && o.route !== 'api-key';
  const notes = [
    o.mode === 'chat' ? CLAUDE_CHAT_NOTE : '',
    o.plan ? planNote(own ? `your ${CLAUDE_LIST} tool${o.mode === 'work' ? ' (load it with ToolSearch if you do not see it)' : ''}` : `the ${CLAUDE_PLAN_TOOL} tool`) : '',
  ].filter(Boolean);
  const args = [
    '-p',
    '--output-format', 'stream-json',
    '--input-format', 'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--permission-mode', 'manual',
    '--permission-prompts', 'host',
    '--permission-prompt-tool', `mcp__${APPROVAL_SERVER}__${APPROVAL_TOOL}`,
    '--mcp-config', o.mcpConfig,
    '--strict-mcp-config',
    '--setting-sources', '',
    // Commits and pull requests are the user's: no "Co-Authored-By" or "Generated with" lines.
    '--settings', NO_ATTRIBUTION,
    ...(o.route === 'api-key' ? ['--bare'] : []),
    ...(o.mode === 'chat' ? ['--tools', [...CLAUDE_CHAT_TOOLS, ...(own ? [CLAUDE_LIST] : [])].join(',')] : []),
    // It only shows the list, so nobody has to approve it.
    ...(o.plan && !own ? ['--allowedTools', CLAUDE_PLAN_TOOL] : []),
    ...(notes.length ? ['--append-system-prompt', notes.join('\n\n')] : []),
    ...(o.model && o.model !== 'default' ? ['--model', o.model] : []),
    ...(o.effort && CLAUDE_EFFORTS.includes(o.effort) ? ['--effort', o.effort] : []),
    ...(o.resume ? ['--resume', o.sessionId] : ['--session-id', o.sessionId]),
  ];
  return assertSafeArguments(args);
}

/** `claude auth status` with the route's own environment; never reads credential files. */
export async function claudeAccount(
  executable: string,
  credential: RouteCredential,
  run = async (file: string, env: NodeJS.ProcessEnv) => {
    try {
      return (await execute(file, ['auth', 'status'], { env, shell: false, windowsHide: true, timeout: 20000, cwd: os.tmpdir(), maxBuffer: 64 * 1024 })).stdout;
    } catch (e) {
      // Exit code 1 means "not signed in"; the JSON is still on stdout.
      const out = (e as { stdout?: string }).stdout;
      if (out) return out;
      throw e;
    }
  },
): Promise<CliAccount> {
  const at = new Date().toISOString();
  try {
    const status = JSON.parse(await run(executable, runtimeEnvironment('claude-code', credential)));
    return {
      checked: true,
      checkedAt: at,
      signedIn: Boolean(status.loggedIn),
      method: String(status.authMethod || 'none'),
      plan: typeof status.subscriptionType === 'string' ? status.subscriptionType : null,
      error: '',
      // Reported by `claude auth status` itself; never read from credential files.
      email: status.loggedIn && typeof status.email === 'string' ? status.email : null,
    };
  } catch {
    return { checked: true, checkedAt: at, signedIn: false, method: 'unknown', plan: null, error: 'Claude Code did not report its sign-in status.' };
  }
}

export type ClaudeEvent =
  | { type: 'init'; sessionId: string; model: string }
  /** The service did not answer; Claude Code tries again by itself. */
  | { type: 'retry'; attempt: number; of: number; status: number | null }
  /** Claude Code replaced the older part of its session with a summary. */
  | { type: 'compacted' }
  /** A plan limit, as Claude Code reports it for claude.ai accounts. */
  | { type: 'limit'; limit: CliRateLimit }
  | { type: 'text'; delta: string }
  | { type: 'thinking'; delta: string }
  | { type: 'tool'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'toolResult'; id: string; text: string; isError: boolean }
  | {
      type: 'result';
      ok: boolean;
      text: string;
      error: string;
      /** A limit of the plan ended it, and when it goes on, if Claude Code said so. */
      spent?: { until: string | null };
      usage: { input: number | null; output: number | null; contextWindow: number | null; /** What the last request held; `input` adds up every request of the turn. */ context: number | null };
    };

const LIMIT_NAMES: Record<string, string> = { five_hour: '5-hour limit', seven_day: '7-day limit', seven_day_opus: '7-day Opus limit', seven_day_sonnet: '7-day Sonnet limit', overage: 'Extra usage' };

export function claudeLimit(info: any): CliRateLimit | null {
  if (!info || typeof info !== 'object') return null;
  const used = typeof info.utilization === 'number' && info.utilization >= 0 ? (info.utilization <= 1 ? info.utilization * 100 : info.utilization) : null;
  const resets = typeof info.resetsAt === 'number' ? new Date(info.resetsAt * 1000) : null;
  return {
    label: LIMIT_NAMES[String(info.rateLimitType)] || 'Plan limit',
    usedPercent: used === null ? null : Math.min(100, Math.round(used)),
    resetsAt: resets && !Number.isNaN(resets.getTime()) ? resets.toISOString() : null,
    // Past the plan's own limit Claude Code can go on with extra usage, which costs money.
    reached: info.status === 'rejected' || info.isUsingOverage === true || info.overageInUse === true,
  };
}

/** Newer versions report every window of the plan at once, the one that matters first. */
export function claudeLimits(info: any): CliRateLimit[] {
  const main = claudeLimit(info);
  const windows = info?.unifiedWindows && typeof info.unifiedWindows === 'object' ? Object.entries(info.unifiedWindows as Record<string, any>) : [];
  const all = windows.filter(([type, w]) => LIMIT_NAMES[type] && w && typeof w === 'object').map(([type, w]) => claudeLimit({ ...w, rateLimitType: type })!);
  if (!main) return all;
  const same = all.find((l) => l.label === main.label);
  return [{ ...main, usedPercent: main.usedPercent ?? same?.usedPercent ?? null, resetsAt: main.resetsAt || same?.resetsAt || null }, ...all.filter((l) => l !== same)];
}

/** Parses Claude Code's stream-json output without duplicating streamed text. */
export class ClaudeStreamParser {
  private context: number | null = null;
  private resets: string | null = null;
  private model = '';
  private streamedMessages = new Set<string>();
  private currentMessage: string | null = null;

  parse(line: string): ClaudeEvent[] {
    let m: any;
    try {
      m = JSON.parse(line);
    } catch {
      return []; // Non-JSON diagnostics are never shown as assistant output.
    }
    if (!m || typeof m !== 'object') return [];
    if (m.type === 'system' && m.subtype === 'init')
      return [{ type: 'init', sessionId: String(m.session_id || ''), model: String(m.model || '') }];
    if (m.type === 'system' && m.subtype === 'compact_boundary') return [{ type: 'compacted' }];
    if (m.type === 'system' && m.subtype === 'api_retry')
      return [{ type: 'retry', attempt: Number(m.attempt) || 1, of: Number(m.max_retries) || 0, status: typeof m.error_status === 'number' ? m.error_status : null }];
    if (m.type === 'rate_limit_event') {
      const limits = claudeLimits(m.rate_limit_info);
      this.resets = limits.find((l) => l.reached)?.resetsAt || this.resets;
      return limits.map((limit) => ({ type: 'limit', limit }));
    }
    if (m.type === 'stream_event') {
      const e = m.event || {};
      if (e.type === 'message_start') this.currentMessage = String(e.message?.id || '');
      if (e.type === 'content_block_delta') {
        if (this.currentMessage) this.streamedMessages.add(this.currentMessage);
        if (e.delta?.type === 'text_delta') return [{ type: 'text', delta: String(e.delta.text || '') }];
        if (e.delta?.type === 'thinking_delta') return [{ type: 'thinking', delta: String(e.delta.thinking || '') }];
      }
      return [];
    }
    // Not an answer: Claude Code's own words for an error, which the result below repeats.
    if (m.type === 'assistant' && m.is_api_error_message) return [];
    if (m.type === 'assistant') {
      const u = m.message?.usage;
      // Only the main conversation: a helper agent has a context of its own.
      if (!m.parent_tool_use_id && typeof u?.input_tokens === 'number') this.context = u.input_tokens + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
      if (!m.parent_tool_use_id && typeof m.message?.model === 'string') this.model = m.message.model;
      const id = String(m.message?.id || '');
      const streamed = this.streamedMessages.has(id);
      const out: ClaudeEvent[] = [];
      for (const block of m.message?.content || []) {
        if (block.type === 'tool_use')
          out.push({ type: 'tool', id: String(block.id), name: String(block.name), input: block.input || {} });
        else if (!streamed && block.type === 'text') out.push({ type: 'text', delta: String(block.text || '') });
      }
      return out;
    }
    if (m.type === 'user') {
      const out: ClaudeEvent[] = [];
      for (const block of Array.isArray(m.message?.content) ? m.message.content : [])
        if (block.type === 'tool_result')
          out.push({
            type: 'toolResult',
            id: String(block.tool_use_id),
            text: (Array.isArray(block.content) ? block.content.map((c: any) => c.text || '').join('\n') : String(block.content || '')).slice(0, 200_000),
            isError: Boolean(block.is_error),
          });
      return out;
    }
    if (m.type === 'result') {
      const models = m.modelUsage && typeof m.modelUsage === 'object' ? Object.entries(m.modelUsage) as [string, any][] : [];
      // A turn can also use small helper models. The window belongs to the one that answered.
      const window = (models.length === 1 ? models[0] : models.find(([id]) => this.model && id.replace(/\[.*\]$/, '') === this.model))?.[1]?.contextWindow;
      return [
        {
          type: 'result',
          ok: !m.is_error && m.subtype === 'success',
          text: typeof m.result === 'string' ? m.result : '',
          error: m.is_error || m.subtype !== 'success' ? String(m.result || (Array.isArray(m.errors) && m.errors.join(' ')) || m.subtype || 'Claude Code reported an error.') : '',
          ...(m.api_error === 'usage_limit_reached' ? { spent: { until: this.resets } } : {}),
          usage: {
            input: typeof m.usage?.input_tokens === 'number' ? m.usage.input_tokens + (m.usage.cache_read_input_tokens || 0) + (m.usage.cache_creation_input_tokens || 0) : null,
            output: typeof m.usage?.output_tokens === 'number' ? m.usage.output_tokens : null,
            context: this.context,
            contextWindow: typeof window === 'number' ? window : null,
          },
        },
      ];
    }
    return [];
  }
}

type Launch = (file: string, args: string[], env: NodeJS.ProcessEnv, cwd: string) => ChildProcessWithoutNullStreams;
const launch: Launch = (file, args, env, cwd) =>
  spawn(file, args, { env, cwd, shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });

/** How long to wait for remaining output after Claude Code has exited. */
const OUTPUT_DRAIN_MS = 2000;

/** One Claude Code turn: a child process fed one user message on stdin. */
export class ClaudeTurn {
  private child: ChildProcessWithoutNullStreams | null = null;
  private parser = new ClaudeStreamParser();
  private finished = false;
  private errors = '';
  stopped = false;

  constructor(
    private executable: string,
    private credential: RouteCredential,
    private options: ClaudeTurnOptions,
    private cwd: string,
    private onEvent: (event: ClaudeEvent) => void,
    /** `why`: the end of what Claude Code wrote to its error output. */
    private onExit: (code: number | null, gotResult: boolean, why?: string) => void,
    private spawnProcess: Launch = launch,
  ) {}

  start(text: string) {
    const args = claudeArguments(this.options);
    const pluginEnv = Object.fromEntries(Object.entries(this.options.pluginEnv || {}).filter(([k]) => k.startsWith('MILO_P_')));
    this.child = this.spawnProcess(this.executable, args, { ...runtimeEnvironment('claude-code', this.credential), ...(this.options.plan ? CLAUDE_LIST_ENV : {}), ...pluginEnv }, this.cwd);
    let buffer = '';
    let gotResult = false;
    const receive = (line: string) => {
      if (!line || this.finished) return;
      for (const event of this.parser.parse(line)) {
        if (event.type === 'result') gotResult = true;
        this.onEvent(event);
      }
    };
    this.child.stdout.setEncoding('utf8');
    this.child.stdout.on('data', (chunk: string) => {
      buffer += chunk;
      if (buffer.length > 16 * 1024 * 1024) buffer = buffer.slice(-1024 * 1024);
      let i: number;
      while ((i = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, i).trim();
        buffer = buffer.slice(i + 1);
        receive(line);
      }
    });
    this.child.stderr.setEncoding('utf8');
    this.child.stderr.on('data', (chunk: string) => (this.errors = (this.errors + chunk).slice(-8000)));
    const end = (code: number | null) => {
      clearTimeout(drain);
      receive(buffer.trim()); // A last line without a newline still counts.
      buffer = '';
      this.finish(code, gotResult);
    };
    let drain: NodeJS.Timeout | undefined;
    this.child.on('error', (e) => {
      this.errors ||= e.message;
      this.finish(null, gotResult);
    });
    // 'exit' can arrive before the last output has been read; 'close' follows once it has. A command
    // Claude Code left behind can hold the output open, so the wait after an exit is limited.
    this.child.on('exit', (code) => {
      if (this.stopped) end(code);
      else if (!this.finished) drain = setTimeout(() => end(code), OUTPUT_DRAIN_MS);
    });
    this.child.on('close', (code) => end(code));
    this.child.stdin.on('error', () => {});
    this.child.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text }] } }) + '\n');
    this.child.stdin.end();
  }

  private finish(code: number | null, gotResult: boolean) {
    if (this.finished) return;
    this.finished = true;
    this.onExit(code, gotResult, this.errors);
  }

  /** Stop the run: Claude Code ends when its process is terminated (no partial replay). */
  stop() {
    this.stopped = true;
    const pid = this.child?.pid;
    // End Claude Code and any command it started (for example a Bash or PowerShell tool).
    if (pid && process.platform === 'win32')
      execFile(
        `${process.env.SystemRoot || 'C:\\Windows'}\\System32\\taskkill.exe`,
        ['/PID', String(pid), '/T', '/F'],
        { windowsHide: true, timeout: 5000 },
        () => {},
      );
    try {
      this.child?.kill();
    } catch {}
  }
}
