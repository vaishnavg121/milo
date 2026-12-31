/**
 * Kinds of work, which free model does each one best, and who may see what a free model is given.
 * The order and the labels were checked against the services' own pages on the date in `freeSources.ts`.
 */
export const WORK = {
  web: { name: 'Web pages and design', about: 'a page, its look and what it does in the browser' },
  backend: { name: 'Logic and databases', about: 'logic, servers, databases, command-line tools and libraries' },
  hard: { name: 'Planning, hard bugs and big changes', about: 'a bug that is hard to find, or a change through many files' },
  review: { name: 'Tests and review', about: 'writing tests or looking for faults in finished work' },
  small: { name: 'Small, clear edits', about: 'a small change that is described exactly' },
  writing: { name: 'Writing', about: 'texts, documents and pages of words' },
  research: { name: 'Research', about: 'finding things out and naming the sources' },
  study: { name: 'Study and explaining', about: 'lessons, exercises and explanations' },
  data: { name: 'Data and spreadsheets', about: 'reading, cleaning, counting and changing data' },
  pictures: { name: 'Reading pictures', about: 'taking facts out of pictures and screenshots' },
  text: { name: 'Titles and summaries', about: 'one short text, such as a title, a summary or a sorted list' },
} as const;
export type WorkKind = keyof typeof WORK;
export const WORK_KINDS = Object.keys(WORK) as [WorkKind, ...WorkKind[]];

/** `here`: never leaves this computer. `private`: the service says that it does not train on it. `shared`: it may, or nobody knows. */
export type Privacy = 'here' | 'private' | 'shared';
/** What counts for every model of the service. */
const PRIVATE_SERVICES = ['zai', 'groq', 'cloudflare-workers-ai'];
/** OpenCode's own service has other terms for each model, so each one is named. One that is new counts as shared. */
const PRIVATE_MODELS = ['opencode/deepseek-v4.1-flash-free', 'opencode/muse-ember-1.1-free', 'opencode/mimo-v2.6-flash-free', 'opencode/hy4-flash-free'];
/** `model` is “service/model”. `local`: Milo saw that it runs on this computer; its name alone proves nothing. */
export const privacyOf = (model: string, local = false): Privacy => (local ? 'here' : PRIVATE_SERVICES.includes(model.split('/')[0]) || PRIVATE_MODELS.includes(model) ? 'private' : 'shared');
/**
 * For the user's own chats, stricter than `private`: only services whose own pages rule out, without an exception, that
 * they train on what they are sent. Read on 2026-12-31: opencode.ai/docs/zen (Privacy), console.groq.com/docs/legal/services-agreement
 * (4.2), developers.cloudflare.com/workers-ai/platform/data-usage. Left out: Z.ai, which keeps the right to use content for
 * its safety mechanisms, and MiMo, whose free time is there “to collect feedback”.
 */
const NEVER_LEARN = ['opencode/deepseek-v4.1-flash-free', 'opencode/hy4-flash-free', 'opencode/muse-ember-1.1-free'];
export const neverLearns = (model: string) => /^(?:groq|cloudflare-workers-ai)\//.test(model) || NEVER_LEARN.includes(model);
/** How much of Milo's own notes may go along. `own`: only those of this project. `none`: not even these. */
export type Reach = 'all' | 'own' | 'none';
export const PRIVACY: Record<Privacy, { name: string; about: string }> = {
  here: { name: 'On your computer', about: 'What it reads never leaves your computer.' },
  private: { name: 'Private', about: 'The service says that it does not train on what you send.' },
  shared: { name: 'May learn from it', about: 'The service may use what you send to improve its models, or does not say. Milo mode uses it only in projects in which you allow it, and Milo keeps its notes about you and your other projects to itself.' },
};

