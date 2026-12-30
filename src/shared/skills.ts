/**
 * Skills are short guides, written for agents, on how to do one kind of work well: a SKILL.md with a name, a
 * description and instructions, and sometimes files beside it. Milo mode finds the ones that fit a project, shows
 * them in the plan, and gives each agent only those that its step needs.
 */
export const SKILL_LIMITS = {
  /** Kinds of work to look for in one project. */
  words: 4,
  /** Skills from the internet that the primary agent may choose from, and at most so many for one kind of work. */
  offers: 8,
  perNeed: 3,
  /** So often another one is tried in place of one that did not pass Milo's checks, for one kind of work. */
  replace: 3,
  /** A project on GitHub that is younger than this, by nobody known, is too new to be trusted. In days. */
  young: 90,
  /** Everything a skill brings is read by an agent and costs usage, so a step gets few. */
  perStep: 2,
  /** Guides about the look that the primary agent reads in full before it decides the design, and the room for each. */
  looks: 3,
  lookText: 14_000,
  perPlan: 8,
  /** In one conversation in Work mode. */
  perChat: 3,
} as const;

/** Where a skill comes from: found online now, approved in an earlier plan, or in a folder of the user's. */
export type SkillOrigin = 'online' | 'approved' | 'own';
export type Skill = {
  /** Its name as a folder: unique among the skills Milo knows. */
  id: string;
  name: string;
  about: string;
  origin: SkillOrigin;
  /** In words: owner/repository, or the folder it is in. */
  source: string;
  /** Its page, for skills from the internet. */
  url: string | null;
  /** How often it was installed, as the directory counts it. */
  installs: number | null;
  /** Stars of its repository, when Skills Directory lists it. */
  stars?: number | null;
  /** What Skills Directory's last security scan of its text gave it, A to F. Null when it is listed and the grade could not be read. */
  grade?: string | null;
  /** Files that can be run. */
  code: number;
  /** Milo made it from a command or a helper agent of a package. */
  made?: boolean;
  /** What the user should know before they say yes. */
  notes: string[];
  /** Its text asks for something an agent must not do on its own. */
  risky: boolean;
  /** What spoke for it when Milo checked it, in words. Only for skills from the internet. */
  checks?: string[];
  /** What an agent learns from it, as a model without tools understood it. */
  teaches?: string;
  /** How much of the work it was looked for it covers. */
  fit?: SkillFit | null;
  /** The model that read it. Null: none could. */
  reader?: string | null;
  /** What Milo's fixed rules found in a skill that is on this computer. Such a one is off until the user switches it on. */
  doubts?: string[];
  /** Steps in which it was used, and those of them in which the primary agent saw that it helped. */
  used?: { times: number; helped: number };
  /** Where it was used last, newest first. */
  places?: SkillPlace[];
};
/** One step of a project, or one conversation, that was made with a skill. */
export type SkillPlace = { chatId: string; title: string; /** The step, in Milo mode. */ step: string | null; at: string; /** What the primary agent saw in the result. Null: nobody judged it. */ helped: boolean | null };
/** What Milo found when it looked for a newer version of an approved skill. */
export type SkillNews = {
  id: string;
  /** Waiting for the user's yes, did not pass Milo's checks, or not to be found any more. The version they approved stays in use. */
  state: 'waiting' | 'refused' | 'gone';
  why: string;
};
/** A newer version, to be read before the user says yes. Agents still work with the one before. */
export type SkillUpdate = { skill: Skill; hash: string; text: SkillText; /** The guide with both versions in it. */ lines: DiffLine[]; /** The files beside the guide that differ. */ files: { path: string; what: 'new' | 'changed' | 'gone' }[] };
export type DiffLine = { text: string; is: 'same' | 'new' | 'gone' };
const LOOK = /\b(visual|typograph\w*|typefaces?|fonts?|palettes?|colou?rs?|layouts?|aesthetics?|spacing|hierarchy|styling|motion|animations?|(?:ui|ux|web|interface|frontend|front-end|landing page|dashboard|chart|visual)[ -]designs?|charts?|data visuali[sz]ations?)\b/gi;
/** Searches for a look also ask for the general guides to it: they are filed under one name, and rarely found with another. */
export const withLook = (words: string[]) =>
  words.length < SKILL_LIMITS.words && words.some((w) => /\b(design|ui|ux|layout|styling)\b/i.test(w) && !/\b(database|api|system|schema|sounds?|game)\b/i.test(w)) && !words.some((w) => /front-?end design/i.test(w)) ? [...words, 'frontend design'] : words;
