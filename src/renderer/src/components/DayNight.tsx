import { flushSync } from 'react-dom';
import { SPREAD_MS } from '../../../shared/appearance';
import { spread } from '../look/spread';
import { useMilo } from '../state';

/** Sun and moon: one press, and the other theme spreads over the window from here. */
export function DayNight() {
  const { studio, look, updateStudio } = useMilo();
  const light = look.base === 'light';
  const press = (e: React.MouseEvent<HTMLButtonElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const { dots } = look;
    void spread({
      name: studio.change.spread, ms: SPREAD_MS[studio.change.time],
      x: box.left + box.width / 2, y: box.top + box.height / 2,
      // The middle and the full shade of the palette's colours.
      colours: [...new Set(dots.filter((_, i) => i % 3))],
      // What the last dark theme was is kept, so that True Black comes back as True Black.
      change: () => flushSync(() => updateStudio(light ? { base: studio.night } : { base: 'light', night: look.base === 'black' ? 'black' : 'dark' })),
    });
  };
  return (
    <button type="button" className={`day-night${light ? ' is-light' : ''}`} role="switch" aria-checked={light} aria-label="Light theme" title={light ? 'Change to dark' : 'Change to light'} onClick={press}>
      <i aria-hidden="true" />
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" /><path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4" /></svg>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2z" /></svg>
    </button>
  );
}
