import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AgentSnapshot, AgentSession } from '../../shared/agent';
import type { Workspace } from '../../shared/workspace';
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
export function AgentProvider({ children, every = 400 }: { children: ReactNode; every?: number }) {
  const [state, setState] = useState<AgentSnapshot | null>(null),
    [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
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
      live = true,
      // What only this look at the state ran into. It goes away again when the next look works.
      own = '';
    const poll = async () => {
      if (pending || !live) return;
      pending = true;
      try {
        await refresh();
        if (own && live) {
          const seen = own;
          setError((now) => (now === seen ? '' : now));
        }
        own = '';
      } catch (e) {
        // One miss is no news: the folder may just have changed between the two questions.
        const missed = (e as Error).message;
        if (live && own === missed) setError(missed);
        own = missed;
      } finally {
        pending = false;
      }
    };
    void poll();
    const timer = setInterval(poll, every);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [refresh, every]);
  return (
    <Context.Provider value={{ state, workspace, error, busy, run, refresh }}>
      {children}
    </Context.Provider>
  );
}
export function useAgent() {
  const context = useContext(Context);
  if (!context) throw new Error('Agent state is unavailable.');
  return context;
}
