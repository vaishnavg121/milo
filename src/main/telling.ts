import { randomUUID } from 'node:crypto';
import type { HomeUsage } from '../shared/home';
import type { RoutinesForPhone } from '../shared/routines';
import { quietAt, tellsOn, type PhoneTell, type TellKind } from '../shared/tells';
import type { Repository } from './database';

const NEWS = 'tells.phone';
const LIMITS = 'tells.limits';
const NEAR = 90;
const MOST = 30;
/** Somebody who has not touched the computer for so long may be elsewhere, with Milo still in front. */
export const AWAY_S = 120;

export type Telling = {
  /** `always`: about something the user is doing right now, which no setting holds back. */
  kind: TellKind | 'always';
  title: string;
  text: string;
  chatId?: string;
  /** Something waits for the user: it comes through quiet hours too. */
  asks?: boolean;
  failed?: boolean;
  page?: 'videos';
};
type Deps = {
  /** The user has Milo in front of them. */
  watching: () => boolean;
  idle: () => number;
  /** Conversations where somebody waits for the user right now. */
  waiting: () => string[];
  now?: () => Date;
};

/** Decides who hears of what: this computer, the phone, both or nobody. */
export class Tells {
  constructor(private repo: Pick<Repository, 'setting' | 'saveSetting' | 'preferences'>, private deps: Deps) {}
  private now = () => this.deps.now?.() || new Date();

  /** Whether the computer shows it. What a phone should hear is kept until it asks. */
  take(t: Telling): boolean {
    const p = this.repo.preferences();
    const watching = this.deps.watching();
    // Routines keep their own news for the phone.
    if (t.kind !== 'always' && t.kind !== 'routines' && tellsOn(p, 'phone', t.kind) && (!watching || this.deps.idle() >= AWAY_S)) {
      const one: PhoneTell = {
        id: randomUUID(), at: this.now().toISOString(), tell: t.kind, kind: t.asks ? 'asks' : t.failed ? 'failed' : 'ready', title: t.title, text: t.text,
        ...(t.chatId ? { chatId: t.chatId } : {}), ...(t.page ? { page: t.page } : {}), ...(t.asks && t.chatId ? { ask: t.chatId } : {}),
      };
      this.repo.saveSetting(NEWS, [...this.repo.setting<PhoneTell[]>(NEWS, []), one].slice(-MOST));
    }
    if (watching) return false;
    return t.kind === 'always' || (tellsOn(p, 'computer', t.kind) && (Boolean(t.asks) || !quietAt(p, this.now())));
  }

  /** What a phone may tell now. In quiet hours the rest waits, and comes when they are over. */
  forPhone(routines: RoutinesForPhone): RoutinesForPhone {
    const p = this.repo.preferences();
    const quiet = quietAt(p, this.now());
    const waiting = new Set(this.deps.waiting());
    const more = this.repo.setting<PhoneTell[]>(NEWS, []).filter((n) => tellsOn(p, 'phone', n.tell) && (n.ask ? waiting.has(n.ask) : !quiet));
    const since = this.repo.setting<string>('tells.routinesSince', '');
    const own = tellsOn(p, 'phone', 'routines');
    return {
      news: own ? routines.news.filter((n) => n.at > since && (n.kind === 'asks' || !quiet)) : [],
      asks: [...routines.asks, ...new Set(more.flatMap((n) => n.ask || []))],
      due: own && !quiet ? routines.due : [],
      more,
      silent: p.tells?.sound === false,
    };
  }
  /** After a change of the settings: what a phone was not told while it was off is old by now. */
  changed(before: boolean) {
    if (!before && tellsOn(this.repo.preferences(), 'phone', 'routines')) this.repo.saveSetting('tells.routinesSince', this.now().toISOString());
  }

  /** Whether anybody wants to hear of limits. Otherwise nobody needs to ask the services. */
  get wantsLimits() {
    const p = this.repo.preferences();
    return tellsOn(p, 'computer', 'limits') || tellsOn(p, 'phone', 'limits');
  }
  /** What is new in these readings: each limit is told once when it is nearly used up, and once when it is back. */
  limits(accounts: HomeUsage[], name: (a: HomeUsage) => string): { title: string; text: string }[] {
    const told = this.repo.setting<Record<string, string>>(LIMITS, {});
    const now = this.now().getTime();
    const out: { title: string; text: string }[] = [];
    for (const a of accounts)
      for (const l of a.limits) {
        const key = `${a.runtime}/${a.route}/${l.label}`;
        const used = l.reached ? 100 : l.usedPercent;
        if (used !== null && used >= NEAR && (!l.resetsAt || Date.parse(l.resetsAt) > now)) {
          if (!told[key]) out.push({ title: used >= 100 ? `${name(a)} is at its limit` : `${name(a)} is nearly used up`, text: `${l.label}: ${used >= 100 ? 'used up' : `${Math.round(used)}% used`}.` });
          told[key] = l.resetsAt || told[key] || new Date(now + 5 * 3600_000).toISOString();
        } else if (told[key] && used !== null && used < NEAR) {
          delete told[key];
          out.push({ title: `${name(a)} is back`, text: `${l.label}: ${Math.round(used)}% used.` });
        }
      }
    // Claude Code says nothing between its answers, so its limit is back when its time has come.
    for (const [key, at] of Object.entries(told)) {
      const a = accounts.find((x) => key.startsWith(`${x.runtime}/${x.route}/`));
      if (Date.parse(at) > now) continue;
      delete told[key];
      if (a) out.push({ title: `${name(a)} is back`, text: `${key.split('/').at(-1)}: it began again.` });
    }
    this.repo.saveSetting(LIMITS, told);
    return out;
  }
}
