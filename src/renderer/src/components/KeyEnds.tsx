import { useState } from 'react';
import type { FreeView, OnlineSource } from '../../../shared/freeSources';
import { dayIn } from '../../../shared/freeNotices';
import { request } from '../state';
import { Button } from './ui';

const CHOICES: [string, string][] = [['30', 'In 30 days'], ['90', 'In 90 days'], ['180', 'In 180 days'], ['365', 'In a year'], ['day', 'On another day…'], ['never', 'Never']];
/** When the key of a service runs out. Read from the key or the service where that is possible, otherwise the user can say it. */
export function KeyEnds({ source, view, setView, failed }: { source: OnlineSource; view: FreeView; setView: (v: FreeView) => void; failed: (why: string) => void }) {
  const known = view.keys.find((k) => k.service === source.id);
  const [changing, setChanging] = useState(false);
  const [own, setOwn] = useState(false);
  if (!known && !source.ends) return null;
  const save = (day: string | null) =>
    void request('free.keyEnds', { service: source.id, day }).then((v) => (setView(v), setChanging(false), setOwn(false)), (e: Error) => failed(e.message));
  if (known && !changing)
    return (
      <p className="key-ends">
        {known.ends ? `${Date.parse(known.ends) < Date.now() ? 'This key ran out on' : 'This key runs out on'} ${new Date(known.ends).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'This key does not run out.'}
        {known.from === 'user' && <button type="button" className="arrow-link" aria-label={`Change when the ${source.name} key runs out`} onClick={() => setChanging(true)}>Change</button>}
      </p>
    );
  return (
    <div className="key-ends">
      <label>
        When does this key run out?{' '}
        <select value={own ? 'day' : ''} aria-label={`When the ${source.name} key runs out`} onChange={(e) => (setOwn(e.target.value === 'day'), e.target.value === 'day' ? undefined : save(e.target.value === 'never' ? null : dayIn(Number(e.target.value))))}>
          <option value="" disabled>Choose…</option>
          {CHOICES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      {own && <input type="date" aria-label={`The day the ${source.name} key runs out`} min={dayIn(0)} max={dayIn(3650)} onChange={(e) => /^2\d{3}-/.test(e.target.value) && e.target.value >= dayIn(0) && save(e.target.value)} />}
      {changing && <Button variant="ghost" onClick={() => (setChanging(false), setOwn(false))}>Cancel</Button>}
      <small>{source.ends} Milo reminds you before that day.</small>
    </div>
  );
}
