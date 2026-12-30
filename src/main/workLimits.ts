import { randomUUID } from 'node:crypto';
import type { AgentSnapshot } from '../shared/agent';
import type { CodingRuntime } from '../shared/antigravity';
import type { ConnectionIssue } from '../shared/connections';
import type { Operation, Operations } from '../shared/contracts';
import { runtimeLabel, isPlanRoute, type CliModel, type CliRateLimit, type CliRoute, type CliRuntimeId } from '../shared/runtimes';
import { GO_ON, atLimit, LIMIT_HELPERS, LIMIT_START, helpersOf, isGoOn, type LimitHelper, type LimitSetting, type LimitView } from '../shared/workLimits';
import { guessWork, isListed, privacyOf, rankOf, type WorkKind } from '../shared/workModels';
import type { Allow } from './autoOpenCode';
import { serviceUsage } from './autoRouter';
import type { Repository } from './database';
import { FreeRests, serviceName } from './freeRests';

type Desktop = <K extends Operation>(operation: K, input: Operations[K]['input']) => Promise<Operations[K]['output']>;
type Deps = {
  desktop: Desktop;
  /** A conversation in Work with one agent of its own: no side chat, no team, nothing of Milo mode. */
  applies: (chatId: string) => boolean;
  runtime: (chatId: string) => CodingRuntime;
  /** Why the last turn of this conversation ended, when that was a limit. */
  issue: (chatId: string) => ConnectionIssue | null;
  busy: (chatId: string) => boolean;
  /** OpenCode works in the folder that is open in the tools: null when that is another one. */
  openCode: (chatId: string) => { workspaceId: string; snapshot: AgentSnapshot } | null;
  /** Opens this conversation's project there. Only when the user `asked` are they asked about unsaved files and terminals. */
  place: (chatId: string, asked: boolean) => Promise<{ workspaceId: string; snapshot: AgentSnapshot } | null>;
  /** Free models that answer now, among those that `allow` lets through. The ones with the most `points` are asked first. */
  free: (chatId: string, allow: Allow, points: (model: string) => number) => Promise<CliModel[]>;
  points: (model: string, work: WorkKind) => number | null;
  /** Those that this conversation may go to. Throws when it may go to none of them. */
  accounts: (runtime: CliRuntimeId, chatId: string) => { route: CliRoute }[];
  status: (runtime: CliRuntimeId, route: CliRoute) => Promise<{ installed: boolean; signedIn: boolean; blocked: string; limits: CliRateLimit[] }>;
  /** Without asking an agent: what Milo last knew. */
  known: (runtime: CliRuntimeId) => { ready: boolean; reason: string };
  route: (runtime: CliRuntimeId, chatId: string) => CliRoute;
  shares: (chatId: string) => boolean | null;
  /** Milo's notes about more than this project went into its conversation with OpenCode. */
  holdsNotes: (chatId: string) => boolean;
  share: (chatId: string, on: boolean) => void;
  switchTo: (chatId: string, runtime: CodingRuntime, why: string) => Promise<void>;
  /** Something the window shows changed; `moved`: another agent has the conversation. */
  changed: (chatId: string, moved: boolean) => void;
  told: (chatId: string, title: string, text: string) => void;
};
type Back = { runtime: CodingRuntime; model: string; who: string; until: string };
/** When the service does not say when it goes on, Milo offers to go back after this long. */
const UNSAID_MS = 60 * 60_000;
type Chain = { message: string; tried: string[] };
/** The limit that ended the last turn, for after a restart. */
type Last = { issue: ConnectionIssue; runtime: CodingRuntime; message: string; until: string };

/** So many may take over for one message of the user. Then the user decides. */
const MOST = 4;
const isCli = (r: CodingRuntime): r is CliRuntimeId => r === 'codex' || r === 'claude-code' || r === 'cursor';
const usable = (s: LimitSetting): LimitSetting => ({ choice: s.choice, helpers: [...new Set(s.helpers)].filter((h) => LIMIT_HELPERS.includes(h)) });

/**
 * Lets the next one go on when the agent of a Work conversation has used up its limit, exactly as the user set it.
 * Never a second account of the same service, and never a key that costs money.
 */
export class WorkLimits {
  private rests: FreeRests;
  /** Conversations for which the next one is being looked for. */
  private looking = new Map<string, { text: string; stopped: boolean }>();
  private notes = new Map<string, string>();
  /** Limits that were reached since Milo started: what the agents say about them counts. */
  private seen = new Map<string, string>();

  constructor(private repo: Repository, private deps: Deps) {
    this.rests = new FreeRests(repo);
  }

