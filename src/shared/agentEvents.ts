/**
 * Normalized agent events (schema 1, v0.10.2). One shape for what any runtime did, built only
 * from what its documented interface reported: the renderer, context handoffs and a future Jev
 * orchestrator all read this, never raw CLI text. Fields a runtime does not report stay absent.
 *
 *   Codex (app-server): agentMessage, reasoning summary, commandExecution (exit code, output),
 *     fileChange (paths, diff), turn plan, imageView / imageGeneration, mcpToolCall, webSearch,
 *     requestUserInput questions, command / file approvals, token usage.
 *   Claude Code (stream-json + approval tool): text, tool_use / tool_result, AskUserQuestion,
 *     permission requests, usage.
 *   Cursor (ACP): agent_message_chunk, agent_thought_chunk, tool_call(_update) with diff content,
 *     plan, session/request_permission.
 *   OpenCode (server): message parts, tools, permissions.
 */
export const AGENT_EVENT_SCHEMA = 1 as const;

export type AgentEventKind = 'reasoning' | 'command' | 'file-change' | 'tool' | 'plan' | 'question' | 'image' | 'notice';
export type PlanStepStatus = 'pending' | 'in_progress' | 'completed' | 'failed' | 'skipped' | 'stopped';
export type PlanStep = {
  id?: string;
  text: string;
  status: PlanStepStatus;
  /** Optional short label from runtimes that provide one (e.g. Claude Code activeForm). */
  activeText?: string;
};

export type AgentEvent = {
  schema: typeof AGENT_EVENT_SCHEMA;
  id: string;
  kind: AgentEventKind;
  runtime: string | null;
  title: string;
  /** As the runtime reported it (completed, failed, declined, answered, dismissed, …). */
  status: string;
  text: string;
  command?: string;
  /** The command's own exit code; not the task's success. */
  exitCode?: number | null;
  paths?: string[];
  diff?: string;
  steps?: PlanStep[];
  image?: { path: string };
  startedAt?: number;
  endedAt?: number;
};

/** A saved tool event (the shape stored with messages); older rows have only id/name/status/target/detail. */
export type SavedToolEvent = {
  id: string;
  name: string;
  status: string;
  target: string;
  detail: string;
  kind?: string;
  command?: string;
  exitCode?: number | null;
  paths?: string[];
  steps?: PlanStep[];
  image?: { path: string };
  startedAt?: number;
  endedAt?: number;
};

const KIND: Record<string, AgentEventKind> = {
  reasoning: 'reasoning',
  command: 'command',
  file: 'file-change',
  plan: 'plan',
  question: 'question',
  image: 'image',
  notice: 'notice',
  tool: 'tool',
};

/** One saved tool event → a normalized event. Unknown or legacy rows become generic tool events. */
export function normalizeToolEvent(tool: SavedToolEvent, runtime: string | null): AgentEvent {
  const kind = KIND[tool.kind || ''] || 'tool';
  const diff = kind === 'file-change' && /^(---|\+\+\+|@@|[+-])/m.test(tool.detail) ? tool.detail : undefined;
  return {
    schema: AGENT_EVENT_SCHEMA,
    id: tool.id,
    kind,
    runtime,
    title: tool.name,
    status: tool.status,
    text: diff ? '' : tool.detail,
    ...(tool.command !== undefined ? { command: tool.command } : {}),
    ...(tool.exitCode !== undefined ? { exitCode: tool.exitCode } : {}),
    ...(tool.paths ? { paths: tool.paths } : {}),
    ...(diff ? { diff } : {}),
    ...(tool.steps ? { steps: tool.steps } : {}),
    ...(tool.image ? { image: tool.image } : {}),
    ...(typeof tool.startedAt === 'number' ? { startedAt: tool.startedAt } : {}),
    ...(typeof tool.endedAt === 'number' ? { endedAt: tool.endedAt } : {}),
  };
}

