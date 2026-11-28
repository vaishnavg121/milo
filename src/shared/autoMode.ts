/**
 * Auto Mode foundation (v0.10.0, experimental). A capability registry and a deterministic
 * eligibility check. Nothing here starts an agent, switches a model, moves context or edits
 * files: it only says which candidates Milo would allow for a described task, and why not
 * for the others. Routing policy is deliberately not decided (docs/architecture/AUTO_MODE_OPEN_DECISIONS.md).
 */
import type { AccountStatus } from './accounts';
import type { CliModel } from './runtimes';
import { capabilityLabel, type PluginCapability, type PluginCapabilityRecord } from './plugins';

export type CandidateRuntime = 'codex' | 'claude-code' | 'cursor' | 'opencode' | 'antigravity';

/** What a runtime can do inside Milo, from Milo's own integration (not from marketing claims). */
export type RuntimeCapabilities = {
  runtime: CandidateRuntime;
  label: string;
  /** Read-only conversation about the open workspace. */
  chat: boolean;
  /** Edits and commands, each behind Milo's approvals. */
  work: boolean;
  /** Images can be attached to a turn. */
  images: boolean;
  /** The runtime keeps its own resumable session. */
  nativeSessions: boolean;
  /** Approvals flow through Milo (never bypassed). */
  approvals: 'milo' | 'provider' | 'none';
  notes: string;
};

export const RUNTIME_CAPABILITIES: Record<CandidateRuntime, RuntimeCapabilities> = {
  codex: { runtime: 'codex', label: 'Codex', chat: true, work: true, images: true, nativeSessions: true, approvals: 'milo', notes: 'Sandboxed workspace writes; untrusted approvals.' },
  'claude-code': { runtime: 'claude-code', label: 'Claude Code', chat: true, work: true, images: true, nativeSessions: true, approvals: 'milo', notes: 'Approval MCP tool and a workspace path check.' },
  cursor: { runtime: 'cursor', label: 'Cursor', chat: true, work: false, images: false, nativeSessions: true, approvals: 'milo', notes: 'Chat (Ask mode) only: its Agent-mode edits are not confined to the workspace.' },
  opencode: { runtime: 'opencode', label: 'OpenCode', chat: true, work: true, images: false, nativeSessions: true, approvals: 'provider', notes: 'Provider-backed approvals for edits and shell.' },
  antigravity: { runtime: 'antigravity', label: 'Antigravity', chat: true, work: false, images: false, nativeSessions: true, approvals: 'milo', notes: 'Blocked until its restrictions are verified for the installed version.' },
};

export type TaskRequirements = {
  /** The task needs edits or commands (Work mode), not only answers. */
  needsWork: boolean;
  needsImages: boolean;
  /** Minimum context window in tokens, when known. */
  minContextTokens: number | null;
  /** Runtimes the user excluded for this task. */
  excluded: CandidateRuntime[];
  /**
   * v0.10.5: capabilities the task needs from plugins (documentation, repositories, browser…).
   * A runtime qualifies only if a ready, signed-in plugin with that capability is allowed for it.
   */
  needsCapabilities?: PluginCapability[];
};

/** Facts Milo already has about one runtime right now (accounts, gates, catalog). */
export type RuntimeFacts = {
  runtime: CandidateRuntime;
  installed: boolean;
  connected: boolean;
  /** Empty when Milo may run it; otherwise the gate's reason. */
  executionBlocked: string;
  workBlocked: string;
  models: Pick<CliModel, 'id' | 'name' | 'images' | 'verified'>[];
  /** Largest known context window among its models, when reported. */
  contextTokens: number | null;
};

export type Candidate = {
  runtime: CandidateRuntime;
  label: string;
  eligible: boolean;
  /** Every reason it was excluded (all are listed, not only the first). */
  reasons: string[];
  models: number;
};

/**
 * The plugins that could serve one capability for one runtime right now: enabled, ready, signed in
 * and allowed for that runtime. Facts only; Milo still asks before each tool that changes something.
 */
