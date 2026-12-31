import { Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { SharedMessage, TheirShare } from '../../../shared/share';
import { Markdown } from '../components/Markdown';
import { stateWords } from '../components/Sharing';
import { Button } from '../components/ui';
import { fullDate, request, useMilo } from '../state';

/** A chat of somebody else, to read. */
export function SharedView({ box, left }: { box: string; left: () => void }) {
  const { attempt } = useMilo();
  const [now, setNow] = useState<{ share: TheirShare; messages: SharedMessage[] } | null>(null);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    let live = true;
    const read = () => void request('share.read', { box }).then((v) => live && setNow(v)).catch(() => live && left());
    read();
    const off = window.milo.onPush?.((p) => p.type === 'share' && read());
    return () => {
      live = false;
      off?.();
    };
  }, [box]);
  if (!now) return null;
  const { share, messages } = now;
  const waits = share.phase === 'asking';
  return (
    <div className="page shared-page">
      <header className="shared-top">
        <div>
          <h1>{share.title}</h1>
          <p className="muted"><Users size={15} aria-hidden="true" /><span>{share.by} shares this chat with you. {share.phase === 'reading' ? 'You read along. Only they can write in it.' : ''}</span></p>
        </div>
        {!leaving && <Button onClick={() => setLeaving(true)}>Remove from my list</Button>}
      </header>
      {leaving && (
        <div className="share-end" role="group" aria-label="Remove this chat?">
          <p>Your copy is deleted from this computer.{share.phase === 'reading' ? ` To read it again you need a new invitation of ${share.by}.` : ''}</p>
          <Button variant="danger" onClick={() => void attempt(async () => { await request('share.leave', { box }); left(); })}>Remove</Button>
          <Button onClick={() => setLeaving(false)}>Keep it</Button>
        </div>
      )}
      {waits ? (
        <article className="share-guest">
          {share.digits ? <>
            <h2>Tell {share.by} this number</h2>
            <strong className="phone-check">{share.digits.slice(0, 3)} {share.digits.slice(3)}</strong>
            <p>For example on a call. If their Milo shows the same one, they let you in. A different number means that somebody stands in between.</p>
          </> : <p role="status">{share.state === 'ready' ? `Waiting for ${share.by}. Their Milo has to be open.` : stateWords(share)}</p>}
        </article>
      ) : (share.phase !== 'reading' || share.state !== 'ready' || share.error) && <p className="shared-note" role="status">{share.error || stateWords(share)}{(share.phase === 'ended' || share.phase === 'removed') && messages.length ? ' What you received stays here.' : ''}</p>}
      {messages.length > 0 && <p className="shared-note">This is somebody else’s text. Be careful with links and commands in it.</p>}
      <div className="shared-messages">
        {messages.map((m) => (
          <article key={m.id} className={`message ${m.role === 'assistant' ? 'agent-message' : 'own-message'}`}>
            <div className="message-body">
              <div className="message-meta"><strong>{m.role === 'user' ? share.by : m.by || 'Agent'}</strong><time title={fullDate(m.at)}>{fullDate(m.at)}</time></div>
              {m.did && (
                <details className="shared-did">
                  <summary>{[m.did.commands.length && `${m.did.commands.length} ${m.did.commands.length === 1 ? 'command' : 'commands'}`, m.did.files.length && `${m.did.files.length} changed ${m.did.files.length === 1 ? 'file' : 'files'}`].filter(Boolean).join(', ')}</summary>
                  <ul>{[...m.did.commands, ...m.did.files].map((x, i) => <li key={i}><code>{x}</code></li>)}</ul>
                </details>
              )}
              {m.text.trim() && <Markdown content={m.text} />}
              {m.kept ? <small className="muted">{m.kept} attached {m.kept === 1 ? 'file' : 'files'} stayed with {share.by}.</small> : null}
            </div>
          </article>
        ))}
        {share.phase === 'reading' && !messages.length && <p role="status">The messages arrive in a moment.</p>}
      </div>
    </div>
  );
}
