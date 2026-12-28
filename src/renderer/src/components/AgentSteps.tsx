import { Fragment, type ReactNode } from 'react';
import { ListChecks } from 'lucide-react';
import { deriveTaskList, groupSteps, isMetaTaskTool, stepFailed, stepsSummary, type Step } from '../../../shared/agentSteps';
import { LiveTaskList } from './AgentEventView';

/**
 * A turn's activity. When the agent reports a plan (2+ steps) or performs 2+ real actions, a live
 * checklist sits at the top, updates in place, and folds to one line when the reply finishes.
 * Detailed steps stay behind a collapsed summary so long runs do not push the answer away.
 */
export function AgentSteps<T extends Step & { id: string }>({
  steps,
  render,
  current,
  live = false,
  outcome = 'complete',
  startedAt = null,
  endedAt = null,
}: {
  steps: T[];
  render: (step: T) => ReactNode;
  current?: (step: T) => string;
  live?: boolean;
  outcome?: 'complete' | 'stopped' | 'failed';
  startedAt?: number | null;
  endedAt?: number | null;
}) {
  const taskList = deriveTaskList(steps, { live, outcome, startedAt, endedAt });
  // Avoid duplicating the plan or meta task-tool calls below the checklist.
  const rest = steps.filter((s) => !(taskList?.planEventId && s.id === taskList.planEventId) && !isMetaTaskTool(s));
  return (
    <>
      {taskList && <LiveTaskList view={taskList} />}
      {taskList?.source === 'actions' ? (
        rest.length > 0 && (
          <details className="agent-steps is-details">
            <summary>
              <ListChecks size={14} aria-hidden="true" />
              <span className={rest.some(stepFailed) ? 'agent-steps-count has-failed' : 'agent-steps-count'}>Details · {stepsSummary(rest)}</span>
            </summary>
            <div className="agent-steps-list" role="group" aria-label="Details" tabIndex={0}>
              {rest.map((step) => (
                <Fragment key={step.id}>{render(step)}</Fragment>
              ))}
            </div>
          </details>
        )
      ) : (
        groupSteps(rest).map((group, i, all) => {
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
        })
      )}
    </>
  );
}
