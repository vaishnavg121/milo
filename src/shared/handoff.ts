import type { CodingRuntime } from './antigravity';
import type { MemoryPreview } from './projectMemory';

/**
 * How much context a handoff carries (v0.10.0). Maximum is the default: as much of the original
 * conversation as the destination's real context window allows, compressing the oldest parts
 * visibly instead of dropping them silently.
 */
export type HandoffStrategy = 'maximum' | 'notebook' | 'smart' | 'incremental' | 'custom';
export const HANDOFF_STRATEGIES: { id: HandoffStrategy; label: string; description: string }[] = [
  { id: 'maximum', label: 'Maximum context', description: 'Everything that fits the destination’s context window, original wording first; older parts are shortened visibly, never dropped silently.' },
  { id: 'notebook', label: 'Notebook', description: 'About a page: your rules and decisions, a short note for each answer, and the last exchange. Milo adds the older parts that fit your next message, and the agent can look up the rest.' },
  { id: 'smart', label: 'Smart context', description: 'A compact package: your words verbatim, agent replies shortened to their results, duplicates removed.' },
  { id: 'incremental', label: 'Incremental', description: 'Only what the destination’s own session has not seen yet.' },
  { id: 'custom', label: 'Custom', description: 'Choose the layers and the budget yourself.' },
];
/** The layers of a handoff package, in priority order (A–G). */
/**
 * The largest package Milo sends with one message, in characters. Codex refuses a message over
 * 1,048,576 characters; the user's own message and attachments need part of that. Anything beyond
 * stays readable in the conversation record.
 */
export const MAX_HANDOFF_CHARS = 900_000;
/** Assumed until an agent reports its own window for a model (after its first reply Milo uses the real one). */
export const ASSUMED_WINDOW: Partial<Record<CodingRuntime, number>> = { codex: 200_000, 'claude-code': 200_000, cursor: 128_000 };
export const HANDOFF_LAYERS = ['objective', 'history', 'checkpoint', 'project', 'evidence', 'attachments', 'sync'] as const;
export type HandoffLayer = (typeof HANDOFF_LAYERS)[number];
export const HANDOFF_LAYER_LABEL: Record<HandoffLayer, string> = {
  objective: 'A · Objective and your instructions',
  history: 'B · Conversation history',
  checkpoint: 'C · Checkpoint: tool activity and incomplete operations',
  project: 'D · Project state (Git paths and status)',
  evidence: 'E · Evidence: results the agents reported',
  attachments: 'F · Attachments (listed)',
  sync: 'G · Native session sync (send only what its session has not seen)',
};
export type HandoffOptions = {
  strategy?: HandoffStrategy;
  /** Custom: the layers to include. */
  layers?: HandoffLayer[];
  /** Custom: the budget, capped at the destination's usable window. */
  budgetTokens?: number;
  /** Custom: only these messages (when given). */
  messageIds?: string[];
  /** Let the destination read the whole conversation from a file when it needs more (default: yes). */
  record?: boolean;
  /** Custom: extra continuation instructions from the user, sent verbatim with their instructions. */
  note?: string;
  /** The model that goes on there, when the user picked one: “service/model” for OpenCode. */
  model?: string;
};
export type HandoffBudget = {
  /** Tokens the package may use. */
  tokens: number;
  /** The destination model's context window, when its runtime reported one. */
  contextWindow: number | null;
  /** Where the window (or the fallback) came from, in plain words. */
  source: string;
  /** Share of the window kept free for the destination's own instructions, tools and reply. */
  headroom: number;
};

/**
 * A context checkpoint: what another agent needs to continue this conversation's task, built from
 * recorded facts (messages, tool events, Git, editor state) rather than from an AI summary.
 * Versioned so a future orchestrator (Jev) can read it.
 */
