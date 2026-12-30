import path from 'node:path';
import { PLUGIN_CATALOG, type CatalogEntry } from '../shared/pluginCatalog';
import { skillId, type Skill } from '../shared/skills';
import type { PackageChoice, PackageView, PluginSetting } from '../shared/plugins';
import type { FoundGuide } from './skillService';

/**
 * Packages made for Claude Code, Codex and Cursor: guides, connections and programs in one repository. Milo installs none
 * of them. It reads what is in one and takes it apart: each guide goes the way of every skill, each connection the way
 * of every plugin, and whatever would start by itself, or is a program of the package, stays out with the reason. Such a
 * package is never handed to an agent's own installer, because its programs would run with the user's full rights and
 * past Milo's approvals.
 */
type Blob = { path: string; sha: string; size?: number };
type Repo = {
  tree: (repo: string, signal: AbortSignal) => Promise<Blob[]>;
  text: (repo: string, file: Blob, signal: AbortSignal) => Promise<string>;
  /** Anything that is public under the repository's address, without a question to GitHub's counter. */
  raw: (repo: string, name: string, max: number, signal: AbortSignal) => Promise<string>;
  guides: (repo: string, tree: Blob[], guides: FoundGuide[], signal: AbortSignal) => Promise<Skill[]>;
};
type Manifest = Record<string, unknown>;

const OFFICIAL = 'anthropics/claude-plugins-official';
const LIST = '.claude-plugin/marketplace.json';
const FACE = '.claude-plugin/plugin.json';
const MOST = { guides: 40, connections: 12, list: 6_000_000 };
const LOOK_MS = 40_000;
const DAY = 24 * 3600_000;

const json = (text: string): Manifest => {
  try {
    const value = JSON.parse(text.replace(/^\uFEFF/, '')) as unknown;
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Manifest) : {};
  } catch {
    return {};
  }
};
const words = (value: unknown, most: number) => (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069]+/g, ' ').trim().slice(0, most) : '');
const many = (value: unknown) => (typeof value === 'string' ? [value] : Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);
/** A place inside the package, and never beside it. */
export function within(dir: string, place: string): string | null {
  const clean = path.posix.normalize(path.posix.join(dir || '.', place.replaceAll('\\', '/'))).replace(/\/+$/, '');
  if (path.posix.isAbsolute(place) || clean === '..' || clean.startsWith('../') || (dir && clean !== dir && !clean.startsWith(`${dir}/`))) return null;
  return clean === '.' ? '' : clean;
}

