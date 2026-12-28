import { randomUUID } from 'node:crypto';
import { autoLabel, type AutoCandidate, type AutoPick, type AutoRuntime } from '../shared/auto';
import type { CliModel, CliRateLimit } from '../shared/runtimes';
import type { JevQuestions, JevResult } from '../shared/jev';
import { WORK, type WorkKind } from '../shared/workModels';

/** Claude Code lists aliases without a description: what each one is for, in the provider's own order. */
const CLAUDE_ABOUT: Record<string, { about: string; tier: number }> = {
  fable: { about: 'The largest Claude model: for the hardest, longest work. Uses the plan fastest.', tier: 4 },
  opus: { about: 'A very capable Claude model for complex coding and planning.', tier: 3 },
  sonnet: { about: 'A balanced Claude model for everyday coding.', tier: 2 },
  haiku: { about: 'The smallest and quickest Claude model: simple, well-described changes.', tier: 1 },
};

/** What a turn takes of a plan: 0 nothing, 1 little, 2 a normal amount, 3 much, 4 so much that it is a last resort. */
export type Cost = 0 | 1 | 2 | 3 | 4;
export const COST_WORDS = ['free', 'low', 'moderate', 'high', 'very high'] as const;
export function costOf(runtime: AutoRuntime, m: Pick<CliModel, 'id' | 'name' | 'isDefault'>): Cost {
  if (runtime === 'opencode') return 0;
  const words = `${m.id} ${m.name}`.replace(/[-_]/g, ' ').toLowerCase();
  if (runtime === 'claude-code') return /fable/.test(words) ? 4 : /opus/.test(words) ? 3 : /haiku/.test(words) ? 1 : 2;
  if (/\b(astra|ultra|max|pro)\b/.test(words)) return 4;
  if (/\b(luna|mini|nano|fast|lite|spark|small)\b/.test(words)) return 1;
  if (/\bterra\b/.test(words)) return 2;
  return /\bsol\b/.test(words) || m.isDefault ? 3 : 2;
}

/** Of one family only the newest version is offered: GPT-6.2-Sol, not also GPT-6-Sol and GPT-5.6-Sol. */
export function newest<M extends Pick<CliModel, 'id'>>(models: M[]): M[] {
  const read = (m: M) => /^gpt-(\d+(?:\.\d+)?)-([a-z]+)$/i.exec(m.id);
  const best = new Map<string, number>();
  for (const m of models) {
    const v = read(m);
    if (v) best.set(v[2], Math.max(best.get(v[2]) || 0, Number(v[1])));
  }
  return models.filter((m) => {
    const v = read(m);
    return !v || Number(v[1]) === best.get(v[2]);
  });
}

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
  /** Models are good at different kinds of work. */
  work?: WorkKind;
  /** What went wrong so far, for a fix. */
  problems: string[];
  /** Who did the work so far: a tester is best someone else. */
  builtBy: string[];
  /** The step shapes the finished product, so a stronger model is worth its price. */
  matters?: boolean;
  /** It brings together what several agents built apart, which small free models rarely manage. */
  joins?: boolean;
  /** Free models began it several times and did not get through. */
  stuck?: boolean;
  /** Whoever tried it is not asked again. */
  other?: boolean;
  /** How often a model of the highest cost may still be used in this project. */
  costlyLeft?: number;
};

/** The points a free model needs before it is trusted with such work. */
const NEEDS = { easy: 60, normal: 82, hard: 90 };
/** What is assumed about a model that was never tested. */
const ASSUMED = [35, 65, 82, 92, 96];
/** One that stands in Milo's list for this work is expected to do its easy steps before it was ever tested. */
export const pointsOf = (c: Pick<AutoCandidate, 'points' | 'cost' | 'rank'>) => c.points ?? (typeof c.rank === 'number' ? 80 - 3 * c.rank : ASSUMED[c.cost]);

/**
 * The models that fit this task at a sensible price, from which Jev chooses. The cheapest that can do it is the
 * rule; a stronger one is offered from the start where the finished product gains from it, and takes over after
 * a fix that did not help. The costliest ones come last, and only a few times in a project.
 */
