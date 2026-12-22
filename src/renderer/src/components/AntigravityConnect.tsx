import { useEffect, useRef, useState } from 'react';
import type {
  AntigravityDetection,
  AntigravityInstallState,
  AntigravityState,
} from '../../../shared/antigravity';
import type { ConnectionView } from '../../../shared/connections';
import { request } from '../state';
import { Button, Dialog } from './ui';
import { AntigravityAccountCard } from './AntigravityAccountCard';

type Route = 'key' | 'enterprise' | 'personal';

/**
 * One place to connect Antigravity from the model picker. Milo can use Antigravity with a
 * Gemini API key or a Gemini Enterprise Google sign-in. Personal Google sign-in belongs to
 * the official CLI only, which Milo can run in a terminal.
 */
export function AntigravityConnect({
  chatId,
  workspaceId,
  close,
  onReady,
}: {
  chatId: string;
  workspaceId: () => Promise<string | null | undefined>;
  close: () => void;
  onReady: (state: AntigravityState) => void;
}) {
  const [detection, setDetection] = useState<AntigravityDetection | null>(null);
  const [profiles, setProfiles] = useState<ConnectionView[]>([]);
  const [route, setRoute] = useState<Route>('key');
  const [key, setKey] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const disposed = useRef(false);

  async function refresh() {
    const [d, list] = await Promise.all([
      request('antigravity.detect', undefined),
      request('connections.list', undefined),
    ]);
    if (disposed.current) return;
    setDetection(d);
    setProfiles(list);
  }
  useEffect(() => {
    disposed.current = false;
    void refresh().catch((e) => setError((e as Error).message));
    return () => {
      disposed.current = true;
    };
  }, []);

  /** Install the official CLI only when it is genuinely missing, then continue. */
  async function ensureCli() {
    let d = await request('antigravity.detect', undefined);
    if (d.installed) {
      setDetection(d);
      if (!d.compatible) throw Error(d.error || 'Update Antigravity CLI to continue.');
      return;
    }
    if (d.configuredPath) throw Error(d.error);
    setStatus('Antigravity CLI is not installed. Approve the official installer to continue.');
    let state: AntigravityInstallState = await request('antigravity.install', { action: 'start' });
    while (['checking', 'downloading', 'verifying', 'installing'].includes(state.phase)) {
      setStatus(
        state.phase === 'downloading'
          ? `Downloading Antigravity CLI… ${(state.bytes / 1048576).toFixed(1)} MB`
          : state.phase === 'verifying'
            ? 'Verifying the download…'
            : 'Installing Antigravity CLI…',
      );
      await new Promise((resolve) => setTimeout(resolve, 400));
      if (disposed.current) return;
      state = await request('antigravity.install', { action: 'state' });
    }
    if (state.phase === 'cancelled') throw Error('Installation was cancelled. Nothing was changed.');
    if (state.phase === 'error') throw Error(state.error || 'Installation failed. Try again.');
    d = await request('antigravity.detect', undefined);
    setDetection(d);
    if (!d.installed || !d.compatible)
      throw Error(d.error || 'Milo could not verify the installed CLI.');
  }

  async function finish(profile: ConnectionView) {
    const id = await workspaceId();
    if (!id) throw Error('Open a project folder first, so Antigravity has a workspace.');
    await request('connections.bind', { chatId, profileId: profile.id });
    const state = await request('antigravity.connect', { workspaceId: id, chatId });
    if (disposed.current) return;
    if (state.phase !== 'connected') {
      await refresh();
      throw Error(state.issue?.message || state.error || 'Antigravity did not finish connecting.');
    }
    onReady(state);
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      if (!disposed.current) setError((e as Error).message);
    } finally {
      if (!disposed.current) {
        setBusy(false);
        setStatus('');
      }
    }
  }

  const keyProfiles = profiles.filter((p) => p.authentication !== 'oauth-business' && p.keyPresent);
  const enterprise = profiles.find((p) => p.authentication === 'oauth-business');

  const useKey = (profile?: ConnectionView) =>
    run(async () => {
      await ensureCli();
      let target = profile;
      if (!target) {
        if (!key.trim()) throw Error('Paste your Gemini API key.');
        target = await request('connections.add', { name: 'Gemini API key' });
        await request('connections.saveKey', { id: target.id, key: key.trim() });
        setKey('');
      }
      setStatus('Checking the key and loading models…');
      await finish(target);
    });

  const useEnterprise = () =>
    run(async () => {
      await ensureCli();
      const target =
        enterprise ||
        (await request('connections.add', {
          name: 'Gemini Enterprise',
          authentication: 'oauth-business',
        }));
      setStatus(
        'Antigravity CLI opened Google sign-in in your browser. Choose your work account there; Milo continues automatically.',
      );
      await finish(target);
    });

  const cancelEnterprise = () =>
    void workspaceId().then((id) =>
      id ? request('antigravity.disconnect', { workspaceId: id, chatId }) : undefined,
    );

  return (
    <Dialog
      title="Connect Antigravity"
      close={() => {
        // Closing during a work-account sign-in cancels it instead of leaving it running.
        if (busy && route === 'enterprise') cancelEnterprise();
        close();
      }}
      wide
    >
      <div className="antigravity-connect">
        <p className="connect-install" role="status">
          {!detection
            ? 'Checking for Antigravity CLI…'
            : detection.installed
              ? `Antigravity CLI ${detection.version || ''} found${detection.compatible ? '' : ' · needs an update'}`
              : 'Antigravity CLI is not installed yet. Milo installs it after you choose how to connect.'}
        </p>
        <div className="quick-segments" role="tablist" aria-label="How to connect">
          {(
            [
              ['key', 'Gemini API key'],
              ['enterprise', 'Work account'],
              ['personal', 'Personal Google account'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={route === id}
              aria-pressed={route === id}
              disabled={busy}
              onClick={() => {
                setRoute(id);
                setError('');
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {route === 'key' && (
          <section aria-label="Gemini API key">
            <p>Recommended. Use a key from Google AI Studio. Milo stores it encrypted for this Windows user.</p>
            {keyProfiles.length > 0 && (
              <div className="settings-actions">
                {keyProfiles.map((p) => (
                  <Button key={p.id} disabled={busy} onClick={() => void useKey(p)}>
                    Use {p.name}
                  </Button>
                ))}
              </div>
            )}
            <form
              className="connect-key"
              onSubmit={(event) => {
                event.preventDefault();
                void useKey();
              }}
            >
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                aria-label="Gemini API key"
                placeholder={keyProfiles.length ? 'Or paste a new key' : 'Paste your Gemini API key'}
                value={key}
                disabled={busy}
                onChange={(event) => setKey(event.target.value)}
              />
              <Button type="submit" disabled={busy || !key.trim()}>
                Connect
              </Button>
            </form>
            <Button
              onClick={() => void request('link.open', { url: 'https://aistudio.google.com/apikey' })}
            >
              Get an API key
            </Button>
          </section>
        )}

        {route === 'enterprise' && (
          <section aria-label="Gemini Enterprise">
            <p>
              For Gemini Enterprise accounts. Antigravity CLI opens Google sign-in in your browser and
              Milo continues when it finishes. This becomes the CLI’s Google sign-in on this PC.
            </p>
            <div className="settings-actions">
              <Button disabled={busy} onClick={() => void useEnterprise()}>
                {enterprise?.verifiedAt ? 'Connect work account' : 'Sign in with Google'}
              </Button>
              {busy && <Button onClick={cancelEnterprise}>Cancel</Button>}
            </div>
          </section>
        )}

        {route === 'personal' && (
          <section aria-label="Personal Google account">
            <p>
              Google’s terms don’t allow third-party apps like Milo to use a personal Antigravity
              sign-in, so Milo won’t list its models. You can still sign in and use Antigravity CLI
              directly in a Milo terminal.
            </p>
            <AntigravityAccountCard compact onLaunched={close} />
          </section>
        )}

        {status && <p role="status">{status}</p>}
        {error && (
          <p role="alert" className="inline-error">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
