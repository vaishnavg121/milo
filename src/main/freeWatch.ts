import { FREE_ON, FREE_PLANS, freeKind, serviceOn, type FreeNews, type FreeOn } from '../shared/freeSources';
import type { AgentModel } from '../shared/agent';
import type { Repository } from './database';
import { serviceName } from './freeRests';
import type { PublicModel } from './modelCatalogue';

const DAY = 24 * 60 * 60_000;
type Known = Record<string, { name: string; free: 'price' | 'plan' }>;

/**
 * Looks once a day whether the free models that the user has still exist and still cost nothing. It reads the same
 * public list for everyone and sends nothing about the user. New terms in words cannot be seen this way.
 */
export class FreeWatch {
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(
    private repo: Pick<Repository, 'setting' | 'saveSetting'>,
    private deps: { list: () => Promise<PublicModel[]>; tell: (news: FreeNews[]) => void },
  ) {}

  /** What OpenCode offers for free now: these are the ones worth watching. */
  seen(models: Pick<AgentModel, 'providerId' | 'id' | 'name' | 'inputCost' | 'outputCost' | 'connected' | 'inProject' | 'local'>[]) {
    const plans = this.repo.setting<string[]>(FREE_PLANS, []);
    const on = this.repo.setting<FreeOn>(FREE_ON, {});
    const known = this.repo.setting<Known>('free.known', {});
    let more = false;
    for (const m of models) {
      const kind = m.inProject && !m.local && m.connected !== false ? freeKind(m, plans, on) : null;
      const id = `${m.providerId}/${m.id}`;
      if (!kind || kind === 'here' || known[id]) continue;
      known[id] = { name: m.name, free: kind === 'plan' ? 'plan' : 'price' };
      more = true;
    }
    if (more) this.repo.saveSetting('free.known', known);
  }
  get news() {
    return this.repo.setting<FreeNews[]>('free.news', []);
  }
  get looked() {
    return this.repo.setting<string | null>('free.looked', null);
  }
  read() {
    this.repo.saveSetting('free.news', []);
  }

  async look(now = Date.now()) {
    const known = this.repo.setting<Known>('free.known', {});
    if (Object.keys(known).length) {
      const list = await this.deps.list();
      const services = new Set(list.map((m) => m.providerId));
      const there = new Map(list.map((m) => [`${m.providerId}/${m.id}`, m]));
      const on = this.repo.setting<FreeOn>(FREE_ON, {});
      const at = new Date(now).toISOString();
      const fresh: FreeNews[] = [];
      for (const [model, k] of Object.entries(known)) {
        const provider = model.split('/')[0];
        // A service that the list does not have says nothing about its models.
        if (!services.has(provider)) continue;
        const m = there.get(model)?.deprecated ? undefined : there.get(model);
        const paid = m && k.free === 'price' && Boolean((m.inputCost ?? 0) > 0 || (m.outputCost ?? 0) > 0);
        if (m && !paid) continue;
        delete known[model];
        if (serviceOn(provider, on)) fresh.push({ model, name: k.name, service: serviceName(provider), what: paid ? 'paid' : 'gone', at });
      }
      if (fresh.length) {
        this.repo.saveSetting('free.known', known);
        this.repo.saveSetting('free.news', [...fresh, ...this.news.filter((n) => !fresh.some((f) => f.model === n.model))].slice(0, 30));
        this.deps.tell(fresh);
      }
    }
    this.repo.saveSetting('free.looked', new Date(now).toISOString());
  }
  /** `also`: what else is looked at once a day. */
  start(also: () => Promise<unknown> = async () => {}) {
    const due = () => {
      if (Date.now() - Date.parse(this.looked || '1970-01-01') <= DAY) return;
      void this.look().catch(() => {});
      void also().catch(() => {});
    };
    setTimeout(due, 90_000).unref();
    this.timer = setInterval(due, 60 * 60_000);
    this.timer.unref();
  }
  stop() {
    if (this.timer) clearInterval(this.timer);
  }
}
