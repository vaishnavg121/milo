/** How often agents stop for approval (v0.11.0). One choice for every agent; questions always wait. */
export const APPROVAL_LEVELS = ['ask', 'commands', 'serious'] as const;
export type ApprovalLevel = (typeof APPROVAL_LEVELS)[number];

export const approvalLevelText: Record<ApprovalLevel, { name: string; description: string; status: string }> = {
  ask: {
    name: 'Ask every time',
    description: 'Every edit and command waits for you.',
    status: 'Work mode · edits and commands ask for your approval',
  },
  commands: {
    name: 'Ask for commands',
    description: 'File edits inside the project and simple commands that only read run without asking. Other commands wait for you.',
    status: 'Work mode · project edits run, other commands ask for your approval',
  },
  serious: {
    name: 'Only ask for serious things',
    description:
      'Edits, project scripts and tests, and local Git commits also run. Deleting, installing, using the internet, pushing to Git, anything outside the project and commands Milo does not recognise wait for you.',
    status: 'Work mode · only serious actions ask for your approval',
  },
};
