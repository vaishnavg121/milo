import { ArrowLeft, Download, MessagesSquare, Users } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import type { Operations } from '../../../shared/contracts';
import { LARGEST_SHOWN, type SharedBranch, type SharedFile, type SharedMessage } from '../../../shared/share';
import { Markdown } from '../components/Markdown';
import { sizeWords, stateWords } from '../components/Sharing';
import { Button } from '../components/ui';
import { fullDate, request, useMilo } from '../state';

/** A file that came with a message. A picture is fetched and shown, everything else only when somebody saves it. */
function FileOf({ box, place, file }: { box: string; place: string; file: SharedFile }) {
  const { attempt } = useMilo();
  const [url, setUrl] = useState('');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const picture = Boolean(file.mime) && file.size <= LARGEST_SHOWN;
  useEffect(() => {
    let live = true;
    if (picture) void request('share.picture', { box, place, file: file.id }).then((v) => live && setUrl(v.url)).catch((e: Error) => live && setWhy(e.message));
    return () => void (live = false);
  }, [box, place, file.hash]);
  return (
    <figure className="shared-file">
      {url && <img src={url} alt={file.name} />}
      <figcaption>
        <span title={file.name}>{file.name}</span>
        <small className="muted">{why || sizeWords(file.size)}</small>
        {!window.milo.phone && <Button variant="ghost" disabled={busy} onClick={() => { setBusy(true); void attempt(async () => { await request('share.save', { box, place, file: file.id }); }).finally(() => setBusy(false)); }}><Download size={14} aria-hidden="true" /> {busy ? 'Saving…' : 'Save'}</Button>}
      </figcaption>
    </figure>
  );
}

