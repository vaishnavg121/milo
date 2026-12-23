/**
 * How a turn's activity is laid out (v0.11.0). Routine steps (commands, tools, file edits,
 * reasoning) that follow each other fold into one group; plans, answers, images and notices stay
 * on their own, because you act on those.
 */
const ROUTINE = new Set(['command', 'tool', 'file', 'file-change', 'reasoning']);

/** A saved or live step, as far as grouping needs it. Rows without a kind are older tool rows. */
export type Step = { kind?: string; status?: string; exitCode?: number | null; paths?: string[] };
export type StepGroup<T> = { steps: T[]; folded: boolean };

export function groupSteps<T extends Step>(steps: T[]): StepGroup<T>[] {
  const groups: StepGroup<T>[] = [];
  for (const step of steps) {
    const routine = !step.kind || ROUTINE.has(step.kind);
    const last = groups.at(-1);
    if (routine && last?.folded) last.steps.push(step);
    else groups.push({ steps: [step], folded: routine });
  }
  // One step on its own is already one line.
  return groups.map((g) => ({ ...g, folded: g.folded && g.steps.length > 1 }));
}

export const stepFailed = (step: Step) =>
  typeof step.exitCode === 'number' ? step.exitCode !== 0 : /^(failed|error)$/i.test(step.status || '');

/** "6 steps · 2 files changed · 3 failed" */
export function stepsSummary(steps: Step[]) {
  const files = new Set(steps.filter((s) => s.kind === 'file' || s.kind === 'file-change').flatMap((s) => s.paths || [])).size;
  const failed = steps.filter(stepFailed).length;
  return [`${steps.length} steps`, files ? `${files} file${files === 1 ? '' : 's'} changed` : '', failed ? `${failed} failed` : ''].filter(Boolean).join(' · ');
}
