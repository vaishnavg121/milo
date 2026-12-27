import { ArrowLeft, ChevronRight, Download, ExternalLink, File as Plain, FileCode, FileText, Folder, Globe, Image as Picture, RefreshCw, Share2 } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { PhoneFile, PhoneFileKind, PhoneFiles, PhoneFolder } from '../../src/shared/phone';
import { fileSize } from '../../src/renderer/src/components/AttachmentTray';
import { Button, IconButton } from '../../src/renderer/src/components/ui';
import { useMilo } from '../../src/renderer/src/state';
import { ConnectButton } from './Away';
import { MenuButton } from './Bar';
import { ask, usePlace } from './bridge';
import { bytesOf, fetchToPhone, phoneFiles, readFile } from './saveFiles';
import type { Page } from './pages';
import { keep, lastSeen } from './seen';

const Markdown = lazy(() => import('../../src/renderer/src/components/Markdown').then((m) => ({ default: m.Markdown })));
const ICON: Record<PhoneFileKind, typeof Plain> = { page: Globe, picture: Picture, document: FileText, code: FileCode, other: Plain };
const NAMES: Record<PhoneFileKind | 'all', string> = { all: 'All', page: 'Pages', picture: 'Pictures', document: 'Documents', code: 'Code', other: 'Other' };
const AGAIN_MS = 15_000;

