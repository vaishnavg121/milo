import { Check, Copy, MessagesSquare, UserPlus, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { GIT_ADDRESS, GIT_LOGIN, readShareLink, type MyShare, type ShareGroup, type SharePreview, type ShareWay, type ShareState, type ShareView } from '../../../shared/share';
import { fullDate, request, useMilo } from '../state';
import { GitHubSignIn, useGitHubAccount } from './GitHubSignIn';
import { Button, Dialog } from './ui';

export const openShared = (box: string) => window.dispatchEvent(new CustomEvent('milo:shared', { detail: { box } }));

/** What is shared now. It is read anew when something changed, so both sides see the digits at once. */
export function useShares() {
  const [view, setView] = useState<ShareView | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => void request('share.view', undefined).then((v) => live && setView(v)).catch(() => {});
    read();
    const off = window.milo.onPush?.((p) => p.type === 'share' && read());
    return () => {
      live = false;
      off?.();
    };
  }, []);
  return [view, setView] as const;
}
export const sizeWords = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
const STATE: Record<ShareState, string> = { ready: 'Connected', connecting: 'Connecting…', away: 'Not connected. Milo tries again by itself.', old: 'Your relay is from before sharing. Set it up once more in Settings, Sharing.', wrong: 'It does not work.' };
export const stateWords = (s: { state: ShareState; error: string }) => (s.state === 'ready' && !s.error ? STATE.ready : s.state === 'away' || s.state === 'connecting' || s.state === 'old' ? STATE[s.state] : s.error || STATE[s.state]);

/** The name that others see. Milo knows none, and Windows' name would tell more than the user wants. */
export function ShareName({ view, set, label = 'Your name, as the others see it' }: { view: ShareView; set: (v: ShareView) => void; label?: string }) {
  const { attempt } = useMilo();
  const [name, setName] = useState(view.name);
  return (
    <form className="share-name" onSubmit={(e) => { e.preventDefault(); void attempt(async () => set(await request('share.set', { name: name.trim() }))); }}>
      <label>{label}<input value={name} maxLength={40} required placeholder="Your first name" onChange={(e) => setName(e.target.value)} /></label>
      <Button disabled={!name.trim() || name.trim() === view.name}>{view.name && name.trim() === view.name ? 'Saved' : 'Save name'}</Button>
    </form>
  );
}
/** Where the online copy lies: the user's own Cloudflare. */
export function ShareAddress({ view, set }: { view: ShareView; set: (v: ShareView) => void }) {
  const { attempt } = useMilo();
  const [address, setAddress] = useState(view.address);
  return (
    <form className="share-name" onSubmit={(e) => { e.preventDefault(); void attempt(async () => set(await request('share.set', { address: address.trim() }))); }}>
      <label>Your Cloudflare address<input type="url" value={address} placeholder="https://milo-relay.example.workers.dev" onChange={(e) => setAddress(e.target.value)} /></label>
      <Button disabled={address.trim() === view.address}>{view.address && address.trim() === view.address ? 'Saved' : 'Save address'}</Button>
      <p className="muted">
        The online copy lies in your own free Cloudflare account. It is the same address that your phone uses, if you set one up for it. Without one:{' '}
        <button type="button" className="share-setup" onClick={() => void attempt(async () => { await request('phone.deploy', undefined); })}>set it up at Cloudflare</button>, then paste the address of the finished worker here.
      </p>
    </form>
  );
}

/** Who may come into the repository. GitHub invites accounts, so Milo needs the name of theirs. */
function GitHubName({ value, change }: { value: string; change: (v: string) => void }) {
  return <label>Their name at GitHub<input value={value} maxLength={39} autoComplete="off" spellCheck={false} placeholder="octocat" onChange={(e) => change(e.target.value.trim().replace(/^@/, ''))} /></label>;
}
/** Repositories that Milo could only empty. */
export function LeftAtGitHub({ view, set }: { view: ShareView; set: (v: ShareView) => void }) {
  const { attempt } = useMilo();
  return view.left.map((l) => (
    <div key={l.url} className="share-end" role="status">
      <p>“{l.title}” is not shared any more. Your sign-in may not delete repositories, so Milo emptied this one. Delete the rest yourself at GitHub: Settings, then “Delete this repository” at the bottom.</p>
      <Button onClick={() => void request('link.open', { url: `${l.url}/settings`, external: true })}>Open it at GitHub</Button>
      <Button onClick={() => void attempt(async () => set(await request('share.left', { url: l.url })))}>It is deleted</Button>
    </div>
  ));
}

