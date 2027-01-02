import { FreeNotices } from '../../src/renderer/src/components/FreeNotices';
import { ArrowLeft, Bell, BookOpen, Bot, ChevronRight, Gauge, Info, KeyRound, Palette, ShieldCheck, SlidersHorizontal, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DayNight } from '../../src/renderer/src/components/DayNight';
import { SettingsRow } from '../../src/renderer/src/components/SettingsControls';
import { Button, Dialog, IconButton } from '../../src/renderer/src/components/ui';
import { useMilo } from '../../src/renderer/src/state';
import { ConnectButton } from './Away';
import { ask, leave, reconnect, usePlace } from './bridge';
import { usingMobileData } from './network';
import { RELEASES } from './release';
import { install, look, update, useUpdate, type PhoneUpdate } from './update';
import { canLock, itsYou, LOCK } from './native';
import { News } from './News';
import type { Page } from './pages';

const WAYS = [
  ['appearance', 'Appearance', 'Light and dark, palette, moving background, fonts', Palette],
  ['models', 'AI & Agents', 'Agents, sign-ins, free models, skills', Bot],
  ['accounts', 'Accounts and keys', 'Google AI keys and connections', KeyRound],
  ['usage', 'Usage and limits', 'What your plans have left', Gauge],
  ['notifications', 'Notifications', 'What Milo tells you, and when', Bell],
  ['memory', 'Memory', 'What agents remember, recipes, your vault', BookOpen],
  ['general', 'General', 'Startup, voice, updates', SlidersHorizontal],
  ['privacy', 'Data and privacy', 'What is kept, and where', ShieldCheck],
  ['advanced', 'Advanced', 'Diagnostics', Wrench],
  ['about', 'About', 'Licences and policies', Info],
] as const;
/** The app itself, the computer it belongs to, and how both are used. */
export function Settings({ back, connect, go }: { back: () => void; connect: () => void; go: (page: Page) => void }) {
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
        <DayNight />
      </header>
      <main className="phone-scroll settings-content">
        <Updates />
        {ready && <FreeNotices />}
        <section className="control-group">
          <h2>Your computer</h2>
          {!host && <ConnectButton connect={connect} />}
          {host && <div className="control-card">
            <SettingsRow title={host?.name || ''} description={ready ? `${link.way === 'near' ? 'Over your own network' : 'Over the internet'}${info?.version ? `, with Milo ${info.version}` : ''}` : 'Not reachable right now'}>
              {ready ? <span className="phone-connected" role="status"><i aria-hidden="true" /> Connected</span>
                : <Button onClick={() => reconnect()} disabled={link.at === 'confirm' || link.at === 'refused'}>Reconnect</Button>}
            </SettingsRow>
            <Internet key={host.key} />
          </div>}
        </section>
        {ready && (
          <section className="control-group">
            <h2>Milo</h2>
            <div className="phone-ways">
              {WAYS.map(([section, name, what, Icon]) => (
                <button key={section} type="button" className="page-row" onClick={() => go({ page: 'computer', section })}>
                  <span className="page-icon" aria-hidden="true"><Icon size={19} /></span>
                  <span className="page-row-text"><strong>{name}</strong><small>{what}</small></span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              ))}
            </div>
            <p className="group-description">The same settings as on your computer. What you change here changes there too.</p>
          </section>
        )}
        {ready && <News />}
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
        {host && <section className="control-group">
          <p className="group-description">New folders, the terminal and the editor stay on your computer.</p>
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

/** A passed test needs a mobile route, a relay session and a reply from the paired computer. */
function Internet() {
  const { host, link } = usePlace();
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => { setNote(''); }, [host?.relay, link.at]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!checking) return;
    let live = true;
    const timer = setTimeout(() => {
      setNote('The computer did not answer. Check the relay in Settings > Phone on the computer, then reconnect.');
      setChecking(false);
    }, 18_000);
    if (link.at === 'ready') {
      void (async () => {
        const mobile = link.way === 'relay' && await usingMobileData();
        if (!live) return;
        if (!mobile) return 'The connection changed. Turn off Wi-Fi, check mobile data and try again.';
        const answer = await ask('phone.check', { mobile: true });
        if (answer && await usingMobileData()) return 'Mobile data test passed. Your computer answered through the relay. You can turn Wi-Fi back on.';
        return 'The network changed. Test again with Wi-Fi off.';
      })().then((text) => {
        if (live && text) { setNote(text); setChecking(false); }
      }).catch(() => {
        if (live) { setNote('No reply from Milo. Wake your computer, open Milo and try again.'); setChecking(false); }
      });
    }
    return () => { live = false; clearTimeout(timer); };
  }, [checking, link]);
  async function test() {
    setBusy(true);
    try {
      if (!(await usingMobileData())) {
        setNote('Turn off Wi-Fi and check that Android is using mobile data without a VPN. Tap Test mobile data again.');
        return;
      }
      setNote('');
      reconnect(true);
      setChecking(true);
    } catch {
      setNote('Android could not check the network. Check mobile data, then try again.');
    } finally {
      setBusy(false);
    }
  }
  if (!host) return null;
  return (
    <section className="phone-internet" aria-label="Away from home">
      <details>
      <summary>Away from home</summary>
      {host.relay ? (
        <>
          <p>Relay saved on this phone</p>
          <strong>{host.relay.replace(/^ws/, 'http')}</strong>
          <p>Keep your computer awake with Milo running. Turn off Wi-Fi here and use mobile data to check the connection.</p>
          <Button onClick={() => void test()} disabled={checking || busy || link.at === 'refused'}>Test mobile data</Button>
          <p role="status">{checking ? 'Waiting for an answer through the relay…' : note || (link.at === 'away' ? link.computer ? 'Check internet access and the relay address on your computer.' : 'The relay answered. Open Milo on your computer and reconnect.' : '')}</p>
        </>
      ) : (
        <ol>
          <li>Keep both devices on the same Wi-Fi. Open Settings &gt; Phone on the computer.</li>
          <li>Set up the relay there and wait until it says Ready.</li>
          <li>This phone gets the address by itself while it is connected. Then test on mobile data.</li>
        </ol>
      )}
      </details>
    </section>
  );
}
