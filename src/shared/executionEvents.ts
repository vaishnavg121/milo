/**
 * Multi-agent execution events (v0.10.3 foundation). An append-only, local log of what happened
 * to a conversation's work, whichever agent did it: small typed facts, never prompt or reply text.
 * Future Auto Mode reads this to know who did what and when; today Milo only writes and shows it.
 */
export const EXECUTION_EVENT_TYPES = [
  'execution.started',
  'execution.finished',
  'permission.requested',
  // Allowed by the approval level in Settings, without a card.
  'permission.automatic',
  'input.requested',
  'handoff.approved',
  'handoff.delivered',
  'lease.acquired',
  'lease.released',
  'lease.taken-over',
  'recovery.interrupted',
  'project.refreshed',
] as const;
export type ExecutionEventType = (typeof EXECUTION_EVENT_TYPES)[number];

export type ExecutionEvent = {
  seq: number;
  executionId: string | null;
  chatId: string;
  workspaceId: string | null;
  at: string;
  /** Who acted: a runtime id, "user" or "milo". */
  actor: string;
  type: ExecutionEventType;
  detail: Record<string, string | number | boolean | null>;
};
