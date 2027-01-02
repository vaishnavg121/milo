import { Footprints, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { onPhone } from '../device';
import { Button, IconButton } from '../components/ui';
import { request, useMilo } from '../state';
import { DESKTOP, PHONE } from './stops';

/** Starts the walkthrough from anywhere: all of it, or one chapter. */
export const showAround = (chapter?: string) => window.dispatchEvent(new CustomEvent('milo:tour', { detail: { chapter } }));
/** The part that explains a card of the guide. */
export const partFor = (card: string) => (onPhone ? PHONE : DESKTOP).find((c) => c.covers?.includes(card))?.id;

const KEPT = 'milo.tour';
type Kept = { seen: boolean; done: string[]; /** Where the user stopped. */ at?: { short: boolean; chapter: string; stop: number } | null };
export const kept = (): Kept => {
  try {
    return { seen: false, done: [], ...JSON.parse(localStorage.getItem(KEPT) || '{}') };
  } catch {
    return { seen: false, done: [] };
  }
};
export const keep = (next: Partial<Kept>) => {
  try {
    localStorage.setItem(KEPT, JSON.stringify({ ...kept(), ...next }));
  } catch {
    /* Then it is only known until Milo is closed. */
  }
  window.dispatchEvent(new Event('milo:tour-kept'));
};

/** In a test nothing starts by itself, unless the test is about this. */
const alone = () => request('app.info', undefined).then((i) => !i.calm, () => false);
const busy = () => Boolean(document.querySelector('dialog[open], .anchored-popover, .tour') || document.activeElement?.matches('input, textarea') && (document.activeElement as HTMLInputElement).value);
/** The film starts once by itself, for somebody new. `fresh`: nothing is in this Milo yet, or this phone was connected just now. */
export function useFirstTime(fresh: boolean) {
  useEffect(() => {
    if (!fresh || kept().seen) return;
    let live = true, timer: ReturnType<typeof setTimeout>;
    // A note that is open goes first. Whoever writes already needs no film.
    const look = (tries: number) => {
      if (!live || kept().seen) return;
      if (!busy() && document.visibilityState === 'visible') return showAround();
      if (tries) timer = setTimeout(() => look(tries - 1), 2000);
    };
    void alone().then((yes) => { if (yes && live) timer = setTimeout(() => look(60), 900); });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [fresh]);
}
/** On the computer: no chat and no project yet. */
export function FirstTime() {
  const { data, loading, error } = useMilo();
  useFirstTime(!loading && !error && !data.chats.length && !data.projects.length);
  return null;
}

/** For people who use Milo already: one quiet line on the start page. It goes for good once it is used or closed. */
export function TourOffer() {
  const { data } = useMilo();
  const [open, setOpen] = useState(false);
  const known = data.chats.length + data.projects.length > 0;
  useEffect(() => {
    if (!known || kept().seen) return;
    let live = true;
    void alone().then((yes) => live && setOpen(yes && !kept().seen));
    const gone = () => kept().seen && setOpen(false);
    window.addEventListener('milo:tour-kept', gone);
    return () => {
      live = false;
      window.removeEventListener('milo:tour-kept', gone);
    };
  }, [known]);
  if (!open) return null;
  return (
    <div className="tour-offer">
      <Button type="button" variant="ghost" onClick={() => showAround()}><Footprints size={15} aria-hidden="true" /> Shall I show you around?</Button>
      <IconButton label="No, thank you" onClick={() => keep({ seen: true })}><X size={15} aria-hidden="true" /></IconButton>
    </div>
  );
}
