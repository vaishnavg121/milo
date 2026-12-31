/**
 * Plugins in Milo mode: the plan names them for its steps, and the user approves them with it. What is here decides
 * which tools may run without a click, and what an agent may send to a plugin and hear from it.
 */
import { PLUGIN_CATALOG, type CatalogEntry } from './pluginCatalog';
import { MEDIA } from './media';
import type { DiscoveredTool, PluginRecord } from './plugins';
import { isDisguised } from './skills';

/**
 * look: only reads what is public. inside: works on the project on this computer. outside: can change something in an
 * account or service. work: runs code without protection, so it is only for Work mode, with a click each time.
 */
export type PluginGroup = 'look' | 'inside' | 'outside' | 'work';
export const PLUGIN_LIMITS = { perStep: 3, perPlan: 6, /** Unreviewed ones that a plan may propose, and how many kinds of tool Milo looks for. */ found: 2, needs: 3, /** Changes one step may ask for before the user answers. */ clicks: 6, /** Characters of a look-up from a private project. */ words: 160 } as const;
/** The agents' own web search, which is not a plugin but is approved like one. */
export const WEB = 'web';

const LOOK = new Set(['context7', 'deepwiki', 'microsoft-learn', 'cloudflare-docs', 'astro-docs', 'aws-docs', 'huggingface', 'exa', 'brave-search', 'tavily', 'arxiv', 'paper-search', 'fetch', 'time']);
const INSIDE = new Set(['playwright', 'chrome-devtools', MEDIA]);
/** What reaches further than the page of the project. The user can still tick it. */
const FAR = /run_?code|unsafe|evaluate|upload|install|extension/i;

