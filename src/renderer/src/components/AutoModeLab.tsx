import { useMemo, useState } from 'react';
import { TASK_KINDS, type TaskKind } from '../../../shared/autoMode';
import { inspectCandidates, LAB_PROFILES, LAB_STRATEGIES, LAB_UNDERSTANDING, routingQuestion, runLab, validatedJevRoute, type LabMethod, type LabProfile, type LabStrategy } from '../../../shared/autoLab';
import { customScenario, fixtureRoute, LAB_SCENARIOS } from '../../../shared/autoLabScenarios';
import type { JevResult, JevStatus } from '../../../shared/jev';
import { request } from '../state';
import { Button } from './ui';

const methods = { baseline: 'Deterministic baseline', direct: 'Direct model and effort', hierarchical: 'Model first', shortlist: 'Shortlist and evaluate' } as const;
const strategies = { single: 'Single agent', specialists: 'Primary with specialists', dynamic: 'Dynamic recovery' } as const;
type Run = { id: string; label: string; source: 'baseline' | 'fixture' | 'live'; result: ReturnType<typeof runLab>; live?: JevResult };

export function AutoModeLab({ jev }: { jev: JevStatus | null }) {
  const [selected, select] = useState(LAB_SCENARIOS[0].id);
  const [objective, setObjective] = useState('');
  const [category, setCategory] = useState<TaskKind>('general-question');
  const [mode, setMode] = useState<'chat' | 'work'>('chat');
  const [profile, setProfile] = useState<LabProfile>('balanced');
  const [strategy, setStrategy] = useState<LabStrategy>('single');
  const [approach, setApproach] = useState<LabMethod>('baseline');
  const [reverse, setReverse] = useState(false);
  const [armed, setArmed] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [active, setActive] = useState('');
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const scenario = useMemo(() => selected === 'custom' ? customScenario(objective, [category], mode) : LAB_SCENARIOS.find((item) => item.id === selected)!, [selected, objective, category, mode]);
  const eligible = inspectCandidates(scenario.task, scenario.candidates, scenario.plugins).filter((item) => item.eligible).map((item) => item.candidate);
  const routing = routingQuestion(scenario.task, eligible, approach, profile, reverse);
  const visible = runs.find((run) => run.id === active);
  const result = visible?.result;
  const syntheticState = selected === 'custom' ? '' : JSON.stringify({ objective: scenario.task.objective, mode: scenario.task.mode, access: scenario.task.project.kind, acceptance: scenario.task.acceptance, capability_requirements: scenario.task.requiredTools });
  const liveQuestions = { ...LAB_UNDERSTANDING, ...routing.questions };
  const allowLive = selected !== 'custom' && Object.keys(routing.routes).length > 0 && approach !== 'baseline' && Boolean(jev?.verifiedAt && jev.keyPresent);

  function record(source: Run['source'], live?: JevResult) {
    const proposal = source === 'live' && live ? validatedJevRoute(live, routing) : source === 'fixture' ? fixtureRoute(scenario, approach, profile, reverse) : undefined;
    const simulation = runLab(scenario, { profile, strategy, approach, source, proposal, reverse });
    const id = crypto.randomUUID();
    setRuns((previous) => [{ id, label: `${scenario.title} · ${methods[approach]} · ${strategies[strategy]}`, source, result: simulation, live }, ...previous].slice(0, 12));
    setActive(id);
    setStep(0);
  }

  async function evaluate() {
    if (!allowLive || !armed || running) return;
    setArmed(false);
    setError('');
    const requestId = crypto.randomUUID();
    setRunning(requestId);
    try {
      const live = await request('jev.evaluate', { requestId, state: syntheticState, questions: liveQuestions, decisionType: 'auto-mode-lab', templateId: 'stage-a-routing', templateVersion: 1, saveState: false });
      record('live', live);
    } catch (issue) {
      setError((issue as Error).message);
    } finally {
      setRunning(null);
    }
  }

  return (
    <section className="auto-mode-preview auto-mode-lab" aria-label="Auto Mode Lab">
      <h3>Auto Mode Lab <span className="badge">Stage A</span></h3>
      <p className="muted">Compare decisions against simulated agents, tools, permissions, and outcomes. Runs stay in this panel.</p>
      <fieldset className="auto-lab-options" disabled={Boolean(running)}>
        <legend>Simulation setup</legend>
        <label>Scenario<select aria-label="Scenario" value={selected} onChange={(e) => { select(e.target.value); setArmed(false); }}>
          <option value="custom">Custom objective</option>
          <optgroup label="Development">{LAB_SCENARIOS.filter((item) => item.set === 'development').map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</optgroup>
          <optgroup label="Held-out evaluation">{LAB_SCENARIOS.filter((item) => item.set === 'held-out').map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</optgroup>
        </select></label>
        <label>Execution profile<select aria-label="Execution profile" value={profile} onChange={(e) => { setProfile(e.target.value as LabProfile); setArmed(false); }}>
          {LAB_PROFILES.map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
        </select></label>
        <label>Strategy<select aria-label="Strategy" value={strategy} onChange={(e) => { setStrategy(e.target.value as LabStrategy); setArmed(false); }}>
          {LAB_STRATEGIES.map((item) => <option key={item} value={item}>{strategies[item]}</option>)}
        </select></label>
        <label>Routing method<select aria-label="Routing method" value={approach} onChange={(e) => { setApproach(e.target.value as LabMethod); setArmed(false); }}>
          {Object.entries(methods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        {selected === 'custom' && <>
          <label>Conversation mode<select value={mode} onChange={(e) => setMode(e.target.value as 'chat' | 'work')}><option value="chat">Chat</option><option value="work">Work</option></select></label>
          <label>Task category<select value={category} onChange={(e) => setCategory(e.target.value as TaskKind)}>{Object.entries(TASK_KINDS).map(([value, kind]) => <option key={value} value={value}>{kind.label}</option>)}</select></label>
          <label className="auto-lab-wide">Custom objective<textarea value={objective} onChange={(e) => setObjective(e.target.value)} maxLength={2500} rows={3} /></label>
        </>}
        {approach !== 'baseline' && <label className="auto-lab-wide"><span><input type="checkbox" checked={reverse} onChange={(e) => { setReverse(e.target.checked); setArmed(false); }} /> Reverse candidate order</span></label>}
      </fieldset>
      {selected !== 'custom' && <p>{scenario.task.objective}</p>}
      <details>
        <summary>Inspect synthetic candidates and plugins</summary>
        <ul>{inspectCandidates(scenario.task, scenario.candidates, scenario.plugins).map(({ candidate, eligible, reasons, advisories }) => (
          <li key={candidate.id}><strong>{candidate.model}</strong> · {candidate.runtime} · {candidate.provider} · {eligible ? 'Eligible' : 'Excluded'}
            <div className="muted">{candidate.contextTokens?.toLocaleString() ?? 'Unknown'} context tokens · {candidate.modalities.join(', ')} · effort {candidate.efforts.map((effort) => effort.id).join(', ') || 'provider default'}</div>
            {[...reasons, ...advisories].map((reason) => <div key={reason}>{reason}</div>)}
          </li>
        ))}</ul>
        <ul>{scenario.plugins.map((plugin) => <li key={plugin.id}><strong>{plugin.id}</strong> · {plugin.capabilities.join(', ')} · {plugin.runtimes.join(', ')} · {plugin.authReady && plugin.ready ? 'Ready in fixture' : 'Authorization or setup required'} · {plugin.projectId ?? 'Global'}</li>)}</ul>
      </details>
      <div className="settings-actions">
        <Button variant="primary" disabled={Boolean(running) || (selected === 'custom' && !objective.trim())} onClick={() => { setError(''); record(approach === 'baseline' ? 'baseline' : 'fixture'); }}>Run simulation</Button>
        {running && <Button onClick={() => void request('jev.cancel', { requestId: running }).catch((issue: Error) => setError(issue.message))}>Cancel evaluation</Button>}
      </div>
      {selected !== 'custom' && approach !== 'baseline' && <details>
        <summary>One live Jev evaluation</summary>
        <p className="muted">Sends the synthetic objective and questions below to the verified provider. Your provider may charge for this request.</p>
        <pre className="auto-lab-json">{JSON.stringify({ state: JSON.parse(syntheticState), questions: liveQuestions }, null, 2)}</pre>
        <label><input type="checkbox" checked={armed} disabled={!allowLive || Boolean(running)} onChange={(e) => setArmed(e.target.checked)} /> Authorize this single billed evaluation</label>
        <div className="settings-actions"><Button disabled={!allowLive || !armed || Boolean(running)} onClick={() => void evaluate()}>{running ? 'Evaluating…' : 'Evaluate once with Jev'}</Button></div>
      </details>}
      {error && <p role="alert" className="inline-error">{error}</p>}
      {result && visible && <div aria-label="Simulation results">
        <h4>Simulation results</h4>
        <p role="status">{visible.source === 'live' ? 'Live Jev decision with simulated execution' : visible.source === 'fixture' ? 'Fixture Jev response' : 'Deterministic baseline'} · {result.outcome}</p>
        <label>Previous runs<select aria-label="Previous runs" value={active} onChange={(e) => { setActive(e.target.value); setStep(0); }}>
          {runs.map((run, index) => <option key={run.id} value={run.id}>{runs.length - index}. {run.label} · {run.result.outcome}</option>)}
        </select></label>
        <div className="auto-lab-metrics"><span>{result.metrics.attempts} attempts</span><span>{result.metrics.switches} switches</span><span>{result.metrics.specialists} specialists</span><span>{result.metrics.evaluations} decisions</span><span>{result.metrics.prevented} proposals blocked</span><span>{result.metrics.contextTokens} context tokens</span></div>
        <ol className="auto-lab-timeline">{result.decisions.map((decision, index) => <li key={index}><button type="button" aria-current={step === index ? 'step' : undefined} onClick={() => setStep(index)}>{decision.label}</button></li>)}</ol>
        {result.decisions[step] && <p><strong>{result.decisions[step].accepted ? 'Accepted' : 'Rejected'}</strong> · {result.decisions[step].reason}</p>}
        <div className="settings-actions"><Button disabled={step === 0} onClick={() => setStep(step - 1)}>Previous step</Button><Button disabled={step >= result.decisions.length - 1} onClick={() => setStep(step + 1)}>Next step</Button></div>
        <details><summary>Decision inputs and selected action</summary><pre className="auto-lab-json">{JSON.stringify({ task: result.task, action: result.decisions[step]?.action, verification: result.verified, excludedReferences: result.excludedReferences }, null, 2)}</pre></details>
        {visible.live && <details><summary>Actual Jev answer</summary><p>{visible.live.model} · {visible.live.latencyMs} ms · {visible.live.usage.inputTokens ?? 'Unknown'} input tokens · {visible.live.costUsd ? `$${visible.live.costUsd.value} (${visible.live.costUsd.source})` : 'Unknown cost'}</p><pre className="auto-lab-json">{visible.live.raw}</pre></details>}
      </div>}
      <details><summary>Future composer and Workspace Hub preview</summary><p>Stage A preview · Main Chat and Side Chat would show Auto beside the manual model picker. The Workspace Hub pop-up would show the current model, effort, primary agent, specialists, tool access, permissions, context usage, and verification.</p><div className="settings-actions"><Button disabled>Pause</Button><Button disabled>Resume</Button><Button disabled>Stop</Button><Button disabled>Take over</Button><Button disabled>Override model</Button><Button disabled>Disable delegation</Button></div></details>
    </section>
  );
}
