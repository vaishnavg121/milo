import type { HomeAgent, HomeUsage, UsageView } from '../shared/home';
import { hasAccounts, isPlanRoute, runtimeLabel } from '../shared/runtimes';
import { nowDoing } from './autoOpenCode';
import type { AgentService } from './agentService';
import type { AutoService } from './autoService';
import type { CliRuntimeService } from './cliRuntimeService';
import type { Repository } from './database';
import type { TeamService } from './teamService';

type Deps = {
  cli: Pick<CliRuntimeService, 'activeRuns' | 'live' | 'namedAccounts' | 'lastSignedIn' | 'status'>;
  auto: () => Pick<AutoService, 'atWork'>;
  team: () => Pick<TeamService, 'atWork'>;
  openCode: () => ReturnType<AgentService['activeTurn']>;
  /** The conversation's project folder, to shorten paths in what an agent does. */
  root: (chatId: string) => string | null;
};

/** What the widgets on Milo's home show. It only reads what Milo knows; it starts no turn and uses no plan. */
export class HomeService {
  constructor(private repo: Pick<Repository, 'chat' | 'setting'>, private deps: Deps) {}

  private title(chatId: string) {
    try {
      return this.repo.chat(chatId).chat.title;
    } catch {
      return 'Conversation';
    }
  }
  private parent = (kind: 'auto' | 'team' | 'sidechat', id: string) => this.repo.setting<string | null>(`${kind}.parent/${id}`, null);

  agents(): HomeAgent[] {
    const rows: HomeAgent[] = [...this.deps.auto().atWork(), ...this.deps.team().atWork()].map((a) => ({ ...a, title: this.title(a.chatId) }));
    for (const r of this.deps.cli.activeRuns()) {
      // Those of a project or a team are in the list already.
      if (this.parent('auto', r.chatId) || this.parent('team', r.chatId)) continue;
      const asks = r.approvals + r.questions > 0;
      if (!r.running && !asks) continue;
      const chatId = this.parent('sidechat', r.chatId) || r.chatId;
      rows.push({ chatId, key: r.chatId, title: this.title(chatId), runtime: r.runtime, who: runtimeLabel[r.runtime], doing: nowDoing(this.deps.cli.live(r.chatId)?.doing, this.deps.root(r.chatId)) || '', asks });
    }
    const oc = this.deps.openCode();
    if (oc) rows.push({ chatId: oc.chatId, key: oc.chatId, title: oc.title, runtime: 'opencode', who: 'OpenCode', doing: '', asks: oc.state === 'permission' });
    // Whoever waits for the user comes first.
    return rows.sort((a, b) => Number(b.asks) - Number(a.asks));
  }

  async usage(): Promise<HomeUsage[]> {
    const rows = await Promise.all(
      (['codex', 'claude-code'] as const).flatMap((runtime) => {
        // An account that was never signed in is not asked: that could start its CLI for nothing.
        const accounts = this.deps.cli.namedAccounts(runtime).filter((a) => hasAccounts(runtime) && isPlanRoute(a.route) && this.deps.cli.lastSignedIn(runtime, a.route));
        return accounts.map(async ({ route, name }): Promise<HomeUsage | null> => {
          const s = await this.deps.cli.status(runtime, false, route).catch(() => null);
          return s?.account.signedIn && !s.account.expired ? { runtime, route, name: accounts.length > 1 ? name : null, plan: s.account.plan, limits: s.rateLimits } : null;
        });
      }),
    );
    return rows.filter((r): r is HomeUsage => Boolean(r));
  }

  /** The same with Cursor, which gives no number, and with the time of each reading. */
  async plans(): Promise<UsageView['plans']> {
    const [rows, cursor] = await Promise.all([
      this.usage(),
      this.deps.cli.lastSignedIn('cursor', 'subscription') ? this.deps.cli.status('cursor', false, 'subscription').catch(() => null) : null,
    ]);
    const now = new Date().toISOString();
    return [
      ...rows.map((r) => ({ ...r, readAt: r.limits.length ? r.limits.map((l) => l.readAt || now).sort().at(-1)! : null })),
      ...(cursor?.account.signedIn && !cursor.account.expired ? [{ runtime: 'cursor' as const, route: 'subscription', name: null, plan: cursor.account.plan, limits: [], readAt: null }] : []),
    ];
  }
}
