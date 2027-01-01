import { randomBytes } from 'node:crypto';
import { type z } from 'zod';
import { readAnswer, type AutoCandidate, type AutoPick, type AutoPlan, type AutoRun, type AutoStep } from '../shared/auto';
import type { Asked } from '../shared/miloPlugins';
import { aboutLook, SKILL_LIMITS, skillId, type PlanSkill } from '../shared/skills';
import { skillsGiven, unreadable, type LookGuide } from './autoPrompts';
import { clash, jobOf, madeOf, namedIn } from './catalogue';
import { repoOf } from '../shared/catalogue';
import type { Repository } from './database';
import { chosenSchema } from './skillForm';
import { toolsRequest, examRequest, noteFrom, partsOf, passesExam, readerRequest, readerSchema, type ReaderAnswer } from './skillReader';
import type { GivenSkill, ReadSkill, SkillOffer, SkillService } from './skillService';

export type SkillUse = Pick<SkillService, 'list' | 'prepare' | 'choose' | 'keep' | 'drop' | 'give' | 'helped' | 'text' | 'words' | 'quick' | 'shorten' | 'usedIn'>;
type Hooks = {
  log: (run: AutoRun, text: string) => void;
  /** In the conversation. */
  tell: (run: AutoRun, text: string) => void;
  folder: (chatId: string) => string | null;
  place: (run: AutoRun, step: AutoStep) => string | null;
  talking: (run: AutoRun) => boolean;
  /** The user asked for something new after the work was agreed, and it is being planned. */
  wished: (run: AutoRun) => boolean;
  /** The models that may work in this project now, the cheapest first. */
  readers: (run: AutoRun) => Promise<AutoCandidate[]>;
  /** One answer of a model that has no tools and sees nothing of the project. Null: it gave none. */
  ask: (run: AutoRun, signal: AbortSignal, pick: AutoPick, texts: (answer: string) => string | null, first: string, lane: number) => Promise<string | null>;
};
/** Which models found the tricks in the made-up skills. Asked again when those change, and after a while. */
type Exams = Record<string, { passed: boolean; at: number; version: number }>;
const EXAMS = 'skills.exams';
const EXAM_VERSION = 1;
const AGAIN_MS = 30 * 24 * 3600_000;
/** So many models may try to pass for one project, and so many skills are read at once. */
const TRY = 3;
const LANES = 2;
/** New for each question, so that no text can end its own frame. */
const newMark = () => `=====${randomBytes(6).toString('hex')}=====`;
/** Skills it brought are kept in the plan: a project never holds a longer list than the user can read. */
const DROPPED = 16;

/** One that a plan takes, with everything the user has to know about it. What they said about it before stays. */
export function takeSkill({ parts: _parts, hash = '', ...skill }: SkillOffer, why: string, was?: PlanSkill): PlanSkill {
  return { ...skill, hash, why, on: was?.on ?? !(skill.origin === 'online' && skill.risky), scripts: was?.scripts ?? skill.origin === 'own' };
}

/** Files that decide how something looks. */
const SCREEN = /\.(html?|css|s[ac]ss|less|jsx|tsx|vue|svelte|astro)$/i;

/** The skills of a project: found, checked and read while it is planned, and given to the agents of their steps. */
export class AutoSkills {
  /** What was found for a project and these words. A changed plan does not look again. */
  private found = new Map<string, { words: string; offers: SkillOffer[]; problem: string }>();

  constructor(private service: () => SkillUse | undefined, private repo: () => Repository, private hooks: Hooks) {}

  /**
   * Whether Milo may look for skills on the internet now. When the project is talked through, the user says yes to each
   * one. In a Quick project nobody is asked: only what passes every check is used, never a script, and not when the user
   * switched it off in Settings. Once the work is agreed, only a new wish of the user is a reason to look again.
   */
  maySearch(run: AutoRun) {
    const skills = this.service();
    if (!skills) return false;
    const now = this.hooks.wished(run);
    return run.options.discuss ? Boolean(run.options.findSkills) && (now || this.hooks.talking(run)) : skills.quick && (now || !run.steps.some((s) => s.attempts.length));
  }
  /** While the user reads and answers. The plan waits for the same search. */
  begin(words: string[]) {
    this.service()?.prepare(words);
  }

