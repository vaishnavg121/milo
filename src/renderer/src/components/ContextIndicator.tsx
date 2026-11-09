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
  const usage = session?.contextUsage;
  const matches = usage && usage.providerId === model?.providerId && usage.modelId === model.id;
  const limit = model?.contextLimit;
  const stale =
    !connected ||
    draft ||
    usage?.stale ||
    session?.state === 'running' ||
    session?.state === 'permission' ||
    session?.state === 'disconnected';
  const known = Boolean(matches && usage && usage.used > 0);
  const percent = known && limit ? Math.round((usage!.used / limit) * 100) : null;
  const percentLabel = percent === 0 ? '<1' : percent;
  const label = known
    ? `Last ${count(usage!.used)}${limit ? ` / ${count(limit)}` : ''}${stale ? ' · stale' : ''}`
    : 'Context unavailable';
  return (
    <>
      <button
        type="button"
        className="context-chip"
        aria-label="Context usage"
        title={`${label}. Last-response estimate; not historical usage or account quota.`}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        aria-haspopup="dialog"
        aria-expanded={Boolean(anchor)}
      >
        <span className="context-meter" aria-hidden>
          <span
            style={{ width: `${percent === null ? 0 : Math.max(0, Math.min(100, percent))}%` }}
          />
        </span>
        <span>
          {known && percent !== null ? `${stale ? 'Last ' : '~'}${percentLabel}%` : 'Context'}
        </span>
      </button>
      {anchor && (
        <ComposerPopover anchor={anchor} close={() => setAnchor(null)} title="Context usage">
          <dl className="context-details">
            <dt>Selected model</dt>
            <dd>{model?.name || 'Unknown'}</dd>
            <dt>Context-window limit</dt>
            <dd>
              {limit ? `${limit.toLocaleString()} tokens · resolved OpenCode model` : 'Unknown'}
            </dd>
            <dt>Last-response footprint</dt>
            <dd>
              {label}
              {percent !== null ? ` (approximately ${percentLabel}%)` : ''}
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
            <dd>{usage?.compaction || 'Unknown'}</dd>
            <dt>Source</dt>
            <dd>
              Last completed OpenCode response: input + cached input + output. Approximate; drafts
              and compaction can change the active context.
            </dd>
          </dl>
          <p>Historical totals, billing, subscription quota and rate limits are separate.</p>
        </ComposerPopover>
      )}
    </>
  );
}
