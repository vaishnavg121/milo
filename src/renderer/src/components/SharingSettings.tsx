import { useState } from 'react';
import { useMilo } from '../state';
import { JoinShare, LeftAtGitHub, openShared, ShareAddress, SharedChat, ShareName, sizeWords, useShares } from './Sharing';
import { PageLinks } from './SharePage';
import { Button } from './ui';

/** Settings > Sharing. */
export function SharingSettings() {
  const { data } = useMilo();
  const [view, set] = useShares();
  const [open, setOpen] = useState('');
  if (!view) return null;
  const full = view.mine.reduce((n, m) => n + (m.way === 'cloud' ? m.size : 0), 0);
  return (
    <section className="control-group sharing-settings" id="sharing" tabIndex={-1}>
      <h2>Sharing chats</h2>
      <p className="group-description">Both ways start in the menu of a chat. Share makes a copy that anybody with the link reads in a browser. Collaborators have Milo too: they read along and answer. Everything is encrypted on your computer before it goes online.</p>
      <h3>Links</h3>
      <PageLinks />
      <h3>Join a chat of somebody else</h3>
      <div className="control-card share-card"><JoinShare view={view} set={set} joined={openShared} /></div>
      <h3>You</h3>
      <div className="control-card share-card"><div className="share-you">
        <ShareName key={`n${view.name}`} view={view} set={set} />
        <ShareAddress key={`a${view.address}`} view={view} set={set} />
      </div></div>
      <h3>Chats with collaborators</h3>
      <div className="control-card share-card">
        <LeftAtGitHub view={view} set={set} />
        {view.mine.map((m) => (
          <article key={m.box}>
            <header>
              <span><strong>{data.chats.find((c) => c.id === m.chatId)?.title || m.title}</strong><small>{m.people.length ? m.people.map((p) => p.name).join(', ') : 'Nobody reads it yet'} · {sizeWords(m.size)}</small></span>
              <Button aria-expanded={open === m.box || m.ending} onClick={() => setOpen(open === m.box ? '' : m.box)}>{open === m.box ? 'Close' : 'Manage'}</Button>
            </header>
            {(open === m.box || m.ending) && <SharedChat share={m} set={set} />}
          </article>
        ))}
        {!view.mine.length ? <p className="muted">You have no collaborators now.</p> : full > 0 && <p className="muted">{sizeWords(full)} in all at Cloudflare. The free plan holds 5 GB.</p>}
      </div>
    </section>
  );
}
