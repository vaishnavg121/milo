import { ArrowLeft } from 'lucide-react';
import { IconButton } from '../../src/renderer/src/components/ui';
import { SharedView } from '../../src/renderer/src/views/Shared';
import { ConnectButton } from './Away';
import { useComputerNews, usePlace } from './bridge';

/** A chat, folder or project that somebody shares, or the answers to one's own. Invitations and the end of it are on the computer. */
export function Shared({ box, back, open, connect }: { box: string; back: () => void; open: (chatId: string) => void; connect: () => void }) {
  const { host, link } = usePlace();
  useComputerNews();
  return (
    <div className="phone-page">
      <header className="phone-top">
        <IconButton label="Back" onClick={back}><ArrowLeft size={20} aria-hidden="true" /></IconButton>
        <h1>Shared</h1>
      </header>
      <main className="phone-scroll phone-shared">
        {!host ? <ConnectButton connect={connect} /> : link.at === 'ready' ? <SharedView box={box} left={back} open={open} /> : <p role="status">This appears here once your computer is connected.</p>}
      </main>
    </div>
  );
}
