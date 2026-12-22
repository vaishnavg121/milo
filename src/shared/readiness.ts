/**
 * Per-model readiness for the model picker (v0.10.0). Built only from the authoritative sources
 * Milo already keeps: the account snapshot (installed, signed in, gated), each runtime's model
 * list, and what actually answered in Milo. A connected provider does not make every model work,
 * so "ready" (connection ready, model listed by the runtime) and "verified" (this model answered
 * in Milo) are separate.
 */
import type { AccountStatus } from './accounts';
import { modelHealth, type AgentModel } from './agent';
import type { CliModel } from './runtimes';

export type ReadinessLevel =
  /** Connection ready and this model answered in Milo. */
  | 'verified'
  /** Connection ready; the runtime lists this model; not used in Milo yet. */
  | 'ready'
  /** Connection ready, but the model is a documented alias the runtime has not listed yet. */
  | 'pending'
  | 'connecting'
  /** Sign-in, reconnect or a key is needed. */
  | 'auth'
  /** The runtime or provider cannot be reached right now, or the model is no longer offered. */
  | 'unavailable'
  /** Milo does not allow it here (unverified version, Chat-only runtime for Work, provider rules). */
  | 'restricted'
  | 'not-installed';

export type Readiness = {
  level: ReadinessLevel;
  /** One short phrase for the row. */
  label: string;
  /** Each layer, checked or not, for the tooltip. */
  layers: { name: string; ok: boolean | null; detail?: string }[];
};

const LABEL: Record<ReadinessLevel, string> = {
  verified: 'Ready · answered in Milo',
  ready: 'Ready',
  pending: 'Connected · model not confirmed',
  connecting: 'Checking connection…',
  auth: 'Sign-in needed',
  unavailable: 'Unavailable right now',
  restricted: 'Not allowed here',
  'not-installed': 'Not installed',
};

export const readinessTitle = (r: Readiness) =>
  [r.label, ...r.layers.map((l) => `${l.ok === true ? '✓' : l.ok === false ? '✗' : '·'} ${l.name}${l.detail ? `: ${l.detail}` : ''}`)].join('\n');

/** A Codex, Claude Code or Cursor model, from that runtime's account entries and its own model list. */
export function cliModelReadiness(
  accounts: AccountStatus[],
  model: Pick<CliModel, 'id' | 'verified'>,
  facts: { answered: boolean; unavailable?: boolean; workBlocked?: string } = { answered: false },
): Readiness {
  const signedIn = accounts.find((a) => a.state === 'signed-in');
  const account = signedIn || accounts.find((a) => a.busy) || accounts[0];
  const installed = accounts.some((a) => a.installed);
  const checking = !signedIn && accounts.some((a) => a.state === 'checking' || a.busy === 'checking' || a.busy === 'signing-in');
  const authed = Boolean(signedIn || accounts.some((a) => a.keyPresent && a.route === 'api-key'));
  // Not asked yet (for example just after a restart): unknown, never shown as signed out.
  const unchecked = !authed && !checking && accounts.length > 0 && accounts.every((a) => a.state === 'unchecked');
  const blocked = account?.runtimeBlocked || '';
  const layers: Readiness['layers'] = [
    { name: 'Installed', ok: installed, detail: account?.version || undefined },
    { name: 'Account', ok: checking ? null : authed, detail: signedIn?.accountType || (checking ? 'checking' : account?.state) },
    { name: 'Runtime allowed in Milo', ok: installed ? !blocked : null, detail: blocked || undefined },
    { name: 'Model listed by the runtime', ok: facts.unavailable ? false : model.verified },
    { name: 'Answered in Milo', ok: facts.answered ? true : null, detail: facts.answered ? undefined : 'not yet' },
  ];
  const level: ReadinessLevel = !installed
    ? 'not-installed'
    : blocked
      ? 'restricted'
      : checking
        ? 'connecting'
        : unchecked
          ? 'pending'
        : account?.state === 'expired' || !authed
          ? 'auth'
          : account?.state === 'error' && !signedIn
            ? 'unavailable'
            : facts.unavailable
              ? 'unavailable'
              : !model.verified
                ? 'pending'
                : facts.answered
                  ? 'verified'
                  : 'ready';
  const label = level === 'auth' && account?.state === 'expired' ? 'Session expired · Reconnect' : unchecked && level === 'pending' ? 'Not checked yet' : LABEL[level];
  return { level, label, layers };
}

/** An OpenCode model, from OpenCode's own provider and model metadata (and Milo's model test). */
export function openCodeModelReadiness(model: AgentModel, connected: boolean): Readiness {
  const health = modelHealth(model);
  const layers: Readiness['layers'] = [
    { name: 'OpenCode connected', ok: connected },
    { name: 'Provider signed in', ok: model.auth === 'required' ? false : model.auth === 'configured' ? true : null, detail: model.providerId },
    { name: 'Enabled for this project', ok: model.inProject && model.enabled },
    { name: 'Answered in Milo', ok: health === 'VERIFIED' ? true : health === 'ERROR' ? false : null, detail: model.verification?.state },
  ];
  const level: ReadinessLevel = !connected
    ? 'connecting'
    : health === 'SETUP_REQUIRED' || model.auth === 'required'
      ? 'auth'
      : health === 'UNAVAILABLE'
        ? 'restricted'
        : health === 'ERROR'
          ? 'unavailable'
          : health === 'VERIFIED'
            ? 'verified'
            : health === 'UNKNOWN'
              ? 'pending'
              : 'ready';
  return { level, label: LABEL[level], layers };
}

/** The whole runtime (for the runtime row): the best any of its models can be, from its account. */
export function runtimeReadiness(accounts: AccountStatus[]): Readiness {
  return cliModelReadiness(accounts, { id: '', verified: true });
}
