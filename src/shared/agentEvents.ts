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
export type PlanStep = { text: string; status: 'pending' | 'in_progress' | 'completed' };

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
  };
}

/** Plan text in the "status: step" form some runtimes stream, parsed only when it matches exactly. */
export function parsePlanSteps(text: string): PlanStep[] | undefined {
  const lines = text.split('\n').filter((l) => l.trim());
  const steps = lines.map((l) => l.match(/^(pending|in_progress|inProgress|completed):\s*(.+)$/));
  if (!lines.length || steps.some((m) => !m)) return undefined;
  return steps.map((m) => ({ text: m![2], status: (m![1] === 'inProgress' ? 'in_progress' : m![1]) as PlanStep['status'] }));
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
