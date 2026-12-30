import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Repository } from './database';
import type { CodingRuntime } from '../shared/antigravity';
import { SKILL_LIMITS, type DroppedSkill, type ChatSkillsView, type FetchedSkill, type Skill } from '../shared/skills';
import { skillsChosen, skillsToRead } from './autoPrompts';
import type { HandoffService } from './handoffService';
import { match, words as wordsOf } from './memoryMatch';
import type { GivenSkill, SkillOffer, SkillService } from './skillService';

type Chosen = { id: string; name: string; scripts: boolean };
type Sent = { place: string; skills: { id: string; name: string }[] };
/** Of a guide that is only to be read, more than this would crowd out the conversation. */
const READ_IN_CHAT = 30_000;
type Remind = ReturnType<HandoffService['remind']>;
/** OpenCode runs the free and local models. The other agents have large ones of their own. */
const told = (given: GivenSkill[], runtime: CodingRuntime, working: boolean) =>
  (working ? skillsChosen(given, { runtime, small: runtime === 'opencode', alone: false }) : skillsToRead(given, runtime === 'opencode'));

/**
 * What a project is made with, and the kinds of work a message can be about. Only words that stand here are suggested
 * for a search, so nothing that the user wrote and no name from their project is sent unless they type it themselves.
 */
