import { Folder } from './Folder';
import { Asks } from '../../src/renderer/src/components/Asks';
import { useEffect, useRef, useState } from 'react';
import type { PhoneFile } from '../../src/shared/phone';
import { AskMilo } from '../../src/renderer/src/components/AskMilo';
import { MovingBackground } from '../../src/renderer/src/components/MovingBackground';
import { usePhoneMoving } from '../../src/renderer/src/components/phoneMoving';
import { watchGroups } from '../../src/renderer/src/highlightGlide';
import { request, useMilo } from '../../src/renderer/src/state';
import { useFirstTime } from '../../src/renderer/src/tour/start';
import { Away } from './Away';
import { Bar, useKeyboard } from './Bar';
import { fromLink, retry, scanAgain, usePlace } from './bridge';
import { Connect, Scan } from './Connect';
import { Conversation } from './Conversation';
import { FilePage, Files } from './Files';
import { barsFor, leaveApp, onPhoneEvents } from './native';
import { usePages, type Page } from './pages';
import { Projects } from './Projects';
import { Routines } from './Routines';
import { Brain } from './Brain';
import { Computer, goUp, Plugins, Videos } from './Computer';
import { Asked } from './Asked';
import { Settings } from './Settings';
import { Shared } from './Shared';
import { Skills } from './Skills';
import { Sidebar } from './Sidebar';
import { draftOf, Home, Start, useUnsent } from './Start';
import { look } from './update';
import { forgetWidgets, useHomeScreen } from './homeScreenApp';