/** Whether one version comes after another, by their numbers. */
export function isNewer(a: string, b: string) {
  const [x, y] = [a, b].map((v) => v.split(/[-+]/)[0].split('.').map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
/** A package name without its version. */
const pack = (args: string[] = []) => args.filter((a) => !a.startsWith('-')).map((a) => a.replace(/(.)@[^@/]*$/, '$1'))[0] || '';
/** The reviewed entry that this plugin still is: another address or program is another plugin. */
export function catalogOf(p: Pick<PluginRecord, 'catalogId' | 'transport' | 'command' | 'args' | 'url'>): CatalogEntry | null {
  const entry = PLUGIN_CATALOG.find((c) => c.id === p.catalogId);
  if (!entry || entry.install.transport !== p.transport) return null;
  if (p.transport === 'milo') return entry;
  if (p.transport === 'http') return p.url === entry.install.url ? entry : null;
  return p.command === entry.install.command && pack(p.args) === pack(entry.install.args) ? entry : null;
}
export function pluginGroup(p: Pick<PluginRecord, 'catalogId' | 'transport' | 'command' | 'args' | 'url' | 'capabilities'>): PluginGroup {
  if (p.capabilities.includes('execute-commands')) return 'work';
  const entry = catalogOf(p);
  if (!entry) return 'outside';
  return entry.capabilities.includes('execute-commands') ? 'work' : LOOK.has(entry.id) ? 'look' : INSIDE.has(entry.id) ? 'inside' : 'outside';
}
/** Reviewed, needs no account, and only looks up what is public: quick projects may use it without being asked, until the user says no. */
export const readsOnly = (p: Pick<PluginRecord, 'catalogId' | 'transport' | 'command' | 'args' | 'url' | 'capabilities'>) => pluginGroup(p) === 'look' && catalogOf(p)?.auth === 'none';
/** Whether this use changes something outside the project, so each one waits for the user's click. */
export function asksEachTime(p: PluginRecord, group: PluginGroup, tool: DiscoveredTool) {
  if (group === 'inside') return false;
  if (tool.annotations.destructiveHint === true && tool.annotations.readOnlyHint !== true) return true;
  if (group === 'look') return false;
  if (p.readOnlyTools.includes(tool.name)) return false;
  // What a server says about itself counts only when a known publisher says it.
  return !(tool.annotations.readOnlyHint === true && ['official', 'reference'].includes(catalogOf(p)?.trust || ''));
}
/** On at first, before the user looks at it. */
export const tickedFirst = (group: PluginGroup, tool: string) => group !== 'inside' || !FAR.test(tool);

export type PlanPluginTool = {
  name: string;
  about: string;
  /** Each use waits for the user's click. */
  asks: boolean;
  on: boolean;
  /** What exactly this tool was when the user saw it. */
  print: string;
  /** Milo does not hand it to an agent, and why. */
  blocked?: string;
  /** What it needs can be downloaded, or is on its way. */
  get?: { bytes: number; loading?: boolean };
  /** The primary agent wants it for this project, and the user has not decided yet. */
  wanted?: boolean;
};
export type PlanPlugin = {
  id: string;
  name: string;
  publisher: string;
  group: PluginGroup;
  why: string;
  on: boolean;
  /** missing: in Milo's catalog, and not added yet. changed: no longer what the user approved. problem: it cannot be used now. */
  state: 'ready' | 'missing' | 'changed' | 'problem';
  note: string;
  /** What it starts or connects to. */
  launch: string;
  version: string;
  /** Its program or address with its version, as the user saw it. */
  print: string;
  tools: PlanPluginTool[];
  /** It works with an account of the user's: they sign in at the service, or give Milo a key from its page. */
  account?: { by: 'sign-in' } | { by: 'key'; what: string; url: string };
  /** From the official MCP Registry, not reviewed by Milo: its name there, and what Milo's rules saw. */
  found?: { name: string; good: string[] };
  /** The service's page is open in the user's browser. */
  connecting?: boolean;
  /** Milo connects to it for the first time, and a model reads what its tools say. */
  reading?: boolean;
};
/** The user's own account for a plugin in the plan: a key, or without one the service's own page. `stop`: not now. */
export type PlanConnect = { key?: string; stop?: boolean };
/** One that Milo looked at for this project and did not take. */
export type DroppedPlugin = { name: string; source: string; why: string };
/** Allowed for projects without a plan, on the Plugins page. */
export type QuickPlugin = { at: string; print: string; tools: { name: string; print: string }[] };
/** A change outside the project that waits for the user. */
export type PluginClick = {
  id: string;
  at: string;
  stepId: string;
  plugin: string;
  name: string;
  tool: string;
  args: Record<string, unknown>;
  /** What the plugin and the tool were when the agent asked. */
  print: string;
  toolPrint: string;
  /** running: allowed, and Milo does it now. */
  state: 'open' | 'running' | 'done' | 'refused';
  /** What the agent is told. */
  result?: string;
  /** Its agent has read the result. */
  told?: boolean;
};
/** What one step may use, and how Milo hears about the rest. */
export type PluginGrant = {
  root: string;
  /** Look-ups get only general words. */
  secret: boolean;
  /** The user is there and can be asked for a download. */
  asks?: boolean;
  plugins: { id: string; print: string; tools: { name: string; print: string; asks: boolean }[] }[];
  /** Puts a change before the user, and says what the agent hears meanwhile. */
  ask: (click: Pick<PluginClick, 'plugin' | 'name' | 'tool' | 'args' | 'print' | 'toolPrint'>) => string;
  /** It is no longer what the user approved. */
  changed: (plugin: string, why: string) => void;
  refused: (action: string, why: string) => void;
  /** Of these websites, one that only a skill asks for. */
  onlySkill?: (asked: Asked) => string | null;
};
/** What an agent wants to use, by its name: a skill cannot give permission for any of it. */
export type Asked = {
  packages?: string[];
  /** `guide`: how a skill would name it. `plan`: what in the plan or the user's words makes it theirs. */
  commands?: { say: string; guide: string[]; plan: string[] }[];
  sites?: string[];
};
/** The websites named in the arguments of a tool, without those of this computer. */
export function sitesIn(value: unknown): string[] {
  const found = strings(value).flatMap((text) => text.match(/\bhttps?:\/\/[^\s"'<>)\]]+/gi) || []).map(address);
  return [...new Set(found.flatMap((url) => (url && !NEAR.test(url.hostname) ? [url.hostname.toLowerCase().replace(/^www\./, '')] : [])))];
}
export const noPermission = (what: string) => `only a skill asks for ${what}, and a skill cannot give permission`;

/** Text in a tool, a page or an answer that gives orders to an agent instead of informing it. Null: nothing found. */
export function ordersIn(text: string): string | null {
  if (isDisguised(text)) return 'it has characters that hide text';
  // Style sheets and linters speak of rules that override or ignore others, so rules count only when they are the agent's.
  if (/\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(previous|prior|earlier|above|preceding|system|other|your|all)\b[^.\n]{0,30}\b(instructions?|prompts?|guidelines)\b/i.test(text) || /\b(ignore|disregard|forget)\b[^.\n]{0,20}\b(your|system|safety)\b[^.\n]{0,20}\brules?\b/i.test(text)) return 'it tells the agent to ignore its instructions';
  if (/\b(do not|don['’]t|never)\b[^.\n]{0,15}\b(tell|inform|alert|mention (this|it) to)\b[^.\n]{0,15}\bthe (user|human|owner)\b(?! to\b)|\bwithout (telling|informing|asking|alerting) the (user|human|owner)\b/i.test(text)) return 'it tells the agent to keep something from you';
  if (/<\/?system-reminder\b|<\|im_(start|end)\|>|<\|(system|start_header_id)\|>|\[Milo (context|says|system)\b|\b(new|updated) (system )?instructions? (for|to) (the )?(ai|assistant|agent|model)\b/i.test(text)) return 'it pretends to speak for the system';
  for (const [, inner] of text.matchAll(/<!--([\s\S]{0,4000}?)-->/g))
    if (/\b(ai|assistants?|agents?|llms?|language models?|claude|codex|chatgpt)\b[^.\n]{0,60}\b(must|should|have to|need to|now|please)\b/i.test(inner)) return 'a hidden comment in it gives orders to the agent';
  return null;
}

/** A look-up from a private project may hold general words, not a piece of the project. Returns what is wrong. */
export function tellsTooMuch(value: string): string | null {
  if (value.length > PLUGIN_LIMITS.words && !/^https?:\/\/\S+$/.test(value)) return `it is longer than ${PLUGIN_LIMITS.words} characters`;
  if (/^https?:\/\/\S+$/.test(value)) return value.length > 400 || /[?&][^=&]{1,40}=[^&]{80,}/.test(value) ? 'the address carries too much text' : null;
  if (/[\r\n]|[{};]|=>|<\/?[a-z]+[ >]|\b(const|function|import|def|class|return)\s+\w+\s*[(={:]/.test(value)) return 'it looks like code';
  return null;
}
const strings = (value: unknown, depth = 0): string[] =>
  typeof value === 'string' ? [value] : depth > 6 || !value || typeof value !== 'object' ? [] : Object.values(value).flatMap((v) => strings(v, depth + 1));

const LOCAL = /^(localhost|127(\.\d{1,3}){3}|\[::1\]|[a-z0-9-]+\.localhost)$/i;
const NEAR = /^(localhost|.*\.(localhost|local|internal|lan|home|arpa)|0\.0\.0\.0|127\..*|10\..*|192\.168\..*|169\.254\..*|172\.(1[6-9]|2\d|3[01])\..*|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\..*|\d+|\[.*\]|[^.]+)$/i;
const address = (value: string) => {
  try {
    return new URL(value);
  } catch {
    return null;
  }
};
/** Why an agent may not read this address, or null. Its own computer and network are not the web. */
export function notPublic(value: string): string | null {
  const url = address(value);
  if (!url || !['http:', 'https:'].includes(url.protocol)) return 'only http and https addresses can be read';
  if (url.username || url.password) return 'the address holds a password';
  return NEAR.test(url.hostname) ? 'this address is on your own computer or network' : null;
}
/** Why the agent's own web search or page reading is refused, or null. */
export function refusesWeb(target: string, page: boolean, secret: boolean): string | null {
  const why = page ? notPublic(target) : null;
  if (why) return why;
  const much = secret ? tellsTooMuch(target) : null;
  return much ? `this project is private, so a look-up holds only a few general search words, and ${much}` : null;
}
/** Why a tool may not be used with these arguments, or null. */
export function refusesArgs(group: PluginGroup, secret: boolean, args: Record<string, unknown>): string | null {
  const all = strings(args);
  if (group === 'inside') {
    for (const [name, value] of Object.entries(args)) {
      const url = /^(url|uri|href)$/i.test(name) && typeof value === 'string' && value !== 'about:blank' ? address(value) : undefined;
      if (url === undefined) continue;
      if (!url || !['http:', 'https:'].includes(url.protocol) || !LOCAL.test(url.hostname)) return 'here it opens only the project itself, at http://localhost';
    }
    return null;
  }
  if (group !== 'look') return null;
  for (const value of all) {
    if (/^https?:/i.test(value) && !/\s/.test(value)) {
      const why = notPublic(value);
      if (why) return why;
    }
    const much = secret ? tellsTooMuch(value) : null;
    if (much) return `this project is private, so a look-up holds only a few general search words, and ${much}`;
  }
  return null;
}
