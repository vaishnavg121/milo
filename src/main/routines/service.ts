import { randomUUID } from 'node:crypto';
import { copyFile, cp, lstat, mkdir, readdir, readFile, rm, rmdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { z } from 'zod';
import type { AutoOptions, AutoRun } from '../../shared/auto';
import { projectFolderName } from '../../shared/conversationProject';
import { MEDIA } from '../../shared/media';
import { WEB, type PlanPlugin } from '../../shared/miloPlugins';
import { POST_PICTURE, POST_PLACES, placesText } from '../../shared/posts';
import {
  ROUTINE_LIMITS, SUGGESTED, placesOf, ruleText, timeText,
  type Routine, type RoutineAsk, type RoutineChange, type RoutineDue, type RoutineModels, type RoutineNews, type RoutineRules, type RoutineRun, type RoutineStep, type RoutinesForPhone, type RoutinesView, type RoutineTime, type RuleKey,
} from '../../shared/routines';
import { Wait, type AutoService } from '../autoService';
import { PRIVATE } from '../autoGit';
import type { ConversationProjects } from '../conversationProjects';
import type { Repository } from '../database';
import type { PostService } from '../posts/service';
import { selectedDirectory } from '../policy';
import { filesOf } from '../teamCopy';
import { takeSkill } from '../autoSkills';
import type { SkillService } from '../skillService';
import { SKILL_LIMITS, skillId, type PlanSkill, type SkillText } from '../../shared/skills';
import { guidesRequest, guidesSchema, changeRequest, changeSchema, planRequest, plannedSchema, ruleQuestion, rulesToAsk, ruleValue, runText, stepText, wrongSteps, type Planned } from './planner';
import { askAt, beginOf, expectedMs, look, nextSlot, quietNow, ripe, stamp } from './schedule';

/** It reads an account of the user's: no service that may learn from it works on such a routine. */
const privately = (r: Routine) => r.plugins.some((p) => p.on && p.group === 'outside');
type Offer = { id: string; name: string; about: string; group: string; installed: boolean };
type Deps = {
  auto: Pick<AutoService, 'start' | 'run' | 'say' | 'stop' | 'pause' | 'resume' | 'think' | 'skillsFor' | 'without' | 'choose' | 'busy'>;
  projects: Pick<ConversationProjects, 'get' | 'set'>;
  /** Where each routine gets its folder. */
  place: () => string;
  skills?: Pick<SkillService, 'keep' | 'drop' | 'text'>;
  plugins?: { offers: (chatId: string) => Offer[]; describe: (id: string) => Promise<PlanPlugin | null> };
  /** Drafts for LinkedIn and X, and posting them. */
  posts?: PostService;
  /** Folders that go to agents only through their own rules, such as the user's vault. */
  keptOut?: () => string[];
  /** Codex or Claude is signed in, so “with their help” means something. */
  plans?: () => boolean;
  tell: (title: string, text: string) => void;
  /** The user has Milo's window in front of them, so a phone need not say what is done. */
  watched?: () => boolean;
  /** Conversations of runs that are too old for the list. Their results stay in the folder. */
  forget?: (chatId: string) => void;
  changed: () => void;
  /** Milo starts with Windows; null where that cannot be set. */
  windows?: { get: () => boolean | null; set: (on: boolean) => void };
  now?: () => Date;
};
const ALL = 'routines.all', ASKS = 'routines.asks', HELD = 'routines.held', NEWS = 'routines.news';
const ONE = (id: string) => `routine/${id}`;
const TICK_MS = 20_000;
const READS = /\.(md|txt|csv|html?|json)$/i;
/** Written by Milo when it was closed in the middle of the work: that is no pause of the user's. */
const CLOSED = /^Milo was closed/;
const inside = (folder: string, file: string) => {
  const rel = path.relative(folder, file);
  return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel);
};
const first = (e: unknown) => ((e as Error).message || String(e)).split('\n')[0].slice(0, 300);

/**
 * Routines: planned with the user once, then done at their times by the same engine as Milo mode. The clock, the rules
 * and the questions are here, so what the user decided holds whichever model does the work.
 */
export class RoutineService {
  private all = new Map<string, Routine>();
  private asks: RoutineAsk[];
  private timer: ReturnType<typeof setInterval> | null = null;
  private stops = new Map<string, AbortController>();
  /** One question to a model after another: they share its programs. */
  private line: Promise<unknown> = Promise.resolve();
  private looking = false;
  private again = false;
  private closed = false;

  constructor(private repo: Repository, private deps: Deps) {
    for (const id of repo.setting<string[]>(ALL, [])) {
      const r = repo.setting<Routine | null>(ONE(id), null);
      if (!r) continue;
      if (r.thinking) Object.assign(r, { thinking: false, looking: false, problem: 'Milo was closed while it was thinking.', again: new Date(0).toISOString() });
      // Rules that came with a newer Milo start as it suggests them.
      r.rules = { ...SUGGESTED, ...r.rules };
      this.all.set(id, r);
    }
    this.asks = repo.setting<RoutineAsk[]>(ASKS, []);
  }
  private now = () => this.deps.now?.() ?? new Date();

  /** Starts the clock. */
  begin() {
    void this.deps.posts?.begin({
      rules: (id) => this.all.get(id)?.rules || null,
      folder: (p) => {
        const r = this.all.get(p.routineId);
        const root = r && this.folder(r);
        const run = r?.runs.find((x) => x.id === p.runId);
        return root && run?.folder ? path.join(root, run.folder) : null;
      },
      ask: (p, text, tell) => {
        const r = this.all.get(p.routineId);
        if (r) this.put({ routineId: r.id, runId: p.runId, post: p.id, kind: 'post', text: `“${r.name}”: ${text}`, options: [] }, tell ? r : null);
      },
      settled: (p) => this.drop((a) => a.post === p.id),
      tell: (p, kind, title, text) => {
        const r = this.all.get(p.routineId);
        if (r) this.news(r, kind, title, text);
      },
    }).catch((e) => console.warn('Posts:', first(e)));
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref?.();
    void this.tick();
  }
  close() {
    this.closed = true;
    if (this.timer) clearInterval(this.timer);
    this.deps.posts?.close();
    for (const s of this.stops.values()) s.abort();
  }
  /** Something happened to a project of Milo mode, or the computer woke up. */
  nudge() {
    if (!this.closed && this.timer) setTimeout(() => void this.tick(), 0);
  }

  // ---------- state ----------

