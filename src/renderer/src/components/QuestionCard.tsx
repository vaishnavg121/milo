import { useState } from 'react';
import type { AgentQuestion, QuestionAnswers } from '../../../shared/questions';
import { Button } from './ui';

/**
 * A question the agent asked through its documented interface. Nothing is preselected; the
 * answer goes back to the same runtime and request that asked, and only once.
 */
export function QuestionCard({
  question,
  agent,
  onAnswer,
}: {
  question: AgentQuestion;
  agent: string;
  /** `null` dismisses the question. Resolves when the runtime has the answer. */
  onAnswer: (answers: QuestionAnswers | null) => Promise<void>;
}) {
  const [chosen, setChosen] = useState<Record<string, string[]>>({});
  const [other, setOther] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const answers = (): QuestionAnswers =>
    Object.fromEntries(
      question.items.map((item) => {
        const typed = (other[item.id] || '').trim();
        const picked = chosen[item.id] || [];
        return [item.id, item.multiple ? [...picked, ...(typed ? [typed] : [])] : typed ? [typed] : picked.slice(0, 1)];
      }),
    );
  const complete = question.items.every((i) => (answers()[i.id] || []).length > 0);
  async function send(value: QuestionAnswers | null) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onAnswer(value);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  const toggle = (id: string, label: string, multiple: boolean) =>
    setChosen((c) => {
      const now = c[id] || [];
      return { ...c, [id]: multiple ? (now.includes(label) ? now.filter((l) => l !== label) : [...now, label]) : [label] };
    });
  return (
    <section className="question-card" aria-label={`${agent} question`}>
      <p className="question-source">{agent} is asking</p>
      {question.items.map((item) => (
        <fieldset key={item.id} className="question-item" disabled={busy}>
          <legend>
            {item.header && <span className="question-header">{item.header}</span>}
            <span className="question-text">{item.question}</span>
          </legend>
          {item.options.map((o) => {
            const checked = (chosen[item.id] || []).includes(o.label) && !(!item.multiple && (other[item.id] || '').trim());
            return (
              <label key={o.label} className="question-option">
                <input
                  type={item.multiple ? 'checkbox' : 'radio'}
                  name={`${question.id}-${item.id}`}
                  checked={checked}
                  onChange={() => {
                    toggle(item.id, o.label, item.multiple);
                    if (!item.multiple) setOther((t) => ({ ...t, [item.id]: '' }));
                  }}
                />
                <span>
                  <strong>{o.label}</strong>
                  {o.description && <small>{o.description}</small>}
                </span>
              </label>
            );
          })}
          {item.allowOther && (
            <label className="question-other">
              {item.options.length ? 'Or type your own answer' : 'Your answer'}
              <input
                type={item.secret ? 'password' : 'text'}
                autoComplete="off"
                aria-label={`${item.header || item.question}: your answer`}
                value={other[item.id] || ''}
                onChange={(e) => {
                  setOther((t) => ({ ...t, [item.id]: e.target.value }));
                  if (!item.multiple && e.target.value.trim()) setChosen((c) => ({ ...c, [item.id]: [] }));
                }}
              />
            </label>
          )}
        </fieldset>
      ))}
      {error && <p role="alert" className="inline-error">{error}</p>}
      <div className="settings-actions">
        <Button variant="primary" aria-busy={busy} disabled={busy || !complete} onClick={() => void send(answers())}>
          {question.items.length > 1 ? 'Submit answers' : 'Submit answer'}
        </Button>
        <Button variant="ghost" className="push-end" disabled={busy} onClick={() => void send(null)}>
          Dismiss
        </Button>
      </div>
    </section>
  );
}
