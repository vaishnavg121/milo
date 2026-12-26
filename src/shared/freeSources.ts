/** Where models come from that cost nothing: programs on this computer, and online services with a free plan. */
export type LocalSource = 'ollama' | 'lmstudio';
export type OnlineSource = {
  /** OpenCode's id of the service. */
  id: string;
  name: string;
  /** What the free plan allows, and what the service may do with the text. Checked on the date below. */
  limits: string;
  data: string;
  /** Where the user gets a key. */
  url: string;
  /**
   * `price`: OpenCode's price list marks the free models, so nothing else can be used by mistake.
   * `plan`: the same key costs money on a paid account, so the user has to say that theirs is on the free plan.
   */
  free: 'price' | 'plan';
  /** So many of its models are tried: the free plan counts requests, and each check is one. */
  most: number;
};

export const SOURCES_CHECKED = '2026-12-20';
export const ONLINE_SOURCES: readonly OnlineSource[] = [
  { id: 'nvidia', name: 'NVIDIA', limits: 'For trying things out. Limits differ by model.', data: 'NVIDIA may use what you send.', url: 'https://build.nvidia.com/settings/api-keys', free: 'price', most: 24 },
  { id: 'openrouter', name: 'OpenRouter', limits: '20 requests a minute and 50 a day. An agent uses many requests for one step.', data: 'How your text is used depends on the service that runs each model.', url: 'https://openrouter.ai/settings/keys', free: 'price', most: 3 },
  { id: 'google', name: 'Google AI Studio', limits: 'Limits differ by model and are shown in AI Studio.', data: 'Google may train on what you send, except in the EEA, the UK and Switzerland.', url: 'https://aistudio.google.com/apikey', free: 'plan', most: 4 },
  { id: 'groq', name: 'Groq', limits: 'Very fast, but about 8,000 tokens a minute: enough for small steps only.', data: 'Groq does not train on what you send.', url: 'https://console.groq.com/keys', free: 'plan', most: 3 },
  { id: 'cloudflare-workers-ai', name: 'Cloudflare Workers AI', limits: '10,000 units a day, shared by all its models.', data: 'See Cloudflare’s terms.', url: 'https://dash.cloudflare.com/profile/api-tokens', free: 'plan', most: 3 },
];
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
  /** How much it can read at once as it is loaded now. Null while it is not loaded. */
  context: number | null;
};
export type LocalState = { id: LocalSource; running: boolean; models: LocalModel[] };
export type FreeView = { local: LocalState[]; /** Services whose key the user said is on the free plan. */ plans: string[] };
export type FreeOperations = {
  'free.view': { input: Record<string, never>; output: FreeView };
  'free.plan': { input: { provider: string; on: boolean }; output: FreeView };
  /** Opens a source's own page for a key or a download, in the user's browser. */
  'free.page': { input: { source: string }; output: void };
};
