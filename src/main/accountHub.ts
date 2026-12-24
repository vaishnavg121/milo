import { accountKey, type AccountSnapshot, type AccountStatus } from '../shared/accounts';

/**
 * The one place Milo keeps account status. Runtime services publish here; main pushes each
 * change to the window, so the Connect dialogs, Settings and the picker never disagree.
 * It holds evidence only (no tokens, no credential contents).
 */
export class AccountHub {
  private statuses = new Map<string, AccountStatus>();
  private listeners = new Set<(snapshot: AccountSnapshot) => void>();
  private revision = 0;

  set(status: AccountStatus) {
    const key = accountKey(status.runtime, status.route);
    const previous = this.statuses.get(key);
    if (previous && JSON.stringify(previous) === JSON.stringify(status)) return;
    this.statuses.set(key, status);
    this.revision++;
    const snapshot = this.snapshot();
    for (const listener of this.listeners) listener(snapshot);
  }

  get(runtime: AccountStatus['runtime'], route: AccountStatus['route'] = 'subscription') {
    return this.statuses.get(accountKey(runtime, route)) || null;
  }

  /** An account the user removed from Milo: every view drops it. */
  remove(runtime: AccountStatus['runtime'], route: AccountStatus['route']) {
    if (!this.statuses.delete(accountKey(runtime, route))) return;
    this.revision++;
    const snapshot = this.snapshot();
    for (const listener of this.listeners) listener(snapshot);
  }

  snapshot(): AccountSnapshot {
    return { revision: this.revision, accounts: [...this.statuses.values()].map((s) => ({ ...s })) };
  }

  on(listener: (snapshot: AccountSnapshot) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
