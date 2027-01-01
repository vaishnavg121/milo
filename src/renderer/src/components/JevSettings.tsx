import { sure } from './Asks';
import { useEffect, useMemo, useState } from 'react';
import { JEV_PROVIDERS, JEV_TEMPLATES, type JevAnswer, type JevJournalEntry, type JevProvider, type JevQuestion, type JevQuestions, type JevResult, type JevStatus, type Picker } from '../../../shared/jev';
import { request } from '../state';
import { Button } from './ui';
import { Scale } from 'lucide-react';
import { SettingsGroup } from './SettingsControls';
import { AutoModePreview } from './AutoModePreview';
import { AutoModeLab } from './AutoModeLab';

const pct = (p: number) => `${Math.round(p * 1000) / 10}%`;

/** Probability bars: one row per option or level, the chosen one marked. */
function Bars({ probabilities, chosen, legend }: { probabilities: Record<string, number>; chosen?: string; legend?: Record<string, string> }) {
  return (
    <div className="jev-bars">
      {Object.entries(probabilities)
        .sort((a, b) => b[1] - a[1])
        .map(([k, p]) => (
          <div key={k} className={`jev-bar${k === chosen ? ' is-chosen' : ''}`} title={legend?.[k] || k}>
            <span className="jev-bar-label">{legend?.[k] ? `${k} · ${legend[k]}` : k}</span>
            <span className="jev-bar-track"><span style={{ width: pct(p) }} /></span>
            <span className="jev-bar-value">{pct(p)}</span>
          </div>
        ))}
    </div>
  );
}

function Answer({ id, answer }: { id: string; answer: JevAnswer }) {
  return (
    <div className="jev-answer">
      <strong>{id}</strong>
      {answer.type === 'noul' ? (
        <Bars probabilities={{ yes: answer.probabilityYes, no: 1 - answer.probabilityYes }} chosen={answer.probabilityYes >= 0.5 ? 'yes' : 'no'} />
      ) : answer.type === 'choice' ? (
        <>
          <small>Chosen: {answer.choice}{answer.confidence !== null ? ` · provider confidence ${pct(answer.confidence)}` : ''}</small>
          <Bars probabilities={answer.probabilities} chosen={answer.choice} />
        </>
      ) : (
        <>
          <small>Score {answer.score.toFixed(2)} (probability-weighted){answer.confidence !== null ? ` · provider confidence ${pct(answer.confidence)}` : ''}</small>
          <Bars probabilities={answer.probabilities} legend={answer.legend} />
        </>
      )}
    </div>
  );
}

type Row = { id: string; type: JevQuestion['type']; instructions: string; criteria: string };
const toRows = (q: JevQuestions): Row[] =>
  Object.entries(q).map(([id, v]) => ({
    id,
    type: v.type,
    instructions: v.instructions || '',
    criteria: v.type === 'choice' ? Object.entries(v.criteria).map(([k, d]) => `${k}: ${d}`).join('\n') : v.type === 'score' ? v.criteria.join('\n') : '',
  }));
const toQuestions = (rows: Row[]): JevQuestions =>
  Object.fromEntries(
    rows.map((r) => [
      r.id.trim(),
      r.type === 'noul'
        ? { type: 'noul', instructions: r.instructions }
        : r.type === 'choice'
          ? {
              type: 'choice',
              ...(r.instructions.trim() ? { instructions: r.instructions } : {}),
              criteria: Object.fromEntries(
                r.criteria.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
                  const i = l.indexOf(':');
                  return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : [l, ''];
                }),
              ),
            }
          : { type: 'score', ...(r.instructions.trim() ? { instructions: r.instructions } : {}), criteria: r.criteria.split('\n').map((l) => l.trim()).filter(Boolean) },
    ]),
  ) as JevQuestions;

