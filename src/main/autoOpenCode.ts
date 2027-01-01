import { plainName } from '../shared/modelNames';
import { createHash } from 'node:crypto';
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AgentModel } from '../shared/agent';
import type { AutoRuntime } from '../shared/auto';
import type { TeamRuntime } from '../shared/team';
import { FREE_ON, FREE_PLANS, freeKind, type FreeOn, LEAST_CONTEXT, ONLINE_SOURCES, roomOf, type LocalState } from '../shared/freeSources';
import type { ConnectionIssue } from '../shared/connections';
import type { CliModel, CliRoute } from '../shared/runtimes';
import type { Repository } from './database';
import { AgentRepository } from './agentRepository';
import { AgentService } from './agentService';
import type { AttachmentService } from './attachments';
import type { CliRuntimeService, TurnResult, Unattended } from './cliRuntimeService';
import type { ConversationProjects } from './conversationProjects';
import type { ExecutionLeases } from './executionLeases';
import type { PluginService } from './pluginService';
import type { LocalCard } from './localCard';
import { localModels } from './localModels';
import { OpenCodeConnection } from './opencodeConnection';
import { ProjectIntelService } from './projectIntelService';
import { WorkspaceService } from './workspace';
import { FreeRests, limitIssue, limitOf, needsPlan } from './freeRests';
import { isListed, privacyOf, talks } from '../shared/workModels';

/** A turn in which nothing happens for this long is over: OpenCode repeats a refused request for ever. */
const QUIET_MS = 6 * 60_000;
/** A model that says nothing at all at first is given up sooner. */
const LOST_MS = 45_000;
const SILENT_MS = 2 * 60_000;
/** The service ended the answer half way. OpenCode asks for the same long answer again, and again. */
const CUT_OFF = /finish.?reason|stream (ended|closed|error)|premature|unexpected end|terminated|socket hang up|ECONNRESET/i;
/** How often the same answer may be cut off before the model is told, and before another one takes over. */
const CUTS = 2;
const SHORTER = `Your last answer was cut off ${CUTS} times because it took too long, so nothing of it arrived. Go on with the same task in short answers: write one file per answer and wait for its result. When a file needs more than about 150 lines, write its first part, then add the next parts with your edit tool. Files that are already there stay as they are. End as you were asked to before.`;
/** The model only repeats itself: the same action four times in a row, or two in turns, with nothing written in between. */
export function circles(tools: { name?: string; target?: string; status?: string }[]) {
  const done = tools.filter((t) => t.status === 'completed' || t.status === 'error');
  const kinds = (n: number) => {
    const last = done.slice(-n);
    // Without a target it is not known whether two actions are the same.
    return last.length < n || last.some((t) => !t.target || /write|edit|patch/i.test(t.name || '')) ? Infinity : new Set(last.map((t) => `${t.name} ${t.target}`)).size;
  };
  return kinds(4) === 1 || kinds(8) <= 2;
}
const NO_TOOLS = '\n\nThe project folder is empty, so you have no tools in this turn. Write your complete answer now, in the form that was asked for.';
/** Nothing it tried lately worked. For one that only reads, there is nothing left to try. */
const failsOnly = (tools: { status?: string }[]) => {
  const last = tools.filter((t) => t.status === 'completed' || t.status === 'error').slice(-4);
  return last.length === 4 && last.every((t) => t.status === 'error');
};
/** Told once before another model takes over: the next one would have to start again. */
const NO_CIRCLES = 'You tried the same thing several times, and its result does not change. Do not do it again. Go on with the task without it. When you know enough, or nothing else is left to do, write your complete answer now, in the form that was asked for, without using a tool.';
/** A model that thinks is at work, but not for ever: after this long without a word or an action, its thinking does not count any more. */
const THINK_MS = 10 * 60_000;
/** The primary agent holds up everybody, and another model can take over at once. Also for one that stops in the middle of its words. */
const QUIET_LEAD_MS = 3 * 60_000;
/** Before a run uses free models, each has to answer once within this time; the result counts for a while. */
const ANSWER_MS = 20_000;
/** While somebody else could start at once. */
const PATIENCE_MS = 12_000;
/** So many who answered are a choice, when somebody waits at the screen. */
const QUICK_ENOUGH = 2;
const ANSWER_VALID_MS = 30 * 60_000;
/** A model on this computer has to be loaded first, and works more slowly. Only a few are tried, one at a time. */
const LOCAL_ANSWER_MS = 2 * 60_000;
const LOCAL_SILENT_MS = 6 * 60_000;
const LOCAL_TRYOUT_MS = 8 * 60_000;
const MOST_LOCAL = 2;
/** Each program takes a few hundred megabytes. */
const MOST_PROGRAMS = 3;
const MOST_ASKED = 40;
const MOST_MODELS = 24;
/** When every model was silent, they are asked again this much later. */
const SILENCE_MS = 10 * 60_000;
/** Models that their service gives only to paying accounts, with the time it said so. They are asked again after a week. */
const PAID = 'free.paid';
const PAID_MS = 7 * 24 * 60 * 60_000;
/** A service that refuses the same request so often because of its limit per minute gets a rest. */
const REFUSALS = 3;
/** So many models are asked for a sign of life at once: more run into the limits of a free service. */
const AT_ONCE = 8;
/** So many that answer are a real choice for a project: the others need not be waited for. */
const CHOICE = 6;
/** The tiny task takes a quick model half a minute. */
const TRYOUT_MS = 4 * 60_000;

