import { useEffect } from 'react';
import type { VoiceSetup, VoiceView } from '../../../shared/voice';
import { request } from '../state';
import { Button } from './ui';

const mb = (bytes: number) => Math.round(bytes / 1e6);

/** The one download that voice typing needs, how far it is, and how to stop it. */
export function VoiceDownload({ view, change }: { view: VoiceView; change: (v: VoiceSetup) => void }) {
  const busy = view.state === 'downloading' || view.state === 'checking';
  useEffect(() => {
    if (!busy) return;
    let live = true;
    const t = setInterval(() => void request('voice.view', undefined).then((v) => live && change(v)).catch(() => {}), 500);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [busy]);
  const act = (action: 'start' | 'cancel') => void request('voice.download', { action }).then(change);
  if (view.state === 'ready') return <p role="status">Voice typing is ready.</p>;
  if (busy)
    return (
      <div className="voice-download">
        <progress aria-label="Download of voice typing" max={view.total} value={view.done} />
        <div>
          <span role="status">{view.state === 'checking' ? 'Checking the file…' : `${mb(view.done)} of ${mb(view.total)} MB`}</span>
          <Button type="button" onClick={() => act('cancel')}>Pause</Button>
        </div>
        <small>You can go on working. The download continues when you close this.</small>
      </div>
    );
  return (
    <div className="voice-download">
      {view.error && <p className="inline-error" role="alert">{view.error}</p>}
      <Button type="button" variant="primary" onClick={() => act('start')}>
        {view.done ? `Continue (${mb(view.total - view.done)} MB left)` : `Download once (${mb(view.total)} MB)`}
      </Button>
    </div>
  );
}
