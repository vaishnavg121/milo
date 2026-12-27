import { Button } from '../../src/renderer/src/components/ui';
import { allowNetwork, type Trouble } from './network';

/** Why the computer does not answer, and what the user can do. */
export function TroubleHelp({ trouble, name, scan }: { trouble: Trouble; name: string; /** Only for a phone that has its computer already. */ scan?: () => void }) {
  const { why, vpn } = trouble;
  if (why === 'permission')
    return (
      <div className="phone-trouble">
        <p><strong>Android does not let Milo reach your Wi-Fi.</strong> Milo needs that to find {name}. If Android opens its settings, choose Permissions, then “Nearby devices”, and allow it.</p>
        <Button variant="primary" onClick={() => void allowNetwork()}>Allow</Button>
      </div>
    );
  if (why === 'mobile') return <div className="phone-trouble"><p><strong>This phone uses mobile data.</strong> Connect it to the same Wi-Fi as {name}.</p></div>;
  if (why === 'closed') return <div className="phone-trouble"><p><strong>{name} is there, but Milo is not answering.</strong> Open Milo on it, and turn on phone access in Settings &gt; Phone.</p></div>;
  if (why === 'open') return <div className="phone-trouble"><p><strong>{name} answers, but the connection does not hold.</strong> Restart Milo on both. If that does not help, add this phone again with a new code.</p></div>;
  return (
    <div className="phone-trouble">
      <p><strong>{name} does not answer on this network.</strong> One of these is usually the reason:</p>
      <ul>
        <li>The computer is asleep, or on another Wi-Fi than this phone.</li>
        <li>Windows keeps other devices out. Milo on the computer says so in Settings &gt; Phone, and what to do.</li>
        <li>College, office and guest networks often keep devices apart. There you need a relay, or this phone’s hotspot.</li>
        {vpn && <li>A VPN is on, on this phone. Turn it off for a moment.</li>}
      </ul>
      {scan && (
        <>
          <p>Did one of them change the network? Milo finds it by itself on most networks. If not, show the code in Settings &gt; Phone on the computer.</p>
          <Button onClick={scan}>Scan the code again</Button>
        </>
      )}
    </div>
  );
}