type Tried = { model: string; name: string; folder: string; text: string; seconds: number; error: string; /** Its service was at its limit: that says nothing about the model. */ limited?: boolean };
/** Whether a project may use this model (“service/model”) now. */
export type Allow = (model: string, local: boolean, /** It sees pictures. */ sees?: boolean) => boolean;
/** No free model can work now. `until`: when it is worth asking again; null when only the user can change it. */
export class NoFree extends Error {
  constructor(message: string, readonly until: string | null) {
    super(message);
  }
}
type Slot = { folder: string; workspaceId: string; agent: AgentService; running: { chatId: string; stopped: string } | null; /** Listing its models. */ used: number };
type Cli = Pick<CliRuntimeService, 'status' | 'models' | 'namedAccounts' | 'sendAndWait' | 'stop' | 'live'>;
/** What Auto Mode and several agents in a chat need from any agent. Codex, Claude Code and Cursor answer through CliRuntimeService. */
export type AutoAgents = {
  namedAccounts: (runtime: TeamRuntime) => { route: CliRoute; name: string }[];
  status: (runtime: TeamRuntime, refresh: boolean, route: CliRoute) => Promise<Pick<Awaited<ReturnType<Cli['status']>>, 'rateLimits'> & { account: { signedIn: boolean; expired?: boolean }; gate: { executionEnabled: boolean; reason: string; workEnabled: boolean; workReason: string } }>;
  /** `chatId` is the Auto conversation: OpenCode lists models for its project folder. */
  models: (runtime: TeamRuntime, route: CliRoute, chatId: string, allow?: Allow, best?: (model: string) => number, /** Somebody else can do it at once: nobody waits long for the free ones. */ others?: boolean, /** Somebody waits at the screen: a few who answered are enough. */ quick?: boolean) => Promise<CliModel[]>;
  /** `pictures`: files that are shown with the message, for a model that sees. */
  sendAndWait: (runtime: TeamRuntime, chatId: string, text: string, pictures?: string[]) => Promise<TurnResult>;
  stop: (chatId: string, reason: string) => Promise<unknown>;
  live: (chatId: string) => { doing: string | null; text?: string; tasks?: import('../shared/agentEvents').PlanStep[]; taskSource?: 'plan' | 'actions'; taskStartedAt?: number | null } | null;
  /** The tiny test for free models. */
  tryout?: AutoOpenCode['tryout'];
  /** Nothing may hold this folder open any more. */
  leave?: (folder: string) => Promise<void>;
};

const id = (m: { providerId: string; id: string }) => `${m.providerId}/${m.id}`;
const sees = (m: AgentModel) => Boolean(m.capabilities.input?.includes('image'));
/** Milo's own pictures go along as they are. A model that sees none gets only the words. */
const shown: Pick<AttachmentService, 'promptFiles' | 'submitted'> = {
  promptFiles: async (_chatId, files, can) => ({ files: can.includes('image') ? files.map((f) => ({ uri: pathToFileURL(f).href, name: path.basename(f) })) : [], refs: [], allowed: [] }),
  submitted: () => {},
};

/**
 * Models that cost nothing, can use tools and are set up. Best known first. They cost nothing by OpenCode's own price
 * list, or because they run on this computer, or because the user said that the service's key is on its free plan.
 * OpenCode's own free models answer without an account too, so they count for everyone. `allow` keeps out the ones that
 * may learn from a project; whether one really answers is asked before it gets work.
 */
export function freeModels(models: AgentModel[], plans: string[] = [], allow: Allow = () => true, on: FreeOn = {}): AgentModel[] {
  // The copy that Milo set up to read more stands for its original.
  const copied = new Set(models.flatMap((m) => (m.local && roomOf(m.id)) || []));
  const free = (m: AgentModel) => freeKind(m, plans, on) && !(m.local && copied.has(m.id));
  // Free plans count requests for the whole service, so only its first few models are tried.
  const left = new Map<string, number>(ONLINE_SOURCES.map((s) => [s.id, s.most]));
  let local = MOST_LOCAL;
  const room = (m: AgentModel) => {
    if (m.local) return local-- > 0;
    const n = left.get(m.providerId);
    if (n === undefined) return true;
    left.set(m.providerId, n - 1);
    return n > 0;
  };
  // A model whose limit was used up is still there: Milo knows itself when its service can go on.
  const there = (m: AgentModel) => ['CONFIGURED', 'VERIFIED'].includes(m.readiness) || (m.readiness === 'UNAVAILABLE' && m.verification?.kind === 'quota');
  const rank = (m: AgentModel) => (isListed(id(m)) ? 10 : 0) + (m.favorite ? 4 : 0) + (m.recentAt ? 2 : 0) + (m.readiness === 'VERIFIED' ? 2 : 0) + Math.min(1, (m.contextLimit || 0) / 1_000_000);
  return models
    .filter((m) => m.inProject && free(m) && there(m) && m.capabilities.tools === true && talks(m) && (!m.capabilities.output.length || m.capabilities.output.includes('text')))
    .filter((m) => allow(id(m), Boolean(m.local), sees(m)))
    .sort((a, b) => rank(b) - rank(a))
    .filter(room)
    .slice(0, MOST_ASKED);
}