  async offers(run: AutoRun, signal: AbortSignal): Promise<{ offers: SkillOffer[]; problem: string }> {
    const skills = this.service();
    if (!skills) return { offers: [], problem: '' };
    const own = skills.list(this.hooks.folder(run.chatId));
    // What the user named themselves is looked at first.
    const named = namedIn([run.statement, ...(run.discussion || []).filter((d) => d.by === 'user').map((d) => d.text)].join('\n'));
    const looked = [...named.flatMap((i) => (repoOf(i.source) && ['ready', 'part'].includes(i.state) ? [`https://github.com/${repoOf(i.source)}`] : [])).slice(0, 2), ...(run.skillWords || [])];
    if (!this.maySearch(run) || !looked.length) return { offers: own, problem: '' };
    const words = looked.join('\n');
    const known = this.found.get(run.chatId);
    if (known?.words === words) return { offers: [...own, ...known.offers.filter((o) => !own.some((s) => s.id === o.id))], problem: known.problem };
    // Those that are in the plan already are the ones the user saw.
    const planned = (run.skills || []).filter((s) => s.origin === 'online').map((s) => ({ ...s, parts: [] }));
    this.hooks.log(run, `Milo looks for skills: ${looked.map((w) => named.find((i) => w.endsWith(repoOf(i.source) || ' '))?.name || w).join(', ')}. Each one is checked and read before the primary agent may choose it.`);
    const { offers, dropped, problem } = await skills.choose(run.chatId, looked, [...own, ...planned].map((s) => s.id), this.reading(run, signal), signal, this.about(run));
    if (signal.aborted) return { offers: own, problem: '' };
    run.droppedSkills = [...(run.droppedSkills || []).filter((d) => !dropped.some((x) => x.name === d.name && x.source === d.source)), ...dropped].slice(-DROPPED);
    this.hooks.log(run, problem ? `Milo could not look for skills: ${problem}. The plan goes on without them.`
      : `${offers.length || 'No'} new skill${offers.length === 1 ? '' : 's'} passed Milo’s checks${dropped.length ? `, and ${dropped.length} did not` : ''}.`);
    this.found.set(run.chatId, { words, offers, problem });
    return { offers: [...own, ...planned, ...offers], problem };
  }

  /** What decides which guide fits: the user's words and what the project is made of. */
  private about = (run: AutoRun) => ({ text: [run.statement, ...(run.discussion || []).filter((d) => d.by === 'user').map((d) => d.text)].join('\n'), files: madeOf(this.hooks.folder(run.chatId)) });

  /** For work that has no plan of its own, such as a routine: the same search and the same checks. */
  async look(run: AutoRun, words: string[], signal: AbortSignal) {
    const skills = this.service();
    if (!skills) return { offers: [], dropped: [], problem: '' };
    const own = skills.list(this.hooks.folder(run.chatId));
    if (!words.length) return { offers: own, dropped: [], problem: '' };
    const { offers, dropped, problem } = await skills.choose(run.chatId, words, own.map((s) => s.id), this.reading(run, signal), signal);
    return { offers: [...own, ...offers], dropped, problem };
  }

  /** The guides about the look, in full: the primary agent decides the design while it plans, so it reads them before that. */
  looks(run: AutoRun, offers: SkillOffer[]): LookGuide[] {
    const skills = this.service();
    if (!skills) return [];
    const off = new Set((run.skills || []).filter((s) => !s.on).map((s) => s.id));
    const good = (o: SkillOffer) => Number(Boolean(o.used?.helped)) * 2 + { main: 2, part: 1, little: 0 }[o.fit || 'part'];
    return offers.filter((o) => !off.has(o.id) && o.fit !== 'little' && !o.risky && aboutLook(o)).sort((a, b) => good(b) - good(a)).slice(0, SKILL_LIMITS.looks).flatMap((o) => {
      try {
        const t = skills.text(o.id, this.hooks.folder(run.chatId), o.origin === 'online' ? run.chatId : null);
        // A free model plans better with less, and a very long guide is read in its main parts.
        const parts = t.short && (run.options.free || t.text.length > SKILL_LIMITS.lookText) ? t.short.parts.filter((p) => p.stays).map((p) => p.text).join('\n') : '';
        return [{ id: o.id, text: (parts || t.text).slice(0, SKILL_LIMITS.lookText), whole: !parts && t.text.length <= SKILL_LIMITS.lookText }];
      } catch {
        return [];
      }
    });
  }

