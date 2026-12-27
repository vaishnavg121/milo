/**
 * Jev (TypeSafe) decision evaluations. Jev scores supplied state against structured questions;
 * it does not write code, plans or summaries, and its probabilities are not correctness.
 * Contracts: docs.typesafe.ai and https://api.typesafe.ai/openapi.json (read 2026-11-27);
 * Vercel AI Gateway's TypeSafe-compatible route (vercel.com/docs/ai-gateway/sdks-and-apis/typesafe).
 */
export type JevProvider = 'typesafe' | 'vercel-gateway';

export const JEV_PROVIDERS: Record<
  JevProvider,
  { label: string; baseUrl: string; defaultModel: string; models: string[]; docs: string; keys: string; contextTokens: number; pricing: string }
> = {
  typesafe: {
    label: 'TypeSafe (direct)',
    baseUrl: 'https://api.typesafe.ai',
    defaultModel: 'jev-1.14.0',
    models: ['jev-1.14.0', 'jev-1.13.0', 'jev-latest', 'jev-preview'],
    docs: 'https://docs.typesafe.ai/',
    keys: 'https://console.typesafe.ai/keys',
    // docs.typesafe.ai/pricing (2026-11-27): 64k per request, 32k per question.
    contextTokens: 64_000,
    pricing: '$0.042 per million input tokens; output tokens are free (docs.typesafe.ai/pricing)',
  },
  'vercel-gateway': {
    label: 'Vercel AI Gateway',
    // The gateway's TypeSafe-compatible route keeps TypeSafe's request and answer shapes.
    baseUrl: 'https://ai-gateway.vercel.sh/typesafe',
    // The gateway documents only the unversioned id; /v1/models (Test connection) lists what it really offers.
    defaultModel: 'typesafe-ai/jev',
    models: ['typesafe-ai/jev'],
    docs: 'https://vercel.com/docs/ai-gateway/sdks-and-apis/typesafe',
    keys: 'https://vercel.com/docs/ai-gateway/authentication',
    // vercel.com/ai-gateway/models/jev (2026-11-27): 32,000-token context.
    contextTokens: 32_000,
    pricing: '$0.042 per million input tokens as listed by Vercel; the gateway reports each request’s actual cost',
  },
};

/** Published input price for Jev 1.13/1.14: $0.042 per million input tokens; output tokens are free. */
export const JEV_INPUT_USD_PER_MTOK = 0.042;

export type JevQuestion =
  | { type: 'noul'; instructions: string; criteria?: { true: string; false: string } }
  | { type: 'choice'; instructions?: string; criteria: Record<string, string> }
  | { type: 'score'; instructions?: string; criteria: string[] };

export type JevQuestions = Record<string, JevQuestion>;

/** One normalized answer. Provider statistics keep their own names; nothing is relabelled as "correctness". */
export type JevAnswer =
  | { type: 'noul'; probabilityYes: number }
  | { type: 'choice'; choice: string; confidence: number | null; probabilities: Record<string, number> }
  | { type: 'score'; score: number; confidence: number | null; probabilities: Record<string, number>; legend: Record<string, string> };

export type JevResult = {
  id: string;
  at: string;
  provider: JevProvider;
  /** The model the provider reports it used (e.g. jev-1.14.0). */
  model: string;
  answers: Record<string, JevAnswer>;
  usage: { inputTokens: number | null; outputTokens: number | null };
  /** Reported by the gateway when it reports it; otherwise estimated from the published price. */
  costUsd: { value: number; source: 'provider' | 'estimate' } | null;
  latencyMs: number;
  validation: { ok: boolean; errors: string[] };
  /** The response as received, with anything secret-looking redacted. */
  raw: string;
  templateId: string | null;
  templateVersion: number | null;
};

export type Picker = 'jev' | 'milo';
export type JevStatus = {
  provider: JevProvider;
  model: string;
  keyPresent: boolean;
  /** Who picks the agents in Milo mode: the user's choice, or Jev as soon as there is a key. Without a key always Milo. */
  picker: Picker;
  verifiedAt: string | null;
  verifiedModel: string | null;
  lastError: string;
  usage: { evaluations: number; inputTokens: number; costUsd: number };
};

