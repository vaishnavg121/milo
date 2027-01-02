import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, CircleHelp, Footprints } from 'lucide-react';
import { GUIDE, type GuideAnswer, type GuideCard, type GuideWay } from '../../../shared/guide';
import { follow, type AskTo } from '../askStart';
import { request } from '../state';
import { partFor, showAround } from '../tour/start';
import { Button, Dialog } from './ui';

const EXAMPLES = ['I have a 10-minute talk and want a short reel', 'Tell me each morning what is new in AI', 'I want to use fewer tokens of my plan'];
/** Opens “Ask Milo” from anywhere, with words that are there already. */
export const askMilo = (words = '') => window.dispatchEvent(new CustomEvent('milo:ask', { detail: words }));

export function AskMiloButton() {
  return <Button type="button" variant="ghost" className="ask-milo-open" onClick={() => askMilo()}><CircleHelp size={15} aria-hidden="true" /> Ask Milo how</Button>;
}

function Way({ way, first, start, show, busy }: { way: GuideWay; first: boolean; start: (way: GuideWay) => void; show: (part: string) => void; busy: boolean }) {
  const part = 'tour' in way.go ? undefined : partFor(way.id);
  return (
    <li className={first ? 'is-first' : undefined}>
      <div>
        <strong>{way.name}</strong>
        <p>{way.why || way.what}</p>
        <dl>
          <div><dt>Where</dt><dd>{way.where}</dd></div>
          <div><dt>Use</dt><dd>{way.uses}</dd></div>
          <div><dt>Missing</dt><dd>{way.missing.length ? `${way.missing.join(', ')}.` : 'Nothing.'}{way.better.length > 0 && ` Better with ${way.better.join(' and ')}.`}</dd></div>
          {way.limits && <div><dt>Limits</dt><dd>{way.limits}</dd></div>}
          <div><dt>Tried</dt><dd>{way.tried}</dd></div>
        </dl>
      </div>
      <div className="ask-milo-doors">
        <Button variant={first ? 'primary' : undefined} disabled={busy} onClick={() => start(way)}>{first ? 'Open it' : 'Open'} <ArrowRight size={14} aria-hidden="true" /></Button>
        {part && <Button variant="ghost" disabled={busy} aria-label={`Show me: ${way.name}`} onClick={() => show(part)}><Footprints size={14} aria-hidden="true" /> Show me</Button>}
      </div>
    </li>
  );
}
const NOT = { yes: '', partly: 'Milo does a part of it', no: 'Milo cannot do this' } as const;

/** Which way in Milo fits a wish. The button opens it with the words filled in, and starts nothing. */
export function AskMilo({ to }: { to: AskTo }) {
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState('');
  const [asked, setAsked] = useState<string | null>(null);
  const [answer, setAnswer] = useState<GuideAnswer | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = useId();
  const latest = useRef<string | null>(null);
  useEffect(() => {
    const show = (e: Event) => {
      setWords((e as CustomEvent<string>).detail || '');
      setAnswer(null);
      setAsked(null);
      setError('');
      setOpen(true);
      void request('guide.begin', undefined).catch(() => {});
    };
    window.addEventListener('milo:ask', show);
    return () => window.removeEventListener('milo:ask', show);
  }, []);
  if (!open) return null;
  const close = () => {
    latest.current = null;
    setOpen(false);
  };
  const ask = async (question: string) => {
    const id = (latest.current = crypto.randomUUID());
    setAsked(question);
    setAnswer(null);
    setError('');
    // What fits the words stands there at once. An older Milo on the computer does not know this question.
    void request('guide.ask', { id, question, cards: true }).then((near) => latest.current === id && near.ways.length && setAnswer((now) => now ?? near), () => {});
    try {
      const said = await request('guide.ask', { id, question });
      if (latest.current === id) setAnswer(said);
    } catch (e) {
      if (latest.current === id) setError((e as Error).message);
    }
    if (latest.current === id) (latest.current = null, setAsked(null));
  };
  const start = async (go: GuideCard['go'], text: string) => {
    setBusy(true);
    try {
      await follow(go, text, to);
      close();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };
  return (
    <Dialog title="Ask Milo" close={close} wide>
      <div className="ask-milo">
        <form onSubmit={(e: FormEvent) => (e.preventDefault(), void ask(words.trim()))}>
          <label htmlFor={field}>What do you want to get done?</label>
          <textarea id={field} autoFocus rows={2} maxLength={2000} value={words} onChange={(e) => setWords(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && words.trim().length > 2) (e.preventDefault(), void ask(words.trim())); }} />
          {!words && !answer && <div className="skill-kinds" role="group" aria-label="Examples">{EXAMPLES.map((x) => <button type="button" key={x} onClick={() => (setWords(x), void ask(x))}>{x}</button>)}</div>}
          <div className="ask-milo-send">
            <Button type="submit" variant="primary" disabled={words.trim().length < 3 || asked === words.trim()}>Ask</Button>
            <small className="muted">A free model that does not learn from your question answers. Your plans are not used.</small>
          </div>
        </form>
        {asked && <p role="status" className="muted">{answer ? 'These fit your words. A free model is looking for a better answer…' : 'Looks for the best way…'}</p>}
        {error && <p role="alert" className="inline-error">{error}</p>}
        {answer && (
          <section aria-label="Answer" aria-live="polite">
            {NOT[answer.can] && <h3>{NOT[answer.can]}</h3>}
            {!asked && <p>{answer.text ?? (answer.ways.length ? 'No free model could answer just now. These fit your words best:' : 'No free model could answer just now, and nothing in the list fits your words. Look through the list below.')}</p>}
            {answer.ways.length > 0 && <ol className="ask-milo-ways">{answer.ways.map((w, i) => <Way key={w.id} way={w} first={i === 0} busy={busy} start={(x) => void start(x.go, answer.question)} show={(part) => (close(), showAround(part))} />)}</ol>}
          </section>
        )}
        <Button type="button" variant="ghost" className="ask-milo-tour" onClick={() => (close(), showAround())}><Footprints size={15} aria-hidden="true" /> Show me around Milo</Button>
        <details>
          <summary>Everything Milo can do</summary>
          <ul className="ask-milo-all">
            {GUIDE.map((c) => <li key={c.id}><button type="button" disabled={busy} onClick={() => void start(c.go, words.trim())}><strong>{c.name}</strong><small>{c.what}</small></button></li>)}
          </ul>
        </details>
      </div>
    </Dialog>
  );
}
