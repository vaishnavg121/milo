import qrcode from 'qrcode-generator';
import { Check, Globe, QrCode, Smartphone, Wifi, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { PhoneView } from '../../../shared/phone';
import { Milo } from '../mascot/Milo';
import { fullDate, request, useMilo } from '../state';
import { SettingsRow } from './SettingsControls';
import { Button } from './ui';

/** Settings > Phone. */
export function PhoneSettings() {
  const { attempt } = useMilo();
  const [view, setView] = useState<PhoneView | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    const read = () => void request('phone.view', undefined).then((v) => live && setView(v)).catch(() => {});
    read();
    // Someone may be waiting for a yes, and the code runs out.
    const t = setInterval(() => document.visibilityState === 'visible' && read(), 800);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);
  const act = (work: () => Promise<PhoneView>) =>
    attempt(async () => {
      setBusy(true);
      try {
        setView(await work());
      } finally {
        setBusy(false);
      }
    });
  if (!view) return null;
  const far = view.relay.state;
  const near = view.near.addresses.length ? view.near.reach : null;
  const shut = near === 'public' || near === 'blocked' || near === 'unasked' ? near : null;
  return (
    <section className="control-group phone-settings" id="phone-access" tabIndex={-1}>
      <h2>Milo on your phone</h2>
      <p className="group-description">Talk to your agents and steer Milo mode from your phone. Everything keeps running on this computer, so it has to be on, with Milo open.</p>
      <div className="control-card">
        <SettingsRow title="Phone access" description="Off means that nothing listens. Only phones you add here get in.">
          <input type="checkbox" role="switch" aria-label="Phone access" checked={view.on} disabled={busy} onChange={(e) => void act(() => request('phone.configure', { on: e.target.checked }))} />
        </SettingsRow>
        {view.error && <p className="inline-error" role="alert">{view.error}</p>}
      </div>
      {view.on && (
        <>
          {view.asking.map((a) => (
            <article key={a.id} className="phone-ask" role="alertdialog" aria-label={`Add ${a.name}?`}>
              <Milo size={3} move="wave" />
              <div>
                <h3>Add “{a.name}”?</h3>
                <p>Say yes only if this is your phone and it shows the same number:</p>
                <strong className="phone-check">{a.check.slice(0, 3)} {a.check.slice(3)}</strong>
                <div className="settings-actions">
                  <Button variant="primary" disabled={busy} onClick={() => void act(() => request('phone.confirm', { id: a.id, yes: true }))}><Check size={15} aria-hidden="true" /> Yes, add it</Button>
                  <Button disabled={busy} onClick={() => void act(() => request('phone.confirm', { id: a.id, yes: false }))}>No</Button>
                </div>
              </div>
            </article>
          ))}
          <div className="control-card phone-add">
            {view.invite ? (
              <Invite link={view.invite.link} until={view.invite.until} close={() => void act(() => request('phone.invite', { cancel: true }))} />
            ) : (
              <SettingsRow title="Add a phone" description="Shows a code that Milo on your phone scans. It works once, for five minutes.">
                <Button variant="primary" disabled={busy} onClick={() => void act(() => request('phone.invite', {}))}><QrCode size={16} aria-hidden="true" /> Show the code</Button>
              </SettingsRow>
            )}
          </div>
          <h3 className="page-list-title">Your phones</h3>
          <div className="control-card">
            {!view.phones.length && <p className="phone-none">No phone yet.</p>}
            {view.phones.map((p) => (
              <SettingsRow key={p.id} title={p.name} description={p.connected ? `Connected now, ${p.connected === 'near' ? 'over your own network' : 'over the internet'}` : `Last seen ${fullDate(p.seenAt)}`}>
                <Button data-tone="destructive" disabled={busy} aria-label={`Remove ${p.name}`} onClick={() => void act(() => request('phone.remove', { id: p.id }))}>Remove</Button>
              </SettingsRow>
            ))}
          </div>
          <h3 className="page-list-title">How your phone gets here</h3>
          <div className="control-card">
            <SettingsRow title="Same network" description={view.near.error || (view.near.addresses.length ? `Straight to this computer: ${view.near.addresses.join(', ')}.` : 'This computer has no network right now.')}>
              <span className={`phone-way${near === 'open' ? ' is-on' : shut ? ' is-shut' : ''}`}><Wifi size={16} aria-hidden="true" /> {!near ? 'Off' : shut ? 'Not let in by Windows' : { open: 'Ready', checking: 'Checking', unknown: 'Not used yet' }[near as 'open']}</span>
            </SettingsRow>
            {shut && <LetIn reach={shut} network={view.near.network} kind={view.near.kind} open={(page) => void attempt(async () => void (await request('phone.windows', { page })))} />}
            <SettingsRow title="Anywhere else" description="A relay passes the messages on when your phone is on another network. They are encrypted between your phone and this computer, so the relay cannot read them.">
              <span className={`phone-way${far === 'ready' ? ' is-on' : ''}`}><Globe size={16} aria-hidden="true" /> {{ none: 'No relay set', connecting: 'Connecting', ready: 'Ready', away: 'Not reachable' }[far]}</span>
            </SettingsRow>
            <Relay url={view.relay.url} busy={busy} save={(relay) => void act(() => request('phone.configure', { relay }))} />
          </div>
          <p className="group-description">Your phone can chat with your agents, answer their questions, approve what they ask, and start and steer projects. Sign-ins, keys, settings, the terminal and new folders stay on this computer.</p>
        </>
      )}
    </section>
  );
}

