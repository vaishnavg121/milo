import { useEffect, useRef, useState } from 'react';
import type { Work } from '../work';
import { useWork } from '../work';
import { Milo, useHomeSize } from './Milo';
import { readTyping, useActor, type Lasting } from './reactions';
import { plainly } from '../../../shared/doing';
import { since } from '../../../shared/elapsed';

const REST_MS = 3 * 60_000;
/** Everything in a conversation that says something went wrong. */
const TROUBLE = '.history-error, .chat-notice.is-error, .inline-error';
/** What the agent does now, said by Milo: the first word at once, how long it takes after a few seconds. */
function Says({ work }: { work: Work }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const words = work.state === 'stopping' ? 'Stopping' : work.state === 'asks' ? 'Waits for you' : plainly(work.doing).words;
  const from = work.waitsSince ?? work.startedAt;
  const long = from && Date.now() - Date.parse(from) >= 3000;
  return (
    <p className={`milo-says is-${work.state}`} title={work.doing}>
      <span key={words}>{words}</span>
      {long && <small>{since(from!)}</small>}
      {work.state !== 'asks' && <i aria-hidden="true"><b /><b /><b /></i>}
    </p>
  );
}
/** What he does for an agent at work. */
export function partFor(work: Work | null): Lasting {
  if (!work) return 'idle';
  if (work.state === 'asks') return 'asking';
  if (work.state === 'answering') return 'answering';
  if (work.state === 'working') return /\b(test|check|lint|verif)/i.test(work.doing) ? 'testing' : 'building';
  return 'thinking';
}

/** Milo in a conversation: he watches you write, sees your message off, waits with you, and is glad or sad with you. */
export function Sitter({ chatId, size = 4, home = false, className = 'milo-sitter' }: { chatId: string; size?: number; /** On an empty page, where he is the star. */ home?: boolean; className?: string }) {
  const homeSize = useHomeSize();
  const work = useWork(chatId);
  const [asleep, setAsleep] = useState(false);
  const [act, react] = useActor(work ? partFor(work) : asleep ? 'sleeping' : 'idle');
  const spot = useRef<HTMLDivElement>(null);
  const had = useRef(work);
  const latest = useRef(react);
  latest.current = react;
  const resting = useRef(asleep);
  resting.current = asleep;
  const panel = () => spot.current?.closest('.opencode-panel, .chat-view');
  const trouble = () => panel()?.querySelectorAll(TROUBLE).length || 0;
  const known = useRef(0);
  /** Glad, unless something new says that it went wrong. It shows a moment after the work ends. */
  const look = (glad: boolean, ms: number) =>
    setTimeout(() => {
      const now = trouble();
      if (now > known.current) latest.current('failed');
      else if (glad) latest.current('done');
      known.current = now;
    }, ms);
  useEffect(() => {
    const before = had.current;
    had.current = work;
    if (!before && work) known.current = trouble();
    if (before && work?.state === 'stopping' && before.state !== 'stopping') react('stopped');
    if (!before || work) return;
    const t = look(before.state !== 'stopping', 350);
    return () => clearTimeout(t);
  }, [work]);
  useEffect(() => {
    // The panel around him holds the message box, wherever he stands himself.
    const around = panel();
    if (!around) return;
    known.current = trouble();
    let rest: ReturnType<typeof setTimeout>;
    let refused: ReturnType<typeof setTimeout>;
    const written = new WeakMap<HTMLTextAreaElement, string>();
    const wake = () => {
      if (resting.current) latest.current('awake');
      setAsleep(false);
      clearTimeout(rest);
      rest = setTimeout(() => setAsleep(true), REST_MS);
    };
    const typed = (e: Event) => {
      if (!(e.target instanceof HTMLTextAreaElement) || !around.contains(e.target)) return;
      wake();
      latest.current(readTyping(written.get(e.target) ?? '', e.target.value));
      written.set(e.target, e.target.value);
    };
    const sent = (e: Event) => {
      const box = (e.target as HTMLElement).querySelector('textarea');
      if (!box?.value.trim()) return;
      wake();
      written.delete(box);
      latest.current('send');
      clearTimeout(refused);
      refused = look(false, 1500);
    };
    const files = () => {
      const now = around.querySelectorAll('.attachment-chip').length;
      if (now > had.length) latest.current('attach');
      had.length = now;
    };
    const had = { length: around.querySelectorAll('.attachment-chip').length };
    const chips = new MutationObserver(files);
    const slot = around.querySelector('.attachment-slot');
    if (slot) chips.observe(slot, { childList: true, subtree: true });
    // After React: a change of state before it has read the box would draw the box with its old text, and the new letters were gone.
    document.addEventListener('input', typed);
    around.addEventListener('submit', sent, true);
    around.addEventListener('pointerdown', wake);
    wake();
    const hello = className === 'milo-host' ? setTimeout(() => latest.current('hello'), 500) : undefined;
    return () => {
      clearTimeout(rest);
      clearTimeout(refused);
      clearTimeout(hello);
      chips.disconnect();
      document.removeEventListener('input', typed);
      around.removeEventListener('submit', sent, true);
      around.removeEventListener('pointerdown', wake);
    };
  }, []);
  return (
    <div className={className} ref={spot}>
      {work && !home && className === 'milo-sitter' && <Says work={work} />}
      <Milo size={home ? homeSize : size} {...act} />
    </div>
  );
}