export type ContextCheckpoint = {
  /** 2 (v0.10.0): strategy, layers, evidence, compression; 1 had none of these. */
  schemaVersion: 2;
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
  strategy: HandoffStrategy;
  layers: HandoffLayer[];
  /** Messages in the package, oldest first. `form` says whether a message is the original wording. */
  recent: { id: string; role: string; runtime: string | null; model: string | null; at: string; text: string; form: 'verbatim' | 'shortened'; n?: number; line?: number }[];
  /** Earlier user requests, first line only, when the full messages did not fit. */
  earlier: string[];
  /** What was corrected, turned down, decided and left open, as Milo keeps it for the conversation. */
  ledger?: string[];
  /** Notebook: one short note for each turn instead of its messages, and how many older ones are left out. */
  notes?: { lines: string[]; left: number };
  /** The whole conversation in a file the destination may read (never the parts the user left out). */
  record?: { file: string; messages: number; lines: number } | null;
  /** What the recent commands printed and the recent edits changed, as far as it fits. */
  workOutput?: { runtime: string | null; title: string; text: string }[];
  /** The attached documents themselves (text, and paths of read-only copies). */
  documents?: string;
  /** Side Chat: what the main conversation's agent is doing at this moment. */
  live?: string;
  /** The destination is this conversation's own agent, whose earlier session could not be reopened. */
  recovery?: boolean;
  /** Recorded tool activity (what tools reported), newest last. */
  toolActivity: { runtime: string | null; name: string; status: string }[];
  /** Turns that ended early (stopped or failed): their last operations may be incomplete. */
  uncertain: string[];
  git: { branch: string; head: string | null; files: { path: string; status: string; sensitive: boolean }[]; truncated: boolean } | null;
  /** v0.10.3: Milo's local project profile, summarised (layer D). */
  projectProfile?: { fingerprint: string; generatedAt: string; stale: boolean; lines: string[] } | null;
  /** The user's own notes for this folder. */
  projectNotes?: string[];
  /** Instructions that did not fit; the record lists all of them. */
  unlisted?: number;
  /** The destination's own session summarised itself; this repeats what is binding. */
  reminder?: boolean;
  unsavedBuffers: number;
  /** `text`: what the user quoted from the other conversation, included because it is short. */
  attachments: { name: string; kind: string; text?: string }[];
  /** Results the agents reported (tests, builds, commits, errors): reported, not re-verified by Milo. */
  evidence: { runtime: string | null; at: string; text: string }[];
  compression: { verbatim: number; shortened: number; listed: number; omitted: number; duplicates: number };
  /** v0.10.2, from structured runtime events (never parsed from prose): */
  /** Answers the user gave when an agent asked (layer A). */
  decisions?: string[];
  /** The most recent plan a runtime reported (layer C). */
  plan?: import('./agentEvents').PlanStep[] | null;
  /** Commands the runtimes ran, with the exit codes they reported (layer E). */
  commands?: { runtime: string | null; command: string; exitCode: number | null }[];
  /** Files the runtimes reported changing (layer E). */
  filesChanged?: string[];
  /** Images agents viewed or produced, by path (layer F; not sent as pixels). */
  images?: string[];
  redactions: number;
  warnings: string[];
};

export type HandoffPreview = {
  id: string;
  checkpoint: ContextCheckpoint;
  /** Exactly what the destination receives with your next message (editable before approval). */
  text: string;
  estimate: { tokens: number; method: 'estimate: characters ÷ 4'; budgetTokens: number };
  budget: HandoffBudget;
  strategy: HandoffStrategy;
  /** What Milo suggests for this destination (Incremental when it has a synchronized session). */
  suggested: HandoffStrategy;
  omitted: string[];
  /** What Milo's memory adds to that message, besides the text above. */
  memory: MemoryPreview | null;
  incremental: boolean;
  /** Why this handoff cannot go ahead right now (nothing is shared). */
  blocked: string | null;
  /** Set when the only obstacle is a turn still running: the user can stop it, or switch when it finishes. */
  busy: string | null;
};

/** Separates a delivered context block from the user's own message in what the runtime receives. */
export const HANDOFF_MARKER = '\n\n---\n\nThe user’s message:\n';
export const withContext = (context: string, message: string) => `${context}${HANDOFF_MARKER}${message}`;
/** For display: the user's own words, without a delivered context block. */
export function withoutContext(text: string): { message: string; hadContext: boolean } {
  // What stands before it always begins differently, and an earlier message quoted there can hold the marker too.
  const i = /^\[(?:From )?Milo\b/.test(text) ? text.lastIndexOf(HANDOFF_MARKER) : -1;
  return i < 0 ? { message: text, hadContext: false } : { message: text.slice(i + HANDOFF_MARKER.length), hadContext: true };
}

export type HandoffRecord = {
  id: string;
  at: string;
  from: CodingRuntime;
  to: CodingRuntime;
  incremental: boolean;
  resumed: boolean;
  strategy?: HandoffStrategy;
  estimateTokens: number;
  status: 'pending' | 'delivered' | 'discarded';
};

export interface HandoffOperations {
  'handoff.prepare': { input: { chatId: string; workspaceId?: string; runtime: CodingRuntime; options?: HandoffOptions }; output: HandoffPreview };
  /** `text`: only when the user edited it; otherwise exactly the previewed package is used. */
  'handoff.approve': { input: { id: string; text?: string }; output: { chatId: string; runtime: CodingRuntime } };
  'handoff.cancel': { input: { id: string }; output: boolean };
}