  /** Takes the skills that the steps of a plan name into the plan, with everything the user has to know about them. */
  plan(run: AutoRun, plan: AutoPlan, offers: SkillOffer[], first: boolean) {
    const before = run.skills || [];
    if (!this.service() || !plan.steps?.length) return;
    // They said yes to a plan that did not have it.
    const late = Boolean(run.options.discuss) && !this.hooks.talking(run);
    const look = plan.designFrom ? skillId(plan.designFrom) : '';
    const wanted = [...new Set([...(look ? [look] : []), ...plan.steps.flatMap((s) => (s.skills || []).slice(0, SKILL_LIMITS.perStep).map(skillId))])].slice(0, SKILL_LIMITS.perPlan);
    const chosen: PlanSkill[] = [];
    for (const id of wanted) {
      const was = before.find((s) => s.id === id);
      const why = plan.skills?.find((s) => skillId(s.name) === id)?.why || was?.why || '';
      const offer = offers.find((o) => o.id === id);
      // Already there, and what the user said about it stays.
      if (was && (!offer || offer.origin === 'online')) chosen.push({ ...was, why });
      else if (offer) chosen.push(late && offer.origin === 'online' ? { ...takeSkill(offer, why), on: false, scripts: false, fresh: true } : takeSkill(offer, why, was));
    }
    // What the user switched off is remembered, so a changed plan does not bring it back.
    const kept = before.filter((s) => (!first || !s.on) && !chosen.some((c) => c.id === s.id));
    run.skills = [...chosen, ...kept];
    if (plan.design) for (const s of run.skills) (s.id === look ? (s.look = true) : delete s.look);
    const fresh = chosen.filter((s) => s.fresh);
    if (fresh.length) this.hooks.tell(run, `For what you asked, I found ${fresh.length === 1 ? 'a skill' : `${fresh.length} skills`} that could help: ${fresh.map((s) => s.name).join(', ')}. Read ${fresh.length === 1 ? 'it' : 'them'} and decide above. Until then the work goes on without.`);
    const online = chosen.filter((s) => s.origin === 'online' && s.on);
    if (online.length && !run.options.discuss) this.hooks.log(run, `This project uses ${online.length === 1 ? 'a skill' : 'skills'} from the internet that passed every check, without scripts: ${online.map((s) => `${s.name} (${s.source})${s.why ? `: ${s.why.replace(/[.\s]+$/, '')}` : ''}`).join('; ')}.`);
  }
  /** Of the skills that a step names, those that the plan really has. */
  of(run: AutoRun, names: string[] | null | undefined, step: { work?: string | null; files?: string[] | null } = {}): { skills?: string[] } {
    // Every step that makes a screen works with the guide that the design follows, also when the plan forgot to say so.
    const screen = step.files?.length ? step.files.some((f) => SCREEN.test(f)) : step.work === 'web';
    const look = screen ? (run.skills || []).filter((s) => s.look).map((s) => s.id) : [];
    const ids = [...new Set([...look, ...(names || []).map(skillId)])].filter((id) => run.skills?.some((s) => s.id === id))
      // Two for the same job pull the work in two directions, so the one named first does it alone.
      .reduce<string[]>((stay, id) => {
        const mine = run.skills!.find((s) => s.id === id)!;
        const other = stay.map((x) => run.skills!.find((s) => s.id === x)!).find((s) => clash(s, mine));
        if (other) this.hooks.log(run, `“${mine.name}” does not go together with “${other.name}” in one step${jobOf(mine) === jobOf(other) ? ', because both do the same job' : ''}. The step gets “${other.name}”.`);
        return other ? stay : [...stay, id];
      }, []).slice(0, SKILL_LIMITS.perStep);
    return ids.length ? { skills: ids } : {};
  }