/**
 * Auto Mode's own OpenCode. It is a second, separate OpenCode program for the run's project folder, so the
 * session the user has open is never moved, and it ends with the run. It works only as a worker or tester:
 * its Chat mode has no tools, so it could not read a project as lead.
 */
/**
 * What a turn said. When a service breaks off in the middle, OpenCode asks again, and both the broken half and the whole
 * answer stay: the half does not count once something came after it.
 */
export function answerOf(said: { state: string; content: string }[]) {
  const last = said.findLastIndex((m) => m.state !== 'error' && m.content.trim());
  return said.filter((m, i) => m.state !== 'error' || i > last).map((m) => m.content.trim()).filter(Boolean).join('\n\n');
}

export class AutoOpenCode {
  /** One OpenCode program per folder. An agent service follows one session, so each takes one turn at a time. */
  private slots: Slot[] = [];
  private asked = new Map<string, { at: number; answers: boolean; context?: number | null }>();
  /** One graphics card: models on this computer take turns. */
  private localBusy = false;
  private rests: FreeRests;

  constructor(
    private repo: Repository,
    private deps: {
      projects: Pick<ConversationProjects, 'get' | 'root'>;
      unattended: (chatId: string) => Unattended | null;
      /** The approved plugins of an agent's step. */
      plugins?: () => PluginService | null;
      /** The user's project notes and the project's memory, as Codex and Claude Code get them. */
      remind?: ConstructorParameters<typeof AgentService>[7];
      guard?: AgentService['guard'];
      connection?: () => OpenCodeConnection;
      leases?: ExecutionLeases;
      local?: () => Promise<LocalState[]>;
      /** Loads models of this computer when they are needed, and takes them out again. */
      card?: () => LocalCard | null;
      /** A folder is about to go: Milo's own window lets go of it too. */
      left?: (folder: string) => Promise<void>;
      /** Tests do not wait for minutes. */
      waits?: { quiet: number; silent: number; lead: number; think: number; patience?: number };
    },
  ) {
    this.rests = new FreeRests(repo);
  }

  private free(models: AgentModel[], allow?: Allow) {
    const paid = this.repo.setting<Record<string, number>>(PAID, {});
    return freeModels(models.filter((m) => !(Date.now() - (paid[id(m)] ?? 0) < PAID_MS)), this.repo.setting<string[]>(FREE_PLANS, []), allow, this.repo.setting<FreeOn>(FREE_ON, {}));
  }
  /** The service of this model refused. Returns whether that was because of a limit. */
  private refused(model: string, message: string) {
    if (needsPlan(message)) this.repo.saveSetting(PAID, { ...this.repo.setting<Record<string, number>>(PAID, {}), [model]: Date.now() });
    const limit = limitOf(message, Date.now(), model.split('/')[0]);
    if (limit) this.rests.rest(model, limitIssue(message, limit));
    return Boolean(limit);
  }
  /** The user changed what counts as free. */
  forget() {
    this.listed = null;
  }
  /** Waits for its turn on this computer; `stopped` ends the wait. Returns what gives the turn back. */
  private async turn(stopped: () => boolean): Promise<() => void> {
    while (this.localBusy) {
      if (stopped()) return () => {};
      await new Promise((r) => setTimeout(r, 300));
    }
    this.localBusy = true;
    return () => void (this.localBusy = false);
  }
  /** How much a local model really reads at once, now that it is loaded. Its own maximum says nothing about that. */
  private async context(m: { providerId: string; id: string }) {
    const all = await (this.deps.local || localModels)().catch(() => []);
    return all.find((s) => s.id === m.providerId)?.models.find((x) => x.id === m.id)?.context ?? null;
  }

  private make = () => this.deps.connection?.() || new OpenCodeConnection();
  private found: Promise<{ installed: boolean; compatible: boolean; version: string }> | null = null;
  installation() {
    return (this.found ||= this.make().inspect());
  }