export function pluginsFor(capability: PluginCapability, runtime: CandidateRuntime, plugins: PluginCapabilityRecord[]) {
  return plugins.filter((p) => p.health === 'ready' && p.authReady && p.runtimes.includes(runtime) && p.capabilities.includes(capability)).map((p) => p.id);
}

/** Deterministic: the same requirements and facts always give the same answer, in a fixed order. */
export function eligibleCandidates(task: TaskRequirements, facts: RuntimeFacts[], plugins: PluginCapabilityRecord[] = []): Candidate[] {
  const order: CandidateRuntime[] = ['codex', 'claude-code', 'cursor', 'opencode', 'antigravity'];
  return order.map((runtime) => {
    const cap = RUNTIME_CAPABILITIES[runtime];
    const f = facts.find((x) => x.runtime === runtime);
    const reasons: string[] = [];
    if (task.excluded.includes(runtime)) reasons.push('Excluded by you for this task.');
    if (!f) reasons.push('Milo has no status for it here yet.');
    else if (!f.installed) reasons.push('Not installed.');
    else {
      if (!f.connected) reasons.push('Not connected.');
      if (f.executionBlocked) reasons.push(f.executionBlocked);
    }
    if (task.needsWork && !cap.work) reasons.push(`${cap.label} runs in Chat mode only in Milo.`);
    else if (task.needsWork && f?.workBlocked) reasons.push(f.workBlocked);
    if (task.needsImages && !cap.images) reasons.push('Cannot take images in Milo.');
    // Antigravity's models come from its own service, not this catalog.
    if (runtime !== 'antigravity' && f && f.installed && f.connected && f.models.length === 0) reasons.push('No models available.');
    if (task.minContextTokens && f?.contextTokens && f.contextTokens < task.minContextTokens)
      reasons.push(`Context window ${f.contextTokens.toLocaleString()} is below ${task.minContextTokens.toLocaleString()} tokens.`);
    for (const need of task.needsCapabilities || [])
      if (!pluginsFor(need, runtime, plugins).length) reasons.push(`No ready plugin to ${capabilityLabel[need].toLowerCase()} is allowed for ${cap.label}.`);
    return { runtime, label: cap.label, eligible: reasons.length === 0, reasons: [...new Set(reasons)], models: f?.models.length || 0 };
  });
}

/** Facts for the CLI runtimes from the account snapshot and catalog the renderer already has. */
export function cliFacts(
  accounts: AccountStatus[],
  catalog: { runtime: 'codex' | 'claude-code' | 'cursor'; models: CliModel[]; ready: boolean }[],
  workBlocked: Partial<Record<CandidateRuntime, string>> = {},
): RuntimeFacts[] {
  return (['codex', 'claude-code', 'cursor', 'antigravity'] as const).map((runtime) => {
    const mine = accounts.filter((a) => a.runtime === runtime);
    const account = mine.find((a) => a.state === 'signed-in') || mine[0];
    const models = runtime === 'antigravity' ? [] : catalog.find((c) => c.runtime === runtime)?.models || [];
    return {
      runtime,
      installed: mine.some((a) => a.installed),
      connected: account?.state === 'signed-in',
      executionBlocked: account?.runtimeBlocked || '',
      workBlocked: workBlocked[runtime] || '',
      models,
      contextTokens: null,
    };
  });
}

/**
 * Interfaces a future Jev-assisted context engine will implement. v0.10.0 ships only the
 * deterministic strategies (Maximum, Smart, Incremental, Custom); these are not wired to Jev.
 */
export interface ContextAssessor {
  /** Ask whether a package is sufficient; must return probabilities, never a rewritten package. */
  assess(packageText: string, objective: string): Promise<{ sufficient: number; missing: string[] }>;
}
export interface CandidateRanker {
  /** Rank only already-eligible candidates; the eligibility check stays authoritative. */
  rank(objective: string, eligible: Candidate[]): Promise<{ runtime: CandidateRuntime; probability: number }[]>;
}
