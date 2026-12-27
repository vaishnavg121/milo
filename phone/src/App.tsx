import { useEffect, useRef, useState } from 'react';
import { fromLink, retry, scanAgain, usePlace } from './bridge';
import { Connect, Scan } from './Connect';
import { Conversation } from './Conversation';
import { Home } from './Home';
import { Laptop } from './Laptop';
import { useTrouble } from './network';
import { TroubleHelp } from './Trouble';
import { look } from './update';
import { barsFor, leaveApp, onPhoneEvents } from './native';

export type Page = { page: 'home' } | { page: 'chat'; id: string } | { page: 'laptop' };
const HOME: Page = { page: 'home' };

export function App() {
  const { host, adding, link } = usePlace();
  const trouble = useTrouble();
  const [scanning, setScanning] = useState(false);
  const [wrong, setWrong] = useState('');
  const [page, setPage] = useState<Page>(() => (history.state?.page ? (history.state as Page) : HOME));
  const go = (next: Page) => {
    // An open conversation is replaced by the next one, so "back" always leads home.
    if (history.state?.page && history.state.page !== 'home') history.replaceState(next, '');
    else history.pushState(next, '');
    setPage(next);
  };
  const back = () => (history.state?.page && history.state.page !== 'home' ? history.back() : setPage(HOME));
  const latest = useRef(back);
  latest.current = back;
  useEffect(() => {
    if (!history.state?.page) history.replaceState(HOME, '');
    const popped = (e: PopStateEvent) => setPage((e.state as Page) || HOME);
    window.addEventListener('popstate', popped);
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
        if (history.state?.page && history.state.page !== 'home') latest.current();
        else leaveApp();
      },
    });
    return () => window.removeEventListener('popstate', popped);
  }, []);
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
  return (
    <div className="phone-shell">
      {/* Milo's landscape is drawn here, behind everything. */}
      <div className="milo-scene" aria-hidden="true" />
      {link.at !== 'ready' && (
        <div className="phone-away" role="status">
          {link.at === 'connecting' || (link.at === 'away' && link.computer)
            ? `Looking for ${host.name}…`
            : `${host.name} is not reachable. It has to be on, with Milo open.`}
          {trouble && page.page !== 'chat' && <TroubleHelp trouble={trouble} name={host.name} scan={() => (setWrong(''), setScanning(true))} />}
        </div>
      )}
      {page.page === 'chat' ? <Conversation key={page.id} id={page.id} open={(id) => go({ page: 'chat', id })} back={back} /> : page.page === 'laptop' ? <Laptop back={back} /> : <Home go={go} />}
    </div>
  );
}
