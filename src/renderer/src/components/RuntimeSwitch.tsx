import type { CodingRuntime } from '../../../shared/antigravity';
import { accountSummary } from '../../../shared/accounts';
import { useAgent } from '../agentState';
import { useAccounts } from './AccountPanel';
import { AgentLogo } from './AgentLogo';
import { ReadyDot } from './ReadyDot';
import { runtimeReadiness, type Readiness } from '../../../shared/readiness';

export const RUNTIME_NAMES: [CodingRuntime, string][] = [
  ['opencode', 'OpenCode'],
  ['antigravity', 'Antigravity'],
  ['codex', 'Codex'],
  ['claude-code', 'Claude Code'],
  ['cursor', 'Cursor'],
];

type Availability = { problem: string; action: 'install' | 'connect' | 'reconnect' | 'learn' | null; level: 'ok' | 'warn' | 'off' };

/** Each runtime's own section in Settings → AI & Agents. */
export const RUNTIME_SETTINGS_TARGET: Record<CodingRuntime, string> = {
  opencode: '#runtime-management',
  antigravity: '#antigravity-management',
  codex: '#codex-management',
  'claude-code': '#claude-code-management',
  cursor: '#cursor-management',
};
const openSettings = (runtime: CodingRuntime) =>
  window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'models', target: RUNTIME_SETTINGS_TARGET[runtime], returnToConversation: true, runtime } }));

/** Why a runtime can't run right now, from evidence only (nothing is guessed). */
export function useRuntimeAvailability(): Record<CodingRuntime, Availability> {
  const { get, snapshot } = useAccounts();
  const { state } = useAgent();
  const ok: Availability = { problem: '', action: null, level: 'ok' };
  const cli = (runtime: 'codex' | 'claude-code' | 'cursor'): Availability => {
    // Several accounts: one that is signed in is enough to run it.
    const s = snapshot?.accounts.find((a) => a.runtime === runtime && a.route !== 'api-key' && a.state === 'signed-in') || get(runtime);
    if (!s) return ok;
    if (!s.installed) return { problem: 'Not installed', action: 'install', level: 'off' };
    if (s.runtimeBlocked) return { problem: 'Blocked for this version', action: 'learn', level: 'off' };
    if (s.state === 'signed-out' && !get(runtime, 'api-key')?.keyPresent) return { problem: 'Signed out', action: 'connect', level: 'warn' };
    if (s.state === 'expired') return { problem: 'Session expired', action: 'reconnect', level: 'warn' };
    if (s.state === 'error') return { problem: accountSummary(s), action: 'learn', level: 'warn' };
    return ok;
  };
  return {
    opencode: state && state.installed === false ? { problem: 'Not installed', action: 'install', level: 'off' } : ok,
    antigravity: { problem: 'Coding not available yet', action: 'learn', level: 'off' },
    codex: cli('codex'),
    'claude-code': cli('claude-code'),
    cursor: cli('cursor'),
  };
}

/**
 * The runtime row at the top of every model picker. Every runtime stays selectable (choosing
 * one shows how to set it up); one that cannot run says why in one line, with one action.
 */
export function RuntimeSwitch({
  current,
  disabled,
  onSelect,
  unavailable = {},
}: {
  current: CodingRuntime;
  disabled?: boolean;
  onSelect: (runtime: CodingRuntime) => void;
  /** Runtimes this conversation cannot use, with the reason (shown, not hidden). */
  unavailable?: Partial<Record<CodingRuntime, string>>;
}) {
  const availability = useRuntimeAvailability();
  const { snapshot } = useAccounts();
  const { state } = useAgent();
  const readiness = (id: CodingRuntime): Readiness => {
    if (id === 'codex' || id === 'claude-code' || id === 'cursor') return runtimeReadiness((snapshot?.accounts || []).filter((a) => a.runtime === id));
    if (id === 'antigravity') return { level: 'restricted', label: 'Coding not available yet', layers: [{ name: 'Tool restrictions verified for the installed version', ok: false }] };
    const installed = state?.installed !== false;
    const phase = state?.phase || 'disconnected';
    const checking = state?.installed === null;
    return {
      level: !installed ? 'not-installed' : phase === 'ready' ? 'ready' : phase === 'connecting' || checking ? 'connecting' : 'auth',
      label: !installed ? 'Not installed' : phase === 'ready' ? 'Connected' : phase === 'connecting' ? 'Connecting…' : checking ? 'Checking…' : 'Not connected',
      layers: [
        { name: 'Installed', ok: installed, detail: state?.version || undefined },
        { name: 'Connected to this project', ok: phase === 'ready' },
      ],
    };
  };
  const notes = RUNTIME_NAMES.filter(([id]) => id !== current && availability[id].problem && !unavailable[id]);
  const act = (id: CodingRuntime, action: Availability['action']) => {
    // Install and Connect happen in the picker of that runtime; only explanations open Settings.
    if (action === 'connect' || action === 'reconnect' || action === 'install') onSelect(id);
    else openSettings(id);
  };
  return (
    <>
      <div className="quick-segments runtime-switch" role="group" aria-label="Runtime">
        {RUNTIME_NAMES.map(([id, title]) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === current}
            disabled={disabled || Boolean(unavailable[id])}
            data-availability={unavailable[id] ? 'off' : availability[id].level}
            title={unavailable[id] ? `${title}: ${unavailable[id]}` : availability[id].problem ? `${title}: ${availability[id].problem}` : title}
            onClick={() => id !== current && onSelect(id)}
          >
            <AgentLogo runtime={id} size={28} />
            {title}
            <ReadyDot readiness={readiness(id)} />
          </button>
        ))}
      </div>
      {notes.length > 0 && (
        <ul className="runtime-notes" aria-label="Runtimes that need attention">
          {notes.map(([id, title]) => (
            <li key={id}>
              <span className="runtime-note-text" title={`${title}: ${availability[id].problem}`}>
                <strong>{title}</strong> · {availability[id].problem}
              </span>
              {availability[id].action && (
                <button type="button" onClick={() => act(id, availability[id].action)}>
                  {{ install: 'Install', connect: 'Connect', reconnect: 'Reconnect', learn: 'Learn why' }[availability[id].action!]}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
