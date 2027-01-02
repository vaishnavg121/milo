import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AppInfo, Operation, Operations, Snapshot } from '../../shared/contracts';
import { studioForLegacy, type ThemeStudio, studioForOlder, studioWithNewer, type NewerStudio } from '../../shared/appearance';
import { onPhone } from './device';
import { useAppearance, type Look } from './theme';
import { cssFamily, DEFAULT_STACK, normalizeTypography } from '../../shared/typography';
import { loadFontFaces } from './fontFaces';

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
  /** The colours that are shown now. */
  look: Look;
  themeSaving: boolean;
  themeError: string;
};
const Context = createContext<Store | null>(null);
const NEWER = 'milo.theme.newer';
/** Saves the theme on the computer. An older Milo there gets what it knows, and the phone keeps the rest for itself. */
async function saveTheme(next: ThemeStudio) {
  try {
    const done = await request('preferences.update', { themeStudio: next });
    if (onPhone) localStorage.removeItem(NEWER);
    return done;
  } catch (e) {
    if (!onPhone || !(e as Error).message.startsWith('Invalid input')) throw e;
    const { palette, colors, night, moving, change } = next;
    localStorage.setItem(NEWER, JSON.stringify({ palette, colors, night, moving, change } satisfies NewerStudio));
    return request('preferences.update', { themeStudio: studioForOlder(next) }).catch(() => {
      throw new Error('Milo on your computer is older than this app and cannot save this. Update it there: Settings, General, Updates.');
    });
  }
}
export function MiloProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState(empty),
    [info, setInfo] = useState<AppInfo | null>(null);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const [preview, setPreview] = useState<ThemeStudio | null>(null);
  const [themeSaving, setThemeSaving] = useState(false),
    [themeError, setThemeError] = useState('');
  const { theme, themeStudio } = data.preferences;
  const saved = useMemo(() => {
    const studio = studioForLegacy(theme, themeStudio);
    const kept = onPhone && themeStudio?.version !== 5 && localStorage.getItem(NEWER);
    return kept ? studioWithNewer(studio, JSON.parse(kept) as NewerStudio) : studio;
  }, [theme, themeStudio]);
  const studio = preview || saved;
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
          const preferences = await saveTheme(next);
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
  const look = useAppearance(studio, data.preferences.motion === 'reduced');
  // Fonts Milo serves itself (bundled, downloaded, imported) are registered once at start.
  useEffect(() => void loadFontFaces(), []);
  // Typography: the preset that General once had or a chosen installed family (Appearance → Typography),
  // plus independent conversation, code and terminal fonts. Applied live through CSS variables.
  useEffect(() => {
    const t = normalizeTypography(data.preferences.typography);
    const root = document.documentElement;
    const preset =
      data.preferences.fontFamily === 'arial'
        ? 'Arial, sans-serif'
        : data.preferences.fontFamily === 'segoe'
          ? "'Segoe UI', sans-serif"
          : DEFAULT_STACK.ui;
    const ui = t.ui ? cssFamily('ui', t.ui) : preset;
    root.style.fontFamily = ui;
    root.style.setProperty('--font-ui', ui);
    const chat = t.chat ? cssFamily('chat', t.chat) : ui;
    const mono = cssFamily('code', t.code);
    root.style.setProperty('--font-chat', chat);
    root.style.setProperty('--font-chat-size', `${t.chatSize}px`);
    root.style.setProperty('--font-chat-line', String(t.chatLineHeight));
    root.style.setProperty('--font-chat-weight', String(t.chatWeight));
    root.style.setProperty('--font-ui-weight', String(t.uiWeight));
    root.style.fontWeight = String(t.uiWeight);
    // Side Chat and the editor follow Main Chat and the code font unless chosen separately.
    root.style.setProperty('--font-side-chat', t.sideChat ? cssFamily('sideChat', t.sideChat) : chat);
    root.style.setProperty('--font-side-chat-size', `${t.sideChatSize ?? t.chatSize}px`);
    root.style.setProperty('--font-mono', mono);
    root.style.setProperty('--font-editor', t.editor ? cssFamily('editor', t.editor) : mono);
    root.style.setProperty('--font-code-line', String(t.codeLineHeight));
    root.style.setProperty('--code-ligatures', t.codeLigatures ? 'normal' : 'none');
    root.style.setProperty('--font-terminal', cssFamily('terminal', t.terminal));
    root.style.setProperty('--font-terminal-line', String(t.terminalLineHeight));
    root.dataset.typography = [t.ui, t.chat, t.sideChat, t.code, t.editor, t.terminal].some(Boolean) ? 'custom' : 'default';
    window.dispatchEvent(new CustomEvent('milo:typography'));
  }, [data.preferences.fontFamily, JSON.stringify(data.preferences.typography || null)]);
  // A phone wrote, started or renamed something.
  useEffect(() => window.milo?.onChanged?.(() => void refresh().catch(() => {})), []);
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
        look,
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
          ref={aboveMessageBox}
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
/** A short note stands above the message box and "Jump to latest", never over them. */
function aboveMessageBox(note: HTMLElement | null) {
  if (!note) return;
  const tops = [...document.querySelectorAll('.composer-area, .jump-latest')].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.bottom > innerHeight * 0.6).map((r) => r.top);
  if (tops.length) note.style.bottom = `${Math.round(innerHeight - Math.min(...tops) + 12)}px`;
}
export function useMilo() {
  const value = useContext(Context);
  if (!value) throw new Error('Milo state unavailable.');
  return value;
}
export type Route =
  | { page: 'home' | 'chats' | 'projects' | 'workspace' | 'agents' | 'settings' | 'plugins' | 'skills' | 'routines' | 'videos' | 'brain' }
  | { page: 'chat' | 'project' | 'folder'; id: string }
  /** A chat of somebody else, by its box. */
  | { page: 'shared'; id: string };
export function date(value: string) {
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
export function fullDate(value: string) {
  return new Date(value).toLocaleString();
}