/** Experiments: evaluate structured questions with Jev and look at the actual answers. Nothing acts on them. */
function Playground({ status }: { status: JevStatus | null }) {
  const [templateId, setTemplateId] = useState(JEV_TEMPLATES[0].id);
  const template = JEV_TEMPLATES.find((t) => t.id === templateId) || null;
  const [state, setState] = useState(JEV_TEMPLATES[0].exampleState);
  const [rows, setRows] = useState<Row[]>(toRows(JEV_TEMPLATES[0].questions));
  const [saveState, setSaveState] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const [result, setResult] = useState<JevResult | null>(null);
  const [previous, setPrevious] = useState<JevResult | null>(null);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<JevJournalEntry[]>([]);
  const [showPreview, setShowPreview] = useState(false);
  const questions = useMemo(() => toQuestions(rows), [rows]);
  const loadHistory = () => void request('jev.journal', { action: 'list' }).then(setHistory).catch(() => {});
  useEffect(loadHistory, []);
  function applyTemplate(id: string) {
    const t = JEV_TEMPLATES.find((x) => x.id === id);
    setTemplateId(id);
    if (t) {
      setState(t.exampleState);
      setRows(toRows(t.questions));
    }
  }
  async function run() {
    const requestId = crypto.randomUUID();
    setRunning(requestId);
    setError('');
    try {
      const next = await request('jev.evaluate', {
        requestId,
        state,
        questions,
        ...(template ? { decisionType: template.decisionType, templateId: template.id, templateVersion: template.version } : { decisionType: 'custom' }),
        saveState,
      });
      setPrevious(result);
      setResult(next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRunning(null);
      loadHistory();
    }
  }
  const preview = JSON.stringify({ model: status?.model, state: state.length > 600 ? `${state.slice(0, 600)}… (${state.length} characters)` : state, questions }, null, 2);
  return (
    <section className="jev-playground" aria-label="Jev Playground">
      <h3>Playground (experimental)</h3>
      <p className="muted">
        Ask Jev structured questions about a state you describe and look at the actual answers. Jev returns probabilities, not
        correctness. Nothing here starts an agent, edits files or changes settings. Each run is billed by your Jev provider
        (input tokens only).
      </p>
      <label>
        Template
        <select value={templateId} onChange={(e) => applyTemplate(e.target.value)}>
          {JEV_TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>{t.title} (v{t.version})</option>
          ))}
          <option value="custom">Custom</option>
        </select>
      </label>
      {template && <p className="muted">{template.purpose}</p>}
      <label>
        State (what Jev evaluates; secret-looking values are removed before sending)
        <textarea aria-label="Jev state" value={state} onChange={(e) => setState(e.target.value)} rows={5} />
      </label>
      <div className="jev-questions" aria-label="Jev questions">
        {rows.map((r, i) => (
          <fieldset key={i}>
            <legend>Question {i + 1}</legend>
            <input aria-label={`Question ${i + 1} name`} value={r.id} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, id: e.target.value } : x)))} />
            <select aria-label={`Question ${i + 1} type`} value={r.type} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, type: e.target.value as Row['type'] } : x)))}>
              <option value="noul">Yes/no (noul)</option>
              <option value="choice">Choice</option>
              <option value="score">Score</option>
            </select>
            <textarea aria-label={`Question ${i + 1} instructions`} placeholder="Instructions" value={r.instructions} rows={2} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, instructions: e.target.value } : x)))} />
            {r.type !== 'noul' && (
              <textarea
                aria-label={`Question ${i + 1} ${r.type === 'choice' ? 'options' : 'levels'}`}
                placeholder={r.type === 'choice' ? 'One option per line: name: description' : 'One level per line, lowest first'}
                value={r.criteria}
                rows={4}
                onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, criteria: e.target.value } : x)))}
              />
            )}
            <Button variant="ghost" aria-label={`Remove question ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</Button>
          </fieldset>
        ))}
        <Button onClick={() => setRows([...rows, { id: `q${rows.length + 1}`, type: 'noul', instructions: '', criteria: '' }])}>Add question</Button>
      </div>
      <label className="check-row">
        <input type="checkbox" checked={saveState} onChange={(e) => setSaveState(e.target.checked)} /> Keep the state text in the history (otherwise only a hash and its size are kept)
      </label>
      <div className="settings-actions">
        <Button variant="primary" aria-busy={Boolean(running)} disabled={Boolean(running) || !status?.keyPresent} onClick={() => void run()} title={status?.keyPresent ? undefined : 'Add your Jev key above first'}>
          {running ? 'Evaluating…' : 'Run evaluation'}
        </Button>
        {running && <Button onClick={() => void request('jev.cancel', { requestId: running })}>Cancel</Button>}
        <Button aria-expanded={showPreview} onClick={() => setShowPreview((v) => !v)}>{showPreview ? 'Hide request' : 'Preview request'}</Button>
        <Button onClick={() => { setResult(null); setPrevious(null); setError(''); }}>Clear</Button>
      </div>
      {showPreview && <pre className="jev-raw" aria-label="Request preview">{preview}</pre>}
      {error && <p role="alert" className="inline-error">{error}</p>}
      {result && (
        <div className="jev-result" aria-label="Jev result">
          <p className="muted">
            {result.model} · {result.latencyMs} ms · {result.usage.inputTokens ?? '?'} input tokens
            {result.costUsd ? ` · $${result.costUsd.value.toFixed(6)} (${result.costUsd.source === 'provider' ? 'reported' : 'estimated from the published price'})` : ''}
          </p>
          {!result.validation.ok && (
            <p role="alert" className="inline-error">Not valid, so it is shown but must not be relied on: {result.validation.errors.join(' ')}</p>
          )}
          {Object.entries(result.answers).map(([id, a]) => (
            <Answer key={id} id={id} answer={a} />
          ))}
          {previous && previous.templateId === result.templateId && (
            <details>
              <summary>Compare with the previous run</summary>
              {Object.entries(result.answers).map(([id, a]) => {
                const b = previous.answers[id];
                const value = (x: JevAnswer | undefined) => (!x ? '—' : x.type === 'noul' ? pct(x.probabilityYes) : x.type === 'choice' ? `${x.choice}` : x.score.toFixed(2));
                return <p key={id}>{id}: {value(b)} → {value(a)}</p>;
              })}
            </details>
          )}
          <details>
            <summary>Raw response (secrets removed)</summary>
            <pre className="jev-raw">{result.raw}</pre>
          </details>
          <div className="settings-actions">
            <Button onClick={() => void request('clipboard.write', { text: JSON.stringify({ template: result.templateId, version: result.templateVersion, model: result.model, answers: result.answers, usage: result.usage, latencyMs: result.latencyMs }, null, 2) })}>
              Copy result
            </Button>
          </div>
        </div>
      )}
      <details className="jev-history">
        <summary>History ({history.length})</summary>
        {history.map((h) => (
          <div key={h.id} className="jev-history-row">
            <span>
              {new Date(h.at).toLocaleString()} · {h.templateId || h.decisionType} · {h.model} · {h.error ? `failed: ${h.error}` : h.valid ? 'valid' : 'invalid'}
              {h.latencyMs !== null ? ` · ${h.latencyMs} ms` : ''}
            </span>
            <Button onClick={() => void request('jev.journal', { action: 'delete', id: h.id }).then(setHistory)}>Delete</Button>
          </div>
        ))}
        {history.length > 0 && (
          <div className="settings-actions">
            <Button data-tone="destructive" onClick={async () => void ((await sure(`Delete all ${history.length} history entries?`, 'Delete all', 'This cannot be undone.')) && request('jev.journal', { action: 'clear' }).then(setHistory))}>
              Delete all
            </Button>
          </div>
        )}
      </details>
    </section>
  );
}

/** Settings → AI & Agents → Jev: connection, Playground and the Milo mode preview. */
export function JevSettings() {
  const [status, setStatus] = useState<JevStatus | null>(null);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [models, setModels] = useState<string[]>([]);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  useEffect(() => void request('jev.status', undefined).then(setStatus).catch((e) => setError(e.message)), []);
  async function act(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const provider = status?.provider || 'typesafe';
  const info = JEV_PROVIDERS[provider];
  const options = [...new Set([...info.models, ...models.map((m) => (provider === 'vercel-gateway' && !m.includes('/') ? `typesafe-ai/${m}` : m))])];
  return (
    <SettingsGroup icon={<Scale size={20} />} title="Jev" id="jev-management" description="Optional. Milo mode works without it: Milo then picks the agents himself, by their test results, cost and what is left of your plans. With a key, TypeSafe’s Jev can weigh these choices instead. It is not a coding model.">
      <div className="antigravity-settings jev-settings">
        <div className="jev-connection">
          <label>
            Who picks the agents in new projects
            <select value={status?.picker || 'milo'} disabled={busy || !status} onChange={(e) => void act(async () => setStatus(await request('jev.picker', { picker: e.target.value as Picker })))}>
              <option value="milo">Milo</option>
              <option value="jev" disabled={!status?.keyPresent}>{status?.keyPresent ? 'Jev' : 'Jev (needs a key)'}</option>
            </select>
          </label>
        </div>
        <p className="muted">{status?.picker === 'jev' ? 'Jev’s choices are billed by your Jev provider. If he does not answer, Milo picks.' : `Milo’s own choice costs nothing.${status?.keyPresent ? ' Your Jev key stays saved.' : ''}`}</p>
        <h3>Connection</h3>
        <p role="status">
          {!status
            ? 'Checking…'
            : !status.keyPresent
              ? 'No key saved. Milo works without one.'
              : status.verifiedAt
                ? `Verified with ${status.verifiedModel} at ${new Date(status.verifiedAt).toLocaleString()}.`
                : 'Key saved (encrypted for your Windows user). Not verified yet: choose Test connection.'}
          {status?.lastError ? ` Last error: ${status.lastError}` : ''}
        </p>
        <div className="jev-connection">
          <label>
            Provider
            <select value={provider} disabled={busy} onChange={(e) => void act(async () => {
              const next = e.target.value as JevProvider;
              if (status?.keyPresent && !(await sure(`Switch to ${JEV_PROVIDERS[next].label}?`, 'Switch', 'Its key is different, so the saved key will be removed.'))) return;
              setStatus(await request('jev.configure', { provider: next, model: JEV_PROVIDERS[next].defaultModel }));
              setModels([]);
            })}>
              {(Object.keys(JEV_PROVIDERS) as JevProvider[]).map((p) => (
                <option key={p} value={p}>{JEV_PROVIDERS[p].label}</option>
              ))}
            </select>
          </label>
          <label>
            Model
            <select value={status?.model || info.defaultModel} disabled={busy} onChange={(e) => void act(async () => setStatus(await request('jev.configure', { provider, model: e.target.value })))}>
              {options.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </label>
        </div>
        <form className="connect-key" onSubmit={(e) => { e.preventDefault(); void act(async () => { setStatus(await request('jev.saveKey', { key: key.trim() })); setKey(''); setShowKey(false); setMessage(`Key saved for ${info.label}. Choose Test connection to verify it.`); }); }}>
          {/* Show/hide applies only to what you are typing now; a saved key is never shown again. */}
          <input type={showKey ? 'text' : 'password'} autoComplete="off" spellCheck={false} aria-label="Jev API key" placeholder={status?.keyPresent ? 'Paste a new key to replace the saved one' : `Paste your ${info.label} API key`} value={key} disabled={busy} onChange={(e) => setKey(e.target.value)} />
          <Button type="button" variant="ghost" aria-pressed={showKey} disabled={!key} onClick={() => setShowKey((v) => !v)}>{showKey ? 'Hide' : 'Show'}</Button>
          <Button type="submit" aria-busy={busy && !testing && key.length > 0} disabled={busy || key.trim().length < 16}>{status?.keyPresent ? 'Replace key' : 'Save key'}</Button>
        </form>
        <p className="muted">The key is sent only to {info.label} ({info.baseUrl}). Milo never shows it again.</p>
        <div className="settings-actions">
          <Button variant="primary" aria-busy={testing} disabled={busy || !status?.keyPresent} onClick={() => void act(async () => {
            setTesting(true);
            try {
              const r = await request('jev.test', undefined);
              setStatus(r.status);
              setModels(r.models);
              setMessage(r.result?.validation.ok ? `Connected: ${r.result.model} answered in ${r.result.latencyMs} ms.` : 'The provider answered, but the answer did not validate.');
            } finally {
              setTesting(false);
            }
          })}>
            {testing ? 'Testing…' : 'Test connection'}
          </Button>
          <Button variant="ghost" onClick={() => void request('link.open', { url: info.docs, external: true })}>Documentation</Button>
          <Button variant="ghost" onClick={() => void request('link.open', { url: info.keys, external: true })}>Get a key</Button>
          {status?.keyPresent && (
            <Button data-tone="destructive" disabled={busy} onClick={async () => void ((await sure(`Remove the saved ${info.label} key from Milo?`, 'Remove the key', 'You can add it again later.')) && act(async () => setStatus(await request('jev.removeKey', undefined))))}>
              Remove key
            </Button>
          )}
        </div>
        {status && (
          <p className="muted">
            Usage recorded in Milo: {status.usage.evaluations} evaluation{status.usage.evaluations === 1 ? '' : 's'}, {status.usage.inputTokens} input tokens, about ${status.usage.costUsd.toFixed(5)}. Your provider’s console has the authoritative balance.
          </p>
        )}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert" className="inline-error">{error}</p>}
        <Playground status={status} />
        <AutoModeLab jev={status} />
        <AutoModePreview jev={status} />
      </div>
    </SettingsGroup>
  );
}
