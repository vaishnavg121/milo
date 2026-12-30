import { House, FolderOpen, Menu, MessageCircle } from 'lucide-react';
import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { ChatKindIcon } from '../../src/renderer/src/components/ChatKind';
import { IconButton } from '../../src/renderer/src/components/ui';
import { usePlace, useWatch } from './bridge';
import { useNewsNow } from './newsApp';
import type { Page } from './pages';

/** The sections of the app, in reach of the thumb. */
export function Bar({ at, go }: { at: Page['page']; go: (page: Page) => void }) {
  const { value: working } = useWatch('phone.working', undefined);
  const asks = (working || []).filter((w) => w.state === 'asks' && w.kind === 'milo').length;
  const tab = (page: 'home' | 'start' | 'milo' | 'files', name: string, icon: ReactNode, note = '') => (
    <button type="button" aria-current={at === page ? 'page' : undefined} aria-label={note ? `${name}, ${note}` : undefined} onClick={() => go({ page })}>
      <i aria-hidden="true">{icon}{note && <b />}</i>
      <span>{name}</span>
    </button>
  );
  return (
    <nav className="phone-bar" aria-label="Sections">
      {tab('home', 'Home', <House size={21} />)}
      {tab('start', 'Chat', <MessageCircle size={21} />)}
      {tab('milo', 'Milo', <ChatKindIcon kind="milo" size={21} />, asks ? 'needs you' : '')}
      {tab('files', 'Files', <FolderOpen size={21} />)}
    </nav>
  );
}

/** The button that opens the sidebar. It says when somebody in there waits for the user. */
export function MenuButton({ open }: { open: () => void }) {
  const { value: working } = useWatch('phone.working', undefined);
  const { link } = usePlace();
  const routines = useNewsNow()?.asks.length;
  const agents = (working || []).some((w) => w.state === 'asks');
  const asks = link.at === 'ready' && (agents || Boolean(routines));
  return (
    <span className={`phone-menu${asks ? ' is-asking' : ''}`}>
      <IconButton label={asks ? agents ? 'Open menu, an agent needs you' : 'Open menu, a routine needs you' : 'Open menu'} onClick={open}><Menu size={21} aria-hidden="true" /></IconButton>
    </span>
  );
}

const KEYBOARD_GONE = 'milo:keyboard-gone';
/** What opens from the message box, and belongs to it. */
const FROM_BOX = 'dialog, .anchored-popover, .composer-popover, .attachment-menu';
/**
 * Whether somebody is at the message box. It begins with the cursor in it or a tap on its model, and ends with a tap elsewhere or with the
 * keyboard put away. A tap counts once it is over: closing the box moves what was tapped.
 */
export function useWriting(form: RefObject<HTMLElement | null>) {
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    const mine = (at: EventTarget | null) => at instanceof Element && (!at.isConnected || form.current?.contains(at) || Boolean(at.closest(FROM_BOX)));
    const begin = (e: Event) => void (e.target instanceof HTMLTextAreaElement && form.current?.contains(e.target) && setWriting(true));
    const elsewhere = (e: Event) => {
      if (!mine(e.target)) setWriting(false);
      // Whoever changes the model or a setting there wants to see what they chose.
      else if (e.target instanceof Element && form.current?.contains(e.target) && e.target.closest('.session-toolbar, .composer-limits')) setWriting(true);
    };
    const tab = (e: KeyboardEvent) => void (e.key === 'Tab' && !mine(document.activeElement) && setWriting(false));
    // With the cursor on one of its buttons the keyboard went for that button, not for good.
    const gone = () => void (!form.current?.contains(document.activeElement) && !document.querySelector(FROM_BOX) && setWriting(false));
    document.addEventListener('focusin', begin);
    document.addEventListener('click', elsewhere);
    document.addEventListener('keyup', tab);
    window.addEventListener(KEYBOARD_GONE, gone);
    return () => {
      document.removeEventListener('focusin', begin);
      document.removeEventListener('click', elsewhere);
      document.removeEventListener('keyup', tab);
      window.removeEventListener(KEYBOARD_GONE, gone);
    };
  }, []);
  const done = () => {
    if (document.activeElement instanceof HTMLElement && form.current?.contains(document.activeElement)) document.activeElement.blur();
    setWriting(false);
  };
  return [writing, done] as const;
}

/** Whether the keyboard is up. It makes the page lower, and the bar gives its place to the message box. */
export function useKeyboard() {
  const [up, setUp] = useState(false);
  useEffect(() => {
    let width = innerWidth;
    let tallest = innerHeight;
    let was = false;
    const resized = () => {
      if (innerWidth !== width) [width, tallest] = [innerWidth, innerHeight];
      tallest = Math.max(tallest, innerHeight);
      const now = tallest - innerHeight > 160;
      // Android's back button puts the keyboard away and leaves the cursor in the box.
      if (was && !now && document.activeElement instanceof HTMLTextAreaElement) document.activeElement.blur();
      if (was && !now) window.dispatchEvent(new Event(KEYBOARD_GONE));
      was = now;
      setUp(now);
    };
    window.addEventListener('resize', resized);
    return () => window.removeEventListener('resize', resized);
  }, []);
  return up;
}
