import { useEffect, useState } from 'react';
import { CircleArrowUp, X } from 'lucide-react';
import type { Operations } from '../../../shared/contracts';
import type { UpdateView } from '../../../shared/update';
import { request } from '../state';
import { SettingsRow } from './SettingsControls';
import { Button, Dialog } from './ui';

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

/** The last thing that the old version says. */
export function UpdateLeaving() {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => window.milo?.onPush((p) => (p.type === 'leaving' ? setLeaving(true) : p.type === 'update' && setLeaving(false))), []);
  if (!leaving) return null;
  return (
    <Dialog title="Milo is updating" close={() => {}}>
      <p role="status">This window closes now and opens again by itself, in about a minute. Your conversations and settings stay.</p>
    </Dialog>
  );
}

export const UPDATE_SETTINGS = { section: 'general', target: '#milo-update', returnToConversation: true };
type Action = Operations['update.act']['input']['action'];

/**
 * A newer Milo in the sidebar: a popup with everything it takes, or a button once that was put away. It has its own room
 * there, so it never lies over what the user is doing. The narrow sidebar only has room for the button.
 */
export function UpdateNews({ collapsed }: { collapsed: boolean }) {
  const [view, setView] = useUpdate();
  const [error, setError] = useState('');
  // A download that was started in the popup is followed there.
  const [follow, setFollow] = useState(false);
  if (!view || view.state === 'none') return null;
  const act = (action: Action) => {
    setError('');
    if (action === 'download') setFollow(true);
    if (action === 'later') setFollow(false);
    void request('update.act', { action }).then(setView).catch((e: Error) => setError(e.message));
  };
  if (!collapsed && view.state !== 'closing' && (view.asks || follow)) {
    const problem = error || view.error;
    return (
      <section className="update-popup" aria-label="Update of Milo">
        <CircleArrowUp size={16} aria-hidden="true" />
        <div>
          <strong role="status">{view.state === 'ready' ? 'Update ready' : busy(view) ? 'Downloading' : 'New version'}</strong>
          <small>{busy(view) ? `${mb(view.done)} of ${mb(view.total)} MB` : `Milo ${view.version}`}</small>
        </div>
        <button type="button" className="auto-popup-close" onClick={() => act('later')} aria-label="Dismiss"><X size={14} aria-hidden="true" /></button>
        {busy(view) && <progress className="update-progress" aria-label="Download of the new Milo" max={view.total} value={view.done} />}
        {problem && <p className="inline-error" role="alert">{problem}</p>}
        <footer>
          {view.state === 'found' && (view.installs ? <Button variant="primary" onClick={() => act('download')}>{view.done ? 'Continue' : 'Update'}</Button> : <Button variant="primary" onClick={() => act('page')}>Download</Button>)}
          {view.state === 'found' && view.installs && <Button variant="ghost" onClick={() => act('page')}>What’s new</Button>}
          {view.state === 'ready' && <Button variant="primary" onClick={() => act('install')}>Restart now</Button>}
          {view.state === 'ready' && <Button variant="ghost" onClick={() => act('later')}>Later</Button>}
        </footer>
      </section>
    );
  }
  const label = view.state === 'ready' ? 'Restart to update' : busy(view) ? 'Updating Milo' : view.state === 'closing' ? 'Closing Milo' : 'Update Milo';
  return (
    <button
      className="nav-item update-button"
      title={`Milo ${view.version} is available`}
      aria-label={label}
      onClick={() => window.dispatchEvent(new CustomEvent('milo:open-settings', { detail: UPDATE_SETTINGS }))}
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
  const act = async (action: Action) => {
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
      <SettingsRow id="milo-update" title={view.state !== 'none' ? 'A new Milo is out' : view.lookedAt ? 'Milo is up to date' : 'Newer version'} description={words(view)}>
        <div className="settings-actions">
          {view.state === 'none' && <Button disabled={view.looking} onClick={() => void act('look')}>Check for updates</Button>}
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
      <SettingsRow title="Look for updates by itself" description="Milo asks its downloads page on GitHub at the start and every few hours, and shows a popup when a newer version is out. Nothing is downloaded or installed without your click.">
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
