import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { CatalogCategory, CatalogEntry } from '../shared/pluginCatalog';
import type { PluginCapability, PluginSetting } from '../shared/plugins';
export type { RegistryServer };

/**
 * The official MCP Registry (registry.modelcontextprotocol.io), read live (v0.10.6). Entries are
 * community listings: Milo has not reviewed them, says so, and never runs a command the registry
 * supplies. It builds the launch itself from a validated package name and pinned version (npx for
 * npm, uvx for PyPI, docker for OCI images), or uses an https address for remote servers; anything
 * else is shown as "needs manual setup". Results are cached so a registry outage leaves the last list.
 */
export const REGISTRY = 'https://registry.modelcontextprotocol.io';
const NAME = /^[A-Za-z0-9.\-_]{1,100}\/[A-Za-z0-9.\-_]{1,120}$/;
const NPM = /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]{0,213}$/;
const PYPI = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const OCI = /^[a-z0-9]+([._/-][a-z0-9]+)*(:[A-Za-z0-9._-]{1,128})?$/;
const VERSION = /^[0-9A-Za-z][0-9A-Za-z.+-]{0,63}$/;
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,99}$/;
const HEADER_NAME = /^[A-Za-z0-9-]{1,100}$/;

type RegistryArg = { type?: string; name?: string; value?: string; isRequired?: boolean; valueHint?: string };
type RegistryVar = { name?: string; description?: string; isRequired?: boolean; isSecret?: boolean; default?: string };
type RegistryPackage = {
  registryType?: string;
  identifier?: string;
  version?: string;
  transport?: { type?: string };
  packageArguments?: RegistryArg[];
  runtimeArguments?: RegistryArg[];
  environmentVariables?: RegistryVar[];
};
type RegistryServer = {
  name?: string;
  title?: string;
  description?: string;
  version?: string;
  websiteUrl?: string;
  repository?: { url?: string };
  packages?: RegistryPackage[];
  remotes?: { type?: string; url?: string; headers?: RegistryVar[] }[];
};

