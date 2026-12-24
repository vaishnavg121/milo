import { useEffect, useState } from 'react';
import { RUNTIME_CAPABILITIES, cliFacts, eligibleCandidates, type Candidate, type CandidateRuntime } from '../../../shared/autoMode';
import { JEV_TEMPLATES, type JevAnswer, type JevQuestions, type JevStatus } from '../../../shared/jev';
import type { CliModel } from '../../../shared/runtimes';
import { request } from '../state';
import { useAccounts } from './AccountPanel';
import { Button } from './ui';

type Catalog = { runtime: 'codex' | 'claude-code' | 'cursor'; models: CliModel[]; ready: boolean }[];

const summary = (a: JevAnswer) =>
  a.type === 'noul' ? `${Math.round(a.probabilityYes * 100)}% yes` : a.type === 'choice' ? `${a.choice} (${Math.round((a.probabilities[a.choice] || 0) * 100)}%)` : `score ${a.score.toFixed(2)}`;

/**
 * Auto Mode preview (experimental). Shows which agents Milo's deterministic rules would allow
 * for a described task and, on request, what Jev says about it. It never starts an agent,
 * switches the model, moves context, submits a prompt or edits anything.
 */
export function AutoModePreview({ jev }: { jev: JevStatus | null }) {
  const accounts = useAccounts();
  const [catalog, setCatalog] = useState<Catalog>([]);
  const [objective, setObjective] = useState('');
  const [needsWork, setNeedsWork] = useState(false);
  const [needsImages, setNeedsImages] = useState(false);
  const [excluded, setExcluded] = useState<CandidateRuntime[]>([]);
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [assessment, setAssessment] = useState<Record<string, JevAnswer> | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [error, setError] = useState('');
  useEffect(() => void request('cliRuntime.catalog', undefined).then(setCatalog).catch(() => {}), []);

  function check() {
    const facts = cliFacts(accounts.snapshot?.accounts || [], catalog);
    setCandidates(eligibleCandidates({ needsWork, needsImages, minContextTokens: null, excluded }, facts));
    setAssessment(null);
  }

  async function ask() {
    const list = candidates || [];
    const eligible = list.filter((c) => c.eligible);
    const template = (id: string) => JEV_TEMPLATES.find((t) => t.id === id)!;
    const questions: JevQuestions = {
      ...template('task-classification').questions,
      ...template('task-complexity').questions,
      ...template('planning').questions,
      ...(eligible.length
        ? {
            candidate: {
              type: 'choice',
              instructions: 'Which of the eligible candidates is most suitable for the objective, given only the listed capabilities?',
              criteria: {
                ...Object.fromEntries(eligible.map((c) => [c.runtime, `${c.label}: ${RUNTIME_CAPABILITIES[c.runtime].work ? 'Chat and Work' : 'Chat only'}. ${RUNTIME_CAPABILITIES[c.runtime].notes}`])),
                abstain: 'None of them, or not enough information to choose.',
              },
            },
          }
        : {}),
    };
    const state = `User objective: ${JSON.stringify(objective.trim())}\nNeeds edits or commands: ${needsWork ? 'yes' : 'no'}\nEligible candidates (from Milo's rules): ${eligible.map((c) => c.label).join(', ') || 'none'}`;
    const requestId = crypto.randomUUID();
    setRunning(requestId);
    setError('');
    try {
      const r = await request('jev.evaluate', { requestId, state, questions, decisionType: 'auto-mode-preview' });
      if (!r.validation.ok) setError(`Jev’s answer did not validate, so it is not shown as a recommendation: ${r.validation.errors.join(' ')}`);
      setAssessment(r.answers);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRunning(null);
    }
  }

  return (
    <section className="auto-mode-preview" aria-label="Auto Mode preview">
      <h3>Auto Mode preview <span className="badge">Experimental</span></h3>
      <p className="muted">
        A look at how routing can reason, apart from the real Auto Mode in a conversation. Milo’s own rules decide which agents are allowed; Jev can be asked to
        assess the task. Nothing here starts an agent, switches the model, moves context, sends a prompt or edits files.
      </p>
      <label>
        Task
        <textarea aria-label="Auto Mode task" rows={3} value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="Describe a task, for example: fix the failing login test" />
      </label>
      <label className="check-row"><input type="checkbox" checked={needsWork} onChange={(e) => setNeedsWork(e.target.checked)} /> Needs edits or commands (Work mode)</label>
      <label className="check-row"><input type="checkbox" checked={needsImages} onChange={(e) => setNeedsImages(e.target.checked)} /> Includes images</label>
      <fieldset className="auto-mode-exclude">
        <legend>Exclude</legend>
        {(Object.keys(RUNTIME_CAPABILITIES) as CandidateRuntime[]).map((r) => (
          <label key={r} className="check-row">
            <input type="checkbox" checked={excluded.includes(r)} onChange={(e) => setExcluded(e.target.checked ? [...excluded, r] : excluded.filter((x) => x !== r))} />
            {RUNTIME_CAPABILITIES[r].label}
          </label>
        ))}
      </fieldset>
      <div className="settings-actions">
        <Button onClick={check}>Check eligibility</Button>
        <Button
          disabled={!candidates || !objective.trim() || !jev?.keyPresent || Boolean(running)}
          title={!jev?.keyPresent ? 'Add your Jev key above first' : !candidates ? 'Check eligibility first' : undefined}
          onClick={() => void ask()}
        >
          {running ? 'Asking Jev…' : 'Ask Jev (billed)'}
        </Button>
        {running && <Button onClick={() => void request('jev.cancel', { requestId: running })}>Cancel</Button>}
      </div>
      {candidates && (
        <ul className="auto-mode-candidates" aria-label="Eligible agents">
          {candidates.map((c) => (
            <li key={c.runtime} className={c.eligible ? 'is-eligible' : 'is-excluded'}>
              <strong>{c.label}</strong> {c.eligible ? `eligible (${c.models} model${c.models === 1 ? '' : 's'})` : `not eligible: ${c.reasons.join(' ')}`}
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="inline-error">{error}</p>}
      {assessment && !error && (
        <div aria-label="Jev assessment">
          <p className="muted">Jev’s probabilities for this task (not a decision; nothing is applied):</p>
          <ul>
            {Object.entries(assessment).map(([id, a]) => (
              <li key={id}>{id}: {summary(a)}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
