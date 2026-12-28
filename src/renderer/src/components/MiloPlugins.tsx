import { Globe, Puzzle } from 'lucide-react';
import type { AutoRun } from '../../../shared/auto';
import { MEDIA } from '../../../shared/media';
import { WEB, type PlanPlugin, type PluginClick } from '../../../shared/miloPlugins';
import { onPhone } from '../device';
import { request } from '../state';
import type { Act } from './AutoLive';
import { Button } from './ui';

const GROUP = {
  look: 'Looks things up. Runs without asking once you approve the plan.',
  inside: 'Works inside the project. Runs without asking once you approve the plan.',
  outside: 'Can change something outside the project. Each change waits for your click.',
  work: 'Only for Work mode.',
};
const quoted = (titles: string[]) => titles.map((t) => `“${t}”`).join(' and ');

/** What an agent may do with it. The user ticks each tool. */
function Tools({ plugin, disabled, change }: { plugin: PlanPlugin; disabled: boolean; change: (name: string, on: boolean) => void }) {
  if (!plugin.tools.length) return null;
  return (
    <details className="plan-plugin-tools">
      <summary>{plugin.tools.filter((t) => t.on).length} of {plugin.tools.length} tools</summary>
      <ul>
        {plugin.tools.map((t) => (
          <li key={t.name}>
            <label>
              <input type="checkbox" checked={t.on} disabled={disabled || Boolean(t.blocked)} onChange={(e) => change(t.name, e.target.checked)} />
              <span><code>{t.name}</code>{t.asks && !t.blocked && <em>asks each time</em>}</span>
            </label>
            <small>{t.blocked || t.about.slice(0, 200)}</small>
            {t.blocked && plugin.id === MEDIA && !onPhone && <Button type="button" variant="ghost" aria-label={`Set up ${t.name}`} onClick={() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'models', target: '#media' } }))}>Set it up</Button>}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** The plugins of a plan. Approving it approves the ones that are on, with the tools that are ticked. */
export function PlanPlugins({ run, chatId, busy, act }: { run: AutoRun; chatId: string; busy: boolean; act: Act }) {
  const steps = run.steps.filter((s) => s.status === 'waiting');
  const plugins = (run.plugins || []).filter((p) => steps.some((s) => s.plugins?.includes(p.id)));
  if (!plugins.length) return null;
  const change = (id: string, to: { on?: boolean; add?: boolean; tool?: { name: string; on: boolean } }) => void act(() => request('auto.plugin', { chatId, id, ...to }));
  return (
    <div className="plan-skills plan-plugins" role="group" aria-label="Plugins">
      <h4>Plugins</h4>
      <p>Extra tools for agents, for this project only. Approving the plan approves the ones that are on.</p>
      <ul>
        {plugins.map((p) => (
          <li key={p.id} className={p.on ? '' : 'is-off'}>
            <input type="checkbox" role="switch" aria-label={`Use ${p.name}`} checked={p.on && p.state === 'ready'} disabled={busy || p.state !== 'ready'} onChange={(e) => change(p.id, { on: e.target.checked })} />
            <div>
              <strong>{p.name}</strong>
              {p.why && <span>{p.why}</span>}
              <small>For {quoted(steps.filter((s) => s.plugins?.includes(p.id)).map((s) => s.title))}</small>
              <small>{p.id === WEB ? 'Agents search the web and read public pages. Runs without asking once you approve the plan.' : GROUP[p.group]}</small>
              {p.launch && <small className="plan-plugin-launch">{p.publisher === 'You' ? 'Added by you: ' : p.publisher && `By ${p.publisher}: `}<code>{p.launch}</code></small>}
              {p.id === MEDIA && p.state === 'ready' && p.tools.some((t) => t.blocked) && <small className="plan-plugin-note">Some of its tools need to be set up first. You can also go on without them.</small>}
              {p.note && <small className="plan-plugin-note">{p.note}</small>}
              {p.state === 'ready' && <Tools plugin={p} disabled={busy || !p.on} change={(name, on) => change(p.id, { tool: { name, on } })} />}
            </div>
            {p.state === 'missing' && (onPhone ? <small>Add it on your computer.</small> : <Button type="button" disabled={busy} aria-label={`Add ${p.name}`} onClick={() => change(p.id, { add: true })}>Add</Button>)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Which plugins a step works with. */
export function StepPlugins({ run, ids }: { run: AutoRun; ids: string[] | undefined }) {
  const names = (run.plugins || []).filter((p) => p.on && ids?.includes(p.id)).map((p) => p.name);
  return names.length ? <small className="step-skills"><Puzzle size={13} aria-hidden="true" /> {names.length === 1 ? 'Plugin' : 'Plugins'}: {names.join(', ')}</small> : null;
}

const words = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value, null, 2));
function Click({ click, step, busy, answer }: { click: PluginClick; step: string; busy: boolean; answer: (allow: boolean) => void }) {
  const given = Object.entries(click.args);
  return (
    <article>
      <div>
        <strong>{click.name}: {click.tool}</strong>
        <p>“{step}” wants to do this outside the project. Only this step waits.</p>
        {given.length > 0 && (
          <dl className="plugin-click-args">
            {given.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{words(value)}</dd></div>)}
          </dl>
        )}
      </div>
      <footer>
        <Button type="button" variant="primary" disabled={busy} onClick={() => answer(true)}>Allow once</Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={() => answer(false)}>Do not allow</Button>
      </footer>
    </article>
  );
}

/** What waits for the user's word: changes outside the project, and plugins that are not what was approved any more. */
export function PluginAsks({ chatId, run, busy, act }: { chatId: string; run: AutoRun; busy: boolean; act: Act }) {
  if (['finished', 'stopped'].includes(run.status)) return null;
  const clicks = (run.clicks || []).filter((c) => c.state === 'open' && run.steps.some((s) => s.id === c.stepId && s.status === 'working'));
  const changed = (run.plugins || []).filter((p) => p.on && p.state === 'changed');
  if (!clicks.length && !changed.length) return null;
  const change = (id: string, to: { on?: boolean; tool?: { name: string; on: boolean } }) => void act(() => request('auto.plugin', { chatId, id, ...to }));
  return (
    <section className="auto-logins plugin-asks" aria-label="Plugins that wait for you">
      {clicks.map((c) => <Click key={c.id} click={c} step={run.steps.find((s) => s.id === c.stepId)?.title || 'A step'} busy={busy} answer={(allow) => void act(() => request('auto.click', { chatId, id: c.id, allow }))} />)}
      {changed.map((p) => (
        <article key={p.id}>
          <div>
            <strong>{p.name} is not what you approved any more</strong>
            <p>{p.note} Look at its tools before you approve it again.</p>
            {p.launch && <p><Globe size={13} aria-hidden="true" /> <code>{p.launch}</code></p>}
            <Tools plugin={p} disabled={busy} change={(name, on) => change(p.id, { tool: { name, on } })} />
          </div>
          <footer>
            <Button type="button" variant="primary" disabled={busy || !p.tools.some((t) => t.on)} onClick={() => change(p.id, { on: true })}>Approve again</Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => change(p.id, { on: false })}>Go on without it</Button>
          </footer>
        </article>
      ))}
    </section>
  );
}
