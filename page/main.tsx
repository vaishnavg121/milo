import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDownToLine, Moon, Sun } from 'lucide-react';
import { Markdown } from '../src/renderer/src/components/Markdown';
import { Brand } from '../src/renderer/src/components/ui';
import { pageContent, type PageContent } from '../src/shared/page';
import './page.css';

const bytesOf = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
class Said extends Error {}

/** The chat lies in this file, or locked beside this page. The key stands behind the # of the link and never leaves the browser. */
async function read(): Promise<PageContent> {
  const inside = document.getElementById('chat')?.textContent?.trim();
  if (inside) return pageContent.parse(JSON.parse(inside));
  const key = location.hash.slice(1);
  if (!/^[\w-]{43}$/.test(key)) throw new Said('A part of this link is missing. Ask for the whole link, with everything after the #.');
  const name = location.pathname.split('/')[2];
  const answer = await fetch(`/s/${name}/data`, { cache: 'no-store' }).catch(() => null);
  if (!answer) throw new Said('This chat cannot be reached now. Look at your connection, and load the page again.');
  if (answer.status === 404) throw new Said('This chat is not shared any more.');
  if (answer.status === 429) throw new Said('Too many people are opening chats now. Load the page again in a minute.');
  if (!answer.ok) throw new Said('This chat cannot be read now. Load the page again later.');
  const sealed = new Uint8Array(await answer.arrayBuffer());
  const lock = await crypto.subtle.importKey('raw', bytesOf(key), 'AES-GCM', false, ['decrypt']);
  const packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.subarray(0, 12), additionalData: new TextEncoder().encode(`milo page 1 ${name}`) }, lock, sealed.subarray(12)).catch(() => {
    throw new Said('This link does not fit. Ask for the whole link, with everything after the #.');
  });
  return pageContent.parse(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).json());
}

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
type File = PageContent['messages'][number]['files'][number];
function Attached({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    // Only pictures keep their kind. Everything else is bytes, so the browser saves it and never opens it here.
    const made = URL.createObjectURL(new Blob([bytesOf(file.data)], { type: file.mime || 'application/octet-stream' }));
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);
  if (!url) return null;
  return file.mime ? <a className="picture" href={url} download={file.name}><img src={url} alt={file.name} /></a>
    : <a className="file" href={url} download={file.name}><ArrowDownToLine size={15} aria-hidden="true" /><span>{file.name}</span><small>{size(file.size)}</small></a>;
}

function Chat({ chat }: { chat: PageContent }) {
  return (
    <main>
      <h1>{chat.title}</h1>
      <p className="about">A copy of a chat, from {new Date(chat.at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}. Answers of AI can be wrong.</p>
      <ol>
        {chat.messages.map((m, i) => (
          <li key={i} className={m.role} aria-label={m.role === 'user' ? 'Question' : `Answer${m.by ? ` of ${m.by}` : ''}`}>
            {m.role === 'assistant' && m.by && m.by !== chat.messages.slice(0, i).findLast((x) => x.role === 'assistant')?.by && <strong className="by">{m.by}</strong>}
            {m.text && <Markdown content={m.text} />}
            {m.files.length > 0 && <div className="files">{m.files.map((f, n) => <Attached key={n} file={f} />)}</div>}
            {m.kept > 0 && <small className="kept">{m.kept === 1 ? 'An attached file is' : `${m.kept} attached files are`} not in this copy.</small>}
          </li>
        ))}
      </ol>
    </main>
  );
}

function Page() {
  const [chat, setChat] = useState<PageContent | null>(null);
  const [why, setWhy] = useState('');
  const [light, setLight] = useState(() => matchMedia('(prefers-color-scheme: light)').matches);
  useEffect(() => void read().then((c) => {
    document.title = c.title;
    setChat(c);
  }).catch((e: unknown) => setWhy(e instanceof Said ? e.message : 'This chat cannot be read. Ask for the link again.')), []);
  useEffect(() => void (document.documentElement.dataset.theme = light ? 'light' : 'dark'), [light]);
  return (
    <>
      <header>
        <Brand size={30} /><span>Milo</span>
        <button type="button" aria-label={light ? 'Dark' : 'Light'} title={light ? 'Dark' : 'Light'} onClick={() => setLight(!light)}>{light ? <Moon size={17} /> : <Sun size={17} />}</button>
      </header>
      {chat ? <Chat chat={chat} /> : why ? <main className="said"><h1>Nothing to show</h1><p role="alert">{why}</p></main> : <main className="said"><p role="status">Opening the chat…</p></main>}
    </>
  );
}
// Another link in the same tab changes only what stands behind the #.
addEventListener('hashchange', () => location.reload());
createRoot(document.getElementById('root')!).render(<StrictMode><Page /></StrictMode>);
