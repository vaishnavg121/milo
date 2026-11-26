import type { CodingRuntime } from './antigravity';

/**
 * One turn's lifecycle, shared by every runtime. A turn always reaches exactly one end state
 * (complete, stopped or error); later signals for an ended turn are ignored, so nothing is
 * saved twice and no indicator can outlive its turn.
 *
 *   idle ──start──▶ running ──stop──▶ stopping
 *                     │  ▲              │
 *          complete / │  └─event        │ interrupted / exit / stop-timeout
 *          failed /   ▼                 ▼
 *          exit     complete | error   stopped (or error on a failed exit)
 */
export type TurnPhase = 'idle' | 'running' | 'stopping' | 'complete' | 'stopped' | 'error';

export type TurnSignal =
  | { type: 'start'; at: number }
  /** Any output from the runtime for this turn (text, thinking, tool, approval request). */
  | { type: 'event'; at: number }
  | { type: 'stop'; at: number }
  | { type: 'completed' }
  | { type: 'interrupted' }
  | { type: 'failed' }
  /** The runtime process or connection ended. */
  | { type: 'exit' }
  /** The runtime did not confirm Stop in time; Milo ends the turn and ignores later output. */
  | { type: 'stop-timeout' };

export type TurnClock = {
  phase: TurnPhase;
  startedAt: number | null;
  lastEventAt: number | null;
  stopRequestedAt: number | null;
  /** True when the turn ended because Stop was not confirmed in time. */
  unconfirmedStop: boolean;
};

export const idleClock = (): TurnClock => ({ phase: 'idle', startedAt: null, lastEventAt: null, stopRequestedAt: null, unconfirmedStop: false });

export const isLive = (phase: TurnPhase) => phase === 'running' || phase === 'stopping';

/** Pure transition. Returns the same object when the signal does not apply. */
export function nextTurn(clock: TurnClock, signal: TurnSignal): TurnClock {
  const live = isLive(clock.phase);
  switch (signal.type) {
    case 'start':
      return live ? clock : { phase: 'running', startedAt: signal.at, lastEventAt: signal.at, stopRequestedAt: null, unconfirmedStop: false };
    case 'event':
      return live ? { ...clock, lastEventAt: signal.at } : clock;
    case 'stop':
      return clock.phase === 'running' ? { ...clock, phase: 'stopping', stopRequestedAt: signal.at } : clock;
    case 'completed':
      return live ? { ...clock, phase: clock.phase === 'stopping' ? 'stopped' : 'complete' } : clock;
    case 'interrupted':
      return live ? { ...clock, phase: 'stopped' } : clock;
    case 'failed':
      return live ? { ...clock, phase: 'error' } : clock;
    case 'exit':
      // An exit after Stop is the confirmation; an exit while running is a crash.
      return live ? { ...clock, phase: clock.phase === 'stopping' ? 'stopped' : 'error' } : clock;
    case 'stop-timeout':
      return clock.phase === 'stopping' ? { ...clock, phase: 'stopped', unconfirmedStop: true } : clock;
  }
}

/**
 * How long a running turn may go without any output before Milo says so. The turn keeps
 * running (long thinking is normal); the notice offers Stop and Retry.
 * Documented in docs/POLISH_AUDIT.md ("Timeouts").
 */
export const NO_EVENT_NOTICE_MS: Record<CodingRuntime, number> = {
  opencode: 90_000,
  antigravity: 60_000,
  codex: 60_000,
  'claude-code': 60_000,
  cursor: 60_000,
};

/** How long Stop waits for the runtime to confirm before Milo ends the turn itself. */
export const STOP_CONFIRM_MS: Record<CodingRuntime, number> = {
  opencode: 15_000,
  antigravity: 10_000,
  codex: 10_000,
  'claude-code': 10_000,
  cursor: 10_000,
};

export type TurnNotice =
  | { kind: 'none' }
  | { kind: 'working'; seconds: number }
  | { kind: 'quiet'; seconds: number }
  | { kind: 'stopping'; seconds: number }
  | { kind: 'unconfirmed-stop' };

/**
 * What the status row should say. `waitingOnUser` (an approval card is open) suppresses the
 * quiet notice: silence is expected while the runtime waits for the user.
 */
export function turnNotice(runtime: CodingRuntime, clock: TurnClock, now: number, waitingOnUser = false, quietAfterMs = NO_EVENT_NOTICE_MS[runtime]): TurnNotice {
  if (clock.phase === 'stopping') return { kind: 'stopping', seconds: Math.max(0, Math.floor((now - (clock.stopRequestedAt ?? now)) / 1000)) };
  if (clock.phase === 'stopped' && clock.unconfirmedStop) return { kind: 'unconfirmed-stop' };
  if (clock.phase !== 'running') return { kind: 'none' };
  const quiet = now - (clock.lastEventAt ?? clock.startedAt ?? now);
  if (!waitingOnUser && quiet >= quietAfterMs) return { kind: 'quiet', seconds: Math.floor(quiet / 1000) };
  return { kind: 'working', seconds: Math.max(0, Math.floor((now - (clock.startedAt ?? now)) / 1000)) };
}

export function noticeText(name: string, notice: TurnNotice) {
  switch (notice.kind) {
    case 'none':
      return '';
    case 'working':
      return `${name} is working… ${formatSeconds(notice.seconds)}`;
    case 'quiet':
      return `No response from ${name} yet (${formatSeconds(notice.seconds)} without output).`;
    case 'stopping':
      return `Stopping ${name}… ${formatSeconds(notice.seconds)}`;
    case 'unconfirmed-stop':
      return `${name} did not confirm it stopped. Milo ended the turn and ignores any later output from it.`;
  }
}

export const formatSeconds = (s: number) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`);
