/**
 * Local execution telemetry (v0.10.3). Everything here stays in Milo's own database on this
 * computer: no analytics service, no prompt or reply text, no source code, no terminal output,
 * no credentials. Values the runtime did not report stay null; Milo never estimates them.
 */
import type { CodingRuntime } from './antigravity';

export const TELEMETRY_SCHEMA = 1;

/** complete, stopped by you, stop not confirmed, failed, refused before any work, or interrupted by Milo closing. */
export type ExecutionOutcome = 'complete' | 'stopped' | 'stop-unconfirmed' | 'error' | 'refused' | 'interrupted';

/** One command the runtime reported running, reduced to what evidence needs (no output). */
export type EvidenceCommand = {
  /** The command line, secrets redacted, at most 200 characters. */
  command: string;
  exitCode: number | null;
  /** Milo's reading of what the command is, from its text only. */
  kind: 'test' | 'typecheck' | 'build' | 'lint' | 'other';
  /** Whether it ran after the last file change this turn reported (null: no file change reported). */
  afterLastChange: boolean | null;
};

/**
 * Whether the result is backed by evidence. "verified" needs a check the runtime itself reported:
 * a test, type check, build or lint command with exit code 0 that ran after the last file change.
 * Anything else is "unverified", with the reason; an assistant saying "tests pass" is never evidence.
 */
export type OutcomeEvidence = {
  status: 'verified' | 'failed-check' | 'unverified' | 'not-applicable';
  reason: string;
  checks: EvidenceCommand[];
};

export type ExecutionRecord = {
  id: string;
  schema: number;
  chatId: string;
  workspaceId: string | null;
  runtime: CodingRuntime;
  /** Model id as the runtime names it, or null for its default. */
  model: string | null;
  effort: string | null;
  mode: 'chat' | 'work';
  route: string | null;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  /** Time to the first event the runtime sent for this turn; null when none arrived. */
  firstEventMs: number | null;
  outcome: ExecutionOutcome;
  /** Connection-issue kind when the turn failed (authentication, quota, network, runtime…). */
  errorKind: string | null;
  tools: { total: number; failed: number };
  commands: { total: number; failed: number };
  filesChanged: number;
  approvals: { asked: number; approved: number; declined: number };
  questions: number;
  /** Time the turn spent waiting for your approval or your answer (measured by Milo). */
  waiting: { permissionMs: number; inputMs: number };
  /** Not exposed by any runtime here: per-tool durations and cost. Always null (never estimated). */
  unavailable: { toolDurationMs: null; cost: null };
  /** Token counts only as the runtime reported them. */
  tokens: { input: number | null; output: number | null; contextWindow: number | null; source: string } | null;
  /** The approved handoff this turn delivered, if any. */
  handoffId: string | null;
  evidence: OutcomeEvidence;
};

export type HandoffMetric = {
  id: string;
  chatId: string;
  at: string;
  from: CodingRuntime;
  to: CodingRuntime;
  strategy: string;
  estimateTokens: number;
  budgetTokens: number;
  /** Where the budget came from (reported window, fallback, custom). */
  budgetSource: string;
  omitted: number;
  edited: boolean;
  status: 'pending' | 'delivered' | 'expired';
  /** Milliseconds from approval to the destination accepting the turn. */
  deliveredAfterMs: number | null;
  /** Outcome of the first turn that carried it. */
  firstTurn: ExecutionOutcome | null;
};

export type TelemetrySettings = { enabled: boolean; retentionDays: number };
export const DEFAULT_TELEMETRY: TelemetrySettings = { enabled: true, retentionDays: 30 };
export const RETENTION_CHOICES = [7, 30, 90, 365] as const;

/** Aggregates with their sample size; no score, ranking or recommendation. */
export type PerformanceGroup = {
  runtime: CodingRuntime;
  model: string | null;
  runs: number;
  outcomes: Record<ExecutionOutcome, number>;
  verified: number;
  failedCheck: number;
  unverified: number;
  medianDurationMs: number | null;
  medianFirstEventMs: number | null;
  /** Sums over the runs that reported tokens, with how many did. */
  tokens: { input: number; output: number; reportedRuns: number };
  approvals: { asked: number; declined: number };
  toolFailures: number;
  /** When the last completed turn in this group ended. */
  lastCompletedAt: string | null;
};

