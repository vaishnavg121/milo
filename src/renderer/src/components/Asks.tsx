import { useEffect, useSyncExternalStore, useState } from 'react';
import type { Ask } from '../../../shared/asks';
import { Milo } from '../mascot/Milo';
import { request } from '../state';
import { Button, Dialog } from './ui';

type Shown = Ask & { answer: (response: number, checked: boolean) => void };
let shown: Shown[] = [];
const listeners = new Set<() => void>();
const set = (next: Shown[]) => {
  shown = next;
  listeners.forEach((l) => l());
};
const show = (ask: Ask, answer: Shown['answer']) =>
  set([...shown, { ...ask, answer: (n, checked) => (set(shown.filter((s) => s.id !== ask.id)), answer(n, checked)) }]);

/** Asks before something that is hard to undo. `yes` names what happens. */
export const sure = (title: string, yes: string, detail = '', serious = true) =>
  new Promise<boolean>((done) => show({ id: crypto.randomUUID(), title, message: '', detail, buttons: ['Cancel', yes], first: 0, cancel: 0, serious }, (n) => done(n === 1)));

/** Every question of Milo itself, one after another, in its own look. */
export function Asks() {
  const all = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => shown);
  useEffect(
    () =>
      window.milo?.onPush((p) => {
        if (p.type === 'ask-over') set(shown.filter((s) => s.id !== p.id));
        if (p.type !== 'ask') return;
        show(p.ask, (response, checked) => void request('ask.answer', { id: p.ask.id, response, checked }).catch(() => {}));
        if (p.ask.buttons.length) void request('ask.seen', { id: p.ask.id }).catch(() => {});
      }),
    [],
  );
  return all[0] ? <AskBox key={all[0].id} q={all[0]} /> : null;
}

export function AskBox({ q }: { q: Omit<Shown, 'id'> }) {
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    document.querySelector<HTMLElement>(`.ask-box [data-answer="${q.first}"]`)?.focus();
  }, []);
  const title = q.message || q.title;
  return (
    <Dialog title={title} close={() => q.buttons.length && q.answer(q.cancel, false)} className={`ask-box${q.buttons.length ? '' : ' is-note'}`}>
      <div className="ask-words">
        <Milo face size={3} />
        {q.detail && <p>{q.detail}</p>}
      </div>
      {q.checkbox && <label className="ask-check"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} /> <span>{q.checkbox}</span></label>}
      {q.buttons.length > 0 && (
        <div className="dialog-actions">
          {q.buttons.map((name, i) => (
            <Button key={name} type="button" data-answer={i} data-tone={q.serious && i !== q.cancel ? 'destructive' : undefined} variant={i !== q.cancel && !q.serious ? 'primary' : undefined} onClick={() => q.answer(i, checked)}>{name}</Button>
          ))}
        </div>
      )}
    </Dialog>
  );
}
