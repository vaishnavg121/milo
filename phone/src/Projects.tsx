import { Pause, Play } from 'lucide-react';
import { useState } from 'react';
import { ChatKindIcon } from '../../src/renderer/src/components/ChatKind';
import { Button } from '../../src/renderer/src/components/ui';
import { Milo } from '../../src/renderer/src/mascot/Milo';
import { request, useMilo } from '../../src/renderer/src/state';
import { ConnectButton } from './Away';
import { MenuButton } from './Bar';
import { usePlace, useWatch } from './bridge';
import { unsent, WorkCard } from './Start';

/** Milo mode: what runs, with its most needed control, and everything he built before. */
export function Projects({ menu, open, connect }: { menu: () => void; open: (id: string) => void; connect: () => void }) {
  const { data, attempt, refresh } = useMilo();
  const { host, link } = usePlace();
  const { value } = useWatch('phone.working', undefined);
  const [busy, setBusy] = useState(false);
  const ready = link.at === 'ready';
  const running = (value || []).filter((w) => w.runtime === 'milo');
  const earlier = data.chats.filter((c) => c.kind === 'milo' && !running.some((w) => w.chatId === c.id)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const act = (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    void attempt(work).finally(() => setBusy(false));
  };
  const begin = () =>
    act(async () => {
      const id = await unsent('milo.project', true, data.chats);
      // It may have been the empty conversation of the first page.
      if (localStorage.getItem('milo.start') === id) localStorage.removeItem('milo.start');
      await request('chat.mode', { id, mode: 'work' });
      await request('auto.open', { chatId: id, open: true });
      await refresh();
      open(id);
    });
  return (
    <div className="phone-page">
      <header className="phone-top">
        <MenuButton open={menu} />
        <h1>Milo mode</h1>
      </header>
      <main className="phone-scroll phone-list">
        <section className="phone-hello">
          <Milo size={6} move={running.some((r) => r.state === 'asks') ? 'ask' : running.some((r) => r.state === 'working') ? 'build' : 'idle'} />
          <h2>What shall we build?</h2>
          <p>Describe a project. Milo plans it, and his agents build and test it on your computer.</p>
          {!host ? <ConnectButton connect={connect} /> : <Button variant="primary" disabled={!ready || busy} onClick={begin}><ChatKindIcon kind="milo" size={18} /> Start a project</Button>}
        </section>
        {running.length > 0 && (
          <section className="phone-working" aria-label="Running projects">
            <h2 className="sidebar-label">Right now</h2>
            {running.map((w) => (
              <div className="phone-run" key={w.chatId}>
                <WorkCard work={w} open={open} />
                {(w.state === 'working' || w.state === 'waiting') && <Button disabled={!ready || busy} aria-label={`Pause ${w.title}`} onClick={() => act(async () => void (await request('auto.pause', { chatId: w.chatId })))}><Pause size={16} aria-hidden="true" /> Pause</Button>}
                {w.state === 'paused' && <Button disabled={!ready || busy} aria-label={`Continue ${w.title}`} onClick={() => act(async () => void (await request('auto.resume', { chatId: w.chatId })))}><Play size={16} aria-hidden="true" /> Continue</Button>}
              </div>
            ))}
          </section>
        )}
        <section className="phone-chats sidebar" aria-label="Earlier projects">
          {earlier.length > 0 && <h2 className="sidebar-label">Earlier projects</h2>}
          {earlier.map((c) => (
            <button key={c.id} type="button" className="recent-item" onClick={() => open(c.id)}><ChatKindIcon kind="milo" size={17} /><span>{c.title}</span></button>
          ))}
        </section>
      </main>
    </div>
  );
}
