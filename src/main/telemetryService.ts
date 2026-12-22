import { randomUUID } from 'node:crypto';
import type { Repository } from './database';
import type { CodingRuntime } from '../shared/antigravity';
import {
  DEFAULT_TELEMETRY,
  RETENTION_CHOICES,
  TELEMETRY_SCHEMA,
  median,
  outcomeEvidence,
  performanceGroups,
  type ExecutionOutcome,
  type ExecutionRecord,
  type HandoffMetric,
  type HistoricalEvidence,
  type HistoricalEvidenceQuery,
  type PerformanceFilter,
  type PerformanceSummary,
  type TelemetrySettings,
} from '../shared/telemetry';
import type { ExecutionEvent, ExecutionEventType } from '../shared/executionEvents';

const DAY = 86_400_000;
const MAX_RECORDS = 5000;
const MAX_EVENTS = 20_000;

/** What a runtime service knows about a finished turn; the service turns it into a record. */
export type TurnFacts = {
  chatId: string;
  workspaceId: string | null;
  runtime: CodingRuntime;
  model: string | null;
  effort: string | null;
  mode: 'chat' | 'work';
  route: string | null;
  startedAt: number;
  endedAt: number;
  firstEventAt: number | null;
  outcome: ExecutionOutcome;
  errorKind: string | null;
  activity: { kind: string; title?: string; command?: string; exitCode?: number | null; status?: string; paths?: string[] }[];
  approvals: { asked: number; approved: number; declined: number };
  questions: number;
  waiting?: { permissionMs: number; inputMs: number };
  usage: { inputTokens: number | null; outputTokens: number | null; contextWindow: number | null } | null;
  handoffId: string | null;
};

/**
 * Local execution telemetry and the multi-agent execution event log. Stored only in Milo's own
 * database; nothing here is sent anywhere. Off means nothing new is written.
 */
export class TelemetryService {
  constructor(
    private repo: Repository,
    private redact: (text: string) => string,
    private save: (suggestedName: string, content: string) => Promise<string | null> = async () => null,
  ) {
    this.prune();
  }

  settings(): TelemetrySettings {
    const s = this.repo.setting<Partial<TelemetrySettings>>('telemetry.settings', {});
    const retentionDays = RETENTION_CHOICES.includes(s.retentionDays as never) ? (s.retentionDays as number) : DEFAULT_TELEMETRY.retentionDays;
    return { enabled: s.enabled ?? DEFAULT_TELEMETRY.enabled, retentionDays };
  }

  configure(change: Partial<TelemetrySettings>) {
    const next = { ...this.settings(), ...change };
    if (!RETENTION_CHOICES.includes(next.retentionDays as never)) throw Error('Choose a retention of 7, 30, 90 or 365 days.');
    this.repo.saveSetting('telemetry.settings', next);
    this.prune();
    return this.settings();
  }

  /** Remove what is older than the retention period, and cap the tables. */
  prune(now = Date.now()) {
    const cutoff = new Date(now - this.settings().retentionDays * DAY).toISOString();
    const db = this.repo.db;
    db.prepare('DELETE FROM executions WHERE startedAt < ?').run(cutoff);
    db.prepare('DELETE FROM handoff_metrics WHERE at < ?').run(cutoff);
    db.prepare('DELETE FROM execution_events WHERE at < ?').run(cutoff);
    db.prepare('DELETE FROM executions WHERE id NOT IN (SELECT id FROM executions ORDER BY startedAt DESC LIMIT ?)').run(MAX_RECORDS);
    db.prepare('DELETE FROM execution_events WHERE seq NOT IN (SELECT seq FROM execution_events ORDER BY seq DESC LIMIT ?)').run(MAX_EVENTS);
  }