export function shortlist(task: AutoTask, all: AutoCandidate[]): AutoCandidate[] {
  const costly = (c: AutoCandidate) => c.cost === 4;
  const paid = task.stuck && all.some((c) => c.cost > 0 && !costly(c));
  const plain = all.filter((c) => !costly(c) && (!paid || c.cost > 0));
  if (!plain.length) return all;
  const first = (...groups: AutoCandidate[][]) => groups.find((g) => g.length) || plain;
  const cost = (...want: number[]) => plain.filter((c) => want.includes(c.cost));
  const free = (points: number) => plain.filter((c) => c.cost === 0 && pointsOf(c) >= points);
  /** Among free models alone: the ones near the best. */
  const bestFree = (from: AutoCandidate[]) => {
    const top = Math.max(...from.map(pointsOf));
    return from.filter((c) => pointsOf(c) >= top - 15);
  };
  if (plain.every((c) => c.cost === 0) && !all.some(costly)) {
    const tried = (task.other || task.problems.length > 1) && task.role === 'worker' ? plain.filter((c) => !task.builtBy.includes(`${c.runtime}/${c.model}`)) : plain;
    const from = tried.length ? tried : plain;
    return task.role === 'worker' && task.difficulty === 'easy' && !task.matters && !task.joins ? first(from.filter((c) => pointsOf(c) >= NEEDS.easy), bestFree(from)) : bestFree(from);
  }
  if (task.role === 'lead') return first(cost(2, 3), cost(1));
  if (task.role === 'tester') return first([...cost(1, 2), ...free(NEEDS.normal)], cost(3));
  if (task.other || task.problems.length > 1) {
    // One fix did not help: someone stronger than whoever tried.
    const tried = all.filter((c) => task.builtBy.includes(`${c.runtime}/${c.model}`));
    const reached = Math.max(0, ...tried.map((c) => c.cost));
    const last = reached >= 3 && (task.costlyLeft ?? 0) > 0 ? all.filter(costly) : [];
    const fresh = plain.filter((c) => !tried.includes(c));
    return first(fresh.filter((c) => c.cost > reached), last, fresh.filter((c) => c.cost === reached), fresh);
  }
  if (task.difficulty === 'hard') return first(cost(3), cost(2));
  if (task.matters) return first(cost(2, 3));
  if (task.joins) return first(cost(2), cost(3), free(NEEDS.normal), cost(1));
  if (task.difficulty === 'easy') return first(free(NEEDS.easy), cost(1), cost(2));
  return first([...cost(2), ...free(NEEDS.normal)], cost(3), cost(1));
}
type Depth = 'light' | 'normal' | 'deep';

const name = (c: AutoCandidate) => `${autoLabel[c.runtime]} ${c.modelName}`;
const same = (c: AutoCandidate, key: string) => `${c.runtime}/${c.model}` === key;

/** How good a model has to be for such work. More than that helps only a little. */
const demanding = (task: AutoTask) => task.role === 'lead' || task.difficulty === 'hard' || Boolean(task.matters) || task.problems.length > 1;
const enough = (task: AutoTask) => (demanding(task) ? 95 : task.difficulty === 'easy' && task.role === 'worker' ? 70 : 85);

/**
 * Milo's own order, used when there is no Jev or he does not decide: the expected quality in test points, less what
 * the turn costs and how far the plan is used up. Higher is better.
 */
export function ruleScore(task: AutoTask, c: AutoCandidate) {
  const points = pointsOf(c) + Math.min(2, c.passed) * 4 - c.failed * 12;
  const need = enough(task);
  let score = Math.min(points, need) + Math.max(0, points - need) * 0.25;
  // The small test is easy for strong models, so it does not show what they add to difficult work.
  score += demanding(task) ? (c.cost >= 3 ? 8 : c.cost === 2 ? 3 : 0) : -3 * c.cost;
  if (c.cost > 0) {
    const used = c.usedPercent ?? 40;
    score -= used * 0.12 + Math.max(0, used - 75) * 0.8;
    // Work is spread over the plans, so that none runs out early.
    score -= Math.min(8, c.turnsHere ?? 0);
  }
  // Whoever knows the work already does not have to read it again, until its context gets full.
  if (c.session) score += (c.session.contextPercent ?? 0) > 60 ? -15 : 10;
  // Between models that are about equally good, the place in Milo's list for this work decides.
  if (typeof c.rank === 'number') score += Math.max(0, 6 - 1.5 * c.rank);
  if (task.role === 'tester' && task.builtBy.some((k) => same(c, k))) score -= 15;
  return score;
}

