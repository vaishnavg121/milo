import { randomUUID } from 'node:crypto';
import type { Repository } from './database';
import type { CodingRuntime } from '../shared/antigravity';

export type LeaseHolder = { workspaceKey: string; chatId: string; runtime: CodingRuntime; acquiredAt: string };
export type LeaseResult = { ok: true } | { ok: false; holder: LeaseHolder; reason: string };

const LABEL: Record<string, string> = { codex: 'Codex', 'claude-code': 'Claude Code', cursor: 'Cursor', opencode: 'OpenCode', antigravity: 'Antigravity' };

/**
 * Workspace execution ownership: at most one conversation runs a work-mode agent in a folder at a
 * time. A lease is held in memory and, for runtimes whose turns end in one known place, also in the
 * database, so a lease left behind by a Milo process that ended mid-turn (a crash, a forced close)
 * is found at the next start and the conversation is told its last turn was interrupted.
 *
 * Leases never stop or start anything; they only refuse a second writer and report.
 */
export class ExecutionLeases {
  readonly instanceId = randomUUID();
  private live = new Map<string, LeaseHolder & { persisted: boolean }>();
  /** Whether a conversation's turn is still running in a runtime (owned by each runtime service). */
  private checks = new Map<string, (chatId: string) => boolean>();

  constructor(private repo: Repository, private onEvent?: (e: { chatId: string; workspaceId: string | null; type: 'lease.acquired' | 'lease.released' | 'lease.taken-over' | 'recovery.interrupted'; actor: string; detail: Record<string, string | number | boolean | null> }) => void) {}

  liveness(runtimes: CodingRuntime[], check: (chatId: string) => boolean) {
    for (const r of runtimes) this.checks.set(r, check);
  }

  /**
   * Leases an earlier Milo process left behind: it ended while these turns were running. Removed
   * here (they cannot be live: Milo runs one instance) and returned so each conversation can say so.
   */
  recoverInterrupted(): (LeaseHolder & { heartbeatAt: string; processId: number })[] {
    const rows = this.repo.db.prepare('SELECT * FROM execution_leases WHERE instanceId<>?').all(this.instanceId) as any[];
    if (!rows.length) return [];
    this.repo.db.prepare('DELETE FROM execution_leases WHERE instanceId<>?').run(this.instanceId);
    for (const r of rows) this.onEvent?.({ chatId: r.chatId, workspaceId: null, type: 'recovery.interrupted', actor: 'milo', detail: { runtime: r.runtime, acquiredAt: r.acquiredAt } });
    return rows.map((r) => ({ workspaceKey: r.workspaceKey, chatId: r.chatId, runtime: r.runtime, acquiredAt: r.acquiredAt, heartbeatAt: r.heartbeatAt, processId: r.processId }));
  }

  holder(workspaceKey: string): LeaseHolder | null {
    const h = this.live.get(workspaceKey);
    if (!h) return null;
    // A holder whose turn is no longer running has implicitly released (e.g. OpenCode finished).
    const check = this.checks.get(h.runtime);
    if (check && !check(h.chatId)) {
      this.release(workspaceKey, h.chatId);
      return null;
    }
    return h;
  }

  acquire(workspaceKey: string, chatId: string, runtime: CodingRuntime, options: { persist: boolean; workspaceId?: string | null }): LeaseResult {
    const current = this.holder(workspaceKey);
    if (current && current.chatId !== chatId) {
      return {
        ok: false,
        holder: current,
        reason: `${LABEL[current.runtime] || current.runtime} is working in this folder in another conversation. Let it finish, or stop it, before starting work here. Nothing was sent.`,
      };
    }
    if (current && current.runtime !== runtime)
      return { ok: false, holder: current, reason: `${LABEL[current.runtime] || current.runtime} is still working in this conversation. Nothing was sent.` };
    const now = new Date().toISOString();
    const holder = { workspaceKey, chatId, runtime, acquiredAt: current?.acquiredAt || now, persisted: false };
    this.live.set(workspaceKey, holder);
    if (options.persist) this.persist(workspaceKey);
    if (!current) this.onEvent?.({ chatId, workspaceId: options.workspaceId ?? null, type: 'lease.acquired', actor: runtime, detail: { persisted: options.persist } });
    return { ok: true };
  }

  /**
   * Record the held lease in the database (crash evidence). Called once the conversation is saved:
   * a brand-new conversation exists only as a draft until its first message.
   */
  persist(workspaceKey: string) {
    const h = this.live.get(workspaceKey);
    if (!h) return;
    this.repo.db
      .prepare('INSERT INTO execution_leases(workspaceKey,chatId,runtime,acquiredAt,heartbeatAt,processId,instanceId) VALUES(?,?,?,?,?,?,?) ON CONFLICT(workspaceKey) DO UPDATE SET chatId=excluded.chatId, runtime=excluded.runtime, heartbeatAt=excluded.heartbeatAt, processId=excluded.processId, instanceId=excluded.instanceId')
      .run(workspaceKey, h.chatId, h.runtime, h.acquiredAt, new Date().toISOString(), process.pid, this.instanceId);
    h.persisted = true;
  }

  release(workspaceKey: string, chatId: string) {
    const h = this.live.get(workspaceKey);
    if (!h || h.chatId !== chatId) return;
    this.live.delete(workspaceKey);
    this.repo.db.prepare('DELETE FROM execution_leases WHERE workspaceKey=? AND chatId=? AND instanceId=?').run(workspaceKey, chatId, this.instanceId);
    this.onEvent?.({ chatId, workspaceId: null, type: 'lease.released', actor: h.runtime, detail: {} });
  }

  /** Orderly shutdown: turns were saved as interrupted already, so their leases are not crash evidence. */
  releaseAll() {
    this.live.clear();
    this.repo.db.prepare('DELETE FROM execution_leases WHERE instanceId=?').run(this.instanceId);
  }
}
