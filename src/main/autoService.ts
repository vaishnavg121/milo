import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Repository } from './database';
import type { TurnResult, Unattended } from './cliRuntimeService';
import type { AutoAgents } from './autoOpenCode';
import type { ConversationProjects } from './conversationProjects';
import { AutoRouter, describeModel, serviceUsage, type AutoTask, type Evaluate } from './autoRouter';
import { changedSince, runCheck } from './autoChecks';
import { runtimeEnvironment } from './cliRuntimeEnv';
import { LOOKS, prototypePage, type PageLook } from './pageLook';
import { openGit, saveStep } from './autoGit';
import { allChecks, handoff, goOn, leadBrief, planRequest, polishRequest, reviewRequest, stepPrompt, talkRequest, testAll, testRequest, unreadable, workerRules } from './autoPrompts';
import {
  AUTO_LIMITS,
  AUTO_RUNTIMES,
  autoLabel,
  autoPlanSchema,
  autoPolishSchema,
  autoReviewSchema,
  autoTalkSchema,
  autoTestSchema,
  checkText,
  readAnswer,
  type AutoAgent,
  type AutoAsk,
  type AutoAttempt,
  type AutoCandidate,
  type AutoCheckResult,
  type AutoLive,
  type AutoOptions,
  type AutoPick,
  type AutoReference,
  type AutoRun,
  type AutoRuntime,
  type AutoStatus,
  type AutoStep,
  type AutoView,
} from '../shared/auto';
import { runtimeLabel, type CliRoute } from '../shared/runtimes';
import type { z } from 'zod';

/** Shown among a step's checks when the project has a page. */
const PAGE_CHECK = { type: 'command' as const, command: 'Milo opens and uses the page' };
/** After this time a model that gave no answer is tried again. */
const BACK_MS = 20 * 60_000;
/** So often a measured fault of the page is sent back. */
const FAULT_TRIES = 3;

type Deps = {
  cli: AutoAgents;
  projects: Pick<ConversationProjects, 'get' | 'set'>;
  /** Null without a Jev key. */
  jev: () => Evaluate | null;
  /** A run started or ended: the computer is kept awake meanwhile. */
  active?: (running: boolean) => void;
  /** Opens a finished web page and says what happened; null when the project has none. */
  look?: (folder: string) => Promise<PageLook | null>;
  /** Copies attached files into the project folder and lists them on the user's message. */
  attachments?: { copyInto: (chatId: string, ids: string[], root: string) => Promise<{ files: AutoReference[]; refs: { id: string }[] }>; sentWith: (chatId: string, messageId: string, refs: any[]) => void };
  /** Shows the project's page in Milo's browser; without "open" it only reloads a page that is already shown. */
  show?: (chatId: string, page: string, open: boolean) => Promise<boolean>;
};

/** The run waits and goes on by itself. */
class Wait extends Error {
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
/** The user paused, stopped or closed Milo. */
class Ended extends Error {}
/** This agent could not take the turn; another pick may. */
class Again extends Error {}

const RUN = (chatId: string) => `auto.run/${chatId}`;
const KEPT_LOG = 300;
const LEAD_USAGE = 90;
const LEAD_CONTEXT = 70;
const soon = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
/** After a failed sign-in an account is tried again this much later, or as soon as the user continues. */
const SIGN_IN_RETRY = 15 * 60_000;
const clock = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const WAITS = { reply: 'Answer below, or ask for the plan.', approval: 'Read the plan. Approve it, or say what should change.' };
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
  private live = new Map<string, AutoLive & { refused: string[] }>();
  private checking = new Map<string, { command: string; output: string; startedAt: string }>();
  /** Limits an agent reported without a time, per runtime and account. */
  private cooldown = new Map<string, string>();
  /** Accounts whose sign-in failed during a turn. Their own status can still call them signed in. */
  private signedOut = new Map<string, number>();
  /** Why an agent was last left out of the choice, so the run says it once. */
  private leftOut = new Map<string, string>();
  private agentsRead: { at: number; value: AutoAgent[]; key: string } | null = null;
  private reading: Promise<unknown> | null = null;
  private closed = false;

  constructor(private repo: Repository, private deps: Deps) {
    this.router = new AutoRouter(deps.jev);
    // A run that was working when Milo closed does not start again by itself; a waiting one goes on waiting.
    for (const id of repo.setting<string[]>('auto.runs', [])) {
      const run = this.read(id);
      if (run?.status === 'working') {
        this.interruptOpen(run);
        this.set(run, 'paused', 'Milo was closed while Auto Mode was working. Continue when you are ready.');
      } else if (run?.status === 'waiting') this.arm(run);
    }
  }

  // ---------- state ----------

  /** One object per run, so the loop and what the user does meanwhile never overwrite each other. */
  private runs = new Map<string, AutoRun>();
  private read(chatId: string) {
    const known = this.runs.get(chatId);
    if (known) return known;
    const saved = this.repo.setting<AutoRun | null>(RUN(chatId), null);
    if (saved) this.runs.set(chatId, saved);
    return saved;
  }
  private save(run: AutoRun) {
    if (this.closed) return;
    run.updatedAt = new Date().toISOString();
    this.repo.saveSetting(RUN(run.chatId), run);
  }
  private log(run: AutoRun, text: string) {
    run.log = [...run.log, { at: new Date().toISOString(), text }].slice(-KEPT_LOG);
    this.save(run);
  }
  private set(run: AutoRun, status: AutoStatus, note = '', until: string | null = null) {
    Object.assign(run, { status, note, until });
    this.log(run, note || (status === 'working' ? 'Working.' : status));
    this.deps.active?.(this.anyActive());
  }
  private anyActive() {
    return this.repo.setting<string[]>('auto.runs', []).some((id) => ['working', 'waiting'].includes(this.read(id)?.status || ''));
  }
  /** What the user reads in the conversation itself. */
  private tell(run: AutoRun, text: string) {
    this.repo.addRuntimeMessage(run.chatId, 'assistant', text, { runtime: 'milo:auto' });
  }

