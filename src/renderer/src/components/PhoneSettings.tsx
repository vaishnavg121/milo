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
  const [retried, setRetried] = useState(false);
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
        {view.on && <SettingsRow title="Phones may change settings" description="Settings, sign-ins, keys, plugins and skills of this computer, from a phone you added. The phone asks for your fingerprint or PIN first.">
          <input type="checkbox" role="switch" aria-label="Phones may change settings" checked={view.manages} disabled={busy} onChange={(e) => void act(() => request('phone.configure', { manages: e.target.checked }))} />
        </SettingsRow>}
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
          <div className="control-card">
            <SettingsRow title="1. Pair on Wi-Fi" description={view.phones.length
              ? 'Check your phone below. If you changed routers, reconnect on both devices.'
              : 'Connect both devices to the same Wi-Fi. Scan the code in Milo on your phone, compare the six digits and confirm here only when they match.'}>
              <Button disabled={busy || Boolean(view.asking.length)} onClick={() => void act(async () => {
                const next = await request('phone.configure', { reconnect: true });
                setRetried(true);
                return next;
              })}>Reconnect</Button>
            </SettingsRow>
            {retried && <p className="phone-note" role="status">{view.phones.some((p) => p.connected)
              ? 'A paired phone answered. Check its connection below.'
              : 'Looking again. Keep the phone app open. If nothing appears, open Settings on your phone and tap Reconnect there.'}</p>}
          </div>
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
              <SettingsRow key={p.id} title={p.name} description={p.mobileChecked ? 'Connected now. Mobile data test passed.' : p.connected ? `Connected now, ${p.connected === 'near' ? 'over your own network' : 'over the internet'}` : `Last seen ${fullDate(p.seenAt)}`}>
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
            <Relay view={view} busy={busy} save={(relay) => void act(() => request('phone.configure', { relay }))} />
          </div>
          <p className="group-description">Your phone can chat with your agents, answer their questions, approve what they ask, and start and steer projects. New folders, the terminal and the editor stay on this computer.</p>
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

function Relay({ view, busy, save }: { view: PhoneView; busy: boolean; save: (url: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const { relay, phones } = view;
  const { attempt } = useMilo();
  const ok = phones.find((p) => p.mobileChecked);
  const internet = phones.some((p) => p.connected === 'relay');
  const address = text ?? relay.url.replace(/^ws/, 'http');
  const check = (e: React.FormEvent) => {
    e.preventDefault();
    const value = address.trim();
    try {
      if (!/^(?:https|wss):\/\//i.test(value)) throw Error();
      const url = new URL(value);
      if (!['https:', 'wss:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== '/')
        throw Error();
      if (url.hostname === 'dash.cloudflare.com' || url.hostname === 'deploy.workers.cloudflare.com' || url.hostname === 'github.com')
        throw Error();
      save(value);
      setText(null);
      setProblem('');
    } catch {
      setProblem('Paste the HTTPS address of the deployed worker, ending in .workers.dev or your custom domain. Leave off paths, codes and account details.');
    }
  };
  return (
    <section className="phone-guide" aria-label="Internet setup">
      <h3>2. Set up your relay</h3>
      <p>The relay carries encrypted messages between networks. It needs no pairing code. Check the address before saving it.</p>
      {!phones.length && <p>Pair your phone above first. You can use Milo on the same Wi-Fi without a relay.</p>}
      {(phones.length > 0 || relay.url) && <>
        <details open={!relay.url}>
          <summary>Create a relay with Cloudflare</summary>
          <ol>
            <li>Open Cloudflare below. Sign in there and connect GitHub when asked. Review the proposed copy of Milo’s relay in your GitHub account.</li>
            <li>Choose Create and deploy. Wait for Cloudflare to finish, then open the worker and copy its HTTPS address.</li>
          </ol>
          <Button onClick={() => void attempt(async () => {
            await request('phone.deploy', undefined);
          })}>Open Cloudflare setup</Button>
        </details>
        <form className="phone-relay" onSubmit={check} noValidate>
          <input type="url" aria-label="Relay address" placeholder="https://milo-relay.example.workers.dev" value={address} onChange={(e) => { setText(e.target.value); setProblem(''); }} />
          <Button disabled={busy || !address.trim() || text === null}>Save and check</Button>
          {relay.url && <Button disabled={busy} onClick={() => { setText(null); save(''); }}>Remove relay</Button>}
        </form>
        {problem && <p role="alert" className="inline-error">{problem}</p>}
        <p role="status">{relay.state === 'ready' ? 'Milo connected to the relay. Keep the phone open until its Settings show the same address.'
          : relay.state === 'connecting' ? 'Checking the relay address…'
          : relay.state === 'away' ? relayProblem(relay.error)
          : 'Already have a relay? Paste its address here.'}</p>
      </>}
      {relay.state === 'ready' && (
        <>
          <h3>3. Try mobile data</h3>
          <p>{ok ? `Mobile data test passed for ${ok.name} on this connection.` :
            internet ? 'Connected through the relay. On your phone, turn off Wi-Fi and tap Test mobile data in Settings.' :
            'In phone Settings, check the relay address before leaving Wi-Fi. Turn off Wi-Fi on the phone, keep the computer awake with Milo running, then tap Test mobile data. Turn Wi-Fi back on afterwards.'}</p>
          {!ok && <p>If the address is missing there, open Milo on the phone while both are on the same Wi-Fi. Scan a fresh code if the computer address also changed.</p>}
        </>
      )}
    </section>
  );
}

function relayProblem(error: string) {
  if (/4409|another milo/i.test(error)) return 'Another copy of Milo is using this connection. Close the duplicate on your computer and reconnect.';
  if (/ENOTFOUND|EAI_AGAIN/i.test(error)) return 'The relay name could not be found. Check your internet and copy the worker address again.';
  if (/certificate|cert_|ssl|tls/i.test(error)) return 'The secure connection failed. Check the address and the date on your computer.';
  if (/unexpected server|40[134]|5\d\d/i.test(error)) return 'The site did not accept Milo. Check that the relay was deployed and use the worker address, not its dashboard.';
  return 'No answer from the relay. Check the internet on this computer and that the worker is running. Milo will keep trying.';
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