  /** A program for this conversation's folder that is free, or a new one. Programs at rest are ended to make room. */
  /** Primary agents that get no tools in their turn. */
  private readonly answersOnly = new Set<string>();
  private unattended(chatId: string): Unattended | null {
    const auto = this.deps.unattended(chatId);
    return auto?.readOnly && this.answersOnly.has(chatId) ? { ...auto, noTools: true } : auto;
  }
  private slot(chatId: string, looks = false): Slot {
    const found = this.deps.projects.get(chatId);
    // To list its models OpenCode needs any folder: without a project that is the conversation's own empty one.
    const project = looks && found.kind === 'none' ? { kind: 'folder' as const, available: true, path: this.deps.projects.root(chatId).root, name: 'Milo' } : found;
    if (project.kind !== 'folder' || !project.available) throw Error('The project folder is not available any more.');
    const free = this.slots.find((s) => s.folder === project.path && !s.running);
    if (free) return free;
    while (this.slots.length >= MOST_PROGRAMS) {
      const rests = this.slots.find((s) => !s.running && !s.used);
      if (!rests) throw Error('OpenCode is still working on other steps.');
      void this.end(rests);
    }
    // A workspace of its own with the same path checks; the user's open folder does not change.
    const id = `auto-${createHash('sha256').update(project.path.toLowerCase()).digest('hex').slice(0, 24)}`;
    const state = { recent: [{ id, path: project.path, name: project.name, openedAt: new Date().toISOString() }], activeId: id, tabs: [], activeFile: null };
    const workspace = new WorkspaceService({ setting: <T,>() => state as T, saveSetting: () => {} });
    const slot: Slot = { folder: project.path, workspaceId: id, running: null, used: 0, agent: new AgentService(this.repo, workspace, this.make(), undefined, undefined, undefined, this.deps.plugins, this.deps.remind, { unattended: (chat) => this.unattended(chat) }) };
    slot.agent.card = this.deps.card?.() ?? null;
    slot.agent.guard = this.deps.guard;
    this.slots.push(slot);
    return slot;
  }
  private async connect(slot: Slot) {
    const { agent, workspaceId } = slot;
    if (!agent.isReady(workspaceId)) {
      await agent.connect(workspaceId);
      // Just after its start OpenCode has not read every provider yet, so it is asked once more.
      await new Promise((r) => setTimeout(r, 700));
      const state = await agent.connect(workspaceId);
      if (state.phase !== 'ready') throw Error(state.error || 'OpenCode did not start.');
    }
    return agent;
  }
  private async end(slot: Slot) {
    this.slots = this.slots.filter((s) => s !== slot);
    await slot.agent.disconnect().catch(() => {});
  }

