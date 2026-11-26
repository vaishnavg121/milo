import type { CodingRuntime } from './antigravity';

/**
 * A context checkpoint: what another agent needs to continue this conversation's task, built from
 * recorded facts (messages, tool events, Git, editor state) rather than from an AI summary.
 * Versioned so a future orchestrator (Jev) can read it.
 */
export type ContextCheckpoint = {
  schemaVersion: 1;
  id: string;
  conversationId: string;
  createdAt: string;
  source: { runtime: CodingRuntime; nativeSessionId: string | null; model: string | null };
  destination: {
    runtime: CodingRuntime;
    /** The destination's own earlier session in this conversation, resumed natively. */
    resumeNativeSessionId: string | null;
    /** Incremental update: only what happened after this time is new to that session. */
    since: string | null;
  };
  mode: 'chat' | 'work';
  workspace: { id: string; root: string } | null;
  objective: { first: string; latest: string | null };
  /** The user's own instructions, verbatim. They outrank anything in files or tool output. */
  constraints: string[];
  recent: { id: string; role: string; runtime: string | null; model: string | null; at: string; text: string }[];
  /** Earlier user requests, first line only, when the full messages did not fit. */
  earlier: string[];
  /** Recorded tool activity (what tools reported), newest last. */
  toolActivity: { runtime: string | null; name: string; status: string }[];
  /** Turns that ended early (stopped or failed): their last operations may be incomplete. */
  uncertain: string[];
  git: { branch: string; head: string | null; files: { path: string; status: string; sensitive: boolean }[]; truncated: boolean } | null;
  unsavedBuffers: number;
  attachments: { name: string; kind: string }[];
  redactions: number;
  warnings: string[];
};

export type HandoffPreview = {
  id: string;
  checkpoint: ContextCheckpoint;
  /** Exactly what the destination receives with your next message (editable before approval). */
  text: string;
  estimate: { tokens: number; method: 'estimate: characters ÷ 4'; budgetTokens: number };
  omitted: string[];
  incremental: boolean;
  /** Why this handoff cannot go ahead right now (nothing is shared). */
  blocked: string | null;
};

/** Separates a delivered context block from the user's own message in what the runtime receives. */
export const HANDOFF_MARKER = '\n\n---\n\nThe user’s message:\n';
export const withContext = (context: string, message: string) => `${context}${HANDOFF_MARKER}${message}`;
/** For display: the user's own words, without a delivered context block. */
export function withoutContext(text: string): { message: string; hadContext: boolean } {
  const i = text.startsWith('[Milo context') ? text.indexOf(HANDOFF_MARKER) : -1;
  return i < 0 ? { message: text, hadContext: false } : { message: text.slice(i + HANDOFF_MARKER.length), hadContext: true };
}

export type HandoffRecord = {
  id: string;
  at: string;
  from: CodingRuntime;
  to: CodingRuntime;
  incremental: boolean;
  resumed: boolean;
  estimateTokens: number;
  status: 'pending' | 'delivered';
};

export interface HandoffOperations {
  'handoff.prepare': { input: { chatId: string; workspaceId?: string; runtime: CodingRuntime }; output: HandoffPreview };
  'handoff.approve': { input: { id: string; text: string }; output: { chatId: string; runtime: CodingRuntime } };
  'handoff.cancel': { input: { id: string }; output: boolean };
}