  private need(id: string) {
    const r = this.all.get(id);
    if (!r) throw Error('This routine is not there any more.');
    return r;
  }
  private save(r: Routine) {
    if (this.closed || !this.all.has(r.id)) return;
    this.repo.saveSetting(ONE(r.id), r);
    this.deps.changed();
  }
  private saveAsks() {
    this.repo.saveSetting(ASKS, this.asks);
    this.deps.changed();
  }
  private folder(r: Routine) {
    const p = this.deps.projects.get(r.chatId);
    return p.kind === 'folder' && p.available ? p.path : null;
  }
  private running = (r: Routine) => r.runs.find((x) => ['running', 'waiting', 'asks'].includes(x.status) && x.chatId);
  /** Any routine at work: they take turns. One that waits for the user's word or hours for a limit, or was paused, holds up nobody else. */
  private atWork = () => {
    const busy = this.deps.auto.busy();
    return [...this.all.values()].find((r) => busy.includes(this.running(r)?.chatId || ''));
  };

  view(): RoutinesView {
    const now = this.now();
    return {
      routines: [...this.all.values()].map(({ due, seen: _seen, chatId: _chat, ...r }) => {
        const next = r.state === 'on' && r.time ? nextSlot(r.time, now) : null;
        const expected = expectedMs(r);
        const begins = next && r.time ? beginOf(r.time, next, expected) : null;
        const ready = r.state === 'on' ? ripe(due, now).now[0] : undefined;
        return { ...r, folder: this.folder(this.all.get(r.id)!), next: next?.toISOString() || null, begins: begins && begins < next! ? begins.toISOString() : null, expected, waits: ready ? 'Its time has come. It begins as soon as Milo mode is free.' : '' };
      }).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      asks: this.asks,
      ...(this.deps.posts?.view() || { posts: [], accounts: [], money: { most: 0, spent: 0 } }),
      startsWithWindows: this.deps.windows?.get() ?? null,
    };
  }

  // ---------- planning ----------

  create(wish: string, models?: RoutineModels): RoutinesView {
    if (this.all.size >= ROUTINE_LIMITS.all) throw Error(`Milo keeps up to ${ROUTINE_LIMITS.all} routines. Remove one first.`);
    const last = [...this.all.values()].filter((r) => r.approved).sort((a, b) => b.approved!.localeCompare(a.approved!))[0];
    const { id: chatId } = this.repo.createChat('Routine');
    // It is shown on the page of routines, not among the conversations.
    this.hide(chatId);
    const at = this.now().toISOString();
    const r: Routine = {
      id: randomUUID(), chatId, name: wish.split('\n')[0].slice(0, 48), wish, state: 'planning', talk: [{ by: 'user', text: wish }], questions: [], rounds: 0, about: '', time: null,
      // What the user decided for another routine is the best guess for this one.
      rules: last ? { ...last.rules } : { ...SUGGESTED }, decided: [], steps: [], style: '', plugins: [], models: models || last?.models || { team: 'free', share: false, budget: 10 },
      sources: [], deliver: null, seen: at, due: [], runs: [], createdAt: at,
    };
    this.all.set(r.id, r);
    this.repo.saveSetting(ALL, [...this.all.keys()]);
    this.think(r, () => this.plan(r));
    return this.view();
  }
  private hide(chatId: string) {
    this.repo.db.prepare('DELETE FROM activity WHERE itemId=?').run(chatId);
    this.repo.saveSetting('auto.all', [...this.repo.setting<string[]>('auto.all', []), chatId]);
    this.repo.saveSetting(`chat.autoTitle/${chatId}`, false);
  }

  /** A model works on this routine's plan; whatever goes wrong is said on the page. */
  private think(r: Routine, work: (signal: AbortSignal) => Promise<void>) {
    if (r.thinking) throw Error('Milo is still thinking about what you said before.');
    const stop = new AbortController();
    this.stops.set(r.id, stop);
    Object.assign(r, { thinking: true, problem: '', again: null });
    this.save(r);
    this.line = this.line.catch(() => {}).then(async () => {
      if (stop.signal.aborted) return;
      try {
        await work(stop.signal);
      } catch (e) {
        if (stop.signal.aborted) return;
        r.problem = first(e);
        if (e instanceof Wait) Object.assign(r, { problem: 'The models that this routine may use are at their limit now, or do not answer.', again: e.until });
      } finally {
        if (this.stops.get(r.id) === stop) this.stops.delete(r.id);
        r.thinking = false;
        this.save(r);
      }
    });
  }
  private options = (r: Routine): AutoOptions => ({ installs: false, free: r.models.team === 'free', openCode: r.models.team !== 'paid', share: r.models.share && !privately(r), ...(r.models.budget ? { budget: r.models.budget } : {}), agents: 1 });
  private async ask<T>(r: Routine, title: string, text: string, schema: z.ZodType<T>, wrong: (a: T) => string) {
    const folder = this.folder(r) || (await this.makeFolder(r));
    if (!folder) throw Error('The folder of this routine is not available any more.');
    return this.deps.auto.think(r.chatId, this.options(r), title, text, schema, wrong, this.stops.get(r.id)!.signal);
  }
  private offers = (r: Routine) => [{ id: WEB, about: 'search the internet and read public pages' }, ...(this.deps.plugins?.offers(r.chatId) || []).filter((o) => o.id !== WEB && (o.id === MEDIA || (o.installed && ['look', 'outside'].includes(o.group)))).map((o) => (o.group === 'outside' && o.id !== MEDIA ? { ...o, about: `Reads the person’s own account there, and changes nothing. ${o.about}` } : o))];