function Invited({ share, set }: { share: MyShare; set: (v: ShareView) => void }) {
  const { attempt } = useMilo();
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState(false);
  const act = (work: () => Promise<ShareView>) => void attempt(async () => {
    setBusy(true);
    try {
      set(await work());
    } finally {
      setBusy(false);
    }
  });
  return share.invites.map((i) => i.guest ? (
    <article key={i.token} className="share-guest" role="group" aria-label={`Let ${i.guest.name} read this ${share.group || 'chat'}?`}>
      {i.guest.digits ? <>
        <h3>Let “{i.guest.name}” read this {share.group || 'chat'}?</h3>
        <p>Ask them for the number on their screen, for example on a call. Say yes only if it is the same:</p>
        <strong className="phone-check">{i.guest.digits.slice(0, 3)} {i.guest.digits.slice(3)}</strong>
        <div className="settings-actions">
          <Button variant="primary" disabled={busy} onClick={() => act(() => request('share.decide', { box: share.box, token: i.token, yes: true }))}><Check size={15} aria-hidden="true" /> Yes, add them</Button>
          <Button disabled={busy} onClick={() => act(() => request('share.decide', { box: share.box, token: i.token, yes: false }))}>No</Button>
        </div>
      </> : <p role="status">“{i.guest.name}” opened the invitation. The number appears in a moment.</p>}
    </article>
  ) : i.link && (
    <div key={i.token} className="share-link">
      <p>Send this invitation to {i.login ? `“${i.login}”, whom Milo also invited to the repository` : 'one person'}. It works once, until {fullDate(new Date(i.until).toISOString())}. They open it in their own Milo{i.login ? ', where they are signed in to GitHub' : ''}.</p>
      <div>
        <Button variant="primary" onClick={() => void attempt(async () => { await request('clipboard.write', { text: i.link! }); setCopied(i.token); setTimeout(() => setCopied(''), 2000); })}>
          {copied === i.token ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} {copied === i.token ? 'Copied' : 'Copy invitation'}
        </Button>
        <Button disabled={busy} onClick={() => act(() => request('share.uninvite', { box: share.box, token: i.token }))}>Take it back</Button>
      </div>
    </div>
  ));
}

/** Whether attached files go along. Off at first, because a file goes as it is: Milo blacks nothing out in it. */
export function WithFiles({ on, change, about, short, limits = 'Up to 100 MB each, as they are. Files with passwords or keys, and folders, stay here.' }: { on: boolean; change: (on: boolean) => void; about?: string; short?: boolean; limits?: string }) {
  return (
    <label className="share-files" title={short ? limits : undefined}>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => change(e.target.checked)} />
      <span><strong>Attached files go along too{about ? ` (${about})` : ''}</strong>{!short && <small>{limits}</small>}</span>
    </label>
  );
}

/** In a conversation that others see as an answer: that they do, and the way to end it. */
export function SharedAnswerNote({ chatId }: { chatId: string }) {
  const { attempt } = useMilo();
  const [view, set] = useShares();
  const b = view?.branches.find((x) => x.chatId === chatId);
  if (!b) return null;
  const room = (on: boolean) => void attempt(async () => set(await request('share.room', { box: b.box, chatId, on })));
  if (b.group) return (
    <div className="share-answer" role="note" aria-label={b.group.state === 'on' ? 'Others read this chat' : 'Share this chat too?'}>
      <Users size={15} aria-hidden="true" />
      {b.group.state === 'on' ? <>
        <p>This chat is in the shared {b.group.kind} “{b.title}”. The people you let in read along.</p>
        <Button onClick={() => room(false)}>Keep this chat out</Button>
      </> : <>
        <p>This chat came into the shared {b.group.kind} “{b.title}”. Only you see it so far.</p>
        {!window.milo.phone && <Button onClick={() => room(true)}>Share it too</Button>}
        <Button onClick={() => room(false)}>Keep it out</Button>
      </>}
    </div>
  );
  return (
    <div className="share-answer" role="note" aria-label="Others see this chat">
      <Users size={15} aria-hidden="true" />
      <p>{b.by ? `${b.by} and the others` : 'The people you let in'} see what you and your agents write here, as an answer under “{b.title}”.</p>
      <Button onClick={() => openShared(b.box)}>Show it there</Button>
      <Button onClick={() => void attempt(async () => set(await request('share.unbranch', { chatId })))}>Keep it to myself</Button>
      {!window.milo.phone && <WithFiles short on={b.files} change={(on) => void attempt(async () => set(await request('share.files', { chatId, on })))} />}
    </div>
  );
}