export type JevJournalEntry = {
  id: string;
  at: string;
  provider: JevProvider;
  model: string;
  decisionType: string;
  templateId: string | null;
  templateVersion: number | null;
  /** Never the state itself unless the user chose to save it: a hash and size. */
  stateRef: { sha256: string; chars: number; saved: string | null };
  questions: JevQuestions;
  answers: Record<string, JevAnswer> | null;
  usage: JevResult['usage'] | null;
  costUsd: JevResult['costUsd'];
  latencyMs: number | null;
  valid: boolean;
  error: string;
};

export type JevTemplate = { id: string; version: number; title: string; purpose: string; decisionType: string; exampleState: string; questions: JevQuestions };

export interface JevOperations {
  'jev.status': { input: undefined; output: JevStatus };
  'jev.configure': { input: { provider: JevProvider; model: string }; output: JevStatus };
  'jev.saveKey': { input: { key: string }; output: JevStatus };
  'jev.removeKey': { input: undefined; output: JevStatus };
  'jev.picker': { input: { picker: Picker }; output: JevStatus };
  'jev.test': { input: undefined; output: { status: JevStatus; result: JevResult | null; models: string[] } };
  'jev.evaluate': {
    input: { requestId: string; state: string; questions: JevQuestions; decisionType?: string; templateId?: string; templateVersion?: number; saveState?: boolean };
    output: JevResult;
  };
  'jev.cancel': { input: { requestId: string }; output: boolean };
  'jev.journal': { input: { action: 'list' } | { action: 'delete'; id: string } | { action: 'clear' }; output: JevJournalEntry[] };
}

/**
 * Experimental templates (versioned, editable in the Playground). They explore decisions for a
 * future Auto Mode; nothing acts on their answers.
 */