/** Normalize a step status reported by any supported runtime. */
export function normalizePlanStatus(raw: unknown): PlanStepStatus {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'completed' || s === 'done') return 'completed';
  if (s === 'in_progress' || s === 'inprogress' || s === 'running' || s === 'active') return 'in_progress';
  if (s === 'failed' || s === 'error') return 'failed';
  if (s === 'skipped' || s === 'cancelled' || s === 'canceled') return 'skipped';
  if (s === 'stopped' || s === 'interrupted') return 'stopped';
  return 'pending';
}

/** Parse a full plan array from Codex, Claude Code TodoWrite, OpenCode todowrite, or Cursor ACP. */
export function normalizePlanSteps(raw: unknown): PlanStep[] | null {
  if (!Array.isArray(raw)) return null;
  const out: PlanStep[] = [];
  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i] as Record<string, unknown> | null | undefined;
    if (!entry || typeof entry !== 'object') continue;
    const statusRaw = String(entry.status ?? '').trim().toLowerCase();
    if (statusRaw === 'deleted') continue;
    const text = String(entry.content ?? entry.step ?? entry.subject ?? entry.title ?? '').trim();
    if (!text) continue;
    const id = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : undefined;
    const status = normalizePlanStatus(entry.status);
    const activeText = status === 'in_progress' && typeof entry.activeForm === 'string' && entry.activeForm.trim() && entry.activeForm.trim() !== text ? entry.activeForm.trim() : undefined;
    out.push({
      ...(id ? { id } : {}),
      text: text.slice(0, 300),
      status,
      ...(activeText ? { activeText: activeText.slice(0, 300) } : {}),
    });
  }
  return out;
}

/**
 * Stop any still-spinning task honestly when a turn ends. Never invents completion.
 * - 'failed': in_progress → failed
 * - 'stopped': in_progress → stopped
 * - 'complete': in_progress → pending (left uncompleted, no longer spinning)
 */
export function settlePlanSteps(steps: PlanStep[], outcome: 'complete' | 'stopped' | 'failed'): PlanStep[] {
  const next: PlanStepStatus = outcome === 'failed' ? 'failed' : outcome === 'stopped' ? 'stopped' : 'pending';
  return steps.map((step) => (step.status === 'in_progress' ? { ...step, status: next } : step));
}

/** Format plan text as plain lines for logs/handoffs. */
export const formatPlanText = (steps: PlanStep[]) => steps.map((s) => `${s.status}: ${s.text}`).join('\n');

/**
 * Stateful updater for Claude Code's task tools (`TaskCreate`, `TaskUpdate`, `TaskList`).
 * Returns a new list when the tool changed tasks, or null if the call did not match.
 */
