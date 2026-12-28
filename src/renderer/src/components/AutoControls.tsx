import { useState, type ReactNode } from 'react';
import { Hand, MessageSquare, Pause, Play, Repeat, Send, ShieldCheck } from 'lucide-react';
import { autoLabel, teamOf, type AutoPick, type AutoRun, type AutoStep, type AutoTeam, type AutoView } from '../../../shared/auto';
import { plainly } from '../../../shared/doing';
import { request } from '../state';
import { AgentLogo } from './AgentLogo';
import { ChooseModel, type Act } from './AutoLive';
import { SHARE, Switch, TEAM } from './MiloSetup';
import { Button } from './ui';

const who = (p: AutoPick) => `${autoLabel[p.runtime]} ${p.modelName}${p.effort ? ` · ${p.effort}` : ''}`;

/** Everything one can do about a project while it runs, in one place and in words. The agents' pills offer the same. */
export function AutoControls({ chatId, view, run, busy, act, openChat, hasOpenCode, picker }: { /** Who picks the agents. */ picker: ReactNode; chatId: string; view: AutoView; run: AutoRun; busy: boolean; act: Act; openChat: (id: string) => void; hasOpenCode: boolean }) {
  const [choosing, setChoosing] = useState<{ step: AutoStep | null } | null>(null);
  const over = ['finished', 'stopped'].includes(run.status);
  const step = (s: AutoStep, action: 'hold' | 'go' | 'take' | 'back') => act(() => request('auto.step', { chatId, stepId: s.id, action }));
  const lead = view.live.find((l) => l.role === 'lead');
  const open = over ? [] : run.steps.filter((s) => s.kind === 'build' && ['waiting', 'working'].includes(s.status));
  const free = Boolean(run.options.free);
  const budget = run.options.budget || 0;
  const team = teamOf(run.options);
  // A phone may be newer than the Milo on the computer.
  const knows = view.choices !== undefined;
  const choose = (change: { team?: AutoTeam; share?: boolean; freeLead?: boolean }) => void act(() => request('auto.choices', { chatId, ...change }));
  return (
    <div className="auto-controls">
      <section aria-label="Who works here">
        <h3>Who works here</h3>
        <div className="start-rows">
          {knows && (hasOpenCode || team !== 'paid') && (
            <label className="start-row">
              <span>Which models work<small>{TEAM[team].about}</small></span>
              <select aria-label="Which models work" value={team} disabled={busy} onChange={(e) => choose({ team: e.target.value as AutoTeam })}>
                {(['helped', 'free', 'paid'] as const).map((t) => <option key={t} value={t}>{TEAM[t].name}</option>)}
              </select>
            </label>
          )}
          {knows && team !== 'paid' && <Switch disabled={busy} checked={Boolean(run.options.share)} set={(share) => choose({ share })} title={SHARE.name}>{SHARE.about}</Switch>}
          {knows && team === 'helped' && <Switch disabled={busy} checked={Boolean(run.options.freeLead)} set={(freeLead) => choose({ freeLead })} title="A free model may lead meanwhile">While Codex and Claude have no room in their plans, it also plans and takes the final look. Off: those two wait.</Switch>}
          {picker}
        </div>
        {!over && <p className="auto-quiet">Agents at work finish their turn. A change counts from the next choice on; making the project private counts at once.</p>}
      </section>
      <section aria-label="Limits">
        <h3>Limits</h3>
        {free ? (
          <p className="auto-quiet">Only free models work here. No Codex or Claude plan is used.</p>
        ) : (
          <>
            <label className="control-row">
              <span>Plan it may use<small>Of each service</small></span>
              <select value={budget} disabled={over || busy} onChange={(e) => void act(() => request('auto.budget', { chatId, budget: Number(e.target.value) }))}>
                {[...new Set([5, 10, 15, 25, 40, 60, budget])].filter(Boolean).sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n}% of a week</option>)}
                <option value={0}>No limit</option>
              </select>
            </label>
            {hasOpenCode && !over && !knows && <Button disabled={busy} onClick={() => void act(() => request('auto.budget', { chatId, budget: 'free' }))}>Go on with free models only</Button>}
          </>
        )}
      </section>
      <section aria-label="Primary agent">
        <h3>Primary agent</h3>
        <article className="control-agent">
          <header>
            <AgentLogo runtime={run.lead?.runtime || 'milo'} model={run.lead?.modelName} size={30} busy={Boolean(lead)} />
            <span><strong>{run.lead ? who(run.lead) : 'Not chosen yet'}</strong><small>{lead ? plainly(lead.doing).words : 'Plans, writes the prompts and judges the results'}</small></span>
          </header>
          {lead && <Tell who={lead.who} send={(text) => act(() => request('auto.guide', { chatId, agent: lead.chatId, text }))} />}
          {!over && (
            <div className="control-buttons">
              <Button disabled={busy} onClick={() => setChoosing({ step: null })}><Repeat size={14} aria-hidden="true" /> Change model</Button>
              {run.lead && <Button onClick={() => openChat(run.lead!.chatId)}><MessageSquare size={14} aria-hidden="true" /> Open</Button>}
            </div>
          )}
        </article>
      </section>
      {open.length > 0 && (
        <section aria-label="Steps you can steer">
          <h3>Steps</h3>
          {open.map((s) => {
            const live = run.status === 'working' && !s.held && !s.mine ? view.live.find((l) => l.role === 'worker' && l.stepId === s.id) : undefined;
            const last = s.attempts.at(-1);
            const pick = s.wanted || last?.pick;
            return (
              <article className="control-agent" key={s.id} aria-label={s.title}>
                <header>
                  <AgentLogo runtime={pick?.runtime || 'milo'} model={pick?.modelName} size={30} busy={Boolean(live)} />
                  <span><strong>{s.title}</strong><small>{s.mine ? 'In your hands' : s.held ? 'Paused by you' : live ? `${live.who}: ${plainly(live.doing).words}` : s.wanted ? `Next: ${who(s.wanted)}, your choice` : s.status === 'working' ? 'In progress' : 'Not started'}</small></span>
                </header>
                {live && <Tell who={live.who} send={(text) => act(() => request('auto.guide', { chatId, agent: live.chatId, text }))} />}
                <div className="control-buttons">
                  {s.mine ? (
                    <Button variant="primary" disabled={busy} onClick={() => void step(s, 'back')}><ShieldCheck size={14} aria-hidden="true" /> Hand back</Button>
                  ) : s.held ? (
                    <Button variant="primary" disabled={busy} onClick={() => void step(s, 'go')}><Play size={14} aria-hidden="true" /> Go on</Button>
                  ) : (
                    <Button disabled={busy} onClick={() => void step(s, 'hold')}><Pause size={14} aria-hidden="true" /> Pause step</Button>
                  )}
                  {!s.mine && <Button disabled={busy} onClick={() => setChoosing({ step: s })}><Repeat size={14} aria-hidden="true" /> Change model</Button>}
                  {!s.mine && last && <Button disabled={busy} onClick={() => void step(s, 'take').then((ok) => ok && openChat(last.chatId))}><Hand size={14} aria-hidden="true" /> Take over</Button>}
                  {last && <Button onClick={() => openChat(last.chatId)}><MessageSquare size={14} aria-hidden="true" /> Open</Button>}
                </div>
              </article>
            );
          })}
        </section>
      )}
      {choosing && <ChooseModel chatId={chatId} step={choosing.step} act={act} close={() => setChoosing(null)} />}
    </div>
  );
}

/** A word to an agent at work. */
function Tell({ who, send }: { who: string; send: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  return (
    <form
      className="control-tell"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim() || sending) return;
        setSending(true);
        void send(text.trim()).then((ok) => {
          if (ok) setText('');
          setSending(false);
        });
      }}
    >
      <input aria-label={`Guide ${who}`} placeholder="Guide this agent…" title="The agent pauses, reads your guidance and continues." value={text} onChange={(e) => setText(e.target.value)} />
      <button className="icon-button" aria-label={`Send to ${who}`} title="Send" disabled={sending || !text.trim()}><Send size={15} aria-hidden="true" /></button>
    </form>
  );
}