  private usual = () => usable(this.repo.setting<LimitSetting>('limits.usual', LIMIT_START));
  private own = (chatId: string) => this.repo.setting<LimitSetting | null>(`limits.chat/${chatId}`, null);
  setting(chatId: string): LimitSetting {
    const own = this.own(chatId);
    return own ? usable(own) : this.usual();
  }
  set(chatId: string | null, setting: LimitSetting | null) {
    if (chatId) this.repo.saveSetting(`limits.chat/${chatId}`, setting && usable(setting));
    else this.repo.saveSetting('limits.usual', usable(setting || LIMIT_START));
    return this.view(chatId);
  }

  private limit(chatId: string) {
    if (this.deps.busy(chatId)) return null;
    const issue = this.deps.issue(chatId);
    if (issue) {
      if (!atLimit(issue)) return null;
      if (this.seen.get(chatId) !== issue.message) {
        this.seen.set(chatId, issue.message);
        this.repo.saveSetting(`limits.last/${chatId}`, { issue, runtime: this.deps.runtime(chatId), message: this.asked(chatId), until: issue.resetAt || new Date(Date.now() + UNSAID_MS).toISOString() } satisfies Last);
      }
      return issue;
    }
    // Agents forget their last turn when Milo closes, and the limit is still used up.
    const last = this.seen.has(chatId) ? null : this.repo.setting<Last | null>(`limits.last/${chatId}`, null);
    if (!last) return null;
    if (Date.parse(last.until) > Date.now() && last.runtime === this.deps.runtime(chatId) && last.message === this.asked(chatId)) return last.issue;
    this.repo.saveSetting(`limits.last/${chatId}`, null);
    return null;
  }
  private asked = (chatId: string) => this.repo.chat(chatId).messages.filter((m) => m.role === 'user').at(-1)?.id || '';
  /** Who works in this conversation, in the user's words. */
  private who(chatId: string) {
    const runtime = this.deps.runtime(chatId);
    if (isCli(runtime)) return { runtime, model: '', name: runtimeLabel[runtime] };
    const open = this.deps.openCode(chatId)?.snapshot;
    const s = open?.selected;
    const name = open?.catalogue.models.find((m) => m.providerId === s?.providerId && m.id === s?.modelId)?.name || s?.modelId;
    return { runtime, model: s ? `${s.providerId}/${s.modelId}` : '', name: name ? `${name} in OpenCode` : 'OpenCode' };
  }

  view(chatId: string | null): LimitView {
    const usual = this.usual();
    const helpers = LIMIT_HELPERS.map((id) => (id === 'free' ? { id, ready: true, reason: '' } : { id, ...this.deps.known(id) }));
    if (!chatId) return { setting: usual, own: false, usual, work: true, limited: null, switching: null, note: '', back: null, shares: null, helpers };
    const work = this.deps.applies(chatId);
    const issue = this.limit(chatId);
    const back = this.back(chatId);
    return {
      setting: this.setting(chatId), own: Boolean(this.own(chatId)), usual, work,
      limited: issue ? { who: this.who(chatId).name, until: issue.resetAt } : null,
      switching: this.looking.get(chatId)?.text ?? null,
      note: issue ? this.notes.get(chatId) || '' : '',
      back: work && back ? { who: back.who, until: back.until } : null,
      shares: this.deps.shares(chatId), helpers,
    };
  }

  /** The one from before, unless the user went back already. */
  private back(chatId: string): Back | null {
    const back = this.repo.setting<Back | null>(`limits.back/${chatId}`, null);
    if (!back) return null;
    const now = this.who(chatId);
    // While OpenCode is closed, its model is not known.
    if (now.runtime !== back.runtime || (back.model && now.model !== back.model)) return back;
    this.repo.saveSetting(`limits.back/${chatId}`, null);
    return null;
  }

  /** Whether Milo goes on by itself after this failed turn. */
  takes(chatId: string) {
    return !this.looking.has(chatId) && this.deps.applies(chatId) && Boolean(this.limit(chatId)) && helpersOf(this.setting(chatId)).length > 0;
  }
  busy = (chatId: string) => this.looking.has(chatId);
  cancel(chatId: string) {
    const now = this.looking.get(chatId);
    if (now) now.stopped = true;
  }
  /** It answered, so its service is not at its limit any more. */
  works(chatId: string) {
    const { runtime, model } = this.who(chatId);
    if (runtime === 'opencode' && model) this.rests.works(model, Date.now());
  }

  /** The user's own latest message, and who had it already. */
  private chain(chatId: string): Chain & { text: string } {
    const asked = this.repo.chat(chatId).messages.filter((m) => m.role === 'user' && !isGoOn(m.content)).at(-1);
    const kept = this.repo.setting<Chain | null>(`limits.chain/${chatId}`, null);
    return { message: asked?.id || '', text: asked?.content || '', tried: kept?.message === (asked?.id || '') ? kept!.tried : [] };
  }

