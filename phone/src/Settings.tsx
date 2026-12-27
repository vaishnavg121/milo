import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PlanUsage } from '../../src/renderer/src/components/HomeWidgets';
import { SettingsRow } from '../../src/renderer/src/components/SettingsControls';
import { Button, Dialog, IconButton } from '../../src/renderer/src/components/ui';
import { useMilo } from '../../src/renderer/src/state';
import { ConnectButton } from './Away';
import { leave, retry, usePlace } from './bridge';
import { RELEASES } from './release';
import { install, look, update, useUpdate, type PhoneUpdate } from './update';
import { canLock, itsYou } from './native';

const LOCK = 'milo.lock';
/** Before an approval, when the user wants that. */
export async function confirmOwner(reason: string) {
  if (localStorage.getItem(LOCK) === 'on') await itsYou(reason);
}

/** The app itself, the computer it belongs to, and how both are used. */
export function Settings({ back, connect }: { back: () => void; connect: () => void }) {
  const { host, link } = usePlace();
  const { attempt, info } = useMilo();
  const [lock, setLock] = useState(() => localStorage.getItem(LOCK) === 'on');
  const [can, setCan] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => void canLock().then(setCan).catch(() => {}), []);
  const ready = link.at === 'ready';
  return (
    <div className="phone-page">
      <header className="phone-top">
        <IconButton label="Back" onClick={back}><ArrowLeft size={20} aria-hidden="true" /></IconButton>
        <h1>Settings</h1>
      </header>
      <main className="phone-scroll settings-content">
        <Updates />
        <section className="control-group">
          <h2>Your computer</h2>
          {!host && <ConnectButton connect={connect} />}
          {host && <div className="control-card">
            <SettingsRow title={host?.name || ''} description={ready ? `${link.way === 'near' ? 'Connected over your own network' : 'Connected over the internet'}${info?.version ? `, with Milo ${info.version}` : ''}` : 'Not reachable right now'}>
              {!ready && <Button onClick={retry}>Try again</Button>}
            </SettingsRow>
            <SettingsRow title="Away from home" description={host?.relay ? 'Works over the internet, through a relay that cannot read your messages.' : 'Works on the same network only, until a relay is set in Settings > Phone on your computer.'}>{null}</SettingsRow>
          </div>}
        </section>
        {can && (
          <section className="control-group">
            <h2>Safety</h2>
            <div className="control-card">
              <SettingsRow title="Ask before I approve" description="Your fingerprint, face or PIN before an agent may do what it asks for, and before a chat is deleted.">
                <input
                  type="checkbox" role="switch" aria-label="Ask before I approve" checked={lock}
                  onChange={(e) => {
                    const on = e.target.checked;
                    // Also to switch it off, or whoever holds the phone could.
                    void attempt(async () => {
                      await itsYou(on ? 'Ask before approvals' : 'No longer ask before approvals');
                      localStorage.setItem(LOCK, on ? 'on' : 'off');
                      setLock(on);
                    });
                  }}
                />
              </SettingsRow>
            </div>
          </section>
        )}
        {ready && (
          <section className="control-group">
            <h2>Plan usage</h2>
            <div className="control-card phone-usage"><PlanUsage /></div>
          </section>
        )}
        {host && <section className="control-group">
          <p className="group-description">Milo here has the colours and fonts of your computer. Sign-ins, keys, agents’ permissions and new folders are set there.</p>
          <Button data-tone="destructive" onClick={() => setLeaving(true)}>Disconnect this phone</Button>
        </section>}
      </main>
      {leaving && (
        <Dialog title="Disconnect this phone?" close={() => setLeaving(false)}>
          <p>Your conversations stay on your computer, and nothing of them stays on this phone. To come back, scan a new code there. You can also remove this phone from the list in Settings &gt; Phone.</p>
          <div className="dialog-actions">
            <Button onClick={() => setLeaving(false)}>Cancel</Button>
            <Button data-tone="destructive" onClick={() => void leave()}>Disconnect</Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

const mb = (bytes: number) => Math.max(1, Math.round(bytes / 1e6));
function words(u: PhoneUpdate) {
  if (u.state === 'found') return `Version ${u.release!.version} is available.`;
  if (u.state === 'other') return `Version ${u.release!.version} is available, but it is signed with another key. Android only takes it after you remove this app once. Then add this phone again with a new code from your computer.`;
  if (u.state === 'downloading') return `Version ${u.release!.version}: ${Math.min(100, Math.floor((100 * u.done) / u.release!.bytes))}% downloaded.`;
  if (u.state === 'ready') return u.permission ? 'Allow Milo to install apps, come back here, and tap Install. Android wants this once.' : `Version ${u.release!.version} is downloaded. Your computer stays connected and your conversations stay.`;
  if (u.looking) return 'Looking for a newer version…';
  return u.lookedAt ? `Version 0.1.${u.build} is the newest.` : `This is version 0.1.${u.build}.`;
}
/** A newer Milo for this phone, from GitHub. */
function Updates() {
  const u = useUpdate();
  // Not the installed app.
  if (!u.build) return null;
  return (
    <section className="control-group">
      <h2>Updates</h2>
      <div className="control-card">
      <SettingsRow title="Milo on this phone" description={words(u)}>
        {u.state === 'none' && <Button disabled={u.looking} onClick={() => void look(true)}>Check for updates</Button>}
        {u.state === 'found' && <Button variant="primary" onClick={() => void update()}>Update ({mb(u.release!.bytes)} MB)</Button>}
        {u.state === 'ready' && <Button variant="primary" onClick={() => void install()}>Install</Button>}
        {u.state === 'other' && <Button onClick={() => void window.open(`${RELEASES}/tag/phone-v${u.release!.version}`, '_blank')}>Open downloads page</Button>}
      </SettingsRow>
      {u.error && <p className="inline-error" role="alert">{u.error}</p>}
      </div>
    </section>
  );
}
