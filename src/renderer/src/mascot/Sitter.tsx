import { useEffect, useRef, useState } from 'react';
import type { Work } from '../work';
import { useWork } from '../work';
import { Milo, useMoment, type Move } from './Milo';

const REST_MS = 3 * 60_000;
/** What he does for an agent at work. */
export function moveFor(work: Work | null): Move {
  if (!work) return 'idle';
  if (work.state === 'asks') return 'ask';
  if (work.state === 'answering') return 'run';
  if (work.state === 'working') return /\b(test|check|lint|verif)/i.test(work.doing) ? 'test' : 'build';
  return 'think';
}

/** Milo in a conversation: he watches you type, waits with you, runs while the answer arrives and is glad when it is there. */
export function Sitter({ chatId, size = 4, className = 'milo-sitter' }: { chatId: string; size?: number; className?: string }) {
  const work = useWork(chatId);
  const [moment, play] = useMoment();
  const [asleep, setAsleep] = useState(false);
  const spot = useRef<HTMLDivElement>(null);
  const had = useRef(work);
  useEffect(() => {
    if (had.current && !work && had.current.state !== 'stopping') play('yay', 1700);
    had.current = work;
  }, [work]);
  useEffect(() => {
    // The panel around him holds the message box, wherever he stands himself.
    const panel = spot.current?.closest('.opencode-panel, .chat-view');
    if (!panel) return;
    let rest: ReturnType<typeof setTimeout>;
    const wake = () => {
      setAsleep(false);
      clearTimeout(rest);
      rest = setTimeout(() => setAsleep(true), REST_MS);
    };
    const typed = (e: Event) => {
      if (!(e.target instanceof HTMLTextAreaElement)) return;
      play('typing', 900);
      wake();
    };
    panel.addEventListener('input', typed);
    panel.addEventListener('pointerdown', wake);
    wake();
    return () => {
      clearTimeout(rest);
      panel.removeEventListener('input', typed);
      panel.removeEventListener('pointerdown', wake);
    };
  }, []);
  return (
    <div className={className} ref={spot}>
      <Milo size={size} move={work?.state === 'asks' ? 'ask' : moment || (work ? moveFor(work) : asleep ? 'sleep' : 'idle')} />
    </div>
  );
}
