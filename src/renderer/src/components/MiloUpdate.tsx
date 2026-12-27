import { useEffect, useState } from 'react';
import { CircleArrowUp } from 'lucide-react';
import type { Operations } from '../../../shared/contracts';
import type { UpdateView } from '../../../shared/update';
import { request } from '../state';
import { SettingsRow } from './SettingsControls';
import { Button } from './ui';

const mb = (bytes: number) => Math.round(bytes / 1e6);
const percent = (v: UpdateView) => `${v.total ? Math.floor((100 * v.done) / v.total) : 0}%`;
const busy = (v: UpdateView | null) => v?.state === 'downloading' || v?.state === 'checking';

/** What Milo knows about its own newer version. The main process says when that changes; a download is followed closely. */
function useUpdate() {
  const [view, setView] = useState<UpdateView | null>(null);
  const running = busy(view);
  useEffect(() => {
    let live = true;
    const read = () => void request('update.view', undefined).then((v) => live && setView(v)).catch(() => {});
    read();
    const off = window.milo?.onPush((p) => p.type === 'update' && read());
    // The button and the settings show the same download, whichever of them started it.
    const timer = setInterval(read, running ? 600 : 5000);
    return () => {
      live = false;
      off?.();
      clearInterval(timer);
    };
  }, [running]);
  return [view, setView] as const;
}

/** The button in the sidebar. It is only there when a newer Milo is. */
export function UpdateButton() {
  const [view] = useUpdate();
  if (!view || view.state === 'none') return null;
  const label = view.state === 'ready' ? 'Restart to update' : busy(view) ? 'Updating Milo' : view.state === 'closing' ? 'Closing Milo' : 'Update Milo';
  return (
    <button
      className="nav-item update-button"
      title={`Milo ${view.version} is available`}
      aria-label={label}
      onClick={() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: { section: 'advanced', target: '#milo-update', returnToConversation: true } }))}
    >
      <CircleArrowUp size={18} />
      <span>{label}</span>
      {busy(view) && <small>{percent(view)}</small>}
    </button>
  );
}

function words(v: UpdateView) {
  if (v.state === 'found') return `Milo ${v.version} is available.`;
  if (v.state === 'downloading') return `Milo ${v.version}: ${mb(v.done)} of ${mb(v.total)} MB. You can go on working.`;
  if (v.state === 'checking') return 'Checking the file…';
  if (v.state === 'ready') return `Milo ${v.version} is downloaded and checked. Milo closes, installs it and opens again, which takes about a minute. Your conversations, settings and sign-ins stay.`;
  if (v.state === 'closing') return 'Milo is closing for the update.';
  if (v.looking) return 'Looking for a newer version…';
  return v.lookedAt ? `This is the newest version. Last looked ${new Date(v.lookedAt).toLocaleString()}.` : 'Milo has not looked for a newer version yet.';
}

export function UpdateSettings() {
  const [view, setView] = useUpdate();
  const [error, setError] = useState('');
  if (!view) return null;
  const act = async (action: Operations['update.act']['input']['action']) => {
    setError('');
    if (action === 'look') setView({ ...view, looking: true });
    try {
      setView(await request('update.act', { action }));
    } catch (e) {
      setError((e as Error).message);
      setView(await request('update.view', undefined));
    }
  };
  const problem = error || view.error;
  return (
    <>
      <SettingsRow id="milo-update" title="Updates" description={words(view)}>
        <div className="settings-actions">
          {view.state === 'none' && <Button disabled={view.looking} onClick={() => void act('look')}>Look now</Button>}
          {view.state === 'found' && view.installs && (
            <Button variant="primary" onClick={() => void act('download')}>{view.done ? `Continue (${mb(view.total - view.done)} MB left)` : `Update (${mb(view.total)} MB)`}</Button>
          )}
          {view.state === 'downloading' && <Button onClick={() => void act('pause')}>Pause</Button>}
          {view.state === 'ready' && <Button variant="primary" onClick={() => void act('install')}>Restart and update</Button>}
          {(problem || (view.state === 'found' && !view.installs)) && <Button variant="ghost" onClick={() => void act('page')}>Open downloads page</Button>}
        </div>
      </SettingsRow>
      {busy(view) && <progress className="update-progress" aria-label="Download of the new Milo" max={view.total} value={view.done} />}
      {problem && <p className="inline-error" role="alert">{problem}</p>}
      <SettingsRow title="Look for updates by itself" description="Milo asks its downloads page on GitHub at the start and every few hours. Nothing is downloaded or installed without your click.">
        <input
          type="checkbox"
          role="switch"
          aria-label="Look for updates by itself"
          checked={view.automatic}
          onChange={(e) => void request('update.automatic', { on: e.target.checked }).then(setView)}
        />
      </SettingsRow>
    </>
  );
}
