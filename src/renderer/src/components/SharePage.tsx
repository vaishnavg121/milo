import { Check, Copy, Eye, FileDown, Link2, RefreshCw, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PagesView, PublicPage } from '../../../shared/page';
import type { SharePreview } from '../../../shared/share';
import { fullDate, request, useMilo } from '../state';
import { ShareAddress, sizeWords, useShares, WithFiles } from './Sharing';
import { Button, Dialog } from './ui';

/** The links that are on now. */
export function usePages() {
  const [view, setView] = useState<PagesView | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => void request('page.view', undefined).then((v) => live && setView(v)).catch(() => {});
    read();
    const off = window.milo.onPush?.((p) => p.type === 'share' && read());
    return () => {
      live = false;
      off?.();
    };
  }, []);
  return [view, setView] as const;
}
const many = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** One link: copy it, bring it up to date, turn it off. */
export function PageLink({ page, set }: { page: PublicPage; set: (v: PagesView) => void }) {
  const { attempt } = useMilo();
  const [copied, setCopied] = useState(false);
  const [ending, setEnding] = useState(false);
  const [busy, setBusy] = useState(false);
  const act = (work: () => Promise<PagesView>) => void attempt(async () => {
    setBusy(true);
    try {
      set(await work());
    } finally {
      setBusy(false);
    }
  });
  if (page.ending) return (
    <div className="share-end" role="status">
      <p>The link is off, but the online copy of “{page.title}” is not deleted yet, because Milo cannot reach it. Milo tries again by itself. If that address does not exist any more, take it off the list.</p>
      <Button onClick={() => act(() => request('page.stop', { page: page.page, anyway: true }))}>Take off the list</Button>
    </div>
  );
  const copy = () => void attempt(async () => {
    await request('clipboard.write', { text: page.link });
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  });
  return (
    <div className="share-one page-link">
      <div className="page-address">
        <input readOnly value={page.link} aria-label="Link" onFocus={(e) => e.target.select()} />
        <Button variant="primary" onClick={copy}>{copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} {copied ? 'Copied' : 'Copy link'}</Button>
      </div>
      <p>Anybody with this link can read the chat in a browser, and nobody can change it.</p>
      <p className="muted" role="status">It shows {many(page.messages, 'message')} from {fullDate(page.at)} ({sizeWords(page.size)}).{page.newer ? ` ${many(page.newer, 'newer message')} ${page.newer === 1 ? 'is' : 'are'} not in it.` : ''}</p>
      <div className="settings-actions">
        <Button disabled={busy} onClick={() => act(() => request('page.update', { page: page.page }))}><RefreshCw size={15} aria-hidden="true" /> {busy ? 'One moment…' : 'Bring it up to date'}</Button>
        {!ending && <Button disabled={busy} onClick={() => setEnding(true)}>Turn the link off</Button>}
      </div>
      {ending && (
        <div className="share-end" role="group" aria-label="Turn the link off?">
          <p>Milo deletes the online copy, and the link stops working for everybody. Your own chat stays as it is.</p>
          <Button variant="danger" disabled={busy} onClick={() => act(() => request('page.stop', { page: page.page }))}>Turn off and delete</Button>
          <Button onClick={() => setEnding(false)}>Keep it</Button>
        </div>
      )}
    </div>
  );
}

