import { useEffect, useState } from 'react';
import { spell } from '../../../shared/autoProgress';

/** A time that goes on by itself, second by second, while `runs`. Screen readers are not told every second. */
export function ProjectClock({ time, runs }: { time: (now: number) => number | null; runs: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!runs) return;
    const t = setInterval(() => document.visibilityState === 'visible' && tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [runs]);
  const ms = time(Date.now());
  return ms === null ? null : <time role="timer" aria-live="off">{spell(ms)}</time>;
}