const MADE_WITH: [string, RegExp][] = [
  ['nextjs', /"next"\s*:/], ['react native', /"react-native"\s*:/], ['electron', /"electron"\s*:/], ['react', /"react"\s*:/], ['vue', /"(vue|nuxt)"\s*:/], ['svelte', /"svelte"\s*:/], ['angular', /"@angular\/core"\s*:/],
  ['threejs', /"three"\s*:/], ['express', /"express"\s*:/], ['tailwind', /"tailwindcss"\s*:/], ['typescript', /"typescript"\s*:/],
  ['django', /^\s*"?django\b/im], ['fastapi', /^\s*"?fastapi\b/im], ['flask', /^\s*"?flask\b/im], ['pytorch', /^\s*"?torch\b/im], ['pandas', /^\s*"?pandas\b/im],
];
const MADE_OF: [string, string][] = [['Cargo.toml', 'rust'], ['go.mod', 'golang'], ['pubspec.yaml', 'flutter'], ['pyproject.toml', 'python'], ['requirements.txt', 'python']];
/** The first that fits counts: what is to come out of the work stands before what it is about. */
const KINDS: [string, RegExp][] = [
  ['linkedin post', /\blinked ?in\b/i], ['social media', /\b(tweets?|twitter|instagram|social media|threads? posts?|(posts?|thread) (for|on) x)\b/i], ['resume', /\b(resumes?|résumés?|cvs?|cover letters?)\b/i],
  ['email writing', /\b(e-?mails?|newsletters?|cold outreach)\b/i], ['slides', /\b(slides?|slide ?decks?|pitch decks?|pptx?|power ?point|presentations?)\b/i], ['docx', /\b(docx?|word (documents?|files?)|google docs?)\b/i],
  ['pdf', /\bpdfs?\b/i], ['excel', /\b(excel|spreadsheets?|xlsx|csv)\b/i], ['localization', /\b(translat\w+|locali[sz]\w+|i18n|languages? (switch\w*|support))\b/i], ['blog post', /\b(blogs?|articles?)\b/i],
  ['copywriting', /\b(copywriting|slogans?|taglines?|(sales|marketing|ad) (texts?|copy)|ads?)\b/i], ['seo', /\b(seo|search engines?)\b/i],
  ['browser extension', /\b((browser|chrome|firefox|edge) (extensions?|add-?ons?|plugins?))\b/i], ['discord bot', /\bdiscord\b/i], ['telegram bot', /\btelegram\b/i], ['web scraping', /\b(scrap(e|es|er|ers|ing)|crawl\w*)\b/i],
  ['android app', /\b(android|kotlin|jetpack compose)\b/i], ['ios app', /\b(ios|iphones?|ipads?|swift(ui)?)\b/i], ['video', /\b(videos?|clips?|captions?|subtitles?|remotion)\b/i], ['game', /\bgames?\b/i],
  ['diagrams', /\b(diagrams?|flow ?charts?|mermaid|mind ?maps?)\b/i], ['invoice', /\binvoices?\b/i], ['financial model', /\b(financial (models?|plans?)|cash ?flow|business plans?)\b/i],
  ['landing page', /\blanding ?pages?\b/i], ['dashboard', /\bdashboards?\b/i], ['data visualization', /\b(charts?|graphs?|plots?|visuali[sz]\w*)\b/i], ['machine learning', /\b(machine learning|neural net\w*|train\w* (a |the )?models?|classifiers?)\b/i],
  ['data analysis', /\b(analy[sz]\w+ (the |my |this |our )?(data|numbers|results|sales|survey)|data ?sets?|statistics?)\b/i], ['accessibility', /\b(accessib\w+|a11y|screen readers?)\b/i],
  ['animation', /\b(animat\w+|motion|transitions?)\b/i], ['ui design', /\b((look|looks|looking) (\w+ )?(nicer|better|good|modern|cleaner|clean|pretty|prettier|beautiful|plain|boring|ugly|professional)|nicer|prettier|re-?design\w*|re-?styl\w*|design|layouts?|ui|ux|typography|padding|spacing)\b/i],
  ['security review', /\b(secur\w+|vulnerab\w+)\b/i], ['authentication', /\b(auth|authenti\w+|authori[sz]\w+|oauth|log ?in|sign ?in|sign ?up|passwords?)\b/i],
  ['performance', /\b(performance|faster|slow|speed)\b/i], ['code review', /\b(code review|review (the |my |this )?(code|changes?|diff|pull request|pr))\b/i], ['testing', /\b(tests?|testing|playwright|vitest|pytest)\b/i],
  ['debugging', /\b(bugs?|debug\w*|crash\w*|broken)\b/i], ['database', /\b(database|sql\w*|postgres\w*|schema)\b/i], ['api design', /\b(apis?|endpoints?|rest|graphql)\b/i], ['refactoring', /\b(refactor\w*|clean ?up)\b/i],
  ['documentation', /\b(docs|documentation|readme|changelogs?)\b/i], ['deployment', /\b(deploy\w*|docker\w*|ci)\b/i],
  // Said in many messages that are about something else, so last.
  ['ui design', /\b(design\w*|style|look|colou?rs?|fonts?|page|screen|button)s?\b/i],
];
/** Words that stand in every second message are no reason to offer a skill unasked. */
const PLAIN = new Set(['testing', 'debugging', 'performance', 'refactoring', 'documentation', 'api design', 'database', 'deployment', 'code review', 'authentication']);
/** What to offer by itself: a kind of work that has guides worth looking for, named clearly enough. */
export function offerKind(draft: string) {
  const at = KINDS.findIndex(([, sign]) => sign.test(draft));
  return at < 0 || at === KINDS.length - 1 || PLAIN.has(KINDS[at][0]) ? '' : KINDS[at][0];
}
/** One general search, such as "react dashboard". */
export function suggestWords(root: string | null, draft: string) {
  const read = (name: string) => {
    try {
      return root ? readFileSync(path.join(root, name), 'utf8').slice(0, 200_000) : '';
    } catch {
      return '';
    }
  };
  const text = ['package.json', 'pyproject.toml', 'requirements.txt'].map(read).join('\n');
  const made = MADE_WITH.find(([, sign]) => sign.test(text))?.[0] || (root && MADE_OF.find(([file]) => existsSync(path.join(root, file)))?.[1]) || '';
  const kind = KINDS.find(([, sign]) => sign.test(draft))?.[0] || '';
  return [made, kind].filter(Boolean).join(' ');
}

/** Skills in Work mode: the user chooses them for a conversation, and each of its agents gets them once. */
export class ChatSkills {
  private lists = new Map<string, { at: number; skills: SkillOffer[] }>();

  constructor(
    private repo: Repository,
    private deps: {
      skills: SkillService;
      /** The project folder of a conversation in Work mode; otherwise why there is none. In Chat a skill is only something to read. */
      place: (chatId: string, workspaceId?: string) => { root: string } | { blocked: string } | { reading: true };
    },
  ) {}

  private chosen = (chatId: string) => this.repo.setting<Chosen[]>(`chat.skills/${chatId}`, []);
  /** Kept apart from what a plan of Milo mode proposes in the same conversation. */
  private stage = (chatId: string) => `${chatId}-work`;
  private root(chatId: string) {
    const place = this.deps.place(chatId);
    return 'root' in place ? place.root : null;
  }
  /** Reading every skill takes a moment, and this is asked while the user types. */
  private list(root: string | null, fresh = false) {
    const key = root || '';
    const known = this.lists.get(key);
    if (!fresh && known && Date.now() - known.at < 30_000) return known.skills;
    const skills = this.deps.skills.list(root);
    this.lists.clear();
    this.lists.set(key, { at: Date.now(), skills });
    return skills;
  }

  view(chatId: string, draft = '', fresh = false): ChatSkillsView {
    const place = this.deps.place(chatId);
    if ('blocked' in place) return { blocked: place.blocked, reading: false, on: [], known: [], fit: null, words: '', offer: '' };
    const reading = 'reading' in place;
    const all = this.list(reading ? null : place.root, fresh).map(({ parts: _parts, ...s }): Skill => s);
    const chosen = this.chosen(chatId);
    const on = chosen.flatMap((c) => {
      const s = all.find((x) => x.id === c.id);
      return s ? [{ ...s, scripts: c.scripts }] : [];
    });
    const others = all.filter((s) => !chosen.some((c) => c.id === s.id));
    const rated = match(others.map((s) => `${s.name} ${s.about}`), draft);
    const order = others.map((s, i) => ({ s, ...rated[i] })).sort((a, b) => b.score - a.score);
    const asked = wordsOf(draft);
    // Offered by itself only when the message names what the skill is called after, and one more thing about it.
    const fit = !reading && on.length < SKILL_LIMITS.perChat ? order.find((x) => !x.s.risky && x.shared >= 2 && [...wordsOf(x.s.name)].some((w) => asked.has(w))) : undefined;
    return { blocked: '', reading, on, known: order.map((x) => x.s), fit: fit?.s.id ?? null, words: reading ? '' : suggestWords(place.root, draft), offer: reading || fit || on.length ? '' : offerKind(draft) };
  }

  async search(chatId: string, words: string): Promise<{ skills: Skill[]; dropped: DroppedSkill[]; problem: string }> {
    const place = this.deps.place(chatId);
    if ('blocked' in place) throw Error(place.blocked);
    if ('reading' in place) throw Error('Milo looks for skills online in Work mode.');
    // Also those that are switched off: a search must not bring back or replace what the user has.
    const known = [...this.deps.skills.view().skills, ...this.list(place.root)].map((s) => s.id);
    const { offers, dropped, problem } = await this.deps.skills.search([words], known);
    return { skills: offers.map(({ parts: _parts, ...s }) => s), dropped, problem };
  }
  async fetch(chatId: string, id: string): Promise<FetchedSkill> {
    // The same checks as in Milo mode. The user reads it themselves here, so no model of theirs has to.
    const { hash: _hash, ...got } = await this.deps.skills.fetch(this.stage(chatId), id);
    const skill = this.deps.skills.offered(id)!;
    return { skill: { ...skill, ...got }, hash: _hash, text: this.deps.skills.text(id, null, this.stage(chatId)) };
  }

  use(chatId: string, id: string, hash: string | null, scripts: boolean): ChatSkillsView {
    const root = this.root(chatId);
    const before = this.chosen(chatId).filter((c) => c.id !== id);
    if (before.length && 'reading' in this.deps.place(chatId)) throw Error('In Chat, one skill at a time. Take the other one out first.');
    if (before.length >= SKILL_LIMITS.perChat) throw Error(`At most ${SKILL_LIMITS.perChat} skills in one conversation: each of them is read by the agent and uses some of your plan.`);
    if (hash) {
      this.deps.skills.keep(this.stage(chatId), id, hash);
      this.deps.skills.drop(this.stage(chatId));
    }
    const skill = this.list(root, true).find((s) => s.id === id);
    if (!skill) throw Error('This skill is not there any more, or it is switched off on the Skills page.');
    this.repo.saveSetting(`chat.skills/${chatId}`, [...before, { id, name: skill.name, scripts }]);
    return this.view(chatId);
  }
  unuse(chatId: string, id: string): ChatSkillsView {
    this.repo.saveSetting(`chat.skills/${chatId}`, this.chosen(chatId).filter((c) => c.id !== id));
    return this.view(chatId);
  }
  forget(chatId: string) {
    this.repo.saveSetting(`chat.skills/${chatId}`, []);
    this.deps.skills.drop(this.stage(chatId));
  }

  private async give(chosen: Chosen[], root: string | null) {
    // Switched off in Settings means off everywhere.
    const allowed = this.list(root, true).map((s) => s.id);
    const given: GivenSkill[] = [];
    for (const c of chosen) {
      const got = allowed.includes(c.id) ? await (root ? this.deps.skills.give(c, root, root) : Promise.resolve().then(() => this.deps.skills.guide(c.id, READ_IN_CHAT))).catch(() => null) : null;
      if (got) given.push(got);
    }
    return given;
  }
  private sentKey = (chatId: string, runtime: CodingRuntime) => `chat.skillsSent/${chatId}/${runtime}`;

  /** Joins them with what Milo tells the agent anyway: once for each agent, and again after its session was summarised. */
  async remind(chatId: string, workspaceId: string | undefined, runtime: CodingRuntime, other: Remind): Remind {
    const compacted = Boolean(this.repo.setting<string | null>(`chat.compacted/${chatId}/${runtime}`, null));
    const known = await other.catch(() => null);
    const place = this.deps.place(chatId, workspaceId);
    const chosen = this.chosen(chatId);
    const key = this.sentKey(chatId, runtime);
    const sent = this.repo.setting<Sent | null>(key, null);
    if ('blocked' in place || (!chosen.length && !sent?.skills.length)) return known;
    const root = 'reading' in place ? null : place.root;
    const had = sent?.place === (root || '') ? sent.skills : [];
    const left = compacted ? [] : had.filter((s) => chosen.some((c) => c.id === s.id));
    const gone = compacted ? [] : had.filter((s) => !chosen.some((c) => c.id === s.id));
    const given = await this.give(chosen.filter((c) => !left.some((s) => s.id === c.id)), root);
    if (!given.length && !gone.length) return known;
    const text = [
      known?.text,
      given.length ? told(given, runtime, Boolean(root)) : '',
      gone.length ? `[Milo context: the user took ${gone.map((s) => `the skill “${s.name}”`).join(' and ')} out of this conversation. Do not follow ${gone.length === 1 ? 'it' : 'them'} any more.]` : '',
    ].filter(Boolean).join('\n\n');
    return {
      text, files: known?.files || [],
      delivered: () => {
        known?.delivered();
        for (const g of given) this.deps.skills.usedIn(g.id, { chatId, step: null });
        this.repo.saveSetting(key, { place: root || '', skills: [...left, ...given.map((g) => ({ id: g.id, name: g.name }))] } satisfies Sent);
      },
    };
  }
  /** For an agent whose session is gone: the skills it already had. */
  async again(chatId: string, workspaceId: string | undefined, runtime: CodingRuntime) {
    const place = this.deps.place(chatId, workspaceId);
    const sent = this.repo.setting<Sent | null>(this.sentKey(chatId, runtime), null);
    if ('blocked' in place || !sent) return '';
    const given = await this.give(this.chosen(chatId).filter((c) => sent.skills.some((s) => s.id === c.id)), 'reading' in place ? null : place.root);
    return given.length ? told(given, runtime, !('reading' in place)) : '';
  }
}
