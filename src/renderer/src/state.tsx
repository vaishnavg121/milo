import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AppInfo, Operation, Operations, Snapshot } from '../../shared/contracts';
import { studioForLegacy, type ThemeStudio } from '../../shared/appearance';
import { useAppearance } from './theme';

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
  studio: ThemeStudio;
  updateStudio: (patch: Partial<ThemeStudio>) => void;
  themeSaving: boolean;
  themeError: string;
};
const Context = createContext<Store | null>(null);
export function MiloProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState(empty),
    [info, setInfo] = useState<AppInfo | null>(null);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const [preview, setPreview] = useState<ThemeStudio | null>(null);
  const [themeSaving, setThemeSaving] = useState(false),
    [themeError, setThemeError] = useState('');
  const studio = preview || studioForLegacy(data.preferences.theme, data.preferences.themeStudio);
  const studioRef = useRef(studio);
  studioRef.current = studio;
  const themeQueue = useRef(Promise.resolve());
  const themeGeneration = useRef(0);
  const updateStudio = useCallback((patch: Partial<ThemeStudio>) => {
    const next = { ...studioRef.current, ...patch };
    studioRef.current = next;
    setPreview(next);
    setThemeSaving(true);
    setThemeError('');
    const generation = ++themeGeneration.current;
    themeQueue.current = themeQueue.current
      .catch(() => {})
      .then(async () => {
        if (generation !== themeGeneration.current) return;
        try {
          const preferences = await request('preferences.update', { themeStudio: next });
          if (generation === themeGeneration.current) {
            setData((current) => ({
              ...current,
              preferences: { ...current.preferences, themeStudio: preferences.themeStudio },
            }));
            setPreview(null);
            setThemeSaving(false);
          }
        } catch (e) {
          if (generation === themeGeneration.current) {
            setThemeError((e as Error).message);
            setThemeSaving(false);
          }
        }
      });
  }, []);
  useAppearance(studio, data.preferences.motion === 'reduced');
  useEffect(() => {
    document.documentElement.style.fontFamily =
      data.preferences.fontFamily === 'arial'
        ? 'Arial, sans-serif'
        : data.preferences.fontFamily === 'segoe'
          ? "'Segoe UI', sans-serif"
          : "'Segoe UI Variable', 'Segoe UI', sans-serif";
  }, [data.preferences.fontFamily]);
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
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.error ? 8000 : 3500);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <Context.Provider
      value={{
        data,
        info,
        loading,
        error,
        refresh,
        notify,
        attempt,
        studio,
        updateStudio,
        themeSaving,
        themeError,
      }}
    >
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
