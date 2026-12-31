import type { Preferences } from './contracts';

/** What Milo tells about, on the computer and on the phone. */
export const TELLS = [
  { id: 'asks', name: 'An agent asks you something', about: 'A question, or a yes that it needs to go on' },
  { id: 'finished', name: 'An agent is finished', about: 'In Chat and Work' },
  { id: 'project', name: 'A Milo project', about: 'Finished, stuck, or waiting for you' },
  { id: 'routines', name: 'Routines', about: 'Something new, or a post that waits for your yes' },
  { id: 'videos', name: 'Videos', about: 'The script is ready to read, or the film is done' },
  { id: 'limits', name: 'Limits', about: 'A plan is nearly used up, or it is back' },
  { id: 'version', name: 'News about Milo', about: 'A new version, or a free model that changed' },
] as const;
export type TellKind = (typeof TELLS)[number]['id'];
export type TellPlace = 'computer' | 'phone';
export type TellSettings = {
  computer?: Partial<Record<TellKind, boolean>>;
  phone?: Partial<Record<TellKind, boolean>>;
  /** From when to when only questions come through, as “23:00”. Null: always everything. */
  quiet?: { from: string; to: string } | null;
  sound?: boolean;
};
const OFF: Record<TellPlace, readonly TellKind[]> = { computer: ['limits'], phone: ['finished', 'limits', 'version'] };

type Has = Pick<Preferences, 'notifications' | 'tells'>;
export const tellsOn = (p: Has, place: TellPlace, kind: TellKind) =>
  // Whoever switched all of them off in an older Milo keeps them off on the computer.
  p.tells?.[place]?.[kind] ?? (place === 'computer' && p.notifications === false ? false : !OFF[place].includes(kind));
export function quietAt(p: Has, at = new Date()) {
  const q = p.tells?.quiet;
  if (!q || q.from === q.to) return false;
  const now = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  return q.from < q.to ? now >= q.from && now < q.to : now >= q.from || now < q.to;
}

/** One thing that a phone hears of, beside its routines. */
export type PhoneTell = { id: string; at: string; tell: TellKind; kind: 'ready' | 'failed' | 'asks'; title: string; text: string; chatId?: string; page?: 'videos'; /** It goes away once this is over. */ ask?: string };