export function applyTaskToolUpdate(
  current: PlanStep[],
  toolName: string,
  input: Record<string, unknown>,
  fallbackId: string,
  /** The list as the session left it: a continued session goes on with its earlier tasks. */
  known: PlanStep[] = [],
): { steps: PlanStep[]; createdId?: string } | null {
  if (toolName === 'TaskCreate') {
    const text = String(input.subject ?? input.content ?? input.title ?? '').trim();
    if (!text) return null;
    const activeText = typeof input.activeForm === 'string' && input.activeForm.trim() ? input.activeForm.trim() : undefined;
    const status = input.status ? normalizePlanStatus(input.status) : 'pending';
    const id = typeof input.id === 'string' && input.id.trim() ? input.id.trim() : fallbackId;
    const exists = current.some((s) => s.id === id);
    const next: PlanStep = { id, text: text.slice(0, 300), status, ...(activeText ? { activeText: activeText.slice(0, 300) } : {}) };
    return { steps: exists ? current.map((s) => (s.id === id ? next : s)) : [...current, next], createdId: id };
  }
  if (toolName === 'TaskUpdate') {
    const taskId = String(input.taskId ?? input.id ?? '').trim();
    if (!taskId) return null;
    const rawStatus = typeof input.status === 'string' ? input.status.trim().toLowerCase() : '';
    if (rawStatus === 'deleted') return { steps: current.filter((s) => s.id !== taskId) };
    const i = current.findIndex((s) => s.id === taskId);
    const subject = typeof input.subject === 'string' && input.subject.trim() ? input.subject.trim().slice(0, 300) : undefined;
    const activeText = typeof input.activeForm === 'string' && input.activeForm.trim() ? input.activeForm.trim().slice(0, 300) : undefined;
    if (i >= 0) {
      const nextStatus = rawStatus ? normalizePlanStatus(rawStatus) : current[i].status;
      const nextText = subject ?? current[i].text;
      const nextActive = nextStatus === 'in_progress' ? activeText ?? current[i].activeText : undefined;
      const updated: PlanStep = {
        ...(current[i].id ? { id: current[i].id } : {}),
        text: nextText,
        status: nextStatus,
        ...(nextActive && nextActive !== nextText ? { activeText: nextActive } : {}),
      };
      return { steps: current.map((s, idx) => (idx === i ? updated : s)) };
    }
    if (known.some((s) => s.id === taskId)) {
      const open = known
        .filter((s) => s.id === taskId || !(s.status === 'completed' || s.status === 'skipped'))
        .filter((s) => !current.some((c) => c.id === s.id))
        .map((s): PlanStep => (s.status === 'completed' || s.status === 'skipped' ? s : { id: s.id, text: s.text, status: 'pending' }));
      return applyTaskToolUpdate([...open, ...current], toolName, input, fallbackId);
    }
    // A task nobody named is not shown under a made-up name.
    if (!subject) return null;
    return {
      steps: [
        ...current,
        {
          id: taskId,
          text: subject,
          status: rawStatus ? normalizePlanStatus(rawStatus) : 'pending',
          ...(activeText ? { activeText } : {}),
        },
      ],
    };
  }
  return null;
}

/** Rebind a pending task's temporary tool ID to the real task ID returned in `TaskCreate`'s result (e.g. "Task #3 created"). */
export function rebindTaskId(steps: PlanStep[], tempId: string, resultText: string): PlanStep[] {
  const m = /\bTask\s+#?([A-Za-z0-9_-]+)\s+created\b/i.exec(resultText) || /"id"\s*:\s*"?([A-Za-z0-9_-]+)"?/.exec(resultText);
  if (!m) return steps;
  const realId = m[1];
  if (realId === tempId || steps.some((s) => s.id === realId)) return steps;
  return steps.map((s) => (s.id === tempId ? { ...s, id: realId } : s));
}

/** Plan text in the "status: step" form some runtimes stream, parsed only when it matches exactly. */
export function parsePlanSteps(text: string): PlanStep[] | undefined {
  const lines = text.split('\n').filter((l) => l.trim());
  const steps = lines.map((l) => l.match(/^(pending|in_progress|inProgress|completed|failed|skipped|stopped|cancelled|canceled):\s*(.+)$/));
  if (!lines.length || steps.some((m) => !m)) return undefined;
  return steps.map((m) => ({ text: m![2], status: normalizePlanStatus(m![1]) }));
}

/**
 * What a future orchestrator needs from a stretch of conversation, built from normalized events
 * only. Commands' exit codes are evidence about commands, not about the task.
 */
export function executionSummary(events: AgentEvent[]) {
  const commands = events.filter((e) => e.kind === 'command').map((e) => ({ command: e.command || e.title, exitCode: e.exitCode ?? null, status: e.status }));
  const plan = [...events].reverse().find((e) => e.kind === 'plan' && e.steps)?.steps || null;
  return {
    filesChanged: [...new Set(events.filter((e) => e.kind === 'file-change').flatMap((e) => e.paths || []))],
    commands,
    failedCommands: commands.filter((c) => typeof c.exitCode === 'number' && c.exitCode !== 0).length,
    decisions: events.filter((e) => e.kind === 'question').map((e) => e.text),
    plan,
    planProgress: plan ? { done: plan.filter((s) => s.status === 'completed').length, total: plan.length } : null,
    images: events.filter((e) => e.kind === 'image' && e.image).map((e) => e.image!.path),
  };
}