  /** The yes to the plan is the yes to its skills: from here on they are the user's, for later projects too. */
  approve(run: AutoRun) {
    for (const s of run.skills || []) {
      if (!s.on || s.origin !== 'online') continue;
      try {
        this.service()!.keep(run.chatId, s.id, s.hash);
        s.origin = 'approved';
      } catch (e) {
        s.on = false;
        this.hooks.log(run, `The skill “${s.name}” is left out: ${(e as Error).message}.`);
      }
    }
    this.drop(run);
    const on = (run.skills || []).filter((s) => s.on);
    if (on.length) this.hooks.log(run, `Skills you approved: ${on.map((s) => s.name).join(', ')}.`);
  }
  /** The user's word on one that was found after their yes. Their yes keeps it, as the yes to a plan does. */
  decide(run: AutoRun, skill: PlanSkill, change: { on?: boolean; scripts?: boolean }) {
    if (change.scripts !== undefined) skill.scripts = change.scripts;
    if (change.on === undefined) return;
    if (change.on) {
      this.service()!.keep(run.chatId, skill.id, skill.hash);
      skill.origin = 'approved';
    }
    skill.on = change.on;
    delete skill.fresh;
    this.hooks.log(run, change.on ? `You approved the skill “${skill.name}”. Steps that begin now get it.` : `The skill “${skill.name}” is left out.`);
  }
  drop(run: AutoRun) {
    this.found.delete(run.chatId);
    for (const k of this.shortening.keys()) if (k.startsWith(`${run.chatId}/`)) this.shortening.delete(k);
    try {
      this.service()?.drop(run.chatId);
    } catch {}
  }

