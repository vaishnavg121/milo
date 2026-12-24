import { randomUUID } from 'node:crypto';
import { autoLabel, type AutoCandidate, type AutoPick, type AutoRuntime } from '../shared/auto';
import type { CliModel, CliRateLimit } from '../shared/runtimes';
import type { JevQuestions, JevResult } from '../shared/jev';

/** Claude Code lists aliases without a description: what each one is for, in the provider's own order. */
const CLAUDE_ABOUT: Record<string, { about: string; tier: number }> = {
  fable: { about: 'The largest Claude model: for the hardest, longest work. Uses the plan fastest.', tier: 4 },
  opus: { about: 'A very capable Claude model for complex coding and planning.', tier: 3 },
  sonnet: { about: 'A balanced Claude model for everyday coding.', tier: 2 },
  haiku: { about: 'The smallest and quickest Claude model: simple, well-described changes.', tier: 1 },
};

export function describeModel(runtime: AutoRuntime, m: CliModel): { about: string; tier: number } {
  if (runtime === 'claude-code') return CLAUDE_ABOUT[m.id] || { about: 'A Claude model.', tier: 2 };
  const small = /\b(mini|nano|fast|lite|spark|small)\b/i.test(`${m.id} ${m.name}`.replace(/[-_]/g, ' '));
  if (runtime === 'opencode') return { about: m.description || 'A free model through OpenCode.', tier: small ? 1 : 2 };
  return { about: m.description || (m.isDefault ? 'Codex’s own default model.' : 'A Codex model.'), tier: small ? 1 : m.isDefault ? 3 : 2 };
}

/** From here on a plan is left alone, so a step does not stop half way. */
const NEARLY_FULL = 97;

/**
 * Whether a service can take more work. The limits of all its accounts count together: a limit on one
 * account sends the work to another service or makes it wait, never to a second account of the same one.
 */
export function serviceUsage(limits: CliRateLimit[], now = Date.now()): { usedPercent: number | null; until: string | null } {
  const current = limits.filter((l) => !l.resetsAt || Date.parse(l.resetsAt) > now);
  const used = current.map((l) => l.usedPercent).filter((n): n is number => n !== null);
  const full = current.filter((l) => l.reached || (l.usedPercent ?? 0) >= NEARLY_FULL);
  // Every full limit has to reset before work can go on.
  const until = full.length ? full.map((l) => l.resetsAt || new Date(now + 30 * 60_000).toISOString()).sort().at(-1)! : null;
  return { usedPercent: used.length ? Math.max(...used) : null, until };
}

export type AutoTask = {
  role: 'lead' | 'worker' | 'tester';
  title: string;
  detail: string;
  difficulty: 'easy' | 'normal' | 'hard';
  /** What went wrong so far, for a fix. */
  problems: string[];
  /** Who did the work so far: a tester is best someone else. */
  builtBy: string[];
};
type Depth = 'light' | 'normal' | 'deep';

const name = (c: AutoCandidate) => `${autoLabel[c.runtime]} ${c.modelName}`;
const same = (c: AutoCandidate, key: string) => `${c.runtime}/${c.model}` === key;

/** Milo's own order, used when Jev cannot be asked or does not decide. Higher is better. */
export function ruleScore(task: AutoTask, c: AutoCandidate) {
  const want = task.role === 'lead' || task.difficulty === 'hard' || task.problems.length > 1 ? 3 : task.difficulty === 'easy' ? 2 : 3;
  let score = -Math.abs(c.tier - want);
  score -= (c.usedPercent ?? 40) / 50;
  score += Math.min(2, c.passed) * 0.3 - c.failed * 0.8;
  if (c.session) score += (c.session.contextPercent ?? 0) > 60 ? -1 : 0.4;
  if (task.role === 'tester' && task.builtBy.some((k) => same(c, k))) score -= 0.7;
  return score;
}

const depthFor = (task: AutoTask): Depth => (task.role === 'lead' || task.difficulty === 'hard' || task.problems.length ? 'deep' : task.difficulty === 'easy' ? 'light' : 'normal');

/** The nearest thinking level this model really offers; null keeps its own default. */
export function effortFor(c: Pick<AutoCandidate, 'efforts'>, depth: Depth): string | null {
  const wanted = depth === 'light' ? ['low', 'minimal'] : depth === 'deep' ? ['high'] : [];
  return wanted.find((e) => c.efforts.includes(e)) || null;
}

const describe = (c: AutoCandidate) =>
  [
    `${name(c)}. ${c.about}`,
    `Plan usage: ${c.usedPercent === null ? 'not reported' : `${Math.round(c.usedPercent)}% used`}.`,
    c.contextWindow ? `Context window: ${c.contextWindow.toLocaleString('en-US')} tokens.` : '',
    c.session ? `Already knows this work${c.session.contextPercent === null ? '' : `; its context is ${Math.round(c.session.contextPercent)}% full`}.` : 'Starts fresh.',
    c.passed || c.failed ? `In this project so far: ${c.passed} step(s) passed their checks, ${c.failed} attempt(s) failed.` : 'No results in this project yet.',
  ].filter(Boolean).join(' ');

const ROLE: Record<AutoTask['role'], string> = {
  lead: 'Lead: reads the project, plans it, writes the prompts for other agents and judges their results. It writes no code itself.',
  worker: 'Worker: does this one step in the project folder by editing files and running commands.',
  tester: 'Tester: uses the finished prototype critically, writes and runs tests, and reports problems.',
};