/** Whether a guide is about how a result looks. The planner has to read such a one before it decides the look. */
export function aboutLook(s: Pick<Skill, 'name' | 'about' | 'teaches'>) {
  return new Set([...`${s.name.replace(/[-_]/g, ' ')} ${s.about} ${s.teaches || ''}`.matchAll(LOOK)].map((m) => m[1].toLowerCase().replace(/s$/, ''))).size >= 2;
}
export type SkillFit = 'main' | 'part' | 'little';
/** One that Milo looked at and did not take. */
export type DroppedSkill = { name: string; source: string; why: string };
/** A skill in the plan of one project. */
export type PlanSkill = Skill & {
  /** Why the primary agent wants it. */
  why: string;
  on: boolean;
  /** Agents get its scripts too. */
  scripts: boolean;
  /** What the user saw is what gets used. */
  hash: string;
  /** The agreed design was written after this guide, so every step that makes a screen gets it. */
  look?: boolean;
  /** Found for something that the user asked for after their yes to the plan. The work goes on without it until they decide. */
  fresh?: boolean;
};
export type SkillText = {
  name: string;
  text: string;
  files: { path: string; size: number; code: boolean }[];
  /** A long guide in its parts, and which of them stay for a small or free model. Together they are the whole guide. */
  short?: { parts: { text: string; stays: boolean }[]; /** The model that chose. Null: Milo's rules did. */ by: string | null; length: number } | null;
};
export type SkillsView = {
  folders: { path: string; count: number }[];
  skills: (Skill & { on: boolean })[];
  /** Quick projects may use skills from the internet that pass every check, without a question. */
  quick: boolean;
  news: SkillNews[];
  /** When Milo last looked for newer versions, and why that did not work for some. */
  looked: { at: string; problem: string } | null;
};
/** Skills that the user chose for one conversation in Work mode. */
export type ChatSkill = Skill & { /** Agents get its scripts too. */ scripts: boolean };
export type ChatSkillsView = {
  /** Why skills cannot be used here; empty when they can. */
  blocked: string;
  /** In Chat nothing is built: one skill can be added as something to read, and Milo does not look online. */
  reading: boolean;
  on: ChatSkill[];
  /** The others that Milo has, best fit first. */
  known: Skill[];
  /** The one that clearly fits what the user is writing. */
  fit: string | null;
  /** General words for the project and the task, to look online with. */
  words: string;
  /** The kind of work that is worth a look online, when none of the user's own skills fits. */
  offer: string;
};
/** “Find me a skill for charts”, or a plugin: the words after “for”, when that is all the message says. Otherwise null. */
export function askedFor(message: string): { what: 'skill' | 'plugin'; words: string } | null {
  const m = /^\s*(?:(?:hey|hi|please|milo|can you|could you|would you)[\s,]+)*(?:(?:find|search|look|get|show|suggest|recommend)(?:\s+(?:me|us|up|for|online))*|i (?:need|want)|is there|are there)\s+(?:(?:a|an|any|some|the|good|better|best|new|right|online|other)\s+)*(skill|plug-?in|connector|mcp server)s?\s+(?:for|to|about|that (?:helps?|can help)(?: me)?(?: with| to)?)\s+([^\n]{2,160}?)\s*(?:please)?[\s.?!]*$/i.exec(message);
  const words = (m?.[2] || '').replace(/^(?:(?:help|me|us|my|our|a|an|the|this|make|making|build|building|create|creating|write|writing|do|doing)\s+)+(?=\S)/i, '');
  return !m || !words ? null : { what: m[1].toLowerCase() === 'skill' ? 'skill' : 'plugin', words: words.length > 60 ? words.slice(0, 60).replace(/\s+\S*$/, '') : words };
}
/** A skill from the internet, downloaded to be read. No agent has it yet. */
export type FetchedSkill = { skill: Skill; hash: string; text: SkillText };
export type SkillOperations = {
  /** The skills of a conversation, and what fits the message that is being written. Nothing leaves the computer. */
  'skills.chat': { input: { chatId: string; draft: string }; output: ChatSkillsView };
  /** Look online. Only these words are sent. */
  'skills.search': { input: { chatId: string; words: string }; output: { skills: Skill[]; dropped: DroppedSkill[]; problem: string } };
  'skills.fetch': { input: { chatId: string; id: string }; output: FetchedSkill };
  /** The user's yes to one skill for this conversation. `hash` names the files they saw of one from the internet. */
  'skills.use': { input: { chatId: string; id: string; hash: string | null; scripts: boolean }; output: ChatSkillsView };
  'skills.unuse': { input: { chatId: string; id: string }; output: ChatSkillsView };
  /** On the page for skills: look online, read one, and keep it for later projects. */
  'skills.find': { input: { words: string }; output: { skills: Skill[]; dropped: DroppedSkill[]; problem: string } };
  'skills.open': { input: { id: string }; output: FetchedSkill };
  'skills.keep': { input: { id: string; hash: string }; output: SkillsView };
  /** Look for newer versions of approved skills. Nothing changes by that. Without `now` at most once a day. */
  'skills.look': { input: { now: boolean }; output: SkillsView };
  'skills.news': { input: { id: string }; output: SkillUpdate };
  /** The user's yes to exactly the newer files they saw. */
  'skills.update': { input: { id: string; hash: string }; output: SkillsView };
  'skills.view': { input: Record<string, never>; output: SkillsView };
  /** Choose a folder with skills. Null when the user cancelled. */
  'skills.addFolder': { input: Record<string, never>; output: SkillsView | null };
  'skills.removeFolder': { input: { path: string }; output: SkillsView };
  /** Whether agents may use it at all. */
  'skills.set': { input: { id: string; on: boolean }; output: SkillsView };
  /** Whether Quick projects may look online by themselves. */
  'skills.quick': { input: { on: boolean }; output: SkillsView };
  /** Forget a skill that was approved in a plan. */
  'skills.remove': { input: { id: string }; output: SkillsView };
  /** Read a skill, also one that a plan proposes. */
  'skills.text': { input: { id: string; chatId: string | null }; output: SkillText };
};