export type PerformanceFilter = { workspaceId?: string; runtime?: CodingRuntime; outcome?: ExecutionOutcome; sinceDays?: number };

export type PerformanceSummary = {
  filter: PerformanceFilter;
  settings: TelemetrySettings;
  since: string | null;
  total: number;
  groups: PerformanceGroup[];
  handoffs: { total: number; delivered: number; pending: number; medianDeliveredAfterMs: number | null; byStrategy: Record<string, number> };
  recent: ExecutionRecord[];
};

/**
 * Historical evidence for future routing decisions (Auto Mode, Jev). Facts with sample sizes,
 * filtered by what was asked; it deliberately returns no ranking, preference or rule.
 */
export type HistoricalEvidenceQuery = { workspaceId?: string; runtime?: CodingRuntime; model?: string | null; sinceDays?: number };
export type HistoricalEvidence = {
  query: HistoricalEvidenceQuery;
  generatedAt: string;
  sampleSize: number;
  groups: PerformanceGroup[];
  caveats: string[];
};

export interface TelemetryOperations {
  'telemetry.summary': { input: PerformanceFilter; output: PerformanceSummary };
  'telemetry.configure': { input: Partial<TelemetrySettings>; output: TelemetrySettings };
  'telemetry.clear': { input: { before?: string } | undefined; output: { removed: number } };
  'telemetry.export': { input: undefined; output: { saved: boolean; path: string | null; records: number } };
}

// ---- Pure helpers (unit-tested) ----

const TEST = /\b(pytest|py\.test|unittest|jest|vitest|mocha|ava|tap|playwright\s+test|cypress\s+run|go\s+test|cargo\s+(test|nextest)|dotnet\s+test|mvn\s+(\S+\s+)*test|gradlew?\s+(\S+\s+)*test|rspec|phpunit|ctest|swift\s+test|deno\s+test|bun\s+test|node\s+(\S+\s+)*--test|(npm|pnpm|yarn|bun)\s+(run\s+)?test(:\S+)?)\b/i;
const TYPECHECK = /\b(tsc(\s|$)|mypy|pyright|(npm|pnpm|yarn)\s+(run\s+)?(typecheck|type-check|check-types)|cargo\s+check|go\s+vet|flow\s+check)/i;
const BUILD = /\b((npm|pnpm|yarn|bun)\s+(run\s+)?build|cargo\s+build|go\s+build|dotnet\s+build|mvn\s+(\S+\s+)*(package|compile|install)|gradlew?\s+(\S+\s+)*build|make(\s|$)|cmake\s+--build|msbuild|vite\s+build|electron-vite\s+build)/i;
const LINT = /\b(eslint|ruff(\s+check)?|flake8|pylint|clippy|golangci-lint|stylelint|biome\s+(check|lint)|(npm|pnpm|yarn)\s+(run\s+)?lint)\b/i;

/** What a command is, from its text alone. Unknown commands are "other", never guessed upward. */
export function commandKind(command: string): EvidenceCommand['kind'] {
  const c = command.replace(/\s+/g, ' ').trim();
  if (TEST.test(c)) return 'test';
  if (TYPECHECK.test(c)) return 'typecheck';
  if (LINT.test(c)) return 'lint';
  if (BUILD.test(c)) return 'build';
  return 'other';
}

type ActivityLike = { kind: string; title?: string; command?: string | null; exitCode?: number | null; status?: string; paths?: string[]; diff?: string | null };

/**
 * Outcome evidence from the turn's reported activity, in order. Only commands with a known exit
 * code count; a check before the last file change does not verify the final state.
 */