/** What lies in a shared folder or project, each with a tick. */
function Rooms({ list, change }: { list: { chatId: string; title: string; on: boolean; about?: string }[]; change: (chatId: string, on: boolean) => void }) {
  return (
    <ul className="share-rooms" aria-label="Chats in it">
      {list.map((c) => (
        <li key={c.chatId}><label><input type="checkbox" checked={c.on} onChange={(e) => change(c.chatId, e.target.checked)} /><span>{c.title}</span>{c.about && <small>{c.about}</small>}</label></li>
      ))}
    </ul>
  );
}

/** One shared chat: who reads it, who may come in, and the end of it. */
export function SharedChat({ share, set }: { share: MyShare; set: (v: ShareView) => void }) {
  const { attempt } = useMilo();
  const [ending, setEnding] = useState(false);
  const [leaving, setLeaving] = useState('');
  const [adding, setAdding] = useState<string | null>(null);
  const act = (work: () => Promise<ShareView>) => void attempt(async () => set(await work()));
  if (share.ending) return (
    <div className="share-end" role="status">
      <p>Sharing is off. The online copy of “{share.title}” is not deleted yet, because Milo cannot reach it. That happens by itself when the connection is back. If that address does not exist any more, take it off the list. Then delete {share.way === 'github' ? 'the repository at GitHub' : 'the worker in your Cloudflare account'} yourself, if it is still there.</p>
      <Button onClick={() => act(() => request('share.stop', { box: share.box, anyway: true }))}>Take off the list</Button>
    </div>
  );
  return (
    <div className="share-one">
      <p className="muted" role="status">{stateWords(share)}{share.state === 'ready' && !share.error && ` · ${share.waiting ? `${share.waiting} to send` : 'Everything is sent'}`} · {sizeWords(share.size)} {share.way === 'own' ? 'on this computer' : share.way === 'github' ? 'at GitHub' : 'online'}</p>
      <Invited share={share} set={set} />
      <WithFiles on={share.files} limits={share.way === 'github' ? GIT_FILES : undefined} change={(on) => act(() => request('share.files', { chatId: share.chatId, on }))} />
      {share.group && <details className="share-inside">
        <summary>{share.chats.filter((c) => c.on).length} of {share.chats.length} {share.chats.length === 1 ? 'chat' : 'chats'} go along</summary>
        <Rooms list={share.chats} change={(chatId, on) => act(() => request('share.room', { box: share.box, chatId, on }))} />
      </details>}
      {share.people.length > 0 && (
        <ul className="share-people" aria-label="People who can read it">
          {share.people.map((p) => (
            <li key={p.key}>
              <span><strong>{p.name}</strong><small>Reads along since {fullDate(p.at)}{p.login ? ` · ${p.login} at GitHub` : ''}</small></span>
              {leaving === p.key
                ? <Button variant="danger" onClick={() => { setLeaving(''); act(() => request('share.remove', { box: share.box, key: p.key })); }}>Remove now</Button>
                : <Button onClick={() => setLeaving(p.key)}>Remove</Button>}
              {leaving === p.key && <small role="status">{p.name} gets nothing new after that. What they already have stays with them.</small>}
            </li>
          ))}
        </ul>
      )}
      <div className="settings-actions">
        {share.answers > 0 && <Button onClick={() => openShared(share.box)}><MessagesSquare size={15} aria-hidden="true" /> {share.answers === 1 ? 'Read the answer' : `Read ${share.answers} answers`}</Button>}
        {!share.invites.some((i) => i.link) && <Button onClick={() => (share.way === 'github' ? setAdding('') : act(() => request('share.invite', { box: share.box })))}><UserPlus size={15} aria-hidden="true" /> Add someone</Button>}
        {!ending && <Button onClick={() => setEnding(true)}>Stop sharing</Button>}
      </div>
      {adding !== null && (
        <form className="share-name" onSubmit={(e) => { e.preventDefault(); void attempt(async () => { set(await request('share.invite', { box: share.box, login: adding })); setAdding(null); }); }}>
          <GitHubName value={adding} change={setAdding} />
          <Button variant="primary" disabled={!GIT_LOGIN.test(adding)}>Invite</Button>
          <Button type="button" onClick={() => setAdding(null)}>Cancel</Button>
        </form>
      )}
      {ending && (
        <div className="share-end" role="group" aria-label="Stop sharing?">
          <p>Milo deletes the whole {share.way === 'own' ? 'copy for the others' : share.way === 'github' ? 'repository. If your sign-in may not do that, he empties it and shows you where to delete the rest' : 'online copy'}. Your own {share.group ? 'chats stay as they are' : 'chat stays as it is'}. {share.people.length ? 'The others keep what they already received.' : ''}</p>
          <Button variant="danger" onClick={() => act(() => request('share.stop', { box: share.box }))}>Stop and delete</Button>
          <Button onClick={() => setEnding(false)}>Keep sharing</Button>
        </div>
      )}
    </div>
  );
}