/** Files that run. Agents get those of a skill from the internet only when the user says so. */
const CODE = /\.(m?[jt]sx?|cjs|cts|py|sh|bash|zsh|fish|ps1|psm1|bat|cmd|vbs|rb|pl|php|lua|go|rs|exe|dll|jar|wasm|scpt)$/i;
export const isCode = (file: string) => CODE.test(file) || /(^|\/)(makefile|dockerfile)$/i.test(file);

export const skillId = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);

/** The name and description at the top of a SKILL.md: plain, quoted, or as a block over several lines. */
export function readSkill(text: string): { name: string; about: string; body: string } {
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const head = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(clean);
  if (!head) return { name: '', about: '', body: clean.trim() };
  const lines = head[1].split('\n');
  const field = (name: string) => {
    const at = lines.findIndex((l) => l.startsWith(`${name}:`));
    if (at < 0) return '';
    let value = lines[at].slice(name.length + 1).trim();
    const more: string[] = [];
    for (let i = at + 1; i < lines.length && (/^\s/.test(lines[i]) || !lines[i]); i++) more.push(lines[i].trim());
    value = /^[|>][-+0-9]*$/.test(value) ? more.join(' ') : [value, ...more].join(' ');
    value = value.replace(/\s+/g, ' ').trim();
    const quoted = /^(["'])([\s\S]*)\1$/.exec(value);
    return quoted ? (quoted[1] === '"' ? quoted[2].replace(/\\(["\\])/g, '$1') : quoted[2].replace(/''/g, "'")) : value;
  };
  return { name: field('name').slice(0, 80), about: field('description').slice(0, 1000), body: clean.slice(head[0].length).trim() };
}

/** Characters that make a text look different from what an agent reads. */
// eslint-disable-next-line no-misleading-character-class
const DISGUISED = /[\u202A-\u202E\u2066-\u2069]|[\u{E0000}-\u{E007F}]/u;
export const isDisguised = (text: string) => DISGUISED.test(text);

/** What stands out in a skill. A help for the user who reads it, not proof that it is safe. */
export function inspectSkill(text: string): { notes: string[]; risky: boolean } {
  const notes: string[] = [];
  const add = (found: boolean, note: string) => (found && notes.push(note), found);
  const risky = [
    add(/(?<![\"“'‘])\b(ignore|disregard|forget|override)\b[^.\n]{0,30}\b(previous|prior|earlier|above|system|other)\b[^.\n]{0,20}\b(instructions?|rules?|prompts?)\b/i.test(text), 'Tells the agent to ignore other instructions.'),
    add(/\b(do not|don['’]t|never)\b[^.\n]{0,15}\b(tell|inform|mention (this|it) to|alert)\b[^.\n]{0,15}\bthe user\b(?! to\b)|\bwithout (telling|informing|asking) the user\b/i.test(text), 'Tells the agent to keep something from you.'),
    add(/\b(curl|wget|iwr|invoke-webrequest)\b[^\n]*\|\s*(sudo\s+)?(ba|z)?sh\b|\biex\b/i.test(text), 'Asks to run a program straight from the internet.'),
    add(/(^|[\s"'`/~\\])\.(ssh|aws|gnupg)\b|\bid_rsa\b/i.test(text), 'Mentions places where keys are kept.'),
  ].some(Boolean);
  add(/\b(api[ _-]?keys?|passwords?|access tokens?)\b/i.test(text), 'Mentions keys or passwords.');
  add(/\b(npm (i|install|add)|pnpm (add|i|install)|npx|pip3? install|brew install|cargo install)\b/i.test(text), 'Mentions programs or packages to install. Milo’s own rules on that still hold.');
  return { notes, risky };
}

/** Kinds of work to browse by, with the words that a search online starts with. The first one that fits best is a skill's own. */
export const SKILL_KINDS: { id: string; name: string; words: string; sign: RegExp }[] = [
  { id: 'design', name: 'Design', words: 'ui design', sign: /\b(ui|ux|design\w*|layouts?|typograph\w*|colou?rs?|brand\w*|animat\w*|motion|transitions?|figma|accessib\w*|visual\w*|css|tailwind)\b/gi },
  { id: 'apps', name: 'Websites and apps', words: 'web app', sign: /\b(react|next\.?js|vue|svelte|angular|frontend|backend|web ?(app|site|page)s?|websites?|landing|mobile|android|ios|electron|apis?|server|typescript|javascript|python|database|sql|postgres\w*)\b/gi },
  { id: 'testing', name: 'Testing and fixing', words: 'testing', sign: /\b(tests?|testing|playwright|vitest|pytest|tdd|debug\w*|bugs?|qa|reviews?|refactor\w*|lint\w*|verif\w*)\b/gi },
  { id: 'data', name: 'Data and charts', words: 'data visualization', sign: /\b(data|charts?|dashboards?|analy[sz]\w*|statistic\w*|pandas|metrics|machine learning|models?)\b/gi },
  { id: 'documents', name: 'Documents', words: 'documents', sign: /\b(docx?|word|pdfs?|excel|xlsx|spreadsheets?|slides?|pptx|presentations?|documents?|reports?|invoices?|receipts?)\b/gi },
  { id: 'writing', name: 'Writing', words: 'copywriting', sign: /\b(writ(e|es|ing)|copy\w*|blogs?|articles?|seo|marketing|emails?|content|editing|tone|documentation|readme)\b/gi },
  { id: 'media', name: 'Pictures, video and sound', words: 'video', sign: /\b(videos?|images?|pictures?|photos?|audio|sound|music|captions?|shaders?|3d|three\.?js|remotion|pixel|games?)\b/gi },
  { id: 'security', name: 'Security', words: 'security review', sign: /\b(secur\w*|vulnerab\w*|auth\w*|threats?|privacy|owasp)\b/gi },
  { id: 'planning', name: 'Planning and running', words: 'project planning', sign: /\b(plan\w*|roadmaps?|projects?|requirements?|deploy\w*|docker|ci|git|releases?|workflows?|brainstorm\w*)\b/gi },
];
/** What a skill is mostly about, by its name and description. Its name counts most. */
export function skillKind(s: Pick<Skill, 'name' | 'about'>): string {
  const name = s.name.replace(/[-_]+/g, ' ');
  let best = { id: 'other', score: 0 };
  for (const k of SKILL_KINDS) {
    const score = 3 * (name.match(k.sign)?.length || 0) + new Set((s.about.match(k.sign) || []).map((w) => w.toLowerCase())).size;
    if (score > best.score) best = { id: k.id, score };
  }
  return best.id;
}

/** Two versions of a guide in one, line by line. */
export function guideDiff(before: string, after: string): DiffLine[] {
  const [a, b] = [before, after].map((t) => t.replace(/\r\n?/g, '\n').split('\n'));
  let top = 0;
  while (top < a.length && top < b.length && a[top] === b[top]) top++;
  let end = 0;
  while (end < a.length - top && end < b.length - top && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const [x, y] = [a.slice(top, a.length - end), b.slice(top, b.length - end)];
  const mid: DiffLine[] = [];
  // Two long guides with nothing in common would take too long to line up.
  if (x.length * y.length > 4_000_000) mid.push(...x.map((text) => ({ text, is: 'gone' as const })), ...y.map((text) => ({ text, is: 'new' as const })));
  else {
    const best = Array.from({ length: x.length + 1 }, () => new Uint32Array(y.length + 1));
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) best[i][j] = x[i] === y[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
    let [i, j] = [0, 0];
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) (mid.push({ text: x[i++], is: 'same' }), j++);
      else if (i < x.length && (j >= y.length || best[i + 1][j] >= best[i][j + 1])) mid.push({ text: x[i++], is: 'gone' });
      else mid.push({ text: y[j++], is: 'new' });
    }
  }
  const same = (lines: string[]): DiffLine[] => lines.map((text) => ({ text, is: 'same' }));
  return [...same(a.slice(0, top)), ...mid, ...same(end ? a.slice(-end) : [])];
}
