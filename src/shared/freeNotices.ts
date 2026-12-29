import { ONLINE_SOURCES } from './freeSources';

/** When the key of a service runs out. Milo keeps this date and never the key. */
export type KeyDate = {
  service: string;
  /** Null: the user said that it never does. */
  ends: string | null;
  /** Who said so: the key itself, the service, or the user. */
  from: 'key' | 'service' | 'user';
};
/** Days before the end at which Milo reminds. 0: it is over. `refused`: the service said no to the key while it was used. `ask`: its keys end, and nobody told Milo when this one does. */
export type KeyStage = 7 | 1 | 0 | 'refused' | 'ask';
export type KeyNotice = { service: string; name: string; ends: string | null; stage: KeyStage };
/** The words of a service about its free use, or about what it does with the text, are not the same as before. */
export type TermsNews = { service: string; name: string; what: 'terms' | 'privacy'; url: string; at: string };
export type FreeNotices = { keys: KeyNotice[]; terms: TermsNews[] };

/** Their keys run out unless the user chose otherwise, and Milo cannot read the day from a key that OpenCode already has. */
export const KEYS_END = ['kilo', 'nvidia'];
const DAY = 24 * 60 * 60_000;
export function stageOf(ends: string | null, now: number): Exclude<KeyStage, 'refused' | 'ask'> | null {
  const left = ends ? Date.parse(ends) - now : NaN;
  return Number.isNaN(left) || left > 7 * DAY ? null : left <= 0 ? 0 : left <= DAY ? 1 : 7;
}
export const nameOfService = (id: string) => ONLINE_SOURCES.find((s) => s.id === id)?.name || id;
/** The end of the day that the user chose, where they are. */
export const endOfDay = (day: string) => new Date(`${day}T23:59:59`).toISOString();
export const dayIn = (days: number, now = Date.now()) => {
  const d = new Date(now + days * DAY);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export function keyWords(n: KeyNotice, now = Date.now()): string {
  if (n.stage === 'refused') return `${n.name} does not accept your key any more`;
  if (n.stage === 'ask') return `When does your ${n.name} key run out?`;
  if (n.stage === 0) return `Your ${n.name} key has run out`;
  const days = Math.ceil((Date.parse(n.ends!) - now) / DAY);
  return `Your ${n.name} key runs out ${days <= 1 ? 'within a day' : `in ${days} days`}`;
}
export const termsWords = (n: TermsNews) => `${n.name} changed its ${n.what === 'terms' ? 'terms' : 'privacy rules'}`;
