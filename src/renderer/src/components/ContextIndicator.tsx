import { contextView } from '../../../shared/contextView';
import { useState } from 'react';
import type { AgentModel, AgentSession } from '../../../shared/agent';
import { ComposerPopover } from './ComposerPopover';
const count = (n: number) => (n >= 1000 ? `${Number((n / 1000).toFixed(1))}k` : String(n));
export function ContextIndicator({
  session,
  model,
  connected,
  draft = false,
}: {
  session?: AgentSession | null;
  model?: AgentModel;
  connected: boolean;
  draft?: boolean;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { usage, limit, stale, percent, remaining, tone } = contextView(
    session,
    model,
    connected,
    draft,
  );
  const known = Boolean(usage);
  const percentLabel = percent === null ? '—' : percent > 0 && percent < 1 ? '<1%' : `${Math.round(percent)}%`;
  const label = known
    ? `Last known ${count(usage!.used)}${limit ? ` / ${count(limit)}` : ''}${stale ? ' · stale' : ''}`
    : 'Context unavailable';
  return (
    <>
      <button
        type="button"
        className="usage-chip cli-usage"
        aria-label="Context usage"
        title={`${label}. Last-response estimate; not historical usage or account quota.`}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        aria-haspopup="dialog"
        aria-expanded={Boolean(anchor)}
      >
        <svg className="context-ring" data-tone={tone} viewBox="0 0 28 28" aria-hidden="true">
          <circle cx="14" cy="14" r="11" className="context-track" />
          {percent !== null && (
            <circle
              cx="14"
              cy="14"
              r="11"
              className="context-fill"
              strokeDasharray={`${Math.min(100, percent) * 0.69115} 69.115`}
              transform="rotate(-90 14 14)"
            />
          )}
        </svg>
        {percent !== null && <span><span className="usage-name">Context </span>{percentLabel}</span>}
      </button>
      {anchor && (
        <ComposerPopover anchor={anchor} close={() => setAnchor(null)} title="Context usage">
          <h3>Context window</h3>
          <p>
            {known ? 'Last known response footprint' : 'Context unavailable'}
            {stale && known ? ' · stale' : ''}
          </p>
          {percent !== null && (
            <progress
              aria-label="Last known context usage"
              value={Math.min(100, percent)}
              max={100}
            />
          )}
          <dl className="context-details">
            <dt>Last known usage</dt>
            <dd>{known ? `${usage!.used.toLocaleString()} tokens` : 'Unavailable'}</dd>
            <dt>Remaining at last measurement</dt>
            <dd>{remaining === null ? 'Unavailable' : `${remaining.toLocaleString()} tokens`}</dd>
            <dt>Usage</dt>
            <dd>{percentLabel}</dd>
            <dt>Selected model</dt>
            <dd>{model?.name || 'Unknown'}</dd>
            <dt>Context-window limit</dt>
            <dd>
              {limit ? `${limit.toLocaleString()} tokens · resolved OpenCode model` : 'Unknown'}
            </dd>
            <dt>Last-response footprint</dt>
            <dd>
              {label}
              {percent !== null ? ` (approximately ${percentLabel})` : ''}
            </dd>
            {known && (
              <>
                <dt>Reported tokens</dt>
                <dd>
                  {usage!.input.toLocaleString()} input · {usage!.output.toLocaleString()} output ·{' '}
                  {usage!.reasoning.toLocaleString()} reasoning
                </dd>
                <dt>Cache</dt>
                <dd>
                  {usage!.cacheRead.toLocaleString()} read · {usage!.cacheWrite.toLocaleString()}{' '}
                  write
                </dd>
                <dt>Last updated</dt>
                <dd>{new Date(usage!.at).toLocaleString()}</dd>
              </>
            )}
            <dt>Compaction</dt>
            <dd>{matchesCompaction(session, model)}</dd>
            <dt>Source</dt>
            <dd>
              Last completed OpenCode response: input + cached input + output. Approximate; drafts
              and compaction can change the active context.
            </dd>
          </dl>
          {tone !== 'normal' && (
            <p role="status">
              {tone === 'danger' ? 'Near capacity' : 'Approaching the context limit'} at the last
              measurement.
            </p>
          )}
          <p>Historical totals, billing, subscription quota and rate limits are separate.</p>
        </ComposerPopover>
      )}
    </>
  );
}

function matchesCompaction(
  session: AgentSession | null | undefined,
  model: AgentModel | undefined,
) {
  return session?.contextUsage?.providerId === model?.providerId &&
    session?.contextUsage?.modelId === model?.id
    ? session?.contextUsage?.compaction || 'Unknown'
    : 'Unknown';
}
