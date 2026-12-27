import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SettingsRow } from '../../src/renderer/src/components/SettingsControls';
import { Button, Dialog, IconButton } from '../../src/renderer/src/components/ui';
import { useMilo } from '../../src/renderer/src/state';
import { leave, retry, usePlace } from './bridge';
import { canLock, itsYou } from './native';

const LOCK = 'milo.lock';
/** Before an approval, when the user wants that. */
export async function confirmOwner(reason: string) {
  if (localStorage.getItem(LOCK) === 'on') await itsYou(reason);
}

/** The computer this phone belongs to, and how it is reached. */
export function Laptop({ back }: { back: () => void }) {
  const { host, link } = usePlace();
  const { attempt } = useMilo();
  const [lock, setLock] = useState(() => localStorage.getItem(LOCK) === 'on');
  const [can, setCan] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => void canLock().then(setCan).catch(() => {}), []);
  const ready = link.at === 'ready';
  return (
    <div className="phone-page">
      <header className="phone-top">
        <IconButton label="Back" onClick={back}><ArrowLeft size={20} aria-hidden="true" /></IconButton>
        <h1>Your computer</h1>
      </header>
      <main className="phone-scroll settings-content">
        <section className="control-group">
          <div className="control-card">
            <SettingsRow title={host?.name || ''} description={ready ? (link.way === 'near' ? 'Connected over your own network' : 'Connected over the internet') : 'Not reachable right now'}>
              {!ready && <Button onClick={retry}>Try again</Button>}
            </SettingsRow>
            <SettingsRow title="Away from home" description={host?.relay ? 'Works over the internet, through a relay that cannot read your messages.' : 'Works on the same network only, until a relay is set in Settings > Phone on your computer.'}>{null}</SettingsRow>
            {can && (
              <SettingsRow title="Ask before I approve" description="Your fingerprint, face or PIN before an agent may do what it asks for.">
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
            )}
          </div>
          <p className="group-description">Milo here has the colours and fonts of your computer. Sign-ins, keys, settings and new folders stay there.</p>
          <Button data-tone="destructive" onClick={() => setLeaving(true)}>Disconnect this phone</Button>
        </section>
      </main>
      {leaving && (
        <Dialog title="Disconnect this phone?" close={() => setLeaving(false)}>
          <p>Your conversations stay on your computer. To come back, scan a new code there. You can also remove this phone from the list in Settings &gt; Phone.</p>
          <div className="dialog-actions">
            <Button onClick={() => setLeaving(false)}>Cancel</Button>
            <Button data-tone="destructive" onClick={() => void leave()}>Disconnect</Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