const GIT_FILES = 'Up to 25 MB each, as they are. Files with passwords or keys, and folders, stay here. Switched off again, they stay in the history of the repository until you stop sharing.';
/** `group`: `chat` is a folder or a project, and everything in it is shared. */
export function ShareDialog({ chat, group, close }: { chat: { id: string; title: string }; group?: ShareGroup; close: () => void }) {
  const { attempt } = useMilo();
  const [view, set] = useShares();
  const [inside, setInside] = useState<SharePreview | null>(null);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState(false);
  const [way, setWay] = useState<ShareWay>('cloud');
  const [login, setLogin] = useState('');
  const github = useGitHubAccount();
  const [out, setOut] = useState<string[]>([]);
  useEffect(() => void request('share.preview', { chatId: chat.id, group }).then(setInside).catch((e: Error) => setWhy(e.message)), [chat.id]);
  const share = view?.mine.find((m) => m.chatId === chat.id);
  const all = (what: 'messages' | 'size' | 'files' | 'fileSize' | 'hidden') => (inside || []).reduce((n, c) => n + (out.includes(c.chatId) ? 0 : c[what]), 0);
  const about = inside && { messages: all('messages'), size: all('size'), files: all('files'), fileSize: all('fileSize'), hidden: all('hidden') };
  // "Read the answer" opens a page, which the dialog would cover.
  useEffect(() => {
    window.addEventListener('milo:shared', close);
    return () => window.removeEventListener('milo:shared', close);
  }, [close]);
  return (
    <Dialog title={share ? 'Collaborators' : 'Add collaborators'} close={close}>
      <div className="share-dialog">
        {why ? <p role="alert">{why}</p> : !view || !about ? <p role="status">Looking at the chat…</p> : share ? <SharedChat share={share} set={set} /> : <>
          {group ? <p>People you invite read the chats in “{chat.title}” in their own Milo, and new messages reach them when they are finished. <strong>A new chat that you start in this {group} is shared from its first message.</strong> A chat with messages that you move into it later stays with you until you say otherwise. They cannot write in your chats, only go on in chats of their own. Nobody reaches {way === 'own' ? 'anything else on your computer' : 'your computer'} or your accounts.</p>
          : <p>People you invite read “{chat.title}” in their own Milo, and new messages reach them when they are finished. They cannot write in it: if they want to go on from it, they do that in a chat of their own, which all of you can read. Nobody reaches {way === 'own' ? 'anything else on your computer' : 'your computer'} or your accounts.</p>}
          {group && (inside!.length ? <Rooms list={inside!.map((c) => ({ ...c, on: !out.includes(c.chatId), about: `${c.messages} ${c.messages === 1 ? 'message' : 'messages'}` }))} change={(id, on) => setOut(on ? out.filter((x) => x !== id) : [...out, id])} /> : <p>No chats are in it yet.</p>)}
          <dl className="share-about">
            <div><dt>Goes along</dt><dd>{about.messages} {about.messages === 1 ? 'message' : 'messages'} ({sizeWords(about.size)}), with the commands and the names of files that agents changed</dd></div>
            <div><dt>Stays here</dt><dd>{about.files && !files ? `${about.files} attached ${about.files === 1 ? 'file' : 'files'}, side` : 'Side'} chats, your memory and diary, accounts, keys, and where things lie on your computer</dd></div>
            <div><dt>Look first</dt><dd>Milo blacks out passwords and keys that he recognises{about.hidden ? `, here in ${about.hidden} ${about.hidden === 1 ? 'message' : 'messages'}` : ''}. He can miss some, so read {group ? 'the chats' : 'the chat'} before you share {group ? 'them' : 'it'}.</dd></div>
          </dl>
          <WithFiles on={files} limits={way === 'github' ? GIT_FILES : undefined} change={setFiles} about={about.files ? `${about.files}, ${sizeWords(about.fileSize)}` : ''} />
          {!view.name && <ShareName view={view} set={set} />}
          <fieldset className="share-ways">
            <legend>Where the copy for the others lies</legend>
            <label><input type="radio" name="share-way" checked={way === 'cloud'} onChange={() => setWay('cloud')} /><span><strong>In your Cloudflare</strong><small>They can read it at any time, from anywhere. It needs your free account there.</small></span></label>
            <label><input type="radio" name="share-way" checked={way === 'own'} onChange={() => setWay('own')} /><span><strong>Only on this computer</strong><small>For people in the same network, or in a private one such as Tailscale. New messages reach them while Milo runs here. Windows may ask whether Milo may be reached.</small></span></label>
            <label><input type="radio" name="share-way" checked={way === 'github'} onChange={() => setWay('github')} /><span><strong>In a private repository at GitHub</strong><small>They can read it at any time. Everybody needs a GitHub account. Milo makes one repository for this {group || 'chat'} and looks for news every few seconds, so it is a little slower. GitHub sees who takes part and when, never a word.</small></span></label>
          </fieldset>
          {view.name && way === 'cloud' && !view.address && <ShareAddress key={view.address} view={view} set={set} />}
          {view.name && way === 'github' && github && (github.signedIn ? <div className="share-name"><GitHubName value={login} change={setLogin} /></div> : <GitHubSignIn note={github.note} />)}
          <div className="dialog-actions">
            <Button type="button" onClick={close}>Cancel</Button>
            <Button variant="primary" disabled={busy || !view.name || (way === 'github' && (!github?.signedIn || !GIT_LOGIN.test(login))) || (way === 'cloud' && !view.address)} onClick={() => { setBusy(true); void attempt(async () => set(await request('share.start', { chatId: chat.id, files, way, ...(way === 'github' ? { login } : {}), ...(group ? { group, out } : {}) }))).finally(() => setBusy(false)); }}><Users size={15} aria-hidden="true" /> Share and invite</Button>
          </div>
        </>}
      </div>
    </Dialog>
  );
}

/** Opens an invitation of somebody else. */
export function JoinShare({ view, set, joined }: { view: ShareView; set: (v: ShareView) => void; joined: (box: string) => void }) {
  const { attempt } = useMilo();
  const [link, setLink] = useState('');
  const github = useGitHubAccount();
  const signIn = GIT_ADDRESS.test(readShareLink(link)?.address || '') && github && !github.signedIn;
  return (
    <div className="share-join">
      {!view.name && <ShareName view={view} set={set} />}
      <form className="share-name" onSubmit={(e) => { e.preventDefault(); void attempt(async () => { const { box } = await request('share.join', { link }); setLink(''); joined(box); }); }}>
        <label>Invitation<input value={link} placeholder="milo://share#…" autoComplete="off" onChange={(e) => setLink(e.target.value)} /></label>
        <Button variant="primary" disabled={!view.name || !link.trim() || Boolean(signIn)}>Open</Button>
      </form>
      {signIn && <GitHubSignIn note={github.note}><p>This chat lies in a private repository at GitHub. Sign in with the account that was invited.</p></GitHubSignIn>}
    </div>
  );
}
