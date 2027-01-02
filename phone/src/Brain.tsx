import { ArrowLeft } from 'lucide-react';
import { DayNight } from '../../src/renderer/src/components/DayNight';
import { IconButton } from '../../src/renderer/src/components/ui';
import { BrainPage } from '../../src/renderer/src/views/Brain';
import { ConnectButton } from './Away';
import { usePlace } from './bridge';

/** The second brain: the notes lie on the computer, the picture is drawn here. */
export function Brain({ back, connect }: { back: () => void; connect: () => void }) {
  const { host, link } = usePlace();
  return (
    <div className="phone-page">
      <header className="phone-top">
        <IconButton label="Back" onClick={back}><ArrowLeft size={20} aria-hidden="true" /></IconButton>
        <h1>Second brain</h1>
        <DayNight />
      </header>
      <main className="phone-brain">
        {host && link.at === 'ready' ? <BrainPage /> : <div className="phone-scroll">{host ? <p role="status">Your second brain appears here once your computer is connected.</p> : <ConnectButton connect={connect} />}</div>}
      </main>
    </div>
  );
}
