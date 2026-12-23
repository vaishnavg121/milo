import { Fragment, type ReactNode } from 'react';
import { ListChecks } from 'lucide-react';
import { groupSteps, stepFailed, stepsSummary, type Step } from '../../../shared/agentSteps';

/**
 * A turn's activity. Steps that follow each other fold into one line that opens into its own
 * scrolling list, so long runs do not push the answer away. While the turn runs, the line also
 * says what the agent is doing now.
 */
export function AgentSteps<T extends Step & { id: string }>({ steps, render, current }: { steps: T[]; render: (step: T) => ReactNode; current?: (step: T) => string }) {
  return (
    <>
      {groupSteps(steps).map((group, i, all) => {
        if (!group.folded) return group.steps.map((step) => <Fragment key={step.id}>{render(step)}</Fragment>);
        const now = current && i === all.length - 1 ? current(group.steps.at(-1)!) : '';
        return (
          <details key={group.steps[0].id} className="agent-steps">
            <summary>
              <ListChecks size={14} aria-hidden="true" />
              <span className={group.steps.some(stepFailed) ? 'agent-steps-count has-failed' : 'agent-steps-count'}>{stepsSummary(group.steps)}</span>
              {now && <span className="agent-steps-now">{now}</span>}
            </summary>
            <div className="agent-steps-list" role="group" aria-label="Steps" tabIndex={0}>
              {group.steps.map((step) => (
                <Fragment key={step.id}>{render(step)}</Fragment>
              ))}
            </div>
          </details>
        );
      })}
    </>
  );
}
