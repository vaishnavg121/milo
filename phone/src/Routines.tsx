import { ArrowLeft } from 'lucide-react';
import { useEffect } from 'react';
import { IconButton } from '../../src/renderer/src/components/ui';
import { RoutinesPage } from '../../src/renderer/src/views/Routines';
import { ConnectButton } from './Away';
import { tell, usePlace, useWatch } from './bridge';
import type { Page } from './pages';

/** The routines on the computer: planned, answered, tried and read here. Folders are chosen there. */
export function Routines({ id, back, go, open, connect }: { id?: string; back: () => void; go: (page: Page) => void; open: (chatId: string) => void; connect: () => void }) {
  const { host, link } = usePlace();
  const ready = link.at === 'ready';
  useEffect(() => {
    const to = (e: Event) => {
      const { page, id: chat } = (e as CustomEvent<{ page: string; id: string }>).detail;
      if (page === 'chat') open(chat);
    };
    window.addEventListener('milo:go', to);
    return () => window.removeEventListener('milo:go', to);
  });
  // The computer's window hears of changes at once. Here they come with the connection, and the page reads again.
  const { value } = useWatch('routines.view' as never, undefined as never) as { value: unknown };
  useEffect(() => void (value && tell({ type: 'routines' })), [value]);
  return (
    <div className="phone-page">
      <header className="phone-top">
        <IconButton label="Back" onClick={back}><ArrowLeft size={20} aria-hidden="true" /></IconButton>
        <h1>Routines</h1>
      </header>
      <main className="phone-scroll phone-skills phone-routines" key={id || ''}>
        {!id && <p className="muted">Work that Milo does again and again at the times you choose, on your computer.</p>}
        {!host ? <ConnectButton connect={connect} /> : ready ? <RoutinesPage at={id} to={(next) => (next ? go({ page: 'routines', id: next }) : back())} /> : <p role="status">Your routines appear here once your computer is connected.</p>}
      </main>
    </div>
  );
}
