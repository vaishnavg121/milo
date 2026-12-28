/** What happens in Work when the agent of a conversation has used up its limit. */
export type LimitChoice = 'ask' | 'free' | 'agents';
/** `free` is the best free model that the project allows. The others work with the plan they are signed in to. */
export const LIMIT_HELPERS = ['free', 'codex', 'claude-code', 'cursor'] as const;
export type LimitHelper = (typeof LIMIT_HELPERS)[number];
/** `helpers`: who may take over, in this order. Only for `agents`. */
export type LimitSetting = { choice: LimitChoice; helpers: LimitHelper[] };
export const LIMIT_START: LimitSetting = { choice: 'ask', helpers: ['free'] };
export const helperName: Record<LimitHelper, string> = { free: 'Free models', codex: 'Codex', 'claude-code': 'Claude Code', cursor: 'Cursor' };
export const limitChoiceText: Record<LimitChoice, { name: string; about: string }> = {
  ask: { name: 'Stop and ask me', about: 'Nothing goes on by itself.' },
  free: { name: 'Go on with free models', about: 'The best free model for the work takes over.' },
  agents: { name: 'Go on with free models and my other agents', about: 'You choose who may take over, and in which order.' },
};
/** Who is asked, in order. */
export const helpersOf = (s: LimitSetting): LimitHelper[] => (s.choice === 'ask' ? [] : s.choice === 'free' ? ['free'] : s.helpers);

/** What Milo writes to the next agent. It is not something the user said, so the conversation shows it as Milo’s. */
export const GO_ON =
  'The agent before you reached its usage limit in the middle of this work. Go on with my latest request from where it stopped: look at the files first to see what is already done, finish the rest, and do not start over.';
export const isGoOn = (text: string) => text.trim() === GO_ON;

/** A turn that ended because the plan or the free allowance is used up. */
export const atLimit = (issue: { kind: string } | null | undefined) => Boolean(issue && ['quota', 'rate-limit', 'billing'].includes(issue.kind));

export type LimitView = {
  setting: LimitSetting;
  /** This conversation has a choice of its own. */
  own: boolean;
  usual: LimitSetting;
  /** The setting counts here: a conversation in Work with one agent. */
  work: boolean;
  /** The agent of this conversation stopped because of its limit. */
  limited: { who: string; until: string | null } | null;
  /** Milo looks for the next agent right now. */
  switching: string | null;
  /** Why nobody took over. */
  note: string;
  /** Who worked here before its limit was reached. `until`: when it goes on again, if it said so. */
  back: { who: string; until: string | null } | null;
  /** Whether free services that may learn from this project may get it. Null without a project. */
  shares: boolean | null;
  helpers: { id: LimitHelper; ready: boolean; reason: string }[];
};
type Chat = { chatId: string };
export type LimitOperations = {
  /** Without a conversation: how it starts in new ones. */
  'limits.view': { input: { chatId: string | null }; output: LimitView };
  /** `setting` null: this conversation goes by the usual choice again. */
  'limits.set': { input: { chatId: string | null; setting: LimitSetting | null }; output: LimitView };
  /** Allows free services that may learn from what they get, for this project. The same choice as in Milo mode. */
  'limits.share': { input: Chat & { share: boolean }; output: LimitView };
  /** The user lets the next one go on now. */
  'limits.go': { input: Chat; output: LimitView };
  /** Stops looking for the next one. */
  'limits.cancel': { input: Chat; output: LimitView };
  /** Back to the agent from before, or stay with the one that took over. Nothing is sent. */
  'limits.back': { input: Chat & { stay: boolean }; output: LimitView };
};