const MODELS = {
  deepseek: 'opencode/deepseek-v4.1-flash-free',
  muse: 'opencode/muse-ember-1.1-free',
  mimo: 'opencode/mimo-v2.6-flash-free',
  hy4: 'opencode/hy4-flash-free',
  glmFlash: 'zai/glm-4.7-flash',
  glmSees: 'zai/glm-4.6v-flash',
  gptOss: 'groq/openai/gpt-oss-120b',
  kimi: 'nvidia/moonshotai/kimi-k3.1-pro',
  glm53Flash: 'nvidia/z-ai/glm-5.3-flash',
  glm53: 'openrouter/z-ai/glm-5.3:free',
  gemini: 'google/gemini-3.8-flash',
  // On this computer: the finer builds and the copies that read more are the same model.
  qwen9: /^(ollama|lmstudio)\/.*qwen-?3\.5[:-]9b/i,
  qwen27: /^(ollama|lmstudio)\/.*qwen-?3\.8[:-]27b/i,
} as const;
type Listed = keyof typeof MODELS;
/** Best first. Models a project may not use are simply not there, and the next one takes the work. */
const ORDER: Record<WorkKind, Listed[]> = {
  web: ['deepseek', 'muse', 'mimo', 'kimi', 'glm53Flash'],
  backend: ['deepseek', 'muse', 'qwen27', 'glm53Flash', 'kimi'],
  hard: ['kimi', 'glm53', 'deepseek', 'muse'],
  review: ['muse', 'deepseek', 'glm53'],
  small: ['hy4', 'mimo', 'glmFlash', 'qwen9'],
  writing: ['deepseek', 'muse', 'glm53', 'gemini'],
  research: ['deepseek', 'muse', 'glmFlash', 'glm53'],
  study: ['deepseek', 'glmFlash', 'qwen9', 'gemini'],
  data: ['deepseek', 'muse', 'glm53Flash'],
  pictures: ['deepseek', 'mimo', 'glmSees', 'qwen9', 'gemini'],
  text: ['gptOss', 'glmFlash', 'hy4'],
};
const nameOf = (model: string) => (Object.keys(MODELS) as Listed[]).find((k) => (typeof MODELS[k] === 'string' ? MODELS[k] === model : MODELS[k].test(model)));
/** What a free model does best, in one line for the user; nothing for a model that Milo does not know. */
export function goodAt(model: string): string {
  const works = WORK_KINDS.map((k) => ({ k, rank: rankOf(model, k) })).filter((w): w is { k: WorkKind; rank: number } => w.rank !== null).sort((a, b) => a.rank - b.rank).slice(0, 2);
  return works.length ? `Good at: ${works.map((w) => WORK[w.k].name.toLowerCase()).join('; ')}.` : '';
}
/** The models of one online service on Milo's list, by the names that the service itself uses. */
export const listedOf = (service: string) => Object.values(MODELS).flatMap((m) => (typeof m === 'string' && m.startsWith(`${service}/`) ? [m.slice(service.length + 1)] : []));
/** On Milo's list at all: tried before other free models. */
export const isListed = (model: string) => Boolean(nameOf(model));
/** Its place in the order for this work, from 0; null when it is not named there. */
export function rankOf(model: string, work: WorkKind): number | null {
  const name = nameOf(model);
  const at = name ? ORDER[work].indexOf(name) : -1;
  return at < 0 ? null : at;
}
/** So little may be sent per minute that only short texts fit. */
export const shortOnly = (model: string) => model.startsWith('groq/');
/** Models that judge texts, look at pictures or only call tools. They do not hold a conversation and do no work. */
const NO_TALK = /\b(safety|guard|embed(ding)?|rerank(er)?|reward|moderation|classifier|ocr|tts|asr|translate|lyria|veo|imagen|image|video|music|tool ?call(ing)?)\b/i;
export const talks = (m: { id: string; name?: string }) => !NO_TALK.test(`${m.id} ${m.name || ''}`.replace(/[-_/:]/g, ' '));
/** So few requests a day that a longer test would use them up. */
export const fewRequests = (model: string) => /^(groq|google|openrouter)\//.test(model);
/** A model on this computer that is too small for hard steps and for planning. */
export const smallHere = (model: string) => !/(?:^|[^\d.])(?:2[4-9]|[3-9]\d|\d{3,})b(?![a-z])/i.test(model);

/** The kind of work of a step that its lead did not name, from its files and words. */
export function guessWork(step: { title: string; goal?: string; difficulty?: string; files?: string[] | null }): WorkKind {
  const files = step.files || [];
  const all = (kind: RegExp) => files.length > 0 && files.every((f) => kind.test(f));
  const some = (kind: RegExp) => files.some((f) => kind.test(f));
  const words = step.title.toLowerCase();
  if (all(/(^|[\\/])tests?[\\/]|[._-](test|spec)\.\w+$|(^|[\\/])test_/i) || /\b(tests?|review)\b/.test(words)) return 'review';
  if (some(/\.(html?|css|scss|jsx|tsx|vue|svelte)$/i)) return 'web';
  if (all(/\.(csv|tsv|xlsx?|json)$/i) || /\b(data|spreadsheet|csv|excel)\b/.test(words)) return 'data';
  if (all(/\.(md|txt|docx?)$/i)) return 'writing';
  if (!files.length && /\b(page|screen|design|layout|style|look)\b/.test(words)) return 'web';
  return step.difficulty === 'easy' ? 'small' : 'backend';
}
