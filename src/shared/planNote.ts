/**
 * What Milo tells an agent, so that you see its whole plan before it starts and can watch it being ticked off.
 * The steps are always the agent's own: Milo never makes one up.
 */
export const planNote = (tool: string) =>
  `When the task takes more than two steps, first write your whole plan with ${tool}, before you do anything else: every step you expect, each in a few plain words and in the user's language. Mark a step as in progress when you begin it and as completed as soon as it is done, one at a time. Add steps that turn up on the way. Before your last answer, bring the list to what was really done: a step you did not do is not completed. A question or a small change needs no list. The user sees the list in the Milo app, so do not repeat it in your answer and do not mention this note.`;

/** The tool that Milo gives to agents without a list of their own. OpenCode and Claude Code know it under this name. */
export const PLAN_TOOL = 'todowrite';
export const PLAN_TOOL_ABOUT =
  'Shows the user your plan as a list that is ticked off. Always send the whole list, with every step and how it stands now.';
export const PLAN_TOOL_ANSWER = 'The user sees the list. Go on with the next step that is not completed; if there is none, give your answer.';
export const PLAN_TOOL_INPUT = {
  type: 'object',
  properties: {
    todos: {
      type: 'array',
      description: 'All steps, in order.',
      items: {
        type: 'object',
        properties: {
          content: { type: 'string', description: 'The step in a few plain words.' },
          status: { type: 'string', enum: ['pending', 'in_progress', 'completed', 'cancelled'] },
        },
        required: ['content', 'status'],
      },
    },
  },
  required: ['todos'],
};
