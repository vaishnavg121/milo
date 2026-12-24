import { hasAccounts, type AccountRoute, type CliRuntimeId } from '../shared/runtimes';

/**
 * Generic Windows and proxy variables a CLI may inherit. Everything else, including every
 * OPENAI_*, CODEX_*, ANTHROPIC_*, CLAUDE_*, AWS_*, AZURE_*, GOOGLE_* and VERTEX_* variable,
 * is dropped by construction, so nothing inherited can switch the account, billing or
 * endpoint a run uses (see docs/RUNTIMES_CODEX_CLAUDE_PHASE0.md, section 7).
 */
const ALLOWED = new Set(
  [
    'SystemRoot', 'windir', 'ComSpec', 'PATHEXT', 'PATH', 'TEMP', 'TMP', 'USERPROFILE', 'HOMEDRIVE',
    'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'ProgramData', 'ProgramFiles', 'ProgramFiles(x86)',
    'ProgramW6432', 'CommonProgramFiles', 'CommonProgramFiles(x86)', 'CommonProgramW6432',
    'ALLUSERSPROFILE', 'PUBLIC', 'SystemDrive', 'OS', 'PROCESSOR_ARCHITECTURE',
    'PROCESSOR_IDENTIFIER', 'PROCESSOR_LEVEL', 'PROCESSOR_REVISION', 'NUMBER_OF_PROCESSORS',
    'USERNAME', 'USERDOMAIN', 'COMPUTERNAME', 'LANG', 'LC_ALL', 'TZ',
    // Network proxies decide the route to the provider, not the account or billing.
    'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'ALL_PROXY',
  ].map((name) => name.toLowerCase()),
);

export type RouteCredential =
  | { route: 'subscription' }
  /** A further Codex or Claude Code account: a Milo-owned folder where that CLI keeps this sign-in. */
  | { route: AccountRoute; home: string }
  | { route: 'api-key'; key: string; codexHome?: string };

/** The allowlisted variables only: no key or token that Milo itself was started with. */
export function plainEnvironment(source: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(source).filter(([name, value]) => typeof value === 'string' && ALLOWED.has(name.toLowerCase())));
}

/**
 * Build a child environment for one runtime process: allowlisted variables only, then the
 * route's own settings. The API key (Claude Code) is added to this child only.
 */
export function runtimeEnvironment(
  runtime: CliRuntimeId,
  credential: RouteCredential,
  source: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const env = plainEnvironment(source);
  // Neither CLI may update itself while Milo drives it; updates stay the user's choice.
  env.DISABLE_AUTOUPDATER = '1';
  if ('home' in credential) {
    if (!hasAccounts(runtime) || !credential.home) throw Error('Only Codex and Claude Code can use several accounts.');
    env[runtime === 'codex' ? 'CODEX_HOME' : 'CLAUDE_CONFIG_DIR'] = credential.home;
  }
  if (credential.route === 'api-key') {
    if (!credential.key.trim()) throw Error('Add an API key for this runtime first.');
    if (runtime === 'claude-code') env.ANTHROPIC_API_KEY = credential.key;
    if (runtime === 'cursor') env.CURSOR_API_KEY = credential.key;
    // Codex: the key is sent over stdin to an ephemeral, Milo-owned CODEX_HOME instead.
    if (runtime === 'codex') {
      if (!credential.codexHome) throw Error('A Milo-owned Codex profile folder is required.');
      env.CODEX_HOME = credential.codexHome;
    }
  }
  return env;
}

/** Arguments and values that disable approvals or sandboxing. Milo never produces them. */
const FORBIDDEN = [
  /^--dangerously/i,
  /bypassPermissions/i,
  /danger-full-access/i,
  /dangerFullAccess/i,
  /^--yolo$/i,
  /^--full-auto$/i,
  /approval[_-]?policy\s*=\s*"?never/i,
  /^dontAsk$/i,
  /^auto$/i,
];

/** Throws if an argument list could turn off approvals or the sandbox. */
export function assertSafeArguments(args: string[]): string[] {
  for (const [i, arg] of args.entries()) {
    if (FORBIDDEN.some((pattern) => pattern.test(arg)))
      throw Error(`Refusing unsafe runtime argument: ${arg}`);
    // "auto" is only forbidden as a permission mode value.
    if (arg === '--permission-mode' && !['manual', 'plan'].includes(args[i + 1] || ''))
      throw Error(`Refusing permission mode: ${args[i + 1] || '(missing)'}`);
    if (['--sandbox', '-s'].includes(arg) && !['read-only', 'workspace-write'].includes(args[i + 1] || ''))
      throw Error(`Refusing sandbox mode: ${args[i + 1] || '(missing)'}`);
    if (['--ask-for-approval', '-a'].includes(arg) && !['on-request', 'untrusted'].includes(args[i + 1] || ''))
      throw Error(`Refusing approval policy: ${args[i + 1] || '(missing)'}`);
  }
  return args;
}

/** Throws if a Codex thread/turn setting could disable approvals or the sandbox. */
export function assertSafeCodexPolicy(policy: {
  sandbox?: string | null;
  approvalPolicy?: unknown;
  sandboxPolicy?: { type?: string } | null;
}) {
  if (policy.sandbox && !['read-only', 'workspace-write'].includes(policy.sandbox))
    throw Error(`Refusing Codex sandbox: ${policy.sandbox}`);
  if (policy.approvalPolicy !== undefined && !['on-request', 'untrusted'].includes(String(policy.approvalPolicy)))
    throw Error('Refusing Codex approval policy that does not ask.');
  if (policy.sandboxPolicy && !['readOnly', 'workspaceWrite'].includes(policy.sandboxPolicy.type || ''))
    throw Error(`Refusing Codex sandbox policy: ${policy.sandboxPolicy.type}`);
  return policy;
}

export const routeLabel: Record<CliRuntimeId, Record<'subscription' | 'api-key', string>> = {
  codex: { subscription: 'ChatGPT plan', 'api-key': 'OpenAI API key' },
  'claude-code': { subscription: 'Claude subscription', 'api-key': 'Anthropic API key' },
  cursor: { subscription: 'Cursor account', 'api-key': 'Cursor API key' },
};