  /** A finished turn: one record, built only from what the runtime reported. */
  record(facts: TurnFacts): ExecutionRecord | null {
    if (!this.settings().enabled) return null;
    const commands = facts.activity.filter((a) => a.kind === 'command');
    const record: ExecutionRecord = {
      id: randomUUID(),
      schema: TELEMETRY_SCHEMA,
      chatId: facts.chatId,
      workspaceId: facts.workspaceId,
      runtime: facts.runtime,
      model: facts.model,
      effort: facts.effort,
      mode: facts.mode,
      route: facts.route,
      startedAt: new Date(facts.startedAt).toISOString(),
      endedAt: new Date(facts.endedAt).toISOString(),
      durationMs: Math.max(0, facts.endedAt - facts.startedAt),
      firstEventMs: facts.firstEventAt === null ? null : Math.max(0, facts.firstEventAt - facts.startedAt),
      outcome: facts.outcome,
      errorKind: facts.errorKind,
      tools: {
        total: facts.activity.filter((a) => ['command', 'tool', 'image'].includes(a.kind) || (a.kind === 'file' && a.paths?.length)).length,
        failed: facts.activity.filter((a) => /fail|error|declin/i.test(a.status || '')).length,
      },
      commands: { total: commands.length, failed: commands.filter((a) => typeof a.exitCode === 'number' && a.exitCode !== 0).length },
      // Paths the runtime named (a whole-turn diff entry has none and is not a file).
      filesChanged: new Set(facts.activity.filter((a) => a.kind === 'file').flatMap((a) => a.paths || [])).size,
      approvals: facts.approvals,
      questions: facts.questions,
      waiting: facts.waiting || { permissionMs: 0, inputMs: 0 },
      unavailable: { toolDurationMs: null, cost: null },
      tokens: facts.usage && (facts.usage.inputTokens !== null || facts.usage.outputTokens !== null)
        ? { input: facts.usage.inputTokens, output: facts.usage.outputTokens, contextWindow: facts.usage.contextWindow, source: `last usage update reported by ${facts.runtime}` }
        : null,
      handoffId: facts.handoffId,
      evidence: outcomeEvidence(facts.activity, facts.outcome),
    };
    // Command lines can carry secrets: redact them before they are stored.
    record.evidence.checks = record.evidence.checks.map((c) => ({ ...c, command: this.redact(c.command).slice(0, 200) }));
    this.repo.db
      .prepare('INSERT INTO executions(id,chatId,workspaceId,runtime,model,startedAt,outcome,record) VALUES(?,?,?,?,?,?,?,?)')
      .run(record.id, record.chatId, record.workspaceId, record.runtime, record.model, record.startedAt, record.outcome, JSON.stringify(record));
    if (facts.handoffId) this.handoffDelivered(facts.handoffId, facts.endedAt, facts.outcome);
    this.event({ executionId: record.id, chatId: record.chatId, workspaceId: record.workspaceId, actor: record.runtime, type: 'execution.finished', detail: { outcome: record.outcome, evidence: record.evidence.status, durationMs: record.durationMs } });
    return record;
  }

  handoffApproved(metric: Omit<HandoffMetric, 'status' | 'deliveredAfterMs' | 'firstTurn'>) {
    if (!this.settings().enabled) return;
    const m: HandoffMetric = { ...metric, status: 'pending', deliveredAfterMs: null, firstTurn: null };
    this.repo.db.prepare('INSERT OR REPLACE INTO handoff_metrics(id,chatId,at,record) VALUES(?,?,?,?)').run(m.id, m.chatId, m.at, JSON.stringify(m));
    this.event({ executionId: null, chatId: m.chatId, workspaceId: null, actor: 'user', type: 'handoff.approved', detail: { from: m.from, to: m.to, strategy: m.strategy, estimateTokens: m.estimateTokens } });
  }

  private handoffDelivered(id: string, at: number, outcome: ExecutionOutcome) {
    const row = this.repo.db.prepare('SELECT record FROM handoff_metrics WHERE id=?').get(id) as { record: string } | undefined;
    if (!row) return;
    const m = JSON.parse(row.record) as HandoffMetric;
    if (m.status === 'delivered') return;
    // Delivered only when the destination accepted the turn (an error before any work is not delivery).
    const delivered = outcome !== 'refused';
    const next: HandoffMetric = { ...m, status: delivered ? 'delivered' : m.status, deliveredAfterMs: delivered ? Math.max(0, at - Date.parse(m.at)) : null, firstTurn: outcome };
    this.repo.db.prepare('UPDATE handoff_metrics SET record=? WHERE id=?').run(JSON.stringify(next), id);
  }

  /** Append one execution event (the multi-agent foundation): small, typed, no content. */
  event(e: { executionId: string | null; chatId: string; workspaceId: string | null; actor: string; type: ExecutionEventType; detail?: Record<string, string | number | boolean | null> }) {
    if (!this.settings().enabled) return;
    // Best effort: an event for a conversation that is still an unsaved draft is skipped.
    if (!this.repo.db.prepare('SELECT 1 FROM chats WHERE id=?').get(e.chatId)) return;
    this.repo.db
      .prepare('INSERT INTO execution_events(executionId,chatId,workspaceId,at,actor,type,detail) VALUES(?,?,?,?,?,?,?)')
      .run(e.executionId, e.chatId, e.workspaceId, new Date().toISOString(), e.actor.slice(0, 40), e.type, JSON.stringify(e.detail || {}).slice(0, 2000));
  }