  /** What the models are does not depend on the folder: one list serves every copy of a project for a while. */
  private listed: { at: number; models: AgentModel[]; providers: Map<string, string> } | null = null;
  private listing: Promise<unknown> = Promise.resolve();
  /**
   * `best`: somebody waits now, so the best by these points are asked first, and `most` answers are enough.
   * With 0 nobody is asked: the user chooses from all of them, except those that were silent just now.
   * `others`: somebody else could start at once. Then no model of this computer is loaded only to hear whether it is
   * there, and after a short while the list holds who answered so far; the rest is asked beside the work.
   */
  async models(chatId: string, allow?: Allow, best?: (model: string) => number, most = 1, others = false, quick = false): Promise<CliModel[]> {
    // Several steps may ask at the same moment: the second one finds the answer of the first.
    const list = () => this.list(chatId, allow, best, most, others);
    const mine = this.listing.then(list, list);
    this.listing = mine.catch(() => {});
    if (!others) return mine;
    const began = Date.now();
    let timer: ReturnType<typeof setInterval>;
    const soon = new Promise<CliModel[]>((r) => {
      timer = setInterval(() => {
        const there = this.known(allow);
        // The slow ones of a round are not waited for when a few have said that they are there.
        if (Date.now() - began >= (this.deps.waits?.patience ?? PATIENCE_MS) || (quick && there.length >= QUICK_ENOUGH)) r(there);
      }, 100);
    });
    return Promise.race([mine, soon]).finally(() => clearInterval(timer));
  }
  /** Who answered a moment ago, without asking anybody. */
  private known(allow?: Allow) {
    const free = this.listed ? this.free(this.listed.models, allow) : [];
    return this.offers(free.filter((m) => { const a = this.asked.get(id(m)); return a?.answers && Date.now() - a.at < ANSWER_VALID_MS; }).slice(0, MOST_MODELS));
  }
  private async list(chatId: string, allow: Allow | undefined, best: ((model: string) => number) | undefined, most: number, others: boolean): Promise<CliModel[]> {
    const key = id;
    const fresh = (m: AgentModel) => Date.now() - (this.asked.get(key(m))?.at ?? 0) < ANSWER_VALID_MS || (!m.local && Boolean(this.rests.until(key(m))));
    // Which models may be used differs between projects; what each one answered counts for all of them.
    let free = this.listed && Date.now() - this.listed.at < ANSWER_VALID_MS ? this.free(this.listed.models, allow) : [];
    const enough = () => Boolean(best) && free.filter((m) => fresh(m) && this.asked.get(key(m))?.answers).length >= most;
    const settled = (m: AgentModel) => fresh(m) || (others && Boolean(m.local));
    if (!free.length || !(enough() || free.every(settled))) {
      const slot = this.slot(chatId, true);
      slot.used++;
      try {
        const agent = await this.connect(slot);
        let { catalogue } = agent.snapshot(slot.workspaceId);
        // OpenCode lists the models of this computer a little later than the others.
        const here = (await (this.deps.local || localModels)().catch(() => [])).filter((s) => s.models.some((m) => m.tools !== false)).map((s) => s.id as string);
        // Whoever waits at the screen does not wait for them.
        const missing = () => !others && here.some((s) => !catalogue.models.some((m) => m.local && m.providerId === s));
        // Without a filter: only a list that is still empty is worth waiting for.
        for (let tries = 0; (!this.free(catalogue.models).length || missing()) && tries < 4; tries++) {
          await new Promise((r) => setTimeout(r, 1000));
          ({ catalogue } = await agent.connect(slot.workspaceId));
        }
        free = this.free(catalogue.models, allow);
        // Whoever cannot wait for the slow ones takes one of those that have answered so far.
        const lists = () => (this.listed = { at: Date.now(), models: catalogue.models, providers: new Map(catalogue.providers.map((p) => [p.id, p.name])) });
        lists();
        const met = new Set<string>();
        for (let round = 0; round < 3; round++) {
          const unknown = free.filter((m) => !fresh(m) && !m.local && !met.has(key(m)));
          if (!unknown.length) break;
          if (best) unknown.sort((a, b) => best(key(b)) - best(key(a)));
          for (const m of unknown) met.add(key(m));
          for (let i = 0; i < unknown.length && !enough(); i += AT_ONCE) {
            // Another model of the same service may just have heard that its limit is used up.
            const some = unknown.slice(i, i + AT_ONCE).filter((m) => !allow || allow(key(m), false, sees(m)));
            const limited = new Set<string>();
            const quick = await agent.answering(slot.workspaceId, some, ANSWER_MS, (model, message) => void (this.refused(model, message) && limited.add(model)), (model) => void this.asked.set(model, { at: Date.now(), answers: true }));
            // One at its limit has said nothing about itself: it is asked again when its service goes on.
            for (const m of some) this.asked.set(key(m), { at: limited.has(key(m)) ? 0 : Date.now(), answers: quick.has(key(m)) });
          }
          // Where some of a service's models turned out to cost money, its next ones take their places.
          free = this.free(catalogue.models, allow);
        }
        for (const m of free.filter((m) => m.local && !settled(m))) {
          if (enough()) break;
          const done = await this.turn(() => false);
          try {
            const quick = await agent.answering(slot.workspaceId, [m], LOCAL_ANSWER_MS);
            const context = await this.context(m);
            this.asked.set(key(m), { at: Date.now(), answers: quick.has(key(m)) && (context === null || context >= LEAST_CONTEXT), context });
          } finally {
            done();
          }
        }
        lists();
      } finally {
        slot.used--;
      }
    }
    if (!this.free(this.listed!.models).length) throw new NoFree('No free model with tools is connected. Settings > AI & Agents > Free models shows where to get some.', null);
    const offered = free;
    if (best && !most) offered.sort((a, b) => best(key(b)) - best(key(a)));
    free = offered.filter((m) => (this.asked.get(key(m))?.answers ?? !most) && (!allow || allow(key(m), Boolean(m.local), sees(m)))).slice(0, MOST_MODELS);
    const small = offered.find((m) => m.local && (this.asked.get(key(m))?.context ?? LEAST_CONTEXT) < LEAST_CONTEXT);
    if (!free.length) {
      if (small) throw new NoFree(`${plainName(small.name)} on this computer reads too little at once for an agent. Settings > AI & Agents > Free models shows what to change.`, null);
      // Nothing was asked: this project may use none of them now, and it knows why.
      if (!offered.length) return [];
      // While others do the work, the silent ones are left alone for a while.
      if (!others) for (const m of offered) this.asked.delete(key(m));
      throw new NoFree('None of the connected free models answered just now.', new Date(Date.now() + SILENCE_MS).toISOString());
    }
    return this.offers(free);
  }
  private offers(free: AgentModel[]): CliModel[] {
    const key = id;
    const providers = this.listed?.providers || new Map<string, string>();
    return free.map((m) => ({
      id: `${m.providerId}/${m.id}`,
      name: plainName(m.name),
      service: m.local ? 'On this computer' : providers.get(m.providerId) || m.providerId,
      description: `${m.local ? `Runs on this computer in ${providers.get(m.providerId) || m.providerId}: private and without limits, but slow, and only one at a time` : `Free, from ${providers.get(m.providerId) || m.providerId}`}. It uses no Codex or Claude plan; how well it works is less certain.`,
      efforts: m.variants,
      defaultEffort: null,
      verified: m.readiness === 'VERIFIED',
      images: sees(m),
      contextWindow: this.asked.get(key(m))?.context ?? m.contextLimit,
      privacy: privacyOf(key(m), Boolean(m.local)),
    })) as CliModel[];
  }