  private async plan(r: Routine) {
    const mayAsk = r.rounds < 1;
    const p = await this.ask(r, 'Plans a routine', planRequest(r, this.offers(r), this.now(), mayAsk), plannedSchema, (a) => wrongSteps(a.steps));
    // Posting without the user's yes is theirs to choose in so many words, never a model's reading of them.
    if (p.rules.post === 'self') delete p.rules.post;
    if (p.rules.unsaid === 'post') delete p.rules.unsaid;
    await this.take(r, p);
    r.needs = p.files;
    r.rounds++;
    const said = Object.keys(p.rules) as RuleKey[];
    r.decided = [...new Set([...r.decided, ...said])];
    const questions: Routine['questions'] = mayAsk ? [
      ...p.questions.map((q) => ({ id: randomUUID(), text: q.question, options: q.options })),
      ...(p.timeSaid ? [] : [{ id: 'time', text: 'When should it run?', options: [timeText(p.time)] }]),
      ...rulesToAsk(p, r.decided).map((k) => ({ id: k, rule: k, ...ruleQuestion(k, r.rules[k]) })),
    ] : [];
    if (p.message) r.talk.push({ by: 'milo', text: [p.message, ...questions.filter((q) => !q.rule).map((q) => q.text)].join('\n') });
    r.questions = questions;
    r.skillWords = p.findSkills;
    // While there are questions, the work may still become another one.
    if (questions.length) r.state = 'asking';
    else {
      r.state = 'summary';
      await this.guides(r);
    }
  }
  /** Looks for skills once and gives them to the parts that they are for. Without a good one the routine is as good as before. */
  private async guides(r: Routine) {
    const { auto, skills } = this.deps;
    if (!skills) return;
    const signal = this.stops.get(r.id)!.signal;
    r.looking = true;
    this.save(r);
    try {
      const { offers } = await auto.skillsFor(r.chatId, this.options(r), r.skillWords || [], signal);
      if (signal.aborted || !offers.length) return;
      const { skills: wanted } = await this.ask(r, 'Chooses skills', guidesRequest(r, offers), guidesSchema, () => '');
      const before = r.skills || [];
      const per = r.steps.map((): string[] => []);
      const chosen: PlanSkill[] = [];
      for (const w of wanted) {
        const offer = offers.find((o) => o.id === skillId(w.id));
        const steps = [...new Set(w.steps)].filter((n) => per[n - 1] && per[n - 1].length < SKILL_LIMITS.perStep);
        if (!offer || !steps.length || chosen.some((c) => c.id === offer.id) || chosen.length >= SKILL_LIMITS.perPlan) continue;
        chosen.push(takeSkill(offer, w.why, before.find((s) => s.id === offer.id)));
        for (const n of steps) per[n - 1].push(offer.id);
      }
      r.skills = chosen;
      r.steps = r.steps.map((s, i) => ({ ...s, skills: per[i] }));
    } catch (e) {
      if (signal.aborted) throw e;
      // A guide is a help, never a reason to stop.
      console.warn('Milo: no skills for a routine:', first(e));
    } finally {
      r.looking = false;
    }
  }
  /** The yes to the plan is the yes to its skills. From then on the same files are used in every run. */
  private keepSkill(r: Routine, s: PlanSkill) {
    if (!s.on || s.origin !== 'online') return;
    this.deps.skills!.keep(r.chatId, s.id, s.hash);
    s.origin = 'approved';
  }
  skillText(id: string, skill: string): SkillText {
    const r = this.need(id);
    if (!this.deps.skills || !r.skills?.some((s) => s.id === skill)) throw Error('This skill is not in the plan any more.');
    return this.deps.skills.text(skill, this.folder(r), r.chatId);
  }
  /** What a plan or an approved change decides. */
  private async take(r: Routine, p: Pick<Planned, 'rules' | 'steps' | 'style'> & Partial<Pick<Planned, 'name' | 'about' | 'time'>>) {
    if (p.name) r.name = p.name;
    if (p.about) r.about = p.about;
    if (p.time) r.time = { ...p.time, pauses: p.time.pauses.length ? p.time.pauses : r.time?.pauses || [] };
    r.rules = { ...r.rules, ...p.rules };
    // Which skills a part has is not the model's to change here.
    const had = new Map(r.steps.map((s) => [s.file.toLowerCase(), s.skills]));
    r.steps = p.steps.map((s) => ({ ...s, skills: had.get(s.file.toLowerCase()) || [] }));
    if (p.style) r.style = p.style;
    await this.tools(r);
  }
  /** The plugins that the steps name, with exactly what the user sees and approves. */
  private async tools(r: Routine) {
    const offers = this.offers(r);
    const wanted = [...new Set(r.steps.flatMap((s) => s.plugins || []).map((n) => n.trim().toLowerCase().replace(/[\s_]+/g, '-')))].filter((id) => offers.some((o) => o.id === id));
    const plugins: PlanPlugin[] = [];
    for (const id of wanted) {
      const known = r.plugins.find((p) => p.id === id && p.state === 'ready');
      const now = known || (id === WEB ? { id: WEB, name: 'Web search', publisher: '', group: 'look' as const, why: '', on: true, state: 'ready' as const, note: '', launch: '', version: '', print: '', tools: [] } : await this.deps.plugins!.describe(id).catch(() => null));
      // Nobody is there at night to say yes to a change, so of an account a routine gets only what reads.
      const is = now && now.group === 'outside' ? { ...now, tools: now.tools.filter((t) => !t.asks && !t.blocked) } : now;
      if (!is || is.state !== 'ready' || (is.group === 'outside' && !is.tools.length)) continue;
      // Their own account is theirs to switch on.
      plugins.push({ ...is, on: known ? known.on : id === WEB || (is.group !== 'outside' && is.tools.some((t) => t.on)) });
    }
    r.plugins = plugins;
    r.steps = r.steps.map((s) => ({ ...s, plugins: (s.plugins || []).map((n) => n.trim().toLowerCase().replace(/[\s_]+/g, '-')).filter((id) => plugins.some((p) => p.id === id)) }));
  }

  answer(id: string, answers: { id: string; text: string }[], rest = false): RoutinesView {
    const r = this.need(id);
    if (r.state !== 'asking') throw Error('There is no open question here.');
    if (r.thinking) throw Error('Milo is still thinking about what you said before.');
    for (const a of answers) {
      const q = r.questions.find((x) => x.id === a.id);
      if (q && a.text.trim()) q.answer = a.text.trim().slice(0, 2000);
    }
    /** Milo's own suggestions need no second plan: the first one was made with them. */
    let more = false;
    for (const q of r.questions) {
      const given = Boolean(q.answer);
      if (!q.answer && rest) q.answer = q.options[0] || 'As you think best.';
      if (!q.answer) continue;
      const value = q.rule && ruleValue(q.rule, q.answer);
      if (q.rule && value) {
        Object.assign(r.rules, { [q.rule]: value });
        if (given) r.decided = [...new Set([...r.decided, q.rule])];
        // The question after it matters only now.
        if (q.rule === 'input' && value === 'before' && !r.questions.some((x) => x.rule === 'silent')) r.questions.push({ id: 'silent', rule: 'silent', ...ruleQuestion('silent', r.rules.silent), ...(rest ? { answer: ruleText('silent', r.rules.silent) } : {}) });
        if (q.rule === 'post' && value === 'yes' && !r.questions.some((x) => x.rule === 'unsaid')) r.questions.push({ id: 'unsaid', rule: 'unsaid', ...ruleQuestion('unsaid', r.rules.unsaid), ...(rest ? { answer: ruleText('unsaid', r.rules.unsaid) } : {}) });
      } else if (q.answer !== q.options[0]) more = true;
    }
    if (r.questions.some((q) => !q.answer)) {
      this.save(r);
      return this.view();
    }
    r.talk.push({ by: 'user', text: r.questions.map((q) => `${q.text} ${q.answer}`).join('\n') });
    r.questions = [];
    if (more) this.think(r, () => this.plan(r));
    else {
      r.state = 'summary';
      if (this.deps.skills) this.think(r, () => this.guides(r));
    }
    this.save(r);
    return this.view();
  }