  /** For CliRuntimeService: this conversation is being run by Auto Mode right now. */
  unattended(chatId: string): Unattended | null {
    for (const [parent, live] of this.live)
      if (live.chatId === chatId)
        return { installs: live.role !== 'lead' && Boolean(this.read(parent)?.options.installs), ...(live.role === 'lead' ? { readOnly: true } : {}), refused: (action, why) => void live.refused.push(`${action.slice(0, 300)} (${why})`) };
    return null;
  }

  view(chatId: string): AutoView {
    const run = this.read(chatId);
    const live = this.live.get(chatId);
    const open = this.repo.setting(`auto.open/${chatId}`, false);
    // Only its own screen needs the agents: an ordinary conversation never starts a CLI for this.
    if (open) void this.readAgents(run);
    return {
      open,
      run: run && shown(run),
      live: live ? this.doing(live) : null,
      checking: this.checking.get(chatId) || null,
      page: Boolean(run && this.page(chatId)),
      agents: this.agentsRead?.value || [],
      jevKey: Boolean(this.deps.jev()),
      parent: this.repo.setting<string | null>(`auto.parent/${chatId}`, null),
    };
  }
  /** What the working agent does, and what it did just before, as this screen has seen it. */
  private doing({ refused: _refused, ...live }: AutoLive & { refused: string[] }): AutoLive {
    let now = (this.deps.cli.live(live.chatId)?.doing || 'Thinking').replace(/^Its latest step: /, '').replace(/ \[(completed|in_progress|running|inProgress)\]$/, '');
    // Paths as they are in the project, not on this computer.
    const root = this.folder(live.chatId);
    if (root) for (const p of [`${root}${path.sep}`, `${root.replaceAll('\\', '/')}/`]) now = now.replaceAll(p, '');
    const kept = [...this.live.values()].find((l) => l.chatId === live.chatId)!;
    if (now !== kept.doing) {
      if (kept.doing && kept.doing !== 'Thinking') kept.before = [kept.doing, ...kept.before].slice(0, 5);
      kept.doing = now;
    }
    return { ...live, doing: kept.doing, before: kept.before };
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
  /** Pictures and facts of the page, and the page in Milo's browser brought up to date. */
  private async see(run: AutoRun, signal: AbortSignal) {
    const root = this.folder(run.chatId);
    const seen = root && this.deps.look ? await this.deps.look(root).catch(() => null) : null;
    if (signal.aborted) throw new Ended();
    if (seen) {
      // Milo can be wrong too. What several agents could not repair is told to the user instead of asked for again.
      const times = (run.faultSeen ||= {});
      // A time or a size in it may differ each time.
      const same = (fault: string) => fault.replace(/\d+/g, '#');
      for (const fault of new Set(seen.faults.map(same))) times[fault] = (times[fault] || 0) + 1;
      const stuck = seen.faults.filter((f) => times[same(f)] > FAULT_TRIES);
      run.stuck = stuck;
      seen.faults = seen.faults.filter((f) => !stuck.includes(f));
      run.looked = new Date().toISOString();
      const page = this.page(run.chatId);
      if (page) await this.deps.show?.(run.chatId, page, false).catch(() => false);
    }
    return seen;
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
  private startable(chatId: string) {
    const before = this.read(chatId);
    if (before && ['working', 'waiting', 'needs-you', 'paused'].includes(before.status)) throw Error('Auto Mode already has a project in this conversation. Stop it first, or start a new conversation.');
    const project = this.deps.projects.get(chatId);
    if (project.kind !== 'folder') throw Error('Choose a project folder first. Auto Mode works only inside that folder.');
    if (!project.available) throw Error(project.error);
    if (this.others(chatId).some((id) => ['working', 'waiting'].includes(this.read(id)?.status || ''))) throw Error('Auto Mode is already working in another conversation. One project at a time.');
    return project.path;
  }
  private others(chatId: string) {
    return this.repo.setting<string[]>('auto.runs', []).filter((id) => id !== chatId);
  }
  /** Files for the next message: copied into the project, where every agent can read them. */
  async attach(chatId: string, ids: string[]) {
    if (!ids.length || !this.deps.attachments) return null;
    const run = this.read(chatId);
    const root = run && run.status !== 'stopped' && run.status !== 'finished' ? this.folder(chatId) : run ? this.folder(chatId) : this.startable(chatId);
    if (!root) throw Error('The project folder is not available any more.');
    return this.deps.attachments.copyInto(chatId, ids, root);
  }

  start(chatId: string, statement: string, options: AutoOptions, given: Awaited<ReturnType<AutoService['attach']>> = null): AutoView {
    this.startable(chatId);
    const at = new Date().toISOString();
    const message = this.repo.addRuntimeMessage(chatId, 'user', statement, { runtime: 'milo:auto' });
    if (given) this.deps.attachments!.sentWith(chatId, message.id, given.refs);
    const run: AutoRun = {
      version: 1, chatId, statement, options, accounts: {}, excluded: [], status: 'working', note: '', until: null, phase: options.discuss ? 'discuss' : 'plan', startedAt: at, updatedAt: at,
      lead: null, summary: '', assumptions: [], howToRun: '', steps: [], current: null, prompt: '', feedback: [], instructions: [], notices: [], finalRounds: 0, turns: 0, issues: [], log: [],
      references: given?.files || [],
    };
    this.runs.set(chatId, run);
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
    } else if (['finished', 'stopped', 'needs-you'].includes(run.status)) {
      // Something new to plan: what is done stays, what was only planned is planned again.
      for (const s of run.steps) if (s.status !== 'done' && s.status !== 'replaced') s.status = 'replaced';
      Object.assign(run, { phase: 'plan', current: null, prompt: '', finalRounds: 0, polishRounds: 0, issues: [], untested: [] });
      this.go(run, 'Going on with what you said.');
    }
    return this.view(chatId);
  }
  /** Before the user's yes to the plan, everything they say belongs to the talk. */
  private talking(run: AutoRun) {
    return Boolean(run.options.discuss && !run.approved);
  }

  /** The user's yes: from the talk to the plan, or from the plan to the work. */
  next(chatId: string): AutoView {
    const run = this.need(chatId);
    if (!run.awaiting) throw Error('There is nothing to approve right now.');
    if (run.awaiting === 'reply') {
      run.phase = 'plan';
      this.go(run, 'The primary agent writes the plan.');
    } else {
      run.approved = true;
      run.turns = 0;
      this.tell(run, '**You approved the plan.** The team builds it now.');
      this.go(run, 'You approved the plan.');
    }
    return this.view(chatId);
  }

  resume(chatId: string): AutoView {
    const run = this.need(chatId);
    if (run.status === 'working') return this.view(chatId);
    if (!['paused', 'waiting', 'stopped', 'needs-you'].includes(run.status)) throw Error('This project is finished. Say what should change to go on.');
    if (run.awaiting) {
      // It was stopped while it was the user's turn: it still is.
      this.set(run, 'needs-you', WAITS[run.awaiting]);
      return this.view(chatId);
    }
    if (run.status === 'needs-you') run.turns = 0;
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
    this.log(run, `${autoLabel[runtime]}: ${account ? `only the account “${account.name}” from the next turn on, chosen by you` : 'Jev picks the account again'}.`);
    if (run.status === 'waiting') this.go(run, 'Trying again with your account choice.');
    return this.view(chatId);
  }

  private need(chatId: string) {
    const run = this.read(chatId);
    if (!run) throw Error('There is no Auto Mode project in this conversation yet.');
    return run;
  }
  private async end(chatId: string, status: 'paused' | 'stopped', note: string) {
    const run = this.need(chatId);
    if (!['working', 'waiting', 'paused', 'needs-you'].includes(run.status)) return this.view(chatId);
    this.disarm(chatId);
    this.driving.get(chatId)?.abort();
    this.interruptOpen(run);
    this.set(run, status, note);
    const live = this.live.get(chatId);
    if (live) await this.deps.cli.stop(live.chatId, note);
    return this.view(chatId);
  }

  /** The conversation is being deleted: its agents' conversations go with it. */
  async forget(chatId: string): Promise<string[]> {
    if (!this.read(chatId)) return [];
    await this.end(chatId, 'stopped', 'Stopped: the conversation was deleted.').catch(() => {});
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
  }

  // ---------- the loop ----------

  private go(run: AutoRun, note: string) {
    this.disarm(run.chatId);
    run.awaiting = null;
    run.questions = [];
    this.set(run, 'working', note);
    void this.drive(run.chatId);
  }
  private arm(run: AutoRun) {
    this.disarm(run.chatId);
    const wait = Math.min(Math.max(Date.parse(run.until || '') - Date.now() || 0, 1000), 2 ** 31 - 1);
    this.timers.set(run.chatId, setTimeout(() => {
      const now = this.read(run.chatId);
      if (now?.status !== 'waiting') return;
      if (now.until && Date.parse(now.until) > Date.now()) this.arm(now);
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
    try {
      while (!control.signal.aborted && this.read(chatId)?.status === 'working') {
        try {
          await this.phase(chatId, control.signal);
        } catch (e) {
          if (control.signal.aborted || e instanceof Ended) return;
          const run = this.read(chatId)!;
          this.interruptOpen(run);
          if (e instanceof Again) {
            this.log(run, e.message);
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
        this.set(run, halt.status, halt.message);
        this.tell(run, halt.status === 'needs-you' ? `**Auto Mode needs you.** ${halt.message}` : `**Auto Mode paused.** ${halt.message}`);
      }
    } finally {
      this.driving.delete(chatId);
      if (this.again.delete(chatId) && !this.closed) void this.drive(chatId);
    }
  }
  /** Continued while the last turn was still ending. */
  private again = new Set<string>();
  /** Failed starts in a row; any turn that ends normally clears them. */
  private starts = new Map<string, number>();

  private phase(chatId: string, signal: AbortSignal) {
    const run = this.read(chatId)!;
    switch (run.phase) {
      case 'discuss': return this.discuss(run, signal);
      case 'plan': return this.plan(run, signal);
      case 'work': return this.work(run, signal);
      case 'check': return this.check(run, signal);
      case 'review': return this.review(run, signal);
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

  private addSteps(run: AutoRun, steps: { title: string; goal: string; difficulty: AutoStep['difficulty']; checks: AutoStep['checks'] }[], replanned = 0) {
    // Only planned, never worked on: nothing of it has to be remembered.
    run.steps = run.steps.filter((s) => s.status !== 'waiting' || s.attempts.length);
    const added = steps.map((s, i): AutoStep => ({ id: randomUUID(), ...s, kind: 'build', replanned: i ? 0 : replanned, status: 'waiting', attempts: [], verdict: '' }));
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

  private async discuss(run: AutoRun, signal: AbortSignal) {
    // A free model that forgets the format has still said something.
    const plain = (text: string) => (text.trim() && !/^\s*[{`]/.test(text) ? { message: text.trim().slice(0, 12_000), questions: [], ready: false } : null);
    const talk = await this.lead(run, signal, () => talkRequest(run), autoTalkSchema, () => '', plain);
    if (signal.aborted) throw new Ended();
    const text = [talk.message, talk.questions.map((q, i) => `${i + 1}. ${q.question}`).join('\n')].filter(Boolean).join('\n\n');
    (run.discussion ||= []).push({ by: 'lead', text });
    this.tell(run, text);
    if (talk.ready && run.discussion.some((t) => t.by === 'user')) {
      this.commit(run, signal, { phase: 'plan' });
      this.log(run, 'You asked for the plan.');
    } else this.ask(run, signal, 'reply', { questions: talk.questions });
  }

  private async plan(run: AutoRun, signal: AbortSignal) {
    const first = !run.steps.some((s) => s.attempts.length);
    const plan = await this.lead(run, signal, () => planRequest(run), autoPlanSchema, (p) => (first && !p.steps?.length && !p.ask ? '"steps" is missing.' : ''));
    // A plan that only fixes problems describes the fix. The user still gets the description of the whole result.
    const fixes = !first && run.issues.length > 0;
    if (plan.summary && (first || (plan.steps?.length && !fixes) || !run.summary)) run.summary = plan.summary;
    // A plan that was never approved is replaced as a whole.
    run.assumptions = first ? plan.assumptions : [...new Set([...run.assumptions, ...plan.assumptions])].slice(-40);
    if (plan.design) run.design = plan.design;
    if (plan.features?.length && (first || !fixes)) run.features = first ? plan.features : [...new Set([...(run.features || []), ...plan.features])].slice(-40);
    if (plan.acceptance?.length) run.acceptance = first ? plan.acceptance : [...new Set([...(run.acceptance || []), ...plan.acceptance])].slice(-40);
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
    const added = this.addSteps(run, plan.steps);
    const propose = this.talking(run);
    if (propose) {
      // The plan itself is on the screen, so the conversation only says that it is there.
      const words = plan.message || 'The plan is ready. Read it, then approve it or tell me what to change.';
      (run.discussion ||= []).push({ by: 'lead', text: `${words}\n(Plan: ${added.map((a) => a.title).join('; ')})` });
      this.tell(run, words);
    } else this.tell(run, [first ? '**Plan**' : '**Next steps**', plan.message, plan.summary, added.map((s, i) => `${i + 1}. ${s.title}`).join('\n'), plan.assumptions.length ? `Assumptions:\n${plan.assumptions.map((a) => `- ${a}`).join('\n')}` : ''].filter(Boolean).join('\n\n'));
    this.commit(run, signal, { phase: 'work', current: added[0].id, prompt: plan.prompt || stepPrompt(run, added[0]) });
    this.log(run, `${agentName(run.lead!)} planned ${added.length} step${added.length === 1 ? '' : 's'}.`);
    if (propose) this.ask(run, signal, 'approval');
  }

  private async work(run: AutoRun, signal: AbortSignal) {
    const step = run.steps.find((s) => s.id === run.current)!;
    await this.prepareGit(run, signal);
    step.status = 'working';
    const attempt = await this.attempt(run, signal, step, (since) => [run.prompt, handoff(run, step, since, agentName), workerRules(run, step)].filter(Boolean).join('\n\n'));
    this.log(run, `${agentName(attempt.pick)} worked on “${step.title}”.`);
    this.commit(run, signal, { phase: 'check' });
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
    return (this.repo.setting<number | null>(`auto.context/${step!.attempts[at].chatId}`, null) ?? 0) > LEAD_CONTEXT ? 0 : at + 1;
  }

  /** One turn of a worker or tester on this step. */
  private async attempt(run: AutoRun, signal: AbortSignal, step: AutoStep, text: (since: number) => string): Promise<AutoAttempt> {
    const counted = step.attempts.filter((a) => !a.interrupted);
    const task: AutoTask = {
      role: step.kind === 'test' ? 'tester' : 'worker',
      title: step.title,
      detail: step.goal,
      difficulty: step.difficulty,
      problems: counted.map((a) => a.problem || a.checks.filter((c) => c.status !== 'passed').map((c) => `${checkText(c.check)}: ${c.status}`).join('; ') || 'The lead asked for a fix.'),
      builtBy: [...new Set(run.steps.filter((s) => s.kind === 'build').flatMap((s) => s.attempts.map((a) => `${a.pick.runtime}/${a.pick.model}`)))],
    };
    const all = await this.candidates(run, step);
    // Nobody tests their own work while another agent is there. Free models of unknown quality alone do not count.
    const others = step.kind === 'test' ? all.filter((c) => !task.builtBy.includes(`${c.runtime}/${c.model}`)) : all;
    const candidates = others.some((c) => c.runtime !== 'opencode') ? others : all;
    const pick = await this.router.pick(task, candidates);
    if (signal.aborted) throw new Ended();
    // An agent that already knows this step goes on in the same conversation.
    const since = this.knownBy(step, pick);
    const known = since ? step.attempts[since - 1] : null;
    const request = text(since);
    if (known) pick.effort = known.pick.effort;
    const attempt: AutoAttempt = {
      pick, chatId: known?.chatId || this.child(run, pick, step.title, 'work'), startedAt: new Date().toISOString(), endedAt: null, report: '', files: [], refused: [], problem: '', interrupted: false, checks: [],
    };
    step.attempts.push(attempt);
    this.log(run, `“${step.title}” goes to ${agentName(pick)}. ${pick.why}`);
    const { result, refused } = await this.turn(run, signal, pick, attempt.chatId, request, step.kind === 'test' ? 'tester' : 'worker');
    const root = this.folder(run.chatId);
    // File systems keep times less exactly than the clock does.
    const written = root ? await changedSince(root, Date.parse(attempt.startedAt) - 1000) : [];
    Object.assign(attempt, {
      endedAt: new Date().toISOString(),
      report: result.text.slice(-20_000),
      files: [...new Set([...result.files.map((f) => (root && path.isAbsolute(f) ? path.relative(root, f) : f)), ...written])].slice(0, 200),
      refused: refused.slice(0, 50),
      problem: result.outcome === 'complete' ? '' : result.issue?.message || 'The turn was stopped before it was finished.',
    });
    this.save(run);
    return attempt;
  }

  private async runChecks(run: AutoRun, signal: AbortSignal, checks: AutoStep['checks']) {
    const project = this.deps.projects.get(run.chatId);
    if (project.kind !== 'folder' || !project.available) throw new Halt('The project folder is not available any more.', 'paused');
    const results: AutoCheckResult[] = [];
    for (const c of checks) {
      const now = { command: checkText(c), output: '', startedAt: new Date().toISOString() };
      if (c.type === 'command') this.checking.set(run.chatId, now);
      results.push(await runCheck(project.path, c, { output: (text) => (now.output = text), installs: run.options.installs, signal, env: runtimeEnvironment('codex', { route: 'subscription' }) }).finally(() => this.checking.delete(run.chatId)));
      if (signal.aborted) throw new Ended();
    }
    return results;
  }

  private async check(run: AutoRun, signal: AbortSignal) {
    const step = run.steps.find((s) => s.id === run.current)!;
    const attempt = step.attempts.at(-1)!;
    this.log(run, `Milo runs the checks of “${step.title}”.`);
    attempt.checks = await this.runChecks(run, signal, allChecks(run, step));
    this.commit(run, signal, { phase: 'review' });
    const bad = attempt.checks.filter((c) => c.status !== 'passed');
    this.log(run, bad.length ? `${bad.length} of ${attempt.checks.length} checks did not pass: ${bad.map((c) => checkText(c.check)).join(', ')}.` : `All ${attempt.checks.length} checks passed.`);
  }

  private async review(run: AutoRun, signal: AbortSignal) {
    const step = run.steps.find((s) => s.id === run.current)!;
    const attempt = step.attempts.at(-1)!;
    const left = AUTO_LIMITS.fixes - (step.attempts.filter((a) => !a.interrupted).length - 1);
    // A fault of the page that no fix solved does not end the project: the polish and the final test bring it up again.
    const passed = () => attempt.checks.every((c) => c.status === 'passed' || (left <= 0 && checkText(c.check) === PAGE_CHECK.command));
    // A different agent looks at a problem that two fixes did not solve.
    if (left <= 0 && !passed() && !step.escalated) {
      step.escalated = true;
      run.lead = null;
    }
    // Checks pass on a screen that looks broken, so the lead sees every step, not only the finished whole.
    const seen = this.page(run.chatId) ? await this.see(run, signal) : null;
    const opened = (): AutoCheckResult[] => (seen ? [{ check: PAGE_CHECK, status: seen.faults.length ? 'failed' : 'passed', detail: seen.faults.join('\n') }] : []);
    attempt.checks = [...attempt.checks.filter((c) => checkText(c.check) !== PAGE_CHECK.command), ...opened()];
    if (seen?.faults.length) this.log(run, `Milo used the page and found ${seen.faults.length} fault${seen.faults.length === 1 ? '' : 's'}.`);
    for (let round = 0; round < 3; round++) {
      const answer = await this.lead(run, signal, () => reviewRequest(run, step, attempt, left, seen?.text || null), autoReviewSchema, (r) =>
        r.ask ? '' : !r.verdict ? '"verdict" is missing.' : r.verdict === 'replan' && !r.steps?.length ? '"steps" is missing for "replan".' : r.verdict === 'fix' && left > 0 && !r.prompt ? '"prompt" is missing for "fix".' : '');
      run.assumptions = [...new Set([...run.assumptions, ...(answer.assumptions || [])])].slice(-40);
      if (answer.howToRun) run.howToRun = answer.howToRun;
      // No fixes are left and all that is wrong is a fault of the page: the project goes on, and the final test names it.
      if (answer.verdict === 'fix' && left <= 0 && round > 0 && passed()) answer.verdict = 'accept';
      if (answer.verdict === 'accept') {
        if (!passed() && answer.checks) {
          this.log(run, `The lead corrected the checks of “${step.title}”: ${answer.reason}`);
          step.checks = answer.checks;
          attempt.checks = [...(await this.runChecks(run, signal, step.checks)), ...opened()];
        }
        if (!passed() && round > 0 && left > 0) {
          // It accepts what does not pass a second time: the facts go straight back to an agent.
          const bad = attempt.checks.filter((c) => c.status !== 'passed');
          step.verdict = 'Not every check passed.';
          this.commit(run, signal, { phase: 'work', prompt: `This step is not finished: ${bad.map((c) => checkText(c.check)).join(', ')} did not pass. Repair the cause, in the project’s own files, and keep everything that works:\n${bad.map((c) => c.detail.slice(0, 3000)).join('\n')}` });
          this.log(run, `“${step.title}” needs a fix: ${bad.map((c) => checkText(c.check)).join(', ')} did not pass.`);
          return;
        }
        if (!passed()) {
          run.notices.push('Milo did not accept the step, because not every check passed. See the results below.');
          this.save(run);
          continue;
        }
        step.status = 'done';
        step.verdict = answer.reason;
        await this.checkpoint(run, step);
        const next = run.steps.find((s) => s.status === 'waiting');
        this.commit(run, signal, next ? { phase: 'work', current: next.id, prompt: answer.prompt || stepPrompt(run, next) } : { phase: 'polish', current: null, prompt: '' });
        this.log(run, `“${step.title}” is done. ${answer.reason}`);
        return;
      }
      if (answer.verdict === 'fix') {
        if (left <= 0) {
          run.notices.push('No fixes are left for this step. Accept it if every check passes, or plan it differently.');
          this.save(run);
          continue;
        }
        step.verdict = answer.reason;
        this.commit(run, signal, { phase: 'work', prompt: answer.prompt! });
        this.log(run, `“${step.title}” needs a fix. ${answer.reason}`);
        return;
      }
      if (step.replanned >= AUTO_LIMITS.replans) break;
      step.status = 'replaced';
      step.verdict = answer.reason;
      const added = this.addSteps(run, answer.steps!, step.replanned + 1);
      this.commit(run, signal, { phase: 'work', current: added[0].id, prompt: answer.prompt || stepPrompt(run, added[0]) });
      this.log(run, `Planned again: ${answer.reason}`);
      return;
    }
    step.status = 'failed';
    this.save(run);
    const bad = attempt.checks.filter((c) => c.status !== 'passed');
    throw new Halt(`“${step.title}” could not be finished, also after planning it again. ${bad.length ? `Not passing: ${bad.map((c) => checkText(c.check)).join(', ')}. ` : ''}Tell me how to go on, or what to leave out.`);
  }

  /** The checks of everything that works so far, commands first: that a file exists says little. */
  private known(run: AutoRun) {
    const all = [...new Map(run.steps.filter((s) => s.status === 'done').flatMap((s) => s.checks).map((c) => [checkText(c), c])).values()];
    return [...all.filter((c) => c.type === 'file'), ...all.filter((c) => c.type === 'command')].slice(-8).reverse();
  }
  /** The lead looks at the whole product as its designer. Fixes from the final test do not start this again. */
  private async polish(run: AutoRun, signal: AbortSignal) {
    const rounds = run.polishRounds || 0;
    const wanted = this.page(run.chatId) ? AUTO_LIMITS.polishRounds : run.options.discuss ? 1 : 0;
    if (rounds >= wanted || run.finalRounds) return this.commit(run, signal, { phase: 'test' });
    const seen = await this.see(run, signal);
    this.log(run, 'The lead looks at the whole product.');
    const answer = await this.lead(run, signal, () => polishRequest(run, seen?.text || null), autoPolishSchema, (a) => (a.ask ? '' : !a.verdict ? '"verdict" is missing.' : a.verdict === 'improve' && !a.prompt ? '"prompt" is missing for "improve".' : ''));
    if (answer.verdict !== 'improve' && seen?.faults.length) {
      // Content or not: what Milo measured is wrong.
      const list = seen.faults.map((f) => `- ${f}`).join('\n');
      Object.assign(answer, { verdict: 'improve', title: 'Repair what Milo found in the page', goal: 'The page works without the faults that Milo measured.', reason: `Milo measured ${seen.faults.length} faults.`, prompt: `Milo opened and used the finished page. Repair every fault, in the page’s own files, and change nothing else:\n${list}` });
    }
    if (answer.verdict !== 'improve') {
      this.commit(run, signal, { phase: 'test', polishRounds: wanted });
      this.log(run, `The lead is content with the whole. ${answer.reason}`);
      return;
    }
    // Everything that worked has to go on working: the same checks once more.
    const checks = this.known(run);
    const [step] = this.addSteps(run, [{ title: answer.title || 'Polish the whole product', goal: answer.goal || answer.reason || 'Improve the look and feel.', difficulty: 'normal', checks }]);
    this.commit(run, signal, { phase: 'work', current: step.id, prompt: answer.prompt!, polishRounds: rounds + 1 });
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
    const seen = await this.see(run, signal);
    if (seen) this.log(run, 'Milo opened the page for the tester.');
    // Measured, so it does not depend on how closely the tester looks.
    if (seen) issues.push(...seen.faults);
    const attempt = await this.attempt(run, signal, step, () => testRequest(run, seen?.text || null));
    let answer = readAnswer(attempt.report, autoTestSchema);
    // A quick look is no test: everything on the acceptance list is tried, or named as not tried.
    const shallow = answer.ok && answer.value.checked.length + answer.value.untested.length + answer.value.issues.length < (run.acceptance?.length || 0);
    if ((!answer.ok || shallow) && !attempt.problem) {
      if (shallow) this.log(run, 'The tester left out things that must be true. Milo asks it to go through all of them.');
      const { result } = await this.turn(run, signal, attempt.pick, attempt.chatId, answer.ok ? testAll(run) : unreadable(answer.error), 'tester');
      const second = readAnswer(result.text, autoTestSchema);
      if (second.ok || !answer.ok) answer = second;
      if (second.ok) attempt.report = result.text.slice(-20_000);
    }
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
      // “I could not try it” is no fault: only a tester who names nothing at all is taken at its word.
      if (!answer.value.works && !issues.length && !minor.length && !answer.value.untested.length) issues.push(answer.value.summary || 'The tester says that it does not work.');
    }
    step.status = answer.ok ? 'done' : 'failed';
    step.verdict = answer.ok ? answer.value.summary : 'The final test gave no usable result.';
    run.finalRounds++;
    const fixAgain = issues.length > 0 && run.finalRounds <= AUTO_LIMITS.finalRounds;
    this.commit(run, signal, { current: null, phase: fixAgain ? 'plan' : 'finish', issues: fixAgain ? [...issues, ...minor.map((m) => `Minor: ${m}`)] : [...issues, ...minor] });
    this.log(run, issues.length ? `The final test found ${issues.length} problem${issues.length === 1 ? '' : 's'}.` : answer.ok ? 'The final test passed.' : step.verdict);
  }

  private async finish(run: AutoRun) {
    // Something the user said during the final test is not left unread.
    if (run.feedback.length) {
      run.phase = 'plan';
      this.save(run);
      return;
    }
    const tests = run.steps.filter((s) => s.kind === 'test').at(-1);
    // Tests that the tester added belong to the project.
    if (tests) await this.checkpoint(run, tests);
    const done = run.steps.filter((s) => s.kind === 'build' && s.status === 'done');
    const checks = [...new Set(done.flatMap((s) => s.checks.map(checkText)))];
    const used = [...new Set(run.steps.flatMap((s) => s.attempts.map((a) => agentName(a.pick))))];
    this.tell(run, [
      '**The prototype is ready for you to try.**',
      run.summary,
      run.features?.length ? `**What it does**\n${run.features.map((f) => `- ${f}`).join('\n')}` : '',
      run.howToRun && `**How to run it**\n\n${run.howToRun}`,
      `**Checked by Milo:** ${checks.join(', ') || 'nothing'}.`,
      tests && `**Final test:** ${tests.verdict}`,
      run.issues.length ? `**Known problems**\n${run.issues.map((i) => `- ${i.split('\n')[0]}`).join('\n')}` : '',
      run.untested?.length ? `**Not tested**\n${run.untested.map((u) => `- ${u}`).join('\n')}` : '',
      run.assumptions.length ? `**Assumptions**\n${run.assumptions.map((a) => `- ${a}`).join('\n')}` : '',
      run.git?.on && run.steps.some((s) => s.commit) ? `**Git:** each step is saved on this computer, on the branch ${run.git.branch}. Nothing was pushed.` : '',
      `**Agents:** ${used.join(', ')}.`,
      'Tell me what should change, and Auto Mode goes on from here.',
    ].filter(Boolean).join('\n\n'));
    this.set(run, 'finished', run.issues.length ? 'The prototype is ready to try. It has known problems, listed below.' : 'The prototype is ready to try.');
  }

  // ---------- agents ----------

  /** Every model of every signed-in account that can work now. Waits, or asks, when there is none. */
  private async candidates(run: AutoRun, step: AutoStep | null): Promise<AutoCandidate[]> {
    this.letBack(run);
    const agents = await this.agents(run);
    this.agentsRead = { at: Date.now(), value: agents, key: JSON.stringify([run.accounts, run.options]) };
    const attempts = run.steps.filter((s) => s.kind === 'build').flatMap((s) => s.attempts).filter((a) => !a.interrupted);
    const out: AutoCandidate[] = [];
    for (const agent of agents) {
      const { runtime } = agent;
      // Free models lead only where the user wants free models alone, or nobody else is signed in.
      if (runtime === 'opencode' && !step && !this.freeLead(run, agents)) continue;
      const skipped = (why: string) => {
        const key = `${run.chatId}/${runtime}`;
        if (why && this.leftOut.get(key) !== why) this.log(run, `${autoLabel[runtime]} is left out for now. ${why}`);
        this.leftOut.set(key, why);
      };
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
        const models = await this.deps.cli.models(runtime, route, run.chatId).catch((e: Error) => ((problem = e.message), []));
        for (const m of models) {
          // Claude Code's "default" is one of its other aliases.
          if ((runtime === 'claude-code' && m.id === 'default') || run.excluded.includes(`${runtime}/${route}/${m.id}`)) continue;
          const own = attempts.filter((a) => a.pick.runtime === runtime && a.pick.model === m.id);
          const good = own.filter((a) => a.checks.length && !a.problem && a.checks.every((c) => c.status === 'passed')).length;
          const since = this.knownBy(step, { runtime, route, model: m.id });
          const knows = since ? step!.attempts[since - 1] : null;
          out.push({
            runtime, route, model: m.id, modelName: m.name.replace(/ \(alias\)$/, ''), ...describeModel(runtime, m), efforts: m.efforts,
            usedPercent: used.length ? Math.max(...used) : null,
            contextWindow: m.contextWindow ?? this.repo.setting<number | null>(`cliRuntime.window/${runtime}/${m.id}`, null),
            session: knows ? { chatId: knows.chatId, contextPercent: this.repo.setting<number | null>(`auto.context/${knows.chatId}`, null) } : null,
            passed: good, failed: own.length - good,
          });
        }
      }
      skipped(out.length > before ? '' : problem || 'It offers no model that can do this.');
    }
    if (out.length) return out;
    const resets = agents.map((a) => a.until).filter((u): u is string => Boolean(u)).sort();
    if (resets.length) throw new Wait(`No agent is free right now: each one has reached a limit, is busy or could not start. Auto Mode goes on by itself ${clock(resets[0])}.${agents.some((a) => a.until && a.accounts.filter((x) => x.signedIn).length > 1) ? ' You can also choose another account yourself.' : ''}`, resets[0]);
    throw new Halt(`No agent can ${step ? 'work' : 'lead'} now. ${agents.map((a) => `${autoLabel[a.runtime]}: ${a.reason || 'no models offered'}`).join(' ')}`);
  }

  private freeLead(run: AutoRun, agents: AutoAgent[]) {
    return Boolean(run.options.free) || !agents.some((a) => a.runtime !== 'opencode' && (a.ready || a.until));
  }

  /** A conversation of its own for one agent, kept out of the sidebar and shown from the Auto screen. */
  private child(run: AutoRun, pick: AutoPick, title: string, mode: 'chat' | 'work') {
    const project = this.deps.projects.get(run.chatId);
    if (project.kind !== 'folder' || !project.available) throw new Halt('The project folder is not available any more.', 'paused');
    const { id } = this.repo.createChat(`Auto · ${title}`.slice(0, 120), this.repo.chat(run.chatId).chat.projectId);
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
    this.deps.projects.set(id, { kind: 'path', path: project.path });
    return id;
  }

  private async turn(run: AutoRun, signal: AbortSignal, pick: AutoPick, chatId: string, text: string, role: AutoLive['role']): Promise<{ result: TurnResult; refused: string[] }> {
    if (signal.aborted) throw new Ended();
    if (run.turns >= AUTO_LIMITS.turns) throw new Halt(`Auto Mode used ${AUTO_LIMITS.turns} agent turns on this. Continue if it should go on.`);
    run.turns++;
    this.save(run);
    const live = { runtime: pick.runtime, chatId, role, who: agentName(pick), startedAt: new Date().toISOString(), doing: '', before: [] as string[], refused: [] as string[] };
    this.live.set(run.chatId, live);
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      void this.deps.cli.stop(chatId, `Milo ended this turn after ${AUTO_LIMITS.turnMs / 60_000} minutes.`);
    }, AUTO_LIMITS.turnMs);
    timer.unref();
    let result: TurnResult;
    try {
      result = await this.deps.cli.sendAndWait(pick.runtime, chatId, text);
    } catch (e) {
      if (signal.aborted) throw new Ended();
      const message = (e as Error).message;
      // Someone else works in this folder: wait for them.
      if (/working in this folder|still working/i.test(message)) throw new Wait(`${message} Auto Mode tries again shortly.`, soon(2));
      if (/not signed in|sign-in|sign in|log ?in/i.test(message)) this.signedOut.set(`${pick.runtime}:${pick.route}`, Date.now());
      else if (/no longer offers/i.test(message)) run.excluded.push(`${pick.runtime}/${pick.route}/${pick.model}`);
      else this.cooldown.set(`${pick.runtime}:${pick.route}`, soon(2));
      this.save(run);
      throw new Again(`${agentName(pick)} could not start: ${message}`);
    } finally {
      clearTimeout(timer);
      this.live.delete(run.chatId);
    }
    if (signal.aborted) throw new Ended();
    if (result.outcome === 'complete') this.starts.delete(run.chatId);
    const { usage, issue } = result;
    const held = usage?.contextTokens ?? null;
    if (held !== null && usage?.contextWindow) this.repo.saveSetting(`auto.context/${chatId}`, Math.min(100, (held / usage.contextWindow) * 100));
    if (result.outcome === 'complete') return { result, refused: live.refused };
    if (late) return { result: { ...result, issue: { kind: 'runtime', title: 'Too long', message: `It was not finished after ${AUTO_LIMITS.turnMs / 60_000} minutes.`, status: null, retryAfterSeconds: null, resetAt: null } }, refused: live.refused };
    const rest = (until: string, why: string): never => {
      this.cooldown.set(`${pick.runtime}:${pick.route}`, until);
      throw new Again(`${agentName(pick)}: ${why}`);
    };
    if (result.outcome === 'stopped') {
      // Milo ends a turn itself when a plan limit is reached, so it never becomes paid extra usage.
      const status = await this.deps.cli.status(pick.runtime, false, pick.route).catch(() => null);
      const until = status && serviceUsage(status.rateLimits).until;
      if (until) rest(until, 'the plan limit is reached.');
      throw new Halt('The agent was stopped from its own conversation.', 'paused');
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
        throw new Wait('No connection to the agent’s service. Auto Mode tries again shortly.', soon(2));
      case 'authentication':
        this.signedOut.set(`${pick.runtime}:${pick.route}`, Date.now());
        throw new Again(`${agentName(pick)} is not signed in any more.`);
      case 'unavailable':
        this.leaveOut(run, `${pick.runtime}/${pick.route}/${pick.model}`);
        this.save(run);
        throw new Again(pick.runtime === 'opencode' ? `${agentName(pick)}: ${issue.message}` : `${agentName(pick)} is not available on this account.`);
    }
    return { result, refused: live.refused };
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
  private async lead<T extends { ask?: AutoAsk | null }>(run: AutoRun, signal: AbortSignal, request: () => string, schema: z.ZodType<T>, wrong: (answer: T) => string, plain: (text: string) => T | null = () => null): Promise<T> {
    for (let tries = 0; tries < 3; tries++) {
      const all = await this.candidates(run, null);
      // One that could not lead still works as an agent.
      const able = all.filter((c) => !run.excluded.includes(`lead/${c.runtime}/${c.model}`));
      const candidates = able.length ? able : all;
      const mine = run.lead && candidates.find((c) => c.runtime === run.lead!.runtime && c.route === run.lead!.route && c.model === run.lead!.model);
      const why = !run.lead ? '' : !mine ? 'it cannot work now' : (mine.usedPercent ?? 0) >= LEAD_USAGE && candidates.some((c) => c.runtime !== mine.runtime) ? 'its plan is nearly used up' : (run.lead.contextPercent ?? 0) > LEAD_CONTEXT ? 'its context is getting full' : '';
      if (why) this.log(run, `A new lead takes over from ${agentName(run.lead!)}: ${why}.`);
      if (!run.lead || why) {
        const pick = await this.router.pick({ role: 'lead', title: 'Lead this project', detail: [run.statement, ...(run.discussion || []).map((t) => `${t.by === 'user' ? 'The user' : 'An earlier lead'}: ${t.text}`)].join('\n\n'), difficulty: 'hard', problems: [], builtBy: [] }, candidates);
        if (signal.aborted) throw new Ended();
        run.lead = { ...pick, chatId: this.child(run, pick, 'Lead', 'chat'), contextPercent: null, briefed: false };
        this.log(run, `${agentName(pick)} is the primary agent. ${pick.why}`);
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
      let text = [lead.briefed ? '' : leadBrief(run, listing.map((f) => f.replaceAll('\\', '/')).join('\n')), ...news, request()].filter(Boolean).join('\n\n');
      let assumed = false;
      for (let corrections = 0; corrections < 3; corrections++) {
        const { result } = await this.turn(run, signal, lead, lead.chatId, text, 'lead');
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
          if (assumed || reason !== 'unclear' || (await this.router.needsUser(run.statement, question))) throw new Halt(reason === 'secret' ? `${question}\n\nDo not write the key in this chat. Put it where the project reads it, then tell me that it is there.` : question);
          assumed = true;
          this.log(run, `The lead asked: ${question} It goes on with an assumption.`);
          text = goOn;
          continue;
        }
        if (answer.ok && !problem) return answer.value;
        text = unreadable(problem);
      }
      // Its answers cannot be used: someone else leads.
      run.excluded.push(`lead/${lead.runtime}/${lead.model}`);
      run.lead = null;
      this.save(run);
    }
    run.excluded = run.excluded.filter((x) => !x.startsWith('lead/'));
    throw new Halt('Three lead agents in a row gave no usable answer. Continue to try again.');
  }
}