  /**
   * The tiny task for every free model that `due` names, each in a folder of its own under `base`. It uses a second
   * OpenCode program that ends with the test, so a project can go on meanwhile.
   */
  async tryout(base: string, text: string, due: (model: string) => boolean, stop?: AbortSignal, each?: (done: Tried) => void, remind?: (folder: string) => Promise<string>, more: { allow?: Allow; /** Fills the folder before the test. */ prepare?: (folder: string) => Promise<void>; /** The test is longer than the tiny one. */ times?: number } = {}): Promise<Tried[]> {
    const id = `auto-tryout-${createHash('sha256').update(base).digest('hex').slice(0, 16)}`;
    const state = { recent: [{ id, path: base, name: 'Model test', openedAt: new Date().toISOString() }], activeId: id, tabs: [], activeFile: null };
    const workspace = new WorkspaceService({ setting: <T,>() => state as T, saveSetting: () => {} });
    const agent = new AgentService(this.repo, workspace, this.make(), undefined, undefined, undefined, undefined, undefined, { unattended: () => null });
    agent.card = this.deps.card?.() ?? null;
    try {
      await agent.connect(id);
      let free: AgentModel[] = [];
      for (let tries = 0; !free.length && tries < 5; tries++) {
        await new Promise((r) => setTimeout(r, 800));
        free = this.free((await agent.connect(id)).catalogue.models);
      }
      const wanted = this.free(agent.snapshot(id).catalogue.models, more.allow).filter((m) => due(`${m.providerId}/${m.id}`));
      const jobs = await Promise.all(wanted.map(async (m, i) => {
        const folder = path.join(base, `model-${i + 1}`);
        await mkdir(folder, { recursive: true });
        await more.prepare?.(folder);
        return { providerId: m.providerId, id: m.id, name: plainName(m.name), folder, local: Boolean(m.local) };
      }));
      const tell = (model: string, one: Pick<Tried, 'text' | 'seconds' | 'error' | 'limited'>) => {
        if (one.limited) this.refused(model, one.error);
        const j = jobs.find((x) => `${x.providerId}/${x.id}` === model)!;
        // It may have missed the short sign of life, when many are asked at once. Whoever does the task is there.
        if (one.text) this.asked.set(model, { ...this.asked.get(model), at: Date.now(), answers: true });
        each?.({ model, name: j.name, folder: j.folder, ...one });
      };
      const online = agent.tryout(jobs.filter((j) => !j.local), text, TRYOUT_MS * (more.times || 1), stop, tell, remind);
      const said = new Map<string, Pick<Tried, 'text' | 'seconds' | 'error' | 'limited'>>();
      for (const j of jobs.filter((j) => j.local)) {
        const done = await this.turn(() => Boolean(stop?.aborted));
        try {
          const one = stop?.aborted ? null : (await agent.tryout([j], text, LOCAL_TRYOUT_MS * (more.times || 1), stop, undefined, remind)).get(`${j.providerId}/${j.id}`);
          // With too little room it would fail for a reason that the user can change, so it gets no score.
          const context = one && (await this.context(j));
          if (one && (context ?? LEAST_CONTEXT) >= LEAST_CONTEXT) {
            said.set(`${j.providerId}/${j.id}`, one);
            if (!stop?.aborted) tell(`${j.providerId}/${j.id}`, one);
            const known = this.asked.get(`${j.providerId}/${j.id}`);
            if (known) known.context = context;
          }
        } finally {
          done();
        }
      }
      for (const [model, one] of await online) said.set(model, one);
      return jobs.filter((j) => said.has(`${j.providerId}/${j.id}`)).map((j) => ({ model: `${j.providerId}/${j.id}`, name: j.name, folder: j.folder, ...said.get(`${j.providerId}/${j.id}`)! }));
    } finally {
      await agent.disconnect().catch(() => {});
    }
  }

  private at(chatId: string) {
    return this.slots.find((s) => s.running?.chatId === chatId);
  }
  busy(chatId: string) {
    return Boolean(this.at(chatId));
  }

  live(chatId: string) {
    return this.at(chatId)?.agent.live(chatId) || null;
  }

  async stop(chatId: string, reason: string) {
    const slot = this.at(chatId);
    if (!slot) return;
    slot.running!.stopped = reason;
    const session = slot.agent.snapshot(slot.workspaceId, chatId).selected;
    if (session) await slot.agent.stop(slot.workspaceId, session.id).catch(() => {});
  }