/** Why Milo chose it, in the user's words. */
function ruleReason(c: AutoCandidate, all: AutoCandidate[], work?: WorkKind) {
  const facts = [
    typeof c.rank === 'number' ? (c.rank ? `number ${c.rank + 1} in the list for this work` : 'first in the list for this work') : '',
    c.points === null || c.points === undefined ? 'not tested yet' : `${c.points} of 100 test points`,
    c.cost === 0 ? 'free' : `${COST_WORDS[c.cost]} cost`,
    c.cost > 0 && c.usedPercent !== null ? `${Math.round(c.usedPercent)}% of its plan used` : '',
    c.session ? 'knows this work already' : '',
  ].filter(Boolean);
  return `Milo’s choice among ${all.length} options${work ? ` for “${WORK[work].name}”` : ''}: ${facts.join(', ')}.`;
}

const depthFor = (task: AutoTask): Depth => (task.role === 'lead' || task.difficulty === 'hard' || task.problems.length > 1 ? 'deep' : task.difficulty === 'easy' && !task.matters ? 'light' : 'normal');
/** More thinking costs more, so simple work never gets the most. */
const most = (task: AutoTask, depth: Depth): Depth => (depth === 'deep' && task.role === 'worker' && task.difficulty === 'easy' && !task.problems.length ? 'normal' : depth);

/** The nearest thinking level this model really offers; null keeps its own default. */
export function effortFor(c: Pick<AutoCandidate, 'efforts'>, depth: Depth): string | null {
  const wanted = depth === 'light' ? ['low', 'minimal'] : depth === 'deep' ? ['high'] : [];
  return wanted.find((e) => c.efforts.includes(e)) || null;
}

const describe = (c: AutoCandidate) =>
  [
    `${name(c)}. ${c.about}`,
    `Cost: ${COST_WORDS[c.cost]}. ${c.known}`,
    `Plan usage: ${c.usedPercent === null ? 'not reported' : `${Math.round(c.usedPercent)}% used`}.`,
    typeof c.rank === 'number' ? `Number ${c.rank + 1} in Milo’s list of free models for this kind of work.` : '',
    c.contextWindow ? `Context window: ${c.contextWindow.toLocaleString('en-US')} tokens.` : '',
    c.session ? `Already knows this work${c.session.contextPercent === null ? '' : `; its context is ${Math.round(c.session.contextPercent)}% full`}.` : 'Starts fresh.',
    c.passed || c.failed ? `In this project so far: ${c.passed} step(s) passed their checks, ${c.failed} attempt(s) failed.` : 'No results in this project yet, which says nothing against it.',
    c.cost > 0 && c.turnsHere !== undefined ? `This project has used ${c.turnsHere} turn(s) of ${autoLabel[c.runtime]} so far.` : '',
  ].filter(Boolean).join(' ');

const ROLE: Record<AutoTask['role'], string> = {
  lead: 'Lead: reads the project, plans it, writes the prompts for other agents and judges their results. It writes no code itself.',
  worker: 'Worker: does this one step in the project folder by editing files and running commands.',
  tester: 'Tester: uses the finished prototype critically, writes and runs tests, and reports problems.',
};

const CHOOSE: Record<AutoTask['role'], string> = {
  lead: 'Which option should lead this project from the first talk to the finished product? It understands what the user wants, designs the product and its look, writes the prompts for other agents and judges their work, so judgment, design sense and clear writing count most. It has many short turns. Where two would lead equally well, take the one that costs less or has more of its plan left.',
  worker: 'Which option should do this task? The aim is the best finished product for the least usage. Take the cheapest option that will do this task well at the first try: a failed try costs more than it saves. Take a stronger one where a little more usage clearly improves what the user finally sees and uses. Trust test points and results in this project more than general descriptions, and weigh the plan usage and the context left. Where two paid options would do it about equally well, take the one of the service that this project has used less, so that no plan runs out early.',
  tester: 'Which option should test this product? Weigh how carefully it finds real problems, then its cost, the plan usage left and the results so far. A careful cheap option is better than a costly one.',
};

