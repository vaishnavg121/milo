import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { UsageView } from '../../../shared/home';
import { runtimeLabel, type CliRateLimit } from '../../../shared/runtimes';
import { serviceLimits } from '../../../shared/freeSources';
import { request, useMilo } from '../state';
import { AgentLogo } from './AgentLogo';
import { Button } from './ui';

const time = (at: Date) => at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
/** “today at 21:40”, “tomorrow at 9:00”, “Friday at 13:30”, or the date when it is further away. */
export function whenWords(iso: string, now = new Date()) {
  const at = new Date(iso);
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(at) - day(now)) / 86_400_000);
  const name = days === 0 ? 'today' : days === 1 ? 'tomorrow' : days > 1 && days < 7 ? at.toLocaleDateString(undefined, { weekday: 'long' }) : at.toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
  return `${name} at ${time(at)}`;
}
export function agoWords(iso: string, now = Date.now()) {
  const min = Math.floor((now - Date.parse(iso)) / 60_000);
  if (min < 1) return 'read just now';
  if (min < 60) return `read ${min} ${min === 1 ? 'minute' : 'minutes'} ago`;
  const h = Math.floor(min / 60);
  return h < 24 ? `read ${h} ${h === 1 ? 'hour' : 'hours'} ago` : `read ${whenWords(iso, new Date(now))}`;
}
/** “5-hour limit” is “5 hours” above a bar, and “7-day limit” or “Weekly limit” is “Week”. */
export const windowName = (label: string) => (/^(7-day|week(ly)?)( limit)?$/i.test(label) ? 'Week' : label.replace(/^(\d+)-(hour|day)(?: limit)?$/i, (_, n, unit) => `${n} ${unit}${n === '1' ? '' : 's'}`));

function Bar({ limit }: { limit: CliRateLimit }) {
  const used = limit.reached ? 100 : limit.usedPercent === null ? null : Math.round(Math.min(100, Math.max(0, limit.usedPercent)));
  const name = windowName(limit.label);
  return (
    <div className="usage-limit">
      <strong>{name}</strong>
      <span>{used === null ? 'Not reported' : used === 100 ? 'Used up' : `${used}% used`}</span>
      {used !== null && <div className={`usage-bar${used >= 90 ? ' is-low' : used >= 70 ? ' is-near' : ''}`} role="meter" aria-label={`${name}, used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={used}><i style={{ width: `${used}%` }} /></div>}
      {limit.resetsAt && <small>Resets {whenWords(limit.resetsAt)}</small>}
    </div>
  );
}
const NOTE = {
  codex: 'Codex gave no number this time.',
  'claude-code': 'Claude Code tells its numbers with its next answer.',
  cursor: 'Cursor gives no number. You can see it on its own website.',
} as const;

/** What every connected account has used, as the service itself reports it. */
export function UsagePage() {
  const { attempt } = useMilo();
  const [view, setView] = useState<UsageView | null>(null);
  const [reading, setReading] = useState(false);
  const read = async () => {
    setReading(true);
    await attempt(async () => setView(await request('usage.view', undefined)));
    setReading(false);
  };
  useEffect(() => {
    void read();
    const t = setInterval(() => document.visibilityState === 'visible' && void request('usage.view', undefined).then(setView, () => {}), 60_000);
    return () => clearInterval(t);
  }, []);
  const online = view?.free.filter((s) => !s.local) || [];
  const local = view?.free.filter((s) => s.local) || [];
  return (
    <div className="usage-page">
      <div className="usage-head">
        <p className="group-description">What every connected account has used, as the service itself reports it.</p>
        <Button disabled={reading} onClick={() => void read()}><RefreshCw size={15} aria-hidden="true" /> {reading ? 'Reading…' : 'Read again'}</Button>
      </div>
      <section className="control-group" id="provider-usage" tabIndex={-1}>
        <h2>Plans</h2>
        <ul className="control-card usage-list" aria-label="Plans" aria-busy={!view}>
          {!view && <li><p>Asking your agents…</p></li>}
          {view && !view.plans.length && <li><p>No plan is connected. Sign in to Codex, Claude Code or Cursor under AI &amp; Agents.</p></li>}
          {view?.plans.map((p) => (
            <li key={`${p.runtime}/${p.route}`}>
              <AgentLogo runtime={p.runtime} size={36} />
              <div>
                <strong>{[runtimeLabel[p.runtime], p.name].filter(Boolean).join(', ')}</strong>
                <small>{[p.plan && p.plan.replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase()), p.readAt && agoWords(p.readAt)].filter(Boolean).join(' · ')}</small>
                {p.limits.length ? <div className="usage-limits">{p.limits.map((l) => <Bar key={l.label} limit={l} />)}</div> : <p>{NOTE[p.runtime]}</p>}
              </div>
              {p.runtime === 'cursor' && <Button onClick={() => void attempt(async () => void (await request('link.open', { url: 'https://cursor.com/dashboard', external: true })))}>Open</Button>}
            </li>
          ))}
        </ul>
      </section>
      {online.length > 0 && (
        <section className="control-group">
          <h2>Free services</h2>
          <ul className="control-card usage-list" aria-label="Free services">
            {online.map((s) => (
              <li key={s.id}>
                <AgentLogo runtime="opencode" model={s.name} size={36} />
                <div>
                  <strong>{s.name}</strong>
                  <small>{s.rests.length ? 'At a limit' : `${s.models} free ${s.models === 1 ? 'model' : 'models'}, ready`}</small>
                  {s.rests.map((r) => <p key={r.id}>{r.name !== s.name && `${r.name}: `}{r.why}. Milo tries again {whenWords(r.until)}.</p>)}
                  <p>{serviceLimits(s.id)}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="group-description">Free services don’t tell Milo how much is used. Milo notices when one is at its limit, and goes on with another.</p>
        </section>
      )}
      {local.length > 0 && (
        <section className="control-group">
          <h2>On this computer</h2>
          <ul className="control-card usage-list" aria-label="On this computer">
            {local.map((s) => (
              <li key={s.id}>
                <AgentLogo runtime="opencode" model={s.name} size={36} />
                <div><strong>{s.name}</strong><small>{s.models} {s.models === 1 ? 'model' : 'models'}</small><p>No limit. They use your computer’s own power.</p></div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