  async sendAndWait(chatId: string, text: string, pictures: string[] = []): Promise<TurnResult> {
    const slot = this.slot(chatId);
    const running = (slot.running = { chatId, stopped: '' });
    let key = '';
    let done = () => {};
    try {
      const agent = await this.connect(slot);
      if (this.deps.leases) {
        key = ProjectIntelService.key(slot.folder);
        const claim = this.deps.leases.acquire(key, chatId, 'opencode', { persist: false });
        if (!claim.ok) {
          key = '';
          throw Error(claim.reason);
        }
      }
      const id = slot.workspaceId;
      const store = new AgentRepository(this.repo);
      // In an empty folder there is nothing to read. With tools, a free model looked again and again instead of writing its plan.
      if (this.deps.unattended(chatId)?.readOnly && !(await readdir(slot.folder).catch(() => ['?'])).some((name) => name !== '.git')) {
        this.answersOnly.add(chatId);
        text += NO_TOOLS;
      }
      const known = store.byChat(chatId);
      // The user may have opened it since: it comes back for this turn.
      if (known && known.workspaceId !== id) store.move(known.id, id);
      if (known) await agent.resume(id, known.id);
      else {
        const choice = this.repo.setting<{ model: string; effort?: string }>(`cliRuntime.choice/${chatId}/opencode`, { model: '' });
        const slash = choice.model.indexOf('/');
        const agents = agent.snapshot(id).catalogue.agents;
        await agent.create({
          workspaceId: id, chatId, projectId: this.repo.chat(chatId).chat.projectId, title: this.repo.chat(chatId).chat.title, interfaceMode: 'work',
          providerId: choice.model.slice(0, slash), modelId: choice.model.slice(slash + 1), variantId: choice.effort || null,
          agentId: (agents.find((a) => a.id === 'build') || agents[0]).id,
        });
      }
      const session = () => agent.snapshot(id, chatId);
      const chosen = session().selected;
      const local = Boolean(session().catalogue.models.find((m) => m.providerId === chosen?.providerId && m.id === chosen?.modelId)?.local);
      if (local) done = await this.turn(() => Boolean(running.stopped));
      const before = new Set(session().messages.map((m) => m.id));
      if (running.stopped) return this.result(session(), before, running.stopped);
      if (!(await agent.prompt(id, session().selected!.id, text, undefined, pictures))) return this.result(session(), before, '');
      let seen = '';
      let changed = Date.now();
      let lost = 0;
      let told = false;
      /** Actions up to here were talked about already. */
      let circled = 0;
      let got = 0;
      const old = new Set(session().activity.map((a) => a.id));
      const cuts = new Set<string>();
      const refusals = new Set<string>();
      const provider = chosen?.providerId || '';
      /** Stops what it does now and tells it something in the same conversation. */
      const again = async (words: string) => {
        await agent.stop(id, session().selected!.id).catch(() => {});
        for (const end = Date.now() + 15_000; Date.now() < end && ['running', 'permission', 'stopping'].includes(session().selected?.state || ''); ) {
          await new Promise((r) => setTimeout(r, 300));
          await agent.reconcile(true);
        }
        return !running.stopped && agent.prompt(id, session().selected!.id, words);
      };
      for (;;) {
        await new Promise((r) => setTimeout(r, 400));
        // This also answers the requests that wait for an approval.
        await agent.reconcile(true);
        const s = session();
        const state = s.selected?.state;
        // One request that failed ends nothing: Milo connects again by itself, and the model goes on meanwhile.
        if (state === 'disconnected' && !running.stopped) {
          lost ||= Date.now();
          if (Date.now() - lost < LOST_MS) continue;
        } else lost = 0;
        const fresh = s.messages.filter((m) => !before.has(m.id));
        for (const a of s.activity) if (a.type === 'session.retry.scheduled' && !old.has(a.id) && CUT_OFF.test(a.detail)) cuts.add(a.id);
        // OpenCode repeats a refused request for a long time. When the limit is more than a short pause, another service goes on.
        for (const a of s.activity) {
          const limit = a.type === 'session.retry.scheduled' && !old.has(a.id) && !local ? limitOf(a.detail, Date.now(), provider) : null;
          if (!limit || running.stopped) continue;
          refusals.add(a.id);
          if (limit.kind !== 'rate-limit' || refusals.size >= REFUSALS) {
            await agent.stop(id, s.selected!.id).catch(() => {});
            return { ...this.result(session(), before, ''), outcome: 'error', issue: limitIssue(a.detail, limit) };
          }
        }
        // Cut off inside a tool call, it comes back to the model as a tool that failed.
        const tools = fresh.flatMap((m) => (m.toolEvents as { id: string; name?: string; target?: string; status?: string; detail?: string }[]).map((t) => ({ ...t, id: `${m.id}/${t.id}` })));
        for (const t of tools) if (t.status === 'error' && !old.has(t.id) && /\bended without finish_reason/i.test(t.detail || '')) cuts.add(t.id);
        const since = tools.slice(circled);
        if ((circles(since) || (this.deps.unattended(chatId)?.readOnly && failsOnly(since))) && !running.stopped) {
          this.answersOnly.add(chatId);
          if (!circled && (await again(NO_CIRCLES))) {
            circled = tools.length;
            changed = Date.now();
            continue;
          }
          if (running.stopped) return this.result(session(), before, running.stopped);
          await agent.stop(id, s.selected!.id).catch(() => {});
          return { ...this.result(session(), before, ''), outcome: 'error', issue: unusable('It only repeated the same action.') };
        }
        // Work that arrives in between shows that the model gets on.
        const arrived = tools.filter((t) => t.status === 'completed').length;
        if (arrived > got) {
          got = arrived;
          for (const c of [...cuts, ...refusals]) old.add(c);
          cuts.clear();
          refusals.clear();
        }
        if (cuts.size >= CUTS && !running.stopped) {
          const goes = !told && (await again(SHORTER));
          if (running.stopped) return this.result(session(), before, running.stopped);
          if (!goes) await agent.stop(id, s.selected!.id).catch(() => {});
          if (!goes) return { ...this.result(session(), before, ''), outcome: 'error', issue: unusable('Its answers were cut off again and again.') };
          told = true;
          for (const c of [...cuts, ...session().activity.map((a) => a.id)]) old.add(c);
          cuts.clear();
          changed = Date.now();
          continue;
        }
        const answered = fresh.some((m) => m.role === 'assistant');
        if (!['running', 'permission', 'stopping'].includes(state || '') && (answered || state !== 'idle' || Date.now() - changed > 15_000)) return this.result(s, before, running.stopped);
        const now = JSON.stringify(fresh.map((m) => [m.content.length, (m.toolEvents as { status?: string }[]).map((t) => t.status)]));
        if (now !== seen) {
          seen = now;
          changed = Date.now();
        }
        // Its thinking and a long file on their way show that it is at work, also when nothing of it can be seen yet.
        const waits = this.deps.waits || { quiet: QUIET_MS, silent: SILENT_MS, lead: QUIET_LEAD_MS, think: THINK_MS };
        const most = changed + waits.think;
        // A command may be quiet for long. A model that is the one to go on may not: neither a word nor a sign of thinking came.
        const commanded = local || fresh.some((m) => (m.toolEvents as { status?: string }[]).some((t) => t.status === 'running'));
        const alive = Math.max(changed, Math.min(s.selected?.lastWordAt || 0, most));
        if (
          Date.now() - alive > (answered && fresh.some((m) => m.role === 'assistant' && (m.content || m.toolEvents.length)) ? (commanded ? waits.quiet : Math.min(waits.quiet, waits.lead)) : local ? LOCAL_SILENT_MS : waits.silent) ||
          (answered && !local && this.deps.unattended(chatId)?.readOnly && Date.now() - Math.max(alive, Math.min(s.selected?.lastEventAt || 0, most)) > waits.lead)
        ) {
          await agent.stop(id, s.selected!.id).catch(() => {});
          return { ...this.result(session(), before, ''), outcome: 'error', issue: unusable('OpenCode’s model did not answer any more.') };
        }
      }
    } finally {
      // Whatever still runs there must not work beside the next agent, or keep it from starting.
      const left = slot.agent.snapshot(slot.workspaceId);
      if (slot.agent.running || left.selected?.state === 'disconnected') await this.end(slot);
      done();
      this.answersOnly.delete(chatId);
      slot.running = null;
      if (key) this.deps.leases!.release(key, chatId);
    }
  }

