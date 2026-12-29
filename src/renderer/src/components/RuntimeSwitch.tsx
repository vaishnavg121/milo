import type { CodingRuntime } from '../../../shared/antigravity';
import { accountSummary } from '../../../shared/accounts';
import { useAgent } from '../agentState';
import { useAccounts } from './AccountPanel';

export const RUNTIME_NAMES: [CodingRuntime, string][] = [
  ['opencode', 'OpenCode'],
  ['antigravity', 'Antigravity'],
  ['codex', 'Codex'],
  ['claude-code', 'Claude Code'],
  ['cursor', 'Cursor'],
];

type Availability = { problem: string; action: 'install' | 'connect' | 'reconnect' | 'learn' | null; level: 'ok' | 'warn' | 'off' };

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