  /** A planning that stopped goes on where it was: with the plan, or with the change that was said last. */
  goOn(id: string): RoutinesView {
    const r = this.need(id);
    if (r.thinking || !r.problem) return this.view();
    const last = r.talk.at(-1)!;
    this.think(r, () => (r.steps.length && r.state !== 'asking' && r.state !== 'planning' && last.by === 'user' ? this.change(r, last.text) : this.plan(r)));
    return this.view();
  }
  say(id: string, text: string): RoutinesView {
    const r = this.need(id);
    if (r.thinking) throw Error('Milo is still thinking about what you said before.');
    r.talk.push({ by: 'user', text });
    r.talk = [r.talk[0], ...r.talk.slice(1).slice(-60)];
    // Nothing was agreed yet, so the plan is simply made again.
    if (!r.steps.length || r.state === 'asking') {
      r.questions = [];
      this.think(r, () => this.plan(r));
    } else this.think(r, () => this.change(r, text));
    return this.view();
  }
  private async change(r: Routine, text: string) {
    const c = await this.ask(r, 'Changes a routine', changeRequest(r, text, this.offers(r), this.now()), changeSchema, (a) => wrongSteps(a.steps));
    const change: RoutineChange = { message: c.message, ...(c.name && c.name !== r.name ? { name: c.name } : {}), ...(c.about && c.about !== r.about ? { about: c.about } : {}), ...(c.time ? { time: c.time } : {}), ...(Object.keys(c.rules).length ? { rules: c.rules } : {}), ...(c.steps ? { steps: c.steps } : {}), ...(c.style ? { style: c.style } : {}) };
    r.talk.push({ by: 'milo', text: c.message });
    const some = Object.keys(change).length > 1;
    if (!some) return;
    // Before the first yes, the summary itself shows what changed.
    if (r.approved) r.change = change;
    else {
      await this.apply(r, change);
      if (change.steps) await this.guides(r);
    }
  }
  private async apply(r: Routine, c: RoutineChange) {
    if (c.rules) r.decided = [...new Set([...r.decided, ...(Object.keys(c.rules) as RuleKey[])])];
    const time = r.time;
    await this.take(r, { name: c.name, about: c.about, time: c.time && { ...c.time, pauses: c.time.pauses }, rules: c.rules || {}, steps: c.steps || r.steps, style: c.style || '' });
    if (c.time) this.retimed(r, time);
  }
  /** New times count from now: nothing of the old ones is caught up. */
  private retimed(r: Routine, before: RoutineTime | null) {
    if (JSON.stringify(before) === JSON.stringify(r.time)) return;
    r.seen = this.now().toISOString();
    r.due = r.due.filter((d) => !d.onTime || d.slot <= r.seen);
    this.drop((a) => a.routineId === r.id && a.kind === 'input');
  }

  set(id: string, c: { name?: string; time?: RoutineTime; rules?: Partial<RoutineRules>; models?: RoutineModels; style?: string; steps?: RoutineStep[]; plugin?: { id: string; on: boolean }; skill?: { id: string; on?: boolean; scripts?: boolean } }): RoutinesView {
    const r = this.need(id);
    if (r.thinking) throw Error('Milo is still thinking about what you said before.');
    if (c.steps && wrongSteps(c.steps)) throw Error('Give each part a file of its own.');
    if (c.models?.team !== undefined && c.models.team !== 'free' && this.deps.plans?.() === false) throw Error('Sign in to Codex or Claude Code first.');
    const before = r.time;
    if (c.name) r.name = c.name;
    if (c.time) r.time = c.time;
    if (c.rules) Object.assign(r, { rules: { ...r.rules, ...c.rules }, decided: [...new Set([...r.decided, ...(Object.keys(c.rules) as RuleKey[])])] });
    if (c.models) r.models = c.models;
    if (c.style !== undefined) r.style = c.style;
    if (c.steps) r.steps = c.steps;
    const plugin = c.plugin && r.plugins.find((p) => p.id === c.plugin!.id);
    if (plugin) plugin.on = c.plugin!.on;
    const guide = c.skill && r.skills?.find((s) => s.id === c.skill!.id);
    if (guide) {
      const to = { ...guide, on: c.skill!.on ?? guide.on, scripts: c.skill!.scripts ?? guide.scripts };
      if (r.approved) this.keepSkill(r, to);
      Object.assign(guide, to);
    }
    if (c.time) this.retimed(r, before);
    this.save(r);
    // Other models may have room.
    if (c.models && r.again) return this.goOn(id);
    this.nudge();
    return this.view();
  }
  /** A folder that each run gets a copy of. */
  source(id: string, folder: string): RoutinesView {
    const r = this.need(id);
    const chosen = selectedDirectory(folder);
    if (path.parse(chosen).root === chosen) throw Error('This is a whole drive. Choose the folder that the routine really needs.');
    const kept = (this.deps.keptOut?.() || []).find((k) => k.toLowerCase() === chosen.toLowerCase() || inside(k, chosen) || inside(chosen, k));
    if (kept) throw Error('This folder belongs to your vault. Milo gives notes of it to agents only by the vault’s own rules, and routines do not work with those yet.');
    const mine = this.folder(r);
    if (mine && (mine.toLowerCase() === chosen.toLowerCase() || inside(mine, chosen) || inside(chosen, mine))) throw Error('This is the routine’s own folder.');
    if (r.sources.length >= ROUTINE_LIMITS.sources) throw Error(`A routine reads up to ${ROUTINE_LIMITS.sources} folders.`);
    if (r.sources.some((s) => path.basename(s).toLowerCase() === path.basename(chosen).toLowerCase())) throw Error('A folder with this name is there already.');
    r.sources.push(chosen);
    this.save(r);
    return this.view();
  }
  unsource(id: string, folder: string): RoutinesView {
    const r = this.need(id);
    r.sources = r.sources.filter((s) => s !== folder);
    this.save(r);
    return this.view();
  }
  deliver(id: string, folder: string | null): RoutinesView {
    const r = this.need(id);
    r.deliver = folder && selectedDirectory(folder);
    this.save(r);
    return this.view();
  }

