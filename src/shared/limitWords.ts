/** How services say that a limit is used up. */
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
export const nextDay = (now: number, provider = '') => {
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
