import type { FreeNotices, KeyDate, TermsNews } from './freeNotices';

/** Where models come from that cost nothing: programs on this computer, and online services with a free plan. */
export type LocalSource = 'ollama' | 'lmstudio';
export type OnlineSource = {
  /** OpenCode's id of the service. */
  id: string;
  name: string;
  /** What the free plan allows, and what the service may do with the text. Checked on the date below. */
  limits: string;
  data: string;
  /** Where the user gets a key, and what to press and copy there. */
  url: string;
  steps: string;
  /**
   * `price`: OpenCode's price list marks the free models, so nothing else can be used by mistake.
   * `plan`: the same key costs money on a paid account, so the user has to say that theirs is on the free plan.
   */
  free: 'price' | 'plan';
  /** So many of its models are tried: the free plan counts requests, and each check is one. */
  most: number;
  /** Nothing goes there before the user switches it on. */
  startsOff?: boolean;
  /** OpenCode does not know this service, so Milo describes it to OpenCode while it is on. */
  provider?: object;
  /** Its keys can have an end, so Milo asks for the day when nothing tells it. */
  ends?: string;
};

export const SOURCES_CHECKED = '2026-12-28';
export const ONLINE_SOURCES: readonly OnlineSource[] = [
  { id: 'nvidia', name: 'NVIDIA', limits: 'For trying things out. Limits differ by model.', data: 'NVIDIA may use what you send.', url: 'https://build.nvidia.com/settings/api-keys', steps: 'Make an API key there, with any name, and copy it. It starts with nvapi-.', free: 'price', most: 24, ends: 'NVIDIA shows the day beside the key.' },
  { id: 'zai', name: 'Z.ai', limits: 'Its GLM Flash models are free. Only a few requests run at the same time.', data: 'Z.ai says that it does not train on what you send unless you agree.', url: 'https://z.ai/manage-apikey/apikey-list', steps: 'Make a standard API key, with any name, and copy it. Not one for the Coding Plan, which costs money.', free: 'price', most: 2 },
  { id: 'openrouter', name: 'OpenRouter', limits: '20 requests a minute and 50 a day. An agent uses many requests for one step.', data: 'How your text is used depends on the service that runs each model.', url: 'https://openrouter.ai/settings/keys', steps: '“Sign in” here is easiest: say yes in the browser, and there is nothing to copy. If it asks for a credit limit, choose the smallest. Free models use none of it.', free: 'price', most: 3 },
  { id: 'kilo', name: 'Kilo Gateway', limits: 'Its free models change often and share one limit, reported as about 200 requests an hour.', data: 'Some of its free models keep what you send to improve themselves.', url: 'https://app.kilo.ai/profile', steps: 'Under “Personal access tokens” press “New token”, type any name, press “Create token”, and copy what starts with kilo_pat_.', free: 'price', most: 3, ends: 'You choose it on Kilo’s page, 90 days unless you change it. The old kind of key, “Legacy API key”, lasts 30 days.' },
  { id: 'google', name: 'Google AI Studio', limits: 'Limits differ by model and are shown in AI Studio.', data: 'Google may train on what you send, except in the EEA, the UK and Switzerland.', url: 'https://aistudio.google.com/apikey', steps: 'Press “Create API key” and copy the key. Leave billing off, so that it stays free.', free: 'plan', most: 4 },
  { id: 'groq', name: 'Groq', limits: 'Very fast, but only about 100 requests a day for each model, and 8,000 tokens a minute: enough for small steps only.', data: 'Groq does not train on what you send.', url: 'https://console.groq.com/keys', steps: 'Press “Create API Key”, type any name, and copy the key. It starts with gsk_.', free: 'plan', most: 3, ends: 'Only if you chose a day on Groq’s page.' },
  { id: 'cloudflare-workers-ai', name: 'Cloudflare Workers AI', limits: '10,000 units a day, shared by all its models.', data: 'Cloudflare says that it does not train on what you send.', url: 'https://dash.cloudflare.com/?to=/:account/ai/workers-ai', steps: 'Press “Use REST API”, then “Create a Workers AI API Token” and “Create API Token”. Copy the token and, below it, the account ID, and paste both here.', free: 'plan', most: 3 },
  { id: 'agnes', name: 'Agnes', limits: 'Its Flash models cost nothing for now, with about 20 requests a minute.', data: 'Milo found no clear word on whether it learns from what you send.', url: 'https://platform.agnes-ai.com', steps: 'Open “API Keys” there, make a key and copy it. It starts with sk-, so Milo asks which service it is from.', free: 'price', most: 2, startsOff: true },
  {
    id: 'freeai', name: 'FreeAI', limits: 'No limit of its own. It passes each request to a free model of another service, so the model can change from one answer to the next.', data: 'Some of the services behind it may train on what you send.', url: 'https://www.freeai.com/settings/api', steps: 'Make an API key there and copy it. Milo may ask which service it is from.', free: 'price', most: 1, startsOff: true,
    provider: {
      name: 'FreeAI', env: ['FREEAI_API_KEY'], package: '@opencode/ai/providers/openai-compatible', settings: { baseURL: 'https://www.freeai.com/api/v1' },
      models: { 'auto/coding:free': { modelID: 'auto/coding:free', name: 'FreeAI Auto', cost: { input: 0, output: 0 }, limit: { context: 128_000, output: 16_000 }, capabilities: { tools: true, input: ['text'], output: ['text'] } } },
    },
  },
];
/** What a service allows, in one line. */
export const serviceLimits = (id: string) => ONLINE_SOURCES.find((s) => s.id === id)?.limits || 'The service does not say how much is free.';
/** Services that OpenCode knows only through Milo. It lists them without a key too, but they do not answer then. */
export const DESCRIBED = new Set(ONLINE_SOURCES.filter((s) => s.provider).map((s) => s.id));
/** Which services the user switched on or off, where that differs from how they start. */
export const FREE_ON = 'free.on';
export type FreeOn = Record<string, boolean>;
/** Whether this service may be used at all. Services that are not listed here have no switch. */
export const serviceOn = (id: string, on: FreeOn) => on[id] ?? !ONLINE_SOURCES.find((s) => s.id === id)?.startsOff;
/** What OpenCode is told about services that it does not know by itself. Off means that it never hears of them. */
export function extraProviders(on: FreeOn): Record<string, object> | null {
  const all = ONLINE_SOURCES.filter((s) => s.provider && serviceOn(s.id, on));
  return all.length ? Object.fromEntries(all.map((s) => [s.id, s.provider!])) : null;
}
/** Services whose key the user said is on the free plan. */
export const FREE_PLANS = 'free.plans';
/** Runs on this computer, costs nothing by price, or costs nothing on the key's free plan. */
export type FreeKind = 'here' | 'free' | 'plan';
/** Services where a price of 0 means free. Elsewhere it can also mean "part of a subscription" or "passed on to a paid model". */
const PRICE_HOLDS = ['opencode', 'nvidia', 'zai', 'agnes', 'google', 'groq', 'cloudflare-workers-ai'];
export function freeKind(m: { providerId: string; id: string; inputCost: number | null; outputCost: number | null; connected: boolean | null; local?: boolean }, plans: string[], on: FreeOn = {}): FreeKind | null {
  if (m.local) return 'here';
  if (!serviceOn(m.providerId, on) || (DESCRIBED.has(m.providerId) && m.connected !== true)) return null;
  if (m.inputCost === 0 && m.outputCost === 0 && (PRICE_HOLDS.includes(m.providerId) || /[^a-z]free$/i.test(m.id))) return 'free';
  return m.connected === true && plans.includes(m.providerId) && ONLINE_SOURCES.some((s) => s.id === m.providerId && s.free === 'plan') ? 'plan' : null;
}
/** Local programs that OpenCode finds by itself at their usual address. */
export const LOCAL_SOURCES: Record<LocalSource, { name: string; url: string; origin: string }> = {
  ollama: { name: 'Ollama', url: 'https://ollama.com/download', origin: 'http://127.0.0.1:11434' },
  lmstudio: { name: 'LM Studio', url: 'https://lmstudio.ai/download', origin: 'http://127.0.0.1:1234' },
};
/** An agent's own instructions already fill several thousand tokens. */
export const LEAST_CONTEXT = 16_000;
export const GOOD_CONTEXT = 64_000;
/** Ollama also lists models that run on its paid-for servers, under names like “gpt-oss:120b-cloud”. */
export const runsInCloud = (model: string) => /[:-]cloud$/i.test(model);