  /** The yes to the summary, or the word on a change. */
  async approve(id: string, change?: 'yes' | 'no'): Promise<RoutinesView> {
    const r = this.need(id);
    if (r.thinking) throw Error('Milo is still thinking about what you said before.');
    if (change) {
      if (!r.change) throw Error('There is no change to decide.');
      if (change === 'yes') await this.apply(r, r.change);
      r.change = null;
    } else {
      if (r.state !== 'summary' || !r.time || !r.steps.length) throw Error('There is no finished plan yet.');
      // The folder got its name from the first words, before there was a better one. Only an empty one is given back.
      const old = this.folder(r);
      if (old && path.basename(old) !== projectFolderName(r.name) && (await rmdir(old).then(() => true, () => false))) await this.makeFolder(r);
      for (const s of r.skills || []) {
        try {
          this.keepSkill(r, s);
        } catch (e) {
          s.on = false;
          s.why = `Left out: ${first(e)}.`;
        }
      }
      Object.assign(r, { state: 'off', approved: this.now().toISOString() });
      this.repo.updateChat({ id: r.chatId, title: r.name });
    }
    this.save(r);
    this.nudge();
    return this.view();
  }
  switch(id: string, on: boolean): RoutinesView {
    const r = this.need(id);
    if (!r.approved || !r.time) throw Error('Finish the plan first.');
    if ((r.state === 'on') === on) return this.view();
    // Nothing from the time when it was off is caught up.
    Object.assign(r, { state: on ? 'on' : 'off', seen: this.now().toISOString(), due: [] });
    this.drop((a) => a.routineId === r.id && ['missed', 'input'].includes(a.kind));
    this.save(r);
    this.nudge();
    return this.view();
  }
  async remove(id: string): Promise<RoutinesView> {
    const r = this.need(id);
    this.stops.get(id)?.abort();
    const run = this.running(r);
    if (run) {
      await this.deps.auto.stop(run.chatId!).catch(() => {});
      this.over(r, run, 'stopped', 'The routine was removed.');
    }
    this.all.delete(id);
    this.repo.saveSetting(ALL, [...this.all.keys()]);
    this.repo.saveSetting(ONE(id), null);
    this.drop((a) => a.routineId === id);
    this.deps.posts?.forget(id);
    this.deps.skills?.drop(r.chatId);
    for (const key of [HELD, NEWS]) this.repo.saveSetting(key, this.repo.setting<RoutineNews[]>(key, []).filter((n) => n.routineId !== id));
    // Its folder with the results stays: those are the user's.
    this.deps.changed();
    return this.view();
  }

  // ---------- the clock ----------

  async tick() {
    if (this.closed) return;
    if (this.looking) return void (this.again = true);
    this.looking = true;
    try {
      do {
        this.again = false;
        await this.once();
      } while (this.again && !this.closed);
    } catch (e) {
      console.warn('Routines:', first(e));
    } finally {
      this.looking = false;
    }
  }
  private async once() {
    const now = this.now();
    this.morning(now);
    // On its own: a service that answers slowly holds up no routine.
    void this.deps.posts?.tick(now).catch((e) => console.warn('Posts:', first(e)));
    for (const r of this.all.values()) {
      const run = this.running(r);
      if (run) await this.follow(r, run, now);
      if (r.state === 'on' && r.time) this.dueOf(r, now);
      if (r.again && !r.thinking && r.again <= now.toISOString()) this.goOn(r.id);
    }
    if (this.closed || this.atWork()) return;
    const ready = [...this.all.values()].filter((r) => r.state === 'on').flatMap((r) => ripe(r.due, now).now.map((d) => ({ r, d }))).sort((a, b) => a.d.slot.localeCompare(b.d.slot));
    for (const { r, d } of ready) {
      const before = this.running(r);
      if (before && before.status !== 'asks') continue;
      if (!(await this.mayBegin(r))) continue;
      // An unanswered question must not end a routine for good.
      if (before) await this.give(r, before, this.deps.auto.run(before.chatId!)!, 'failed', `You did not answer before the next one began. ${before.note}`.trim());
      return void (await this.start(r, { due: d }));
    }
  }
  private dueOf(r: Routine, now: Date) {
    const before = JSON.stringify([r.due, r.seen, r.runs.length]);
    const v = look(r, now);
    r.seen = v.seen;
    // The user said beforehand that this one is left out.
    const left = this.repo.setting<string | null>(`routine.skip/${r.id}`, null);
    r.due = v.due.filter((d) => d.slot !== left);
    for (const s of v.skipped) this.skip(r, s.slot, s.why);
    for (const slot of v.ask) this.put({ routineId: r.id, slot, kind: 'missed', text: `“${r.name}” was missed ${when(slot)}, because Milo was not running. Do it now?`, options: [{ value: 'now', label: 'Do it now' }, { value: 'skip', label: 'Skip it' }] }, r);
    const over = ripe(r.due, now).over;
    for (const d of over) this.skip(r, d.slot, this.running(r) ? 'The run before it was not over yet.' : d.onTime ? 'Milo mode was busy with something else for too long.' : 'There was no time for it any more.');
    r.due = r.due.filter((d) => !over.includes(d));
    if (over.length) this.drop((a) => a.kind === 'input' && a.routineId === r.id && over.some((d) => d.slot === a.slot));
    if (r.rules.input === 'before') this.askInput(r, now);
    if (r.rules.input === 'before' && r.rules.silent === 'skip') {
      const told = this.repo.setting<Record<string, string>>(`routine.input/${r.id}`, {});
      for (const d of r.due.filter((x) => x.onTime && x.input === undefined && told[x.slot] === undefined && x.slot <= now.toISOString())) {
        this.skip(r, d.slot, 'You did not say what it should be about.');
        r.due = r.due.filter((x) => x !== d);
        this.drop((a) => a.kind === 'input' && a.routineId === r.id && a.slot === d.slot);
      }
    }
    // The clock alone is no news for the page.
    if (before !== JSON.stringify([r.due, r.seen, r.runs.length])) {
      this.repo.saveSetting(ONE(r.id), r);
      if (v.due.length !== JSON.parse(before)[0].length || v.skipped.length || over.length) this.deps.changed();
    }
  }
  /** The user wanted to say something before each run. */
  private askInput(r: Routine, now: Date) {
    const slot = nextSlot(r.time!, now);
    if (!slot || now < askAt(slot)) return;
    const at = slot.toISOString();
    if (this.repo.setting<string>(`routine.asked/${r.id}`, '') >= at) return;
    this.repo.saveSetting(`routine.asked/${r.id}`, at);
    this.put({ routineId: r.id, slot: at, kind: 'input', free: true, text: `“${r.name}” runs ${when(at)}. What should it be about, or what should it know?`, options: [{ value: 'without', label: 'Go on without me' }, { value: 'skip', label: 'Skip this one' }] }, r);
  }
  private async mayBegin(r: Routine) {
    const busy = this.deps.auto.busy();
    if (!busy.length) return true;
    if (r.rules.busy !== 'work' || busy.length > 1) return false;
    await this.deps.auto.pause(busy[0]);
    this.repo.saveSetting(`routine.paused/${r.id}`, busy[0]);
    return true;
  }
  private skip(r: Routine, slot: string, note: string) {
    r.runs.unshift({ id: randomUUID(), chatId: null, slot, status: 'skipped', startedAt: this.now().toISOString(), endedAt: this.now().toISOString(), note, files: [] });
    this.trim(r);
  }
  private trim(r: Routine) {
    for (const old of r.runs.splice(ROUTINE_LIMITS.runs)) if (old.chatId) this.deps.forget?.(old.chatId);
  }

  // ---------- one run ----------

