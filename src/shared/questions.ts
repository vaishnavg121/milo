/**
 * Native agent questions (v0.10.2). Only questions a runtime asks through its documented
 * interface become interactive: Codex `item/tool/requestUserInput` and Claude Code's
 * `AskUserQuestion` tool. Ordinary assistant text that lists options never does.
 */
export type QuestionOption = { label: string; description: string };
export type QuestionItem = {
  /** The runtime's own question id (Codex) or its position (Claude Code, which keys answers by text). */
  id: string;
  header: string;
  question: string;
  options: QuestionOption[];
  /** More than one option may be chosen. */
  multiple: boolean;
  /** A typed answer is allowed instead of (or without) options. */
  allowOther: boolean;
  /** The answer is sensitive: never shown back in history. */
  secret: boolean;
};
export type AgentQuestion = {
  id: string;
  runtime: 'codex' | 'claude-code';
  /** The native request this answers (Codex item id, Claude tool-use id). */
  nativeRequestId: string;
  items: QuestionItem[];
  receivedAt: string;
};
export type QuestionAnswers = Record<string, string[]>;

/** Every problem with a set of answers, or none. Answers must match what was asked. */
export function validateAnswers(items: QuestionItem[], answers: QuestionAnswers): string[] {
  const errors: string[] = [];
  for (const item of items) {
    const given = (answers[item.id] || []).map((a) => a.trim()).filter(Boolean);
    if (!given.length) {
      errors.push(`Answer “${item.header || item.question}”.`);
      continue;
    }
    if (!item.multiple && given.length > 1) errors.push(`Choose one answer for “${item.header || item.question}”.`);
    const labels = new Set(item.options.map((o) => o.label));
    const free = given.filter((a) => !labels.has(a));
    if (free.length && !item.allowOther) errors.push(`“${free[0].slice(0, 40)}” is not one of the options for “${item.header || item.question}”.`);
    if (given.some((a) => a.length > 4000)) errors.push('An answer is too long.');
  }
  for (const key of Object.keys(answers)) if (!items.some((i) => i.id === key)) errors.push(`Unexpected answer “${key}”.`);
  return errors;
}

/** A readable record of the decision for the conversation and for handoffs (secret answers hidden). */
export function answerSummary(items: QuestionItem[], answers: QuestionAnswers | null) {
  if (!answers) return items.map((i) => `${i.question} → (not answered: dismissed)`).join('\n');
  return items.map((i) => `${i.question} → ${i.secret ? '(answer hidden)' : (answers[i.id] || []).join(', ')}`).join('\n');
}

/** Claude Code `AskUserQuestion` input → question items (1–4 questions, 2–4 options each, per its documentation). */
export function claudeQuestionItems(input: Record<string, unknown>): QuestionItem[] | null {
  const raw = input.questions;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 4) return null;
  const items: QuestionItem[] = [];
  for (const [index, q] of raw.entries()) {
    if (!q || typeof q !== 'object') return null;
    const { question, header, options, multiSelect } = q as Record<string, unknown>;
    if (typeof question !== 'string' || !question.trim() || !Array.isArray(options) || options.length < 2 || options.length > 4) return null;
    const parsed = options.map((o) => (o && typeof o === 'object' && typeof (o as any).label === 'string' ? { label: String((o as any).label), description: String((o as any).description || '') } : null));
    if (parsed.some((o) => !o)) return null;
    // Claude Code documents an "Other" answer supplied by the host, sent as the typed text.
    items.push({ id: String(index), header: String(header || '').slice(0, 40), question, options: parsed as QuestionOption[], multiple: multiSelect === true, allowOther: true, secret: false });
  }
  return items;
}

/** Claude Code's documented answer: the original questions plus `answers` keyed by question text; several labels joined with ", ". */
export function claudeAnswerInput(input: Record<string, unknown>, items: QuestionItem[], answers: QuestionAnswers) {
  return { ...input, answers: Object.fromEntries(items.map((i) => [i.question, (answers[i.id] || []).join(', ')])) };
}

/** Codex `item/tool/requestUserInput` params → question items. */
export function codexQuestionItems(params: any): QuestionItem[] | null {
  if (!params || !Array.isArray(params.questions) || !params.questions.length) return null;
  return params.questions.map((q: any) => ({
    id: String(q.id),
    header: String(q.header || '').slice(0, 60),
    question: String(q.question || ''),
    options: Array.isArray(q.options) ? q.options.map((o: any) => ({ label: String(o.label), description: String(o.description || '') })) : [],
    multiple: false,
    // Without options, a typed answer is the only way to answer.
    allowOther: Boolean(q.isOther) || !Array.isArray(q.options) || q.options.length === 0,
    secret: Boolean(q.isSecret),
  }));
}

/** Codex's documented response: `{ answers: { [questionId]: { answers: string[] } } }`. */
export const codexAnswerResponse = (answers: QuestionAnswers) => ({
  answers: Object.fromEntries(Object.entries(answers).map(([id, values]) => [id, { answers: values }])),
});
