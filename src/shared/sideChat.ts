/**
 * Side Chat (v0.10.4): a separate conversation linked to a main conversation, with its own agent,
 * model, native session, draft and history. It reads the main conversation through Milo's context
 * engine and runs advisory only, in the runtime's own read-only (Chat) mode: it can read the project
 * but not change it. Nothing it says goes to the main conversation unless you send it there.
 */
import type { HandoffLayer } from './handoff';

/** Codex, Claude Code and Cursor keep independent sessions per conversation. OpenCode and Antigravity cannot run a side session here (see SIDE_RUNTIME_REASON). */
export const SIDE_RUNTIMES = ['codex', 'claude-code', 'cursor'] as const;
export type SideRuntime = (typeof SIDE_RUNTIMES)[number];
export const SIDE_RUNTIME_REASON: Record<'opencode' | 'antigravity', string> = {
  opencode: 'Free models and OpenCode work in one conversation per project at a time, so a side chat would stop the main one. Choose Codex, Claude Code or Cursor here.',
  antigravity: 'Coding with Antigravity is not available in Milo yet.',
};

/**
 * follow: before each question, what happened in the main conversation since the last one;
 * snapshot: the main conversation as it was when you froze it, sent once;
 * custom: the messages and layers you picked, sent once;
 * independent: no main-conversation context.
 */
export type SideContextMode = 'follow' | 'snapshot' | 'custom' | 'independent';

export type SideChatConfig = {
  mode: SideContextMode;
  /** Context size for the first package (Follow) and for Snapshot: Maximum or Smart. */
  strategy: 'maximum' | 'smart';
  /** Follow: the last main-conversation message the side agent has received. */
  syncedMessageId: string | null;
  syncedAt: string | null;
  /** Follow: where the queued (not yet delivered) package syncs to. */
  pendingSyncTo: { messageId: string | null; at: string } | null;
  /** Snapshot and Custom: the frozen package, until it has been sent. */
  frozen: { text: string; at: string; sent: boolean } | null;
  custom: { messageIds: string[]; layers: HandoffLayer[] } | null;
};

export const DEFAULT_SIDE_CONFIG: SideChatConfig = {
  mode: 'follow',
  strategy: 'maximum',
  syncedMessageId: null,
  syncedAt: null,
  pendingSyncTo: null,
  frozen: null,
  custom: null,
};

export type SideChatSummary = {
  id: string;
  parentId: string;
  title: string;
  runtime: string;
  mode: SideContextMode;
  syncedAt: string | null;
  updatedAt: string;
  messageCount: number;
};

export type SideContextPreview = {
  mode: SideContextMode;
  /** What the side agent receives with the next question, or null when there is nothing new. */
  text: string | null;
  tokens: number;
  budgetTokens: number;
  /** In plain words: what is included and what is not. */
  summary: string;
  newMessages: number;
  mainBusy: string | null;
  warnings: string[];
};

export interface SideChatOperations {
  'sidechat.list': { input: { parentId: string }; output: SideChatSummary[] };
  'sidechat.create': { input: { parentId: string; runtime: SideRuntime }; output: SideChatSummary };
  'sidechat.configure': {
    input: { id: string; mode?: SideContextMode; strategy?: 'maximum' | 'smart'; custom?: { messageIds: string[]; layers: HandoffLayer[] }; workspaceId?: string };
    output: SideChatSummary;
  };
  'sidechat.inspect': { input: { id: string; workspaceId?: string }; output: SideContextPreview };
  'sidechat.prepare': { input: { id: string; workspaceId?: string }; output: SideContextPreview };
  'sidechat.promote': { input: { id: string }; output: { id: string } };
}

/** Quick prompts offered with an excerpt sent to Side Chat (v0.10.6); nothing is sent automatically. */
export const ASK_PROMPTS: [label: string, prompt: string][] = [
  ['Explain', 'Explain the attached text.'],
  ['Simplify', 'Explain the attached text more simply.'],
  ['Example', 'Give me a concrete example of what the attached text says.'],
  ['Check correctness', 'Check the attached text for mistakes or claims that may be wrong.'],
  ['Prerequisites', 'What should I understand first to follow the attached text?'],
];

/** Add to an existing draft without replacing it. */
export function appendToDraft(draft: string, addition: string) {
  const d = draft.replace(/\s+$/, '');
  return d ? `${d}\n\n${addition}` : addition;
}
