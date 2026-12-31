import { useState } from 'react';
import { Dropped } from './Skills';
import { Globe, Puzzle } from 'lucide-react';
import type { AutoRun } from '../../../shared/auto';
import { LICENCE_NOTE, MEDIA, MEDIA_WORDS, MODEL_OF, inBytes } from '../../../shared/media';
import { WEB, type PlanConnect, type PlanPlugin, type PluginClick } from '../../../shared/miloPlugins';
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
            {t.blocked && plugin.id === MEDIA && <Button type="button" variant="ghost" aria-label={`Set up ${t.name}`} onClick={setUp}>Set it up</Button>}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** The project wants a tool whose model is not on this computer yet: the user downloads it here, or goes on without. */
function Wanted({ plugin, busy, get, deciding }: { plugin: PlanPlugin; busy: boolean; get: (tool: string, yes: boolean) => void; deciding: boolean }) {
  const wanted = plugin.id === MEDIA ? plugin.tools.filter((t) => t.wanted || (t.on && t.get?.loading)) : [];
  if (!wanted.length) return null;
  return (
    <ul className="plan-wanted" aria-label="Needed for this project">
      {wanted.map((t) => {
        const { thing, model } = MEDIA_WORDS[MODEL_OF[t.name]] || { thing: t.name, model: '' };
        const loading = t.get?.loading;
        return (
          <li key={t.name}>
            <div>
              <strong>{loading ? `The model for ${thing} is being downloaded` : `This project wants ${thing}`}</strong>
              <small>
                {loading ? 'You can go on. The step that needs it waits until it is there.' : t.get ? `It needs ${model} on ${onPhone ? 'your' : 'this'} computer: one download of ${inBytes(t.get.bytes)}.${LICENCE_NOTE[MODEL_OF[t.name]] || ''} ${deciding ? 'Without it, the project is built without this part.' : 'Meanwhile the project goes on without this part.'}` : t.blocked || 'It is there, and was not allowed for this project yet.'}
              </small>
            </div>
            {!loading && (
              <div className="plan-wanted-actions">
                {t.name === 'make_picture' && <Button type="button" onClick={setUp}>Connect a free service</Button>}
                {(t.get || !t.blocked) && <Button type="button" variant={t.name === 'make_picture' ? 'ghost' : 'primary'} disabled={busy} onClick={() => get(t.name, true)}>{t.get ? `Download (${inBytes(t.get.bytes)})` : 'Allow'}</Button>}
                {!t.get && t.blocked && t.name !== 'make_picture' && <Button type="button" aria-label={`Set up ${t.name}`} onClick={setUp}>Set it up</Button>}
                <Button type="button" variant="ghost" aria-label={`Go on without ${thing}`} disabled={busy} onClick={() => get(t.name, false)}>Go on without</Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
const setUp = () => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'models', target: '#media' } }));

/** It works with the user's own account at a service. They sign in there, right from the plan, or go on without it. */
function Account({ plugin: p, busy, connect }: { plugin: PlanPlugin; busy: boolean; connect: (c: PlanConnect) => void }) {
  const [key, setKey] = useState('');
  if (p.connecting) return <div className="plan-account" role="status"><small>Sign in on the page that opened in your browser. Then you see its tools here.</small><Button type="button" variant="ghost" onClick={() => connect({ stop: true })}>Not now</Button></div>;
  if (p.account!.by === 'sign-in') return <div className="plan-account"><small>This project would use your own account there. Without it the project goes on.</small><Button type="button" variant="primary" disabled={busy} aria-label={`Connect ${p.name}`} onClick={() => connect({})}>Connect</Button></div>;
  const { what, url } = p.account as { what: string; url: string };
  // Not a form: the plan may stand in one.
  return (
    <div className="plan-account">
      <small>{what} It stays on {onPhone ? 'your' : 'this'} computer, encrypted by Windows, and no agent sees it.</small>
      <input type="password" autoComplete="off" aria-label={`Key for ${p.name}`} value={key} onChange={(e) => setKey(e.target.value)} />
      <Button type="button" variant="primary" disabled={busy || key.trim().length < 4} aria-label={`Connect ${p.name}`} onClick={() => (connect({ key: key.trim() }), setKey(''))}>Connect</Button>
      <Button type="button" variant="ghost" onClick={() => void request('link.open', { url, external: true })}>Get one</Button>
    </div>
  );
}

/** The plugins of a plan. Approving it approves the ones that are on, with the tools that are ticked. */
export function PlanPlugins({ run, chatId, busy, act }: { run: AutoRun; chatId: string; busy: boolean; act: Act }) {
  const steps = run.steps.filter((s) => s.status === 'waiting');
  const plugins = (run.plugins || []).filter((p) => steps.some((s) => s.plugins?.includes(p.id)));
  const dropped = run.droppedPlugins?.map((d) => ({ ...d, source: d.source.replace(/^registry:/, '') }));
  const left = run.leftPlugins?.length ? <ul className="plan-plugins-left" aria-label="Plugins this plan does without">{run.leftPlugins.map((l) => <li key={l.name}><small><strong>Without {l.name}:</strong> {l.why}</small></li>)}</ul> : null;
  if (!plugins.length) return dropped?.length || left ? <div className="plan-skills plan-plugins" role="group" aria-label="Plugins"><h4>Plugins</h4><p>None for this plan.</p>{left}<Dropped skills={dropped} what="plugin" /></div> : null;
  const change = (id: string, to: { on?: boolean; add?: boolean; tool?: { name: string; on: boolean }; get?: { tool: string; yes: boolean }; connect?: PlanConnect }) => void act(() => request('auto.plugin', { chatId, id, ...to }));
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
              {p.state === 'ready' && <Wanted plugin={p} busy={busy} deciding get={(tool, yes) => change(p.id, { get: { tool, yes } })} />}
              {p.found && <small>Milo has not reviewed it. {p.found.good.join(' ')} Each use waits for your click.</small>}
              {p.reading && <small role="status">Milo connects to it without telling it anything, and a model reads what its tools say…</small>}
              {p.note && <small className="plan-plugin-note">{p.note}</small>}
              {p.account && p.state !== 'ready' && <Account plugin={p} busy={busy} connect={(c) => change(p.id, { connect: c })} />}
              {p.state === 'ready' && <Tools plugin={p} disabled={busy || !p.on} change={(name, on) => change(p.id, { tool: { name, on } })} />}
            </div>
            {p.state === 'missing' && !p.account && !p.reading && <Button type="button" disabled={busy} aria-label={`Add ${p.name}`} onClick={() => change(p.id, { add: true })}>Add</Button>}
          </li>
        ))}
      </ul>
      {left}
      <Dropped skills={dropped} what="plugin" />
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
  const over = ['finished', 'stopped'].includes(run.status);
  // After the end too: what is allowed then is added to the finished project.
  const wants = run.awaiting === 'approval' ? [] : (run.plugins || []).filter((p) => p.on && p.state === 'ready' && p.id === MEDIA && p.tools.some((t) => t.wanted || (t.on && t.get?.loading)));
  if (over && !wants.length) return null;
  const clicks = over ? [] : (run.clicks || []).filter((c) => c.state === 'open' && run.steps.some((s) => s.id === c.stepId && s.status === 'working'));
  const changed = over ? [] : (run.plugins || []).filter((p) => p.on && p.state === 'changed');
  if (!clicks.length && !changed.length && !wants.length) return null;
  const change = (id: string, to: { on?: boolean; tool?: { name: string; on: boolean }; get?: { tool: string; yes: boolean } }) => void act(() => request('auto.plugin', { chatId, id, ...to }));
  return (
    <section className="auto-logins plugin-asks" aria-label="Plugins that wait for you">
      {clicks.map((c) => <Click key={c.id} click={c} step={run.steps.find((s) => s.id === c.stepId)?.title || 'A step'} busy={busy} answer={(allow) => void act(() => request('auto.click', { chatId, id: c.id, allow }))} />)}
      {wants.map((p) => <Wanted key={p.id} plugin={p} busy={busy} deciding={false} get={(tool, yes) => change(p.id, { get: { tool, yes } })} />)}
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