/** Share: anybody reads a copy of the chat in a browser, over a link or from a file. */
export function SharePageDialog({ chat, close, collaborators }: { chat: { id: string; title: string }; close: () => void; /** Opens the other way: people with Milo who read along and answer. */ collaborators?: () => void }) {
  const { attempt, notify } = useMilo();
  const [view, set] = usePages();
  const [shares, setShares] = useShares();
  const [about, setAbout] = useState<SharePreview[number] | null>(null);
  const [why, setWhy] = useState('');
  const [files, setFiles] = useState(false);
  const [busy, setBusy] = useState('');
  const [setup, setSetup] = useState(false);
  useEffect(() => void request('share.preview', { chatId: chat.id }).then((p) => setAbout(p[0] || null)).catch((e: Error) => setWhy(e.message)), [chat.id]);
  const page = view?.pages.find((p) => p.chatId === chat.id && !p.ending);
  const act = (name: string, work: () => Promise<unknown>) => void attempt(async () => {
    setBusy(name);
    try {
      await work();
    } finally {
      setBusy('');
    }
  });
  const address = shares?.address || view?.address || '';
  return (
    <Dialog title="Share" close={close}>
      <div className="share-dialog">
        {why ? <p role="alert">{why}</p> : !view || !shares || !about ? <p role="status">Looking at the chat…</p> : page ? <PageLink page={page} set={set} /> : !about.messages ? <p>There is nothing in this chat yet.</p> : <>
          <p>Anybody can read a copy of “{chat.title}” in a browser. They do not need Milo, and they cannot change anything.</p>
          <dl className="share-about">
            <div><dt>In the copy</dt><dd>{many(about.messages, 'message')}, with their graphs, examples and quizzes. What you write later is not in it until you bring it up to date.</dd></div>
            <div><dt>Stays here</dt><dd>{about.files && !files ? `${many(about.files, 'attached file')}, what` : 'What'} agents did on your computer, side chats, your memory, accounts and keys</dd></div>
            <div><dt>Look first</dt><dd>Milo blacks out passwords and keys that he recognises{about.hidden ? `, here in ${many(about.hidden, 'message')}` : ''}. He can miss some.</dd></div>
          </dl>
          {about.files > 0 && <WithFiles on={files} change={setFiles} about={`${about.files}, ${sizeWords(about.fileSize)}`} limits="Up to 16 MB together, as they are. Files with passwords or keys, and folders, stay here." />}
          {setup && !address && !window.milo.phone && <ShareAddress view={shares} set={setShares} />}
          <div className="page-ways">
            <Button variant="primary" disabled={Boolean(busy) || (!address && (setup || window.milo.phone))} onClick={() => (address ? act('link', async () => set(await request('page.start', { chatId: chat.id, files }))) : setSetup(true))}><Link2 size={15} aria-hidden="true" /> {busy === 'link' ? 'Making the link…' : 'Make a link'}</Button>
            {!window.milo.phone && <>
              <Button disabled={Boolean(busy)} onClick={() => act('file', async () => { if (await request('page.file', { chatId: chat.id, files })) notify('Saved. Send the file to anybody; it opens in a browser.'); })}><FileDown size={15} aria-hidden="true" /> Save as a file</Button>
              <Button disabled={Boolean(busy)} onClick={() => act('look', () => request('page.look', { chatId: chat.id, files }))}><Eye size={15} aria-hidden="true" /> Look at it first</Button>
            </>}
          </div>
          <p className="muted">{address ? 'The link leads to your own free Cloudflare. The copy is locked on your computer, and only the link opens it.' : window.milo.phone ? 'A link needs your own free Cloudflare account. Set it up once on your computer, in Settings, Sharing.' : 'A link needs your own free Cloudflare account, once. A file needs nothing.'}</p>
        </>}
        {collaborators && !why && <button type="button" className="page-others" onClick={collaborators}>
          <Users size={16} aria-hidden="true" /><span><strong>Add collaborators</strong><small>People with Milo read along, and answer in chats of their own</small></span>
        </button>}
      </div>
    </Dialog>
  );
}

/** Settings > Sharing: every link that is on. */
export function PageLinks() {
  const [view, set] = usePages();
  const [open, setOpen] = useState('');
  if (!view) return null;
  return (
    <div className="control-card share-card">
      {view.pages.map((p) => (
        <article key={p.page}>
          <header>
            <span><strong>{p.title}</strong><small>{many(p.messages, 'message')} · {fullDate(p.at)} · {sizeWords(p.size)}</small></span>
            {!p.ending && <Button aria-expanded={open === p.page} onClick={() => setOpen(open === p.page ? '' : p.page)}>{open === p.page ? 'Close' : 'Manage'}</Button>}
          </header>
          {(open === p.page || p.ending) && <PageLink page={p} set={set} />}
        </article>
      ))}
      {!view.pages.length && <p className="muted">No link is on. To make one, open a chat’s menu and choose Share.</p>}
    </div>
  );
}