function ago(at: number) {
  const minutes = Math.round((Date.now() - at) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const date = new Date(at);
  if (date.toDateString() === new Date().toDateString()) return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return date.toLocaleDateString([], { day: 'numeric', month: 'short', ...(date.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
}

/** An answer of the computer, asked again now and then while it is on the screen. */
function useAsked<T>(key: string, load: () => Promise<T>) {
  const { link } = usePlace();
  const [state, setState] = useState<{ key: string; value: T | null; error: string }>({ key, value: null, error: '' });
  const [busy, setBusy] = useState(false);
  const latest = useRef(load);
  latest.current = load;
  const turn = useRef(0);
  const again = () => {
    const mine = ++turn.current;
    setBusy(true);
    void latest.current()
      .then((value) => mine === turn.current && (keep(`asked/${key}`, value), setState({ key, value, error: '' })), (e: Error) => mine === turn.current && setState((s) => ({ key, value: s.key === key ? s.value : null, error: e.message })))
      .finally(() => mine === turn.current && setBusy(false));
  };
  const ready = link.at === 'ready';
  useEffect(() => {
    if (!ready) {
      let on = true;
      void lastSeen<T>(`asked/${key}`).then((value) => on && value && setState((s) => (s.key === key && s.value ? s : { key, value, error: '' })));
      return () => void (on = false);
    }
    again();
    const timer = setInterval(() => document.visibilityState === 'visible' && again(), AGAIN_MS);
    return () => (clearInterval(timer), void turn.current++);
  }, [key, ready]);
  const mine = state.key === key;
  return { value: mine ? state.value : null, error: mine ? state.error : '', busy, again, ready };
}

function FileRow({ file, open, where }: { file: PhoneFile; open: () => void; where: boolean }) {
  const Icon = ICON[file.kind];
  return (
    <button type="button" className="phone-file" onClick={open}>
      <i data-kind={file.kind} aria-hidden="true"><Icon size={19} /></i>
      <span>
        <strong>{file.name}</strong>
        <small>{[where && file.projectName, ago(file.changedAt), fileSize(file.bytes)].filter(Boolean).join(' · ')}</small>
      </span>
    </button>
  );
}

/** What was made on the computer: the newest of all projects, or a project's folders. */
export function Files({ at, menu, go, back, connect }: { connect: () => void; at: Extract<Page, { page: 'files' }>; menu: () => void; go: (page: Page) => void; back: () => void }) {
  return at.project ? <FolderPage key={at.project.path + at.path} project={at.project} path={at.path || ''} go={go} back={back} /> : <Newest menu={menu} go={go} connect={connect} />;
}
const VIEW = 'milo.files';
function Newest({ menu, go, connect }: { connect: () => void; menu: () => void; go: (page: Page) => void }) {
  const [view, setView] = useState<'newest' | 'projects'>(() => (sessionStorage.getItem(VIEW) === 'projects' ? 'projects' : 'newest'));
  const [kind, setKind] = useState<PhoneFileKind | 'all'>('all');
  const { value, error, busy, again, ready } = useAsked<PhoneFiles>('files', () => ask('phone.files', {}));
  const { host } = usePlace();
  const show = (next: typeof view) => (sessionStorage.setItem(VIEW, next), setView(next));
  const files = (value?.files || []).filter((f) => kind === 'all' || f.kind === kind);
  const kinds = (Object.keys(NAMES) as (keyof typeof NAMES)[]).filter((k) => k === 'all' || k === kind || value?.files.some((f) => f.kind === k));
  return (
    <div className="phone-page">
      <header className="phone-top">
        <MenuButton open={menu} />
        <h1>Files</h1>
        <IconButton label="Look again" disabled={!ready || busy} onClick={again}><RefreshCw size={18} aria-hidden="true" /></IconButton>
      </header>
      <div className="interface-mode" role="group" aria-label="Show">
        <Button aria-pressed={view === 'newest'} onClick={() => show('newest')}>Newest</Button>
        <Button aria-pressed={view === 'projects'} onClick={() => show('projects')}>Projects</Button>
      </div>
      <main className="phone-scroll phone-list">
        {error && <p className="inline-error" role="alert">{error}</p>}
        {!host ? (
          <section className="phone-hello">
            <p>What your agents make on your computer appears here.</p>
            <ConnectButton connect={connect} />
          </section>
        ) : !value ? (
          <p className="sidebar-hint">{ready ? 'Looking at your projects…' : 'Your files appear here once your computer answers.'}</p>
        ) : view === 'projects' ? (
          <section aria-label="Projects">
            {value.projects.map((p) => (
              <button type="button" key={p.path} className="phone-file" disabled={!p.available} onClick={() => go({ page: 'files', project: { path: p.path, name: p.name }, path: '' })}>
                <i data-kind="folder" aria-hidden="true"><Folder size={19} /></i>
                <span><strong>{p.name}</strong>{!p.available && <small>Its folder is not there right now</small>}</span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            ))}
            {!value.projects.length && <p className="sidebar-hint">Milo knows no project yet. Open a folder in Milo on your computer.</p>}
          </section>
        ) : (
          <>
            {kinds.length > 2 && (
              <div className="phone-kinds" role="group" aria-label="Kind of file">
                {kinds.map((k) => <Button key={k} aria-pressed={k === kind} onClick={() => setKind(k)}>{NAMES[k]}</Button>)}
              </div>
            )}
            <section aria-label="Newest files">
              {files.map((f) => <FileRow key={f.project + f.path} file={f} where open={() => go({ page: 'file', file: f })} />)}
              {!files.length && <p className="sidebar-hint">{kind === 'all' ? 'What your agents make in your projects appears here.' : 'Nothing of this kind is among the newest files.'}</p>}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
function FolderPage({ project, path, go, back }: { project: { path: string; name: string }; path: string; go: (page: Page) => void; back: () => void }) {
  const { value, error, ready } = useAsked<PhoneFolder>(`${project.path}\n${path}`, () => ask('phone.folder', { project: project.path, path }));
  return (
    <div className="phone-page">
      <header className="phone-top">
        <IconButton label="Back" onClick={back}><ArrowLeft size={20} aria-hidden="true" /></IconButton>
        <div>
          <h1>{path.split('/').pop() || project.name}</h1>
          {path && <small>{[project.name, ...path.split('/').slice(0, -1)].join(' / ')}</small>}
        </div>
      </header>
      <main className="phone-scroll phone-list">
        {error && <p className="inline-error" role="alert">{error}</p>}
        {!value && !error && <p className="sidebar-hint">{ready ? 'Opening the folder…' : 'The folder opens once your computer answers.'}</p>}
        <section aria-label="In this folder">
          {value?.folders.map((f) => (
            <button type="button" key={f.path} className="phone-file" onClick={() => go({ page: 'files', project, path: f.path })}>
              <i data-kind="folder" aria-hidden="true"><Folder size={19} /></i>
              <span><strong>{f.name}</strong></span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          ))}
          {value?.files.map((f) => <FileRow key={f.path} file={f} where={false} open={() => go({ page: 'file', file: f })} />)}
          {value && !value.folders.length && !value.files.length && <p className="sidebar-hint">Nothing to show here. Hidden files and keys stay on your computer.</p>}
          {value?.more && <p className="sidebar-hint">Only the first 1000 are listed. The rest is on your computer.</p>}
        </section>
      </main>
    </div>
  );
}

const PICTURE: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml', avif: 'image/avif', ico: 'image/x-icon' };
const MOST_PICTURE = 30 * 1024 * 1024;
const MOST_TEXT = 1024 * 1024;
type Look = { as: 'picture'; url: string } | { as: 'markdown' | 'text'; text: string } | { as: 'none'; why: string };
async function lookInto(file: PhoneFile, stop: AbortSignal): Promise<Look> {
  const end = file.name.split('.').pop()!.toLowerCase();
  const picture = file.kind === 'picture' ? PICTURE[end] : undefined;
  if (file.bytes > (picture ? MOST_PICTURE : MOST_TEXT)) return { as: 'none', why: 'This file is too large to show here. Save it, or open it in another app.' };
  if (!picture && /^(pdf|docx?|xlsx?|pptx?|od[tsp]|epub|rtf)$/.test(end)) return { as: 'none', why: 'Open it in an app on this phone that shows such documents.' };
  const parts: Uint8Array<ArrayBuffer>[] = [];
  await readFile(file, (data) => void parts.push(bytesOf(data)), stop);
  const whole = new Blob(parts, { type: picture });
  // As a picture, an SVG runs no scripts and loads nothing.
  if (picture) return { as: 'picture', url: URL.createObjectURL(whole) };
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await whole.arrayBuffer());
    if (/[\x00-\x08\x0e-\x1f]/.test(text)) throw new Error();
    return { as: /^(md|markdown)$/.test(end) ? 'markdown' : 'text', text };
  } catch {
    return { as: 'none', why: 'There is no preview for this kind of file.' };
  }
}

export function FilePage({ file, back }: { file: PhoneFile; back: () => void }) {
  const { notify } = useMilo();
  const { link } = usePlace();
  const ready = link.at === 'ready';
  const [look, setLook] = useState<Look | null>(null);
  const [error, setError] = useState('');
  /** How much of it is on this phone while it comes. */
  const [share, setShare] = useState<number | null>(null);
  const fetched = useRef<string | null>(null);
  const over = useRef(new AbortController());
  useEffect(() => {
    // Mounted twice in development, so the signal is made here.
    const stop = (over.current = new AbortController());
    return () => stop.abort();
  }, []);
  useEffect(() => {
    if (!ready || look) return;
    const stop = new AbortController();
    setError('');
    void lookInto(file, stop.signal).then((l) => !stop.signal.aborted && setLook(l), (e: Error) => !stop.signal.aborted && setError(e.message));
    return () => stop.abort();
  }, [ready]);
  useEffect(() => () => void (look?.as === 'picture' && URL.revokeObjectURL(look.url)), [look]);
  const act = (work: (id: string) => Promise<void>) => {
    if (share !== null) return;
    setError('');
    setShare(0);
    const { signal } = over.current;
    void (async () => {
      const id = (fetched.current ??= await fetchToPhone(file, (s) => !signal.aborted && setShare(s), signal));
      await work(id);
    })()
      .catch((e: Error) => !signal.aborted && setError(e.message))
      .finally(() => !signal.aborted && setShare(null));
  };
  const save = () =>
    act(async (id) => {
      const { saved } = await phoneFiles.save({ id });
      if (saved) notify(`${file.name} is in this phone’s Downloads.`);
      else await phoneFiles.share({ id });
    });
  const open = () =>
    act(async (id) => {
      if (!(await phoneFiles.open({ id })).opened) throw new Error('No app on this phone can open this kind of file. Save it instead.');
    });
  const off = share !== null || (!ready && !fetched.current);
  return (
    <div className="phone-page">
      <header className="phone-top">
        <IconButton label="Back" onClick={back}><ArrowLeft size={20} aria-hidden="true" /></IconButton>
        <div>
          <h1>{file.name}</h1>
          <small>{[file.projectName, ...file.path.split('/').slice(0, -1)].join(' / ')}</small>
        </div>
      </header>
      <main className={`phone-scroll phone-look is-${look?.as || 'none'}`}>
        {!look && !error && <p className="sidebar-hint">{ready ? 'Opening…' : 'It opens once your computer answers.'}</p>}
        {look?.as === 'picture' && <img src={look.url} alt={file.name} />}
        {look?.as === 'markdown' && <Suspense fallback={<pre>{look.text}</pre>}><Markdown content={look.text} /></Suspense>}
        {look?.as === 'text' && <pre>{look.text}</pre>}
        {look?.as === 'none' && <p className="phone-nolook">{look.why}</p>}
      </main>
      <footer className="phone-actions">
        {error && <p className="inline-error" role="alert">{error}</p>}
        {file.kind === 'page' && <p>“Open” shows this page in your browser. Pictures and styles in files of their own are missing there.</p>}
        <div>
          <Button variant="primary" disabled={off} onClick={save}><Download size={18} aria-hidden="true" /> {share !== null ? `${Math.floor(share * 100)}%` : `Download (${fileSize(file.bytes)})`}</Button>
          <Button disabled={off} onClick={open}><ExternalLink size={18} aria-hidden="true" /> Open</Button>
          <IconButton label="Share" disabled={off} onClick={() => act((id) => phoneFiles.share({ id }))}><Share2 size={18} aria-hidden="true" /></IconButton>
        </div>
      </footer>
    </div>
  );
}
