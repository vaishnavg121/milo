import { ArrowLeft } from 'lucide-react';
import { useEffect } from 'react';
import { IconButton } from '../../src/renderer/src/components/ui';
import { SkillsPage } from '../../src/renderer/src/views/Skills';
import { ConnectButton } from './Away';
import { usePlace } from './bridge';

/** The skills on the computer: to read, and to switch on or off. Scripts, new skills and newer versions are decided there. */
export function Skills({ back, open, connect }: { back: () => void; open: (chatId: string) => void; connect: () => void }) {
  const { host, link } = usePlace();
  useEffect(() => {
    const go = (e: Event) => {
      const to = (e as CustomEvent<{ page: string; id: string }>).detail;
      if (to.page === 'chat') open(to.id);
    };
    window.addEventListener('milo:go', go);
    return () => window.removeEventListener('milo:go', go);
  });
  return (
    <div className="phone-page">
      <header className="phone-top">
        <IconButton label="Back" onClick={back}><ArrowLeft size={20} aria-hidden="true" /></IconButton>
        <h1>Skills</h1>
      </header>
      <main className="phone-scroll phone-skills">
        <p className="muted">Guides that make agents better at one kind of work. They are on your computer.</p>
        {!host ? <ConnectButton connect={connect} /> : link.at === 'ready' ? <SkillsPage /> : <p role="status">Your skills appear here once your computer is connected.</p>}
      </main>
    </div>
  );
}