const clip = (s: unknown, n: number) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const httpsUrl = (u: unknown) => {
  try {
    const url = new URL(String(u));
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
};

/** A guess at the category from the listing's own words (used only to group results). */
export function guessCategory(text: string): CatalogCategory {
  const t = text.toLowerCase();
  if (/arxiv|paper|citation|scholar|pubmed|zotero|academic|journal|doi\b/.test(t)) return 'academic';
  if (/stock|financ|invoice|payment|accounting|crypto|market data|bank/.test(t)) return 'finance';
  if (/search|research|news/.test(t)) return 'research';
  if (/memory|knowledge|obsidian|notes?\b|wiki/.test(t)) return 'knowledge';
  if (/postgres|mysql|sqlite|mongo|redis|database|sql\b|supabase|firebase|neon\b/.test(t)) return 'database';
  if (/browser|playwright|puppeteer|scrap|crawl|web page|chrome/.test(t)) return 'browser';
  if (/figma|design|image|diagram|canva|illustrat/.test(t)) return 'design';
  if (/deploy|cloud|aws|azure|gcp|kubernetes|docker|vercel|netlify|sentry|monitor/.test(t)) return 'deployment';
  if (/docs?\b|documentation|reference|api docs/.test(t)) return 'documentation';
  if (/notion|slack|calendar|gmail|email|todo|task|jira|linear|confluence|drive|sheets|teams|outlook/.test(t)) return 'productivity';
  if (/test|qa\b/.test(t)) return 'testing';
  return 'development';
}

/** One registry listing as a catalog entry Milo can show and install, or null when it cannot. */
export function fromRegistry(server: RegistryServer, at: string): CatalogEntry | null {
  const name = clip(server.name, 230);
  if (!NAME.test(name)) return null;
  const title = clip(server.title, 80) || name.split('/')[1];
  const description = clip(server.description, 400);
  const homepage = httpsUrl(server.websiteUrl) || httpsUrl(server.repository?.url) || `${REGISTRY}/v0.1/servers?search=${encodeURIComponent(name)}`;
  const base = {
    id: `registry:${name}`,
    name: title,
    publisher: name.split('/')[0],
    trust: 'community' as const,
    category: guessCategory(`${title} ${description}`),
    description: description || 'No description in the registry.',
    homepage,
    repository: httpsUrl(server.repository?.url) || undefined,
    verified: { at, how: `Listed in the official MCP Registry (version ${clip(server.version, 40) || 'unknown'}). Not reviewed by Milo.` },
  };
  const settings = (vars: RegistryVar[] | undefined, valid: RegExp): PluginSetting[] | null => {
    const out: PluginSetting[] = [];
    for (const v of vars || []) {
      const n = clip(v.name, 100);
      if (!valid.test(n)) return null;
      out.push({ name: n, secret: Boolean(v.isSecret), required: Boolean(v.isRequired), description: clip(v.description, 300) || undefined, ...(v.default && !v.isSecret ? { value: clip(v.default, 200) } : {}) });
    }
    return out;
  };
  const capabilities: PluginCapability[] = ['network'];
  // Remote servers first: nothing runs on this computer.
  for (const r of server.remotes || []) {
    const url = httpsUrl(r.url);
    // One with a blank to fill in belongs to somebody's own account there.
    if (!url || r.type !== 'streamable-http' || /[{}]|%7[bd]/i.test(url)) continue;
    const headers = settings(r.headers, HEADER_NAME);
    if (!headers) continue;
    return {
      ...base,
      install: { transport: 'http', url, ...(headers.length ? { headers } : {}) },
      auth: headers.some((h) => h.secret) ? 'api-key' : 'none',
      authNote: headers.length ? headers.map((h) => `${h.name}: ${h.description || 'a value from the service'}`).join(' ') : 'No key listed. If the server asks you to sign in, Milo opens its page in your browser.',
      capabilities,
      availability: 'available',
    };
  }
  for (const p of server.packages || []) {
    if (p.transport?.type && p.transport.type !== 'stdio') continue;
    const id = clip(p.identifier, 214);
    const version = clip(p.version, 64);
    const env = settings(p.environmentVariables, ENV_NAME);
    if (!env) continue;
    // Fixed arguments are kept; anything you would have to type in is left to Custom setup.
    const fixed: string[] = [];
    let manual = false;
    for (const a of [...(p.runtimeArguments || []), ...(p.packageArguments || [])]) {
      if (a.value === undefined) {
        if (a.isRequired) manual = true;
        continue;
      }
      const v = clip(a.value, 300);
      if (/[\r\n\0]/.test(v) || /\{[^}]*\}/.test(v)) {
        manual = true;
        continue;
      }
      if (a.type === 'named' && a.name && /^--?[A-Za-z0-9-]{1,60}$/.test(a.name)) fixed.push(a.name, v);
      else if (a.type !== 'named') fixed.push(v);
    }
    let command = '';
    let args: string[] = [];
    let requires = '';
    if (p.registryType === 'npm' && NPM.test(id) && VERSION.test(version)) {
      command = 'npx';
      args = ['-y', `${id}@${version}`, ...fixed];
      requires = 'Node.js (npx)';
    } else if (p.registryType === 'pypi' && PYPI.test(id) && VERSION.test(version)) {
      command = 'uvx';
      args = [`${id}@${version}`, ...fixed];
      requires = 'uv (uvx)';
    } else if (p.registryType === 'oci' && OCI.test(id)) {
      command = 'docker';
      args = ['run', '-i', '--rm', ...env.flatMap((e) => ['-e', e.name]), id.includes(':') || !VERSION.test(version) ? id : `${id}:${version}`, ...fixed];
      requires = 'Docker';
    } else continue;
    capabilities.push('execute-commands');
    return {
      ...base,
      install: { transport: 'stdio', command, args, ...(env.length ? { env } : {}) },
      auth: env.some((e) => e.secret) ? 'api-key' : 'none',
      authNote: env.length ? `Settings it reads: ${env.map((e) => e.name).join(', ')}.` : 'No settings listed.',
      capabilities,
      requires,
      availability: manual ? 'unavailable' : 'available',
      ...(manual ? { note: 'This server needs arguments you must fill in. Use Custom setup with its documentation.' } : {}),
    };
  }
  return null;
}

type Fetch = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

export class PluginRegistry {
  private memory = new Map<string, { entries: CatalogEntry[]; next: string | null; at: string }>();
  private raw: RegistryServer[] = [];
  private known = new Map<string, CatalogEntry>();
  constructor(private deps: { fetch: Fetch; cacheFile: string; now?: () => Date; timeoutMs?: number }) {}