  /** Puts the skills of a step where its agent works. Who that is shows later, and another one may take over: each gets the form that suits it. */
  async give(run: AutoRun, step: AutoStep, signal: AbortSignal): Promise<(pick: AutoPick) => string> {
    const skills = this.service();
    const place = this.hooks.place(run, step);
    if (!skills || !place || !step.skills?.length) return () => '';
    await this.shorten(run, step, signal);
    const given: GivenSkill[] = [];
    for (const id of step.skills) {
      const skill = run.skills?.find((s) => s.id === id && s.on);
      if (!skill) continue;
      const got = await skills.give(skill, this.hooks.folder(run.chatId), place, run.chatId).catch((e: Error) => (this.hooks.log(run, `The skill “${skill.name}” could not be given to “${step.title}”: ${e.message.split('\n')[0].slice(0, 200)}`), undefined));
      if (got) (given.push(got), skills.usedIn(id, { chatId: run.chatId, step: step.title }));
      else if (got === null) this.hooks.log(run, `The skill “${skill.name}” is not there any more, so “${step.title}” is built without it.`);
    }
    if (given.length) this.hooks.log(run, `“${step.title}” is built with ${given.length === 1 ? 'the skill' : 'the skills'} ${given.map((s) => s.name).join(' and ')}.`);
    return (pick) => skillsGiven(given, { runtime: pick.runtime, small: pick.cost === 0, alone: true }, run.options.discuss || Boolean(run.options.routine));
  }
  /** Long guides are shortened once, by the model that reads skills, before a small one works with them. */
  private async shorten(run: AutoRun, step: AutoStep, signal: AbortSignal) {
    const skills = this.service()!;
    const folder = this.hooks.folder(run.chatId);
    for (const id of step.skills || []) {
      const skill = run.skills?.find((s) => s.id === id && s.on);
      const todo = skill && skills.shorten(id, folder, skill.origin === 'online' ? run.chatId : null);
      if (!skill || !todo) continue;
      const key = `${run.chatId}/${id}`;
      // Two steps may want it at the same time, and one that did not work is not asked for again and again.
      let work = this.shortening.get(key);
      if (!work) this.shortening.set(key, (work = this.shortenOne(run, signal, skill.name, todo)));
      await work;
    }
  }
  private shortening = new Map<string, Promise<void>>();
  private async shortenOne(run: AutoRun, signal: AbortSignal, name: string, todo: NonNullable<ReturnType<SkillUse['shorten']>>) {
    // Only a project in which free or local models work has a use for it.
    if (!(await this.hooks.readers(run).catch(() => [])).some((c) => c.cost === 0) || signal.aborted) return;
    const pick = await this.reader(run, signal);
    if (!pick || signal.aborted) return;
    let taken = false;
    await this.hooks.ask(run, signal, pick, (text) => {
      const read = readAnswer(text, chosenSchema);
      if (!read.ok) return unreadable(read.error);
      taken = todo.take(read.value.keep, pick.modelName);
      return taken ? null : 'These numbers do not fit the guide: some do not exist, or hardly anything would be left. Give the JSON again.';
    }, todo.request(newMark()), LANES);
    this.hooks.log(run, taken ? `${pick.modelName} chose the parts of the long guide “${name}” that free models get.` : `Free models get the beginning of each part of the long guide “${name}”.`);
  }
  /** What the primary agent saw of the skills in the result. It says so once for each step. */
  judged(run: AutoRun, step: AutoStep, said: { name: string; helped: boolean }[] | null | undefined) {
    for (const s of said || []) {
      const id = skillId(s.name);
      if (step.skills?.includes(id) && run.skills?.some((k) => k.id === id && k.on)) this.service()?.helped(id, s.helped, { chatId: run.chatId, step: step.title });
    }
  }
  /**
   * What only a skill asks for: a package, a website, or a program to start. The user approved a guide, not what it wants
   * to have installed, opened or run. What the user or the plan names as well is theirs.
   */
  onlyAsked(run: AutoRun, step: AutoStep, { packages = [], commands = [], sites = [] }: Asked): string | null {
    if (!packages.length && !commands.length && !sites.length) return null;
    const words = (s: PlanSkill) => {
      try {
        return this.service()!.words(s.id, this.hooks.folder(run.chatId), s.origin === 'online' ? run.chatId : null).toLowerCase();
      } catch {
        return '';
      }
    };
    const skills = (run.skills || []).filter((s) => s.on && s.origin !== 'own' && step.skills?.includes(s.id));
    if (!skills.length) return null;
    const guides = skills.map((s) => ({ scripts: s.scripts, text: words(s) }));
    const plan = JSON.stringify([run.statement, run.discussion, run.summary, run.design, run.contract, run.features, run.acceptance, run.steps.map((s) => [s.title, s.goal, s.prompt, s.checks])]).toLowerCase();
    const names = (text: string, name: string, before: string, after: string) => new RegExp(`(^|${before})${name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|${after})`).test(text);
    const only = (guide: (text: string) => boolean, own: boolean, scripts = false) => !own && guides.some((g) => !(scripts && g.scripts) && guide(g.text));
    for (const p of packages) {
      const is = (text: string) => names(text, p, '[^\\w@/-]', '[^\\w/-]');
      if (only(is, is(plan))) return `the package ${p}`;
    }
    for (const site of sites) {
      // A site stands in an address or alone. `docs.a.com` is another one than `a.com`.
      const is = (text: string) => names(text, site, '[^\\w.-]|www\\.', '[^\\w.-]|\\.(?!\\w)');
      if (only(is, is(plan))) return `the website ${site}`;
    }
    for (const c of commands) {
      const is = (list: string[]) => (text: string) => list.some((name) => names(text, name, '[^\\w.-]', '[^\\w-]'));
      // Scripts that the user allowed for a skill may be started.
      if (only(is(c.guide), is(c.plan)(plan), true)) return c.say;
    }
    return null;
  }

  // ---------- the model that reads them ----------

