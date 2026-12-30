import { useEffect, useState } from 'react';
import { whole } from '../../../shared/contextView';
import type { CliRateLimit, CliRoute, CliRuntimeId, CliUsage } from '../../../shared/runtimes';
import { runtimeLabel } from '../../../shared/runtimes';
import { isPlanRoute } from '../../../shared/runtimes';
import { request } from '../state';
import { again, LeftRing, Meter } from './LeftRing';
import { modelKeys } from './SessionToolbar';

const count = (n: number) => (n >= 1_000_000 ? `${Number((n / 1_000_000).toFixed(1))}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
/** How hard the chosen model thinks, changed without choosing the model again. */
export function ThinkingLevels({ levels, value, disabled, choose }: { levels: { id: string; name: string }[]; value: string; disabled: boolean; choose: (id: string) => void }) {
  if (levels.length < 2) return null;
  return (
    <div className="model-fact">
      <span className="fact-name">Thinking</span>
      <div className="thinking-levels" role="listbox" aria-label="Thinking level" aria-orientation="horizontal" onKeyDown={modelKeys}>
        {levels.map((l) => (
          <button key={l.id} type="button" role="option" data-value={l.id} aria-selected={l.id === value} disabled={disabled} onClick={() => choose(l.id)}>
            {l.name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** What this conversation takes of the model's memory. `used` is what the agent reported last. */
export function ContextMeter({ used, limit }: { used: number | null; limit: number | null }) {
  if (used === null) return <Meter name="Context" left={null} text={limit ? `${count(limit)} tokens free. This chat has not used any yet.` : 'Shown after the first answer.'} />;
  if (!limit) return <Meter name="Context" left={null} text={`${count(used)} tokens used. The size of this model’s window is not reported.`} />;
  return <Meter name="Context" left={100 - (used / limit) * 100} text={`${whole(100 - (used / limit) * 100)}% left, ${count(used)} of ${count(limit)} used`} />;
}
export const contextOf = (usage: CliUsage | null | undefined) => ({ used: usage?.contextTokens ?? usage?.inputTokens ?? null, limit: usage?.contextWindow ?? null });

/** What is left of the plan, only as the service itself reports it. */
function PlanLimits({ limits }: { limits: CliRateLimit[] }) {
  return (
    <>
      {limits.map((l) => (
        <Meter
          key={l.label}
          name={l.label}
          left={l.reached ? 0 : 100 - (l.usedPercent ?? 100)}
          text={[l.reached || l.usedPercent === null ? 'Used up' : `${100 - whole(l.usedPercent)}% left`, l.resetsAt ? `new at ${again(l.resetsAt)}` : ''].filter(Boolean).join(' · ')}
        />
      ))}
    </>
  );
}

/** What this conversation fills of the model's memory, at the message box. */
export function ContextChip({ usage, fresh }: { usage: CliUsage | null | undefined; /** Nothing was said here yet, so all of it is left. */ fresh: boolean }) {
  const { used, limit } = contextOf(usage);
  return (
    <LeftRing of="context" left={used !== null && limit ? 100 - (used / limit) * 100 : used === null && fresh ? 100 : null}>
      <div className="model-facts">
        {used === null && fresh ? <Meter name="Context" left={100} text="This chat has not used any yet." /> : <ContextMeter used={used} limit={limit} />}
      </div>
    </LeftRing>
  );
}

/**
 * What is left of the chosen account's plan, beside the context: the limit that is nearest to its end. Nothing is
 * shown for an API key, which has no plan, and nothing while the service has not reported a limit.
 */
export function PlanChip({ runtime, route, account, working }: { runtime: CliRuntimeId; route: CliRoute; account: string | null; /** An answer is being written; the numbers are read again after it. */ working: boolean }) {
  const [limits, setLimits] = useState<CliRateLimit[] | null>(null);
  const plan = isPlanRoute(route);
  useEffect(() => setLimits(null), [runtime, route]);
  useEffect(() => {
    if (!plan || working) return;
    let live = true;
    void request('cliRuntime.status', { runtime, route })
      .then((s) => live && setLimits(s.rateLimits.filter((l) => l.usedPercent !== null || l.reached)))
      .catch(() => live && setLimits((now) => now || []));
    return () => void (live = false);
  }, [runtime, route, plan, working]);
  if (!plan || !limits?.length) return null;
  const used = Math.max(...limits.map((l) => (l.reached ? 100 : l.usedPercent ?? 100)));
  return (
    <LeftRing of="plan" left={100 - used}>
      <p>{account ? `${runtimeLabel[runtime]}, ${account}` : runtimeLabel[runtime]}</p>
      <div className="model-facts">
        <PlanLimits limits={limits} />
      </div>
    </LeftRing>
  );
}
