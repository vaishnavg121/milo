import { Fragment, type ReactNode } from 'react';
import { ListChecks } from 'lucide-react';
import { actionsToTaskSteps, deriveTaskList, groupSteps, isMetaTaskTool, stepFailed, stepsSummary, type ReplySteps, type Step } from '../../../shared/agentSteps';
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
  reply,
}: {
  steps: T[];
  render: (step: T) => ReactNode;
  current?: (step: T) => string;
  live?: boolean;
  outcome?: 'complete' | 'stopped' | 'failed';
  startedAt?: number | null;
  endedAt?: number | null;
  /** When the reply is several messages: the steps of all of them, or null when its list stands at a later one. */
  reply?: ReplySteps | null;
}) {
  const taskList = reply === null ? null : reply ? deriveTaskList(reply.steps, reply) : deriveTaskList(steps, { live, outcome, startedAt, endedAt });
  // Avoid duplicating the plan or meta task-tool calls below the checklist.
  const rest = steps.filter((s) => !(s.kind === 'plan' && (reply === undefined ? taskList?.planEventId === s.id : (s.steps?.length ?? 0) > 1)) && !isMetaTaskTool(s));
  const counted = Boolean(taskList?.live && taskList.source === 'actions');
  return (
    <>
      {/* A finished list of plain steps says the same as the folded steps below it. An agent's own plan stays. */}
      {taskList && (taskList.live || taskList.source === 'plan') && <LiveTaskList view={taskList} />}
      {groupSteps(rest).map((group, i, all) => {
        if (!group.folded) return group.steps.map((step) => <Fragment key={step.id}>{render(step)}</Fragment>);
        // What it does now, or in few words what it did.
        const now = current && i === all.length - 1 ? current(group.steps.at(-1)!) : actionsToTaskSteps(group.steps, live).slice(-3).map((s) => s.text).join(' · ');
        return (
          <details key={group.steps[0].id} className="agent-steps">
            <summary>
              <ListChecks size={14} aria-hidden="true" />
              {/* The list above counts them already. */}
              {counted ? <span className="agent-steps-count">Details</span> : <span className={group.steps.some(stepFailed) ? 'agent-steps-count has-failed' : 'agent-steps-count'}>{stepsSummary(group.steps)}</span>}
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
