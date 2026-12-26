import { Check } from 'lucide-react';
import type { AutoPart, AutoRun, AutoStretch } from '../../../shared/auto';
import { doneIn, partNow, spell, timeOf, trailOf, wayOf } from '../../../shared/autoProgress';
import { PixelIcon } from '../mascot/PixelIcon';
import { ProjectClock } from './ProjectClock';

/** What Milo does now. */
export const NOW: Record<AutoPart, string> = { discuss: 'Discussing', plan: 'Planning', build: 'Building', repair: 'Repairing', polish: 'Polishing', test: 'Testing' };
const DONE: Record<AutoPart, string> = { discuss: 'Discussed', plan: 'Planned', build: 'Built', repair: 'Repaired', polish: 'Polished', test: 'Tested' };
const THINGS: Partial<Record<AutoPart, string>> = { build: 'step', repair: 'thing', polish: 'thing' };

function told(run: AutoRun, s: AutoStretch) {
  const n = doneIn(run, s);
  const thing = THINGS[s.part];
  return thing && n ? `${DONE[s.part]} ${n} ${thing}${n === 1 ? '' : 's'}` : DONE[s.part];
}

/** Always in view under the heading, small and calm. */
export function Trail({ run }: { run: AutoRun }) {
  return (
    <ol className="trail" aria-label="Steps of the project">
      {trailOf(run).map(({ part, state }) => (
        <li key={part} title={NOW[part]} className={`is-${state}`} aria-current={state === 'now' ? 'step' : undefined}>
          {state === 'done' && <Check size={13} aria-hidden="true" />}
          <span className="trail-word">{NOW[part]}{state === 'done' && <span className="sr-only">, done</span>}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The way so far, newest at the end. It only grows: a repair after a test is the next line, not a step back.
 * What is still to come is not shown, because nobody knows it.
 */
export function WaySoFar({ run, most = 99 }: { run: AutoRun; most?: number }) {
  const way = wayOf(run);
  const ended = run.status === 'finished' || run.status === 'stopped';
  const shown = way.slice(-most);
  const time = (s: AutoStretch) => (now: number) => timeOf(run, s, now);
  return (
    <section className="way" aria-label="The way so far">
      <h3>The way so far</h3>
      <ol>
        {way.length > shown.length && <li className="way-more">{way.length - shown.length} earlier</li>}
        {shown.map((s, i) => {
          const now = !ended && i === shown.length - 1;
          return (
            <li key={`${s.part}${s.from}`} className={now ? 'is-now' : ''} aria-current={now ? 'step' : undefined}>
              <PixelIcon name={s.part} size={16} />
              <span>{now ? NOW[partNow(run)] : told(run, s)}</span>
              {now ? <ProjectClock time={time(s)} runs={!s.clock || Boolean(s.clock.since)} /> : <time>{spell(Math.max(60_000, Math.round(time(s)(Date.now()) / 60_000) * 60_000)).replace(' 0 s', '')}</time>}
              {s.why && <small>{s.why}</small>}
            </li>
          );
        })}
        {run.status === 'finished' && <li className="is-now"><PixelIcon name="ready" size={16} /><span>{run.recap?.title || 'Ready to try'}</span></li>}
      </ol>
    </section>
  );
}
