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
};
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
};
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
