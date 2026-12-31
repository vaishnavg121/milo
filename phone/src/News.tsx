import { useEffect, useState } from 'react';
import { SettingsRow } from '../../src/renderer/src/components/SettingsControls';
import { newsState, setNews, useNewsNow, type NewsState } from './newsApp';

/** Whether the phone tells of routines while Milo is closed, and how much of it anybody may read. */
export function News() {
  const known = useNewsNow();
  const [now, setNow] = useState<NewsState | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const read = () => void (document.visibilityState === 'visible' && newsState().then(setNow, () => {}));
    read();
    // The user may come back from Android's own settings.
    document.addEventListener('visibilitychange', read);
    return () => document.removeEventListener('visibilitychange', read);
  }, []);
  if (!known || !now) return null;
  const change = (on: boolean, words: boolean) => {
    setError('');
    void setNews(on, words).then((next) => {
      setNow(next);
      if (on && !next.allowed) setError('Android does not let Milo notify you. Allow it in Android’s settings for Milo, and switch this on again.');
    }, (e: Error) => setError(e.message));
  };
  const on = now.on && now.allowed;
  return (
    <section className="control-group">
      <h2>Notifications</h2>
      <div className="control-card">
        <SettingsRow title="Notifications on this phone" description="Also while Milo is closed. The phone asks your computer about every half hour, less often while it sleeps, and nobody else is in between.">
          <input type="checkbox" role="switch" aria-label="Notifications on this phone" checked={on} onChange={(e) => change(e.target.checked, now.words)} />
        </SettingsRow>
        {on && (
          <SettingsRow title="Say what it is about" description="Off: only “Milo needs you” or “Milo has news for you”, so nobody can read more on your locked phone.">
            <input type="checkbox" role="switch" aria-label="Say what it is about" checked={now.words} onChange={(e) => change(true, e.target.checked)} />
          </SettingsRow>
        )}
        {error && <p className="inline-error" role="alert">{error}</p>}
      </div>
      <p className="group-description">What you hear of, and when it is quiet, is under Notifications above. Each routine has its own rules in its plan.</p>
    </section>
  );
}