  /** `asked`: the user pressed the button, so one that only waits for the user goes on too. */
  async takeOver(chatId: string, asked = false): Promise<boolean> {
    const issue = this.limit(chatId);
    if (!issue || this.looking.has(chatId) || !this.deps.applies(chatId)) return false;
    const setting = this.setting(chatId);
    const helpers = asked && setting.choice === 'ask' ? (['free'] as LimitHelper[]) : helpersOf(setting);
    if (!helpers.length) return false;
    const from = this.who(chatId);
    const job = { text: `${from.name} reached its limit. Milo looks for the next one.`, stopped: false };
    this.looking.set(chatId, job);
    this.notes.delete(chatId);
    this.deps.changed(chatId, false);
    const why: string[] = [];
    try {
      if (from.runtime === 'opencode' && from.model) this.rests.rest(from.model, issue);
      const chain = this.chain(chatId);
      const tried = new Set(asked ? [] : chain.tried);
      tried.add(from.runtime === 'opencode' ? `free/${from.model.split('/')[0]}` : from.runtime);
      const stop = () => {
        if (job.stopped) throw new Stopped();
      };
      if (tried.size > MOST) why.push('Several took over for this message already.');
      else
        for (const helper of helpers) {
          stop();
          try {
            const who = helper === 'free' ? await this.toFree(chatId, chain.text, from, tried, stop, asked) : await this.toAgent(chatId, helper, from, tried, stop);
            tried.add(who.key);
            this.repo.saveSetting(`limits.chain/${chatId}`, { message: chain.message, tried: [...tried] } satisfies Chain);
            // The first of them is the one that the user chose.
            if (!this.back(chatId)) this.repo.saveSetting(`limits.back/${chatId}`, { runtime: from.runtime, model: from.model, who: from.name, until: issue.resetAt || new Date(Date.now() + UNSAID_MS).toISOString() } satisfies Back);
            this.looking.delete(chatId);
            this.deps.changed(chatId, true);
            this.deps.told(chatId, `${from.name} reached its limit`, `${who.name} goes on.`);
            return true;
          } catch (e) {
            if (e instanceof Stopped) throw e;
            why.push((e as Error).message);
          }
        }
    } catch (e) {
      why.push(e instanceof Stopped ? 'You stopped it.' : (e as Error).message);
    }
    this.looking.delete(chatId);
    this.notes.set(chatId, `Nobody took over. ${[...new Set(why)].join(' ')}`);
    this.deps.changed(chatId, true);
    return false;
  }

  /** Another agent, only with a plan that it is signed in to and that has something left. */
  private async toAgent(chatId: string, runtime: CliRuntimeId, from: { runtime: CodingRuntime; name: string }, tried: Set<string>, stop: () => void) {
    const name = runtimeLabel[runtime];
    if (from.runtime === runtime) throw Error(`${name} itself is at its limit.`);
    if (tried.has(runtime)) throw Error(`${name} had this message already.`);
    const plans = this.deps.accounts(runtime, chatId).map((a) => a.route).filter(isPlanRoute);
    const now = this.deps.route(runtime, chatId);
    let route: CliRoute | null = null;
    let reason = `${name} is not signed in to a plan.`;
    for (const r of [...plans].sort((a, b) => Number(b === now) - Number(a === now))) {
      const s = await this.deps.status(runtime, r);
      stop();
      if (!s.installed) throw Error(`${name} is not installed.`);
      if (s.blocked) throw Error(s.blocked);
      if (!s.signedIn) continue;
      // One account that is at its limit does not hand the work to another account of the same service.
      if (serviceUsage(s.limits).until) reason = `${name} is at its limit too.`;
      else route = r;
      break;
    }
    if (!route) throw Error(reason);
    // Its account is set first: a conversation that kept to a key that costs money is left alone.
    if (route !== now) await this.deps.desktop('cliRuntime.configure', { runtime, chatId, route });
    stop();
    await this.deps.switchTo(chatId, runtime, `${from.name} reached its limit. ${name} goes on`);
    if (this.deps.route(runtime, chatId) !== route) throw Error(`${name} would not use your plan here.`);
    await this.deps.desktop('cliRuntime.send', { runtime, chatId, text: GO_ON });
    return { key: runtime as string, name };
  }

