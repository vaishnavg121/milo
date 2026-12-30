import { isNewer, ordersIn, notPublic } from '../shared/miloPlugins';
import { PLUGIN_CATALOG, type CatalogEntry } from '../shared/pluginCatalog';
import type { PluginFindings, PluginNews } from '../shared/plugins';
import { knownMaker } from './skillCheck';

/**
 * The fixed rules for a plugin that Milo has not reviewed, from the official MCP Registry. The registry proves only that
 * a name belongs to a GitHub account or a website, and nothing about whether it can be trusted. `bad` is never added.
 * `unsure` is a no in Milo mode, where nobody looked for it themselves; on the Plugins page the user reads it and decides.
 * Stars, installs and the word "official" are never a reason to pass.
 */
export type { PluginFindings };
export type PluginFacts = {
  /** The maker's GitHub project, only when the registry's name proves that it is theirs. */
  repo: { owner: string; created: string; homepage: string } | null;
  /** When the maker first listed it. */
  listed: string | null;
  /** For a program on this computer: what the package index says about this exact version. */
  pack: { at: string | null; scripts: string[]; source: string; withdrawn: boolean } | null;
};
type Fetch = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

const DAY = 24 * 3600_000;
const OLD_DAYS = 90;
/** Bad versions of packages are mostly found within days. */
const SETTLED_DAYS = 7;
/** Anyone can have a name under these, so it says nothing about who is behind it. */
const SHARED = /(^|\.)(vercel\.app|netlify\.app|workers\.dev|pages\.dev|run\.app|web\.app|firebaseapp\.com|fly\.dev|railway\.app|onrender\.com|herokuapp\.com|azurewebsites\.net|azurecontainerapps\.io|amazonaws\.com|on\.aws|hf\.space|github\.io|replit\.app|repl\.co|deno\.dev|ngrok(-free)?\.(app|dev|io)|trycloudflare\.com|glitch\.me|surge\.sh)$/i;