export type LocalModel = {
  id: string;
  name: string;
  tools: boolean | null;
  /** How much it reads at once: as it is loaded now, or as it was set up. Null when neither is known. */
  context: number | null;
  /** Milo can set it up to read this much at once. */
  room?: number;
};
/** Models that work well as agents, small to large. Sizes from ollama.com, checked on the date above. `memory` is what they need on the graphics card in GB. */
export const LOCAL_PICKS = [
  { id: 'qwen3.5:4b', name: 'Qwen 3.5 4B', download: 3.4, memory: 6, context: 64_000, good: 'Small steps and questions' },
  { id: 'qwen3.5:9b', name: 'Qwen 3.5 9B', download: 6.6, memory: 8, context: 32_000, good: 'Small steps, with files and commands' },
  { id: 'qwen3.5:9b-q8_0', name: 'Qwen 3.5 9B, finer', download: 10, memory: 14, context: 64_000, good: 'As above, a little more exact' },
  { id: 'qwen3.8:27b', name: 'Qwen 3.8 27B', download: 18, memory: 24, context: 64_000, good: 'Real work on a project' },
  { id: 'qwen3.8:27b-q8_0', name: 'Qwen 3.8 27B, finer', download: 30, memory: 40, context: 64_000, good: 'As above, a little more exact' },
] as const;
/** The largest that fits, and the one below it. Without a known graphics card, the two smallest. */
export function localPicks(memory: number | null) {
  const fits = LOCAL_PICKS.filter((p) => p.memory <= (memory ?? 0));
  return memory === null ? LOCAL_PICKS.slice(0, 2) : fits.slice(-2).reverse();
}
/** A copy of a model that is set up to read more takes no extra space. Its name says how much. */
export const roomName = (id: string, context: number) => `${id.includes(':') ? id : `${id}:latest`}-${Math.round(context / 1000)}k`;
export const roomOf = (id: string) => /^(.+)-\d+k$/.exec(id)?.[1] ?? null;
export type LocalDownload = { model: string; name: string; /** 0 to 1, null while the size is not known yet. */ part: number | null; state: 'loading' | 'done' | 'stopped' | 'failed'; error: string };
export type LocalState = { id: LocalSource; running: boolean; models: LocalModel[]; /** Why it does not answer, where Milo can tell. `off`: it is installed, but is closed or has its server off. `locked`: it wants a token. */ why?: 'off' | 'locked' };
/** When Milo takes a model of this computer out of memory after its last use. */
export const CARD_REST = ['now', 'five', 'keep'] as const;
export type CardRest = (typeof CARD_REST)[number];
/** `loaded`: only what Milo loaded itself. `serves`: Milo turns LM Studio's server on by itself. */
export type CardView = { rest: CardRest; serves: boolean; loaded: { source: LocalSource; name: string; busy: boolean }[] };
export type FreeView = { local: LocalState[]; card: CardView; /** Services whose key the user said is on the free plan. */ plans: string[]; /** Services that are on. */ on: string[]; /** Free models that are gone or cost something now. */ news: FreeNews[]; /** When Milo last looked. */ looked: string | null; /** Memory of the graphics card in GB. */ memory: number | null; download: LocalDownload | null; /** When the keys run out, where that is known. */ keys: KeyDate[]; terms: TermsNews[] };
/** What a service said about a key. `unsure`: it could not be asked, or gave no clear answer. */
export type KeyCheck = 'works' | 'refused' | 'unsure';
/** `refused`: the key was not kept. `account`: Cloudflare also needs the number of the account. */
export type FreeConnected = { state: 'connected' | 'refused' | 'account'; /** The service itself said that the key works. */ sure: boolean; /** What else Milo uses the same key for. */ also?: 'media' | 'pictures' | 'voice'; view: FreeView };
/** A service with free models that are ready to use, as the model picker shows it. */
export type FreeServiceRow = { id: string; name: string; models: number; /** It runs on this computer. */ local: boolean; /** Its limit is used up until then. */ rests: string | null };
export type FreeOperations = {
  /** The services with free models. `now` is false while OpenCode is not connected: then they are the ones of last time. */
  'free.services': { input: Record<string, never>; output: { now: boolean; services: FreeServiceRow[] } };
  'free.view': { input: Record<string, never>; output: FreeView };
  'free.plan': { input: { provider: string; on: boolean }; output: FreeView };
  /** Off: nothing of this service is offered or used as a free model any more. */
  'free.service': { input: { provider: string; on: boolean }; output: FreeView };
  /** Looks now whether the free models still exist and still cost nothing. */
  'free.look': { input: Record<string, never>; output: FreeView };
  /** The user has read what changed. */
  'free.read': { input: Record<string, never>; output: FreeView };
  /** Downloads one of `LOCAL_PICKS` through Ollama, only after the user's click, and sets it up for agents. */
  'free.download': { input: { model: string }; output: FreeView };
  'free.cancel': { input: Record<string, never>; output: FreeView };
  /** Sets an Ollama model up to read enough at once for an agent. */
  'free.room': { input: { model: string }; output: FreeView };
  'free.rest': { input: { rest: CardRest }; output: FreeView };
  /** Takes everything out of memory that Milo loaded and nobody uses now. */
  'free.card': { input: Record<string, never>; output: FreeView };
  /** LM Studio's server: Milo turns it on now and from now on by itself, or leaves it alone. */
  'free.serve': { input: { on: boolean }; output: FreeView };
  /** Asks the service whether it knows the key, then hands it to OpenCode. Milo keeps nothing. */
  'free.connect': { input: { workspaceId: string; service: string; key: string; account?: string }; output: FreeConnected };
  /** OpenRouter's own sign-in in the user's browser. Answers when the user is done there. */
  'free.signIn': { input: { workspaceId: string }; output: FreeConnected };
  'free.signInCancel': { input: Record<string, never>; output: void };
  /** Opens a source's own page for a key or a download, in the user's browser. `terms`: one of the pages with its rules. */
  'free.page': { input: { source: string; terms?: string }; output: void };
  /** Keys that run out, and services that changed their rules. */
  'free.notices': { input: Record<string, never>; output: FreeNotices };
  /** The user has seen what Milo said about this service. */
  'free.later': { input: { service: string }; output: FreeNotices };
  /** The day a key runs out, as the user knows it. Null: never. Nothing: not known. */
  'free.keyEnds': { input: { service: string; day?: string | null }; output: FreeView };
};
/** A free model that Milo knew is gone, or costs something now. */
export type FreeNews = { model: string; name: string; service: string; what: 'gone' | 'paid'; at: string };
/** A service whose free limit is used up for now. */
export type RestingService = { id: string; name: string; until: string; why: string };
