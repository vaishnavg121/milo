import type { ConnectionIssue } from '../shared/connections';
import { ONLINE_SOURCES, type RestingService } from '../shared/freeSources';
import type { Repository } from './database';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export type Limit = { kind: 'quota' | 'rate-limit' | 'billing'; /** When it says that it goes on. */ until: number | null };

/** “14m24s”, “1h2m3.5s”, “35 seconds”, “2 hours”. */
function spanOf(text: string): number | null {
  let ms = 0;
  for (const [, n, unit] of text.matchAll(/(\d+(?:\.\d+)?)\s*(ms|milliseconds?|d(?:ays?)?|h(?:ours?|rs?)?|m(?:in(?:ute)?s?)?|s(?:ec(?:ond)?s?)?)(?![a-z])/gi)) {
    const u = unit.toLowerCase();
    ms += Number(n) * (u.startsWith('ms') || u.startsWith('milli') ? 1 : u.startsWith('d') ? 24 * HOUR : u.startsWith('h') ? HOUR : u.startsWith('m') ? MINUTE : 1000);
  }
  return ms || null;
}
/** Most free plans count by the day in universal time; Google counts by the day in California. */
const nextDay = (now: number, provider = '') => {
  const shift = provider === 'google' ? 8 * HOUR : 0;
  return (Math.floor((now - shift) / (24 * HOUR)) + 1) * 24 * HOUR + shift + MINUTE;
};

/**
 * Whether a service refused because a limit is used up, in the words of the services themselves. Null: it is something
 * else, and says something about the model.
 */
export function limitOf(message: string, now = Date.now(), provider = ''): Limit | null {
  // Too large for one minute's allowance: waiting does not help this model.
  if (/request (?:is )?too large|reduce (?:your|the) (?:message|prompt)|context.?length/i.test(message)) return null;
  const said = /(?:try again|retry|retry after|again|resets?|available)(?: again)?\s+(?:in|after)\s+((?:\d+(?:\.\d+)?\s*[a-z]+[\s,]*)+)/i.exec(message);
  const span = said ? spanOf(said[1]) : null;
  if (/insufficient (?:balance|funds|credits?)|payment required|\b402\b|credits? (?:exhausted|depleted)|out of credits/i.test(message)) return { kind: 'billing', until: null };
  if (/per.?day|daily|\bRPD\b|\bTPD\b/i.test(message)) return { kind: 'quota', until: span && span > 5 * MINUTE ? now + span : nextDay(now, provider) };
  const limited = /\b429\b|rate.?limit|too many requests|concurren/i.test(message);
  if (/quota|free.?usage|usage.?limit|usage exceeded|limit (?:is )?(?:used up|exhausted)/i.test(message)) {
    // “You exceeded your current quota. Please retry in 30 seconds” is only the limit for one minute.
    if (span !== null && span <= 5 * MINUTE) return { kind: 'rate-limit', until: now + span };
    return { kind: 'quota', until: span ? now + span : null };
  }
  if (limited) return span && span > 5 * MINUTE ? { kind: 'quota', until: now + span } : { kind: 'rate-limit', until: span ? now + span : null };
  return null;
}
/** The service is overloaded: no limit, and no fault of the model. */
export const isBusy = (message: string) => /\b50[23]\b|overloaded|high demand|temporarily unavailable|at capacity|no instances? available/i.test(message);
/** Nobody was there to answer, such as a local program that is switched off, or a model that the service does not give out now. That says nothing about the model either. */
export const isAway = (message: string) => /connection ?refused|unable to connect|econn(?:refused|reset)|enotfound|fetch failed|network error|provider returned error|not found for account|no (?:allowed )?(?:endpoints|providers) (?:found|available)/i.test(message);

export function limitIssue(message: string, limit: Limit): ConnectionIssue {
  return { kind: limit.kind, title: limit.kind === 'rate-limit' ? 'Request rate limited' : 'Free limit reached', message, status: null, retryAfterSeconds: null, resetAt: limit.until ? new Date(limit.until).toISOString() : null };
}

type Rest = { until: string; at: number; times: number; kind: Limit['kind']; /** When it would have ended, had the user not asked for another try. */ due?: string };
const KEY = 'free.rests';

/**
 * Free services that rest because their limit is used up. A limit counts for the whole service, so all of its models
 * rest, and everything else goes on. It is kept over a restart, for every project.
 */
export class FreeRests {
  constructor(private repo: Pick<Repository, 'setting' | 'saveSetting'>) {}
  private all() {
    return this.repo.setting<Record<string, Rest>>(KEY, {});
  }
  /** `model` is “service/model”. */
  until(model: string, now = Date.now()): string | null {
    const rest = this.all()[model.split('/')[0]];
    return rest && Date.parse(rest.until) > now ? rest.until : null;
  }
  /** Rests the service of this model. Without a time from the service, each refusal in a row makes the rest longer. */
  rest(model: string, issue: Pick<ConnectionIssue, 'kind' | 'resetAt'>, now = Date.now()): string {
    const provider = model.split('/')[0];
    const all = this.all();
    const kind = issue.kind as Limit['kind'];
    // Several agents hear of the same limit at once: that is one refusal. So is a try before its time.
    const before = all[provider];
    const times = before && before.kind === kind && now - Date.parse(before.until) < 24 * HOUR ? before.times + (now - before.at > 30_000 && !(before.due && now < Date.parse(before.due)) ? 1 : 0) : 1;
    // OpenCode's own service gave more after about twenty minutes, so the first rest is short.
    const grown = kind === 'billing' ? 6 * HOUR : kind === 'quota' ? Math.min(6 * HOUR, 20 * MINUTE * 3 ** (times - 1)) : Math.min(30, 2 ** times) * MINUTE;
    // A plan that counts by the day is open again when the day changes, whatever the growing rest says.
    const until = issue.resetAt ? Math.max(Date.parse(issue.resetAt), now + 5000) : kind === 'quota' ? Math.min(now + grown, nextDay(now, provider)) : now + grown;
    all[provider] = { until: new Date(until).toISOString(), at: now, times, kind };
    this.repo.saveSetting(KEY, all);
    return all[provider].until;
  }
  /** The user wants another try now. How often it refused is remembered, and this try does not count. */
  tryNow(now = Date.now()) {
    const all = this.all();
    for (const rest of Object.values(all)) if (Date.parse(rest.until) > now) Object.assign(rest, { due: rest.until, until: new Date(now).toISOString() });
    this.repo.saveSetting(KEY, all);
  }
  /** It answered a turn that began then: the next refusal is a first one again. Another agent may have met the limit since. */
  works(model: string, began = Date.now()) {
    const all = this.all();
    const provider = model.split('/')[0];
    if (!all[provider] || all[provider].at >= began) return;
    delete all[provider];
    this.repo.saveSetting(KEY, all);
  }
  list(now = Date.now()): RestingService[] {
    return Object.entries(this.all()).filter(([, r]) => Date.parse(r.until) > now).map(([id, r]) => ({ id, name: serviceName(id), until: r.until, why: r.kind === 'billing' ? 'It asks for credit' : r.kind === 'quota' ? 'Free limit used up' : 'Too many requests' }));
  }
}
export const serviceName = (id: string) => (id === 'opencode' ? 'OpenCode' : ONLINE_SOURCES.find((s) => s.id === id)?.name || id);
