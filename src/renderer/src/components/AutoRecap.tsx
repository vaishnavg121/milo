import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Check, CircleAlert, CircleHelp } from 'lucide-react';
import type { AutoRecap as Recap } from '../../../shared/auto';
import { ORDER } from '../../../shared/autoRecap';
import { AutoTextarea } from './AutoTextarea';
import { request, useMilo } from '../state';
import { Button } from './ui';

const Markdown = lazy(() => import('./Markdown').then((m) => ({ default: m.Markdown })));

/** How a project ended: what is there, what is not, and what the user can order next with a tick. */
export function AutoRecap({ chatId, recap, tryIt, busy, say }: { chatId: string; recap: Recap; tryIt: ReactNode; busy: boolean; say: (text: string) => Promise<boolean> }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [own, setOwn] = useState('');
  const { attempt, notify } = useMilo();
  const wishes = [...picked, ...(own.trim() ? [own.trim()] : [])];
  const choice = (text: string, mark?: ReactNode) => (
    <li key={text}>
      <label>
        <input type="checkbox" checked={picked.includes(text)} onChange={(e) => setPicked((now) => (e.target.checked ? [...now, text] : now.filter((t) => t !== text)))} />
        <span>{text}{mark}</span>
      </label>
    </li>
  );
  return (
    <form
      className="auto-recap"
      onSubmit={(e) => {
        e.preventDefault();
        if (!wishes.length || busy) return;
        void say(`${ORDER}${wishes.map((w) => `- ${w}`).join('\n')}`).then((sent) => {
          if (!sent) return;
          setPicked([]);
          setOwn('');
        });
      }}
    >
      {tryIt}
      {recap.sources.length > 0 && (
        <ul className="recap-sources" aria-label="Your files">
          {recap.sources.map((s) => (
            <li key={`${s.file}${s.text}`} className={`is-${s.state}`}>
              {s.state === 'whole' ? <Check size={15} aria-label="Complete" /> : s.state === 'missing' ? <CircleAlert size={15} aria-label="Parts are missing" /> : <CircleHelp size={15} aria-label="Not checked" />}
              <span>{s.text}</span>
            </li>
          ))}
        </ul>
      )}
      {recap.done.length > 0 && (
        <section>
          <h3>What it does</h3>
          <ul className="recap-done">{recap.done.map((d) => <li key={d}><Check size={15} aria-hidden="true" /><span>{d}</span></li>)}</ul>
        </section>
      )}
      {recap.open.length > 0 && (
        <section>
          <h3>Still open</h3>
          <ul className="recap-choices">{recap.open.map((o) => choice(o.text, <small>{o.kind === 'problem' ? 'Known problem' : 'Not checked yet'}</small>))}</ul>
        </section>
      )}
      {recap.ideas.length > 0 && (
        <section>
          <h3>Could come next</h3>
          <ul className="recap-choices">{recap.ideas.map((i) => choice(i))}</ul>
        </section>
      )}
      <section>
        <h3>Something else?</h3>
        <AutoTextarea aria-label="Another change" placeholder="Say what should change…" value={own} onChange={(e) => setOwn(e.target.value)} />
      </section>
      <Button variant={wishes.length ? 'primary' : 'secondary'} disabled={busy || !wishes.length}>{wishes.length > 1 ? `Do these ${wishes.length} things` : wishes.length ? 'Do this' : 'Tick what Milo should do'}</Button>
      <Button type="button" title="Milo writes down how this was made and uses it when you ask for something similar" onClick={() => void attempt(async () => notify(`Kept as the recipe “${(await request('recipe.make', { chatId })).title}”. You find it under Settings, Memory.`))}>Keep as a recipe</Button>
      {recap.full && (
        <details>
          <summary>Full report</summary>
          <Suspense fallback={null}><Markdown content={recap.full} /></Suspense>
        </details>
      )}
    </form>
  );
}