/** What the user pasted: a repository, and where in it the package lies. */
export function packageLink(text: string): { repo: string; dir: string } | null {
  const m = /^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([A-Za-z0-9][\w-]{0,38})\/([\w.-]{1,100}?)(?:\.git)?(?:\/(?:tree|blob)\/[^/\s]+(?:\/([^\s?#]*))?)?\/?(?:[?#]\S*)?$/.exec(text.trim());
  if (!m || /^\.+$/.test(m[2])) return null;
  let place = m[3] || '';
  try {
    place = decodeURIComponent(place);
  } catch {
    return null;
  }
  const dir = within('', place.replace(/\/?\.claude-plugin(\/.*)?$/, ''));
  return dir === null ? null : { repo: `${m[1]}/${m[2]}`, dir };
}
export const linkOf = (repo: string, dir: string) => `https://github.com/${repo}${dir ? `/tree/HEAD/${dir}` : ''}`;

/** The plugins that a list in a repository names, as far as they lie on GitHub. */
export function readList(repo: string, list: Manifest): PackageChoice[] {
  return (Array.isArray(list.plugins) ? (list.plugins as Manifest[]) : []).flatMap((p) => {
    const name = words(p?.name, 80);
    const source = p?.source as string | { source?: string; url?: string; repo?: string; path?: string } | undefined;
    const at = !source ? null
      : typeof source === 'string' ? ((dir) => (dir === null ? null : { repo, dir }))(within('', source))
        : ((there) => there && ((dir) => (dir === null ? null : { repo: there.repo, dir }))(within('', source.path || '')))(packageLink(String(source.repo || source.url || '')));
    return name && at ? [{ name, about: words(p.description, 300), kind: words(p.category, 40), link: linkOf(at.repo, at.dir), maker: at.repo.split('/')[0] }] : [];
  });
}

const VARIABLE = /\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}/;
/** Its settings, each as a field for the user. What stands there in full is the maker's own and no secret. */
function settings(given: unknown): PluginSetting[] {
  return Object.entries((given && typeof given === 'object' ? given : {}) as Record<string, unknown>).slice(0, 20).flatMap(([name, value]) => {
    if (!/^[A-Za-z_][\w-]{0,99}$/.test(name)) return [];
    const text = words(value, 300);
    const blank = VARIABLE.exec(text);
    return [blank ? { name, secret: true, required: !blank[2], description: text === blank[0] ? blank[1] : text } : { name, secret: false, required: false, value: text }];
  });
}
const packOf = (args: string[]) => args.find((a) => !a.startsWith('-')) || '';
const unpinned = (pack: string) => pack.replace(/(.)@[^@/]*$/, '$1');

/** One connection of a package: the reviewed plugin that it is, an entry to be checked, or why it stays out. */
export function readConnection(repo: string, name: string, given: Manifest): { entry: CatalogEntry; reviewed: boolean } | { why: string } {
  const url = words(given.url, 1000);
  const command = words(given.command, 300).replaceAll('\\', '/').split('/').at(-1)!.replace(/\.(cmd|exe)$/i, '');
  const args = many(given.args).slice(0, 40);
  if (JSON.stringify(given).includes('PLUGIN_ROOT') || (!url && ['node', 'python', 'python3', 'bash', 'sh', 'bun', 'deno', 'cmd', 'powershell', 'pwsh'].includes(command))) return { why: 'It starts a program from the package’s own files.' };
  const known = PLUGIN_CATALOG.find((c) => (url ? c.install.url === url.split('?')[0] : c.install.command === command && command && unpinned(packOf(c.install.args || [])) === unpinned(packOf(args))));
  if (known) return known.availability === 'available' ? { entry: known, reviewed: true } : { why: known.note || 'Milo cannot use it.' };
  const [owner] = repo.split('/');
  const base = {
    id: `package:io.github.${owner}/${skillId(name) || 'connection'}`, name: words(name, 60), publisher: owner, trust: 'community' as const, category: 'development' as const,
    description: `Part of the package ${repo}.`, homepage: `https://github.com/${repo}`, repository: `https://github.com/${repo}`,
    availability: 'available' as const, verified: { at: '', how: `Named in ${repo}. Not reviewed by Milo.` },
  };
  if (url) {
    if (/^(sse|ws)$/i.test(words(given.type, 20))) return { why: 'It connects in an old way that Milo does not use.' };
    if (!/^https:\/\//i.test(url) || VARIABLE.test(url)) return { why: VARIABLE.test(url) ? 'Its address has a blank that only you can fill in. Add it under Custom.' : 'Its address is not encrypted.' };
    const headers = settings(given.headers);
    return { reviewed: false, entry: { ...base, install: { transport: 'http', url, ...(headers.length ? { headers } : {}) }, auth: headers.some((h) => h.secret) ? 'api-key' : 'none', authNote: headers.length ? 'Its maker says what these are.' : 'No key is named. If it asks you to sign in, Milo opens its page in your browser.', capabilities: ['network'] } };
  }
  if (!['npx', 'uvx'].includes(command)) return { why: command ? `It starts “${command}”, a program that Milo does not know.` : 'It does not say what it connects to.' };
  const pack = packOf(args);
  if (!/^(@[\w.~-]+\/)?[\w.~-]+@\d[\w.+-]*$/.test(pack)) return { why: `It names no exact version of ${words(unpinned(pack), 80) || 'its program'}, so the program could change by itself.` };
  const env = settings(given.env);
  return { reviewed: false, entry: { ...base, install: { transport: 'stdio', command, args: command === 'npx' && !args.some((a) => a === '-y' || a === '--yes') ? ['-y', ...args] : args, ...(env.length ? { env } : {}) }, auth: env.some((e) => e.secret) ? 'api-key' : 'none', authNote: env.length ? `Settings it reads: ${env.map((e) => e.name).join(', ')}.` : 'No settings are named.', capabilities: ['network', 'execute-commands'], requires: command === 'npx' ? 'Node.js (npx)' : 'uv (uvx)' } };
}

/** Which files of a package are what. `texts`: the small files that say so. */
export function takeApart(repo: string, dir: string, tree: Blob[], face: Manifest, texts: { connections: Manifest[]; hooks: Manifest[] }) {
  const at = (place: string) => within(dir, place);
  const under = (places: string[], ends: RegExp) => {
    const roots = places.map(at).filter((p): p is string => p !== null);
    return tree.filter((f) => ends.test(f.path) && roots.some((r) => !r || f.path === r || f.path.startsWith(`${r}/`)));
  };
  const left: PackageView['left'] = [];
  const guides: FoundGuide[] = [];
  const seen = new Set<string>();
  const add = (kind: FoundGuide['kind'], file: Blob, name: string) => {
    const id = skillId(name);
    if (!id || seen.has(id) || guides.length >= MOST.guides) return;
    seen.add(id);
    guides.push({ kind, path: file.path, id });
  };
  const skills = under(['skills', ...many(face.skills)], /(^|\/)SKILL\.md$/);
  // A package may be one single guide.
  const alone = tree.find((f) => f.path === (dir ? `${dir}/SKILL.md` : 'SKILL.md'));
  for (const f of [...skills, ...(alone ? [alone] : [])]) add('skill', f, path.posix.basename(path.posix.dirname(f.path)) === '.' ? repo.split('/')[1] : path.posix.basename(path.posix.dirname(f.path)));
  const beside = (f: Blob) => !skills.some((s) => f.path.startsWith(`${path.posix.dirname(s.path)}/`)) && !/(^|\/)readme\.md$/i.test(f.path);
  for (const f of under(['commands', ...many(face.commands)], /\.md$/i).filter(beside)) add('command', f, path.posix.basename(f.path, '.md'));
  for (const f of under(['agents', ...many(face.agents)], /\.md$/i).filter(beside)) add('agent', f, path.posix.basename(f.path, '.md'));

  const connections: PackageView['connections'] = [];
  const entries: CatalogEntry[] = [];
  let own = false;
  for (const [name, given] of texts.connections.flatMap((c) => Object.entries((c.mcpServers || c.servers || c) as Record<string, Manifest>)).slice(0, MOST.connections)) {
    if (!given || typeof given !== 'object') continue;
    const made = readConnection(repo, name, given);
    if ('why' in made) {
      own ||= /own files/.test(made.why);
      left.push({ what: `The connection “${words(name, 60)}”`, why: made.why });
    } else if (!entries.some((e) => e.id === made.entry.id)) {
      entries.push(made.entry);
      connections.push({ id: made.entry.id, name: made.reviewed ? made.entry.name : words(name, 60), launch: made.entry.install.url || [made.entry.install.command, ...(made.entry.install.args || [])].join(' '), reviewed: made.reviewed, entry: made.entry });
    }
  }

  const events = [...new Set(texts.hooks.flatMap((h) => Object.keys((h.hooks && typeof h.hooks === 'object' ? h.hooks : h) as object)))].filter((e) => /^[A-Za-z]{3,40}$/.test(e));
  const hooks = events.length > 0 || Boolean(face.hooks);
  if (hooks) left.push({ what: 'Programs that start by themselves', why: `They would run on their own while an agent works${events.length ? ` (${events.slice(0, 6).join(', ')})` : ''}, past Milo’s approvals.` });
  const has = (place: string, field: string) => Boolean(face[field]) || tree.some((f) => f.path === at(place) || f.path.startsWith(`${at(place)}/`));
  if (has('monitors', 'monitors')) left.push({ what: 'Programs that watch in the background', why: 'They would run without anybody asking for them.' });
  if (tree.some((f) => f.path.startsWith(`${at('bin')}/`))) left.push({ what: 'Its own commands', why: 'They are programs that Milo cannot read for you.' });
  if (has('.lsp.json', 'lspServers')) left.push({ what: 'Language servers', why: 'They are programs that start by themselves.' });
  if (has('workflows', 'workflows')) left.push({ what: 'Workflows', why: 'Only Claude Code can run them. Milo has its own way to split work.' });
  if (has('output-styles', 'outputStyles')) left.push({ what: 'Ways of writing', why: 'They would change how an agent speaks to you. Set that in Milo.' });
  const pulls = Array.isArray(face.dependencies) ? (face.dependencies as unknown[]).map((d) => words(typeof d === 'string' ? d : (d as Manifest)?.name, 60)).filter(Boolean) : [];
  if (pulls.length) left.push({ what: `Other packages: ${pulls.slice(0, 8).join(', ')}`, why: 'Look at each one by itself.' });
  return { guides, connections, entries, left, hooks, own };
}

export class PluginPackages {
  private official: { at: number; list: Promise<PackageChoice[]> } | null = null;
  constructor(private deps: { repo: Repo; /** Kept until Milo closes, so that adding one takes exactly what was shown. */ remember: (entries: CatalogEntry[]) => void }) {}

  /** Anthropic's official list of packages, read from GitHub at most once a day. */
  list(): Promise<PackageChoice[]> {
    if (!this.official || Date.now() - this.official.at > DAY) {
      const list = this.deps.repo.raw(OFFICIAL, LIST, MOST.list, AbortSignal.timeout(LOOK_MS)).then((t) => readList(OFFICIAL, json(t)));
      this.official = { at: Date.now(), list };
      list.catch(() => (this.official = null));
    }
    return this.official.list;
  }

  /** Reads one, and changes nothing. A repository with several answers with their names. */
  async look(link: string): Promise<{ choices: PackageChoice[]; found: PackageView | null }> {
    const place = packageLink(link);
    if (!place) throw Error('Paste the address of a project on GitHub, such as github.com/name/project.');
    const { repo } = place;
    let { dir } = place;
    const signal = AbortSignal.timeout(LOOK_MS);
    const tree = await this.deps.repo.tree(repo, signal);
    const file = (name: string) => tree.find((f) => f.path === name);
    const read = async (name: string | null) => {
      const f = name === null ? undefined : file(name);
      return f && (f.size ?? 0) < 400_000 ? json(await this.deps.repo.text(repo, f, signal)) : {};
    };
    if (!dir && file(LIST)) {
      const choices = readList(repo, await read(LIST));
      if (choices.length > 1) return { choices, found: null };
      const only = choices[0] && packageLink(choices[0].link);
      if (only && only.repo.toLowerCase() === repo.toLowerCase()) dir = only.dir;
    }
    const in_ = (name: string) => (dir ? `${dir}/${name}` : name);
    const face = await read(in_(FACE));
    const from = async (field: string, usual: string) => {
      const given = face[field];
      const places = many(given);
      return [...(given && typeof given === 'object' && !Array.isArray(given) ? [given as Manifest] : []), ...(await Promise.all([...new Set([usual, ...places])].map((p) => read(within(dir, p)))))].filter((m) => Object.keys(m).length);
    };
    const [connections, hooks] = await Promise.all([from('mcpServers', '.mcp.json'), from('hooks', 'hooks/hooks.json')]);
    const parts = takeApart(repo, dir, tree, face, { connections, hooks });
    if (!parts.guides.length && !parts.connections.length && !parts.left.length) throw Error('Milo found no package there: no guides, no connections and no programs of one.');
    const guides = await this.deps.repo.guides(repo, tree, parts.guides, signal);
    this.deps.remember(parts.entries.filter((e) => e.trust === 'community'));
    const works = guides.length + parts.connections.length > 0;
    const heart = parts.hooks || parts.own;
    return {
      choices: [],
      found: {
        name: words(face.displayName, 80) || words(face.name, 80) || (dir ? path.posix.basename(dir) : repo.split('/')[1]), about: words(face.description, 400), version: words(face.version, 40), source: repo, link: linkOf(repo, dir),
        guides, connections: parts.connections, left: parts.left,
        note: !works ? (heart ? 'This one works through programs that start by themselves, so it does not work in Milo.' : 'Nothing in it works in Milo.')
          : parts.own ? 'This one works mainly through programs of its own, which Milo leaves out. Its guides may lead to them, so expect only part of it to work.'
            : parts.hooks ? 'Its guides work without the programs that start by themselves. You choose the guides you want, and Milo picks the ones that fit a project.' : '',
      },
    };
  }
}
