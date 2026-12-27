import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import type { AgentSnapshot, AgentSession } from '../../shared/agent';
import type { Workspace } from '../../shared/workspace';
import { Button, Dialog } from './components/ui';
import { request, useMilo } from './state';

type AgentContext = {
  state: AgentSnapshot | null;
  workspace: Workspace | null;
  error: string;
  busy: boolean;
  run: <T>(work: () => Promise<T>) => Promise<T | undefined>;
  refresh: () => Promise<void>;
};
const Context = createContext<AgentContext | null>(null);
/** For the phone, where no folder is open in any tools: the shared views then show what the conversation itself holds. */
export function NoTools({ children }: { children: ReactNode }) {
  return <Context.Provider value={NO_TOOLS}>{children}</Context.Provider>;
}
const NO_TOOLS: AgentContext = { state: null, workspace: null, error: '', busy: false, run: async () => undefined, refresh: async () => {} };
export function AgentProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AgentSnapshot | null>(null),
    [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [remember, setRemember] = useState(false);
  const current = useRef({ state, workspace });
  current.current = { state, workspace };
  const { refresh: refreshMilo } = useMilo();
  const refresh = useCallback(async () => {
    const context = await request('workspace.state', undefined);
    const workspace = context.recent.find((w) => w.id === context.activeId) || null;
    setWorkspace((old) =>
      old?.id === workspace?.id && old?.openedAt === workspace?.openedAt ? old : workspace,
    );
    if (!workspace) {
      setState(null);
      return;
    }
    const next = await request('agent.state', {
      workspaceId: workspace.id,
      afterRevision:
        current.current.workspace?.id === workspace.id
          ? (current.current.state?.revision ?? -1)
          : -1,
    });
    if (next) {
      if (
        current.current.state?.selected?.state !== next.selected?.state &&
        next.selected &&
        !['running', 'permission', 'stopping'].includes(next.selected.state)
      )
        void refreshMilo();
      setState(next);
    }
  }, [refreshMilo]);
  const run = useCallback(
    async <T,>(work: () => Promise<T>) => {
      setBusy(true);
      setError('');
      try {
        const value = await work();
        current.current.state = null;
        await refresh();
        await refreshMilo();
        return value;
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [refresh, refreshMilo],
  );
  useEffect(() => {
    let pending = false,
      live = true;
    const poll = async () => {
      if (pending || !live) return;
      pending = true;
      try {
        await refresh();
      } catch (e) {
        if (live) setError((e as Error).message);
      } finally {
        pending = false;
      }
    };
    void poll();
    const timer = setInterval(poll, 400);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [refresh]);
  const permission = state?.permissions[0];
  useEffect(() => setRemember(false), [permission?.id]);
  const reply = (decision: 'once' | 'always' | 'reject') => {
    if (!permission || !workspace) return;
    void run(() =>
      request('agent.permission', {
        workspaceId: workspace.id,
        id: permission.sessionId,
        requestId: permission.id,
        decision,
      }),
    );
  };
  return (
    <Context.Provider value={{ state, workspace, error, busy, run, refresh }}>
      {children}
      {permission &&
        createPortal(
          <Dialog
            title="OpenCode permission request"
            close={() => {
              if (!busy) reply('reject');
            }}
            wide
          >
            <div className="permission-content">
              <span className="neutral-badge">
                Provider-backed approval · {state?.selected?.agentId}
              </span>
              <h3>{permission.action}</h3>
              <p>
                {state?.selected?.title} · {state?.selected?.remoteId}
              </p>
              <dl>
                <dt>Workspace</dt>
                <dd>{workspace?.path}</dd>
                <dt>Requested resources / commands</dt>
                <dd>
                  <pre>{permission.resources.join('\n')}</pre>
                </dd>
              </dl>
              {permission.message && <p>{permission.message}</p>}
              <p className="permission-risk">
                This acts on real files or runs a real command with your Windows account's
                permissions. Provider approvals are not an operating-system sandbox. Closing this
                dialog denies the request.
              </p>
              {permission.blocked && (
                <p className="inline-error">
                  This target is outside Milo's workspace boundary, protected, or unsupported. It
                  cannot be approved here.
                </p>
              )}
              {permission.remember && (
                <label className="permission-remember">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    disabled={busy || permission.blocked}
                  />
                  Remember this provider-supplied approval pattern for the OpenCode project
                </label>
              )}
              {error && (
                <p className="inline-error" role="alert">
                  {error}
                </p>
              )}
              <div className="dialog-actions">
                <Button disabled={busy} onClick={() => reply('reject')}>
                  Deny
                </Button>
                <Button
                  variant="primary"
                  disabled={busy || permission.blocked}
                  onClick={() => reply(remember ? 'always' : 'once')}
                >
                  {remember ? 'Allow and remember' : 'Allow once'}
                </Button>
              </div>
            </div>
          </Dialog>,
          document.body,
        )}
    </Context.Provider>
  );
}
export function useAgent() {
  const context = useContext(Context);
  if (!context) throw new Error('Agent state is unavailable.');
  return context;
}
