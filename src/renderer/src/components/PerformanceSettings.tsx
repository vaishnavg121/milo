import { useEffect, useState } from 'react';
import { OUTCOMES, RETENTION_CHOICES, type ExecutionRecord, type PerformanceFilter, type PerformanceSummary } from '../../../shared/telemetry';
import { runtimeLabel } from '../../../shared/runtimes';
import { request } from '../state';
import { Button } from './ui';
import { ChartNoAxesColumn } from 'lucide-react';
import { SettingsGroup, SettingsRow } from './SettingsControls';

const label = (r: string) => (runtimeLabel as Record<string, string>)[r] || (r === 'opencode' ? 'OpenCode' : r);
const seconds = (ms: number | null) => (ms === null ? '—' : ms < 10_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms / 1000)} s`);
const EVIDENCE: Record<ExecutionRecord['evidence']['status'], string> = {
  verified: 'Verified by a reported check',
  'failed-check': 'A check failed',
  unverified: 'Not verified',
  'not-applicable': 'Nothing to verify',
};

/**
 * Settings → AI & Agents → Performance: what Milo recorded locally about agent turns. Counts and
 * times only, as the runtimes reported them; no scores, rankings or recommendations.
 */
export function PerformanceSettings() {
  const [summary, setSummary] = useState<PerformanceSummary | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState<PerformanceFilter>({});
  const [folder, setFolder] = useState<string | null>(null);
  useEffect(() => {
    void request('workspace.state', undefined).then((w) => setFolder(w.activeId)).catch(() => {});
  }, []);
  const load = (f = filter) =>
    request('telemetry.summary', f)
      .then(setSummary)
      .catch((e: Error) => setError(e.message));
  useEffect(() => void load(filter), [filter]);
  const change = (next: Partial<PerformanceFilter>) => {
    const merged = { ...filter, ...next };
    for (const k of Object.keys(merged) as (keyof PerformanceFilter)[]) if (merged[k] === undefined || merged[k] === '') delete merged[k];
    setFilter(merged);
  };
  const act = async (work: () => Promise<unknown>) => {
    setError('');
    setNotice('');
    try {
      await work();
      await load();
    } catch (e) {
      await load();
      setError((e as Error).message);
    }
  };
  const s = summary;
  return (
    <SettingsGroup
      icon={<ChartNoAxesColumn size={20} />}
      title="Performance"
      id="performance-management"
      description="What Milo recorded about agent turns on this computer: outcomes, times, approvals and reported checks. Stored only here; no prompts, replies, source code or credentials. Codex, Claude Code and Cursor turns are recorded; OpenCode and Antigravity turns are not yet."
    >
      <SettingsRow title="Record performance locally" description="Off: nothing new is recorded. Existing records stay until you delete them or they expire.">
        <input
          role="switch"
          type="checkbox"
          aria-label="Record performance locally"
          checked={s?.settings.enabled ?? true}
          disabled={!s}
          onChange={(e) => {
            // Move at once; load() puts it back if saving fails.
            const enabled = e.target.checked;
            setSummary((now) => now && { ...now, settings: { ...now.settings, enabled } });
            void act(() => request('telemetry.configure', { enabled }));
          }}
        />
      </SettingsRow>
      <SettingsRow title="Keep records for" description="Older records are deleted automatically.">
        <select
          aria-label="Keep performance records for"
          value={s?.settings.retentionDays ?? 30}
          disabled={!s}
          onChange={(e) => void act(() => request('telemetry.configure', { retentionDays: Number(e.target.value) as 7 | 30 | 90 | 365 }))}
        >
          {RETENTION_CHOICES.map((d) => (
            <option key={d} value={d}>
              {d === 365 ? '1 year' : `${d} days`}
            </option>
          ))}
        </select>
      </SettingsRow>
      <div className="settings-actions">
        <Button
          disabled={!s?.total}
          onClick={() =>
            void act(async () => {
              const r = await request('telemetry.export', undefined);
              setNotice(r.saved ? `Exported ${r.records} record${r.records === 1 ? '' : 's'} to ${r.path}.` : 'Export cancelled.');
            })
          }
        >
          Export…
        </Button>
        <Button
          data-tone="destructive"
          disabled={!s?.total && !s?.handoffs.total}
          onClick={() =>
            void act(async () => {
              const r = await request('telemetry.clear', undefined);
              setNotice(r.removed ? `Deleted ${r.removed} record${r.removed === 1 ? '' : 's'}.` : 'Nothing was deleted.');
            })
          }
        >
          Delete records…
        </Button>
      </div>
      <div className="perf-filters" role="group" aria-label="Filter performance records">
        <select aria-label="Runtime" value={filter.runtime || ''} onChange={(e) => change({ runtime: (e.target.value || undefined) as PerformanceFilter['runtime'] })}>
          <option value="">All runtimes</option>
          <option value="codex">Codex</option>
          <option value="claude-code">Claude Code</option>
          <option value="cursor">Cursor</option>
        </select>
        <select aria-label="Outcome" value={filter.outcome || ''} onChange={(e) => change({ outcome: (e.target.value || undefined) as PerformanceFilter['outcome'] })}>
          <option value="">All outcomes</option>
          {OUTCOMES.map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
        <select aria-label="Period" value={filter.sinceDays || ''} onChange={(e) => change({ sinceDays: (Number(e.target.value) || undefined) as PerformanceFilter['sinceDays'] })}>
          <option value="">All kept records</option>
          <option value="1">Last day</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
        </select>
        <label className="perf-folder">
          <input type="checkbox" aria-label="Only the open folder" disabled={!folder} checked={Boolean(filter.workspaceId)} onChange={(e) => change({ workspaceId: e.target.checked && folder ? folder : undefined })} /> Only the open folder
        </label>
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className="inline-error">{error}</p>}
      {!s ? (
        <p className="muted">Loading…</p>
      ) : !s.total ? (
        <p className="muted" aria-label="No performance records">{Object.keys(filter).length ? 'No recorded turns match these filters.' : 'No agent turns recorded yet. Records appear here after a Codex, Claude Code or Cursor turn finishes.'}</p>
      ) : (
        <>
          <p className="muted">
            {s.total} turn{s.total === 1 ? '' : 's'} since {new Date(s.since!).toLocaleDateString()}. Medians, with how many turns each value comes from. These describe past turns here; they do not rank models.
          </p>
          <div className="perf-table-wrap">
            <table className="perf-table" aria-label="Performance by runtime and model">
              <thead>
                <tr>
                  <th scope="col">Runtime · model</th>
                  <th scope="col">Turns</th>
                  <th scope="col" title="Completed · stopped · errors (including refused and interrupted)">Done · stopped · errors</th>
                  <th scope="col" title="Verified: a test, type check, build or lint the runtime reported exited 0 after the last change">Verified · check failed</th>
                  <th scope="col" title="Median turn time, and median time to the runtime's first event">Median time (first event)</th>
                  <th scope="col" title="Tokens as reported, and how many turns reported them">Tokens reported</th>
                  <th scope="col">Tool failures</th>
                  <th scope="col">Last completed</th>
                </tr>
              </thead>
              <tbody>
                {s.groups.map((g) => (
                  <tr key={`${g.runtime}:${g.model}`}>
                    <th scope="row">
                      {label(g.runtime)} · {g.model || 'default'}
                    </th>
                    <td>{g.runs}</td>
                    <td>
                      {g.outcomes.complete} · {g.outcomes.stopped + g.outcomes['stop-unconfirmed']} · {g.outcomes.error + g.outcomes.refused + g.outcomes.interrupted}
                    </td>
                    <td>
                      {g.verified} · {g.failedCheck}
                    </td>
                    <td>
                      {seconds(g.medianDurationMs)} ({seconds(g.medianFirstEventMs)})
                    </td>
                    <td title={`${g.tokens.reportedRuns} of ${g.runs} turns reported tokens`}>
                      {g.tokens.reportedRuns ? `${(g.tokens.input + g.tokens.output).toLocaleString('en-US')} (${g.tokens.reportedRuns}/${g.runs})` : '—'}
                    </td>
                    <td>{g.toolFailures}</td>
                    <td>{g.lastCompletedAt ? new Date(g.lastCompletedAt).toLocaleDateString() : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted">Not reported by these runtimes, so never shown or estimated: per-tool durations and cost.</p>
          <p className="muted">
            Handoffs: {s.handoffs.total} approved, {s.handoffs.delivered} delivered, {s.handoffs.pending} waiting
            {s.handoffs.medianDeliveredAfterMs !== null ? `; median ${seconds(s.handoffs.medianDeliveredAfterMs)} from approval to delivery` : ''}.
            {Object.keys(s.handoffs.byStrategy).length ? ` By strategy: ${Object.entries(s.handoffs.byStrategy).map(([k, n]) => `${k} ${n}`).join(', ')}.` : ''}
          </p>
          <details className="perf-recent">
            <summary>Recent turns ({s.recent.length})</summary>
            <ul aria-label="Recent turns">
              {s.recent.map((r) => (
                <li key={r.id}>
                  <strong>{label(r.runtime)}</strong> · {r.model || 'default'} · {r.outcome} · {seconds(r.durationMs)} · <span>{EVIDENCE[r.evidence.status]}</span>
                  <small> — {r.evidence.reason}{r.waiting.permissionMs + r.waiting.inputMs > 0 ? ` Waited ${seconds(r.waiting.permissionMs + r.waiting.inputMs)} for you.` : ''}</small>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </SettingsGroup>
  );
}
