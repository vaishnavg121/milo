import type { CliApproval } from '../../../shared/runtimes';
import { shellInner } from '../../../shared/doing';
import { relativeTo, useConversationRoot } from '../chatScope';
import { Button } from './ui';

type Decision = CliApproval['choices'][number];
const FILE_TOOL = /^(?:Edit files$|(?:Edit|Write|MultiEdit|NotebookEdit)\b)/;

/** What the agent wants to do. The whole command is always shown, only without the shell that every command runs in. */
export function ApprovalCard({ approval: a, agent, chatId, busy, decide }: { approval: CliApproval; agent: string; chatId: string; busy: boolean; decide: (decision: Decision) => void }) {
  const root = useConversationRoot(chatId);
  const command = a.kind === 'command' && a.title.startsWith('Run: ') ? shellInner(a.title.slice(5)) : '';
  const files = a.kind === 'file' && FILE_TOOL.test(a.title);
  // Where it runs is said only when that is not the project.
  const same = (p: string) => root !== null && p.replace(/[\\/]+$/, '').toLowerCase() === root.replace(/[\\/]+$/, '').toLowerCase();
  const detail = command && a.detail.startsWith('In ') && same(a.detail.slice(3)) ? '' : a.detail;
  const lines = command ? [command, ...a.paths.filter((p) => !same(p) && !a.detail.includes(p))] : a.paths.map((p) => relativeTo(p, root));
  return (
    <section className="permission-content cli-approval" aria-label={`${agent} approval request`}>
      <h3>{command ? 'Run this command?' : files ? (a.paths.length === 1 ? 'Change this file?' : 'Change these files?') : a.title}</h3>
      {detail && <p>{detail}</p>}
      {a.why && <p className="approval-why">{a.why}</p>}
      {lines.length > 0 && <pre>{lines.join('\n')}</pre>}
      <div className="settings-actions">
        {a.choices.includes('accept') && <Button variant="primary" disabled={busy} onClick={() => decide('accept')}>Approve once</Button>}
        {a.choices.includes('acceptForSession') && <Button disabled={busy} onClick={() => decide('acceptForSession')}>Approve for this session</Button>}
        <Button disabled={busy} onClick={() => decide('decline')}>Deny</Button>
      </div>
    </section>
  );
}
