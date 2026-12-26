import { useEffect, useRef, useState } from 'react';
import { isStill } from './Milo';
import type { Look, Move } from './sprite';

export type Act = { move: Move; look?: Look };
const act = (move: Move, look?: Look): Act => (look ? { move, look } : { move });

/** What goes on around him for a while. He changes what he does about it now and then. */
const LASTING = {
  idle: [act('idle')],
  thinking: [act('think'), act('think', 'graduate'), act('read', 'glasses'), act('coffee'), act('juggle'), act('think', 'beret'), act('puzzled')],
  answering: [act('run'), act('run', 'cap'), act('deliver'), act('sing', 'headphones'), act('run', 'scarf'), act('talk', 'bow')],
  building: [act('build'), act('laptop'), act('laptop', 'headphones'), act('build', 'cap'), act('laptop', 'glasses'), act('write', 'helmet')],
  testing: [act('test'), act('test', 'detective'), act('test', 'glasses'), act('write', 'detective')],
  asking: [act('ask'), act('wave'), act('ask', 'bow'), act('puzzled'), act('wave', 'cap')],
  sleeping: [act('sleep'), act('sleep', 'nightcap'), act('sleep', 'nightcap'), act('sleep', 'scarf')],
  planning: [act('plan'), act('plan', 'glasses'), act('write', 'beret'), act('write', 'graduate')],
  handing: [act('deliver'), act('deliver', 'cap'), act('run', 'helmet'), act('deliver', 'chef')],
  judging: [act('test', 'glasses'), act('write', 'graduate'), act('test', 'detective'), act('write', 'glasses')],
  meeting: [act('talk'), act('wave'), act('talk', 'bow'), act('coffee'), act('talk', 'cap'), act('puzzled'), act('read', 'glasses')],
  talking: [act('talk'), act('talk', 'bow'), act('wave'), act('talk', 'glasses')],
  ready: [act('idle', 'crown'), act('idle', 'party'), act('coffee', 'shades'), act('sing')],
};
/** What happens in one moment, and how long he shows it. */
const SHORT = {
  typing: [1000, act('laptop'), act('typing'), act('write'), act('laptop', 'cap'), act('laptop', 'headphones'), act('write', 'beret'), act('laptop', 'glasses'), act('typing', 'shades'), act('laptop', 'chef')],
  erase: [1500, act('sweep'), act('shock'), act('sweep', 'cap'), act('puzzled')],
  wondering: [1500, act('puzzled'), act('puzzled', 'detective'), act('think', 'graduate')],
  attach: [1900, act('read'), act('read', 'glasses'), act('test', 'detective'), act('shock')],
  send: [1900, act('plane'), act('salute', 'helmet'), act('run', 'cap'), act('plane', 'shades'), act('deliver'), act('wave'), act('salute', 'cap'), act('run', 'scarf')],
  done: [2600, act('yay'), act('dance'), act('love'), act('yay', 'party'), act('dance', 'headphones'), act('sing', 'bow'), act('juggle', 'party'), act('yay', 'crown'), act('dance', 'shades'), act('love', 'flower')],
  failed: [3600, act('cry'), act('cry', 'scarf'), act('dizzy'), act('shock'), act('cry', 'cap')],
  impressed: [1900, act('yay'), act('wave', 'party'), act('love'), act('dance')],
  chosen: [2200, act('salute', 'crown'), act('yay', 'crown'), act('wave', 'crown')],
  stopped: [1900, act('salute'), act('coffee'), act('puzzled'), act('sweep')],
  hello: [2200, act('wave'), act('wave', 'cap'), act('wave', 'bow'), act('talk', 'flower'), act('salute', 'crown')],
  awake: [1700, act('stretch'), act('stretch', 'nightcap'), act('coffee')],
  alone: [3400, act('stretch'), act('coffee'), act('read'), act('juggle'), act('dance', 'headphones'), act('sing'), act('sweep'), act('wave', 'flower'), act('write', 'beret'), act('read', 'glasses'), act('idle', 'shades')],
} satisfies Record<string, [number, ...Act[]]>;
export type Lasting = keyof typeof LASTING;
export type Short = keyof typeof SHORT;
export const REACTIONS: Record<Lasting | Short, Act[]> = { ...LASTING, ...(Object.fromEntries(Object.entries(SHORT).map(([k, [, ...acts]]) => [k, acts as Act[]])) as Record<Short, Act[]>) };

/** Every variant comes up before one comes again, in a new order each time, and never twice in a row. */
const bags = new Map<string, Act[]>();
const last = new Map<string, Act>();
export function pick(what: Lasting | Short, random = Math.random): Act {
  const all = REACTIONS[what];
  let bag = bags.get(what);
  if (!bag?.length) {
    bag = all.map((a) => [random(), a] as const).sort((a, b) => a[0] - b[0]).map(([, a]) => a);
    if (all.length > 1 && bag.at(-1) === last.get(what)) bag.unshift(bag.pop()!);
    bags.set(what, bag);
  }
  const next = bag.pop()!;
  last.set(what, next);
  return next;
}

const CHANGE_MS = 11_000;
/** A pause in writing after which he starts on something new. */
const PAUSE_MS = 6000;
/** Someone who writes for this long sees him change, too. */
const LONG_MS = 25_000;

/**
 * Milo as an actor: what lasts is his part, and `react` lets him answer something that just happened.
 * With reduced motion he still takes different poses, but only when something happens.
 */
export function useActor(lasting: Lasting): [Act, (what: Short) => void] {
  const [part, setPart] = useState(() => ({ lasting, act: pick(lasting) }));
  const [moment, setMoment] = useState<Act | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const writing = useRef({ act: null as Act | null, since: 0, until: 0 });
  const until = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const react = (what: Short) => {
    const now = Date.now();
    let next: Act;
    if (what === 'typing') {
      // Something bigger, such as a send, is not cut short by the next letter.
      if (now < until.current) return;
      const w = writing.current;
      if (!w.act || now - w.until > PAUSE_MS || now - w.since > LONG_MS) writing.current = { act: pick('typing'), since: now, until: now };
      writing.current.until = now;
      next = writing.current.act!;
    } else {
      next = pick(what);
      until.current = now + Math.min(1200, SHORT[what][0]);
    }
    clearTimeout(timer.current);
    setMoment(next);
    timer.current = setTimeout(() => setMoment(null), SHORT[what][0]);
  };
  const latest = useRef(react);
  latest.current = react;
  useEffect(() => {
    if (part.lasting !== lasting) setPart({ lasting, act: pick(lasting) });
    let t: ReturnType<typeof setTimeout>;
    const again = () => {
      t = setTimeout(() => {
        if (!isStill() && document.visibilityState === 'visible') {
          if (lasting === 'idle') latest.current('alone');
          else setPart({ lasting, act: pick(lasting) });
        }
        again();
      }, CHANGE_MS * (0.8 + Math.random() * (lasting === 'idle' ? 1.4 : 0.5)));
    };
    again();
    return () => clearTimeout(t);
  }, [lasting]);
  return [moment || part.act, react];
}

/** What changed in the message box, as something to react to. */
export function readTyping(before: string, now: string): Short {
  if (before.length - now.length >= 12) return 'erase';
  if (now.length > before.length && /\?\s*$/.test(now) && !/\?\s*$/.test(before)) return 'wondering';
  return 'typing';
}
