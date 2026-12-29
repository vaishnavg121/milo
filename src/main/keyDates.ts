import { ONLINE_SOURCES } from '../shared/freeSources';
import { KEYS_END, endOfDay, keyWords, nameOfService, stageOf, type KeyDate, type KeyNotice, type KeyStage } from '../shared/freeNotices';
import type { Repository } from './database';

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
type Kept = KeyDate & { /** The last stage that Milo told about, and the last one that the user put away. */ told?: KeyStage; read?: KeyStage };
type All = Record<string, Kept>;
const KEYS = 'free.keyDates';
const REFUSED = 'free.keyRefused';
const ASKED = 'free.keyAsked';

/** The date inside a key that carries one (a JWT). Kilo's old keys last 30 days from the day they were made. */
export function dateInKey(service: string, key: string): string | null {
  const middle = /^eyJ[\w-]+\.([\w-]+)\.[\w-]+$/.exec(key)?.[1];
  if (!middle) return null;
  try {
    const { exp, iat } = JSON.parse(Buffer.from(middle, 'base64url').toString('utf8')) as { exp?: unknown; iat?: unknown };
    const ends = typeof exp === 'number' ? exp : service === 'kilo' && typeof iat === 'number' ? iat + 30 * 24 * 3600 : null;
    return ends === null ? null : new Date(ends * 1000).toISOString();
  } catch {
    return null;
  }
}
/** Asks the services that tell a key's date. The key goes to its own service only. `null`: it never ends. `undefined`: nobody says. */
export async function dateFromService(o: { service: string; key: string; account?: string }, fetcher: Fetch): Promise<string | null | undefined> {
  const get = async (url: string) => {
    const r = await fetcher(url, { headers: { authorization: `Bearer ${o.key}` }, redirect: 'error', signal: AbortSignal.timeout(15_000) });
    return r.ok ? ((await r.json()) as any) : null;
  };
  const read = (value: unknown) => (typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : null);
  try {
    if (o.service === 'openrouter') {
      const data = (await get('https://openrouter.ai/api/v1/key'))?.data;
      return data && 'expires_at' in data ? read(data.expires_at) : undefined;
    }
    if (o.service === 'cloudflare-workers-ai') {
      // A token belongs to a user or to an account, and each is asked in its own place.
      const base = 'https://api.cloudflare.com/client/v4';
      const said = (await get(`${base}/user/tokens/verify`)) || (o.account ? await get(`${base}/accounts/${o.account}/tokens/verify`) : null);
      return said?.result?.status === 'active' ? read(said.result.expires_on) : undefined;
    }
  } catch {
    // The date is only an extra.
  }
  return undefined;
}

/** Remembers when the keys of the free services run out, and says so 7 days and 1 day before, and when it is over. */
export class KeyDates {
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private repo: Pick<Repository, 'setting' | 'saveSetting'>, private deps: { fetch: Fetch; tell: (words: string[]) => void }) {}
  private get kept() {
    return this.repo.setting<All>(KEYS, {});
  }
  private save(service: string, date: Kept | null) {
    const { [service]: _, ...others } = this.kept;
    this.repo.saveSetting(KEYS, date ? { ...others, [service]: date } : others);
  }
  all(): KeyDate[] {
    return Object.values(this.kept).map(({ service, ends, from }) => ({ service, ends, from }));
  }
  /** A service got a new key: what was known about the old one no longer counts. */
  async connected(service: string, key: string, account?: string) {
    if (!ONLINE_SOURCES.some((s) => s.id === service)) return;
    this.save(service, null);
    this.repo.saveSetting(ASKED, this.repo.setting<string[]>(ASKED, []).filter((s) => s !== service));
    this.repo.saveSetting(REFUSED, this.refusals().filter((r) => r.service !== service));
    const inside = dateInKey(service, key);
    if (inside) return this.save(service, { service, ends: inside, from: 'key' });
    const said = await dateFromService({ service, key, account }, this.deps.fetch);
    if (said !== undefined) this.save(service, { service, ends: said, from: 'service' });
  }
  /** What the user says: a day, `null` for never, or nothing known. */
  set(service: string, day: string | null | undefined) {
    this.save(service, day === undefined ? null : { service, ends: day === null ? null : endOfDay(day), from: 'user' });
  }
  private refusals() {
    return this.repo.setting<{ service: string; read?: boolean }[]>(REFUSED, []);
  }
  /** The service said no to its key while an agent worked. */
  refused(service: string) {
    if (!ONLINE_SOURCES.some((s) => s.id === service) || this.refusals().some((r) => r.service === service)) return;
    this.repo.saveSetting(REFUSED, [...this.refusals(), { service }]);
    this.deps.tell([keyWords({ service, name: nameOfService(service), ends: null, stage: 'refused' })]);
  }
  /** It worked again, so the refusal was not about the key. */
  works(service: string) {
    if (this.refusals().some((r) => r.service === service)) this.repo.saveSetting(REFUSED, this.refusals().filter((r) => r.service !== service));
  }
  /** `connected`: the services that have a key now. */
  notices(now = Date.now(), connected: string[] = []): KeyNotice[] {
    const refused = this.refusals().filter((r) => !r.read).map((r): KeyNotice => ({ service: r.service, name: nameOfService(r.service), ends: null, stage: 'refused' }));
    const dated = Object.values(this.kept).flatMap((k): KeyNotice[] => {
      const stage = stageOf(k.ends, now);
      return stage === null || stage === k.read || refused.some((r) => r.service === k.service) ? [] : [{ service: k.service, name: nameOfService(k.service), ends: k.ends, stage }];
    });
    const asked = this.repo.setting<string[]>(ASKED, []);
    const open = KEYS_END.filter((s) => connected.includes(s) && !this.kept[s] && !asked.includes(s) && !refused.some((r) => r.service === s));
    return [...refused, ...dated, ...open.map((service): KeyNotice => ({ service, name: nameOfService(service), ends: null, stage: 'ask' }))];
  }
  /** The user has seen it: the next stage speaks up again. */
  later(service: string, now = Date.now()) {
    this.repo.saveSetting(REFUSED, this.refusals().map((r) => (r.service === service ? { ...r, read: true } : r)));
    const k = this.kept[service];
    // Asked once: who puts the question away does not want to say.
    if (!k && KEYS_END.includes(service)) this.repo.saveSetting(ASKED, [...new Set([...this.repo.setting<string[]>(ASKED, []), service])]);
    const stage = k && stageOf(k.ends, now);
    if (k && stage !== null) this.save(service, { ...k, read: stage });
  }
  look(now = Date.now()) {
    const fresh = this.notices(now).filter((n) => n.stage !== 'refused' && this.kept[n.service]?.told !== n.stage);
    for (const n of fresh) this.save(n.service, { ...this.kept[n.service], told: n.stage });
    if (fresh.length) this.deps.tell(fresh.map((n) => keyWords(n, now)));
  }
  start() {
    setTimeout(() => this.look(), 60_000).unref();
    this.timer = setInterval(() => this.look(), 30 * 60_000);
    this.timer.unref();
  }
  stop() {
    if (this.timer) clearInterval(this.timer);
  }
}