  events(chatId: string, limit = 200): ExecutionEvent[] {
    return (this.repo.db.prepare('SELECT * FROM execution_events WHERE chatId=? ORDER BY seq DESC LIMIT ?').all(chatId, limit) as any[])
      .map((r) => ({ seq: r.seq, executionId: r.executionId, chatId: r.chatId, workspaceId: r.workspaceId, at: r.at, actor: r.actor, type: r.type, detail: JSON.parse(r.detail) }))
      .reverse();
  }

  private records(filter: { workspaceId?: string; runtime?: CodingRuntime; model?: string | null; since?: string; outcome?: string } = {}): ExecutionRecord[] {
    const where: string[] = [];
    const args: (string | null)[] = [];
    if (filter.workspaceId) (where.push('workspaceId=?'), args.push(filter.workspaceId));
    if (filter.runtime) (where.push('runtime=?'), args.push(filter.runtime));
    if (filter.model !== undefined) (filter.model === null ? where.push('model IS NULL') : (where.push('model=?'), args.push(filter.model)));
    if (filter.since) (where.push('startedAt>=?'), args.push(filter.since));
    if (filter.outcome) (where.push('outcome=?'), args.push(filter.outcome));
    const sql = `SELECT record FROM executions${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY startedAt DESC LIMIT ${MAX_RECORDS}`;
    return (this.repo.db.prepare(sql).all(...args) as { record: string }[]).map((r) => JSON.parse(r.record));
  }

  summary(filter: PerformanceFilter = {}): PerformanceSummary {
    const since = filter.sinceDays ? new Date(Date.now() - filter.sinceDays * DAY).toISOString() : undefined;
    const records = this.records({ workspaceId: filter.workspaceId, runtime: filter.runtime, outcome: filter.outcome, since });
    const handoffs = (this.repo.db.prepare('SELECT record FROM handoff_metrics ORDER BY at DESC LIMIT 2000').all() as { record: string }[]).map((r) => JSON.parse(r.record) as HandoffMetric);
    const byStrategy: Record<string, number> = {};
    for (const h of handoffs) byStrategy[h.strategy] = (byStrategy[h.strategy] || 0) + 1;
    return {
      filter,
      settings: this.settings(),
      since: records.length ? records[records.length - 1].startedAt : null,
      total: records.length,
      groups: performanceGroups(records),
      handoffs: {
        total: handoffs.length,
        delivered: handoffs.filter((h) => h.status === 'delivered').length,
        pending: handoffs.filter((h) => h.status === 'pending').length,
        medianDeliveredAfterMs: median(handoffs.map((h) => h.deliveredAfterMs).filter((x): x is number => x !== null)),
        byStrategy,
      },
      recent: records.slice(0, 20),
    };
  }

  /** Facts with sample sizes for future routing; no ranking or recommendation. */
  evidence(query: HistoricalEvidenceQuery): HistoricalEvidence {
    const since = query.sinceDays ? new Date(Date.now() - query.sinceDays * DAY).toISOString() : undefined;
    const records = this.records({ workspaceId: query.workspaceId, runtime: query.runtime, model: query.model, since });
    const caveats = [
      'Counts describe past turns on this computer only; they do not predict future results.',
      'A "verified" outcome means a check the runtime reported exited 0 after the last change, not that the work is correct.',
    ];
    if (records.length < 10) caveats.push(`Only ${records.length} turn${records.length === 1 ? '' : 's'} match: too few to compare.`);
    if (!this.settings().enabled) caveats.push('Telemetry is turned off: no new turns are being recorded.');
    return { query, generatedAt: new Date().toISOString(), sampleSize: records.length, groups: performanceGroups(records), caveats };
  }

  clear(before?: string) {
    const db = this.repo.db;
    const cutoff = before || '9999';
    const removed = Number((db.prepare('DELETE FROM executions WHERE startedAt < ?').run(cutoff) as { changes: number | bigint }).changes);
    db.prepare('DELETE FROM handoff_metrics WHERE at < ?').run(cutoff);
    db.prepare('DELETE FROM execution_events WHERE at < ?').run(cutoff);
    return { removed };
  }

  /**
   * Export sanitized aggregates as JSON through a save dialog you confirm: per runtime and model
   * counts and medians, and handoff totals. No conversation ids, folders, commands or reasons.
   */
  async export() {
    const records = this.records();
    const s = this.summary();
    const content = JSON.stringify(
      { format: 'milo-telemetry-aggregate', schema: TELEMETRY_SCHEMA, exportedAt: new Date().toISOString(), since: s.since, turns: s.total, groups: s.groups, handoffs: s.handoffs, caveat: 'Counts of past turns on one computer; not a prediction or a ranking.' },
      null,
      2,
    );
    const path = await this.save(`milo-telemetry-${new Date().toISOString().slice(0, 10)}.json`, content);
    return { saved: Boolean(path), path, records: records.length };
  }
}