export type Evaluate = (input: { requestId: string; state: string; questions: JevQuestions; decisionType: string }) => Promise<JevResult>;

export class AutoRouter {
  /** `evaluate` is null without a Jev key. Whether he picks is the choice of each project, given with each call. */
  constructor(private evaluate: () => Evaluate | null) {}

  async pick(task: AutoTask, offered: AutoCandidate[], jev = true): Promise<AutoPick> {
    const candidates = shortlist(task, offered);
    if (!candidates.length) throw Error('No agent can take this right now.');
    const ranked = candidates.map((c, i) => ({ c, i, score: ruleScore(task, c) })).sort((a, b) => b.score - a.score || a.i - b.i);
    const rules = (why = ruleReason(ranked[0].c, candidates, task.work)): AutoPick => this.result(ranked[0].c, effortFor(ranked[0].c, depthFor(task)), 'rules', why);
    const instead = (what: string) => rules(`${ruleReason(ranked[0].c, candidates, task.work)} ${what}`);
    if (candidates.length === 1) return rules(offered.length === 1 ? 'The only one available right now.' : 'The only one that fits this task at a sensible price.');
    const evaluate = jev ? this.evaluate() : null;
    if (!evaluate) return rules();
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
      task.work ? `Kind of work: ${WORK[task.work].name}` : '',
      task.joins ? 'It brings together parts that different agents built apart, so it needs an overview of all of them.' : '',
      task.matters ? 'The lead says that this step decides how good the finished product is.' : '',
      task.detail.slice(0, 6000),
      task.problems.length ? `Problems so far:\n${task.problems.map((p) => `- ${p.slice(0, 800)}`).join('\n')}` : '',
      task.role === 'tester' && task.builtBy.length ? `Built by: ${task.builtBy.join(', ')}. Someone else sees more.` : '',
    ].filter(Boolean).join('\n\n');
    let result: JevResult;
    try {
      result = await evaluate({ requestId: randomUUID(), state, questions, decisionType: `auto-${task.role}` });
    } catch (e) {
      return instead(`Jev did not answer: ${(e as Error).message.slice(0, 160)}`);
    }
    const agent = result.answers.agent;
    if (!result.validation.ok || agent?.type !== 'choice') return instead('Jev’s answer could not be used.');
    const order = [...keys].map(([key, c]) => ({ c, p: agent.probabilities[key] || 0, score: ruleScore(task, c) })).sort((a, b) => b.p - a.p);
    if (!keys.has(agent.choice)) return instead('Jev had no preference.');
    // A near tie is no decision: Milo's rules choose between the two.
    const tie = Boolean(order[1] && order[0].p - order[1].p < 0.03 && order[1].score > order[0].score);
    const best = tie ? order[1] : order[0];
    const thinking = result.answers.thinking;
    const depth: Depth = thinking?.type === 'choice' && ['light', 'normal', 'deep'].includes(thinking.choice) ? (thinking.choice as Depth) : depthFor(task);
    return this.result(best.c, effortFor(best.c, most(task, depth)), tie ? 'rules' : 'jev', tie ? `Jev saw almost no difference to ${name(order[0].c)}, so Milo chose.` : `Jev’s choice among ${candidates.length} options, ${Math.round(best.p * 100)}% sure.${order[1]?.p ? ` Next was ${name(order[1].c)}, ${Math.round(order[1].p * 100)}%.` : ''}`);
  }

  private accountNumber(all: AutoCandidate[], c: AutoCandidate) {
    return [...new Set(all.filter((o) => o.runtime === c.runtime).map((o) => o.route))].indexOf(c.route) + 1;
  }

  private result(c: AutoCandidate, effort: string | null, by: AutoPick['by'], why: string): AutoPick {
    return { runtime: c.runtime, route: c.route, model: c.model, modelName: c.modelName, effort, cost: c.cost, by, why, ...(c.privacy ? { privacy: c.privacy } : {}) };
  }

  /** Is an answer from the user truly needed? Without Jev the lead goes on with an assumption. */
  async needsUser(statement: string, question: string, jev = true): Promise<boolean> {
    const evaluate = jev ? this.evaluate() : null;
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
