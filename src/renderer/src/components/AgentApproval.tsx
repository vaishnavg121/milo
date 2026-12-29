import { permissionTitle } from '../../../shared/agent';
import { useAgent } from '../agentState';
import { request } from '../state';
import { Button } from './ui';

/** What OpenCode wants to do and waits for, in the conversation itself, as with the other agents. */
export function AgentApprovals({ sessionId }: { sessionId: string }) {
  const { state, workspace, busy, run, error } = useAgent();
  return (state?.permissions || [])
    .filter((p) => p.sessionId === sessionId)
    .slice(0, 1)
    .map((p) => {
      const reply = (decision: 'once' | 'always' | 'reject') =>
        void run(() => request('agent.permission', { workspaceId: workspace!.id, id: p.sessionId, requestId: p.id, decision }));
      const things = p.resources.map((r) => (r === '.' ? 'The project folder' : r));
      return (
        <section key={p.id} className="permission-content cli-approval" aria-label="OpenCode approval request">
          <h3>{permissionTitle(p.action)}</h3>
          {p.message && <p className="approval-why">{p.message}</p>}
          {Boolean(things.length) && <pre>{things.join('\n')}</pre>}
          {p.blocked && <p>This is outside the project, or a protected file. It cannot be approved here.</p>}
          {error && <p className="inline-error" role="alert">{error}</p>}
          <div className="settings-actions">
            {!p.blocked && <Button variant="primary" disabled={busy} onClick={() => reply('once')}>Approve once</Button>}
            {!p.blocked && p.remember && <Button disabled={busy} title="For this file in this project" onClick={() => reply('always')}>Always approve</Button>}
            <Button disabled={busy} onClick={() => reply('reject')}>Deny</Button>
          </div>
        </section>
      );
    });
}
