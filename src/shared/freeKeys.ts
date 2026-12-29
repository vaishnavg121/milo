import { ONLINE_SOURCES } from './freeSources';

/** Keys that the user pasted together, sorted by the service that each one belongs to. The words themselves go nowhere from here. */
export type FoundKey = { service: string; key: string; /** Cloudflare needs the number of the account too. */ account?: string };
export type Pasted = {
  keys: FoundKey[];
  /** Looks like a key, but nothing says of which service: the user chooses. */
  unknown: string[];
  /** Milo leaves these alone, with the reason. */
  refused: { why: string }[];
  /** A Cloudflare account number without a key. */
  account?: string;
};

/** How the services write their keys. Only what they write in a way of their own; checked on 2026-12-29. */
const FORMS: { service: string; form: RegExp }[] = [
  { service: 'nvidia', form: /^nvapi-[\w-]{20,}$/ },
  { service: 'openrouter', form: /^sk-or-v1-[0-9a-z]{20,}$/i },
  { service: 'groq', form: /^gsk_\w{20,}$/ },
  { service: 'google', form: /^(?:AIza[\w-]{30,}|AQ\.[\w-]{20,})$/ },
  { service: 'cloudflare-workers-ai', form: /^cf[ua]t_\w{30,}$/ },
  { service: 'zai', form: /^[0-9a-f]{32}\.\w{16}$/ },
  // Its new tokens, those of an organization, and the old key, which it still gives out.
  { service: 'kilo', form: /^kilo_(?:pat|bot)_[\w-]{10,}$/ },
  { service: 'kilo', form: /^eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}$/ },
];
/** Keys that cost money or open far more than models. */
const NOT_THESE: { form: RegExp; why: string }[] = [
  { form: /^sk-ant-/, why: 'A key of Anthropic costs money for each request, so Milo left it out. Add it under Accounts if you want to use it.' },
  { form: /^sk-(?:proj|svcacct|admin)-/, why: 'A key of OpenAI costs money for each request, so Milo left it out. Add it under Accounts if you want to use it.' },
  { form: /^cfk_/, why: 'This is Cloudflare’s global key. It can change everything in your account, so Milo left it out. Make a token for Workers AI instead.' },
  { form: /^(?:gh[pousr]_|github_pat_)/, why: 'This is a key of GitHub, not of a service with free models, so Milo left it out.' },
];
/** Words that name a service beside its key, such as `GROQ_API_KEY=` or "Google: ". */
const NAMES: [string, RegExp][] = [
  ['nvidia', /nvidia/i], ['zai', /\bz\.?ai\b|zhipu|bigmodel/i], ['openrouter', /open\s?router/i], ['kilo', /\bkilo/i], ['google', /google|gemini|ai\s?studio/i],
  ['groq', /groq/i], ['cloudflare-workers-ai', /cloudflare|workers/i], ['agnes', /agnes/i], ['freeai', /free\s?ai/i],
];
const ACCOUNT = /^[0-9a-f]{32}$/i;
/** Long, without spaces, and not an address, a file or a plain word. */
const looksLikeKey = (w: string) => w.length >= 20 && /^[\w.+/=-]+$/.test(w) && /\d/.test(w) && /[a-z]/i.test(w);

export const serviceOfKey = (key: string) => FORMS.find((f) => f.form.test(key))?.service ?? null;
export const refusedKey = (key: string) => NOT_THESE.find((n) => n.form.test(key))?.why ?? null;

/** Reads what the user pasted: one key on each line, a `.env` file, or names and keys mixed. */
export function readKeys(text: string): Pasted {
  const found = new Map<string, FoundKey>();
  const unknown: string[] = [];
  const refused: { why: string }[] = [];
  let account: string | undefined;
  /** A name on a line of its own counts for the key below it. */
  let above: string | null = null;
  for (const line of text.slice(0, 20_000).split(/\r?\n/)) {
    if (!line.trim()) { above = null; continue; }
    if (/^\s*https?:\/\/\S+\s*$/.test(line)) continue;
    const words = line.split(/[\s"'`,;:=<>()[\]{}|]+/).filter(Boolean);
    const plain = words.filter((w) => !looksLikeKey(w) && !ACCOUNT.test(w)).join(' ').replace(/_/g, ' ');
    const named = NAMES.find(([, name]) => name.test(plain))?.[0] ?? null;
    let any = false;
    for (const word of words) {
      const no = refusedKey(word);
      if (no) {
        if (!refused.some((r) => r.why === no)) refused.push({ why: no });
        any = true;
        continue;
      }
      if (ACCOUNT.test(word)) { account ??= word.toLowerCase(); any = true; continue; }
      const service = serviceOfKey(word) ?? (looksLikeKey(word) ? named ?? above : null);
      if (service) { found.set(service, { service, key: word }); any = true; }
      else if (looksLikeKey(word)) { if (!unknown.includes(word)) unknown.push(word); any = true; }
    }
    above = any ? null : named;
  }
  const cloudflare = found.get('cloudflare-workers-ai');
  if (cloudflare && account) cloudflare.account = account;
  const order = ONLINE_SOURCES.map((s) => s.id);
  return { keys: [...found.values()].sort((a, b) => order.indexOf(a.service) - order.indexOf(b.service)), unknown: unknown.slice(0, 12), refused, ...(account && !cloudflare ? { account } : {}) };
}

/** Enough of a key to know it again, and no more. */
export const shortKey = (key: string) => `${key.slice(0, 4)}…${key.slice(-3)}`;
