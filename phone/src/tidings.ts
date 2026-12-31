import type { RoutineNews, RoutinesForPhone } from '../../src/shared/routines';
import type { PhoneTell } from '../../src/shared/tells';
import { placeOf } from './homeScreen';

/**
 * What the phone tells of agents, videos and routines while Milo is closed. Android starts widgetPage.ts about every half hour; that asks
 * the computer, and this decides what is new. Nobody else is in between. MiloNews.java only shows it.
 */
export type NewsKept = {
  /** What was told, or was there before the user wanted to be told. */
  told: string[];
  /** Notifications about a question, with its number: they go away when it is answered on the computer. */
  asks: { id: string; ask: string }[];
  /** When a result should be known. Kept here, because a computer that is off cannot say it. */
  due: { id: string; at: string }[];
  /** The user was told that the computer stays silent. Once is enough until it answers again. */
  silent: boolean;
};
export type Notice = { id: string; title: string; text: string; go: string; silent?: boolean };
export type Told = { kept: NewsKept; show: Notice[]; /** Notifications that are over. */ gone: string[] };

/** A result that comes a little late is no reason to worry anybody. */
const GRACE_MS = 60 * 60_000;
const SILENT = 'silent';
const PLAIN: Record<RoutineNews['kind'], string> = { ready: 'Your routine is done', failed: 'A routine did not work', asks: 'Milo needs you' };

export function readKept(text: string | null | undefined): NewsKept | null {
  try {
    const k = JSON.parse(text || 'null') as NewsKept | null;
    return k && Array.isArray(k.told) && Array.isArray(k.asks) && Array.isArray(k.due) ? k : null;
  } catch {
    return null;
  }
}
const PLAIN_TELL = { ready: 'Milo has news for you', failed: 'Something did not work', asks: 'Milo needs you' } as const;
export function tellNotice(n: PhoneTell, words: boolean): Notice {
  return { id: n.id, title: words ? n.title : PLAIN_TELL[n.kind], text: words ? n.text : 'Tap to open Milo.', go: n.chatId ? placeOf.chat(n.chatId) : placeOf.page(n.page || 'home') };
}
/** `words`: what it is about may stand on the lock screen too. Without them anybody may read it. */
export function notice(n: RoutineNews, words: boolean): Notice {
  return { id: n.id, title: words ? n.title : PLAIN[n.kind], text: words ? n.text : 'Tap to open Milo.', go: placeOf.routine(n.routineId) };
}
/** The computer answered. The first time nothing is told: the user just switched this on. */
export function take(kept: NewsKept | null, got: RoutinesForPhone, words: boolean): Told {
  const known = new Set(kept?.told);
  const open = new Set(got.asks);
  const all: (RoutineNews | PhoneTell)[] = [...got.news, ...(got.more || [])];
  const fresh = kept ? all.filter((n) => !known.has(n.id)) : [];
  const over = (kept?.asks || []).filter((a) => !open.has(a.ask));
  return {
    kept: {
      told: [...(kept?.told || []), ...all.filter((n) => !known.has(n.id)).map((n) => n.id)].slice(-80),
      asks: [...(kept?.asks || []).filter((a) => open.has(a.ask)), ...fresh.flatMap((n) => (n.ask ? [{ id: n.id, ask: n.ask }] : []))],
      due: got.due, silent: false,
    },
    show: fresh.map((n) => ({ ...('tell' in n ? tellNotice(n, words) : notice(n, words)), ...(got.silent ? { silent: true } : {}) })),
    gone: [...over.map((a) => a.id), ...(kept?.silent ? [SILENT] : [])],
  };
}
/** The computer cannot be reached. That matters only once a result should have been there. */
export function silence(kept: NewsKept | null, now = Date.now()): Told | null {
  if (!kept || kept.silent || !kept.due.some((d) => Date.parse(d.at) + GRACE_MS < now)) return null;
  return {
    kept: { ...kept, silent: true }, gone: [],
    show: [{ id: SILENT, title: 'Your routine has not reported', text: 'This phone cannot reach your computer. The result may be waiting there.', go: placeOf.routine() }],
  };
}