  /** Search the registry (latest versions only). On failure: the last results for this search, marked stale. */
  async search(query: string, cursor?: string | null): Promise<{ entries: CatalogEntry[]; next: string | null; at: string; stale: boolean; error: string; skipped: number }> {
    const q = query.trim().slice(0, 100);
    const key = `${q.toLowerCase()}|${cursor || ''}`;
    const url = `${REGISTRY}/v0.1/servers?version=latest&limit=40${q ? `&search=${encodeURIComponent(q)}` : ''}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.deps.timeoutMs ?? 10000);
    try {
      const res = await this.deps.fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`The MCP Registry answered ${res.status}.`);
      const body = (await res.json()) as { servers?: { server?: RegistryServer; _meta?: Record<string, { status?: string }> }[]; metadata?: { nextCursor?: string } };
      const at = (this.deps.now?.() || new Date()).toISOString();
      let skipped = 0;
      const entries: CatalogEntry[] = [];
      const accepted: RegistryServer[] = [];
      for (const item of body.servers || []) {
        const status = item._meta?.['io.modelcontextprotocol.registry/official']?.status;
        if (status && status !== 'active') {
          skipped++;
          continue;
        }
        const entry = item.server ? fromRegistry(item.server, at) : null;
        if (!entry) {
          skipped++;
          continue;
        }
        if (!entries.some((e) => e.id === entry.id)) {
          entries.push(entry);
          accepted.push(item.server!);
        }
      }
      const next = typeof body.metadata?.nextCursor === 'string' ? body.metadata.nextCursor.slice(0, 300) : null;
      const result = { entries, next, at };
      this.memory.set(key, result);
      for (const e of entries) this.known.set(e.id, e);
      if (!q && !cursor) await this.save({ servers: accepted, next, at }).catch(() => {});
      return { ...result, stale: false, error: '', skipped };
    } catch (e) {
      const cached = this.memory.get(key) || (!q && !cursor ? await this.load() : null);
      const error = (e as Error).name === 'AbortError' ? 'The MCP Registry did not answer in time.' : (e as Error).message || 'The MCP Registry could not be reached.';
      if (cached) for (const x of cached.entries) this.known.set(x.id, x);
      return { entries: cached?.entries || [], next: cached?.next || null, at: cached?.at || '', stale: true, error, skipped: 0 };
    } finally {
      clearTimeout(timer);
    }
  }

  /** An entry this session has listed (install uses exactly what you were shown). */
  entry(id: string) {
    return this.known.get(id) || null;
  }

  /** The same after Milo was closed: the listing as the registry has it now. */
  async find(id: string) {
    if (this.known.has(id)) return this.entry(id);
    const name = id.replace(/^registry:/, '');
    if (!NAME.test(name)) return null;
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), this.deps.timeoutMs ?? 10000);
    try {
      const res = await this.deps.fetch(`${REGISTRY}/v0.1/servers/${encodeURIComponent(name)}/versions/latest`, { signal: stop.signal, headers: { Accept: 'application/json' } });
      const body = (res.ok ? await res.json() : {}) as { server?: RegistryServer; _meta?: Record<string, { status?: string }> };
      const active = body._meta?.['io.modelcontextprotocol.registry/official']?.status === 'active';
      const entry = active && body.server ? fromRegistry(body.server, (this.deps.now?.() || new Date()).toISOString()) : null;
      if (entry) this.known.set(entry.id, entry);
      return entry?.id === id ? entry : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  /** The registry's own listings are cached (not Milo's entries), and mapped again on load. */
  private async save(result: { servers: RegistryServer[]; next: string | null; at: string }) {
    this.raw = result.servers;
    await mkdir(path.dirname(this.deps.cacheFile), { recursive: true });
    await writeFile(this.deps.cacheFile, JSON.stringify(result));
  }
  private async load() {
    try {
      const data = JSON.parse(await readFile(this.deps.cacheFile, 'utf8')) as { servers?: RegistryServer[]; next?: string | null; at?: string };
      const at = typeof data.at === 'string' ? data.at.slice(0, 40) : '';
      const entries = (Array.isArray(data.servers) ? data.servers : []).slice(0, 200).map((s) => fromRegistry(s, at)).filter((e): e is CatalogEntry => Boolean(e));
      return { entries, next: typeof data.next === 'string' ? data.next.slice(0, 300) : null, at };
    } catch {
      return null;
    }
  }
}