export function App() {
  const { host, adding, link } = usePlace();
  const { attempt, studio } = useMilo();
  const moves = usePhoneMoving();
  const { page, go, back, first } = usePages();
  const [scanning, setScanning] = useState(false);
  const [wrong, setWrong] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [menu, setMenu] = useState(false);
  const keyboard = useKeyboard();
  const at = page.page;
  const ready = link.at === 'ready';
  const start = useUnsent('milo.start', false, Boolean(host), ready && at === 'start');
  const latest = useRef({ back, first, go, menu, connecting, setMenu });
  latest.current = { back, first, go, menu, connecting, setMenu };
  useHomeScreen();
  // Connected for the first time just now.
  const [joined, setJoined] = useState(false);
  useEffect(() => void (adding && setJoined(true)), [adding]);
  useFirstTime(joined && ready && !adding);
  useEffect(watchGroups, []);
  useEffect(() => {
    const file = (e: Event) => latest.current.go({ page: 'file', file: (e as CustomEvent<PhoneFile>).detail });
    // The name above a block of code in an answer.
    const named = (e: Event) => void attempt(async () => void (await request('link.open', { url: (e as CustomEvent<{ path: string }>).detail.path })));
    window.addEventListener('milo:phone-file', file);
    // A tap on a widget of the home screen.
    const place = (e: Event) => (latest.current.setMenu(false), latest.current.go((e as CustomEvent<Page>).detail));
    window.addEventListener('milo:open-file', named);
    window.addEventListener('milo:open-place', place);
    window.addEventListener('milo:forget', forgetWidgets);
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
        if (latest.current.connecting) return setConnecting(false);
        if (latest.current.menu) return setMenu(false);
        if (document.querySelector('.phone-chat .auto-side')) return void window.dispatchEvent(new Event('milo:close-project-panel'));
        if (goUp()) return;
        if (latest.current.first()) leaveApp();
        else latest.current.back();
      },
    });
    return () => {
      window.removeEventListener('milo:phone-file', file);
      window.removeEventListener('milo:open-file', named);
      window.removeEventListener('milo:open-place', place);
      window.removeEventListener('milo:forget', forgetWidgets);
    };
  }, []);
  useEffect(() => setMenu(false), [page]);
  // Done, or the code was wrong: the next time starts from the beginning.
  useEffect(() => void (ready && setConnecting(false)), [ready]);
  useEffect(() => {
    const root = document.documentElement;
    const follow = () => barsFor(root.dataset.theme === 'light');
    follow();
    const watch = new MutationObserver(follow);
    watch.observe(root, { attributeFilter: ['data-theme'] });
    return () => watch.disconnect();
  }, []);
  // The computer's screens send to its settings and plugins by these.
  const to = useRef(go);
  to.current = go;
  useEffect(() => {
    const settings = (e: Event) => to.current({ page: 'computer', section: (e as CustomEvent).detail?.section || 'models', target: (e as CustomEvent).detail?.target });
    const plugins = (e: Event) => to.current({ page: 'plugins', tab: (e as CustomEvent).detail?.tab, id: (e as CustomEvent).detail?.id });
    window.addEventListener('milo:open-settings', settings);
    window.addEventListener('milo:open-plugins', plugins);
    const shared = (e: Event) => to.current({ page: 'shared', id: (e as CustomEvent<{ box: string }>).detail.box });
    window.addEventListener('milo:shared', shared);
    return () => {
      window.removeEventListener('milo:open-settings', settings);
      window.removeEventListener('milo:open-plugins', plugins);
      window.removeEventListener('milo:shared', shared);
    };
  }, []);
  if (link.at === 'starting') return null;
  if (adding || link.at === 'confirm' || (connecting && !ready)) return <Connect back={() => setConnecting(false)} />;
  if (scanning) {
    const read = (code: string) => {
      const right = scanAgain(code);
      if (right) setScanning(false);
      else setWrong('This is not a code from Milo. It is in Settings > Phone on your computer.');
      return right;
    };
    return <Scan read={read} error={wrong} back={() => setScanning(false)} />;
  }
  const connect = () => setConnecting(true);
  const openMenu = () => setMenu(true);
  const openChat = (id: string) => go({ page: 'chat', id });
  // The empty conversation of the first page stays the same one when its first message makes it a real one.
  const chat = page.page === 'chat' ? page.id : at === 'start' ? start.id : null;
  const begun = () => {
    if (at !== 'start' || !start.id) return;
    openChat(start.id);
    start.used();
  };
  const filesOf = (id: string) =>
    void attempt(async () => {
      const project = await request('project.forChat', { chatId: id });
      if (project.kind !== 'folder') throw new Error('This conversation has no project.');
      go({ page: 'files', project: { path: project.path, name: project.name }, path: '' });
    });
  const sections = at === 'home' || at === 'start' || at === 'milo' || at === 'files';
  return (
    <Sidebar open={menu} setOpen={setMenu} go={go} at={page}>
      <div className="phone-shell">
        {/* Milo's landscape is drawn here, behind everything. */}
        <div className="milo-scene" aria-hidden="true" />
        {at === 'start' && moves && <MovingBackground moving={studio.moving} />}
        <Away scan={() => (setWrong(''), setScanning(true))} />
        {chat ? (
          <Conversation key={chat} id={chat} start={at === 'start'} open={openChat} menu={openMenu} go={go} begun={begun} files={() => filesOf(chat)} />
        ) : page.page === 'home' ? (
          <Home menu={openMenu} go={go} open={openChat} connect={connect} />
        ) : page.page === 'milo' ? (
          <Projects menu={openMenu} open={openChat} connect={connect} />
        ) : page.page === 'files' ? (
          <Files connect={connect} at={page} menu={openMenu} go={go} back={back} />
        ) : page.page === 'file' ? (
          <FilePage key={page.file.project + page.file.path} file={page.file} back={back} />
        ) : page.page === 'skills' ? (
          <Skills back={back} open={openChat} connect={connect} />
        ) : page.page === 'routines' ? (
          <Routines id={page.id} back={back} go={go} open={openChat} connect={connect} />
        ) : page.page === 'settings' ? (
          <Settings back={back} connect={connect} go={go} />
        ) : page.page === 'computer' ? (
          <Computer key={`${page.section}/${page.target}`} section={page.section} target={page.target} back={back} connect={connect} />
        ) : page.page === 'plugins' ? (
          <Plugins key={`${page.tab}/${page.id}`} tab={page.tab} id={page.id} back={back} connect={connect} />
        ) : page.page === 'videos' ? (
          <Videos back={back} connect={connect} />
        ) : page.page === 'brain' ? (
          <Brain back={back} connect={connect} />
        ) : page.page === 'shared' ? (
          <Shared key={page.id} box={page.id} back={back} open={openChat} connect={connect} />
        ) : page.page === 'folder' ? (
          <Folder key={page.id} id={page.id} back={back} open={openChat} />
        ) : (
          <Start menu={openMenu} go={go} error={start.error} connect={connect} />
        )}
        <AskMilo
          to={{
            // A phone keeps what is written but not sent by itself.
            chat: (id, words) => (words && localStorage.setItem(draftOf(id), words), openChat(id)),
            // The computer's own tools and lists have their own places here.
            page: (to) => go(to === 'plugins' || to === 'skills' || to === 'routines' || to === 'videos' || to === 'brain' ? { page: to } : to === 'chats' ? { page: 'start' } : { page: 'files' }),
            settings: (section, target) => go({ page: 'computer', section, target }),
            incognito: () => void attempt(async () => openChat((await request('incognito.open', undefined)).id)),
          }}
        />
        {sections && !keyboard && <Bar at={at} go={go} />}
        <Asked />
        <Asks />
      </div>
    </Sidebar>
  );
}
