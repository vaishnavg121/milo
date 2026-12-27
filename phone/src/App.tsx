import { useEffect, useRef, useState } from 'react';
import type { PhoneFile } from '../../src/shared/phone';
import { request, useMilo } from '../../src/renderer/src/state';
import { Bar, useKeyboard } from './Bar';
import { fromLink, retry, scanAgain, usePlace } from './bridge';
import { Connect, Scan } from './Connect';
import { Conversation } from './Conversation';
import { FilePage, Files } from './Files';
import { barsFor, leaveApp, onPhoneEvents } from './native';
import { useTrouble } from './network';
import { usePages } from './pages';
import { Projects } from './Projects';
import { Settings } from './Settings';
import { Sidebar } from './Sidebar';
import { Start, useUnsent } from './Start';
import { TroubleHelp } from './Trouble';
import { look } from './update';

export function App() {
  const { host, adding, link } = usePlace();
  const { attempt } = useMilo();
  const trouble = useTrouble();
  const { page, go, back, first } = usePages();
  const [scanning, setScanning] = useState(false);
  const [wrong, setWrong] = useState('');
  const [menu, setMenu] = useState(false);
  const keyboard = useKeyboard();
  const at = page.page;
  const ready = link.at === 'ready';
  const start = useUnsent('milo.start', false, ready && at === 'home');
  const latest = useRef({ back, first, go, menu });
  latest.current = { back, first, go, menu };
  useEffect(() => {
    const file = (e: Event) => latest.current.go({ page: 'file', file: (e as CustomEvent<PhoneFile>).detail });
    // The name above a block of code in an answer.
    const named = (e: Event) => void attempt(async () => void (await request('link.open', { url: (e as CustomEvent<{ path: string }>).detail.path })));
    window.addEventListener('milo:phone-file', file);
    window.addEventListener('milo:open-file', named);
    void look();
    onPhoneEvents({
      front: () => {
        retry();
        void look();
      },
      link: (url) => void fromLink(url),
      back: () => {
        // An open window or menu goes first, as everywhere on a phone.
        const open = document.querySelector<HTMLDialogElement>('dialog[open]');
        if (open) return void open.dispatchEvent(new Event('cancel', { cancelable: true }));
        if (document.querySelector('.anchored-popover, .composer-popover')) return void document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        if (latest.current.menu) return setMenu(false);
        if (latest.current.first()) leaveApp();
        else latest.current.back();
      },
    });
    return () => {
      window.removeEventListener('milo:phone-file', file);
      window.removeEventListener('milo:open-file', named);
    };
  }, []);
  useEffect(() => setMenu(false), [page]);
  useEffect(() => {
    const root = document.documentElement;
    const follow = () => barsFor(root.dataset.theme === 'light');
    follow();
    const watch = new MutationObserver(follow);
    watch.observe(root, { attributeFilter: ['data-theme'] });
    return () => watch.disconnect();
  }, []);
  if (link.at === 'starting') return null;
  if (!host || adding || link.at === 'none' || link.at === 'confirm' || link.at === 'refused') return <Connect />;
  if (scanning) {
    const read = (code: string) => {
      const right = scanAgain(code);
      if (right) setScanning(false);
      else setWrong('This is not a code from Milo. It is in Settings > Phone on your computer.');
      return right;
    };
    return <Scan read={read} error={wrong} back={() => setScanning(false)} />;
  }
  const openMenu = () => setMenu(true);
  const openChat = (id: string) => go({ page: 'chat', id });
  // The empty conversation of the first page stays the same one when its first message makes it a real one.
  const chat = page.page === 'chat' ? page.id : at === 'home' ? start.id : null;
  const begun = () => {
    if (at !== 'home' || !start.id) return;
    openChat(start.id);
    start.used();
  };
  const filesOf = (id: string) =>
    void attempt(async () => {
      const project = await request('project.forChat', { chatId: id });
      if (project.kind !== 'folder') throw new Error('This conversation has no project.');
      go({ page: 'files', project: { path: project.path, name: project.name }, path: '' });
    });
  const sections = at === 'home' || at === 'milo' || at === 'files';
  return (
    <Sidebar open={menu} setOpen={setMenu} go={go} at={page}>
      <div className="phone-shell">
        {/* Milo's landscape is drawn here, behind everything. */}
        <div className="milo-scene" aria-hidden="true" />
        {!ready && (
          <div className="phone-away" role="status">
            {link.at === 'connecting' || (link.at === 'away' && link.computer)
              ? `Looking for ${host.name}…`
              : `${host.name} is not reachable. It has to be on, with Milo open.`}
            {trouble && at !== 'chat' && <TroubleHelp trouble={trouble} name={host.name} scan={() => (setWrong(''), setScanning(true))} />}
          </div>
        )}
        {chat ? (
          <Conversation key={chat} id={chat} start={at === 'home'} open={openChat} menu={openMenu} go={go} begun={begun} files={() => filesOf(chat)} />
        ) : page.page === 'milo' ? (
          <Projects menu={openMenu} open={openChat} />
        ) : page.page === 'files' ? (
          <Files at={page} menu={openMenu} go={go} back={back} />
        ) : page.page === 'file' ? (
          <FilePage key={page.file.project + page.file.path} file={page.file} back={back} />
        ) : page.page === 'settings' ? (
          <Settings back={back} />
        ) : (
          <Start menu={openMenu} go={go} error={start.error} />
        )}
        {sections && !keyboard && <Bar at={at} go={go} />}
      </div>
    </Sidebar>
  );
}