export const JEV_TEMPLATES: JevTemplate[] = [
  {
    id: 'task-classification', version: 1, title: 'Task classification', decisionType: 'classification',
    purpose: 'What kind of work is this request?',
    exampleState: 'User objective: "The login page throws a 500 after the session cookie expires. Find out why and fix it, with a test."',
    questions: {
      category: { type: 'choice', instructions: 'Which category best describes the user objective?', criteria: {
        question: 'A general question that needs an answer, not work.', planning: 'Planning or scoping work.', architecture: 'Architecture or design decisions.',
        implementation: 'Building a new feature.', debugging: 'Finding and fixing a defect.', refactoring: 'Restructuring code without changing behaviour.',
        review: 'Reviewing existing work.', testing: 'Writing or running tests.', documentation: 'Writing documentation.', research: 'Researching options or facts.',
        security: 'A security review or security-sensitive change.', mixed: 'Several of these at once.', insufficient: 'The objective does not say enough to tell.' } },
    },
  },
  {
    id: 'task-complexity', version: 1, title: 'Task complexity', decisionType: 'complexity',
    purpose: 'How much work does this look like, under an explicit rubric? (Not mapped to models.)',
    exampleState: 'User objective: "Add a dark-mode toggle to the settings page and remember the choice." Project: React app, about 40 components.',
    questions: {
      complexity: { type: 'score', instructions: 'Rate the expected complexity of the objective.', criteria: [
        'Trivial: one small, local change.', 'Small: a few related changes in one area.', 'Moderate: several files or one subsystem, some design.',
        'Large: several subsystems, migrations or careful sequencing.', 'Very large: cross-cutting, risky, or needs decomposition.'] },
    },
  },
  {
    id: 'agent-suitability', version: 1, title: 'Agent suitability', decisionType: 'suitability',
    purpose: 'Which eligible candidate fits, if any? The candidates come from Milo’s eligibility check.',
    exampleState: 'Objective: review a pull request for security issues (read-only). Eligible candidates: codex (Chat and Work), cursor (Chat only, read-only).',
    questions: {
      candidate: { type: 'choice', instructions: 'Which candidate is most suitable for the objective, given only the listed capabilities?', criteria: {
        codex: 'Codex: Chat and Work modes, sandboxed edits with approval.', cursor: 'Cursor: Chat mode only (read-only).', abstain: 'None of them, or not enough information to choose.' } },
    },
  },
  {
    id: 'planning', version: 1, title: 'Planning requirements', decisionType: 'planning',
    purpose: 'Is a separate plan or clarification needed? A generative agent writes the plan.',
    exampleState: 'User objective: "Make the app faster."',
    questions: {
      needs_plan: { type: 'noul', instructions: 'A separate written plan would help before any code changes.' },
      needs_clarification: { type: 'noul', instructions: 'The objective is too vague to start without asking the user something.' },
      parallel_parts: { type: 'noul', instructions: 'The work has parts that could be done independently.' },
    },
  },
  {
    id: 'context-sufficiency', version: 1, title: 'Context sufficiency', decisionType: 'context-sufficiency',
    purpose: 'Does a handoff package give the next agent what it needs? Jev only sees what is supplied.',
    exampleState: '[Paste a handoff package from Review context in the picker.]',
    questions: {
      instructions_present: { type: 'noul', instructions: 'The package states the user’s important instructions and constraints.' },
      state_explained: { type: 'noul', instructions: 'The package explains the current project state.' },
      done_vs_remaining: { type: 'noul', instructions: 'Completed work is clearly distinguishable from remaining work.' },
      evidence_missing: { type: 'noul', instructions: 'Important evidence (for example test results) appears to be missing.' },
      enough_to_continue: { type: 'noul', instructions: 'A new agent could continue the task from this package alone.' },
      redundant: { type: 'noul', instructions: 'The package is unnecessarily redundant.' },
    },
  },
  {
    id: 'context-strategy', version: 1, title: 'Context strategy', decisionType: 'context-strategy',
    purpose: 'Which transfer strategy fits this switch? Nothing is applied automatically.',
    exampleState: 'Switching from Codex to Claude Code. Claude Code has no earlier session in this conversation. Conversation: 64 messages, about 30k tokens; destination window unknown.',
    questions: {
      strategy: { type: 'choice', instructions: 'Which context strategy is most appropriate?', criteria: {
        maximum: 'Maximum Context: as much original history as fits.', smart: 'Smart Context: compact, deduplicated package.',
        incremental: 'Incremental Context: only what the destination session has not seen.', more_needed: 'More context must be gathered first.',
        no_handoff: 'No handoff is needed.', insufficient: 'Not enough information to decide.' } },
    },
  },
  {
    id: 'progress', version: 1, title: 'Progress evaluation', decisionType: 'progress',
    purpose: 'Did a turn make real progress? Uses supplied evidence only.',
    exampleState: 'Objective: add input validation with tests. Agent says: "Done, all tests pass." Evidence: test run output shows 2 failures.',
    questions: {
      progress: { type: 'noul', instructions: 'Meaningful progress toward the objective happened.' },
      blocked: { type: 'noul', instructions: 'The agent appears blocked.' },
      verified: { type: 'noul', instructions: 'The supplied evidence verifies the agent’s claims.' },
      more_work: { type: 'noul', instructions: 'More work is required before the objective is met.' },
    },
  },
  {
    id: 'independent-review', version: 1, title: 'Independent review', decisionType: 'review',
    purpose: 'Should another authorized agent look at this work? Not a substitute for review or tests.',
    exampleState: 'Change: rewrote the payment retry logic (6 files). Tests: 41 passed. No second reviewer yet.',
    questions: { review: { type: 'noul', instructions: 'An independent review by another agent would be worthwhile before finishing.' } },
  },
  {
    id: 'recovery', version: 1, title: 'Recovery and handoff', decisionType: 'recovery',
    purpose: 'After a failure, what next? An experimental choice; Milo enforces what is allowed.',
    exampleState: 'Codex stopped with "Usage limit reached; resets in 2 h". Task half done. Claude Code is connected; Cursor is Chat only.',
    questions: {
      next: { type: 'choice', instructions: 'What is the most appropriate next step?', criteria: {
        continue: 'Continue with the current agent.', wait: 'Wait for the reported reset.', retry: 'Retry now.', clarify: 'Ask the user for clarification.',
        other_agent: 'Propose another eligible agent.', verify: 'Propose additional verification.', stop: 'Stop.' } },
    },
  },
];
