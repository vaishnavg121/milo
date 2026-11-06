import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AppInfo, Operation, Operations, Snapshot } from '../../shared/contracts';

export async function request<K extends Operation>(
  operation: K,
  input: Operations[K]['input'],
): Promise<Operations[K]['output']> {
  if (!window.milo)
    throw new Error('The desktop bridge is unavailable. Reopen Milo to reconnect safely.');
  const result = await window.milo.invoke(operation, input);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
const empty: Snapshot = {
  chats: [],
  projects: [],
  activity: [],
  preferences: {
    theme: 'obsidian',
    motion: 'system',
    sidebarCollapsed: false,
    sendWithEnter: true,
  },
};
type Store = {
  data: Snapshot;
  info: AppInfo | null;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
  attempt: (work: () => Promise<void>) => Promise<void>;
};
const Context = createContext<Store | null>(null);
export function MiloProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState(empty),
    [info, setInfo] = useState<AppInfo | null>(null);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const [toast, setToast] = useState<{ message: string; error: boolean; key: number } | null>(null);
  const notify = useCallback(
    (message: string, error = false) => setToast({ message, error, key: Date.now() }),
    [],
  );
  const refresh = useCallback(async () => {
    setData(await request('snapshot', undefined));
  }, []);
  const attempt = useCallback(
    async (work: () => Promise<void>) => {
      try {
        await work();
      } catch (e) {
        notify((e as Error).message, true);
      }
    },
    [notify],
  );
  useEffect(() => {
    let live = true;
    Promise.all([request('snapshot', undefined), request('app.info', undefined)])
      .then(([snapshot, appInfo]) => {
        if (live) {
          setData(snapshot);
          setInfo(appInfo);
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = data.preferences.theme;
    document.documentElement.dataset.motion = data.preferences.motion;
  }, [data.preferences]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.error ? 8000 : 3500);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <Context.Provider value={{ data, info, loading, error, refresh, notify, attempt }}>
      {children}
      {toast && (
        <div
          role={toast.error ? 'alert' : 'status'}
          className={`toast ${toast.error ? 'toast-error' : ''}`}
          key={toast.key}
        >
          <span className="toast-dot" />
          {toast.message}
          <button onClick={() => setToast(null)} aria-label="Dismiss notification">
            ×
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
export function useMilo() {
  const value = useContext(Context);
  if (!value) throw new Error('Milo state unavailable.');
  return value;
}
export type Route =
  | { page: 'home' | 'chats' | 'projects' | 'workspace' | 'agents' | 'settings' }
  | { page: 'chat' | 'project'; id: string };
export function date(value: string) {
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
export function fullDate(value: string) {
  return new Date(value).toLocaleString();
}