/** Windows keeps phones out: why, and what the user can do there. Milo does not change it by itself. */
function LetIn({ reach, network, kind, open }: { reach: 'public' | 'blocked' | 'unasked'; network: string; kind: 'private' | 'public'; open: (page: 'network' | 'firewall') => void }) {
  const name = network ? `“${network}”` : 'this network';
  return (
    <div className="phone-let-in" role="note">
      {reach === 'public' ? (
        <>
          <p><strong>Windows treats {name} as a public network</strong> and keeps other devices away from Milo. Is it your own network at home?</p>
          <ol>
            <li>Open the network settings of Windows and choose your Wi-Fi or Ethernet, then its properties.</li>
            <li>Under “Network profile type”, choose “Private network”.</li>
          </ol>
          <p>In a café, at college or anywhere else that you share, leave it public and use the relay below.</p>
          <Button onClick={() => open('network')}>Open network settings</Button>
        </>
      ) : (
        <>
          <p><strong>{reach === 'blocked' ? 'The Windows firewall blocks Milo' : 'The Windows firewall has not let Milo in yet'}</strong> in {name}. {reach === 'unasked' && `If Windows asks, allow ${kind} networks. If it does not:`}</p>
          <ol>
            <li>Open the firewall page of Windows and choose “Allow an app through firewall”.</li>
            <li>Choose “Change settings”, find Milo, and tick it together with “{kind === 'public' ? 'Public' : 'Private'}”. If Milo is not there, add it with “Allow another app”.</li>
          </ol>
          <Button onClick={() => open('firewall')}>Open Windows firewall</Button>
        </>
      )}
    </div>
  );
}

function Relay({ url, busy, save }: { url: string; busy: boolean; save: (url: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <SettingsRow title="Relay address" description="Your phone learns a new address as soon as it is on the same network as this computer.">
      <form
        className="phone-relay"
        onSubmit={(e) => {
          e.preventDefault();
          if (text !== null) save(text);
          setText(null);
        }}
      >
        <input type="url" aria-label="Relay address" placeholder="https://…" value={text ?? url.replace(/^ws/, 'http')} onChange={(e) => setText(e.target.value)} />
        <Button disabled={busy || text === null}>Save</Button>
      </form>
    </SettingsRow>
  );
}

function Invite({ link, until, close }: { link: string; until: number; close: () => void }) {
  const { attempt, notify } = useMilo();
  const code = useMemo(() => {
    const qr = qrcode(0, 'L');
    qr.addData(link);
    qr.make();
    const n = qr.getModuleCount();
    let path = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
    return { n, path };
  }, [link]);
  const left = Math.max(0, Math.round((until - Date.now()) / 1000));
  return (
    <div className="phone-invite">
      {/* Dark on white in every theme: that is what cameras read best. */}
      <svg viewBox={`-4 -4 ${code.n + 8} ${code.n + 8}`} role="img" aria-label="Code for your phone" shapeRendering="crispEdges">
        <rect x="-4" y="-4" width="100%" height="100%" fill="#fff" />
        <path d={code.path} fill="#111" />
      </svg>
      <div>
        <h3><Smartphone size={18} aria-hidden="true" /> Scan this with Milo on your phone</h3>
        <ol>
          <li>Open Milo on your phone and tap “Scan the code”.</li>
          <li>Point it at this code.</li>
          <li>Check that both show the same number, and say yes here.</li>
        </ol>
        <p>Good for {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}, and for one phone. Do not send it to anyone.</p>
        <div className="settings-actions">
          <Button onClick={() => void attempt(async () => { await request('clipboard.write', { text: link }); notify('Code copied. Paste it in Milo on your phone.'); })}>Copy as text</Button>
          <Button variant="ghost" onClick={close}><X size={15} aria-hidden="true" /> Hide</Button>
        </div>
      </div>
    </div>
  );
}