  /** The best free model for this work that the project allows, in OpenCode. */
  private async toFree(chatId: string, request: string, from: { runtime: CodingRuntime; name: string }, tried: Set<string>, stop: () => void, asked: boolean) {
    const place = this.deps.openCode(chatId) || (await this.deps.place(chatId, asked));
    if (!place) throw Error('Free models work in the folder that is open in Tools, and another one with work in it is open there. Open this project there first.');
    stop();
    const shares = this.deps.shares(chatId) === true;
    const work = guessWork({ title: request.slice(0, 2000) });
    let unsure = false;
    const allow: Allow = (model, local) => {
      if (tried.has(`free/${model.split('/')[0]}`) || this.rests.until(model)) return false;
      if (privacyOf(model, local) !== 'shared' || (shares && !this.deps.holdsNotes(chatId))) return true;
      unsure = true;
      return false;
    };
    // One that was never tested is taken by its place in Milo's list for this work.
    const points = (id: string) => this.deps.points(id, work) ?? 80 - 4 * (rankOf(id, work) ?? (isListed(id) ? 5 : 10));
    const models = await this.deps.free(chatId, allow, points);
    stop();
    const best = models.filter((m) => allow(m.id, m.privacy === 'here')).sort((a, b) => points(b.id) - points(a.id))[0];
    if (!best) throw Error(unsure ? 'The free models that answer may learn from what they get, and this project is private.' : 'No free model can go on right now.');
    const slash = best.id.indexOf('/');
    const [providerId, modelId] = [best.id.slice(0, slash), best.id.slice(slash + 1)];
    const { workspaceId } = place;
    const open = () => this.deps.openCode(chatId)?.snapshot;
    if (open()?.phase !== 'ready') await this.deps.desktop('agent.connect', { workspaceId });
    stop();
    const agents = open()?.catalogue.agents || [];
    const agentId = (agents.find((a) => a.id === 'build') || agents.find((a) => a.mode !== 'subagent'))?.id;
    if (!agentId || !open()?.catalogue.models.some((m) => m.providerId === providerId && m.id === modelId && m.inProject)) throw Error('OpenCode does not offer the free model right now.');
    const line = `${from.name} reached its limit. ${best.name} in OpenCode goes on`;
    if (from.runtime !== 'opencode') await this.deps.switchTo(chatId, 'opencode', line);
    let session = open()?.selected || null;
    const known = this.repo.chat(chatId).chat.agentSessionId;
    if (known && (!session || !open()?.reconciled)) session = (await this.deps.desktop('agent.resume', { workspaceId, id: known })).selected;
    if (session) await this.deps.desktop('agent.configure', { workspaceId, id: session.id, providerId, modelId, agentId: session.agentId, variantId: null });
    else session = await this.deps.desktop('agent.create', { workspaceId, projectId: null, providerId, modelId, variantId: null, agentId, interfaceMode: 'work', chatId, title: this.repo.chat(chatId).chat.title });
    if (!session) throw Error('OpenCode did not open this conversation.');
    if (from.runtime === 'opencode') this.repo.addHandoffEvent(chatId, line, { id: randomUUID(), status: 'delivered', kind: 'limit' });
    stop();
    if (!(await this.deps.desktop('agent.prompt', { workspaceId, id: session.id, text: GO_ON, attachments: [], configuration: { providerId, modelId, agentId: session.agentId, variantId: null } })))
      throw Error(open()?.selected?.error || 'OpenCode did not take the message.');
    return { key: `free/${providerId}`, name: `${best.name}, a free model from ${serviceName(providerId)},` };
  }

  /** Back to the one from before. Nothing is sent. */
  async goBack(chatId: string, stay: boolean) {
    const back = this.back(chatId);
    if (back && !stay) {
      if (this.deps.busy(chatId) || this.looking.has(chatId)) throw Error('An agent is still working here. Let it finish, or stop it first.');
      const now = this.who(chatId);
      if (now.runtime !== back.runtime) await this.deps.switchTo(chatId, back.runtime, `Back to ${back.who}`);
      if (back.runtime === 'opencode' && back.model) {
        const place = this.deps.openCode(chatId) || (await this.deps.place(chatId, true));
        if (!place) throw Error('Open this project in Milo’s tools first.');
        const { workspaceId } = place;
        if (place.snapshot.phase !== 'ready') await this.deps.desktop('agent.connect', { workspaceId });
        const known = this.repo.chat(chatId).chat.agentSessionId;
        const session = known ? (await this.deps.desktop('agent.resume', { workspaceId, id: known })).selected : null;
        const slash = back.model.indexOf('/');
        if (session) await this.deps.desktop('agent.configure', { workspaceId, id: session.id, providerId: back.model.slice(0, slash), modelId: back.model.slice(slash + 1), agentId: session.agentId, variantId: null });
        if (now.runtime === 'opencode') this.repo.addHandoffEvent(chatId, `Back to ${back.who}`, { id: randomUUID(), status: 'delivered', kind: 'limit' });
      }
    }
    this.repo.saveSetting(`limits.back/${chatId}`, null);
    this.deps.changed(chatId, Boolean(back) && !stay);
    return this.view(chatId);
  }
  share(chatId: string, on: boolean) {
    this.deps.share(chatId, on);
    return this.view(chatId);
  }
  forget(chatId: string) {
    for (const key of ['chat', 'back', 'chain', 'last']) this.repo.saveSetting(`limits.${key}/${chatId}`, null);
    this.notes.delete(chatId);
  }
}
class Stopped extends Error {}
