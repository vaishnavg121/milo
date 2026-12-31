import { useState } from 'react';
import { useMilo } from '../state';
import { JoinShare, ShareAddress, SharedChat, ShareName, sizeWords, useShares } from './Sharing';
import { Button } from './ui';

export const openShared = (box: string) => window.dispatchEvent(new CustomEvent('milo:shared', { detail: { box } }));

/** Settings > Sharing. */
export function SharingSettings() {
  const { data } = useMilo();
  const [view, set] = useShares();
  const [open, setOpen] = useState('');
  if (!view) return null;
  const full = view.mine.reduce((n, m) => n + m.size, 0);
  return (
    <section className="control-group sharing-settings" id="sharing" tabIndex={-1}>
      <h2>Sharing chats</h2>
      <p className="group-description">Let somebody with Milo read one of your chats. Start it in the chat’s menu, with Share. Everything is encrypted on your computer before it goes online.</p>
      <h3>Read a chat of somebody else</h3>
      <div className="control-card share-card"><JoinShare view={view} set={set} joined={openShared} /></div>
      <h3>You</h3>
      <div className="control-card share-card"><div className="share-you">
        <ShareName key={`n${view.name}`} view={view} set={set} />
        <ShareAddress key={`a${view.address}`} view={view} set={set} />
      </div></div>
      <h3>What you share</h3>
      <div className="control-card share-card">
        {view.mine.map((m) => (
          <article key={m.box}>
            <header>
              <span><strong>{data.chats.find((c) => c.id === m.chatId)?.title || m.title}</strong><small>{m.people.length ? m.people.map((p) => p.name).join(', ') : 'Nobody reads it yet'} · {sizeWords(m.size)}</small></span>
              <Button aria-expanded={open === m.box || m.ending} onClick={() => setOpen(open === m.box ? '' : m.box)}>{open === m.box ? 'Close' : 'Manage'}</Button>
            </header>
            {(open === m.box || m.ending) && <SharedChat share={m} set={set} />}
          </article>
        ))}
        {!view.mine.length ? <p className="muted">You share nothing now.</p> : <p className="muted">{sizeWords(full)} in all. Cloudflare’s free plan holds 5 GB.</p>}
      </div>
    </section>
  );
}