/** A shared chat with the answers of everybody: a chat of somebody else, or one of the user's own. */
export function SharedView({ box, left, open }: { box: string; left: () => void; open: (chatId: string) => void }) {
  const { attempt, refresh } = useMilo();
  const [now, setNow] = useState<Operations['share.read']['output'] | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [room, setRoom] = useState('');
  const [busy, setBusy] = useState(false);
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
  const { share, messages, branches } = now;
  const rooms = branches.filter((b) => b.room);
  const inside = rooms.find((b) => b.ref === room);
  const thing = share.group || 'chat';
  const waits = share.phase === 'asking';
  const places = new Set([...messages.map((m) => m.id), ...branches.flatMap((b) => b.messages.map((m) => `${b.ref}.${m.id}`))]);
  // What an answer goes on from can be gone. Then the answer stands at the end.
  const loose = branches.filter((b) => !b.room && (!b.after || !places.has(b.after)));
  /** Answers under one place, and under the answers there. */
  const under = (b: SharedBranch): number => branches.filter((x) => !x.room && x.after?.startsWith(`${b.ref}.`)).reduce((n, x) => n + 1 + under(x), 0);
  const go = (back: boolean) => {
    setBusy(true);
    void attempt(async () => {
      const { chatId } = await request('share.branch', { box, after: from, back });
      await refresh();
      open(chatId);
    }).finally(() => setBusy(false));
  };
  const show = (list: SharedMessage[], ref: string, writer: string) => list.map((m, i) => {
    const place = ref + m.id;
    return (
      <Fragment key={place}>
        <article className={`message ${m.role === 'assistant' ? 'agent-message' : 'own-message'}`}>
          <div className="message-body">
            <div className="message-meta"><strong>{m.role === 'user' ? writer : m.by || 'Agent'}</strong><time title={fullDate(m.at)}>{fullDate(m.at)}</time></div>
            {m.did && (
              <details className="shared-did">
                <summary>{[m.did.commands.length && `${m.did.commands.length} ${m.did.commands.length === 1 ? 'command' : 'commands'}`, m.did.files.length && `${m.did.files.length} changed ${m.did.files.length === 1 ? 'file' : 'files'}`].filter(Boolean).join(', ')}</summary>
                <ul>{[...m.did.commands, ...m.did.files].map((x, i) => <li key={i}><code>{x}</code></li>)}</ul>
              </details>
            )}
            {m.files?.length ? <div className="shared-files">{m.files.map((f) => <FileOf key={f.id} box={box} place={place} file={f} />)}</div> : null}
            {m.text.trim() && <Markdown content={m.text} />}
            {m.kept ? <small className="muted">{m.kept} attached {m.kept === 1 ? 'file' : 'files'} stayed with {writer}.</small> : null}
            {from !== place && (m.role === 'assistant' || i === list.length - 1) && <Button variant="ghost" className="shared-go" onClick={() => setFrom(place)}><MessagesSquare size={14} aria-hidden="true" /> Go on from here</Button>}
          </div>
        </article>
        {from === place && (
          <div className="share-end shared-choice" role="group" aria-label="Go on from here">
            <p>Milo starts a chat of your own. Everything up to here goes along as a document, and you go on with your own agents and accounts.{share.canAnswer ? ' Should the others read what you write there?' : ' The others do not see it.'}</p>
            {share.canAnswer && <Button variant="primary" disabled={busy} onClick={() => go(true)}>The others read it too</Button>}
            <Button disabled={busy} onClick={() => go(false)}>Only for me</Button>
            <Button disabled={busy} onClick={() => setFrom(null)}>Cancel</Button>
          </div>
        )}
        {branches.filter((b) => b.after === place).map(answer)}
      </Fragment>
    );
  });
  const answer = (b: SharedBranch) => (
    <details key={b.ref} className="shared-answer" open>
      <summary><strong>{b.chatId ? 'You' : b.by}</strong> went on from here <span className="muted">· {b.messages.length} {b.messages.length === 1 ? 'message' : 'messages'}</span></summary>
      {b.chatId && <Button onClick={() => open(b.chatId!)}>Open your chat</Button>}
      {show(b.messages, `${b.ref}.`, b.by)}
    </details>
  );
  return (
    <div className="page shared-page">
      <header className="shared-top">
        <div>
          {inside && <Button variant="ghost" className="shared-back" onClick={() => { setRoom(''); setFrom(null); }}><ArrowLeft size={15} aria-hidden="true" /> {share.title}</Button>}
          <h1>{inside ? inside.title : share.title}</h1>
          <p className="muted"><Users size={15} aria-hidden="true" /><span>{share.own ? `Your ${thing}, with the answers of the people you let in.` : `${share.by} shares this ${thing} with you. ${share.phase === 'reading' ? 'You read along. To write, go on in a chat of your own.' : ''}`}</span></p>
        </div>
        {!leaving && !share.own && !inside && !window.milo.phone && <Button onClick={() => setLeaving(true)}>Remove from my list</Button>}
      </header>
      {leaving && (
        <div className="share-end" role="group" aria-label={`Remove this ${thing}?`}>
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
      ) : (share.phase !== 'reading' || share.state !== 'ready' || share.error) && <p className="shared-note" role="status">{share.phase === 'reading' && share.way === 'own' && share.state !== 'ready' ? `${share.by}’s computer does not answer. Milo has to run there, and both of you have to be in the same network.` : share.error || stateWords(share)}{(share.phase === 'ended' || share.phase === 'removed') && messages.length + rooms.length ? ' What you received stays here.' : ''}</p>}
      {(share.own ? branches.some((b) => !b.chatId) : messages.length + rooms.length > 0) && <p className="shared-note">{share.own ? 'The answers are other people’s text.' : 'This is somebody else’s text.'} Be careful with links and commands in it.</p>}
      <div className="shared-messages">
        {inside ? <>
          {inside.chatId && <Button className="shared-own" onClick={() => open(inside.chatId!)}>Open your chat</Button>}
          {show(inside.messages, `${inside.ref}.`, inside.by)}
        </> : <>
          {show(messages, '', share.by)}
          {rooms.length > 0 && <ul className="shared-rooms" aria-label={`Chats in this ${thing}`}>
            {rooms.map((b) => {
              const answers = under(b);
              return <li key={b.ref}><button type="button" onClick={() => setRoom(b.ref)}><MessagesSquare size={17} aria-hidden="true" /><span><strong>{b.title}</strong><small>{b.messages.length} {b.messages.length === 1 ? 'message' : 'messages'}{answers ? `, ${answers} ${answers === 1 ? 'answer' : 'answers'}` : ''}</small></span></button></li>;
            })}
          </ul>}
          {loose.map(answer)}
        </>}
        {share.group && share.phase === 'reading' && !rooms.length && <p role="status">{share.own ? 'None of its chats is shared yet.' : 'No chat in it has messages yet, or they arrive in a moment.'}</p>}
        {!share.group && share.phase === 'reading' && !messages.length && <p role="status">The messages arrive in a moment.</p>}
      </div>
    </div>
  );
}
