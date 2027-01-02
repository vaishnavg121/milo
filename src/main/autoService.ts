import type { Picker } from '../shared/jev';
import { cp, lstat, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import type { Repository } from './database';
import type { TurnResult, Unattended } from './cliRuntimeService';
import type { AutoAgents } from './autoOpenCode';
import { NoFree, nowDoing } from './autoOpenCode';
import { FreeRests, isAway, isBusy, serviceName } from './freeRests';
import { fewRequests, guessWork, neverLearns, privacyOf, rankOf, shortOnly, smallHere, type Privacy, type WorkKind } from '../shared/workModels';
import { PROJECT_HOME, type ConversationProjects } from './conversationProjects';
import { AutoRouter, costOf, describeModel, newest, pointsOf, serviceUsage, type AutoTask, type Evaluate } from './autoRouter';
import { AutoScores, HARD_TRYOUT, hardFolder, judge, judgeHard, noAnswer, reminder, TRYOUT, tryoutFolder } from './autoScores';
import { costAfter, overBudget, reading, rise, spend, type TurnCost } from './autoBudget';
import { projectMap } from './autoMap';
import { isWebsite, NO_KIT, oneHand, ownFrame, planWithScene, putKit, readKit, twoScenes, SITE_FONTS } from './siteKit';
import { changedSince, emptyTests, runCheck, withTests } from './autoChecks';
import { runtimeEnvironment } from './cliRuntimeEnv';
import { LOOKS, prototypePage, type PageLook } from './pageLook';
import { changesSince, openGit, saveStep } from './autoGit';
import { canCopy, catchUp, closePlace, dropReports, joinPlace, openPlace, refreshPlace } from './autoPlaces';
import { addSettings } from './autoSettings';
import { AutoSkills, type SkillUse } from './autoSkills';
import { AutoPlugins } from './autoPlugins';
import type { PluginService } from './pluginService';
import type { Asked, PluginGrant, PlanConnect } from '../shared/miloPlugins';
import { SKILL_LIMITS, skillId, withLook, type PlanSkill } from '../shared/skills';
import { projectFacts, projectNews } from '../shared/autoFacts';
import { allChecks, answerBrief, answerRequest, foundRequest, handoff, goOn, leadBrief, namedFiles, planRequest, polishRequest, reviewRequest, skillsGiven, stepPrompt, talkRequest, testAll, testRequest, unreadable, workerRules } from './autoPrompts';
import {
  AUTO_AGENTS,
  joinsParts,
  planRounds,
  AUTO_LIMITS,
  AUTO_RUNTIMES,
  autoLabel,
  autoAnswerSchema,
  autoPlanSchema,
  autoPolishSchema,
  autoReviewSchema,
  autoTalkSchema,
  autoTestSchema,
  checkText,
  teamOf,
  type AutoChoices,
  type AutoTeam,
  readAnswer,
  type AutoAgent,
  type AutoAsk,
  type AutoAttempt,
  type AutoCandidate,
  type AutoCheckResult,
  type AutoChoice,
  type AutoLive,
  type AutoLogin,
  type AutoNews,
  type AutoOptions,
  type AutoClock,
  type AutoPart,
  type AutoPick,
  type AutoPlan,
  type AutoReference,
  type AutoRun,
  type AutoRuntime,
  type AutoStatus,
  type AutoStep,
  type AutoView,
  type AutoRoutine,
} from '../shared/auto';
import { runtimeLabel, type CliRoute } from '../shared/runtimes';
import { isDocument, judgeSources, measuredText, measureSources, unanswered } from './autoSources';
import { MEDIA_WORDS, MODEL_OF } from '../shared/media';
import { ORDER, recapOf, recapText } from '../shared/autoRecap';
import type { GitHubVisibility } from '../shared/github';
import type { z } from 'zod';

/** Shown among a step's checks when the project has a page. */
const PAGE_CHECK = { type: 'command' as const, command: 'Milo opens and uses the page' };
/** After this time a model that gave no answer is tried again. */
const BACK_MS = 20 * 60_000;
/** The first step waits at most this long for the small tests of free models. */
const ENOUGH_MS = 5 * 60_000;
/** With so many points in the small test, a free model can do real steps. */
const GOOD_POINTS = 60;
/** So many free models do the harder test when a project starts: it takes many requests. */
const HARD_AT_ONCE = 4;
/** So often a measured fault of the page is sent back. */
const FAULT_TRIES = 3;

type Deps = {
  cli: AutoAgents;
  projects: Pick<ConversationProjects, 'get' | 'set' | 'toolsPath' | 'place'>;
  /** Null without a Jev key. Whether he picks is the choice of each project. */
  jev: () => Evaluate | null;
  /** The user's usual choice between Jev and Milo, for projects that made none of their own. */
  picker?: { usual: () => Picker; choose: (picker: Picker) => unknown };
  /** A run started or ended: the computer is kept awake meanwhile. */
  active?: (running: boolean) => void;
  /** Opens a finished web page and says what happened; null when the project has none. */
  look?: (folder: string, quick?: boolean) => Promise<PageLook | null>;
  /** The folder with the tested parts for websites. Without it, none are offered. */
  siteKit?: string;
  /** Where models are tried on a tiny task, outside every project. Without it, nothing is tested. */
  tryouts?: string;
  /** Where the empty folders are in which a model reads a skill. Without it, none is read. */
  reads?: string;
  /** For tests: another limit than `AUTO_LIMITS.enoughMin`. */
  enoughMinutes?: number;
  /** Where the copies of a project are kept that several agents work in. Without it, they work one after another. */
  places?: string;
  /** Opens a sign-in page in the user's own tab of Milo's browser. */
  signIn?: (url: string) => void;
  /** Something happened that the user may want to know at once. */
  news?: (chatId: string, news: AutoNews) => void;
  /** Copies attached files into the project folder and lists them on the user's message. */
  attachments?: { read?: (name: string, data: Buffer) => Promise<string>; copyInto: (chatId: string, ids: string[], root: string) => Promise<{ files: AutoReference[]; refs: { id: string }[] }>; sentWith: (chatId: string, messageId: string, refs: any[]) => void };
  /** Guides that make agents better at one kind of work. */
  skills?: SkillUse;
  /** Tools beyond an agent's own, approved with the plan. */
  plugins?: Pick<PluginService, 'offers' | 'describe' | 'addFromCatalog' | 'lookFor' | 'addFound' | 'helped' | 'remove' | 'connect' | 'stopConnect' | 'connect' | 'stopConnect' | 'quickPlan' | 'quickWeb' | 'release' | 'perform' | 'fetchFor' | 'loadingFor'>;
  /** Looks into a folder with the user's own films, recordings and pictures. */
  material?: { is: (root: string) => Promise<boolean>; look: (root: string, words: boolean, signal: AbortSignal) => Promise<{ text: string; speaks: boolean }>; touched: (root: string) => Promise<string[]>; made?: (root: string, words: boolean, signal: AbortSignal) => Promise<string> };
  /** The run finished, stopped or needs the user: the project's memory takes down what it learned. */
  learned?: (run: AutoRun) => void;
  /** Something the user said about themselves: Milo asks them before it is kept. */
  aboutUser?: (chatId: string, by: string, lines: string[]) => void;
  /** Puts the project's saved steps on GitHub, in its own repository or in a new one. */
  github?: (root: string, visibility: GitHubVisibility) => Promise<{ full: string; url: string; branch: string }>;
  /** Shows the project's page in Milo's browser; without "open" it only reloads a page that is already shown, and with "quiet" not while the user works in it. */
  show?: (chatId: string, page: string, open: boolean, quiet?: boolean) => Promise<boolean>;
  /** For tests: how often it looks whether the shown page has changed. */
  followMs?: number;
};

type Working = Omit<AutoLive, 'role'> & {
  /** `talk`: it answers the user beside the work, and is no part of it. */
  role: AutoLive['role'] | 'talk';
  parent: string;
  refused: string[];
  /** The user's word for this agent; its turn is stopped and goes on with it. */
  guide: string;
  /** The user changed something about its step: this turn ends and is not counted. */
  drop: boolean;
  /** When its changed files were last read. */
  read: number;
};

/** A project that waits longer than this for a limit lets others work. */
const SOON_MS = 10 * 60_000;
/** Longer than this no model needs for one part of a skill. */
/** So long OpenCode stays after a question that somebody waited for. */
const STAYS_MS = 3 * 60_000;
const READ_MS = 4 * 60_000;
/** What reading a skill is, for the choice of a model. */
const READING: AutoStep = { id: 'reading', title: 'Read a skill', goal: 'Say what a guide teaches and whether it can be trusted.', kind: 'test', difficulty: 'normal', checks: [], attempts: [], status: 'waiting' } as unknown as AutoStep;

/** The run waits and goes on by itself. */
export class Wait extends Error {
  constructor(message: string, readonly until: string) {
    super(message);
  }
}
/** The run ends here until the user does something. */
class Halt extends Error {
  constructor(message: string, readonly status: 'needs-you' | 'paused' = 'needs-you') {
    super(message);
  }
}
/** No agent that this project may use can work: only another choice of the user changes that. */
class NoAgent extends Halt {}
/** The project used its share of the plan: the user decides how it goes on. */
class Budget extends Halt {}
/** Everything that is left waits for the user: a sign-in, or a step they paused. */
class Rest extends Halt {
  constructor(message: string, readonly why: 'login' | 'plugin' | 'held') {
    super(message);
  }
}
/** The user paused, stopped or closed Milo. */
class Ended extends Error {}
/** This agent could not take the turn; another pick may. */
class Again extends Error {
  /** `limit`: its service is used up. `out`: this model rests. Neither says that something is wrong, and the choice gets smaller each time. */
  constructor(message: string, readonly why: 'limit' | 'out' | '' = '') {
    super(message);
  }
}
/** The user changed the plan for this agent: its turn does not count. */
class Dropped extends Error {}

const key = (p: { runtime: AutoRuntime; model: string }) => `${p.runtime}/${p.model}`;
const FINDINGS_FILE = 'findings.md';
/** Whether an attempt touched the product itself. A step about tests or documents may change only those. */
const didWork = (step: AutoStep, attempt: AutoAttempt) => attempt.files.some((f) => !/^\.milo[\\/]/.test(f) && (step.part === 'routine' || !ASIDE.test(f) || /\b(tests?|docs?|documentation|readme)\b/i.test(step.title)));
const CLASH = (files: string[]) => `another step or the user changed the same places meanwhile. The project now holds both, with conflict marks (<<<<<<<, =======, >>>>>>>) in: ${files.join(', ')}. The upper part of each mark is the project as it is now, the lower part is your change. Bring both together so that everything of both works, remove every mark, and change nothing else.`;
const WISH = 'You asked for changes';
const RUN = (chatId: string) => `auto.run/${chatId}`;
const KEPT_LOG = 300;
const LEAD_USAGE = 90;
const LEAD_CONTEXT = 70;
/** A builder starts afresh sooner: everything it holds is sent again with each of its requests. */
const WORK_CONTEXT = 35;
/** Milo's own check: a step that changed nothing in the product is not done. */
/** Marks a plan in the talk with the user. */
const PLANNED = '(Plan:';
/** What to ask about a plan in which most agents would only wait; empty when it is fine. */
function lonely(steps: { title: string; after?: number[] | null }[], agents: number) {
  if (agents < 2 || steps.length < 3) return '';
  const { rounds } = planRounds(steps, agents);
  if (rounds <= Math.max(2, Math.ceil(steps.length / 2))) return '';
  return `these ${steps.length} steps take ${rounds} rounds, one waiting for the other, although ${agents} agents could build at the same time. Look at every number in "after" once more. Where a step only needs names or the shape of data, settle them in "contract", let it test with a small sample, and take the number out. Keep a wait only where the step has to read or run the finished files of the other one.`;
}
const WORK_CHECK = { type: 'command' as const, command: 'The step changed the project' };
const TEST_CHECK = { type: 'command' as const, command: 'The tests can fail' };
/** Notes, tests and Milo's own files are no product. */
const ASIDE = /(^|[\\/])(\.milo|references|tests?|__tests__)([\\/]|$)|[._-](test|spec)\.\w+$|(^|[\\/])test_[^\\/]*$|\.(md|txt|log)$/i;
/** Codex and Claude models tested at the start of a project, at most: the rest is tested another time. */
const TRIED_AT_ONCE = 3;
/** Whether two owned paths can mean the same file: the same one, or a folder and something in it. */
const overlaps = (a: string, b: string) => {
  const [x, y] = [a, b].map((p) => p.toLowerCase().replace(/\/?\*.*$/, '').replace(/\/$/, ''));
  return x === y || !x || !y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`);
};
const soon = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
/** After a failed sign-in an account is tried again this much later, or as soon as the user continues. */
const SIGN_IN_RETRY = 15 * 60_000;
const clock = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const WAITS = { reply: 'Answer below, or ask for the plan.', approval: 'Read the plan. Approve it, or say what should change.', budget: 'This project has used its share of your plan. Allow more, or go on with free models.', login: 'The rest waits for a sign-in. It opens in Milo’s browser.', plugin: 'The rest waits for your word about a plugin.', held: 'What is left was paused by you.' };
/** A few sentences, no pictures or files to follow, and nothing talked through: a page or a small tool. */
const isSmall = (run: AutoRun) => run.statement.length <= 700 && !run.references?.length && !run.discussion?.length && !run.options.discuss && run.steps.filter((s) => s.kind === 'build').length <= 4;
const agentName = (p: Pick<AutoPick, 'runtime' | 'modelName' | 'effort'>) => `${autoLabel[p.runtime]} ${p.modelName}${p.effort ? ` (${p.effort})` : ''}`;

/** The screen reads this often: long reports and outputs are shortened here (the whole ones stay saved). */
const end = (text: string, max: number) => (text.length > max ? `[…] ${text.slice(-max)}` : text);
const shown = (run: AutoRun): AutoRun => ({
  ...run,
  steps: run.steps.map((s) => ({ ...s, attempts: s.attempts.map((a) => ({ ...a, report: end(a.report, 3000), checks: a.checks.map((c) => ({ ...c, detail: end(c.detail, 1500) })) })) })),
});

/**
 * Auto Mode: from a project statement to a finished prototype. This class only sequences: agents run
 * through CliRuntimeService with its folder, sandbox and approval rules, and every fact that decides
 * whether something is done comes from Milo's own checks.
 */
export class AutoService {
  private router: AutoRouter;
  private driving = new Map<string, AbortController>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  /** Agents at work, by their own conversation. */
  private live = new Map<string, Working>();
  private checking = new Map<string, { chatId: string; stepId: string | null; command: string; output: string; startedAt: string }>();
  /** Limits an agent reported without a time, per runtime and account. */
  private cooldown = new Map<string, string>();
  /** Accounts whose sign-in failed during a turn. Their own status can still call them signed in. */
  private signedOut = new Map<string, number>();
  /** Why an agent was last left out of the choice, so the run says it once. */
  private leftOut = new Map<string, string>();
  private agentsRead: { at: number; value: AutoAgent[]; key: string } | null = null;
  private reading: Promise<unknown> | null = null;
  private closed = false;
  private scores: AutoScores;
  /** Free services whose limit is used up. */
  private rests: FreeRests;
  /** Who sees what each free model is given, as its list said last. A project of an earlier version did not save it. */
  private privacy = new Map<string, Privacy>();

  constructor(private repo: Repository, private deps: Deps) {
    this.router = new AutoRouter(deps.jev);
    this.scores = new AutoScores(repo);
    this.rests = new FreeRests(repo);
    // A run that was working when Milo closed does not start again by itself; a waiting one goes on waiting.
    for (const id of repo.setting<string[]>('auto.runs', [])) {
      const run = this.read(id);
      if (run?.status === 'working') {
        // While Milo was closed nobody worked: the clocks end with the last thing that was saved.
        for (const clock of this.clocks(run)) this.count(clock, false, Date.parse(run.updatedAt));
        this.interruptOpen(run);
        this.set(run, 'paused', 'Milo was closed during the work. Continue when you are ready.');
      } else if (run?.status === 'waiting') this.arm(run);
    }
  }

  // ---------- state ----------

  /** One object per run, so the loop and what the user does meanwhile never overwrite each other. */
  private runs = new Map<string, AutoRun>();
  /** The saved project of a conversation, for the project's memory. */
  run = (chatId: string) => this.read(chatId);
  private read(chatId: string) {
    const known = this.runs.get(chatId);
    if (known) return known;
    const saved = this.repo.setting<AutoRun | null>(RUN(chatId), null);
    if (saved) this.runs.set(chatId, this.plugins.restore(saved));
    return saved;
  }
  private save(run: AutoRun) {
    if (this.closed) return;
    this.mark(run);
    this.tick(run);
    run.updatedAt = new Date().toISOString();
    this.repo.saveSetting(RUN(run.chatId), run);
  }
  private clocks = (run: AutoRun) => [run, ...(run.way || []), ...run.steps].flatMap((x) => (x.clock ? [x.clock] : []));
  private count(clock: AutoClock, on: boolean, now: number) {
    if (on) return void (clock.since ||= new Date(now).toISOString());
    if (clock.since) clock.ms += Math.max(0, now - Date.parse(clock.since));
    clock.since = null;
  }
  /** The clocks of the project, of this part of its way and of its steps run only while the team works. */
  private tick(run: AutoRun) {
    if (!run.clock) return;
    const now = Date.now();
    const works = run.status === 'working';
    this.count(run.clock, works, now);
    for (const part of run.way || []) if (part.clock) this.count(part.clock, works && !part.to, now);
    for (const step of run.steps) {
      const on = works && step.status === 'working' && !step.held && !step.mine;
      if (on) step.clock ||= { ms: 0, since: null };
      if (step.clock) this.count(step.clock, on, now);
    }
  }
  /** Where the project is on its way. Work after a failed test is a repair, never building again. */
  private part(run: AutoRun): AutoPart {
    if (run.phase === 'discuss' || run.phase === 'polish') return run.phase;
    if (run.phase === 'plan') return run.repairing ? 'repair' : 'plan';
    if (run.phase === 'test' || run.phase === 'finish') return 'test';
    const open = run.steps.filter((s) => s.kind === 'build' && ['waiting', 'working', 'failed'].includes(s.status));
    // The last step is done, and what comes next is not decided yet.
    if (!open.length) return run.way?.at(-1)?.part || 'build';
    return open.some((s) => s.part === 'repair') ? 'repair' : open.some((s) => s.part === 'polish') ? 'polish' : 'build';
  }
  private mark(run: AutoRun) {
    const way = (run.way ||= []);
    const last = way.at(-1);
    const now = new Date().toISOString();
    if (run.status === 'finished' || run.status === 'stopped') {
      if (last && !last.to) last.to = now;
      return;
    }
    // A plan that waits for the user's yes is not built yet.
    const part = run.awaiting === 'approval' && !run.approved ? 'plan' : this.part(run);
    if (last && !last.to && last.part === part) return;
    if (last) last.to ||= now;
    way.push({ part, from: now, ...(run.clock ? { clock: { ms: 0, since: null } } : {}), ...(run.because && ['plan', 'build', 'repair'].includes(part) ? { why: run.because } : {}) });
  }
  private log(run: AutoRun, text: string) {
    run.log = [...run.log, { at: new Date().toISOString(), text }].slice(-KEPT_LOG);
    this.save(run);
  }
  private set(run: AutoRun, status: AutoStatus, note = '', until: string | null = null) {
    Object.assign(run, { status, note, until });
    this.log(run, note || (status === 'working' ? 'Working.' : status));
    this.deps.active?.(this.anyActive());
    // What it learned helps the next project here, also when this one was given up.
    if (status !== 'working') this.remember(run);
  }
  private aboutUser(run: AutoRun, lines: string[] | null | undefined, by = run.lead?.modelName) {
    if (lines?.length)
      try {
        this.deps.aboutUser?.(run.chatId, by || 'Milo mode', lines);
      } catch {}
  }
  /** Also after every finished step: the app may be closed before the project is. */
  private remember(run: AutoRun) {
    try {
      this.deps.learned?.(run);
    } catch {}
  }
  private anyActive() {
    return this.repo.setting<string[]>('auto.runs', []).some((id) => ['working', 'waiting'].includes(this.read(id)?.status || ''));
  }
  private news(run: AutoRun, kind: AutoNews['kind'], title: string, text = '', stepId?: string) {
    const item: AutoNews = { id: randomUUID(), at: new Date().toISOString(), kind, title, text: text.slice(0, 400), ...(stepId ? { stepId } : {}) };
    run.news = [...(run.news || []), item].slice(-40);
    this.save(run);
    this.deps.news?.(run.chatId, item);
  }
  /** What the user reads in the conversation itself. */
  private tell(run: AutoRun, text: string, model?: string) {
    this.repo.addRuntimeMessage(run.chatId, 'assistant', text, { runtime: 'milo:auto', ...(model ? { modelId: model } : {}) });
  }

  private plugins = new AutoPlugins(() => this.deps.plugins, {
    save: (run) => this.save(run),
    log: (run, text) => this.log(run, text),
    news: (run, ...news) => this.news(run, ...news),
    wake: (run, note) => this.wake(run, note),
    folder: (run, step) => this.place(run, step),
    talking: (run) => this.talking(run),
    read: (run, name, says) => this.skills.readTools(run, name, says, new AbortController().signal),
  });
  private skills: AutoSkills = new AutoSkills(() => this.deps.skills, () => this.repo, {
    log: (run, text) => this.log(run, text),
    tell: (run, text) => this.tell(run, text),
    wished: (run) => run.phase === 'plan' && run.because === WISH && !this.talking(run),
    folder: (chatId) => this.folder(chatId),
    place: (run, step) => this.place(run, step),
    talking: (run) => this.talking(run),
    readers: async (run) => (this.deps.reads ? (await this.candidates(run, READING)).sort((a, b) => a.cost - b.cost || pointsOf(b) - pointsOf(a)) : []),
    ask: (run, signal, pick, wrong, text, lane) => this.askReader(run, signal, pick, wrong, text, lane),
  });
  /** A model reads a skill: in an empty folder, without any tool, and without a word about the project. */
  private async askReader(run: AutoRun, signal: AbortSignal, pick: AutoPick, wrong: (answer: string) => string | null, text: string, lane: number) {
    // Not emptied first: a program of the reader before may still rest in it, and nothing is ever written there.
    const folder = path.join(this.deps.reads!, run.chatId, String(lane));
    await mkdir(folder, { recursive: true });
    const chat = this.child(run, pick, 'Reads a skill', 'chat', folder);
    const timer = setTimeout(() => void this.deps.cli.stop(chat, 'Milo ended this turn: reading took too long.'), READ_MS);
    timer.unref();
    try {
      let message: string | null = text;
      for (let i = 0; i < 2 && message; i++) {
        const { result } = await this.turn(run, signal, pick, chat, message, 'reader');
        if (result.outcome !== 'complete') return null;
        message = wrong(result.text);
        if (!message) return result.text;
      }
      return null;
    } catch (e) {
      if (signal.aborted) throw new Ended();
      this.log(run, `${agentName(pick)} could not read a skill: ${(e as Error).message.split('\n')[0].slice(0, 200)}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  /** Something that this plugin needs was set up or taken away: plans that wait for a yes show it. */
  async pluginReady(id: string) {
    await Promise.all([...this.runs.values()].map((run) => this.plugins.refresh(run, id)));
  }
  private stepAt(live: Working) {
    const run = live.role === 'worker' ? this.read(live.parent) : null;
    const step = run?.steps.find((s) => s.id === live.stepId);
    return run && step ? { run, step } : null;
  }
  private webFor(live: Working) {
    const at = this.stepAt(live);
    return Boolean(at && this.plugins.web(at.run, at.step));
  }
  /** For PluginService: the approved plugins of this agent's step. Null: it gets none. Undefined: it is no agent of a project. */
  grant(chatId: string): PluginGrant | null | undefined {
    const live = this.live.get(chatId);
    if (!live) return undefined;
    const at = this.stepAt(live);
    const grant = at && this.plugins.grant(at.run, at.step, (action, why) => void live.refused.push(`${action.slice(0, 300)} (${why})`));
    return grant && { ...grant, onlySkill: (asked) => this.skills.onlyAsked(at.run, at.step, asked) };
  }

  /** For CliRuntimeService: this conversation is being run by Auto Mode right now. */
  unattended(chatId: string): Unattended | null {
    const live = this.live.get(chatId);
    const at = live && this.stepAt(live);
    return live ? { ...(at ? { onlySkill: (asked: Asked) => this.skills.onlyAsked(at.run, at.step, asked) } : {}), ...(live.role === 'reader' ? { readOnly: true, noTools: true } : {}), ...(['lead', 'talk'].includes(live.role) ? {} : { web: this.webFor(live) ? { secret: !this.read(live.parent)?.options.share } : null }), installs: ['worker', 'tester'].includes(live.role) && Boolean(this.read(live.parent)?.options.installs), ...(['lead', 'talk'].includes(live.role) ? { readOnly: true } : {}), refused: (action, why) => void live.refused.push(`${action.slice(0, 300)} (${why})`) } : null;
  }
  private working(chatId: string) {
    return [...this.live.values()].filter((l) => l.parent === chatId);
  }

  /** Steps the lead accepted whose work is still being joined. */
  private readonly accepted = new Set<string>();

  /** Projects that are at work, or wait for something. */
  projectsAtWork() {
    return this.repo.setting<string[]>('auto.runs', []).flatMap((chatId) => {
      const run = this.read(chatId);
      return run && ['working', 'waiting', 'needs-you'].includes(run.status) ? [{ chatId, asks: run.status !== 'working' }] : [];
    });
  }

  since(after: string) {
    return this.repo.setting<string[]>('auto.runs', []).flatMap((chatId) => {
      const run = this.read(chatId);
      // A routine tells its own news, by the user's rules.
      const items = run?.options.routine ? [] : (run?.news || []).filter((n) => n.at > after);
      return items.length ? [{ chatId, title: this.repo.chat(chatId).chat.title, items }] : [];
    });
  }

  /** Agents at work in all projects, and projects that wait for the user. Asks nobody for anything. */
  atWork() {
    const busy = [...this.live.values()].map((l) => {
      const { runtime, who, doing } = this.doing(l);
      return { chatId: l.parent, key: l.chatId, runtime: runtime as AutoRuntime | 'milo', who, doing, asks: false };
    });
    const waits = this.repo.setting<string[]>('auto.runs', []).flatMap((chatId) => {
      const run = this.read(chatId);
      return run?.status === 'needs-you' ? [{ chatId, key: chatId, runtime: 'milo' as const, who: 'Milo', doing: run.note.split('\n')[0].slice(0, 200), asks: true }] : [];
    });
    return [...waits, ...busy];
  }

  view(chatId: string): AutoView {
    const run = this.read(chatId);
    const open = this.repo.setting(`auto.open/${chatId}`, false);
    // Only its own screen needs the agents: an ordinary conversation never starts a CLI for this.
    if (open) void this.readAgents(run);
    // Milo was closed before the answer came.
    if (open && run?.asked?.length && !this.closed) void this.answer(run);
    return {
      open,
      run: run && shown(run),
      live: this.working(chatId).filter((l) => l.role !== 'talk').map((l) => this.doing(l)),
      answering: run ? this.answers(run) : null,
      checking: [...this.checking.values()].filter((c) => c.chatId === chatId).map(({ chatId: _c, ...c }) => c),
      page: Boolean(run && this.page(chatId)),
      agents: this.agentsRead?.value || [],
      jevKey: Boolean(this.deps.jev()),
      picker: this.pickerOf(run?.options ?? this.choices(chatId)),
      choices: run ? { team: teamOf(run.options), share: Boolean(run.options.share), picker: this.pickerOf(run.options) } : this.choices(chatId),
      resting: this.rests.list(),
      parent: this.repo.setting<string | null>(`auto.parent/${chatId}`, null),
    };
  }
  private jevPicks = (options: { picker?: Picker } | null) => (options?.picker ?? this.deps.picker?.usual() ?? 'jev') === 'jev';
  private pickerOf = (options: { picker?: Picker } | null): Picker => (this.deps.jev() && this.jevPicks(options) ? 'jev' : 'milo');
  /** Who picks the agents of this project from the next choice on. Agents at work stay. Without a project: in new ones. */
  picker(chatId: string, picker: Picker) {
    const run = this.read(chatId);
    if (run) {
      run.options.picker = picker;
      this.keepChoices(run);
      this.log(run, `${picker === 'jev' ? 'Jev' : 'Milo'} picks the agents from the next choice on.`);
    } else this.deps.picker?.choose(picker);
    return this.view(chatId);
  }
  /** What the user chose belongs to the project folder: the next project in it starts with the same. */
  private choicesKey(chatId: string) {
    const project = this.deps.projects.get(chatId);
    // Before it starts, a conversation without a project shows the open folder, which it will then take.
    const root = this.folder(chatId) ?? (project.kind === 'none' && project.source === 'default' ? this.deps.projects.toolsPath() : null);
    return root ? `auto.choices/${createHash('sha256').update(path.resolve(root).toLowerCase()).digest('hex').slice(0, 24)}` : null;
  }
  private choices(chatId: string): AutoChoices | null {
    const key = this.choicesKey(chatId);
    return key ? this.repo.setting<AutoChoices | null>(key, null) : null;
  }
  /** Whether free services that may learn from it get this conversation's project. Null: it has none. */
  shares(chatId: string): boolean | null {
    const run = this.run(chatId);
    return run ? Boolean(run.options.share) : this.choicesKey(chatId) ? Boolean(this.choices(chatId)?.share) : null;
  }
  /** The same choice as in Milo mode, made in Work. */
  allowShare(chatId: string, share: boolean) {
    if (this.run(chatId)) return void this.choose(chatId, { share });
    const key = this.choicesKey(chatId);
    if (!key) throw Error('Choose a project first.');
    this.repo.saveSetting(key, { team: 'helped', picker: this.deps.picker?.usual() ?? 'jev', ...this.choices(chatId), share } satisfies AutoChoices);
  }
  private keepChoices(run: AutoRun) {
    const key = this.choicesKey(run.chatId);
    if (key) this.repo.saveSetting(key, { team: teamOf(run.options), share: Boolean(run.options.share), picker: run.options.picker ?? this.deps.picker?.usual() ?? 'jev' } satisfies AutoChoices);
  }
  private privacyOf = (model: string): Privacy => this.privacy.get(model) ?? privacyOf(model);
  /** Whether the project may give its work to this agent at all. Asked again directly before each turn. */
  private allowed(run: AutoRun, p: Pick<AutoPick, 'runtime' | 'model'>) {
    if (p.runtime !== 'opencode') return !run.options.free;
    // Without Codex and Claude the steps may still go to free models only where the user has them on.
    return Boolean(run.options.free || run.options.openCode) && (Boolean(run.options.share) || this.privacyOf(p.model) !== 'shared');
  }
  /** Which models work in this project, whether free services may learn from it, and whether a free model may lead meanwhile. */
  choose(chatId: string, change: { team?: AutoTeam; share?: boolean; freeLead?: boolean }): AutoView {
    const run = this.need(chatId);
    const { options } = run;
    const said: string[] = [];
    if (change.team && change.team !== teamOf(options)) {
      Object.assign(options, { free: change.team === 'free', openCode: change.team !== 'paid' });
      said.push({ free: 'You chose to go on with free models only.', helped: 'Codex and Claude work, and free models help.', paid: 'Only Codex and Claude work from the next choice on.' }[change.team]);
    }
    if (change.share !== undefined && change.share !== Boolean(options.share)) {
      options.share = change.share;
      said.push(change.share ? 'You allow free services that may learn from this project.' : 'This project is private again: free services that may learn from it get nothing more.');
    }
    if (change.freeLead !== undefined && change.freeLead !== Boolean(options.freeLead)) {
      options.freeLead = change.freeLead;
      said.push(change.freeLead ? 'A free model may lead while Codex and Claude rest.' : 'Planning and the final look wait for Codex or Claude.');
    }
    if (!said.length) return this.view(chatId);
    // Nothing that was chosen before goes around the new choice.
    if (run.lead && !this.allowed(run, run.lead)) run.lead = null;
    if (run.restingLead && !this.allowed(run, run.restingLead)) run.restingLead = null;
    if (run.talk && !this.allowed(run, run.talk)) run.talk = null;
    if (run.wantedLead && !this.allowed(run, run.wantedLead)) delete run.wantedLead;
    for (const s of run.steps) if (s.wanted && !this.allowed(run, s.wanted)) delete s.wanted;
    // What is private stays with nobody who may learn from it, also not until the end of a turn.
    for (const live of this.working(chatId))
      if (live.role !== 'tryout' && live.runtime === 'opencode' && !this.allowed(run, live)) {
        live.drop = true;
        void this.deps.cli.stop(live.chatId, 'This project is private now.');
      }
    this.agentsRead = null;
    this.keepChoices(run);
    this.wake(run, said.join(' '), Boolean(change.team || change.share || change.freeLead));
    return this.view(chatId);
  }
  /** What the working agent does, and what it did just before, as this screen has seen it. */
  private doing(kept: Working): AutoLive {
    const { refused: _refused, parent: _parent, guide: _guide, drop: _drop, read: _read, ...live } = kept;
    const root = this.folder(live.chatId);
    const cliLive = this.deps.cli.live(live.chatId);
    const now = nowDoing(cliLive?.doing, root) || 'Thinking';
    if (now !== kept.doing) {
      if (kept.doing && kept.doing !== 'Thinking') kept.before = [kept.doing, ...kept.before].slice(0, 5);
      kept.doing = now;
    }
    if (root && kept.role === 'worker' && Date.now() - kept.read > 4000) {
      kept.read = Date.now();
      void changedSince(root, Date.parse(kept.startedAt), 60).then((files) => void (kept.files = files.map((f) => f.replaceAll('\\', '/')))).catch(() => {});
    }
    return {
      ...live,
      role: live.role as AutoLive['role'],
      doing: kept.doing,
      before: kept.before,
      files: kept.files,
      ...(cliLive?.tasks?.length ? { tasks: cliLive.tasks, taskSource: cliLive.taskSource, taskStartedAt: cliLive.taskStartedAt } : {}),
    };
  }
  private folder(chatId: string) {
    const project = this.deps.projects.get(chatId);
    return project.kind === 'folder' && project.available ? project.path : null;
  }
  private page(chatId: string) {
    const root = this.folder(chatId);
    return root ? prototypePage(root) : null;
  }
  async preview(chatId: string) {
    this.need(chatId);
    const page = this.page(chatId);
    if (!page) throw Error('This project has no page to show yet.');
    return (await this.deps.show?.(chatId, page, true)) ?? false;
  }
  async looks(chatId: string) {
    const root = this.need(chatId).looked ? this.folder(chatId) : null;
    if (!root) return [];
    const found = await Promise.all(['desktop', 'phone'].map(async (name) => {
      const file = path.join(root, LOOKS, `${name}.png`);
      const info = await lstat(file).catch(() => null);
      return info?.isFile() && info.size < 12_000_000 ? { name, image: `data:image/png;base64,${(await readFile(file)).toString('base64')}` } : null;
    }));
    return found.filter((f) => f !== null);
  }
  /**
   * The page the user is looking at follows the files: it loads again once they have been quiet for a moment.
   * Without it, someone who opens it early sees half a page until the step is checked.
   */
  private follow(chatId: string) {
    let shown = Date.now();
    let busy = false;
    const timer = setInterval(async () => {
      const root = this.folder(chatId);
      if (busy || !root || !this.page(chatId)) return;
      busy = true;
      try {
        const now = Date.now();
        if (!(await changedSince(root, shown, 1)).length || (await changedSince(root, now - 2500, 1)).length) return;
        if (await this.deps.show?.(chatId, this.page(chatId)!, false, true)) shown = now - 2500;
      } catch {
      } finally {
        busy = false;
      }
    }, this.deps.followMs ?? 4000);
    timer.unref();
    return () => clearInterval(timer);
  }
  /** Pictures and facts of the page, and the page in Milo's browser brought up to date. */
  private async see(run: AutoRun, signal: AbortSignal, whole = false, step: AutoStep | null = null) {
    const main = this.folder(run.chatId);
    const root = step?.place || main;
    const seen = root && this.deps.look ? await this.deps.look(root).catch(() => null) : null;
    if (signal.aborted) throw new Ended();
    // The page already names files that other steps are still to write.
    if (seen && step) {
      const later = run.steps.filter((s) => s !== step && s.kind === 'build' && !['done', 'replaced'].includes(s.status)).flatMap((s) => s.files || []);
      // Or that one finished meanwhile, and this step's own copy of the project is older.
      const missing = (line: string) => /^(?:- )?Not loaded: (.+)$/.exec(line)?.[1] || '';
      const there = (f: string) => Boolean(step.place && main && f && !path.isAbsolute(f) && existsSync(path.join(main, f)));
      const coming = (line: string) => later.includes(missing(line)) || there(missing(line));
      seen.faults = seen.faults.filter((f) => !coming(f));
      seen.text = seen.text.split('\n').map((l) => (coming(l) ? `${l} (another step writes it, so this is no fault yet)` : l)).join('\n');
    }
    // A section that is only announced is fine until everything is built.
    if (seen && whole) seen.faults.push(...(seen.unfinished || []));
    if (seen) {
      // Milo can be wrong too. What several agents could not repair is told to the user instead of asked for again.
      const times = (run.faultSeen ||= {});
      // A time or a size in it may differ each time.
      const same = (fault: string) => fault.replace(/\d+/g, '#');
      // Only a look after new work counts: a second look at the same work says nothing about a repair.
      const work = run.steps.reduce((n, s) => n + s.attempts.filter((a) => !a.interrupted).length, 0);
      const again = run.faultsAt !== work;
      run.faultsAt = work;
      for (const fault of new Set(seen.faults.map(same))) times[fault] = again ? (times[fault] || 0) + 1 : times[fault] || 1;
      const stuck = seen.faults.filter((f) => times[same(f)] > FAULT_TRIES);
      run.stuck = stuck;
      seen.faults = seen.faults.filter((f) => !stuck.includes(f));
      if (step?.place && main) seen.text = await this.keepLooks(step.place, main, run.steps.indexOf(step) + 1, seen);
      if (!step?.place && run.kit?.scene && root && run.git?.on) await saveStep(root, run.git, ['desktop', 'phone'].map((s) => `${run.kit!.at}/ground-${s}.jpg`), 'The scene as a picture').catch(() => null);
      run.looked = new Date().toISOString();
      const page = this.page(run.chatId);
      if (page && !step?.place) await this.deps.show?.(run.chatId, page, false).catch(() => false);
    }
    return seen;
  }
  /** Tested parts for a website, as the plan chose them, before the first step. Without them the page is built as ever. */
  private async putKit(run: AutoRun) {
    const root = this.folder(run.chatId);
    if (!run.kit || !root || !this.deps.siteKit) return;
    try {
      const files = await putKit(root, this.deps.siteKit, run.kit);
      if (run.git?.on) await saveStep(root, run.git, files, 'Ready parts for the website');
    } catch (e) {
      this.log(run, `The ready parts for a website could not be put into the project: ${(e as Error).message.split('\n')[0].slice(0, 200)}`);
      delete run.kit;
    }
  }
  /** Pictures from a step's copy, where the primary agent and the screen can read them. */
  private async keepLooks(place: string, main: string, n: number, seen: PageLook) {
    const folder = path.join(main, LOOKS);
    const own = path.join(folder, `step-${n}`);
    try {
      if ((await lstat(folder).catch(() => null))?.isSymbolicLink() || (await lstat(own).catch(() => null))?.isSymbolicLink()) return seen.text;
      await mkdir(own, { recursive: true });
      await cp(path.join(place, LOOKS, '.gitignore'), path.join(folder, '.gitignore'), { force: true });
      for (const p of seen.pictures) await cp(path.join(place, p), path.join(own, path.basename(p)), { force: true });
      for (const name of ['desktop.png', 'phone.png']) await cp(path.join(own, name), path.join(folder, name), { force: true });
      return seen.text.replaceAll(`${LOOKS}/`, `${LOOKS}/step-${n}/`);
    } catch {
      return seen.text;
    }
  }
  open(chatId: string, open: boolean) {
    this.repo.saveSetting(`auto.open/${chatId}`, open);
    return open;
  }

  private limited(runtime: AutoRuntime, route: CliRoute) {
    const until = this.cooldown.get(`${runtime}:${route}`);
    return until && Date.parse(until) > Date.now() ? until : null;
  }

  /** Every signed-in account of each agent, with what it has used. */
  private async agents(run: AutoRun | null): Promise<AutoAgent[]> {
    return Promise.all(
      AUTO_RUNTIMES.filter((r) => !run || (r === 'opencode' ? run.options.openCode || run.options.free : !run.options.free)).map(async (runtime) => {
        let reason = '';
        // An account that cannot be read does not hold up the others.
        let failed = '';
        const read = await Promise.all(
          this.deps.cli.namedAccounts(runtime).map(async ({ route, name }) => {
            const s = await this.deps.cli.status(runtime, false, route).catch((e: Error) => e);
            if (s instanceof Error) {
              failed ||= s.message;
              return { route, name, signedIn: false, limits: [], usedPercent: null, until: null };
            }
            if (!s.gate.executionEnabled) reason = s.gate.reason;
            else if (!s.gate.workEnabled) reason = s.gate.workReason;
            const usage = serviceUsage(s.rateLimits);
            const refused = Date.now() - (this.signedOut.get(`${runtime}:${route}`) ?? 0) < SIGN_IN_RETRY;
            if (refused) failed ||= 'Its sign-in did not work. Sign in again.';
            return { route, name, signedIn: s.account.signedIn && !s.account.expired && !refused, limits: s.rateLimits, usedPercent: usage.usedPercent, until: this.limited(runtime, route) || usage.until };
          }),
        );
        const chosen = run?.accounts[runtime];
        const usable = read.filter((a) => a.signedIn && (!chosen || a.route === chosen));
        if (!reason && !usable.length) reason = failed || (chosen ? 'The account chosen for this run is not signed in.' : 'Not signed in.');
        // One used-up account rests the whole service. Only the user moves the work to another account.
        const until = usable.map((a) => a.until).filter((u): u is string => Boolean(u)).sort().at(-1) || null;
        return { runtime, ready: !reason && !until, reason, until, accounts: read.map(({ limits: _l, ...a }) => a) };
      }),
    );
  }
  private readAgents(run: AutoRun | null) {
    const key = JSON.stringify([run?.accounts, run?.options]);
    if (this.reading || (this.agentsRead && this.agentsRead.key === key && Date.now() - this.agentsRead.at < 15_000)) return this.reading;
    this.reading = this.agents(run)
      .then((value) => void (this.agentsRead = { at: Date.now(), value, key }))
      .catch(() => {})
      .finally(() => (this.reading = null));
    return this.reading;
  }

  // ---------- what the user does ----------

  /** Why a new project cannot start here, as an error; the project folder otherwise. */
  private startable(chatId: string, idea: string) {
    const before = this.read(chatId);
    if (before && ['working', 'waiting', 'needs-you', 'paused'].includes(before.status)) throw Error('Milo already has a project in this conversation. Stop it first, or start a new conversation.');
    if (this.busy(chatId).length) throw Error('Milo is already working in another conversation. One project at a time.');
    // Last, because it makes a folder when the user chose none.
    const project = this.deps.projects.place(chatId, 'work', idea);
    if (project.kind !== 'folder') throw Error('Choose a project folder first. Milo works only inside that folder.');
    if (!project.available) throw Error(project.error);
    return project.path;
  }
  private others(chatId: string) {
    return this.repo.setting<string[]>('auto.runs', []).filter((id) => id !== chatId);
  }
  /** Files for the next message: copied into the project, where every agent can read them. */
  async attach(chatId: string, ids: string[], idea = '') {
    if (!ids.length || !this.deps.attachments) return null;
    const run = this.read(chatId);
    const root = run && run.status !== 'stopped' && run.status !== 'finished' ? this.folder(chatId) : run ? this.folder(chatId) : this.startable(chatId, idea);
    if (!root) throw Error('The project folder is not available any more.');
    return this.deps.attachments.copyInto(chatId, ids, root);
  }

  start(chatId: string, statement: string, options: AutoOptions, given: Awaited<ReturnType<AutoService['attach']>> = null): AutoView {
    this.startable(chatId, statement);
    const at = new Date().toISOString();
    const message = this.repo.addRuntimeMessage(chatId, 'user', statement, { runtime: 'milo:auto' });
    if (given) this.deps.attachments!.sentWith(chatId, message.id, given.refs);
    const run: AutoRun = {
      version: 1, chatId, statement, options: { ...options }, accounts: {}, excluded: [], status: 'working', note: '', until: null, phase: options.discuss ? 'discuss' : 'plan', startedAt: at, updatedAt: at, clock: { ms: 0, since: null },
      lead: null, summary: '', assumptions: [], howToRun: '', steps: [], current: null, prompt: '', feedback: [], instructions: [], notices: [], finalRounds: 0, turns: 0, issues: [], log: [],
      references: given?.files || [],
    };
    this.runs.set(chatId, run);
    this.keepChoices(run);
    this.starts.delete(chatId);
    this.repo.saveSetting('auto.runs', [...this.others(chatId), chatId]);
    this.open(chatId, true);
    this.go(run, 'Started.');
    return this.view(chatId);
  }

  say(chatId: string, text: string, given: Awaited<ReturnType<AutoService['attach']>> = null): AutoView {
    const run = this.need(chatId);
    const message = this.repo.addRuntimeMessage(chatId, 'user', text, { runtime: 'milo:auto' });
    if (given) {
      this.deps.attachments!.sentWith(chatId, message.id, given.refs);
      run.references = [...(run.references || []), ...given.files.filter((f) => !run.references?.some((r) => r.path === f.path))];
    }
    const said = given ? `${text}\n(With files, copied into the project: ${given.files.map((f) => f.path).join(', ')})` : text;
    const talking = this.talking(run);
    // Once the work is agreed, the primary agent answers beside it. A question then changes nothing and starts nothing.
    // What was ticked in the summary is an order, not something to talk about first.
    if (['finished', 'stopped'].includes(run.status) && text.startsWith(ORDER)) {
      this.hear(run, said);
      run.turns = 0;
      this.goOnWith(run);
      return this.view(chatId);
    }
    if (!talking && !(run.status === 'needs-you' && !['budget', 'login', 'plugin', 'held'].includes(run.awaiting || ''))) {
      (run.asked ||= []).push(said);
      run.turns = 0;
      this.save(run);
      void this.answer(run);
      return this.view(chatId);
    }
    run.feedback.push(said);
    if (talking) (run.discussion ||= []).push({ by: 'user', text: said });
    else run.instructions.push(said);
    run.turns = 0;
    this.log(run, 'You added something. The lead reads it with its next turn.');
    if (talking) {
      if (run.status === 'working' || run.status === 'waiting' || run.status === 'paused') return this.view(chatId);
      // An answer goes on with the talk; words about the plan change the plan.
      if (run.phase !== 'discuss') run.phase = 'plan';
      this.go(run, run.phase === 'discuss' ? 'The primary agent reads your answer.' : 'The primary agent changes the plan.');
    } else this.goOnWith(run);
    return this.view(chatId);
  }
  /** Something new to plan: what is done stays, what was only planned is planned again. */
  private goOnWith(run: AutoRun) {
    // Heard with the next turn; the question about the budget or a sign-in stays.
    if (run.awaiting && ['budget', 'login', 'plugin', 'held'].includes(run.awaiting)) return;
    if (!['finished', 'stopped', 'needs-you'].includes(run.status)) return;
    for (const s of run.steps) if (s.status !== 'done' && s.status !== 'replaced') s.status = 'replaced';
    void this.dropPlaces(run);
    Object.assign(run, { phase: 'plan', repairing: false, because: WISH, current: null, prompt: '', finalRounds: 0, polishRounds: 0, polishFailed: 0, polishScore: undefined, issues: [], untested: [] });
    this.go(run, 'Going on with what you said.');
  }

  // ---------- the talk beside the work ----------

  /** Answers on their way, by project. */
  private answering = new Map<string, { control: AbortController; free: Promise<unknown> | null }>();
  private hear(run: AutoRun, words: string) {
    run.feedback.push(words);
    run.instructions.push(words);
  }
  private answers(run: AutoRun): AutoView['answering'] {
    if (!this.answering.has(run.chatId)) return null;
    const live = this.working(run.chatId).find((l) => l.role === 'talk');
    return live ? { who: live.who, doing: this.doing(live).doing, startedAt: live.startedAt } : { who: run.talk || run.lead ? agentName((run.talk || run.lead)!) : 'The primary agent', doing: 'Thinking', startedAt: new Date().toISOString() };
  }
  private facts(run: AutoRun) {
    return projectFacts(run, this.working(run.chatId).filter((l) => l.role !== 'talk').map((l) => this.doing(l)), agentName);
  }
  /** Everything the user wrote, one answer after another. The work itself never waits for this. */
  private async answer(run: AutoRun) {
    const { chatId } = run;
    if (this.answering.has(chatId)) return;
    const control = new AbortController();
    this.answering.set(chatId, { control, free: null });
    try {
      while (run.asked?.length) {
        const heard = [...run.asked];
        let said: z.infer<typeof autoAnswerSchema> | null = null;
        let why = '';
        try {
          said = await this.askTalk(run, control.signal, heard);
        } catch (e) {
          why = (e as Error).message;
        }
        // Closed, or the conversation was deleted.
        if (control.signal.aborted || this.closed) return;
        run.asked = run.asked.slice(heard.length);
        if (said) {
          this.tell(run, said.message, run.talk?.modelName);
          this.aboutUser(run, said.aboutUser, run.talk?.modelName);
          if (said.change) {
            this.hear(run, said.change);
            this.log(run, `You asked for a change: ${said.change.split('\n')[0].slice(0, 200)}`);
            this.goOnWith(run);
          }
        } else {
          // Milo's own records answer most questions, and nothing the user wants is lost.
          const resting = ['finished', 'stopped'].includes(run.status);
          if (!resting) for (const words of heard) this.hear(run, words);
          this.tell(run, [
            `The primary agent cannot answer right now: ${why.split('\n')[0]}`,
            `**Where the project stands**\n${projectNews(run, this.working(chatId).filter((l) => l.role !== 'talk').map((l) => this.doing(l)))}`,
            resting ? 'If you wanted something changed, send it again when an agent is free.' : 'Your message goes to the primary agent with its next turn.',
          ].join('\n\n'));
        }
        this.save(run);
      }
    } finally {
      this.answering.delete(chatId);
    }
  }
  private async askTalk(run: AutoRun, signal: AbortSignal, heard: string[]) {
    let last = new Error('No agent is free.');
    for (let tries = 0; tries < 3; tries++) {
      const all = await this.candidates(run, null, true);
      if (signal.aborted) throw new Ended();
      const here = (p: AutoPick | null | undefined) => (p ? all.find((c) => c.runtime === p.runtime && c.route === p.route && c.model === p.model) : undefined);
      // The one that leads the project answers, in a conversation of its own, so that its work is not held up.
      const full = run.talk && this.repo.setting(`auto.context/${run.talk.chatId}`, 0) > LEAD_CONTEXT;
      const leads = here(run.lead);
      if (!run.talk || full || !here(run.talk) || (leads && key(leads) !== key(run.talk))) {
        const pick: AutoPick = leads && run.lead ? { ...run.lead, effort: null } : { ...(await this.router.pick({ role: 'lead', title: 'Answer the user’s questions about this project', detail: run.statement, difficulty: 'normal', problems: [], builtBy: [] }, all, this.jevPicks(run.options))), effort: null };
        if (signal.aborted) throw new Ended();
        run.talk = { runtime: pick.runtime, route: pick.route, model: pick.model, modelName: pick.modelName, effort: null, cost: pick.cost, by: pick.by, why: pick.why, privacy: pick.privacy, chatId: this.child(run, pick, 'Talk', 'chat'), briefed: false };
      }
      const talk = run.talk;
      const earlier = talk.briefed ? '' : this.repo.chat(run.chatId).messages.slice(0, -heard.length).slice(-12).map((m) => `${m.role === 'user' ? 'User' : 'Milo'}: ${m.content.slice(0, 1500)}`).join('\n\n');
      let text = [talk.briefed ? '' : answerBrief(run, earlier), answerRequest(this.facts(run), heard, ['finished', 'stopped'].includes(run.status))].filter(Boolean).join('\n\n');
      try {
        for (let corrections = 0; corrections < 2; corrections++) {
          const turn = this.turn(run, signal, talk, talk.chatId, text, 'talk');
          if (talk.runtime === 'opencode') this.answering.get(run.chatId)!.free = turn.catch(() => {});
          const { result } = await turn;
          if (result.outcome !== 'complete') throw new Again(result.issue?.message || 'it was stopped.');
          talk.briefed = true;
          this.save(run);
          const read = readAnswer(result.text, autoAnswerSchema);
          if (read.ok) return read.value;
          // Someone who forgets the format has still said something.
          if (result.text.trim() && !/^\s*[{`]/.test(result.text)) return { message: result.text.trim().slice(0, 12_000), change: null };
          text = unreadable(read.error);
        }
        last = new Error('its answer could not be read.');
      } catch (e) {
        if (signal.aborted || !(e instanceof Again || e instanceof Dropped)) throw e;
        last = e;
      }
      run.talk = null;
    }
    throw last;
  }
  /** Before the user's yes to the plan, everything they say belongs to the talk. */
  private talking(run: AutoRun) {
    return Boolean(run.options.discuss && !run.approved);
  }

  /** Other projects that are at work now, or go on in a moment. One that waits hours for a limit holds up nobody. */
  busy(chatId = '') {
    return this.others(chatId).filter((id) => {
      const run = this.read(id);
      return run?.status === 'working' || (run?.status === 'waiting' && !(Date.parse(run.until || '') - Date.now() > SOON_MS));
    });
  }
  /** Goes on without the parts that did not work. False when nothing would be left of it. */
  without(chatId: string) {
    const run = this.need(chatId);
    const failed = run.steps.filter((s) => s.status === 'failed');
    if (run.status !== 'needs-you' || !failed.length || !run.steps.some((s) => ['done', 'waiting'].includes(s.status))) return false;
    for (const s of failed) Object.assign(s, { status: 'replaced', verdict: 'Left out, because it did not work.' });
    run.phase = 'work';
    this.go(run, `Going on without ${failed.map((s) => `“${s.title}”`).join(' and ')}.`);
    return true;
  }

  /**
   * One question to the best model that may answer it, outside of every project: the planning of a routine. It reads
   * nothing and changes nothing. Another model gets the same question when one gives no usable answer.
   */
  async think<T>(chatId: string, options: AutoOptions, title: string, text: string, schema: z.ZodType<T>, wrong: (answer: T) => string, signal: AbortSignal, /** Only a model that sees pictures answers. */ pictures: string[] = [], /** For an answer that is not one JSON object. Null: it is read as JSON after all. */ taken?: (text: string) => object | null): Promise<T> {
    const run = this.aside(chatId, options, text);
    this.asides++;
    let why = 'no agent is free.';
    // Some services count by the minute: what is over in a moment is waited for, and no answer is lost.
    let patience = 6;
    const soonOver = async (until: string | null) => {
      const ms = until ? Date.parse(until) - Date.now() : Infinity;
      if (ms > 90_000 || patience-- <= 0) return false;
      await new Promise<void>((done) => {
        const timer = setTimeout(done, Math.max(1000, ms + 1000));
        signal.addEventListener('abort', () => (clearTimeout(timer), done()), { once: true });
      });
      if (signal.aborted) throw new Ended();
      return true;
    };
    try {
      for (let tries = 0; tries < 4; tries++) {
        let there: AutoCandidate[];
        for (;;)
          try {
            there = await this.candidates(run, null, true, pictures.length > 0);
            break;
          } catch (e) {
            if (!(e instanceof Wait) || !(await soonOver(e.until))) throw e;
          }
        const all = there.filter((c) => !run.excluded.includes(`lead/${key(c)}`));
        if (signal.aborted) throw new Ended();
        if (!all.length) break;
        const pick = await this.router.pick({ role: 'lead', title, detail: text.slice(0, 4000), difficulty: 'normal', problems: [], builtBy: [], small: true }, all, this.jevPicks(options));
        if (signal.aborted) throw new Ended();
        try {
          const chat = this.child(run, pick, title, 'chat');
          let message = text;
          for (let i = 0; i < 2; i++) {
            const { result } = await this.turn(run, signal, pick, chat, message, 'talk', '', null, i ? [] : pictures).catch(async (e) => {
              // The same model knows its first answer, so its second one is worth a short wait.
              if (!i || !(e instanceof Again) || e.why !== 'limit' || !(await soonOver(this.rests.until(pick.model)))) throw e;
              return this.turn(run, signal, pick, chat, message, 'talk');
            });
            if (result.outcome !== 'complete') throw new Again(result.issue?.message || 'it was stopped.');
            const other = taken?.(result.text);
            const read = readAnswer(other ? JSON.stringify(other) : result.text, schema);
            const problem = read.ok ? wrong(read.value) : read.error;
            if (read.ok && !problem) return read.value;
            why = `its answer could not be read. ${problem}`;
            message = taken ? `Milo could not use that answer: ${problem}\n\nGive the whole answer again, in the form that was asked for.` : unreadable(problem);
          }
        } catch (e) {
          if (signal.aborted || !(e instanceof Again || e instanceof Dropped)) throw e;
          why = e.message;
        }
        run.excluded.push(`lead/${key(pick)}`);
      }
      throw Error(`No model could answer: ${why}`);
    } finally {
      this.asides--;
      this.forgetAside(chatId, options.quick);
    }
  }
  /** Somebody is about to ask something: finds out who answers now, so that the question itself is quick. */
  async whoAnswers(chatId: string, options: AutoOptions) {
    this.asides++;
    try {
      await this.candidates(this.aside(chatId, options, ''), null, true);
    } finally {
      this.asides--;
      this.forgetAside(chatId, options.quick);
    }
  }
  /** Skills for a routine that is being planned. Only the words go out. */
  async skillsFor(chatId: string, options: AutoOptions, words: string[], signal: AbortSignal) {
    try {
      return await this.skills.look(this.aside(chatId, options, words.join(', ')), words, signal);
    } finally {
      this.forgetAside(chatId);
    }
  }
  private aside(chatId: string, options: AutoOptions, statement: string): AutoRun {
    const at = new Date().toISOString();
    return {
      version: 1, chatId, statement, options: { ...options }, accounts: {}, excluded: [], status: 'working', note: '', until: null, phase: 'discuss', startedAt: at, updatedAt: at,
      lead: null, summary: '', assumptions: [], howToRun: '', steps: [], current: null, prompt: '', feedback: [], instructions: [], notices: [], finalRounds: 0, turns: 0, issues: [], log: [],
    };
  }
  /** It was no project: nothing of it is kept, and its programs may rest. */
  private asides = 0;
  private resting: ReturnType<typeof setTimeout> | undefined;
  private forgetAside(chatId: string, /** The next question often follows soon, and starting the program anew takes seconds. */ soon = false) {
    this.runs.delete(chatId);
    if (this.closed) return;
    this.repo.saveSetting(RUN(chatId), null);
    const rest = () => void (!this.closed && !this.asides && !this.anyActive() && this.deps.active?.(false));
    clearTimeout(this.resting);
    if (!soon) return rest();
    this.resting = setTimeout(rest, STAYS_MS);
    this.resting.unref?.();
  }

  /** The user's yes: from the talk to the plan, or from the plan to the work. */
  next(chatId: string): AutoView {
    const run = this.need(chatId);
    if (!run.awaiting) throw Error('There is nothing to approve right now.');
    if (run.awaiting === 'reply') {
      run.phase = 'plan';
      this.go(run, 'The primary agent writes the plan.');
    } else {
      this.skills.approve(run);
      this.plugins.approve(run);
      run.approved = true;
      run.turns = 0;
      this.tell(run, '**You approved the plan.** The team builds it now.');
      this.askLogins(run);
      this.go(run, 'You approved the plan.');
    }
    return this.view(chatId);
  }

  /** The user's word on one skill of the plan. */
  skill(chatId: string, id: string, change: { on?: boolean; scripts?: boolean }): AutoView {
    const run = this.need(chatId);
    const skill = run.skills?.find((s) => s.id === id);
    if (!skill) throw Error('This skill is not in the plan any more.');
    if (skill.fresh) {
      this.skills.decide(run, skill, change);
      this.save(run);
      return this.view(chatId);
    }
    if (run.awaiting !== 'approval') throw Error('Skills can be changed while the plan waits for your yes.');
    if (change.on !== undefined) skill.on = change.on;
    if (change.scripts !== undefined) skill.scripts = change.scripts;
    this.save(run);
    return this.view(chatId);
  }
  /** The user's word on one plugin of the plan. */
  async plugin(chatId: string, id: string, change: { on?: boolean; tool?: { name: string; on: boolean }; add?: boolean; get?: { tool: string; yes: boolean }; connect?: PlanConnect }): Promise<AutoView> {
    const run = this.need(chatId);
    await this.plugins.set(run, id, change);
    // The part that wanted it is built already: it is added now.
    if (change.get?.yes && run.awaiting !== 'approval' && !run.steps.some((s) => ['waiting', 'working'].includes(s.status) && s.plugins?.includes(id)))
      return this.say(chatId, `${ORDER}- Add ${MEDIA_WORDS[MODEL_OF[change.get.tool]]?.thing || 'what is missing'} to the project with ${change.get.tool}. I allowed it now.`);
    return this.view(chatId);
  }
  /** The user's click on one change outside the project. The answer comes at once; what they allowed is done beside it. */
  click(chatId: string, id: string, allow: boolean): AutoView {
    void this.plugins.answer(this.need(chatId), id, allow);
    return this.view(chatId);
  }

  /** More of the plan, or on without it. */
  budget(chatId: string, budget: number | 'free'): AutoView {
    const run = this.need(chatId);
    if (budget === 'free') {
      run.options.free = run.options.openCode = true;
      // A lead of a plan does not go on.
      run.lead = run.restingLead = null;
      this.keepChoices(run);
      this.log(run, 'You chose to go on with free models only.');
    } else {
      run.options.budget = budget;
      this.log(run, budget ? `You allow this project ${budget}% of a week’s plan.` : 'You set no limit for this project.');
    }
    this.agentsRead = null;
    if (run.awaiting === 'budget') this.go(run, 'Going on.');
    return this.view(chatId);
  }

  /** A word to one agent at work. The primary agent hears about it with its next turn, so that it judges by it. */
  async guide(chatId: string, agent: string, text: string) {
    const run = this.need(chatId);
    const live = this.live.get(agent);
    if (!live || live.parent !== chatId) throw Error('This agent has just finished its turn. Write to the project instead: the primary agent reads it next.');
    const words = text.trim();
    live.guide = [live.guide, words].filter(Boolean).join('\n');
    this.log(run, `You told ${live.who}: ${words}`);
    if (live.role !== 'lead') {
      const step = run.steps.find((s) => s.id === live.stepId);
      run.instructions.push(step ? `About “${step.title}”: ${words}` : words);
      run.notices.push(`The user told the agent of “${step?.title || 'this step'}” directly: ${words}`);
    }
    this.save(run);
    await this.deps.cli.stop(agent, 'You gave it a hint. It goes on with it.');
    return this.view(chatId);
  }

  private stepOf(run: AutoRun, stepId: string) {
    const step = run.steps.find((s) => s.id === stepId && s.kind === 'build' && ['waiting', 'working'].includes(s.status));
    if (!step) throw Error('This step is not open any more.');
    return step;
  }
  /** Ends the turn at this step without counting it. */
  private async drop(run: AutoRun, stepId: string | null, note: string) {
    for (const live of this.working(run.chatId))
      if (stepId ? live.stepId === stepId && live.role === 'worker' : live.role === 'lead') {
        live.drop = true;
        await this.deps.cli.stop(live.chatId, note);
      }
  }
  /** The loop looks again at what can go on; a run that rested because of this starts again. */
  private wake(run: AutoRun, note: string, agents = false) {
    this.save(run);
    if (run.status === 'needs-you' && run.awaiting && ['login', 'plugin', 'held'].includes(run.awaiting)) this.go(run, note);
    // Other models may work now, so what waited for one can go on.
    else if (agents && (run.status === 'waiting' || (run.status === 'needs-you' && (run.noAgent || (run.awaiting === 'budget' && run.options.free))))) this.go(run, note);
    else {
      this.log(run, note);
      this.wakes.get(run.chatId)?.();
    }
  }
  private wakes = new Map<string, () => void>();

  /** One step on its own: the others go on meanwhile. */
  async step(chatId: string, stepId: string, action: 'hold' | 'go' | 'take' | 'back'): Promise<AutoView> {
    const run = this.need(chatId);
    const step = this.stepOf(run, stepId);
    if (action === 'hold') {
      step.held = true;
      this.wake(run, `You paused “${step.title}”.`);
      await this.drop(run, stepId, 'You paused this step.');
    } else if (action === 'go') {
      step.held = false;
      this.wake(run, `“${step.title}” goes on.`);
    } else if (action === 'take') {
      if (!step.attempts.length) throw Error('No agent has worked on this step yet, so there is nothing to take over.');
      step.mine = new Date().toISOString();
      this.wake(run, `You work on “${step.title}” yourself.`);
      await this.drop(run, stepId, 'You take over from here.');
    } else {
      if (!step.mine) throw Error('This step is not in your hands.');
      const last = step.attempts.at(-1)!;
      if (this.deps.cli.live(last.chatId)) throw Error('Its agent is still working for you. Let it finish first.');
      const root = this.place(run, step);
      step.attempts.push({
        pick: { ...last.pick, why: 'You worked on it yourself.' }, chatId: last.chatId, startedAt: step.mine, endedAt: new Date().toISOString(), report: 'The user worked on this step themselves, and handed it back.',
        files: root ? (await changedSince(root, Date.parse(step.mine))).slice(0, 200) : [], refused: [], problem: '', interrupted: false, checks: [], byUser: true,
      });
      delete step.mine;
      step.held = false;
      step.phase = 'check';
      this.wake(run, `You handed “${step.title}” back. Milo checks it.`);
    }
    return this.view(chatId);
  }

  async models(chatId: string, stepId: string | null): Promise<AutoChoice[]> {
    const run = this.need(chatId);
    const all = await this.candidates(run, stepId ? this.stepOf(run, stepId) : null);
    return all.map(({ runtime, route, model, modelName, efforts, cost, points, usedPercent, privacy }) => ({ runtime, route, model, modelName, efforts, cost, points, usedPercent, ...(privacy ? { privacy } : {}) }));
  }
  /** The user's own choice for one step, or for the primary agent. */
  async model(chatId: string, stepId: string | null, choice: { runtime: AutoRuntime; route: CliRoute; model: string; effort: string | null }): Promise<AutoView> {
    const run = this.need(chatId);
    const known = (await this.models(chatId, stepId)).find((m) => m.runtime === choice.runtime && m.route === choice.route && m.model === choice.model);
    if (!known) throw Error('This model is not available right now.');
    const pick: AutoPick = { runtime: known.runtime, route: known.route, model: known.model, modelName: known.modelName, effort: choice.effort && known.efforts.includes(choice.effort) ? choice.effort : null, cost: known.cost, by: 'rules', why: 'Chosen by you.', ...(known.privacy ? { privacy: known.privacy } : {}) };
    if (stepId) {
      const step = this.stepOf(run, stepId);
      step.wanted = pick;
      this.log(run, `You chose ${agentName(pick)} for “${step.title}”.`);
      // Its work is being checked or judged: the choice counts for the next turn.
      await this.drop(run, stepId, 'You chose another model for this step.');
    } else {
      run.wantedLead = pick;
      this.log(run, `You chose ${agentName(pick)} as the primary agent.`);
      await this.drop(run, null, 'You chose another primary agent.');
    }
    return this.view(chatId);
  }

  /** A sign-in that only the user can do. The work goes on meanwhile wherever it does not need it. */
  async login(chatId: string, loginId: string, action: 'open' | 'done' | 'skip', values: Record<string, string> = {}): Promise<AutoView> {
    const run = this.need(chatId);
    const login = run.logins?.find((l) => l.id === loginId);
    if (!login) throw Error('This sign-in is not needed any more.');
    if (action === 'open') this.deps.signIn?.(login.url);
    else if (action === 'skip') {
      login.state = 'skipped';
      this.wake(run, `Going on without ${login.service}.`);
    } else {
      const root = this.folder(chatId);
      const given = Object.entries(values).filter(([name, value]) => value.trim() && login.values.some((v) => v.name === name));
      const missing = login.values.filter((v) => !given.some(([name]) => name === v.name));
      if (missing.length && !(root && (await addSettings.has(root, missing.map((v) => v.name))))) throw Error(`Still missing: ${missing.map((v) => v.name).join(', ')}.`);
      // Straight into the project's own settings file: no agent, log or model ever sees them.
      if (given.length) {
        if (!root) throw Error('The project folder is not available any more.');
        await addSettings(root, given.map(([name, value]) => [name, value.trim()]));
      }
      login.state = 'done';
      this.wake(run, `${login.service} is ready.`);
    }
    return this.view(chatId);
  }

  resume(chatId: string): AutoView {
    const run = this.need(chatId);
    if (run.status === 'working') return this.view(chatId);
    if (!['paused', 'waiting', 'stopped', 'needs-you'].includes(run.status)) throw Error('This project is finished. Say what should change to go on.');
    // A sign-in or a paused step may be all that is left, or not any more: the loop finds out.
    if (run.awaiting && !['login', 'plugin', 'held'].includes(run.awaiting)) {
      // It was stopped while it was the user's turn: it still is.
      this.set(run, 'needs-you', WAITS[run.awaiting]);
      return this.view(chatId);
    }
    if (run.status === 'needs-you') {
      run.turns = 0;
      // Free models that were left out for good get another chance too.
      if (run.failures) run.excluded = run.excluded.filter((x) => !run.failures![x]);
      delete run.failures;
    }
    // “Try now”: a service may be back before its time.
    this.rests.tryNow();
    // The user wants another try at what could not be solved.
    for (const s of run.steps) if (s.kind === 'build' && s.status === 'failed') {
      s.status = 'working';
      // What Milo measured then may not be true any more, so it is measured again before anyone judges.
      if (s.phase === 'review') s.phase = 'check';
      // The rounds that failed are over: it gets new ones, or it would stop again at the first look.
      s.joins = s.attempts.filter((a) => !a.interrupted && !a.byUser).length;
      delete s.escalated;
    }
    this.signedOut.clear();
    this.go(run, 'Continued.');
    return this.view(chatId);
  }
  async pause(chatId: string) {
    return this.end(chatId, 'paused', 'Paused by you.');
  }
  async stop(chatId: string) {
    return this.end(chatId, 'stopped', 'Stopped by you. What is already in the project folder stays there.');
  }

  /** The user's own choice of account, at any time. The turn that is running ends where it is. */
  account(chatId: string, runtime: AutoRuntime, route: CliRoute | null): AutoView {
    const run = this.need(chatId);
    const account = route ? this.deps.cli.namedAccounts(runtime).find((a) => a.route === route) : null;
    if (route && !account) throw Error('This account is not in Milo any more.');
    if (route) run.accounts[runtime] = route;
    else delete run.accounts[runtime];
    this.agentsRead = null;
    this.log(run, `${autoLabel[runtime]}: ${account ? `only the account “${account.name}” from the next turn on, chosen by you` : 'every signed-in account may be used again'}.`);
    if (run.status === 'waiting') this.go(run, 'Trying again with your account choice.');
    return this.view(chatId);
  }

  private need(chatId: string) {
    const run = this.read(chatId);
    if (!run) throw Error('There is no Milo project in this conversation yet.');
    return run;
  }
  private async end(chatId: string, status: 'paused' | 'stopped', note: string) {
    const run = this.need(chatId);
    if (!['working', 'waiting', 'paused', 'needs-you'].includes(run.status)) return this.view(chatId);
    this.disarm(chatId);
    this.driving.get(chatId)?.abort();
    this.interruptOpen(run);
    this.set(run, status, note);
    // An answer to the user is not part of the work.
    await Promise.all(this.working(chatId).filter((l) => l.role !== 'talk').map((l) => this.deps.cli.stop(l.chatId, note)));
    return this.view(chatId);
  }

  /** The conversation is being deleted: its agents' conversations go with it. */
  async forget(chatId: string): Promise<string[]> {
    if (!this.read(chatId)) return [];
    this.answering.get(chatId)?.control.abort();
    await this.end(chatId, 'stopped', 'Stopped: the conversation was deleted.').catch(() => {});
    await Promise.all(this.working(chatId).map((l) => this.deps.cli.stop(l.chatId, 'The conversation was deleted.').catch(() => {})));
    await this.dropPlaces(this.read(chatId)!);
    this.skills.drop(this.read(chatId)!);
    const children = this.repo.setting<string[]>(`auto.children/${chatId}`, []);
    this.repo.saveSetting('auto.all', this.repo.setting<string[]>('auto.all', []).filter((id) => !children.includes(id)));
    this.repo.saveSetting('auto.runs', this.repo.setting<string[]>('auto.runs', []).filter((id) => id !== chatId));
    this.repo.saveSetting(`auto.children/${chatId}`, []);
    this.runs.delete(chatId);
    this.repo.saveSetting(RUN(chatId), null);
    return children;
  }

  close() {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    // The saved run still says "working": the next start turns that into "paused".
    this.closed = true;
    for (const c of this.driving.values()) c.abort();
    for (const a of this.answering.values()) a.control.abort();
  }

  // ---------- the loop ----------

  private go(run: AutoRun, note: string) {
    this.disarm(run.chatId);
    run.awaiting = null;
    delete run.noAgent;
    run.questions = [];
    this.set(run, 'working', note);
    void this.drive(run.chatId);
  }
  private arm(run: AutoRun, least = 1000) {
    this.disarm(run.chatId);
    const wait = Math.min(Math.max(Date.parse(run.until || '') - Date.now() || 0, least), 2 ** 31 - 1);
    this.timers.set(run.chatId, setTimeout(() => {
      const now = this.read(run.chatId);
      if (now?.status !== 'waiting') return;
      if (now.until && Date.parse(now.until) > Date.now()) this.arm(now);
      // Another one began meanwhile: one after the other.
      else if (this.others(run.chatId).some((id) => this.read(id)?.status === 'working')) this.arm(now, 30_000);
      else this.go(now, 'Waited long enough: trying again.');
    }, wait));
  }
  private disarm(chatId: string) {
    clearTimeout(this.timers.get(chatId));
    this.timers.delete(chatId);
  }
  /** An attempt that has no end was cut off. */
  private interruptOpen(run: AutoRun) {
    for (const s of run.steps)
      for (const a of s.attempts)
        if (!a.endedAt) Object.assign(a, { endedAt: new Date().toISOString(), interrupted: true, problem: a.problem || 'Interrupted.' });
  }

  private async drive(chatId: string) {
    const before = this.driving.get(chatId);
    // A paused run whose last turn is still ending: go on after it, never two at once.
    if (before) {
      if (!before.signal.aborted) return;
      this.again.add(chatId);
      return;
    }
    const control = new AbortController();
    this.driving.set(chatId, control);
    const unfollow = this.deps.show ? this.follow(chatId) : () => {};
    try {
      while (!control.signal.aborted && this.read(chatId)?.status === 'working') {
        try {
          await this.phase(chatId, control.signal);
        } catch (e) {
          if (control.signal.aborted || e instanceof Ended) return;
          const run = this.read(chatId)!;
          this.interruptOpen(run);
          // The user changed who may work: the next choice goes by that.
          if (e instanceof Dropped) continue;
          if (e instanceof Again) {
            this.log(run, e.message);
            if (e.why) continue;
            const failed = (this.starts.get(chatId) || 0) + 1;
            this.starts.set(chatId, failed);
            if (failed < 8) continue;
            this.starts.delete(chatId);
            throw new Halt(`The agents could not start several times in a row. ${e.message}`);
          }
          throw e;
        }
      }
    } catch (e) {
      const run = this.read(chatId);
      if (!run || control.signal.aborted) return;
      if (e instanceof Wait) {
        this.set(run, 'waiting', e.message, e.until);
        this.arm(run);
      } else {
        const halt = e instanceof Halt ? e : new Halt(`Something went wrong in Milo: ${(e as Error).message}`, 'paused');
        if (halt instanceof Budget) run.awaiting = 'budget';
        if (halt instanceof Rest) run.awaiting = halt.why;
        if (halt instanceof NoAgent) run.noAgent = true;
        this.set(run, halt.status, halt.message);
        this.news(run, 'needs-you', halt instanceof Rest ? 'Milo waits for you' : halt.status === 'needs-you' ? 'Milo needs you' : 'Milo paused', halt.message);
        if (!(halt instanceof Rest)) this.tell(run, halt.status === 'needs-you' ? `**Milo needs you.** ${halt.message}` : `**Milo paused.** ${halt.message}`);
      }
    } finally {
      unfollow();
      this.driving.delete(chatId);
      if (this.again.delete(chatId) && !this.closed) void this.drive(chatId);
    }
  }
  /** Continued while the last turn was still ending. */
  private again = new Set<string>();
  /** Models whose program ended by itself on a step, once. */
  private crashed = new Set<string>();
  /** Failed starts in a row; any turn that ends normally clears them. */
  private starts = new Map<string, number>();

  private async phase(chatId: string, signal: AbortSignal): Promise<void> {
    const run = this.read(chatId)!;
    switch (run.phase) {
      case 'discuss': return this.discuss(run, signal);
      case 'plan': return this.plan(run, signal);
      case 'work': return this.build(run, signal);
      // A project of an earlier version, which had one step at a time.
      case 'check':
      case 'review': {
        const step = run.steps.find((s) => s.id === run.current);
        if (step && step.status === 'working') step.phase ||= run.phase;
        return this.commit(run, signal, { phase: 'work' });
      }
      case 'polish': return this.polish(run, signal);
      case 'test': return this.test(run, signal);
      case 'finish': return this.finish(run);
    }
  }

  /** Save what a phase decided, unless the run was ended meanwhile. */
  private commit(run: AutoRun, signal: AbortSignal, change: Partial<AutoRun>) {
    if (signal.aborted) throw new Ended();
    Object.assign(run, change);
    this.save(run);
  }

  /** Whether "npm test" runs Node's own tests here: that is what a project without packages can do. */
  private plainNode(run: AutoRun) {
    const root = this.folder(run.chatId);
    if (!root) return false;
    try {
      return /^node --test\b/.test(JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).scripts?.test || '');
    } catch {
      return !existsSync(path.join(root, 'package.json')) && !run.options.installs;
    }
  }

  private addSteps(run: AutoRun, steps: { title: string; goal: string; difficulty: AutoStep['difficulty']; checks: AutoStep['checks']; work?: WorkKind | null; files?: string[] | null; after?: number[] | null; matters?: boolean | null; skills?: string[] | null; plugins?: string[] | null; login?: Omit<AutoLogin, 'id' | 'state'> | null }[], replanned = 0, part: AutoStep['part'] = run.options.routine ? 'routine' : run.repairing ? 'repair' : 'build') {
    // Only planned, never worked on: nothing of it has to be remembered.
    run.steps = run.steps.filter((s) => s.status !== 'waiting' || s.attempts.length);
    const ids = steps.map(() => randomUUID());
    // Steps that need the same service share one sign-in.
    const signIn = (l: Omit<AutoLogin, 'id' | 'state'>) => {
      const known = run.logins?.find((x) => x.service.toLowerCase() === l.service.toLowerCase());
      if (known) {
        const more = l.values.filter((v) => !known.values.some((k) => k.name === v.name));
        if (more.length) Object.assign(known, { values: [...known.values, ...more], state: known.state === 'done' ? 'open' : known.state });
        return known.id;
      }
      const login: AutoLogin = { ...l, id: randomUUID(), state: 'open' };
      (run.logins ||= []).push(login);
      return login.id;
    };
    const plain = this.plainNode(run);
    const added = steps.map(({ files, after, matters, login, skills, plugins, ...s }, i): AutoStep => ({
      id: ids[i], ...s, work: s.work || guessWork({ ...s, files }), checks: withTests(s.checks, files || [], plain), ...(files?.length ? { files: files.map((f) => f.replaceAll('\\', '/').replace(/^\.\//, '')) } : {}), ...(matters ? { matters } : {}), ...this.skills.of(run, skills, { work: s.work, files }), ...this.plugins.of(run, plugins), ...(login ? { login: signIn(login) } : {}),
      // Only what stands before it can come before it. Without a word about it, that is everything.
      after: (after ? after.filter((n) => n <= i) : steps.slice(0, i).map((_s, n) => n + 1)).map((n) => ids[n - 1]), kind: 'build', part, replanned: i ? 0 : replanned, status: 'waiting', attempts: [], verdict: '',
    }));
    run.steps.push(...added);
    return added;
  }

  /** It is the user's turn: the run rests until they answer. */
  private ask(run: AutoRun, signal: AbortSignal, awaiting: 'reply' | 'approval', change: Partial<AutoRun> = {}) {
    this.commit(run, signal, change);
    // They said something meanwhile: that is heard first.
    if (run.feedback.length) {
      if (awaiting === 'approval') run.phase = 'plan';
      this.save(run);
      return;
    }
    run.awaiting = awaiting;
    this.set(run, 'needs-you', WAITS[awaiting]);
  }

  /** What the lead found out about the user's files, as a file that every agent of the project can read. */
  private async keepFindings(run: AutoRun, text: string | null | undefined) {
    const root = this.folder(run.chatId);
    if (!text || !root || !run.references?.length) return;
    const folder = path.join(root, 'references');
    const file = path.join(folder, FINDINGS_FILE);
    try {
      await mkdir(folder, { recursive: true });
      const known = run.references.some((r) => r.path === `references/${FINDINGS_FILE}`);
      const there = await lstat(file).catch(() => null);
      // Only Milo's own file is replaced, and nothing is written through a link.
      if ((await lstat(folder)).isSymbolicLink() || (there && (!known || !there.isFile()))) return;
      await writeFile(file, `# What the files of this project say\n\n${text}\n`);
      if (!known) run.references.push({ name: 'What the lead found in the files', path: `references/${FINDINGS_FILE}`, kind: 'findings', about: 'read this first' });
      this.log(run, `Saved what the files say in references/${FINDINGS_FILE}.`);
    } catch {
      this.log(run, 'Milo could not save what the lead found in the files.');
    }
  }

  private async discuss(run: AutoRun, signal: AbortSignal) {
    // A free model that forgets the format has still said something.
    const plain = (text: string) => (text.trim() && !/^\s*[{`]/.test(text) ? { message: text.trim().slice(0, 12_000), questions: [], ready: false, findSkills: [], findings: null } : null);
    const talk = await this.lead(run, signal, () => talkRequest(run), autoTalkSchema, () => '', plain);
    this.aboutUser(run, talk.aboutUser);
    if (signal.aborted) throw new Ended();
    await this.keepFindings(run, talk.findings);
    const text = [talk.message, talk.questions.map((q, i) => `${i + 1}. ${q.question}`).join('\n')].filter(Boolean).join('\n\n');
    (run.discussion ||= []).push({ by: 'lead', text });
    this.tell(run, text);
    if (talk.findSkills.length && this.skills.maySearch(run) && !run.skillWords?.length) {
      run.skillWords = withLook(talk.findSkills.slice(0, SKILL_LIMITS.words));
      this.skills.begin(run.skillWords);
    }
    if (talk.ready && run.discussion.some((t) => t.by === 'user')) {
      this.commit(run, signal, { phase: 'plan' });
      this.log(run, 'You asked for the plan.');
    } else this.ask(run, signal, 'reply', { questions: talk.questions });
  }

  /** Documents from before Milo kept their text beside them get it now. */
  private async readDocuments(run: AutoRun) {
    const root = this.folder(run.chatId);
    if (!root || !this.deps.attachments?.read) return;
    for (const r of run.references || []) {
      if (!isDocument(r) || r.text || !r.path.startsWith('references/')) continue;
      try {
        const file = path.join(root, r.path);
        if ((await lstat(path.dirname(file))).isSymbolicLink() || !(await lstat(file)).isFile()) continue;
        const text = await this.deps.attachments.read(r.name, await readFile(file));
        if (!text) continue;
        const beside = `${r.path}.md`;
        // Nothing that is there is replaced; the same text from an earlier try is used.
        await writeFile(path.join(root, beside), text, { flag: 'wx' }).catch(async (e: NodeJS.ErrnoException) => {
          if (e.code !== 'EEXIST' || (await readFile(path.join(root, beside), 'utf8')) !== text) throw e;
        });
        r.text = beside;
        this.log(run, `Milo read ${r.name} and put its text beside it.`);
      } catch {
        this.log(run, `Milo could not read ${r.name}.`);
      }
    }
  }

  /** The steps of a routine were agreed long ago: every run does the same ones. */
  private planned(run: AutoRun, signal: AbortSignal, { name, steps, plugins, skills }: AutoRoutine) {
    run.plugins = structuredClone(plugins);
    if (skills?.length) run.skills = structuredClone(skills);
    run.summary = name;
    const added = this.addSteps(run, steps.map((s) => ({ title: s.title, goal: s.goal, difficulty: s.difficulty, work: s.work, plugins: s.plugins, skills: s.skills, files: [s.file], checks: [{ type: 'file' as const, path: s.file }] })), AUTO_LIMITS.replans, 'routine');
    added.forEach((s, i) => (s.prompt = steps[i].prompt));
    this.commit(run, signal, { phase: 'work', current: added[0].id, approved: true });
  }

  /** Before anybody plans, Milo looks into the user's films, recordings and pictures. */
  private async material(run: AutoRun, signal: AbortSignal) {
    const root = this.folder(run.chatId);
    if (!this.deps.material || !root || run.options.routine) return;
    if (run.material === undefined) {
      const is = await this.deps.material.is(root).catch(() => false);
      if (signal.aborted) throw new Ended();
      this.commit(run, signal, { material: is });
    }
    if (!run.material || run.lead?.briefed || this.seen.has(run.chatId)) return;
    this.log(run, 'Milo looks into your films, recordings and pictures. The first time takes a while.');
    const look = (words: boolean) => this.deps.material!.look(root, words, signal);
    try {
      let { text, speaks } = await look(!run.options.share);
      if (speaks && run.options.share) {
        // What people say in a recording is private, whatever the switch for the project says.
        this.commit(run, signal, { options: { ...run.options, share: false } });
        this.log(run, 'Somebody speaks in your recordings, so this project uses only services that do not learn from them.');
        ({ text } = await look(true));
      }
      this.seen.set(run.chatId, text);
    } catch (e) {
      if (signal.aborted) throw new Ended();
      this.log(run, `Milo could not look into the files: ${(e as Error).message.slice(0, 200)}`);
      this.seen.set(run.chatId, '');
    }
  }
  /** What was seen in the user's own files, for the primary agent. */
  private seen = new Map<string, string>();
  /** The user's own files have to stay as they are. Somebody has to hear it when one did not. */
  private async untouched(run: AutoRun, step: AutoStep) {
    const root = this.folder(run.chatId);
    if (!run.material || !root || !this.deps.material) return;
    const now = (await this.deps.material.touched(root).catch(() => [])).filter((f) => !run.touched?.includes(f));
    if (!now.length) return;
    run.touched = [...(run.touched || []), ...now];
    const names = now.slice(0, 5).join(', ') + (now.length > 5 ? ` and ${now.length - 5} more` : '');
    this.log(run, `Your own files are not what they were after “${step.title}”: ${names}.`);
    this.news(run, 'needs-you', 'Files of yours were changed', `${names}. Milo told the agents to leave them alone. Look at them, and take them back from your copy if you need to.`, step.id);
    run.notices.push(`After “${step.title}”, these files of the user are changed or gone: ${names}. That must not happen again. Say in the next prompts that nobody touches them.`);
  }

  private async plan(run: AutoRun, signal: AbortSignal) {
    if (run.options.routine && !run.steps.length) return this.planned(run, signal, run.options.routine);
    await this.readDocuments(run);
    const first = !run.steps.some((s) => s.attempts.length);
    let asked = false, askedScene = 0, askedKit = false;
    const weak = Boolean(run.options.free) && isWebsite(run.statement);
    const most = run.options.agents ?? AUTO_AGENTS;
    let { offers, problem } = await this.skills.offers(run, signal);
    /** The conversation in which the lead asked Milo to look for skills. */
    let searched = '';
    const looks = (p: AutoPlan) => !searched && !p.steps?.length && ((this.skills.maySearch(run) && p.findSkills.length > 0) || (this.plugins.maySearch(run) && p.findPlugins.length > 0));
    const request = () => (searched && searched === run.lead?.chatId ? foundRequest(run, offers, problem, this.plugins.offers(run), this.skills.looks(run, offers)) : planRequest(run, offers, !searched && this.skills.maySearch(run), this.plugins.offers(run), !searched && this.plugins.maySearch(run), this.skills.looks(run, offers)));
    const answer = () => this.lead(run, signal, request, autoPlanSchema, (p) => {
      if (looks(p)) return '';
      if (first && !p.steps?.length && !p.ask) return '"steps" is missing.';
      const scenes = this.deps.siteKit && first && askedScene < 2 ? twoScenes(p, weak) : '';
      if (scenes) return askedScene++, `${scenes} Give the whole plan again.`;
      if (weak && this.deps.siteKit && first && !askedKit && p.steps?.length && (!p.kit?.scene || ownFrame(p))) return (askedKit = true), `${ownFrame(p) || NO_KIT}\n\n${planWithScene()}\n\nGive the whole plan again.`;
      // Asked about once: the user may have named a file for another reason.
      const lost = first && !asked && p.steps?.length ? namedFiles(run.statement).filter((f) => !JSON.stringify([p.steps, p.prompt]).includes(f)) : [];
      // Free models need many minutes for a plan, more than the waits would cost.
      const waits = first && !asked && !run.options.free && !run.discussion?.some((t) => t.text.includes(PLANNED)) ? lonely(p.steps || [], most) : '';
      if (!lost.length && !waits) return '';
      asked = true;
      return [lost.length ? `the user named ${lost.join(', ')}, and no step mentions ${lost.length === 1 ? 'it' : 'them'}. Use exactly these names where the user asked for such a file.` : '', waits, 'Give the whole plan again.'].filter(Boolean).join(' ');
    });
    let plan = await answer();
    if (looks(plan)) {
      searched = run.lead!.chatId;
      await this.keepFindings(run, plan.findings);
      if (plan.findSkills.length && this.skills.maySearch(run)) this.commit(run, signal, { skillWords: (first ? [...new Set([...withLook(plan.findSkills.slice(0, SKILL_LIMITS.words)), ...(run.skillWords || [])])] : plan.findSkills).slice(0, SKILL_LIMITS.words) });
      const found = plan.findPlugins.length ? this.plugins.search(run, plan.findPlugins, signal) : null;
      ({ offers, problem } = await this.skills.offers(run, signal));
      await found;
      if (signal.aborted) throw new Ended();
      plan = await answer();
    }
    this.aboutUser(run, plan.aboutUser);
    await this.keepFindings(run, plan.findings);
    if (signal.aborted) throw new Ended();
    this.skills.plan(run, plan, offers, first);
    await this.plugins.plan(run, signal, plan, first);
    if (signal.aborted) throw new Ended();
    // A plan that only fixes problems describes the fix. The user still gets the description of the whole result.
    const fixes = !first && run.issues.length > 0;
    if (plan.summary && (first || (plan.steps?.length && !fixes) || !run.summary)) run.summary = plan.summary;
    // A plan that was never approved is replaced as a whole.
    run.assumptions = first ? plan.assumptions : [...new Set([...run.assumptions, ...plan.assumptions])].slice(-40);
    if (plan.design) run.design = plan.design;
    if (plan.directions && plan.directions.length > 1) run.directions = plan.directions.map((d) => ({ name: d.name, idea: d.idea, taken: Boolean(d.taken) }));
    // Two askings did not help: Milo's scene stands in for theirs, and its guide goes to whoever builds.
    const kit = this.deps.siteKit ? readKit(weak && first && twoScenes(plan, true) ? { ...plan.kit, scene: true } : plan.kit) : null;
    if (first && kit?.scene && oneHand(plan)) this.log(run, 'The page and its scene are one step now, because they only fit when one agent makes both.');
    if (kit) {
      run.kit = kit;
      this.log(run, `Milo’s ready parts for this website: ${[kit.scene ? 'a 3D scene that moves with scrolling' : '', kit.fonts.length ? `the fonts ${kit.fonts.map((id) => SITE_FONTS.find((f) => f.id === id)!.family).join(' and ')}` : ''].filter(Boolean).join(', and ')}.`);
    } else if (first) delete run.kit;
    if (plan.contract) run.contract = plan.contract;
    else if (first) delete run.contract;
    if (plan.features?.length && (first || !fixes)) run.features = first ? plan.features : [...new Set([...(run.features || []), ...plan.features])].slice(-40);
    // A repair adds no conditions: a small thing on that list would be a serious fault at the next test, again and again.
    if (plan.acceptance?.length && !(fixes && run.repairing && run.acceptance?.length)) run.acceptance = first ? plan.acceptance : [...new Set([...(run.acceptance || []), ...plan.acceptance])].slice(-40);
    for (const s of plan.sources || []) {
      const known = run.references?.find((r) => isDocument(r) && (r.path === s.file || r.text === s.file || r.name === s.file));
      if (known) (run.sourceUse ||= {})[known.path] = s.use;
    }
    if (plan.howToRun && !(fixes && run.howToRun)) run.howToRun = plan.howToRun;
    if (!plan.steps?.length && fixes) {
      // Known problems are never left because an answer had no steps in it.
      const list = run.issues.map((i) => `- ${i}`).join('\n');
      plan.steps = [{ title: 'Repair what the final test found', goal: `These problems are gone:\n${list}`.slice(0, 4000), difficulty: 'normal', checks: this.known(run) }];
      plan.prompt = [plan.prompt, `The final test found these problems. Repair every one that is real, and say for the others why they are not:\n${list}`].filter(Boolean).join('\n\n');
      this.log(run, 'The plan named no steps for the problems that were found, so Milo made one of them.');
    }
    run.issues = [];
    if (!plan.steps?.length) {
      this.tell(run, plan.summary || 'There is nothing to change.');
      this.commit(run, signal, { status: 'finished', note: 'Answered. Nothing had to be built.', phase: 'finish' });
      this.set(run, 'finished', run.note);
      return;
    }
    delete run.recap;
    const added = this.addSteps(run, plan.steps);
    for (const [n, text] of Object.entries(plan.prompts || {})) if (added[Number(n) - 1]) added[Number(n) - 1].prompt = text;
    const { rounds, together } = planRounds(added.map((s) => ({ after: (s.after || []).map((id) => added.findIndex((x) => x.id === id) + 1) })), most);
    const team = together > 1 ? `Up to ${together} agents work at the same time: ${added.length} steps in ${rounds} rounds.` : added.length > 1 && most > 1 ? 'One agent works at a time here, because each step needs the one before.' : '';
    const propose = this.talking(run);
    if (propose) {
      // The plan itself is on the screen, so the conversation only says that it is there.
      const words = plan.message || 'The plan is ready. Read it, then approve it or tell me what to change.';
      (run.discussion ||= []).push({ by: 'lead', text: `${words}\n${PLANNED} ${added.map((a) => a.title).join('; ')})` });
      this.tell(run, [words, team].filter(Boolean).join('\n\n'));
    } else this.tell(run, [first ? '**Plan**' : '**Next steps**', plan.message, plan.summary, added.map((s, i) => `${i + 1}. ${s.title}`).join('\n'), team, plan.assumptions.length ? `Assumptions:\n${plan.assumptions.map((a) => `- ${a}`).join('\n')}` : ''].filter(Boolean).join('\n\n'));
    added[0].prompt = plan.prompt || '';
    this.commit(run, signal, { phase: 'work', current: added[0].id });
    this.log(run, `${agentName(run.lead!)} planned ${added.length} step${added.length === 1 ? '' : 's'}.`);
    if (propose) this.ask(run, signal, 'approval');
    else this.askLogins(run);
  }

  /** The folder a step is done in: its own copy, or the project itself. */
  private place(run: AutoRun, step: AutoStep | null) {
    return step?.place || this.folder(run.chatId);
  }
  /** Sign-ins are named at once, so the user can do them long before a step needs them. */
  private askLogins(run: AutoRun) {
    const open = (run.logins || []).filter((l) => l.state === 'open');
    for (const l of open) this.news(run, 'login', `${l.service} needs your sign-in`, `${l.why} Whenever it suits you: everything else goes on meanwhile.`);
  }

  /** Steps that can go on now, in the order of the plan. */
  private ready(run: AutoRun) {
    const build = run.steps.filter((s) => s.kind === 'build');
    const over = (id: string) => {
      const s = build.find((x) => x.id === id);
      return !s || s.status === 'done' || s.status === 'replaced';
    };
    return build.filter((s, i) => {
      if (!['waiting', 'working'].includes(s.status) || s.held || s.mine) return false;
      if (s.login && run.logins?.find((l) => l.id === s.login)?.state === 'open') return false;
      if (this.plugins.waits(run, s)) return false;
      return s.status === 'working' || (s.after ? s.after.every(over) : build.slice(0, i).every((x) => over(x.id)));
    });
  }

  /**
   * Builds every step of the plan. Steps that need nothing of each other and own different files are done at the same
   * time, each in its own copy of the project. One that has to wait or needs the user does not hold up the others.
   */
  private async build(run: AutoRun, signal: AbortSignal) {
    await this.tryModels(run, signal);
    await this.prepareGit(run, signal);
    await this.putKit(run);
    if (signal.aborted) throw new Ended();
    const active = new Map<AutoStep, Promise<void>>();
    /** Steps that cannot go on for now, and why. */
    const rests = new Map<AutoStep, unknown>();
    const most = Math.max(1, Math.min(4, run.options.agents ?? AUTO_AGENTS));
    const apart = (a: AutoStep, b: AutoStep) => Boolean(a.files?.length && b.files?.length) && !a.files!.some((f) => b.files!.some((g) => overlaps(f, g)));
    let noted = '';
    try {
      for (;;) {
        if (signal.aborted) throw new Ended();
        const root = this.folder(run.chatId);
        const waiting = this.ready(run).filter((s) => !active.has(s) && !rests.has(s));
        for (const step of waiting) {
          if (active.size >= most) break;
          if (step.place && !existsSync(step.place)) Object.assign(step, { place: undefined, holds: undefined, phase: 'work' });
          const beside = [...active.keys()];
          // A step in the project folder itself is alone there.
          if (beside.some((o) => !o.place || !apart(o, step))) continue;
          const together = beside.length > 0 || (most > 1 && waiting.some((o) => o !== step && apart(o, step)));
          if (together && !step.place && root) {
            const why = this.deps.places ? (step.attempts.length ? 'started' : await canCopy(root, run.git)) : 'none';
            if (!why) {
              const place = path.join(this.deps.places!, run.chatId.slice(0, 8), step.id.slice(0, 8));
              const opened = await this.inTurn(`join/${run.chatId}`, () => openPlace(root, run.git!, place)).then(() => true, (e: Error) => (this.log(run, `“${step.title}” gets no copy of its own: ${e.message.split('\n')[0].slice(0, 200)}`), false));
              if (signal.aborted) throw new Ended();
              if (opened) Object.assign(step, { place, holds: run.steps.filter((s) => s.status === 'done').map((s) => s.id) });
            } else if (this.deps.places && why !== 'started' && noted !== why) this.log(run, (noted = why));
          }
          if (beside.length && !step.place) continue;
          if (step.status === 'waiting') this.news(run, 'start', step.title, step.place ? 'Built at the same time as other steps.' : '', step.id);
          step.status = 'working';
          run.current = step.id;
          this.save(run);
          active.set(step, this.drivenStep(run, signal, step).catch((e) => void rests.set(step, e)).finally(() => active.delete(step)));
          if (!step.place) break;
        }
        if (!active.size) break;
        const woken = new Promise<void>((r) => this.wakes.set(run.chatId, r));
        await Promise.race([...active.values(), woken]);
        // The user did something about a step: one that rested is tried again with the next look.
      }
    } finally {
      this.wakes.delete(run.chatId);
      // Nothing of this run works on after its loop has ended.
      if (active.size) await Promise.allSettled(active.values());
    }
    const errors = [...rests.values()];
    if (signal.aborted) throw new Ended();
    const worst = errors.find((e) => e instanceof Halt) || errors.find((e) => !(e instanceof Wait)) || errors.sort((a, b) => (a as Wait).until.localeCompare((b as Wait).until))[0];
    if (worst) throw worst;
    const left = run.steps.filter((s) => s.kind === 'build' && ['waiting', 'working'].includes(s.status));
    if (left.length) {
      const open = (run.logins || []).filter((l) => l.state === 'open' && left.some((s) => s.login === l.id));
      const held = left.filter((s) => s.held || s.mine);
      if (held.length) throw new Rest(`${held.map((s) => `“${s.title}”`).join(' and ')} ${held.some((s) => s.mine) ? 'is in your hands' : 'was paused by you'}, and nothing else can go on without it.`, 'held');
      const asks = left.filter((s) => this.plugins.waits(run, s));
      const loads = asks.filter((s) => this.plugins.loads(run, s));
      if (loads.length && loads.length === asks.length) throw new Rest(`${loads.map((s) => `“${s.title}”`).join(' and ')} ${loads.length === 1 ? 'waits' : 'wait'} for the download that you allowed. Everything else is done, and Milo goes on by itself.`, 'plugin');
      if (asks.length) throw new Rest(`${asks.map((s) => `“${s.title}”`).join(' and ')} ${asks.length === 1 ? 'waits' : 'wait'} for your word about a plugin. Everything else is done.`, 'plugin');
      if (open.length) throw new Rest(`Everything that does not need ${open.map((l) => l.service).join(' or ')} is done. Sign in, and Milo goes on.`, 'login');
      // Nothing can hold these any more: what they waited for is gone.
      for (const s of left) s.after = [];
      return this.save(run);
    }
    if (await this.lookAgain(run, signal)) return;
    this.commit(run, signal, { phase: run.options.routine ? 'finish' : this.polishes(run) ? 'polish' : 'test', current: null, prompt: '' });
  }
  /** Hard steps that a free model accepted while the plans rested are judged once more, by Codex or Claude, before the end. */
  private async lookAgain(run: AutoRun, signal: AbortSignal) {
    const due = run.steps.filter((s) => s.recheck && s.kind === 'build' && s.status === 'done');
    if (!due.length) return false;
    // The user wants no waiting: the look comes only when somebody can do it now.
    const nobody = run.options.free || (run.options.freeLead && !(await this.agents(run)).some((a) => a.runtime !== 'opencode' && a.ready));
    for (const s of due) {
      delete s.recheck;
      if (!nobody) Object.assign(s, { rechecking: true, status: 'working', phase: 'review' });
    }
    this.commit(run, signal, {});
    if (nobody) return false;
    this.log(run, `Codex or Claude looks again at what a free model accepted meanwhile: ${due.map((s) => `“${s.title}”`).join(', ')}.`);
    return true;
  }

  /** One step from its first turn to its last check. */
  private async drivenStep(run: AutoRun, signal: AbortSignal, step: AutoStep) {
    let failed = 0;
    while (step.status === 'working' && !step.held && !step.mine && !this.plugins.waits(run, step)) {
      if (signal.aborted) throw new Ended();
      try {
        const phase = (step.phase ||= 'work');
        if (phase === 'work') {
          await this.work(run, signal, step);
          failed = 0;
        } else if (phase === 'check') await this.check(run, signal, step);
        else await this.review(run, signal, step);
      } catch (e) {
        if (signal.aborted) throw new Ended();
        for (const a of step.attempts) if (!a.endedAt) Object.assign(a, { endedAt: new Date().toISOString(), interrupted: true, problem: a.problem || 'Interrupted.' });
        this.save(run);
        if (e instanceof Dropped) continue;
        if (!(e instanceof Again)) throw e;
        this.log(run, e.message);
        // One service less to choose from is no failure.
        if (!e.why && ++failed >= 8) throw new Halt(`The agents could not start several times in a row. ${e.message}`);
      }
    }
  }
  /** One after another, for whatever only one may do at a time. */
  private queues = new Map<string, Promise<unknown>>();
  private inTurn<T>(name: string, work: () => Promise<T>): Promise<T> {
    const mine = (this.queues.get(name) || Promise.resolve()).then(work, work);
    const settled = mine.catch(() => {}).finally(() => this.queues.get(name) === settled && this.queues.delete(name));
    this.queues.set(name, settled);
    return mine;
  }
  private async leave(root: string, place: string) {
    await this.deps.cli.leave?.(place);
    await closePlace(root, place);
  }
  /** The step is joined already. Windows may still hold its copy for a moment, which is no news for the user. */
  private async leaveLater(root: string, place: string, waits = [60_000, 300_000]) {
    await this.leave(root, place).catch(() => {
      if (waits.length) setTimeout(() => void this.leaveLater(root, place, waits.slice(1)), waits[0]).unref();
    });
  }
  /** Copies of steps that are not going on. */
  private async dropPlaces(run: AutoRun) {
    const root = this.folder(run.chatId);
    for (const s of run.steps) {
      if (!s.place) continue;
      const place = s.place;
      delete s.place;
      if (root) await this.inTurn(`join/${run.chatId}`, () => this.leave(root, place)).catch(() => {});
    }
  }

  private async work(run: AutoRun, signal: AbortSignal, step: AutoStep) {
    const root = this.place(run, step);
    const map = root ? await projectMap(root).catch(() => '') : '';
    const prompt = step.prompt || stepPrompt(run, step);
    const login = run.logins?.find((l) => l.id === step.login);
    const signedIn = !login ? '' : login.state === 'done' ? `The user signed in to ${login.service}.${login.values.length ? ` The project’s .env file holds ${login.values.map((v) => v.name).join(', ')}. You cannot read it: the program and its tests read it when they run. Never print these values, and keep .env out of Git.` : ''}` : `The user goes on without ${login.service} for now. Build this so that it works without it, with local data, and starts to use it as soon as ${login.values.map((v) => v.name).join(', ') || 'it'} is there.`;
    // The lead may describe a fault in its own words; whoever repairs it gets the measured facts as well.
    const bad = step.attempts.at(-1)?.checks.filter((c) => c.status !== 'passed' && !prompt.includes(c.detail.slice(-300))) || [];
    const facts = (since: number) => (since === step.attempts.length && bad.length ? `What did not pass:\n${bad.map((c) => `- ${checkText(c.check)}: ${c.detail.slice(-2500)}`).join('\n')}` : '');
    const skills = await this.skills.give(run, step, signal);
    const plugins = await this.plugins.ready(run, step, signal);
    if (signal.aborted) throw new Ended();
    // One of them changed: the step waits for the user's word.
    if (this.plugins.waits(run, step)) return;
    const decided = this.plugins.results(run, step);
    // Its agent only waited for the user, and goes on where it was.
    const onward = decided.text ? 'Go on with this step from where you are, and finish it.' : '';
    const attempt = await this.attempt(run, signal, step, (since, pick) => [since ? '' : skills(pick), since && onward ? '' : prompt, since ? '' : plugins, decided.text, onward, signedIn, facts(since), handoff(run, step, since, agentName), workerRules(run, step, since > 0, map)].filter(Boolean).join('\n\n'));
    this.log(run, `${agentName(attempt.pick)} worked on “${step.title}”.`);
    await this.untouched(run, step);
    decided.read();
    if (this.plugins.asked(run, step)) {
      // Not finished: it goes on with the answer. That is no repair, and the same agent knows it best.
      step.joins = (step.joins || 0) + 1;
      step.wanted ||= attempt.pick;
      return this.save(run);
    }
    this.move(run, signal, step, 'check');
  }
  private move(run: AutoRun, signal: AbortSignal, step: AutoStep, phase: 'work' | 'check' | 'review', prompt?: string) {
    if (signal.aborted) throw new Ended();
    step.phase = phase;
    if (prompt !== undefined) step.prompt = prompt;
    this.save(run);
  }

  /** Once per run, before the first change: from here on every finished step can be found and taken back. */
  private async prepareGit(run: AutoRun, signal: AbortSignal) {
    if (!run.options.git || run.git) return;
    const root = this.folder(run.chatId);
    if (!root) return;
    const state = await openGit(root).catch((e: Error) => ({ on: false, note: `Steps are not saved in Git: ${e.message.split('\n')[0].slice(0, 200)}`, branch: '' }));
    this.commit(run, signal, { git: state });
    if (state.note) this.log(run, state.note);
  }
  /**
   * Joins an accepted step into the project. Others may have finished meanwhile: then its work is put on top of theirs
   * and checked again first, and where both changed the same lines, its agent brings them together.
   */
  private async join(run: AutoRun, signal: AbortSignal, step: AutoStep): Promise<boolean> {
    const place = step.place;
    const root = this.folder(run.chatId);
    if (!place) return true;
    if (!root) throw new Halt('The project folder is not available any more.', 'paused');
    const files = [...new Set(step.attempts.flatMap((a) => a.files))];
    const back = (prompt: string, why: string) => this.fit(run, signal, step, prompt, why);
    for (let round = 0; round < 3; round++) {
      // The user, or whoever tested the whole, may have edited the same files in the project itself: that is kept too.
      if (run.git?.on) await saveStep(root, run.git, files, 'Changes made beside the steps');
      const state = await refreshPlace(root, place, files, step.title);
      if (signal.aborted) throw new Ended();
      if (state.ok) {
        if (state.commit) step.commit = await joinPlace(root, run.git!, state.commit);
        delete step.place;
        delete step.holds;
        await this.leaveLater(root, place);
        return true;
      }
      step.holds = run.steps.filter((s) => s.status === 'done').map((s) => s.id);
      if (state.why === 'conflict')
        return back(`This step was accepted, but ${CLASH(state.files)}`, `both changed ${state.files.join(', ')}.`);
      const checks = await this.runChecks(run, signal, allChecks(run, step), step);
      const bad = checks.filter((c) => c.status !== 'passed');
      if (bad.length) {
        step.attempts.at(-1)!.checks = checks;
        return back(`This step was accepted, but together with what other steps added meanwhile some checks do not pass. The folder now holds everything. ${this.repair(step.attempts.at(-1)!)}`, `${bad.map((c) => checkText(c.check)).join(', ')} did not pass with them.`);
      }
    }
    throw new Halt(`“${step.title}” could not be joined, because the project kept changing.`, 'paused');
  }
  /** Its agent brings the step together with what others did meanwhile. That is no fix of its own work. */
  private fit(run: AutoRun, signal: AbortSignal, step: AutoStep, prompt: string, why: string) {
    step.joins = (step.joins || 0) + 1;
    step.wanted ||= step.attempts.at(-1)!.pick;
    this.move(run, signal, step, 'work', prompt);
    this.log(run, `“${step.title}” is fitted to the other steps: ${why}`);
    return false;
  }
  /**
   * What other steps finished meanwhile comes into this step's copy before it is checked and looked at: a page would
   * else be judged without their files. False: both changed the same lines, and its agent goes on.
   */
  private async catchUp(run: AutoRun, signal: AbortSignal, step: AutoStep): Promise<boolean> {
    const root = this.folder(run.chatId);
    const { place } = step;
    if (!place || !root) return true;
    const files = [...new Set(step.attempts.flatMap((a) => a.files))];
    const state = await this.inTurn(`join/${run.chatId}`, () => catchUp(root, place, files, step.title));
    if (signal.aborted) throw new Ended();
    if (!state) return true;
    step.holds = run.steps.filter((s) => s.status === 'done').map((s) => s.id);
    return state.ok || state.why !== 'conflict' ? true : this.fit(run, signal, step, `Meanwhile ${CLASH(state.files)}`, `both changed ${state.files.join(', ')}.`);
  }
  private async checkpoint(run: AutoRun, step: AutoStep) {
    const root = this.folder(run.chatId);
    if (!run.git?.on || !root) return;
    try {
      const files = [...step.attempts.flatMap((a) => a.files), ...(run.references || []).map((f) => f.path)];
      const commit = await saveStep(root, run.git, files, step.title);
      if (commit) step.commit = commit;
    } catch (e) {
      run.git = { ...run.git, on: false, note: `Milo stopped saving steps in Git: ${(e as Error).message.split('\n')[0].slice(0, 200)}` };
      this.log(run, run.git.note);
    }
  }

  /**
   * How many attempts at this step this agent already knows from its own conversation, 0 for none. It also
   * finds an agent that comes back after another one, as long as its conversation still has room.
   */
  private knownBy(step: AutoStep | null | undefined, pick: Pick<AutoPick, 'runtime' | 'route' | 'model'>) {
    const at = step?.attempts.findLastIndex((a) => !a.interrupted && a.pick.runtime === pick.runtime && a.pick.route === pick.route && a.pick.model === pick.model) ?? -1;
    if (at < 0) return 0;
    return (this.repo.setting<number | null>(`auto.context/${step!.attempts[at].chatId}`, null) ?? 0) > WORK_CONTEXT ? 0 : at + 1;
  }

  /** Free models at their tiny task, while the project goes on. */
  private trying = new Map<string, Promise<void>>();
  /** Work starts as soon as two good ones are known, or after a few minutes; the others are tested beside it. */
  private enough = new Map<string, Promise<void>>();
  /**
   * Once per project: every model that Milo does not know yet does one tiny task, and Milo measures the result. Free
   * models do it beside the project; Codex and Claude models once ever, a few at a time and never the costliest.
   */
  private async tryModels(run: AutoRun, signal: AbortSignal) {
    const { tryouts } = this.deps;
    if (!tryouts || run.tried) return;
    this.commit(run, signal, { tried: true });
    const env = runtimeEnvironment('codex', { route: 'subscription' });
    const look = this.deps.look && ((folder: string) => this.deps.look!(folder, true));
    const allow = this.allow(run).allow;
    const note = (name: string, points: number, why: string) => this.log(run, `Small test: ${name} got ${points} of 100 points${why ? ` (${why})` : ''}.`);
    const base = await tryoutFolder(path.join(tryouts, run.chatId)).catch(() => null);
    if (!base) return;
    if ((run.options.openCode || run.options.free) && this.deps.cli.tryout) {
      const { tryout } = this.deps.cli;
      let start = () => {};
      const limit = setTimeout(() => start(), ENOUGH_MS);
      limit.unref();
      this.enough.set(run.chatId, new Promise<void>((r) => (start = r)));
      signal.addEventListener('abort', () => start(), { once: true });
      // Who did well in an earlier project need not be waited for: the tests of the others run beside the plan.
      if (this.scores.good(GOOD_POINTS).filter((m) => allow(m, false)).length >= 2) start();
      const free = (async () => {
        const folder = path.join(base, 'free');
        await tryoutFolder(folder);
        // One after another: a page is measured best when nothing else is drawn.
        let line = Promise.resolve();
        let good = 0;
        await tryout(folder, TRYOUT, (model) => this.scores.due('opencode', model), signal, (d) => {
          line = line.then(async () => {
            if (signal.aborted) return;
            // The limit of its service says nothing about the model: it is tested another time.
            if (d.limited) return void this.log(run, `${d.name} is not tested now: its free limit is used up.`);
            if (!d.text && isBusy(d.error)) return void this.log(run, `${d.name} is not tested now: its service has too much to do.`);
            if (!d.text && isAway(d.error)) return void this.log(run, `${d.name} is not tested now: its service does not offer it at the moment.`);
            const test = !d.text && !(await readdir(d.folder).catch(() => [])).length ? noAnswer(d.error.slice(0, 160)) : await judge(d.folder, d.text, d.seconds, { look, env, signal });
            // What it did explains the points better than its own words.
            if (d.error && d.text && test.points < GOOD_POINTS) test.note = `${test.note}. ${d.error}`.slice(0, 400);
            this.scores.tested('opencode', d.model, test);
            note(d.name, test.points, test.note);
            if (test.points >= GOOD_POINTS && ++good >= 2) start();
          }).catch((e: Error) => this.log(run, `${d.name} could not be scored: ${e.message.split('\n')[0].slice(0, 200)}`));
        }, reminder, { allow });
        await line;
        // The harder tests are beside the work too.
        start();
        // Who answers is known before a step asks for it.
        if (!run.options.free && !signal.aborted) void this.deps.cli.models('opencode', 'subscription', run.chatId, allow, (m) => this.scores.points('opencode', m) ?? 45, true).catch(() => {});
        await this.tryHard(run, signal, path.join(base, 'hard'), note);
        // Interrupted: what is missing is tested when the project goes on.
        if (signal.aborted) run.tried = false;
      })().catch((e: Error) => void (!signal.aborted && this.log(run, `The free models could not be tested: ${e.message.split('\n')[0].slice(0, 200)}`)));
      this.trying.set(run.chatId, free.finally(() => {
        clearTimeout(limit);
        start();
        this.trying.delete(run.chatId);
        this.enough.delete(run.chatId);
      }));
    }
    if (run.options.free) return;
    const due: AutoPick[] = [];
    for (const agent of await this.agents(run)) {
      const route = agent.ready && agent.runtime !== 'opencode' && agent.accounts.find((a) => a.signedIn && !a.until && (!run.accounts[agent.runtime] || run.accounts[agent.runtime] === a.route))?.route;
      if (!route) continue;
      const models = newest(await this.deps.cli.models(agent.runtime, route, run.chatId).catch(() => []));
      for (const m of models.filter((x) => x.id !== 'default' && costOf(agent.runtime, x) < 4 && this.scores.due(agent.runtime, x.id)).slice(0, TRIED_AT_ONCE))
        due.push({ runtime: agent.runtime, route, model: m.id, modelName: m.name, effort: m.efforts.includes('low') ? 'low' : null, cost: costOf(agent.runtime, m), by: 'rules', why: 'Milo tests every model once.' });
    }
    if (due.length) this.log(run, `Milo gives ${due.length} model${due.length === 1 ? '' : 's'} a tiny task, once, to know what each one is good for.`);
    // Some end by themselves without an answer. Those are tried once more, one after another.
    const again: (() => Promise<void>)[] = [];
    const tryOne = async (pick: AutoPick, i: number, second = false): Promise<void> => {
      const folder = path.join(base, `plan-${i + 1}${second ? '-again' : ''}`);
      await tryoutFolder(folder);
      const started = Date.now();
      const chat = this.child(run, pick, `Small test of ${pick.modelName}`, 'work', folder);
      try {
        let { result } = await this.turn(run, signal, pick, chat, TRYOUT, 'tryout');
        // It may have written the files in a way that Milo does not allow: a real step would tell it so too.
        const missing = result.outcome === 'complete' ? await reminder(folder) : '';
        if (missing) ({ result } = await this.turn(run, signal, pick, chat, missing, 'tryout'));
        if (result.outcome !== 'complete') {
          this.log(run, `${agentName(pick)} did not finish its small test. ${result.issue?.message || 'It was stopped.'} ${second ? 'It works without points, and is tested again with another project.' : 'Milo tries it once more.'}`);
          if (!second) again.push(() => tryOne(pick, i, true));
          return;
        }
        const test = await judge(folder, result.text, (Date.now() - started) / 1000, { look, env, signal });
        this.scores.tested(pick.runtime, pick.model, test);
        note(agentName(pick), test.points, test.note);
      } catch (e) {
        if (signal.aborted) {
          run.tried = false;
          throw new Ended();
        }
        // Another time: a limit or a lost connection says nothing about the model.
        this.log(run, `${agentName(pick)} is not tested now: ${(e as Error).message}`);
      }
    };
    await Promise.all(due.map((pick, i) => tryOne(pick, i)));
    for (const one of again) await one();
  }

  /**
   * The harder test, for free models that did the small one well: a small project with faults to find and something to
   * add. It runs beside the work, for a few models at a time, and never where a service counts its few requests a day.
   */
  private async tryHard(run: AutoRun, signal: AbortSignal, folder: string, note: (name: string, points: number, why: string) => void) {
    let left = HARD_AT_ONCE;
    const picked = new Map<string, boolean>();
    const due = (model: string) => {
      if (!picked.has(model)) picked.set(model, !fewRequests(model) && this.privacyOf(model) !== 'here' && this.scores.hardDue(model) && left-- > 0);
      return picked.get(model)!;
    };
    if (signal.aborted || !this.scores.anyHardDue()) return;
    await tryoutFolder(folder);
    let line = Promise.resolve();
    const env = runtimeEnvironment('codex', { route: 'subscription' });
    await this.deps.cli.tryout!(folder, HARD_TRYOUT, due, signal, (d) => {
      line = line.then(async () => {
        if (signal.aborted || d.limited || (!d.text && (isBusy(d.error) || isAway(d.error)))) return;
        const test = await judgeHard(d.folder, d.text, d.seconds, { env, signal });
        if (signal.aborted) return;
        this.scores.hardTested(d.model, test);
        note(`${d.name}, in the harder one,`, test.points, test.note);
      }).catch((e: Error) => this.log(run, `${d.name} could not be scored: ${e.message.split('\n')[0].slice(0, 200)}`));
    }, undefined, { allow: this.allow(run).allow, prepare: hardFolder, times: 2 });
    await line;
  }

  /** An attempt's results count for the model's score once, when they are final. */
  private score(run: AutoRun, step: AutoStep, attempt: AutoAttempt, passed: boolean) {
    // Its copy lacked what others finished meanwhile: that is no fault of the model.
    if (!passed && step.place && step.holds && run.steps.some((s) => s.kind === 'build' && s.status === 'done' && !step.holds!.includes(s.id))) return;
    if (!attempt.interrupted && !attempt.byUser) this.scores.worked(attempt.pick.runtime, attempt.pick.model, passed, step.difficulty, this.workOf(step));
  }

  /** The kind of work of a step; planned by an earlier version, it has none yet. */
  private workOf = (step: AutoStep): WorkKind => (step.kind === 'test' ? 'review' : step.work || guessWork(step));

  /** One turn of a worker or tester on this step. */
  private async attempt(run: AutoRun, signal: AbortSignal, step: AutoStep, text: (since: number, pick: AutoPick) => string): Promise<AutoAttempt> {
    const counted = step.attempts.filter((a) => !a.interrupted);
    const wanted = step.wanted;
    const task: AutoTask = {
      role: step.kind === 'test' ? 'tester' : 'worker',
      title: step.title,
      detail: step.goal,
      difficulty: step.difficulty,
      work: this.workOf(step),
      problems: counted.map((a) => a.problem || a.checks.filter((c) => c.status !== 'passed').map((c) => `${checkText(c.check)}: ${c.status}`).join('; ') || 'The lead asked for a fix.'),
      // A tester is someone else than every builder; a fix that did not help goes to someone else than who tried it.
      builtBy: [...new Set((step.kind === 'test' ? run.steps.filter((s) => s.kind === 'build') : [step]).flatMap((s) => s.attempts.filter((a) => !a.interrupted).map((a) => key(a.pick))))],
      matters: step.matters,
      joins: joinsParts(run.steps, step),
      stuck: step.attempts.filter((a) => a.interrupted && !a.limit && a.pick.cost === 0).length > 1,
      costlyLeft: AUTO_LIMITS.costly - (run.costly || 0),
    };
    await this.enough.get(run.chatId);
    const all = await this.candidates(run, step);
    // Nobody tests their own work while another agent is there. Free models of unknown quality alone do not count.
    const others = step.kind === 'test' ? all.filter((c) => !task.builtBy.includes(key(c))) : all.filter((c) => !run.lead || key(c) !== key(run.lead));
    const candidates = (step.kind === 'test' ? others.some((c) => c.runtime !== 'opencode' || pointsOf(c) >= 60) : others.length) ? others : all;
    // The first fix is quickest for whoever did the work: it knows it already. After that, someone else takes over.
    const last = counted.at(-1);
    const same = step.kind === 'build' && counted.length === 1 && !last!.problem && didWork(step, last!) ? candidates.find((c) => c.runtime === last!.pick.runtime && c.route === last!.pick.route && c.model === last!.pick.model) : null;
    delete step.wanted;
    const pick: AutoPick = wanted && this.allowed(run, wanted) && (wanted.runtime !== 'opencode' || all.some((c) => key(c) === key(wanted))) ? { ...wanted } : same ? { ...last!.pick, why: 'It did this step and repairs it.' } : await this.router.pick({ ...task, other: step.kind === 'build' && counted.length > 0 }, candidates, this.jevPicks(run.options));
    if (signal.aborted) throw new Ended();
    if (pick.cost === 4) run.costly = (run.costly || 0) + 1;
    // An agent that already knows this step goes on in the same conversation.
    const since = this.knownBy(step, pick);
    const known = since ? step.attempts[since - 1] : null;
    const request = text(since, pick);
    if (known && !wanted) pick.effort = known.pick.effort;
    const attempt: AutoAttempt = {
      pick, chatId: known?.chatId || this.child(run, pick, step.title, 'work', this.place(run, step)), startedAt: new Date().toISOString(), endedAt: null, report: '', files: [], refused: [], problem: '', interrupted: false, checks: [],
    };
    step.attempts.push(attempt);
    this.log(run, `“${step.title}” goes to ${agentName(pick)}. ${pick.why}`);
    const { result, refused, used } = await this.turn(run, signal, pick, attempt.chatId, request, step.kind === 'test' ? 'tester' : 'worker', step.id, step.kind === 'build' ? { minutes: this.deps.enoughMinutes ?? AUTO_LIMITS.enoughMin[pick.runtime === 'opencode' ? 'free' : 'plan'][step.difficulty], there: () => this.written(run, step, Date.parse(attempt.startedAt)) } : null).catch(async (e: Error) => {
      // Whoever takes over goes on from what this one left in the folder, so Milo writes down what that is and why it stopped.
      if (!signal.aborted) {
        const at = this.place(run, step);
        const files = at ? (await changedSince(at, Date.parse(attempt.startedAt) - 1000).catch(() => [])).slice(0, 200) : [];
        Object.assign(attempt, { endedAt: new Date().toISOString(), interrupted: true, files, problem: e instanceof Dropped ? 'You changed who works here.' : e.message, ...(e instanceof Again && e.why === 'limit' ? { limit: true } : {}) });
        this.save(run);
      }
      throw e;
    });
    const root = this.place(run, step);
    // File systems keep times less exactly than the clock does.
    const written = root ? await changedSince(root, Date.parse(attempt.startedAt) - 1000) : [];
    Object.assign(attempt, {
      endedAt: new Date().toISOString(),
      report: result.text.slice(-20_000),
      files: [...new Set([...result.files.map((f) => (root && path.isAbsolute(f) ? path.relative(root, f) : f)), ...written])].slice(0, 200),
      refused: refused.slice(0, 50),
      used,
      problem: result.outcome === 'complete' ? '' : result.issue?.message || 'The turn was stopped before it was finished.',
    });
    this.save(run);
    return attempt;
  }

  /** Every file that this step owns was written since then; without a list, any file of the product. */
  private async written(run: AutoRun, step: AutoStep, since: number) {
    const root = this.place(run, step);
    if (!root) return false;
    const changed = new Set((await changedSince(root, since - 50)).map((f) => f.replaceAll('\\', '/')));
    const own = (step.files || []).map((f) => f.replaceAll('\\', '/').replace(/^\.\//, '')).filter((f) => !/[*{]|\/$/.test(f));
    // A repair touches only what is wrong.
    const repair = step.attempts.filter((a) => !a.interrupted).length > 1;
    return own.length && !repair ? own.every((f) => changed.has(f)) : changed.size > 0;
  }

  private async runChecks(run: AutoRun, signal: AbortSignal, checks: AutoStep['checks'], step: AutoStep | null = null) {
    const root = this.place(run, step);
    if (!root) throw new Halt('The project folder is not available any more.', 'paused');
    const at = `${run.chatId}/${step?.id || ''}`;
    const results: AutoCheckResult[] = [];
    for (const c of checks) {
      const now = { chatId: run.chatId, stepId: step?.id || null, command: checkText(c), output: '', startedAt: new Date().toISOString() };
      if (c.type === 'command') this.checking.set(at, now);
      results.push(await runCheck(root, c, { output: (text) => (now.output = text), installs: run.options.installs, signal, env: runtimeEnvironment('codex', { route: 'subscription' }) }).finally(() => this.checking.delete(at)));
      if (signal.aborted) throw new Ended();
    }
    return results;
  }

  private async check(run: AutoRun, signal: AbortSignal, step: AutoStep) {
    const attempt = step.attempts.at(-1)!;
    if (!(await this.catchUp(run, signal, step))) return;
    this.log(run, `Milo runs the checks of “${step.title}”.`);
    attempt.checks = await this.runChecks(run, signal, allChecks(run, step), step);
    // A new plan sometimes names a finished step again: the same files, and all of them there. Then nothing has to
    // change. Any other step on those files is new work, and doing nothing is no result.
    const same = (a: AutoStep) => a.status === 'done' && a.files?.length === step.files?.length && step.files!.every((f) => a.files!.includes(f));
    const there = Boolean(step.files?.length) && run.steps.some((s) => s.status === 'replaced') && run.steps.some(same);
    const worked = there || step.attempts.some((a) => didWork(step, a));
    if (!worked) attempt.checks.unshift({ check: WORK_CHECK, status: 'failed', detail: 'No file of the product was changed by this step. Tests and notes alone do not count.' });
    const root = this.place(run, step);
    const empty = root ? await emptyTests(root, [...(step.files || []), ...attempt.files]) : [];
    if (empty.length) attempt.checks.push({ check: TEST_CHECK, status: 'failed', detail: `${empty.join(', ')}: console.assert only prints a line, so these tests pass whatever the code does. Use node:assert/strict, such as assert.equal(actual, expected), and correct the code if they fail then.` });
    const bad = attempt.checks.filter((c) => c.status !== 'passed');
    // The first failure needs no judge: what Milo measured goes straight back, which saves a turn of the lead.
    const first = step.attempts.filter((a) => !a.interrupted).length === 1;
    if (bad.length && first && bad.every((c) => c.status === 'failed')) {
      this.score(run, step, attempt, false);
      step.verdict = `Not every check passed: ${bad.map((c) => checkText(c.check)).join(', ')}.`;
      const again = worked ? '' : `${step.prompt || stepPrompt(run, step)}\n\n`;
      this.move(run, signal, step, 'work', `${again}${this.repair(attempt)}`);
      this.news(run, 'fix', step.title, `Goes back for a repair. ${step.verdict}`, step.id);
      this.log(run, `“${step.title}” goes straight to a fix. ${step.verdict}`);
      return;
    }
    this.move(run, signal, step, 'review');
    this.log(run, bad.length ? `${bad.length} of ${attempt.checks.length} checks did not pass: ${bad.map((c) => checkText(c.check)).join(', ')}.` : `All ${attempt.checks.length} checks passed.`);
  }

  private repair(attempt: AutoAttempt) {
    const bad = attempt.checks.filter((c) => c.status !== 'passed');
    return `This step is not finished: ${bad.map((c) => checkText(c.check)).join(', ')} did not pass. Repair the cause, in the project’s own files, and keep everything that works:\n${bad.map((c) => c.detail.slice(-3000)).join('\n')}`;
  }

  private async review(run: AutoRun, signal: AbortSignal, step: AutoStep) {
    const attempt = step.attempts.at(-1)!;
    // The user wants no second opinion: a result that is there and complete is enough.
    if (run.options.routine && !run.options.routine.judge && attempt.checks.every((c) => c.status === 'passed')) {
      Object.assign(step, { status: 'done', verdict: 'It is there and complete.' });
      this.score(run, step, attempt, true);
      this.log(run, `“${step.title}” is done.`);
      return this.news(run, 'done', step.title, '', step.id);
    }
    const left = AUTO_LIMITS.fixes - (step.attempts.filter((a) => !a.interrupted && !a.byUser).length - 1 - (step.joins || 0));
    // A fault of the page that no fix solved does not end the project: the polish and the final test bring it up again.
    const passed = () => attempt.checks.every((c) => c.status === 'passed' || (left <= 0 && checkText(c.check) === PAGE_CHECK.command));
    // A different agent looks at a problem that two fixes did not solve.
    if (left <= 0 && !passed() && !step.escalated) {
      step.escalated = true;
      run.lead = null;
    }
    // Checks pass on a screen that looks broken, so the lead sees every step, not only the finished whole.
    const root = this.place(run, step);
    const seen = root && prototypePage(root) ? await this.see(run, signal, false, step) : null;
    const opened = (): AutoCheckResult[] => (seen ? [{ check: PAGE_CHECK, status: seen.faults.length ? 'failed' : 'passed', detail: seen.faults.join('\n') }] : []);
    attempt.checks = [...attempt.checks.filter((c) => checkText(c.check) !== PAGE_CHECK.command), ...opened()];
    if (seen?.faults.length) this.log(run, `Milo used the page and found ${seen.faults.length} fault${seen.faults.length === 1 ? '' : 's'}.`);
    const changes = root && run.git?.on ? await changesSince(root, attempt.files).catch(() => '') : '';
    /** What Milo has to say about the answer before. */
    let note = step.rechecking ? 'A free model accepted this step while Codex and Claude had no room in their plans. It is an important one, so look at the work itself now, in the project folder. Accept it only if you would have.' : '';
    /** Who gave the answer: the lead may change before it is used. */
    let judged = run.lead;
    // Steps that can start once this one is done, and that nobody has described yet.
    const freed = () => run.steps.filter((s) => s.kind === 'build' && s.status === 'waiting' && !s.prompt && (s.after || []).every((id) => id === step.id || this.accepted.has(id) || !run.steps.some((x) => x.id === id && !['done', 'replaced'].includes(x.status))));
    for (let round = 0; round < 3; round++) {
      // Read when the lead's turn begins: a step built beside this one may have been accepted while this one waited.
      let next: AutoStep[] = [];
      const answer = await this.lead(run, signal, () => [note && `# From Milo\n- ${note}`, reviewRequest(run, step, attempt, left, seen?.text || null, changes, (next = freed()))].filter(Boolean).join('\n\n'), autoReviewSchema, (r) => ((judged = run.lead), '') ||
        (r.ask ? '' : !r.verdict ? '"verdict" is missing.' : r.verdict === 'replan' && run.options.routine ? 'the steps of a routine are fixed: use "accept" or "fix".' : r.verdict === 'replan' && !r.steps?.length ? '"steps" is missing for "replan".' : r.verdict === 'fix' && left > 0 && !r.prompt ? '"prompt" is missing for "fix".' : ''), undefined, key(attempt.pick), !step.rechecking);
      run.assumptions = [...new Set([...run.assumptions, ...(answer.assumptions || [])])].slice(-40);
      if (answer.learned?.length) run.learned = [...new Set([...(run.learned || []), ...answer.learned])].slice(-10);
      if (answer.howToRun) run.howToRun = answer.howToRun;
      // No fixes are left and all that is wrong is a fault of the page: the project goes on, and the final test names it.
      if (answer.verdict === 'fix' && left <= 0 && round > 0 && passed()) answer.verdict = 'accept';
      if (answer.verdict === 'accept') {
        if (!passed() && answer.checks) {
          this.log(run, `The lead corrected the checks of “${step.title}”: ${answer.reason}`);
          step.checks = answer.checks;
          attempt.checks = [...attempt.checks.filter((c) => [WORK_CHECK.command, TEST_CHECK.command].includes(checkText(c.check))), ...(await this.runChecks(run, signal, step.checks, step)), ...opened()];
        }
        if (!passed() && round > 0 && left > 0) {
          // It accepts what does not pass a second time: the facts go straight back to an agent.
          const bad = attempt.checks.filter((c) => c.status !== 'passed');
          step.verdict = 'Not every check passed.';
          this.score(run, step, attempt, false);
          this.move(run, signal, step, 'work', this.repair(attempt));
          this.news(run, 'fix', step.title, `Goes back for a repair. ${step.verdict}`, step.id);
          this.log(run, `“${step.title}” needs a fix: ${bad.map((c) => checkText(c.check)).join(', ')} did not pass.`);
          return;
        }
        if (!passed()) {
          note = 'Milo did not accept the step, because not every check passed. See the results below.';
          continue;
        }
        step.verdict = answer.reason;
        this.skills.judged(run, step, answer.skills);
        this.plugins.judged(run, step, answer.plugins);
        const only = answer.prompt && next.length === 1 ? next[0] : null;
        if (only) only.prompt = answer.prompt!;
        for (const s of next) s.prompt ||= answer.prompts?.[String(run.steps.filter((x) => x.kind === 'build' && x.status !== 'replaced').indexOf(s) + 1)] || '';
        this.accepted.add(step.id);
        try {
          if (!(await this.inTurn(`join/${run.chatId}`, () => this.join(run, signal, step)))) return;
          step.status = 'done';
          if (judged?.standIn && (step.difficulty === 'hard' || step.matters || step.work === 'hard')) step.recheck = true;
        } finally {
          this.accepted.delete(step.id);
        }
        if (!step.rechecking) this.score(run, step, attempt, true);
        delete step.rechecking;
        if (!step.commit) await this.checkpoint(run, step);
        this.save(run);
        this.remember(run);
        const page = this.page(run.chatId);
        if (page) await this.deps.show?.(run.chatId, page, false).catch(() => false);
        this.log(run, `“${step.title}” is done. ${answer.reason}`);
        this.news(run, 'done', step.title, answer.reason, step.id);
        return;
      }
      if (answer.verdict === 'fix') {
        if (left <= 0) {
          note = 'No fixes are left for this step. Accept it if every check passes, or plan it differently.';
          continue;
        }
        step.verdict = answer.reason;
        if (answer.reason) attempt.why = answer.reason.slice(0, 400);
        // Accepted once already: what is repaired now is judged and saved like any other work.
        if (step.rechecking) {
          delete step.rechecking;
          delete step.commit;
        }
        this.score(run, step, attempt, false);
        this.move(run, signal, step, 'work', answer.prompt!);
        this.news(run, 'fix', step.title, `Goes back for a repair. ${answer.reason}`, step.id);
        this.log(run, `“${step.title}” needs a fix. ${answer.reason}`);
        return;
      }
      if (step.replanned >= AUTO_LIMITS.replans) break;
      step.status = 'replaced';
      step.verdict = answer.reason;
      this.score(run, step, attempt, false);
      const added = this.addSteps(run, answer.steps!, step.replanned + 1, step.part);
      added[0].prompt = answer.prompt || '';
      this.commit(run, signal, {});
      const place = step.place;
      delete step.place;
      const main = this.folder(run.chatId);
      if (place && main) await this.inTurn(`join/${run.chatId}`, () => this.leave(main, place)).catch(() => {});
      this.log(run, `Planned again: ${answer.reason}`);
      return;
    }
    step.status = 'failed';
    this.save(run);
    const bad = attempt.checks.filter((c) => c.status !== 'passed');
    throw new Halt(`“${step.title}” could not be finished, also after planning it again. ${bad.length ? `${bad.map((c) => (checkText(c.check) === WORK_CHECK.command ? 'Its agents changed nothing in the project' : `Not passing: ${checkText(c.check)}`)).join('. ')}. ` : ''}Tell me how to go on, or what to leave out.`);
  }

  /** The checks of everything that works so far, commands first: that a file exists says little. */
  private known(run: AutoRun) {
    const all = [...new Map(run.steps.filter((s) => s.status === 'done').flatMap((s) => s.checks).map((c) => [checkText(c), c])).values()];
    return [...all.filter((c) => c.type === 'file'), ...all.filter((c) => c.type === 'command')].slice(-8).reverse();
  }
  /** How often the whole may be polished, and whether that is still open. After a failed test only repairs follow. */
  private polishTimes(run: AutoRun) {
    const again = !run.options.free && (run.polishScore ?? 10) < AUTO_LIMITS.polishScore ? 1 : 0;
    return this.page(run.chatId) ? AUTO_LIMITS.polishRounds + again : run.options.discuss ? 1 : 0;
  }
  private polishes(run: AutoRun) {
    return !run.finalRounds && (run.polishRounds || 0) < this.polishTimes(run);
  }
  /** The lead looks at the whole product as its designer. Fixes from the final test do not start this again. */
  private async polish(run: AutoRun, signal: AbortSignal) {
    const rounds = run.polishRounds || 0;
    const wanted = this.polishTimes(run);
    if (!this.polishes(run)) return this.commit(run, signal, { phase: 'test' });
    const seen = await this.see(run, signal, true);
    this.log(run, 'The lead looks at the whole product.');
    // A finished product does not wait for an opinion: after two agents that gave none, it goes on to the test.
    const skip = (run.polishFailed || 0) >= 2 && !run.feedback.length;
    if (skip) this.log(run, 'Two primary agents did not finish the look at the whole, so Milo goes on without it.');
    const answer = skip ? { ...autoPolishSchema.parse({ verdict: 'good' }), reason: 'Nobody looked at the whole; Milo measured the page.' } : await this.lead(run, signal, () => polishRequest(run, seen?.text || null), autoPolishSchema, (a) => (a.ask ? '' : !a.verdict ? '"verdict" is missing.' : a.verdict === 'improve' && !a.prompt ? '"prompt" is missing for "improve".' : a.verdict === 'good' && (a.score ?? 10) < AUTO_LIMITS.polishScore ? `"score" is below ${AUTO_LIMITS.polishScore}, so the verdict is "improve", with its step.` : '')).catch((e) => {
      if (e instanceof Again && !signal.aborted) this.commit(run, signal, { polishFailed: (run.polishFailed || 0) + 1 });
      throw e;
    });
    const measured = answer.verdict !== 'improve' ? seen?.faults.length || 0 : 0;
    if (measured && seen) {
      // Content or not: what Milo measured is wrong.
      const list = seen.faults.map((f) => `- ${f}`).join('\n');
      Object.assign(answer, { verdict: 'improve', title: 'Repair what Milo found in the page', goal: 'The page works without the faults that Milo measured.', reason: `Milo measured ${seen.faults.length} faults.`, prompt: `Milo opened and used the finished page. Repair every fault, in the page’s own files, and change nothing else:\n${list}` });
    }
    if (answer.verdict !== 'improve') {
      this.commit(run, signal, { phase: 'test', polishRounds: wanted });
      if (!skip) this.log(run, `The lead is content with the whole. ${answer.reason}`);
      return;
    }
    // Everything that worked has to go on working: the same checks once more.
    const checks = this.known(run);
    const [step] = this.addSteps(run, [{ title: answer.title || 'Polish the whole product', goal: answer.goal || answer.reason || 'Improve the look and feel.', difficulty: 'normal', checks, skills: answer.skills }], 0, measured ? 'repair' : 'polish');
    if (measured) run.because = `Milo measured ${measured} fault${measured === 1 ? '' : 's'} in the page`;
    step.prompt = answer.prompt!;
    this.commit(run, signal, { phase: 'work', current: step.id, polishRounds: rounds + 1, ...(answer.score != null ? { polishScore: answer.score } : {}) });
    this.log(run, `The lead wants to improve the whole: ${answer.reason}`);
  }

  private async test(run: AutoRun, signal: AbortSignal) {
    // Later steps may have broken earlier ones: every command runs once more.
    const commands = new Map(run.steps.filter((s) => s.status === 'done').flatMap((s) => s.checks).map((c) => [checkText(c), c]));
    const results = await this.runChecks(run, signal, [...commands.values()]);
    const issues = results.filter((r) => r.status !== 'passed').map((r) => `${checkText(r.check)} does not pass any more:\n${r.detail.slice(-2500)}`);
    const step: AutoStep = run.steps.find((s) => s.kind === 'test' && s.status === 'working') || {
      id: randomUUID(), title: 'Test the finished prototype', goal: 'Use the finished prototype as a critical user would and report what is missing or broken.', difficulty: 'normal', checks: [], kind: 'test', replanned: 0, status: 'working', attempts: [], verdict: '',
    };
    if (!run.steps.includes(step)) run.steps.push(step);
    run.current = step.id;
    const seen = await this.see(run, signal, true);
    if (seen) this.log(run, 'Milo opened the page for the tester.');
    // Measured, so it does not depend on how closely the tester looks.
    if (seen) issues.push(...seen.faults);
    await this.readDocuments(run);
    const root = this.folder(run.chatId);
    const measured = root ? await measureSources(root, run.references || []) : {};
    // A tester cannot open a film. Milo can, and says what is in it.
    const made = run.material && root ? (await this.deps.material?.made?.(root, !run.options.share, signal).catch(() => '')) || '' : '';
    if (signal.aborted) throw new Ended();
    const attempt = await this.attempt(run, signal, step, () => testRequest(run, seen?.text || null, measuredText(run, measured), made));
    let answer = readAnswer(attempt.report, autoTestSchema);
    // A quick look is no test: everything on the acceptance list is tried, or named as not tried.
    const shallow = answer.ok && answer.value.checked.length + answer.value.untested.length + answer.value.issues.length < (run.acceptance?.length || 0);
    const passed = answer.ok ? unanswered(run, answer.value.sources) : [];
    if ((!answer.ok || shallow || passed.length) && !attempt.problem) {
      if (shallow || passed.length) this.log(run, 'The tester left out things that must be true. Milo asks it to go through all of them.');
      const { result } = await this.turn(run, signal, attempt.pick, attempt.chatId, answer.ok ? testAll(run, passed.map((r) => r.path)) : unreadable(answer.error), 'tester', step.id);
      const second = readAnswer(result.text, autoTestSchema);
      if (second.ok || !answer.ok) answer = second;
      if (second.ok) attempt.report = result.text.slice(-20_000);
    }
    if (root && run.git?.on) await dropReports(root, Date.parse(attempt.startedAt));
    if (!answer.ok) {
      attempt.problem ||= `Its result could not be read. ${answer.error}`;
      if (step.attempts.filter((a) => !a.interrupted).length < 2) {
        this.save(run);
        this.log(run, 'The tester gave no usable result. Another try.');
        return;
      }
    }
    const minor = [...(answer.ok ? answer.value.issues.filter((i) => i.severity === 'minor').map((i) => i.title) : []), ...(run.stuck || []).map((f) => `Milo still measures this, although several agents worked on it: ${f}`)];
    if (answer.ok) {
      issues.push(...answer.value.issues.filter((i) => i.severity === 'blocker').map((i) => `${i.title}: ${i.detail}`));
      run.untested = answer.value.untested;
      run.ideas = answer.value.next;
      // “I could not try it” is no fault: only a tester who names nothing at all is taken at its word.
      if (!answer.value.works && !issues.length && !minor.length && !answer.value.untested.length) issues.push(answer.value.summary || 'The tester says that it does not work.');
    }
    const compared = judgeSources(run, measured, answer.ok ? answer.value.sources : [], run.finalRounds > 0);
    issues.push(...compared.issues);
    run.sources = compared.sources;
    run.serious = issues.length;
    step.status = answer.ok ? 'done' : 'failed';
    step.verdict = answer.ok ? answer.value.summary : 'The final test gave no usable result.';
    run.finalRounds++;
    const fixAgain = issues.length > 0 && run.finalRounds <= AUTO_LIMITS.finalRounds;
    this.commit(run, signal, { current: null, phase: fixAgain ? 'plan' : 'finish', ...(fixAgain ? { repairing: true, because: `The final test found ${issues.length} problem${issues.length === 1 ? '' : 's'}` } : {}), issues: fixAgain ? [...issues, ...minor.map((m) => `Minor: ${m}`)] : [...issues, ...minor] });
    if (attempt.pick.runtime === 'opencode') this.scores.did('opencode', attempt.pick.model, answer.ok, 'review');
    // Tests that the tester added belong to the project, and whoever repairs something now starts from them.
    if (fixAgain) await this.checkpoint(run, step);
    this.log(run, issues.length ? `The final test found ${issues.length} problem${issues.length === 1 ? '' : 's'}.` : answer.ok ? 'The final test passed.' : step.verdict);
  }

  private async finish(run: AutoRun) {
    // Something the user said during the final test is not left unread.
    if (run.feedback.length) {
      Object.assign(run, { phase: 'plan', repairing: false, because: WISH });
      this.save(run);
      return;
    }
    if (run.options.routine) {
      this.news(run, 'finished', run.summary);
      return this.set(run, 'finished', 'The result is ready.');
    }
    const tests = run.steps.filter((s) => s.kind === 'test').at(-1);
    // Tests that the tester added belong to the project.
    if (tests) await this.checkpoint(run, tests);
    const done = run.steps.filter((s) => s.kind === 'build' && s.status === 'done');
    const checks = [...new Set(done.flatMap((s) => s.checks.map(checkText)))];
    const used = [...new Set(run.steps.flatMap((s) => s.attempts.map((a) => agentName(a.pick))))];
    const full = [
      run.summary,
      run.features?.length ? `**What it does**\n${run.features.map((f) => `- ${f}`).join('\n')}` : '',
      run.sources?.length ? `**Your files**\n${run.sources.map((x) => `- ${x.text}`).join('\n')}` : '',
      run.howToRun && `**How to run it**\n\n${run.howToRun}`,
      `**Checked by Milo:** ${checks.join(', ') || 'nothing'}.`,
      tests && `**Final test:** ${tests.verdict}`,
      run.issues.length ? `**Known problems**\n${run.issues.map((i) => `- ${i.split('\n')[0]}`).join('\n')}` : '',
      run.untested?.length ? `**Not tested**\n${run.untested.map((u) => `- ${u}`).join('\n')}` : '',
      run.assumptions.length ? `**Assumptions**\n${run.assumptions.map((a) => `- ${a}`).join('\n')}` : '',
      run.git?.on && run.steps.some((s) => s.commit) ? `**Git:** each step is saved on this computer, on the branch ${run.git.branch}.${run.options.github ? '' : ' Nothing was pushed.'}` : '',
      `**Agents:** ${used.join(', ')}.`,
    ].filter(Boolean).join('\n\n');
    const recap = recapOf(run, full, !tests || tests.status === 'done');
    run.recap = recap;
    this.tell(run, recapText(recap, run.howToRun));
    this.news(run, 'finished', recap.title, recap.complete ? run.summary : recap.sources.find((x) => x.state !== 'whole')?.text || recap.open[0]?.text || run.summary);
    this.set(run, 'finished', recap.complete ? 'The prototype is ready to try.' : 'You can try it. What is missing or unchecked is in the summary.');
    void this.toGitHub(run);
  }
  /** What the user chose when they set the project up. It comes after the result, which never waits for the internet. */
  private async toGitHub(run: AutoRun) {
    const { github } = run.options;
    if (!github || !this.deps.github) return;
    const root = this.folder(run.chatId);
    let said: string;
    try {
      if (!root) throw Error('The project folder is not available any more.');
      if (!run.git?.on) throw Error(run.git?.note || 'Its steps are not saved in Git.');
      const { full, url, branch } = await this.deps.github(root, github);
      run.github = { full, note: '' };
      said = `Your project is on GitHub: [${full}](${url}), on the branch ${branch}.`;
    } catch (e) {
      run.github = { full: null, note: (e as Error).message };
      said = `The project is not on GitHub yet. ${(e as Error).message}\n\nYou can put it there from the Git tool at any time.`;
    }
    if (this.closed) return;
    this.tell(run, said);
    this.log(run, said.split('\n')[0].replace(/\[([^\]]+)\]\([^)]*\)/, '$1'));
  }

  // ---------- agents ----------

  /** Which free models this project may use now, and what kept the others out. */
  private allow(run: AutoRun, /** Only models that see pictures. */ seeing = false) {
    const kept = { shared: false, resting: [] as string[] };
    const allow = (model: string, local: boolean, sees = false) => {
      if (seeing && !sees) return false;
      if (run.options.reads && !(local || (run.options.reads === 'strict' && neverLearns(model)))) return false;
      this.privacy.set(model, privacyOf(model, local));
      if (!run.options.share && privacyOf(model, local) === 'shared') return !(kept.shared = true);
      const until = local ? null : this.rests.until(model);
      if (until) kept.resting.push(until);
      return !until;
    };
    return { allow, kept };
  }

  /**
   * Every model of every signed-in account that can work now. Waits, or asks, when there is none.
   * `judging`: while the plans rest, a free model may judge steps and answer the user.
   */
  private async candidates(run: AutoRun, step: AutoStep | null, judging = false, seeing = false): Promise<AutoCandidate[]> {
    this.letBack(run);
    const work = step ? this.workOf(step) : 'hard';
    /** On this computer and too small for this: only when nothing better will come back. */
    const small: AutoCandidate[] = [];
    let shared = false;
    const agents = await this.agents(run);
    this.agentsRead = { at: Date.now(), value: agents, key: JSON.stringify([run.accounts, run.options]) };
    const attempts = run.steps.filter((s) => s.kind === 'build').flatMap((s) => s.attempts).filter((a) => !a.interrupted);
    const out: AutoCandidate[] = [];
    const reserve: AutoCandidate[] = [];
    let over = false;
    /** When a limit that leaves too little for a whole turn starts again. */
    const tight: string[] = [];
    for (const agent of agents) {
      const { runtime } = agent;
      // Free models lead only where the user wants free models alone, or nobody else is signed in.
      const paid = out.some((c) => c.runtime !== 'opencode');
      if (runtime === 'opencode' && !step && !this.freeLead(run, agents) && !((judging || run.options.freeLead) && !paid)) continue;
      const skipped = (why: string) => {
        const key = `${run.chatId}/${runtime}`;
        if (why && this.leftOut.get(key) !== why) this.log(run, `${autoLabel[runtime]} is left out for now. ${why}`);
        this.leftOut.set(key, why);
      };
      if (overBudget(run, runtime)) {
        over = true;
        skipped(`This project has used about ${Math.round(run.spent![runtime]!.week)}% of a week’s plan, and one more turn could go over the ${run.options.budget}% you allow.`);
        continue;
      }
      if (!agent.ready) {
        skipped(agent.reason || (runtime === 'opencode' ? `It is tried again ${clock(agent.until!)}.` : `Its plan limit is reached until ${clock(agent.until!)}.`));
        continue;
      }
      const before = out.length;
      let problem = '';
      const usable = agent.accounts.filter((a) => a.signedIn && (!run.accounts[runtime] || run.accounts[runtime] === a.route));
      // The same number for every account: how much one has left is no reason to choose it over another.
      const used = usable.map((a) => a.usedPercent).filter((n): n is number => n !== null);
      for (const { route } of usable) {
        const { allow, kept } = this.allow(run, seeing);
        const models = await this.deps.cli.models(runtime, route, run.chatId, allow, (m) => this.scores.points('opencode', m) ?? 45, paid || Boolean(run.options.quick), run.options.quick).catch((e: Error) => {
          problem = e.message;
          if (e instanceof NoFree && e.until) tight.push(e.until);
          return [];
        });
        tight.push(...kept.resting);
        shared ||= kept.shared;
        for (const m of newest(models)) {
          if (seeing && runtime !== 'claude-code' && !m.images) continue;
          if (runtime === 'opencode') {
            if (m.privacy) this.privacy.set(m.id, m.privacy);
            // Asked again here, so that no list can go around it.
            if (!this.allowed(run, { runtime, model: m.id })) continue;
          }
          const known = this.scores.get(runtime, m.id);
          // Listed, but it did not even do the tiny task: only for when nobody else is there. Real work counts more.
          const weak = runtime === 'opencode' && known.test?.points === 0 && !known.good && !this.scores.due(runtime, m.id);
          // A step that is cut off half way by a limit is paid for twice.
          const turn = this.repo.setting<TurnCost | null>(`auto.cost/${runtime}/${m.id}`, null);
          const left = 100 - Math.max(0, ...used);
          if (step && turn && turn.n > 1 && used.length && turn.short > left) {
            const reset = (await this.deps.cli.status(runtime, false, route).catch(() => null))?.rateLimits.map((l) => l.resetsAt).filter((x): x is string => Boolean(x)).sort()[0];
            tight.push(reset || soon(60));
            continue;
          }
          // Claude Code's "default" is one of its other aliases.
          if ((runtime === 'claude-code' && m.id === 'default') || run.excluded.includes(`${runtime}/${route}/${m.id}`)) continue;
          const own = attempts.filter((a) => a.pick.runtime === runtime && a.pick.model === m.id);
          const good = own.filter((a) => a.checks.length && !a.problem && a.checks.every((c) => c.status === 'passed')).length;
          const since = this.knownBy(step, { runtime, route, model: m.id });
          const knows = since ? step!.attempts[since - 1] : null;
          const tiny = runtime === 'opencode' && this.privacyOf(m.id) === 'here' && smallHere(m.id) && (!step || step.difficulty === 'hard' || work === 'hard');
          (tiny ? small : weak || (runtime === 'opencode' && shortOnly(m.id)) ? reserve : out).push({
            runtime, route, model: m.id, modelName: m.name, ...describeModel(runtime, m), efforts: m.efforts,
            usedPercent: used.length ? Math.max(...used) : null,
            contextWindow: m.contextWindow ?? this.repo.setting<number | null>(`cliRuntime.window/${runtime}/${m.id}`, null),
            session: knows ? { chatId: knows.chatId, contextPercent: this.repo.setting<number | null>(`auto.context/${knows.chatId}`, null) } : null,
            passed: good, failed: own.length - good, turnsHere: run.spent?.[runtime]?.turns || 0,
            cost: costOf(runtime, m), points: this.scores.points(runtime, m.id, work), known: this.scores.words(runtime, m.id, work),
            ...(runtime === 'opencode' ? { rank: rankOf(m.id, work), privacy: this.privacyOf(m.id) } : {}),
          });
        }
      }
      if (runtime === 'opencode')
        // One that was silent comes back after a while.
        for (const f of Object.entries(run.failures || {})) if (f[0].startsWith('opencode/') && f[1].times < 3 && run.excluded.includes(f[0])) tight.push(new Date(f[1].at + BACK_MS).toISOString());
      skipped(out.length > before || small.length ? '' : problem || (runtime === 'opencode' && tight.length ? 'Every free service that this project may use is at its limit or does not answer.' : 'It offers no model that can do this.'));
    }
    // The ones that at least answered come first.
    const answered = (c: AutoCandidate) => Number(Boolean(this.scores.get(c.runtime, c.model).test?.seconds));
    if (!out.length) out.push(...reserve.sort((a, b) => answered(b) - answered(a)).slice(0, 3));
    // Free models alone would now do what a plan was meant for: the user decides that.
    if (over && !run.options.free && !out.some((c) => c.cost > 0)) throw new Budget(`This project has used the ${run.options.budget}% of a week’s plan that you allow for it. Allow more, or go on with free models only.`);
    if (out.length) return out;
    const resets = [...agents.map((a) => a.until), ...tight].filter((u): u is string => Boolean(u)).sort();
    // A small model on this computer goes on while the others rest, with what it can handle.
    if (small.length && (judging || !resets.length)) return small;
    if (resets.length && run.options.free) throw new Wait(`Every free service that this project may use is at its limit or does not answer now. Your work is saved, and Milo goes on by itself ${clock(resets[0])}.${shared && !run.options.share ? ` More free services could help now: they may learn from this project, so they only do it when you allow them ${run.options.routine ? 'under Models in the plan of this routine' : 'under Controls'}.` : ''}`, resets[0]);
    if (resets.length && !step && run.options.openCode && agents.some((a) => a.runtime !== 'opencode' && a.until)) throw new Wait(`Codex and Claude have no room in their plans now, and planning and the final look wait for them. Milo goes on by itself ${clock(resets[0])}. You can also let a free model lead meanwhile.`, resets[0]);
    if (resets.length) throw new Wait(`No agent is free right now: each one has reached a limit, is busy or could not start. Milo goes on by itself ${clock(resets[0])}.${agents.some((a) => a.until && a.accounts.filter((x) => x.signedIn).length > 1) ? ' You can also choose another account yourself.' : ''}`, resets[0]);
    if (shared && !run.options.share) throw new NoAgent('The free models you connected belong to services that may learn from what they are given, and this project is private. Allow them for this project, or connect a private one: Settings > AI & Agents > Free models shows which ones are.');
    throw new NoAgent(`No agent can ${step ? 'work' : 'lead'} now. ${agents.map((a) => `${autoLabel[a.runtime]}: ${a.reason || 'no models offered'}`).join(' ')}`);
  }

  private freeLead(run: AutoRun, agents: AutoAgent[]) {
    return Boolean(run.options.free) || !agents.some((a) => a.runtime !== 'opencode' && (a.ready || a.until));
  }

  /** A conversation of its own for one agent, kept out of the sidebar and shown from the Auto screen. */
  private child(run: AutoRun, pick: AutoPick, title: string, mode: 'chat' | 'work', folder = this.folder(run.chatId)) {
    if (!folder) throw new Halt('The project folder is not available any more.', 'paused');
    const home = this.folder(run.chatId);
    const copy = Boolean(home && home !== folder && this.deps.places && folder.startsWith(this.deps.places));
    // The small tests are done elsewhere and belong to no project.
    const { id } = this.repo.createChat(`Auto · ${title}`.slice(0, 120), folder === home || copy ? this.repo.chat(run.chatId).chat.projectId : null);
    // Not something the user did: it stays out of the recent activity.
    this.repo.db.prepare('DELETE FROM activity WHERE itemId=?').run(id);
    this.repo.saveSetting('auto.all', [...this.repo.setting<string[]>('auto.all', []), id]);
    this.repo.saveSetting(`auto.children/${run.chatId}`, [...this.repo.setting<string[]>(`auto.children/${run.chatId}`, []), id]);
    this.repo.saveSetting(`auto.parent/${id}`, run.chatId);
    this.repo.saveSetting(`chat.autoTitle/${id}`, false);
    this.repo.saveSetting(`chat.runtime/${id}`, pick.runtime);
    this.repo.saveSetting(`chat.activeRuntime/${id}`, pick.runtime);
    this.repo.saveSetting(`chat.mode/${id}`, mode);
    // Straight to this conversation: the user's own defaults and recent models stay as they are.
    this.repo.saveSetting(`cliRuntime.choice/${id}/${pick.runtime}`, { model: pick.model, ...(pick.effort ? { effort: pick.effort } : {}), route: pick.route });
    this.deps.projects.set(id, { kind: 'path', path: folder });
    // A copy of the project: its notes and memory are those of the project itself. The small tests have neither.
    if (copy) this.repo.saveSetting(PROJECT_HOME(id), home);
    return id;
  }

  private async turn(run: AutoRun, signal: AbortSignal, pick: AutoPick, chatId: string, text: string, role: Working['role'], stepId = '', enough: { minutes: number; there: () => Promise<boolean> } | null = null, pictures: string[] = []): Promise<{ result: TurnResult; refused: string[]; used: { tokens: number | null; week: number | null } }> {
    if (signal.aborted) throw new Ended();
    if (run.turns >= AUTO_LIMITS.turns) throw new Halt(`Milo used ${AUTO_LIMITS.turns} agent turns on this. Continue if it should go on.`);
    // On free models the answer to the user and the work share one OpenCode in the project folder.
    if (role !== 'talk' && pick.runtime === 'opencode') await this.answering.get(run.chatId)?.free;
    if (signal.aborted) throw new Ended();
    // The last word before anything of the project is sent. The small tests hold nothing of it.
    if (!['tryout', 'reader'].includes(role) && !this.allowed(run, pick)) {
      if (run.lead?.chatId === chatId) run.lead = null;
      throw new Again(`${agentName(pick)} may not work in this project any more.`, 'out');
    }
    run.turns++;
    this.save(run);
    const live: Working = { parent: run.chatId, runtime: pick.runtime, model: pick.model, chatId, role, stepId: stepId || null, who: agentName(pick), startedAt: new Date().toISOString(), doing: '', before: [] as string[], refused: [] as string[], guide: '', drop: false, read: Date.now(), files: [], contextPercent: this.repo.setting<number | null>(`auto.context/${chatId}`, null) };
    this.live.set(chatId, live);
    const limits = async () => reading((await this.deps.cli.status(pick.runtime, false, pick.route).catch(() => null))?.rateLimits || []);
    const before = pick.runtime === 'opencode' ? {} : await limits();
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      void this.deps.cli.stop(chatId, `Milo ended this turn after ${AUTO_LIMITS.turnMs / 60_000} minutes.`);
    }, AUTO_LIMITS.turnMs);
    timer.unref();
    // Some models read and change finished files for ever. What is there goes to the checks instead.
    let wrapped = false;
    const began = Date.now();
    const looking = enough && setInterval(async () => {
      if (wrapped || late || Date.now() - began < enough.minutes * 60_000 || live.guide || !(await enough.there().catch(() => false)) || wrapped || live.guide) return;
      wrapped = true;
      void this.deps.cli.stop(chatId, `Its files were written, so Milo ended this turn after ${enough.minutes} minutes and runs the checks.`);
    }, Math.min(20_000, enough.minutes * 20_000));
    if (looking) looking.unref();
    let result: TurnResult;
    try {
      for (let message = text; ; ) {
        result = await this.deps.cli.sendAndWait(pick.runtime, chatId, message, message === text ? pictures : []);
        if (!live.guide || live.drop || late || wrapped || signal.aborted || result.outcome === 'error') break;
        // The user's word goes into the same conversation, and the work goes on.
        message = `The user interrupts with this. It comes before what you were told so far:\n${live.guide}\n\nGo on with your task from where you are, following it, and end as you were asked to before.`;
        live.guide = '';
      }
    } catch (e) {
      if (signal.aborted) throw new Ended();
      const message = (e as Error).message;
      // Someone else works in this folder: wait for them.
      if (/working in this folder|still working/i.test(message)) throw new Wait(`${message} Milo tries again shortly.`, soon(2));
      if (/not signed in|sign-in|sign in|log ?in/i.test(message)) this.signedOut.set(`${pick.runtime}:${pick.route}`, Date.now());
      else if (/no longer offers/i.test(message)) run.excluded.push(`${pick.runtime}/${pick.route}/${pick.model}`);
      else this.cooldown.set(`${pick.runtime}:${pick.route}`, soon(2));
      this.save(run);
      throw new Again(`${agentName(pick)} could not start: ${message}`);
    } finally {
      clearTimeout(timer);
      if (looking) clearInterval(looking);
      this.live.delete(chatId);
      if (role === 'worker') await this.plugins.release(chatId);
    }
    // Counted also when the turn was stopped: it was used all the same.
    const more = pick.runtime === 'opencode' ? { week: null, short: null } : rise(before, await limits());
    // Codex reports what the whole conversation used so far, so only the rise belongs to this turn.
    const total = result.usage?.totalTokens ?? null;
    const counted = this.repo.setting(`auto.tokens/${chatId}`, 0);
    const used = { tokens: total === null ? null : total >= counted ? total - counted : total, week: more.week };
    if (total !== null) this.repo.saveSetting(`auto.tokens/${chatId}`, total);
    spend(run, pick.runtime, more.week, used.tokens);
    if (role !== 'lead' && role !== 'talk' && more.short !== null) {
      const cost = `auto.cost/${pick.runtime}/${pick.model}`;
      this.repo.saveSetting(cost, costAfter(this.repo.setting<TurnCost | null>(cost, null), more.short));
    }
    if (signal.aborted) throw new Ended();
    this.save(run);
    if (result.outcome === 'complete') this.starts.delete(run.chatId);
    const { usage, issue } = result;
    const held = usage?.contextTokens ?? null;
    if (held !== null && usage?.contextWindow) this.repo.saveSetting(`auto.context/${chatId}`, Math.min(100, (held / usage.contextWindow) * 100));
    if (result.outcome === 'complete') {
      if (pick.runtime === 'opencode') this.rests.works(pick.model, began);
      return { result, refused: live.refused, used };
    }
    if (wrapped && !live.drop && result.outcome === 'stopped') {
      this.log(run, `${agentName(pick)} had written its files and went on changing them, so Milo ended the turn after ${enough!.minutes} minutes and checks what is there.`);
      return { result: { ...result, outcome: 'complete', issue: null, text: `${result.text}\n\n(Milo ended this turn after ${enough!.minutes} minutes, because all files of the step were written.)`.trim() }, refused: live.refused, used };
    }
    if (late) return { result: { ...result, issue: { kind: 'runtime', title: 'Too long', message: `It was not finished after ${AUTO_LIMITS.turnMs / 60_000} minutes.`, status: null, retryAfterSeconds: null, resetAt: null } }, refused: live.refused, used };
    const rest = (until: string, why: string): never => {
      this.cooldown.set(`${pick.runtime}:${pick.route}`, until);
      throw new Again(`${agentName(pick)}: ${why}`);
    };
    if (live.drop) throw new Dropped();
    if (result.outcome === 'stopped') {
      // Milo ends a turn itself when a plan limit is reached, so it never becomes paid extra usage.
      const status = await this.deps.cli.status(pick.runtime, false, pick.route).catch(() => null);
      const until = status && serviceUsage(status.rateLimits).until;
      if (until) rest(until, 'the plan limit is reached.');
      throw new Halt('The agent was stopped from its own conversation.', 'paused');
    }
    if (pick.runtime === 'opencode' && this.privacyOf(pick.model) !== 'here' && (issue?.kind === 'quota' || issue?.kind === 'billing' || issue?.kind === 'rate-limit')) {
      // The limit counts for the whole service, and says nothing about how good the model is.
      const until = this.rests.rest(pick.model, issue);
      run.turns--;
      this.save(run);
      throw new Again(`The free limit of ${serviceName(pick.model.split('/')[0])} is used up, so it rests until ${clock(until)}.`, 'limit');
    }
    switch (issue?.kind) {
      case 'quota': {
        const status = await this.deps.cli.status(pick.runtime, false, pick.route).catch(() => null);
        return rest(issue.resetAt || (status && serviceUsage(status.rateLimits).until) || soon(30), 'the plan limit is reached.');
      }
      case 'billing':
        return rest(soon(6 * 60), issue.message);
      case 'rate-limit':
        return rest(soon(3), 'the service is busy.');
      case 'network':
        throw new Wait('No connection to the agent’s service. Milo tries again shortly.', soon(2));
      case 'authentication':
        this.signedOut.set(`${pick.runtime}:${pick.route}`, Date.now());
        throw new Again(`${agentName(pick)} is not signed in any more.`);
      case 'unavailable':
        // The small test shows only that it can; a real step that it left undone shows that it does not.
        if (role === 'worker' && pick.runtime === 'opencode' && !isBusy(issue.message)) this.scores.worked(pick.runtime, pick.model, false, 'normal');
        this.leaveOut(run, `${pick.runtime}/${pick.route}/${pick.model}`);
        this.save(run);
        throw new Again(pick.runtime === 'opencode' ? `${agentName(pick)}: ${issue.message}` : `${agentName(pick)} is not available on this account.`, 'out');
    }
    // The program ended without doing anything: one more try before it counts against the model.
    const crash = `${run.chatId}/${stepId}/${key(pick)}`;
    if (issue?.kind === 'runtime' && ['worker', 'tester'].includes(role) && !result.files.length && !this.crashed.has(crash)) {
      this.crashed.add(crash);
      throw new Again(`${agentName(pick)}: ${issue.message}`);
    }
    return { result, refused: live.refused, used };
  }

  /** A free model that goes silent often answers again later: it is left out for a while, and for good the third time. */
  private leaveOut(run: AutoRun, key: string) {
    run.excluded.push(key);
    (run.failures ||= {})[key] = { at: Date.now(), times: (run.failures[key]?.times || 0) + 1 };
  }
  private letBack(run: AutoRun) {
    for (const [key, { at, times }] of Object.entries(run.failures || {}))
      if (times < 3 && Date.now() - at > BACK_MS) run.excluded = run.excluded.filter((x) => x !== key);
  }

  /** Ask the lead, choosing one first when there is none or it should not go on. */
  private lead<T extends { ask?: AutoAsk | null }>(run: AutoRun, signal: AbortSignal, ...rest: [() => string, z.ZodType<T>, (answer: T) => string, ((text: string) => T | null)?, string?, boolean?]): Promise<T> {
    // Several steps may be waiting for a word of the lead: it takes them one after another.
    return this.inTurn(`lead/${run.chatId}`, () => {
      if (signal.aborted) throw new Ended();
      return this.askLead(run, signal, ...rest);
    });
  }
  /** While the plans rest, a free model judges for the primary agent. Its conversation is kept, and it goes on when it is back. */
  private standIn(run: AutoRun, offered: AutoCandidate[]) {
    const here = (p: AutoPick) => offered.some((c) => c.runtime === p.runtime && c.route === p.route && c.model === p.model);
    if (offered.every((c) => c.runtime === 'opencode')) {
      const paid = run.lead && run.lead.runtime !== 'opencode' && !run.options.free ? run.lead : null;
      if (!paid || run.wantedLead) return;
      run.restingLead = paid;
      run.lead = null;
      this.log(run, `The plan of ${agentName(paid)} has no room now, so a free model judges the work until it is back.`);
    } else if (run.lead?.standIn || run.restingLead) {
      const back = run.restingLead && here(run.restingLead) ? run.restingLead : null;
      const meanwhile = run.lead?.standIn ? run.lead : null;
      if (meanwhile) {
        run.lead = back;
        this.log(run, back ? `${agentName(back)} is back and leads again.` : 'Codex or Claude can lead again.');
        if (back) run.notices.push(`Your plan had no room for a while. ${meanwhile.modelName} judged steps in your place. The project folder and the list of steps are as they are now, so read again what you rely on.`);
      }
      run.restingLead = null;
    }
  }
  private async askLead<T extends { ask?: AutoAsk | null }>(run: AutoRun, signal: AbortSignal, request: () => string, schema: z.ZodType<T>, wrong: (answer: T) => string, plain: (text: string) => T | null = () => null, builder = '', judging = false): Promise<T> {
    await this.material(run, signal);
    // While the user talks the project through, nobody else is at work: the small tests come after the yes to the plan.
    // Free models are the exception, because many of them give no answer at all.
    if (!this.talking(run) || run.options.free) await this.tryModels(run, signal);
    if (run.options.free) await this.enough.get(run.chatId);
    for (let tries = 0; tries < 3; tries++) {
      const offered = await this.candidates(run, null, judging);
      this.standIn(run, offered);
      // Nobody judges their own work while someone else can.
      const all = offered.some((c) => key(c) !== builder) ? offered.filter((c) => key(c) !== builder) : offered;
      // One that could not lead still works as an agent.
      const able = all.filter((c) => !run.excluded.includes(`lead/${c.runtime}/${c.model}`));
      const candidates = able.length ? able : all;
      const mine = run.lead && candidates.find((c) => c.runtime === run.lead!.runtime && c.route === run.lead!.route && c.model === run.lead!.model);
      const why = !run.lead ? '' : run.wantedLead ? 'you chose another one' : builder && key(run.lead) === builder && all !== offered ? 'it did this step itself' : !mine ? 'it cannot work now' : (mine.usedPercent ?? 0) >= LEAD_USAGE && candidates.some((c) => c.runtime !== mine.runtime) ? 'its plan is nearly used up' : (run.lead.contextPercent ?? 0) > LEAD_CONTEXT ? 'its context is getting full' : '';
      if (why) this.log(run, `A new lead takes over from ${agentName(run.lead!)}: ${why}.`);
      if (!run.lead || why) {
        const wanted = run.wantedLead;
        delete run.wantedLead;
        const pick = wanted || await this.router.pick({ role: 'lead', title: 'Lead this project', detail: [run.statement, ...(run.discussion || []).map((t) => `${t.by === 'user' ? 'The user' : 'An earlier lead'}: ${t.text}`)].join('\n\n'), difficulty: 'hard', work: 'hard', problems: [], builtBy: [], small: isSmall(run) }, candidates, this.jevPicks(run.options));
        if (signal.aborted) throw new Ended();
        const standIn = Boolean(run.restingLead) && pick.runtime === 'opencode';
        run.lead = { ...pick, chatId: this.child(run, pick, 'Lead', 'chat'), contextPercent: null, briefed: false, ...(standIn ? { standIn } : {}) };
        this.log(run, `${agentName(pick)} ${standIn ? 'stands in for the primary agent' : 'is the primary agent'}. ${pick.why}`);
      }
      const lead = run.lead!;
      const heard = [...run.feedback];
      const notices = [...run.notices];
      const news = [
        notices.length ? `# From Milo\n${notices.map((n) => `- ${n}`).join('\n')}` : '',
        heard.length ? `# The user just said\n${heard.map((f) => `- ${f}`).join('\n')}` : '',
      ].filter(Boolean);
      const root = lead.briefed ? null : this.folder(run.chatId);
      const listing = root ? await changedSince(root, 0, 150) : [];
      let text = [lead.briefed ? '' : leadBrief(run, listing.map((f) => f.replaceAll('\\', '/')).join('\n'), this.seen.get(run.chatId)), ...news, request()].filter(Boolean).join('\n\n');
      let assumed = false;
      for (let corrections = 0; corrections < 3; corrections++) {
        const turn = await this.turn(run, signal, lead, lead.chatId, text, 'lead').catch((e) => {
          if (e instanceof Dropped) return null;
          throw e;
        });
        if (!turn) break;
        const { result } = turn;
        if (result.outcome !== 'complete') {
          this.log(run, `${agentName(lead)} did not finish its answer: ${result.issue?.message || 'stopped'}.`);
          break;
        }
        // Heard once: only what came in since is new for the next turn.
        if (!corrections) {
          run.feedback = run.feedback.slice(heard.length);
          run.notices = run.notices.slice(notices.length);
        }
        Object.assign(lead, { briefed: true, contextPercent: this.repo.setting<number | null>(`auto.context/${lead.chatId}`, null) });
        this.save(run);
        const read = readAnswer(result.text, schema);
        const said = read.ok ? null : plain(result.text);
        const answer = said ? { ok: true as const, value: said } : read;
        const problem = answer.ok ? wrong(answer.value) : answer.error;
        if (answer.ok && answer.value.ask) {
          const { reason, question } = answer.value.ask;
          if (assumed || reason !== 'unclear' || (await this.router.needsUser(run.statement, question, this.jevPicks(run.options)))) throw new Halt(reason === 'secret' ? `${question}\n\nDo not write the key in this chat. Put it where the project reads it, then tell me that it is there.` : question);
          assumed = true;
          this.log(run, `The lead asked: ${question} It goes on with an assumption.`);
          text = goOn;
          continue;
        }
        if (answer.ok && !problem) return answer.value;
        text = unreadable(problem);
      }
      if (run.wantedLead) {
        tries--;
        continue;
      }
      // Its answers cannot be used: someone else leads.
      this.log(run, `${agentName(lead)} gave no answer that Milo can use, so another primary agent takes over.`);
      if (lead.runtime === 'opencode' && this.allowed(run, lead)) this.scores.did('opencode', lead.model, false, 'hard');
      run.excluded.push(`lead/${lead.runtime}/${lead.model}`);
      run.lead = null;
      this.save(run);
    }
    run.excluded = run.excluded.filter((x) => !x.startsWith('lead/'));
    throw new Halt('Three lead agents in a row gave no usable answer. Continue to try again.');
  }
}