  private result(s: ReturnType<AgentService['snapshot']>, before: Set<string>, stopped: string): TurnResult {
    const said = s.messages.filter((m) => m.role === 'assistant' && !before.has(m.id));
    const text = answerOf(said);
    const usage = s.selected?.contextUsage;
    const limit = s.catalogue.models.find((m) => m.providerId === s.selected?.providerId && m.id === s.selected?.modelId)?.contextLimit ?? null;
    const state = s.selected?.state;
    const why = s.selected?.error || s.error || 'OpenCode ended without an answer.';
    const refusal = limitOf(why, Date.now(), s.selected?.providerId || '');
    const outcome = stopped || state === 'interrupted' ? 'stopped' : state === 'idle' && text ? 'complete' : 'error';
    return {
      outcome,
      text,
      issue: outcome === 'error' ? (refusal ? limitIssue(why, refusal) : unusable(why)) : null,
      usage: { inputTokens: null, outputTokens: null, totalTokens: null, contextTokens: usage?.used ?? null, contextWindow: limit },
      files: s.changes.map((c) => c.file),
    };
  }

  /** A copy of the project is removed: no program may sit in it. */
  async leave(folder: string) {
    await Promise.all(this.slots.filter((s) => s.folder === folder && !s.running).map((s) => this.end(s)));
    await this.deps.left?.(folder);
  }
  /** Ends every OpenCode program. Their conversations stay and can go on later. */
  async close() {
    this.listed = null;
    await Promise.all(this.slots.map((s) => this.end(s)));
  }
}

/** One free model that fails says nothing about the others: only this one is left out for the rest of the run. */
const unusable = (message: string): ConnectionIssue => ({ kind: 'unavailable', title: 'Model not available', message, status: null, retryAfterSeconds: null, resetAt: null });

/** Codex, Claude Code and OpenCode behind one set of calls. */
/** `points`: for a list that the user chooses from, the best first. */
export function autoAgents(cli: Cli, openCode: AutoOpenCode, points: (model: string) => number = () => 0): AutoAgents {
  return {
    namedAccounts: (runtime) => (runtime === 'opencode' ? [{ route: 'subscription', name: 'OpenCode' }] : cli.namedAccounts(runtime)),
    status: async (runtime, refresh, route) => {
      if (runtime !== 'opencode') return cli.status(runtime, refresh, route);
      const found = await openCode.installation();
      const reason = !found.installed ? 'Not installed.' : !found.compatible ? `OpenCode ${found.version} is not supported.` : '';
      return { rateLimits: [], account: { signedIn: true }, gate: { executionEnabled: !reason, reason, workEnabled: !reason, workReason: reason } };
    },
    models: (runtime, route, chatId, allow, best, others, quick) => (runtime === 'opencode' ? openCode.models(chatId, allow, best || points, best ? CHOICE : 0, others, quick) : cli.models(runtime, route)),
    sendAndWait: (runtime, chatId, text, pictures) => (runtime === 'opencode' ? openCode.sendAndWait(chatId, text, pictures) : cli.sendAndWait(runtime, chatId, text, pictures)),
    stop: async (chatId, reason) => void (await Promise.all([openCode.stop(chatId, reason), cli.stop(chatId, reason)])),
    live: (chatId) => openCode.live(chatId) || cli.live(chatId),
    tryout: (...a) => openCode.tryout(...a),
    leave: (folder) => openCode.leave(folder),
  };
}

/** What an agent does right now, in a few words: paths as they are in the project, not on this computer. */
export function nowDoing(doing: string | null | undefined, root: string | null) {
  let now = (doing || '').replace(/^Its latest step: /, '').replace(/ \[(completed|in_progress|running|inProgress|streaming|pending|error|failed|stopped)\]$/, '');
  if (root) for (const p of [`${root}${path.sep}`, `${root.replaceAll('\\', '/')}/`]) now = now.replaceAll(p, '');
  return now;
}