  async run(id: string, trial = false): Promise<RoutinesView> {
    const r = this.need(id);
    if (!r.approved) throw Error('Finish the plan first.');
    const mine = this.running(r);
    if (mine) throw Error(mine.status === 'asks' ? 'The last run still waits for your answer. Answer it or stop it first.' : 'It is running already.');
    const other = this.atWork();
    if (other) throw Error(`“${other.name}” is running now. One routine runs at a time.`);
    if (this.deps.auto.busy().length) throw Error('Milo mode is at work on something else. Pause it first, or wait until it is done.');
    await this.start(r, { trial });
    return this.view();
  }
  private async makeFolder(r: Routine) {
    const place = this.deps.place();
    await mkdir(place, { recursive: true });
    const base = projectFolderName(r.name) || 'Routine';
    let folder = path.join(place, base);
    for (let n = 2; existsSync(folder); n++) folder = path.join(place, `${base} ${n}`);
    await mkdir(folder);
    this.deps.projects.set(r.chatId, { kind: 'path', path: folder });
    return this.folder(r);
  }
  /** Fresh copies of the user's folders. The originals are only read, and secrets in them are left out. */
  private async bring(r: Routine, root: string) {
    const to = path.join(root, 'input');
    const there = await lstat(to).catch(() => null);
    if (there?.isSymbolicLink()) throw Error('The folder “input” of this routine is a link now, so Milo does not touch it.');
    if (there) await rm(to, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    const out: { name: string; files: number }[] = [];
    let bytes = 0, count = 0;
    for (const s of r.sources) {
      const name = path.basename(s);
      if (!existsSync(s)) throw Error(`The folder “${name}” is not there any more.`);
      let files = 0;
      for (const f of (await filesOf(s)).filter((x) => !PRIVATE.test(x))) {
        const info = await lstat(path.join(s, f)).catch(() => null);
        if (!info?.isFile()) continue;
        bytes += info.size;
        if (++count > ROUTINE_LIMITS.sourceFiles || bytes > ROUTINE_LIMITS.sourceBytes) throw Error(`The folders of this routine hold more than ${ROUTINE_LIMITS.sourceFiles} files or 200 MB. Choose smaller ones.`);
        await mkdir(path.dirname(path.join(to, name, f)), { recursive: true });
        await copyFile(path.join(s, f), path.join(to, name, f));
        files++;
      }
      out.push({ name, files });
    }
    return out;
  }
  private async start(r: Routine, { due, trial = false }: { due?: RoutineDue; trial?: boolean }) {
    const now = this.now();
    const slot = due ? new Date(due.slot) : now;
    const run: RoutineRun = { id: randomUUID(), chatId: null, slot: slot.toISOString(), status: 'running', startedAt: now.toISOString(), note: '', files: [], ...(trial ? { trial } : {}) };
    const input = due && (due.input || this.repo.setting<Record<string, string>>(`routine.input/${r.id}`, {})[due.slot]);
    if (input) run.input = input;
    if (due) {
      r.due = r.due.filter((d) => d !== due && d.slot !== due.slot);
      this.drop((a) => a.routineId === r.id && a.slot === due.slot && a.kind === 'input');
    }
    const paused = this.repo.setting<string | null>(`routine.paused/${r.id}`, null);
    if (paused) {
      run.paused = paused;
      this.repo.saveSetting(`routine.paused/${r.id}`, null);
    }
    r.runs.unshift(run);
    this.trim(r);
    try {
      const root = this.folder(r) || (await this.makeFolder(r));
      if (!root) throw Error('The folder of this routine is not available any more.');
      // Without spaces: small models forget the quotes around them.
      const plainName = `results/${stamp(slot).replace(' ', '_')}${trial ? '_trial' : ''}`;
      let name = plainName;
      for (let n = 2; existsSync(path.join(root, name)); n++) name = `${plainName}_${n}`;
      const sources = await this.bring(r, root);
      await mkdir(path.join(root, name), { recursive: true });
      run.folder = name;
      const earlier = r.runs.filter((x) => x.status === 'done' && x.folder && x.files.length && !x.trial).slice(0, 14).map((x) => ({ folder: x.folder!, files: x.files.slice(-1), start: x.text || '' }));
      const { id } = this.repo.createChat(`${r.name} · ${slot.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}${trial ? ' (trial)' : ''}`.slice(0, 120));
      this.hide(id);
      this.deps.projects.set(id, { kind: 'path', path: root });
      run.chatId = id;
      const wrote = placesOf(r.steps).flatMap((p) => this.deps.posts?.before(r.id, p) || []);
      const changed = r.rules.learn === 'yes' ? wrote.filter((p) => p.first !== p.text && (p.state === 'posted' || p.state === 'draft')).slice(0, 4).map((p) => ({ from: p.first, to: p.text })) : [];
      const text = runText(r, { posts: wrote.slice(0, 12), edits: changed, slot, now, folder: name, input: run.input || '', earlier, sources, trial });
      const on = r.plugins.filter((p) => p.on).map((p) => p.id);
      this.deps.auto.start(id, text, {
        ...this.options(r),
        routine: {
          name: r.name, judge: r.rules.check !== 'faults', plugins: r.plugins.filter((p) => p.on), skills: r.skills?.filter((s) => s.on),
          steps: r.steps.map((s, i) => ({ title: s.title, goal: s.goal, file: `${name}/${s.file}`, difficulty: s.difficulty, work: s.work, plugins: (s.plugins || []).filter((x) => on.includes(x)), skills: (s.skills || []).filter((x) => r.skills?.some((k) => k.on && k.id === x)), prompt: `${text}\n\n${stepText(r.steps, i, name)}` })),
        },
      });
      this.save(r);
    } catch (e) {
      this.over(r, run, 'failed', first(e));
    }
  }

  /** What the engine says about a run, turned into what the user's rules want. */
  private async follow(r: Routine, run: RoutineRun, now: Date) {
    const a = this.deps.auto.run(run.chatId!);
    if (!a) return this.over(r, run, 'failed', 'Its conversation is not there any more.');
    const to = (status: RoutineRun['status'], note: string) => {
      if (run.status === status && run.note === note) return;
      Object.assign(run, { status, note });
      if (status !== 'asks') this.drop((x) => x.runId === run.id && x.kind !== 'post');
      this.save(r);
    };
    if (a.status === 'working') return to('running', '');
    if (a.status === 'finished') return this.collect(r, run, a);
    if (a.status === 'stopped') return this.over(r, run, 'stopped', 'You stopped it.', a);
    if (a.status === 'paused') {
      if (!CLOSED.test(a.note)) return to('waiting', a.note);
      // The day it was meant for is over.
      if (now.getTime() - Date.parse(run.startedAt) > 24 * 3_600_000) return this.give(r, run, a, 'failed', 'Milo was closed during the work, for more than a day.');
      this.deps.auto.resume(run.chatId!);
      return to('running', '');
    }
    if (a.status === 'waiting') {
      const long = Date.parse(a.until || '') - now.getTime() > 10 * 60_000;
      const rule = r.rules.limit;
      if (now.getTime() - Date.parse(run.startedAt) > 20 * 3_600_000) return this.give(r, run, a, 'failed', 'The models were at their limit for too long.');
      if (long && rule === 'skip') return this.give(r, run, a, 'skipped', 'The models were at their limit.');
      if (long && rule === 'paid' && r.models.team === 'free' && a.options.free && this.deps.plans?.() !== false) {
        this.deps.auto.choose(run.chatId!, { team: 'helped' });
        return to('running', '');
      }
      if (long && rule === 'ask' && !this.asks.some((x) => x.runId === run.id) && run.status !== 'waiting') this.put({ routineId: r.id, runId: run.id, kind: 'limit', text: `“${r.name}” stopped at a limit: ${a.note}`, options: [{ value: 'wait', label: 'Wait for it' }, ...(r.models.team === 'free' && this.deps.plans?.() !== false ? [{ value: 'paid', label: 'Use Codex or Claude' }] : []), { value: 'skip', label: 'Skip this time' }] }, r);
      const asked = this.asks.some((x) => x.runId === run.id);
      if (run.status !== (asked ? 'asks' : 'waiting') || run.note !== a.note) {
        Object.assign(run, { status: asked ? 'asks' : 'waiting', note: a.note });
        this.save(r);
      }
      return;
    }
    // It needs the user: a part failed, or something stands in its way.
    const failed = a.steps.some((s) => s.status === 'failed');
    if (failed && r.rules.fails === 'without' && this.deps.auto.without(run.chatId!)) return to('running', '');
    if (r.rules.fails === 'stop' || (failed && r.rules.fails === 'without')) return this.give(r, run, a, 'failed', a.note);
    if (run.status === 'asks' && this.asks.some((x) => x.runId === run.id)) return;
    this.put({ routineId: r.id, runId: run.id, kind: 'problem', free: true, text: `“${r.name}” needs you. ${a.note}`, options: [{ value: 'again', label: 'Try again' }, ...(failed && a.steps.some((s) => ['done', 'waiting'].includes(s.status)) ? [{ value: 'without', label: 'Leave this part out' }] : []), { value: 'stop', label: 'Stop this run' }] }, r);
    to('asks', a.note);
  }
  /** Ends the work itself too. */
  private async give(r: Routine, run: RoutineRun, a: AutoRun, status: RoutineRun['status'], note: string) {
    await this.deps.auto.stop(run.chatId!).catch(() => {});
    this.over(r, run, status, note, a);
  }
  private async collect(r: Routine, run: RoutineRun, a: AutoRun) {
    const root = this.folder(r);
    const at = root && path.join(root, run.folder!);
    const files = at ? (await readdir(at, { recursive: true, withFileTypes: true }).catch(() => [])).filter((f) => f.isFile()).map((f) => path.relative(at, path.join(f.parentPath, f.name)).replaceAll('\\', '/')) : [];
    const planned = r.steps.map((s) => s.file).filter((f) => files.includes(f));
    // What the last part wrote is the result, so it stands last.
    run.files = [...files.filter((f) => !planned.includes(f)), ...planned].slice(-40);
    if (!run.files.length) return this.over(r, run, 'failed', 'It ended without a result.', a);
    const main = run.files.at(-1)!;
    if (READS.test(main)) run.text = (await readFile(path.join(at!, main), 'utf8').catch(() => '')).slice(0, 1500);
    const lost = a.steps.filter((s) => s.kind === 'build' && s.status === 'replaced' && s.verdict.startsWith('Left out')).map((s) => `“${s.title}”`);
    let note = lost.length ? `Without ${lost.join(' and ')}, which did not work.` : '';
    if (r.deliver && !run.trial)
      await cp(at!, path.join(r.deliver, `${projectFolderName(r.name) || 'Routine'} ${path.basename(run.folder!).replaceAll('_', ' ')}`), { recursive: true, force: false, errorOnExist: false }).catch((e) => (note = `${note} It could not be copied to your folder: ${first(e)}`.trim()));
    // A trial posts nothing: what it wrote is only shown.
    const places = run.trial || !this.deps.posts ? [] : placesOf(r.steps).filter((p) => run.files.some((f) => f.toLowerCase() === POST_PLACES[p].file));
    const picture = run.files.find((f) => POST_PICTURE.test(f));
    for (const p of places) this.deps.posts!.take(r.id, run.id, p, await readFile(path.join(at!, POST_PLACES[p].file), 'utf8').catch(() => ''), picture);
    if (places.length) note = `${note} It wrote for ${placesText(places)}.`.trim();
    // The post itself waits for the user then.
    if ((r.rules.check === 'me' && !places.length) || run.trial) {
      run.look = 'open';
      if (!run.trial) this.put({ routineId: r.id, runId: run.id, kind: 'look', free: true, text: `“${r.name}” is done. Is it good?`, options: [{ value: 'good', label: 'It is good' }, { value: 'later', label: 'Look later' }] }, null);
    }
    this.over(r, run, 'done', note, a, places.length > 0);
  }
  /** A run is over, however it ended. */
  private over(r: Routine, run: RoutineRun, status: RoutineRun['status'], note: string, a?: AutoRun, /** The user hears of its posts instead. */ quiet = false) {
    Object.assign(run, { status, note, endedAt: this.now().toISOString(), ...(a?.clock ? { ms: a.clock.ms } : {}), ...(a ? { used: [...new Set(a.steps.flatMap((s) => s.attempts.map((x) => x.pick.modelName)))] } : {}) });
    this.drop((x) => x.runId === run.id && x.kind !== 'look' && x.kind !== 'post');
    this.save(r);
    if (run.paused) try {
      this.deps.auto.resume(run.paused);
    } catch {
      /* the user stopped it meanwhile */
    }
    if (status === 'done' && !quiet) this.news(r, 'ready', `${r.name} is ready`, note || (run.trial ? 'The trial run is done. Have a look.' : (run.text || '').replace(/[#*_>`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 160)));
    if (status === 'failed') this.news(r, 'failed', `${r.name} did not work`, note);
  }

  async stop(id: string): Promise<RoutinesView> {
    const r = this.need(id);
    const run = this.running(r);
    if (run) await this.give(r, run, this.deps.auto.run(run.chatId!)!, 'stopped', 'You stopped it.');
    else this.stops.get(id)?.abort();
    this.nudge();
    return this.view();
  }

  // ---------- what waits for the user ----------

  private put(ask: Omit<RoutineAsk, 'id' | 'at'>, tell: Routine | null) {
    const id = randomUUID();
    this.asks = [...this.asks.filter((a) => !(a.routineId === ask.routineId && a.kind === ask.kind && a.runId === ask.runId && a.slot === ask.slot && a.post === ask.post)), { ...ask, id, at: this.now().toISOString() }];
    this.saveAsks();
    if (tell) this.news(tell, 'asks', 'A routine needs you', ask.text, id);
  }
  private drop(which: (a: RoutineAsk) => boolean) {
    const left = this.asks.filter((a) => !which(a));
    if (left.length === this.asks.length) return;
    this.asks = left;
    this.saveAsks();
  }
  async decide(askId: string, value: string, text = ''): Promise<RoutinesView> {
    const ask = this.asks.find((a) => a.id === askId);
    if (!ask) throw Error('This was answered already.');
    if (!ask.options.some((o) => o.value === value) && !(ask.free && value === 'text' && text.trim())) throw Error('Choose one of the answers.');
    const r = this.need(ask.routineId);
    const run = ask.runId ? r.runs.find((x) => x.id === ask.runId) : undefined;
    const now = this.now();
    if (ask.kind === 'look' && value === 'text' && r.thinking) throw Error('Milo is still thinking about what you said before.');
    this.drop((a) => a.id === askId);
    if (ask.kind === 'missed') {
      if (value === 'now') r.due.push({ slot: ask.slot!, onTime: false, from: now.toISOString(), until: new Date(now.getTime() + 24 * 3_600_000).toISOString() });
      else this.skip(r, ask.slot!, 'You skipped it.');
    } else if (ask.kind === 'input') {
      if (value === 'skip') {
        this.skip(r, ask.slot!, 'You skipped it.');
        r.due = r.due.filter((d) => d.slot !== ask.slot);
        // It is not due yet, so it must not come due later.
        this.repo.saveSetting(`routine.skip/${r.id}`, ask.slot);
      } else if (value === 'text') this.repo.saveSetting(`routine.input/${r.id}`, { [ask.slot!]: text.trim().slice(0, 4000) });
      else this.repo.saveSetting(`routine.input/${r.id}`, { [ask.slot!]: '' });
    } else if (ask.kind === 'look') {
      if (run) run.look = value === 'later' ? 'open' : 'good';
      if (value === 'text') this.say(r.id, text.trim());
    } else if (run && this.running(r) === run) {
      const id = run.chatId!;
      if (value === 'stop' || value === 'skip') await this.give(r, run, this.deps.auto.run(id)!, value === 'skip' ? 'skipped' : 'stopped', value === 'skip' ? 'You skipped it, because the models were at their limit.' : 'You stopped it.');
      else {
        if (value === 'without') this.deps.auto.without(id);
        else if (value === 'paid') this.deps.auto.choose(id, { team: 'helped' });
        else if (value === 'text') this.deps.auto.say(id, text.trim());
        else if (value === 'again') this.deps.auto.resume(id);
        Object.assign(run, value === 'wait' ? { status: 'waiting' } : { status: 'running', note: '' });
      }
    }
    this.save(r);
    this.nudge();
    return this.view();
  }

  /** Windows' notification, unless the user wants none or it is night. */
  private news(r: Routine, kind: RoutineNews['kind'], title: string, text: string, ask?: string) {
    if (r.rules.tell === 'none' || (kind === 'ready' && r.rules.tell !== 'all')) return;
    const one: RoutineNews = { id: randomUUID(), at: this.now().toISOString(), kind, routineId: r.id, ...(ask ? { ask } : {}), title, text };
    if (r.rules.quiet === 'night' && quietNow(this.now())) return this.repo.saveSetting(HELD, [...this.repo.setting<RoutineNews[]>(HELD, []), one].slice(-20));
    this.announce(one);
  }
  private morning(now: Date) {
    if (quietNow(now)) return;
    const held = this.repo.setting<RoutineNews[]>(HELD, []);
    if (!held.length) return;
    this.repo.saveSetting(HELD, []);
    // What was answered in the night is no news any more.
    const left = held.filter((h) => !h.ask || this.asks.some((a) => a.id === h.ask));
    if (left.length === 1) this.announce(left[0]);
    else if (left.length) this.announce({ id: randomUUID(), at: now.toISOString(), kind: left.find((h) => h.kind !== 'ready')?.kind || 'ready', title: `${left.length} things from your routines last night`, text: left.map((h) => h.title).join('. ') });
  }
  /** On the computer now, and kept for a phone that asks later. */
  private announce(one: RoutineNews) {
    this.deps.tell(one.title, one.text);
    // A question stays one until it is answered; a result that the user just watched coming needs no second word.
    if (one.kind === 'asks' || !this.deps.watched?.()) this.repo.saveSetting(NEWS, [...this.repo.setting<RoutineNews[]>(NEWS, []), one].slice(-30));
  }
  forPhone(): RoutinesForPhone {
    const now = this.now();
    const open = new Set(this.asks.map((a) => a.id));
    const due = [...this.all.values()].filter((r) => r.rules.tell === 'all').flatMap((r) => {
      const run = this.running(r);
      const next = r.state === 'on' && r.time ? nextSlot(r.time, now) : null;
      const long = expectedMs(r);
      // One at work first: it is what the user waits for.
      const at = run ? Math.max(Date.parse(run.slot), Date.parse(run.startedAt) + long) : next && next.getTime() + (r.time!.mode === 'start' ? long : 0);
      if (!at || run?.status === 'asks') return [];
      const d = new Date(at);
      if (r.rules.quiet === 'night' && quietNow(d)) {
        if (d.getHours() >= 22) d.setDate(d.getDate() + 1);
        d.setHours(7, 0, 0, 0);
      }
      return [{ id: r.id, at: d.toISOString() }];
    });
    return { news: this.repo.setting<RoutineNews[]>(NEWS, []).filter((n) => !n.ask || open.has(n.ask)), asks: [...open], due };
  }

  // ---------- files ----------

  /** A file of a run, never one outside of it. */
  file(id: string, runId?: string, name?: string) {
    const r = this.need(id);
    const root = this.folder(r);
    if (!root) throw Error('The folder of this routine is not there yet.');
    if (!runId) return root;
    const run = r.runs.find((x) => x.id === runId);
    if (!run?.folder) throw Error('This run has no result.');
    const at = path.join(root, run.folder);
    if (!name) return at;
    if (!run.files.includes(name) || !inside(at, path.join(at, name))) throw Error('This file does not belong to the run.');
    return path.join(at, name);
  }
  async read(id: string, runId: string, name: string) {
    const file = this.file(id, runId, name);
    if (!READS.test(name) || (await lstat(file)).size > 400_000) throw Error('Milo cannot show this file here. Open it in Windows.');
    return readFile(file, 'utf8');
  }
  windows(on: boolean): RoutinesView {
    this.deps.windows?.set(on);
    this.deps.changed();
    return this.view();
  }
}
const when = (slot: string) => new Date(slot).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