const CHOOSE: Record<AutoTask['role'], string> = {
  lead: 'Which option should lead this project from the first talk to the finished product? The lead decides the quality of everything: it understands what the user wants, designs the product and its look, writes detailed prompts for other agents and judges their work. Choose the strongest one for this kind of product, by judgment, design sense and clear writing. Plan usage and context matter only when little is left.',
  worker: 'Which option should do this task? Weigh the quality the task needs, above all where users see the result, then the plan usage left, the context left and the results so far. Do not spend the largest model on simple work, and do not give work that shapes the look or the core of the product to the smallest one.',
  tester: 'Which option should test this product? Weigh how carefully it finds real problems, then the plan usage left, the context left and the results so far. Do not spend the largest model on a simple product.',
};

export type Evaluate = (input: { requestId: string; state: string; questions: JevQuestions; decisionType: string }) => Promise<JevResult>;

export class AutoRouter {
  /** `evaluate` is null when there is no Jev key. */
  constructor(private evaluate: () => Evaluate | null) {}

  async pick(task: AutoTask, candidates: AutoCandidate[]): Promise<AutoPick> {
    if (!candidates.length) throw Error('No agent can take this right now.');
    const ranked = candidates.map((c, i) => ({ c, i, score: ruleScore(task, c) })).sort((a, b) => b.score - a.score || a.i - b.i);
    const rules = (why: string): AutoPick => this.result(ranked[0].c, effortFor(ranked[0].c, depthFor(task)), 'rules', why);
    if (candidates.length === 1) return rules('The only one available right now.');
    const evaluate = this.evaluate();
    if (!evaluate) return rules('Milo’s own rules (no Jev key saved).');
    const keys = new Map(candidates.map((c, i) => [`option-${i + 1}`, c]));
    // Accounts of one service are told apart by their name only, never by which one has more left.
    const twice = (c: AutoCandidate) => candidates.some((o) => o !== c && o.runtime === c.runtime && o.model === c.model);
    const questions: JevQuestions = {
      agent: {
        type: 'choice',
        instructions: CHOOSE[task.role],
        criteria: {
          ...Object.fromEntries([...keys].map(([key, c]) => [key, `${describe(c)}${twice(c) ? ` Account ${this.accountNumber(candidates, c)}.` : ''}`])),
          abstain: 'The facts do not favour any option.',
        },
      },
      thinking: {
        type: 'choice',
        instructions: 'How much thinking does this task need?',
        criteria: { light: 'Little: a small, clearly described change.', normal: 'The usual amount.', deep: 'A lot: planning, design, or a problem that already resisted a fix.' },
      },
    };
    const state = [
      `Role. ${ROLE[task.role]}`,
      `Task: ${task.title}`,
      `Difficulty as the lead sees it: ${task.difficulty}`,
      task.detail.slice(0, 6000),
      task.problems.length ? `Problems so far:\n${task.problems.map((p) => `- ${p.slice(0, 800)}`).join('\n')}` : '',
      task.role === 'tester' && task.builtBy.length ? `Built by: ${task.builtBy.join(', ')}. Someone else sees more.` : '',
    ].filter(Boolean).join('\n\n');
    let result: JevResult;
    try {
      result = await evaluate({ requestId: randomUUID(), state, questions, decisionType: `auto-${task.role}` });
    } catch (e) {
      return rules(`Milo’s own rules (Jev did not answer: ${(e as Error).message.slice(0, 160)})`);
    }
    const agent = result.answers.agent;
    if (!result.validation.ok || agent?.type !== 'choice') return rules('Milo’s own rules (Jev’s answer could not be used).');
    const order = [...keys].map(([key, c]) => ({ c, p: agent.probabilities[key] || 0, score: ruleScore(task, c) })).sort((a, b) => b.p - a.p);
    if (!keys.has(agent.choice)) return rules('Milo’s own rules (Jev had no preference).');
    // A near tie is no decision: Milo's rules choose between the two.
    const tie = Boolean(order[1] && order[0].p - order[1].p < 0.03 && order[1].score > order[0].score);
    const best = tie ? order[1] : order[0];
    const thinking = result.answers.thinking;
    const depth: Depth = thinking?.type === 'choice' && ['light', 'normal', 'deep'].includes(thinking.choice) ? (thinking.choice as Depth) : depthFor(task);
    return this.result(best.c, effortFor(best.c, depth), tie ? 'rules' : 'jev', tie ? `Jev saw almost no difference to ${name(order[0].c)}, so Milo’s own rules chose.` : `Jev’s choice among ${candidates.length} options, ${Math.round(best.p * 100)}% sure.${order[1]?.p ? ` Next was ${name(order[1].c)}, ${Math.round(order[1].p * 100)}%.` : ''}`);
  }

  private accountNumber(all: AutoCandidate[], c: AutoCandidate) {
    return [...new Set(all.filter((o) => o.runtime === c.runtime).map((o) => o.route))].indexOf(c.route) + 1;
  }

  private result(c: AutoCandidate, effort: string | null, by: AutoPick['by'], why: string): AutoPick {
    return { runtime: c.runtime, route: c.route, model: c.model, modelName: c.modelName, effort, by, why };
  }

  /** Is an answer from the user truly needed? Without Jev the lead goes on with an assumption. */
  async needsUser(statement: string, question: string): Promise<boolean> {
    const evaluate = this.evaluate();
    if (!evaluate) return false;
    try {
      const r = await evaluate({
        requestId: randomUUID(),
        state: `Project statement:\n${statement.slice(0, 8000)}\n\nThe lead agent wants to ask the user:\n${question}`,
        questions: { blocked: { type: 'noul', instructions: 'Without the user’s answer, no useful first prototype can be built, even with a sensible assumption that is easy to change later.' } },
        decisionType: 'auto-ask',
      });
      const a = r.answers.blocked;
      return r.validation.ok && a?.type === 'noul' && a.probabilityYes >= 0.7;
    } catch {
      return false;
    }
  }
}
