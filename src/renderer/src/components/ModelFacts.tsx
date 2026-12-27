import { useEffect, useState } from 'react';
import type { CliRateLimit, CliRoute, CliRuntimeId, CliUsage } from '../../../shared/runtimes';
import { runtimeLabel } from '../../../shared/runtimes';
import { isPlanRoute } from '../../../shared/runtimes';
import { request } from '../state';
import { modelKeys } from './SessionToolbar';

const count = (n: number) => (n >= 1_000_000 ? `${Number((n / 1_000_000).toFixed(1))}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
const whole = (n: number) => Math.min(100, Math.max(0, Math.round(n)));
const again = (iso: string) => {
  const at = new Date(iso);
  const time = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return at.toDateString() === new Date().toDateString() ? time : `${at.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
};

/** How hard the chosen model thinks, changed without choosing the model again. */
export function ThinkingLevels({ levels, value, disabled, choose }: { levels: { id: string; name: string }[]; value: string; disabled: boolean; choose: (id: string) => void }) {
  if (levels.length < 2) return null;
  return (
    <div className="model-fact">
      <span className="fact-name">Thinking</span>
      <div className="thinking-levels" role="listbox" aria-label="Thinking level" aria-orientation="horizontal" onKeyDown={modelKeys}>
        {levels.map((l) => (
          <button key={l.id} type="button" role="option" data-value={l.id} aria-selected={l.id === value} disabled={disabled} onClick={() => l.id !== value && choose(l.id)}>
            {l.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function Meter({ name, used, text }: { name: string; used: number | null; text: string }) {
  return (
    <div className="model-fact">
      <span className="fact-name">{name}</span>
      <div className="fact-meter">
        {used !== null && (
          <span className={`meter${used >= 90 ? ' is-full' : used >= 75 ? ' is-high' : ''}`} role="meter" aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={whole(used)}>
            <i style={{ width: `${whole(used)}%` }} />
          </span>
        )}
        <small>{text}</small>
      </div>
    </div>
  );
}

/** What this conversation takes of the model's memory. `used` is what the agent reported last. */
export function ContextMeter({ used, limit }: { used: number | null; limit: number | null }) {
  if (used === null) return <Meter name="Context" used={null} text={limit ? `${count(limit)} tokens free. This chat has not used any yet.` : 'Shown after the first answer.'} />;
  if (!limit) return <Meter name="Context" used={null} text={`${count(used)} tokens used. The size of this model’s window is not reported.`} />;
  return <Meter name="Context" used={(used / limit) * 100} text={`${count(used)} of ${count(limit)} used, ${whole(100 - (used / limit) * 100)}% left`} />;
}
export const contextOf = (usage: CliUsage | null | undefined) => ({ used: usage?.contextTokens ?? usage?.inputTokens ?? null, limit: usage?.contextWindow ?? null });

/** How much of the plan is used and left, only as the service itself reports it. */
export function PlanLimits({ runtime, route }: { runtime: CliRuntimeId; route: CliRoute }) {
  const [limits, setLimits] = useState<CliRateLimit[] | null>(null);
  const plan = isPlanRoute(route);
  useEffect(() => {
    if (!plan) return;
    let live = true;
    setLimits(null);
    void request('cliRuntime.status', { runtime, route })
      .then((s) => live && setLimits(s.rateLimits.filter((l) => l.usedPercent !== null || l.reached)))
      .catch(() => live && setLimits([]));
    return () => void (live = false);
  }, [runtime, route, plan]);
  if (!plan) return <Meter name="Plan" used={null} text="Paid through your API key, so there is no plan limit." />;
  if (!limits) return <Meter name="Plan" used={null} text="Asking how much is left…" />;
  if (!limits.length)
    return <Meter name="Plan" used={null} text={runtime === 'claude-code' ? 'Claude Code tells Milo this while it works. Nothing reported yet.' : `${runtimeLabel[runtime]} does not report how much is left.`} />;
  return (
    <>
      {limits.map((l) => (
        <Meter
          key={l.label}
          name={l.label}
          used={l.usedPercent ?? 100}
          text={[l.usedPercent === null ? 'Used up' : `${whole(l.usedPercent)}% used, ${100 - whole(l.usedPercent)}% left`, l.resetsAt ? `new at ${again(l.resetsAt)}` : ''].filter(Boolean).join(' · ')}
        />
      ))}
    </>
  );
}