const hostOf = (url: string) => {
  try {
    return new URL(/^[a-z]+:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase();
  } catch {
    return '';
  }
};
/** The part of an address that one owner has: "mcp.example.co.uk" is "example.co.uk". */
export function siteOf(url: string) {
  const host = hostOf(url);
  if (!host || SHARED.test(host)) return host;
  const parts = host.split('.');
  return parts.slice(/^(co|com|org|net|gov|ac|edu)$/.test(parts.at(-2) || '') && parts.at(-1)!.length === 2 ? -3 : -2).join('.');
}
const nameOf = (c: CatalogEntry) => c.id.replace(/^(registry|package):/, '');
const spaceOf = (c: CatalogEntry) => nameOf(c).split('/')[0].toLowerCase();
/** The GitHub account that the registry checked, or null when the name stands for a website. */
const accountOf = (c: CatalogEntry) => /^io\.github\.([a-z0-9-]+)$/i.exec(spaceOf(c))?.[1] || null;
/** "com.example" is example.com. */
const makerSite = (c: CatalogEntry) => (accountOf(c) ? '' : siteOf(spaceOf(c).split('.').reverse().join('.')));
const github = (url: string) => /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/#?]|$)/i.exec(url);

/** Names that people trust, and the websites they really belong to. */
const FAMOUS = new Map<string, Set<string>>();
for (const c of PLUGIN_CATALOG) {
  if (c.trust !== 'official') continue;
  const name = c.publisher.toLowerCase().split(/[\s(]/)[0];
  const sites = FAMOUS.get(name) || new Set<string>();
  for (const url of [c.homepage, c.install.url, c.keyUrl]) if (url && !/github\.com|npmjs\.com|pypi\.org/.test(url)) sites.add(siteOf(url));
  const owner = github(c.repository || c.homepage)?.[1];
  if (owner) sites.add(`github:${owner.toLowerCase()}`);
  FAMOUS.set(name, sites);
}
/** The well-known maker whose name it uses without being theirs. */
export function borrows(c: CatalogEntry): string | null {
  const words = `${c.name} ${nameOf(c).split('/')[1]}`.toLowerCase().split(/[^a-z0-9]+/);
  const mine = [makerSite(c), accountOf(c) ? `github:${accountOf(c)!.toLowerCase()}` : ''];
  for (const [name, sites] of FAMOUS) if (name.length > 2 && words.includes(name) && !mine.some((m) => m && sites.has(m))) return name;
  return null;
}

/** What is wrong with it, what is not certain, and what was seen, in words for the user. */
export function judge(c: CatalogEntry, facts: PluginFacts, now = Date.now()): PluginFindings {
  const bad: string[] = [];
  const unsure: string[] = [];
  const good: string[] = [];
  const days = (at: string | null | undefined) => (at && Date.parse(at) ? Math.floor((now - Date.parse(at)) / DAY) : -1);
  const known = Boolean(accountOf(c) && knownMaker(`${accountOf(c)}/x`));

  const famous = borrows(c);
  if (famous) bad.push(`It uses the name ${famous[0].toUpperCase()}${famous.slice(1)}, but does not come from them.`);
  const orders = ordersIn([c.name, c.description, c.authNote, ...[...(c.install.env || []), ...(c.install.headers || [])].map((s) => s.description || '')].join('\n'));
  if (orders) bad.push(`Its description is not safe: ${orders}.`);

  if (c.install.transport === 'http') {
    const url = c.install.url || '';
    const near = notPublic(url);
    if (near || !/^https:/i.test(url)) bad.push(near ? `It cannot be used: ${near}.` : 'Its address is not encrypted.');
    else if (accountOf(c) ? [facts.repo?.homepage || '', `${accountOf(c)}.github.io`].some((h) => h && siteOf(h) === siteOf(url)) : makerSite(c) === siteOf(url)) good.push(`Its address belongs to its maker (${siteOf(url)}).`);
    else unsure.push(`Milo cannot tell that its address, ${hostOf(url)}, belongs to its maker.`);
  }

  const age = Math.max(days(facts.repo?.created), days(facts.listed));
  if (known) good.push('Its maker is well known.');
  else if (age >= OLD_DAYS) good.push(`Its maker has had it there for ${age} days.`);
  else unsure.push(age < 0 ? 'Milo could not find out since when it exists.' : `It is new: its maker put it there ${age} days ago.`);

  if (c.install.transport === 'stdio') {
    const pack = facts.pack;
    if (!pack) unsure.push('Milo cannot look at the program that it brings along.');
    else {
      if (pack.withdrawn) bad.push('Its maker has withdrawn this version.');
      if (pack.scripts.length) bad.push(`It runs a program of its own while it is being installed (${pack.scripts.join(', ')}).`);
      const settled = days(pack.at);
      if (settled < SETTLED_DAYS) unsure.push(settled < 0 ? 'Milo could not find out how old this version is.' : `This version is only ${settled} days old. Bad ones are mostly found within days.`);
      else good.push(`This version is ${settled} days old.`);
      const [here, there] = [github(c.repository || ''), github(pack.source)].map((m) => m && `${m[1]}/${m[2]}`.toLowerCase());
      if (here && here === there) good.push(`Its package comes from the same project (${here}).`);
      else unsure.push('Its package does not name the same project as its listing.');
    }
    unsure.push('It is a program on this computer, and it can do whatever you can do here.');
  }
  return { bad, unsure, good };
}

export class PluginCheck {
  private known = new Map<string, { at: number; facts: PluginFacts }>();
  constructor(private deps: { fetch: Fetch; registry: string; now?: () => number; timeoutMs?: number }) {}
  private now = () => this.deps.now?.() ?? Date.now();

  async look(c: CatalogEntry): Promise<PluginFindings> {
    const key = JSON.stringify([c.id, c.install]);
    const kept = this.known.get(key);
    const facts = kept && this.now() - kept.at < 3600_000 ? kept.facts : await this.facts(c);
    this.known.set(key, { at: this.now(), facts });
    return judge(c, facts, this.now());
  }

  private async read<T>(url: string): Promise<T | null> {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), this.deps.timeoutMs ?? 10_000);
    try {
      const res = await this.deps.fetch(url, { signal: stop.signal, headers: { Accept: 'application/json' } });
      return res.ok ? ((await res.json()) as T) : null;
    } catch {
      // What nobody can look up counts as not sure.
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  private async facts(c: CatalogEntry): Promise<PluginFacts> {
    const [repo, listed, pack] = await Promise.all([this.repo(c), this.listed(c), this.pack(c)]);
    return { repo, listed, pack };
  }
  private async repo(c: CatalogEntry): Promise<PluginFacts['repo']> {
    const [, owner, name] = github(c.repository || '') || [];
    // Anybody can name somebody else's project in a listing.
    if (!owner || owner.toLowerCase() !== accountOf(c)?.toLowerCase()) return null;
    const said = await this.read<{ created_at?: string; homepage?: string; owner?: { login?: string } }>(`https://api.github.com/repos/${owner}/${name}`);
    // A moved project answers with its new owner.
    return said && said.owner?.login?.toLowerCase() === owner.toLowerCase() ? { owner, created: String(said.created_at || ''), homepage: String(said.homepage || '') } : null;
  }
  private async listed(c: CatalogEntry) {
    if (!c.id.startsWith('registry:')) return null;
    const said = await this.read<{ servers?: { _meta?: Record<string, { publishedAt?: string }> }[] }>(`${this.deps.registry}/v0.1/servers/${encodeURIComponent(nameOf(c))}/versions`);
    const all = (Array.isArray(said?.servers) ? said.servers : []).map((s) => String(s._meta?.['io.modelcontextprotocol.registry/official']?.publishedAt || '')).filter((at) => Date.parse(at));
    return all.sort()[0] || null;
  }
  /**
   * The newest version of a program that npx or uvx starts, looked at with the same rules as an unknown plugin. The user
   * trusts the one they have, so what counts is what differs from it. Null: nothing newer.
   */
  async newer(command: string | null, args: string[]): Promise<Omit<PluginNews, 'id'> | null> {
    const at = args.findIndex((a) => !a.startsWith('-'));
    const [, name, from] = /^((?:@[\w.~-]+\/)?[\w.~-]+)@(\d[^@/#]*)$/.exec(args[at] || '') || [];
    if (!name || !['npx', 'uvx'].includes(command || '')) return null;
    const said = command === 'npx' ? await this.read<{ latest?: string }>(`https://registry.npmjs.org/-/package/${name.replace('/', '%2F')}/dist-tags`) : await this.read<{ info?: { version?: string } }>(`https://pypi.org/pypi/${encodeURIComponent(name)}/json`);
    if (!said) throw Error(command === 'npx' ? 'npm did not answer' : 'PyPI did not answer');
    const to = String(('latest' in said ? said.latest : (said as { info?: { version?: string } }).info?.version) || '');
    if (!/^\d+(\.\d+){0,3}$/.test(to) || !isNewer(to, from)) return null;
    const of = (version: string) => this.pack({ install: { command, args: args.map((a, i) => (i === at ? `${name}@${version}` : a)) } } as CatalogEntry);
    const [now, before] = await Promise.all([of(to), of(from)]);
    if (!now) throw Error(`nothing was said about version ${to}`);
    const project = (p: PluginFacts['pack']) => github(p?.source || '')?.slice(1, 3).join('/').toLowerCase() || '';
    const added = now.scripts.filter((s) => !before?.scripts.includes(s));
    const why = now.withdrawn ? 'its maker has withdrawn it' : added.length ? `it runs a program of its own while it is being installed (${added.join(', ')}), which yours does not` : before && project(now) !== project(before) ? 'it names another project as its home than yours does' : '';
    if (why) return { from, to, state: 'refused', why };
    const old = now.at ? Math.floor((this.now() - Date.parse(now.at)) / 86_400_000) : -1;
    return old < SETTLED_DAYS ? { from, to, state: 'young', why: old < 0 ? 'nobody says how old it is' : `it is ${old ? `only ${old === 1 ? 'one day' : `${old} days`} old` : 'from today'}, and bad versions are mostly found within days` } : { from, to, state: 'waiting', why: '' };
  }
  private async pack(c: CatalogEntry): Promise<PluginFacts['pack']> {
    const [, name, version] = /^(@?[^@]+)@([^@]+)$/.exec((c.install.args || []).find((a) => !a.startsWith('-')) || '') || [];
    if (!name) return null;
    if (c.install.command === 'npx') {
      const said = await this.read<{ versions?: Record<string, { scripts?: Record<string, string>; deprecated?: unknown; repository?: { url?: string } | string }>; time?: Record<string, string> }>(`https://registry.npmjs.org/${name.replace('/', '%2F')}`);
      const v = said?.versions && Object.hasOwn(said.versions, version) ? said.versions[version] : null;
      if (!v) return null;
      return { at: said!.time?.[version] || null, scripts: ['preinstall', 'install', 'postinstall'].filter((s) => v.scripts?.[s]), source: String((typeof v.repository === 'string' ? v.repository : v.repository?.url) || ''), withdrawn: Boolean(v.deprecated) };
    }
    if (c.install.command === 'uvx') {
      const said = await this.read<{ info?: { project_urls?: Record<string, string> | null; home_page?: string; yanked?: boolean }; urls?: { upload_time_iso_8601?: string; packagetype?: string }[] }>(`https://pypi.org/pypi/${encodeURIComponent(name)}/${encodeURIComponent(version)}/json`);
      if (!said?.urls?.length) return null;
      const links = [...Object.values(said.info?.project_urls || {}), said.info?.home_page || ''].map(String);
      return {
        at: said.urls.map((u) => String(u.upload_time_iso_8601 || '')).sort()[0] || null,
        // Without a finished package, its own program builds it on this computer.
        scripts: said.urls.some((u) => u.packagetype === 'bdist_wheel') ? [] : ['setup'],
        source: links.find((l) => github(l)) || '', withdrawn: Boolean(said.info?.yanked),
      };
    }
    return null;
  }
}
