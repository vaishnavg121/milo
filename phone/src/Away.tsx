import { CircleHelp, Laptop, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Dialog } from '../../src/renderer/src/components/ui';
import { reconnect, usePlace } from './bridge';
import { WHY } from './Connect';
import { useTrouble } from './network';
import { TroubleHelp } from './Trouble';

/** It often answers sooner. Nothing jumps then. */
const PATIENCE_MS = 2500;

/** One line while the computer does not answer. The app stays as it is, and the reasons are a tap away. */
export function Away({ scan }: { scan: () => void }) {
  const { host, link } = usePlace();
  const trouble = useTrouble();
  const [late, setLate] = useState(false);
  const [help, setHelp] = useState(false);
  const gone = Boolean(host) && link.at !== 'ready';
  useEffect(() => {
    if (!gone) return setLate(false), setHelp(false);
    const timer = setTimeout(() => setLate(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [gone]);
  if (!host || !gone || !(late || link.at === 'refused')) return null;
  const refused = link.at === 'refused' ? link.why : null;
  return (
    <div className="phone-away" role="status">
      <span>{refused ? WHY[refused] : `${host.name} is not connected`}</span>
      {refused ? (
        <Button onClick={() => location.reload()}><RefreshCw size={15} aria-hidden="true" /> Try again</Button>
      ) : (
        <Button onClick={() => setHelp(true)}><CircleHelp size={15} aria-hidden="true" /> Why?</Button>
      )}
      {help && !refused && (
        <Dialog title={`Looking for ${host.name}…`} close={() => setHelp(false)}>
          <div className="phone-trouble">
            <Button onClick={() => { setHelp(false); reconnect(); }}>Reconnect</Button>
            {host.relay && <p>{link.at === 'away' && !link.computer
              ? 'The relay answered, but the computer is away. Wake your computer and open Milo, then choose Settings > Phone > Reconnect there.'
              : 'Check that both devices have internet. On the computer, check the relay status in Settings > Phone. If its address changed, connect once on the same Wi-Fi.'}</p>}
          </div>
          {trouble ? (
            <TroubleHelp trouble={trouble} name={host.name} scan={() => (setHelp(false), scan())} />
          ) : (
            <div className="phone-trouble">
              <p>It has to be on, with Milo open{host.relay ? '' : ', and in the same network as this phone'}. Milo here connects by itself as soon as it answers.</p>
              <Button onClick={() => (setHelp(false), scan())}>Scan the code again</Button>
            </div>
          )}
        </Dialog>
      )}
    </div>
  );
}

/** Where a computer is needed and there is none yet. */
export function ConnectButton({ connect }: { connect: () => void }) {
  return <Button variant="primary" onClick={connect}><Laptop size={18} aria-hidden="true" /> Connect your computer</Button>;
}