export function outcomeEvidence(activity: ActivityLike[], outcome: ExecutionOutcome): OutcomeEvidence {
  let lastChange = -1;
  activity.forEach((a, i) => {
    if (a.kind === 'file' || a.kind === 'fileChange' || a.kind === 'edit') lastChange = i;
  });
  const checks: EvidenceCommand[] = [];
  activity.forEach((a, i) => {
    if (a.kind !== 'command') return;
    const command = String(a.command || a.title || '').replace(/^Run:\s*/, '').slice(0, 200);
    if (!command) return;
    const kind = commandKind(command);
    if (kind === 'other') return;
    checks.push({ command, exitCode: typeof a.exitCode === 'number' ? a.exitCode : null, kind, afterLastChange: lastChange < 0 ? null : i > lastChange });
  });
  const changed = lastChange >= 0;
  if (outcome !== 'complete')
    return { status: 'unverified', reason: outcome === 'error' || outcome === 'refused' ? 'The turn ended with an error.' : outcome === 'interrupted' ? 'Milo closed while the turn was running.' : 'The turn was stopped before it finished.', checks };
  if (!changed && !checks.length) return { status: 'not-applicable', reason: 'No files changed and no checks ran: nothing to verify.', checks };
  const final = checks.filter((c) => c.afterLastChange !== false);
  const known = final.filter((c) => c.exitCode !== null);
  if (known.some((c) => c.exitCode !== 0)) {
    const failed = known.filter((c) => c.exitCode !== 0).map((c) => c.kind);
    return { status: 'failed-check', reason: `A ${failed[0]} command reported a non-zero exit code after the last change.`, checks };
  }
  if (known.length) return { status: 'verified', reason: `${known.length} check${known.length === 1 ? '' : 's'} (${[...new Set(known.map((c) => c.kind))].join(', ')}) exited 0 after the last file change, as reported by the runtime.`, checks };
  if (checks.length && !final.length) return { status: 'unverified', reason: 'Checks ran, but only before the last file change.', checks };
  if (final.length) return { status: 'unverified', reason: 'Checks ran, but the runtime did not report their exit codes.', checks };
  return { status: 'unverified', reason: 'Files changed, but no test, type check, build or lint command was reported afterwards.', checks };
}

export const median = (values: number[]): number | null => {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : Math.round((v[mid - 1] + v[mid]) / 2);
};

export const OUTCOMES: ExecutionOutcome[] = ['complete', 'stopped', 'stop-unconfirmed', 'error', 'refused', 'interrupted'];

/** Group records by runtime and model, with plain counts and medians. */
export function performanceGroups(records: ExecutionRecord[]): PerformanceGroup[] {
  const groups = new Map<string, ExecutionRecord[]>();
  for (const r of records) {
    const key = `${r.runtime}\u0000${r.model ?? ''}`;
    groups.set(key, [...(groups.get(key) || []), r]);
  }
  return [...groups.values()]
    .map((rs) => {
      const outcomes = Object.fromEntries(OUTCOMES.map((o) => [o, 0])) as Record<ExecutionOutcome, number>;
      for (const r of rs) outcomes[r.outcome]++;
      const reported = rs.filter((r) => r.tokens && (r.tokens.input !== null || r.tokens.output !== null));
      return {
        runtime: rs[0].runtime,
        model: rs[0].model,
        runs: rs.length,
        outcomes,
        verified: rs.filter((r) => r.evidence.status === 'verified').length,
        failedCheck: rs.filter((r) => r.evidence.status === 'failed-check').length,
        unverified: rs.filter((r) => r.evidence.status === 'unverified').length,
        medianDurationMs: median(rs.filter((r) => r.outcome !== 'refused').map((r) => r.durationMs)),
        medianFirstEventMs: median(rs.map((r) => r.firstEventMs).filter((x): x is number => x !== null)),
        tokens: {
          input: reported.reduce((n, r) => n + (r.tokens!.input ?? 0), 0),
          output: reported.reduce((n, r) => n + (r.tokens!.output ?? 0), 0),
          reportedRuns: reported.length,
        },
        approvals: { asked: rs.reduce((n, r) => n + r.approvals.asked, 0), declined: rs.reduce((n, r) => n + r.approvals.declined, 0) },
        toolFailures: rs.reduce((n, r) => n + r.tools.failed, 0),
        lastCompletedAt: rs.filter((r) => r.outcome === 'complete').map((r) => r.endedAt).sort().at(-1) || null,
      };
    })
    .sort((a, b) => a.runtime.localeCompare(b.runtime) || String(a.model).localeCompare(String(b.model)));
}