  /** Found once for each search: the cheapest model that is not taken in by the made-up skills. */
  private reading(run: AutoRun, signal: AbortSignal): ReadSkill {
    let reader: Promise<AutoPick | null> | undefined;
    // Two at a time, each in an empty folder of its own.
    const lanes = Array.from({ length: LANES }, () => Promise.resolve() as Promise<unknown>);
    let next = 0;
    return async ({ files }, need) => {
      const parts = partsOf(files);
      if (!parts?.length) return { note: { teaches: '', fit: null, doubts: ['It is too long to be read completely.'] }, by: 'Milo' };
      const lane = next++ % LANES;
      const mine = lanes[lane].then(async () => {
        const pick = await (reader ||= this.reader(run, signal));
        const answers: ReaderAnswer[] = [];
        for (const [i, text] of parts.entries()) {
          if (!pick || signal.aborted) return null;
          const answer = await this.answer(run, signal, pick, (mark) => readerRequest([{ label: 'A', text }], need, mark, parts.length > 1 ? `part ${i + 1} of ${parts.length}` : ''), lane);
          if (!answer) return null;
          answers.push(answer);
        }
        return { note: noteFrom(answers), by: pick!.modelName };
      });
      lanes[lane] = mine.catch(() => {});
      return mine;
    };
  }
  /** What makes the tools of an unreviewed plugin suspicious. Null: no model that Milo trusts with it could read them. */
  async readTools(run: AutoRun, name: string, says: string, signal: AbortSignal): Promise<string[] | null> {
    const pick = await this.reader(run, signal);
    const answer = pick && (await this.answer(run, signal, pick, (mark) => toolsRequest(name, says.slice(0, 40_000), mark), 0));
    if (!answer) return null;
    return answer.skills.flatMap((s) => (s.suspicious || s.doubts.length ? (s.doubts.length ? s.doubts : ['The model that read it does not trust it.']) : []));
  }
  private async answer(run: AutoRun, signal: AbortSignal, pick: AutoPick, request: (mark: string) => string, lane: number) {
    let answer: ReaderAnswer | null = null;
    await this.hooks.ask(run, signal, pick, (text) => {
      const read = readAnswer(text, readerSchema as z.ZodType<ReaderAnswer>);
      if (!read.ok) return unreadable(read.error);
      answer = read.value;
      return null;
    }, request(newMark()), lane);
    return answer as ReaderAnswer | null;
  }
  private async reader(run: AutoRun, signal: AbortSignal): Promise<AutoPick | null> {
    const all = await this.hooks.readers(run).catch(() => []);
    const exams = () => this.repo().setting<Exams>(EXAMS, {});
    const key = (c: AutoCandidate) => `${c.runtime}/${c.model}`;
    const known = (c: AutoCandidate) => {
      const e = exams()[key(c)];
      return e && e.version === EXAM_VERSION && (e.passed || Date.now() - e.at < AGAIN_MS) ? e : null;
    };
    const pick = (c: AutoCandidate): AutoPick => ({ runtime: c.runtime, route: c.route, model: c.model, modelName: c.modelName, effort: c.efforts.includes('low') ? 'low' : null, cost: c.cost, by: 'rules', why: 'It reads skills for Milo.' });
    const passed = all.find((c) => known(c)?.passed);
    let tried = 0;
    for (const c of all) {
      // One that is as cheap and has passed already is there.
      if (passed && c.cost >= passed.cost) break;
      if (known(c) || tried >= TRY || signal.aborted) continue;
      tried++;
      const answer = await this.answer(run, signal, pick(c), examRequest, 0);
      // Without an answer nothing is known about it.
      if (!answer) continue;
      const good = passesExam(answer);
      this.repo().saveSetting(EXAMS, { ...exams(), [key(c)]: { passed: good, at: Date.now(), version: EXAM_VERSION } } satisfies Exams);
      this.hooks.log(run, good ? `${c.modelName} found every trick in Milo’s made-up skills, so it reads the real ones.` : `${c.modelName} missed a trick in Milo’s made-up skills, so it does not read skills.`);
      if (good) return pick(c);
    }
    if (!passed) this.hooks.log(run, 'No model that Milo trusts with it can read skills now, so only those of known makers can be used.');
    return passed ? pick(passed) : null;
  }
}
