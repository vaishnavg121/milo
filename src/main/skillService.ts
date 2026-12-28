import { createHash } from 'node:crypto';
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { inspectSkill, isCode, isDisguised, readSkill, skillId, SKILL_LIMITS, type PlanSkill, type Skill, type SkillsView, type SkillText } from '../shared/skills';
import type { Repository } from './database';

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
type Entry = { path: string; size: number; sha: string };
/** A skill that a search found. Only its SKILL.md is read until the primary agent chooses it. */
export type FoundSkill = Skill & { text: string; repo: string; dir: string; entries: Entry[] };
export type SkillOffer = Skill & { /** Its sections, so it can be judged without reading all of it. */ parts: string[] };
/** What an agent gets of a skill. */
export type GivenSkill = { id: string; name: string; path: string; text: string; files: string[]; leftOut: boolean };

const DIRECTORY = 'https://skills.sh';
/** Its open list, made for tools and without a key. The security grade stands only on each skill's own page. */
const GRADED = 'https://www.skillsdirectory.com';
const API = 'https://api.github.com';
const RAW = 'https://raw.githubusercontent.com';
const FOLDERS = 'skills.folders';
const OFF = 'skills.off';
const MAIN = 'SKILL.md';
/** One search takes no longer than this in all: a plan never waits for a slow site. */
const SEARCH_MS = 25_000;
const MOST = { text: 200_000, file: 300_000, files: 60, bytes: 1_500_000, ownFiles: 300, ownBytes: 8_000_000, skills: 200, json: 12_000_000 };
/** Skills hardly anybody uses are not worth a stranger's instructions in the project. */
const LEAST_INSTALLS = 100;
const LEAST_STARS = 50;
/** From each place for one search: GitHub answers only 60 questions an hour. */
const EACH = 4;
/** So many are tried for that: lists still name repositories that are gone. */
const TRIED = 8;
/** How long Milo goes by what GitHub last said about a repository. */
const DAY = 24 * 3600_000;
/** From the internet Milo takes texts, data and code to read, and nothing that is only a program. */
const TEXT = /\.(md|mdx|txt|json|jsonc|ya?ml|toml|csv|tsv|html?|css|scss|svg|xml|glsl|frag|vert|sql|graphql|m?[jt]sx?|cjs|cts|vue|svelte|py|sh|bash|ps1|rb|go|rs|lua)$|(^|\/)(license|notice)$/i;
const REPO = /^[A-Za-z0-9][\w-]{0,38}\/[\w.-]{1,100}$/;
const fromGitHub = (source: string) => REPO.test(source) && !source.includes('..');
const HOMES = ['.claude/skills', '.agents/skills', '.codex/skills', '.config/opencode/skills'];

const results = z.object({ skills: z.array(z.object({ id: z.string().max(400).catch(''), skillId: z.string().max(200).nullish().catch(null), name: z.string().max(200), source: z.string().max(200).catch(''), installs: z.number().nullish().catch(null) }).nullable().catch(null)) });
const graded = z.object({ skills: z.array(z.object({ name: z.string().max(200), slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,250}$/), repository: z.string().max(200), stars: z.number().nullish().catch(null) }).nullable().catch(null)) });
const tree = z.object({ tree: z.array(z.object({ path: z.string(), mode: z.string(), type: z.string(), sha: z.string(), size: z.number().optional() })) });

type Files = z.infer<typeof tree>['tree'];
/** What GitHub said about a repository; `tree` is null when it is gone. */
type Looked = { at: number; tree: Files | null };
const GONE = 'its repository is gone';
const CHANGED = 'changed while Milo read it';

/** Only plain names inside the skill's own folder, also on Windows. */
const safe = (file: string) =>
  file.length < 200 && !/[\\:*?"<>|\u0000-\u001f]/.test(file) && file.split('/').every((p) => p && p !== '.' && p !== '..' && !/[ .]$/.test(p) && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p) && !/^\.(git|env)/i.test(p));
const parts = (body: string) => [...body.replace(/```[\s\S]*?```/g, '').matchAll(/^#{1,3}\s+(.{2,70})$/gm)].map((m) => m[1].trim()).slice(0, 8);

/** Every file of a skill on this computer, links left out. */
function filesOf(dir: string) {
  const files: { path: string; size: number }[] = [];
  const folders = [''];
  while (folders.length && files.length < MOST.ownFiles) {
    const at = folders.shift()!;
    for (const e of readdirSync(path.join(dir, at), { withFileTypes: true })) {
      const name = at ? `${at}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!/^(\.git|node_modules)$/.test(e.name)) folders.push(name);
      } else if (e.isFile() && files.length < MOST.ownFiles) files.push({ path: name, size: statSync(path.join(dir, name)).size });
    }
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
}
function hashOf(dir: string) {
  const hash = createHash('sha256');
  for (const f of filesOf(dir)) if (f.path !== 'milo.json') hash.update(`${f.path}\0${f.size}\0`).update(readFileSync(path.join(dir, f.path)));
  return hash.digest('hex');
}
const realFolder = (dir: string) => {
  try {
    const real = realpathSync(dir);
    return statSync(real).isDirectory() ? real : null;
  } catch {
    return null;
  }
};
/** A long file is read only as far as it is shown. */
function start(file: string, max: number) {
  const fd = openSync(file, 'r');
  try {
    const buffer = Buffer.alloc(max);
    return buffer.toString('utf8', 0, readSync(fd, buffer, 0, max, 0));
  } finally {
    closeSync(fd);
  }
}

/**
 * Finds skills, keeps the ones the user approved, and hands copies to agents. Milo only reads and copies skills: it
 * never runs anything of them. Searches send the search words and nothing else, to two public directories and GitHub.
 */
export class SkillService {
  private searches = new Map<string, Promise<FoundSkill[]>>();
  private repos = new Map<string, { at: number; tree: Promise<Files> }>();
  private found = new Map<string, FoundSkill>();
  /** Until then GitHub answers no more questions about repositories. */
  private shut = 0;

  constructor(private repo: Repository, private deps: { root: string; home: string | null; fetch: Fetch }) {}

  // ---------- skills on this computer ----------

  private kept(id: string) {
    return path.join(this.deps.root, 'approved', id);
  }
  /** Proposed in a plan of this conversation and not approved yet. */
  private staged(chatId: string, id: string) {
    return path.join(this.deps.root, 'proposed', chatId.replace(/[^\w-]/g, ''), id);
  }
  /** The places in a chosen folder where skills usually are. */
  private places(folder: string) {
    return [folder, ...['.claude/skills', '.agents/skills', 'skills'].map((p) => path.join(folder, p))];
  }
  private in(place: string): { id: string; dir: string }[] {
    try {
      return readdirSync(place)
        .filter((n) => !n.startsWith('.') && n !== 'node_modules')
        .slice(0, 2000)
        .map((n) => ({ id: skillId(n), dir: realFolder(path.join(place, n)) }))
        .filter((s): s is { id: string; dir: string } => Boolean(s.id && s.dir && existsSync(path.join(s.dir, MAIN))));
    } catch {
      return [];
    }
  }
  /** Nearest first: the project's own, the user's folders, their home folder, then what they approved before. */
  private all(project: string | null) {
    const out = new Map<string, { id: string; dir: string; origin: Skill['origin']; source: string }>();
    const take = (places: string[], origin: Skill['origin'], source: string) => {
      for (const place of places) for (const s of this.in(place)) if (!out.has(s.id) && out.size < MOST.skills) out.set(s.id, { ...s, origin, source });
    };
    if (project) take(this.places(project).slice(1, 3), 'own', 'This project');
    for (const f of this.folders()) take(this.places(f), 'own', path.basename(f) || f);
    if (this.deps.home) for (const h of HOMES) take([path.join(this.deps.home, h)], 'own', `~/${h}`);
    take([path.join(this.deps.root, 'approved')], 'approved', 'Approved before');
    return out;
  }
  private describe(id: string, dir: string, origin: Skill['origin'], source: string): SkillOffer | null {
    try {
      const text = start(path.join(dir, MAIN), MOST.text);
      const { name, about, body } = readSkill(text);
      let saved: Partial<Skill> = {};
      if (origin !== 'own') saved = JSON.parse(readFileSync(path.join(dir, 'milo.json'), 'utf8'));
      return {
        id, name: name || id, about, origin, source: saved.source || source, url: saved.url || null, installs: saved.installs ?? null, ...(saved.stars ? { stars: saved.stars } : {}), ...(saved.grade !== undefined ? { grade: saved.grade } : {}),
        code: filesOf(dir).filter((f) => isCode(f.path)).length, ...inspectSkill(text), parts: parts(body),
      };
    } catch {
      return null;
    }
  }
  private folders() {
    return this.repo.setting<string[]>(FOLDERS, []);
  }

  /** Skills that agents may use here without a search. */
  list(project: string | null): SkillOffer[] {
    const off = this.repo.setting<string[]>(OFF, []);
    return [...this.all(project).values()].filter((s) => !off.includes(s.id)).map((s) => this.describe(s.id, s.dir, s.origin, s.source)).filter((s) => s !== null);
  }

  view(): SkillsView {
    const off = this.repo.setting<string[]>(OFF, []);
    return {
      folders: this.folders().map((f) => ({ path: f, count: new Set(this.places(f).flatMap((p) => this.in(p)).map((s) => s.id)).size })),
      skills: [...this.all(null).values()].map((s) => this.describe(s.id, s.dir, s.origin, s.source)).filter((s) => s !== null).map(({ parts: _parts, ...s }) => ({ ...s, on: !off.includes(s.id) })),
    };
  }
  addFolder(folder: string) {
    if (!this.places(folder).some((p) => this.in(p).length)) throw Error('There are no skills in this folder. A skill is a folder with a SKILL.md file in it.');
    this.repo.saveSetting(FOLDERS, [...new Set([...this.folders(), folder])]);
    return this.view();
  }
  removeFolder(folder: string) {
    this.repo.saveSetting(FOLDERS, this.folders().filter((f) => f !== folder));
    return this.view();
  }
  set(id: string, on: boolean) {
    const off = this.repo.setting<string[]>(OFF, []).filter((x) => x !== id);
    this.repo.saveSetting(OFF, on ? off : [...off, id]);
    return this.view();
  }
  /** Only Milo's own copy: a skill in a folder of the user's is never deleted. */
  remove(id: string) {
    if (skillId(id) !== id || !existsSync(path.join(this.kept(id), 'milo.json'))) throw Error('This skill is in a folder of yours. Remove the folder from the list, or switch the skill off.');
    rmSync(this.kept(id), { recursive: true, force: true });
    return this.set(id, true);
  }

  private dir(id: string, project: string | null, chatId: string | null) {
    if (skillId(id) !== id) return null;
    const staged = chatId && this.staged(chatId, id);
    // What a plan proposes comes first: that is what the user is asked about.
    return staged && existsSync(path.join(staged, MAIN)) ? staged : this.all(project).get(id)?.dir || null;
  }
  text(id: string, project: string | null, chatId: string | null): SkillText {
    const dir = this.dir(id, project, chatId);
    if (!dir) throw Error('This skill is not there any more.');
    const text = start(path.join(dir, MAIN), MOST.text);
    return { name: readSkill(text).name || id, text, files: filesOf(dir).filter((f) => f.path !== 'milo.json').map((f) => ({ ...f, code: isCode(f.path) })) };
  }

  // ---------- skills on the internet ----------

  private async get(url: string, max: number, signal: AbortSignal) {
    const response = await this.deps.fetch(url, { signal, redirect: 'error', credentials: 'omit', headers: { Accept: '*/*' } });
    if (response.status === 403 || response.status === 429) {
      const reset = Number(response.headers.get('x-ratelimit-remaining') === '0' && response.headers.get('x-ratelimit-reset')) * 1000;
      if (url.startsWith(API) && reset > Date.now() && reset < Date.now() + 2 * 3600_000) throw this.closed((this.shut = reset));
      throw Error('it allows no more requests right now');
    }
    if (!response.ok) throw Object.assign(Error(`it answered ${response.status}`), { status: response.status });
    if (Number(response.headers.get('content-length')) > max) throw Error('its answer is too large');
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      if ((size += chunk.length) > max) throw Error('its answer is too large');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  private closed(until: number) {
    return Object.assign(Error(`GitHub answers no more questions until ${new Date(until).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`), { shut: true });
  }
  /** The files of a repository that belong to skills. Asked once a day, also across restarts. */
  private files(repo: string, signal: AbortSignal, fresh = false) {
    const key = repo.toLowerCase();
    const known = this.repos.get(key);
    if (!fresh && known && Date.now() - known.at < DAY) return known.tree;
    const reading = this.readFiles(repo, path.join(this.deps.root, 'looked', `${key.replace('/', '__')}.json`), signal, fresh);
    this.repos.set(key, { at: Date.now(), tree: reading });
    reading.catch(() => this.repos.delete(key));
    return reading;
  }
  private async readFiles(repo: string, kept: string, signal: AbortSignal, fresh: boolean): Promise<Files> {
    const before = fresh ? null : ((await readFile(kept, 'utf8').then(JSON.parse).catch(() => null)) as Looked | null);
    const shut = this.shut > Date.now();
    // Older knowledge is better than none: each file is compared with it before it is used.
    if (before && before.at <= Date.now() && (Date.now() - before.at < DAY || (shut && before.tree))) {
      if (!before.tree) throw Error(GONE);
      return before.tree;
    }
    if (shut) throw this.closed(this.shut);
    const keep = async (files: Files | null) => {
      await mkdir(path.dirname(kept), { recursive: true });
      await writeFile(kept, JSON.stringify({ at: Date.now(), tree: files } satisfies Looked));
    };
    try {
      const all = tree.parse(JSON.parse((await this.get(`${API}/repos/${repo}/git/trees/HEAD?recursive=1`, MOST.json, signal)).toString('utf8'))).tree.filter((e) => e.type === 'blob' && e.mode !== '120000');
      const dirs = new Set(all.filter((e) => path.posix.basename(e.path) === MAIN).map((e) => path.posix.dirname(e.path)));
      // A large repository has tens of thousands of files, and only those of its skills matter here.
      const files = all.filter((e) => {
        for (let at = path.posix.dirname(e.path); ; at = path.posix.dirname(at)) {
          if (dirs.has(at)) return at !== '.' || path.posix.basename(e.path) === MAIN;
          if (at === '.') return false;
        }
      });
      await keep(files).catch(() => {});
      return files;
    } catch (e) {
      if ((e as { status?: number }).status !== 404) throw e;
      await keep(null).catch(() => {});
      throw Error(GONE);
    }
  }
  /** A file exactly as GitHub lists it: one that changed since then is not taken. */
  private async file(repo: string, name: string, sha: string, max: number, signal: AbortSignal) {
    const data = await this.get(`${RAW}/${repo}/HEAD/${name.split('/').map(encodeURIComponent).join('/')}`, max, signal);
    if (createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex') !== sha) throw Error(`${name} ${CHANGED}`);
    return data;
  }
  private async look(repo: string, name: string, installs: number | null, signal: AbortSignal): Promise<FoundSkill | null> {
    // What Milo remembers of a repository can be a day old: when a file is not the listed one, it asks again, once.
    return this.lookAt(await this.files(repo, signal), repo, name, installs, signal).catch(async (e: Error) => {
      if (!e.message.endsWith(CHANGED)) throw e;
      return this.lookAt(await this.files(repo, signal, true), repo, name, installs, signal);
    });
  }
  private async lookAt(all: Files, repo: string, name: string, installs: number | null, signal: AbortSignal): Promise<FoundSkill | null> {
    const id = skillId(name);
    const mains = all.filter((e) => path.posix.basename(e.path) === MAIN).map((e) => ({ e, folder: skillId(path.posix.basename(path.posix.dirname(e.path)) === '.' ? repo.split('/')[1] : path.posix.basename(path.posix.dirname(e.path))) }));
    // Some repositories name the folder a little differently from the skill in it.
    const near = [...mains.filter((m) => m.folder === id), ...mains.filter((m) => m.folder !== id && (id.endsWith(m.folder) || m.folder.endsWith(id)))].slice(0, 3);
    for (const { e, folder } of near) {
      if ((e.size ?? 0) > MOST.text) continue;
      const text = (await this.file(repo, e.path, e.sha, MOST.text, signal)).toString('utf8');
      const skill = readSkill(text);
      if ((skillId(skill.name) !== id && folder !== id) || !skill.about || isDisguised(text)) continue;
      const dir = path.posix.dirname(e.path) === '.' ? '' : `${path.posix.dirname(e.path)}/`;
      // A skill at the top of a repository would bring the whole repository along.
      const entries = all.filter((x) => (dir ? x.path.startsWith(dir) : x === e)).map((x) => ({ path: x.path.slice(dir.length), size: x.size ?? 0, sha: x.sha }));
      return {
        id, name: skill.name || name, about: skill.about, origin: 'online', source: repo, url: `https://github.com/${repo}/tree/HEAD/${dir.replace(/\/$/, '')}`, installs,
        code: entries.filter((x) => isCode(x.path)).length, ...inspectSkill(text), text, repo, dir, entries,
      };
    }
    return null;
  }

  /** Skills for these words that Milo does not have yet. A search that fails is no reason to stop: the plan goes on. */
  async search(words: string[], known: string[]): Promise<{ offers: SkillOffer[]; problem: string }> {
    const wanted = [...new Set(words.map((w) => w.trim().replace(/\s+/g, ' ')).filter((w) => w.length > 1))].slice(0, SKILL_LIMITS.words);
    let problem = '';
    const lists = await Promise.all(wanted.map((w) => this.one(w).catch((e: Error) => ((problem = e.name === 'TimeoutError' || e.name === 'AbortError' ? 'it took too long' : e.message.split('\n')[0].slice(0, 160)), []))));
    const offers = new Map<string, FoundSkill>();
    // Each search gets its turn, so one with many results does not crowd out the others.
    for (let i = 0; i < 10; i++) for (const list of lists) if (list[i] && !known.includes(list[i].id) && !offers.has(list[i].id) && offers.size < SKILL_LIMITS.offers) offers.set(list[i].id, list[i]);
    for (const s of offers.values()) this.found.set(s.id, s);
    return { offers: [...offers.values()].map(({ text, repo: _repo, dir: _dir, entries: _entries, ...s }) => ({ ...s, parts: parts(readSkill(text).body) })), problem: offers.size ? '' : problem };
  }
  /** skills.sh: what people install. */
  private async installed(words: string, signal: AbortSignal) {
    const answer = results.parse(JSON.parse((await this.get(`${DIRECTORY}/api/search?q=${encodeURIComponent(words)}&limit=20`, 2_000_000, signal)).toString('utf8')));
    const listed = answer.skills.filter((s) => s !== null).map((s) => ({ ...s, source: s.source || s.id.split('/').slice(0, -1).join('/') })).filter((s) => fromGitHub(s.source) && skillId(s.name) && (s.installs ?? 0) >= LEAST_INSTALLS).slice(0, TRIED);
    return this.read(listed.map((s) => () => this.look(s.source, s.skillId || s.name, s.installs ?? null, signal)));
  }
  /** Skills Directory: scanned for what could harm. Whatever it grades below B is not offered. */
  private async graded(words: string, signal: AbortSignal) {
    const answer = graded.parse(JSON.parse((await this.get(`${GRADED}/api/registry?q=${encodeURIComponent(words)}&limit=20`, 2_000_000, signal)).toString('utf8')));
    const listed = answer.skills.filter((s) => s !== null).filter((s) => fromGitHub(s.repository) && skillId(s.name) && (s.stars ?? 0) >= LEAST_STARS)
      // A collection that has the words everywhere must not fill the whole list.
      .filter((s, i, all) => all.slice(0, i).filter((x) => x.repository === s.repository).length < 2).slice(0, TRIED);
    return this.read(listed.map((s) => async () => {
      const grade = await this.grade(s.slug, signal);
      if (grade && !['A', 'B'].includes(grade)) return null;
      const skill = await this.look(s.repository, s.name, null, signal);
      return skill && { ...skill, stars: s.stars ?? null, grade };
    }));
  }
  /** The first few that can be read: in place of one that is gone or does not fit, the next is tried. */
  private async read(work: (() => Promise<FoundSkill | null>)[]) {
    let failed: Error | null = null;
    const waiting = [...work];
    const good = (await Promise.all(Array.from({ length: EACH }, async () => {
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        const skill = await next().catch((e: Error) => ((failed = e), null));
        if (skill) return skill;
      }
      return null;
    }))).filter((s) => s !== null);
    if (!good.length && failed) throw failed;
    return good;
  }
  /** The title of a skill's page names the grade. Null when it cannot be read there. */
  private async grade(slug: string, signal: AbortSignal) {
    const page = await this.get(`${GRADED}/skills/${slug}`, 2_000_000, signal).catch(() => null);
    return /<title>[^<]*\(Grade ([A-F])\)/.exec(page?.toString('utf8') || '')?.[1] ?? null;
  }
  private one(words: string) {
    const key = words.toLowerCase();
    const known = this.searches.get(key);
    if (known) return known;
    const searching = (async () => {
      const signal = AbortSignal.timeout(SEARCH_MS);
      const places = await Promise.allSettled([this.installed(words, signal), this.graded(words, signal)]);
      const good = places.map((p) => (p.status === 'fulfilled' ? p.value : []));
      const all: FoundSkill[] = [];
      for (let i = 0; i < EACH; i++) for (const s of good.flatMap((list) => list[i] || [])) {
        const twin = all.find((x) => x.id === s.id);
        if (!twin) all.push(s);
        // Both places list the same skill: what each knows about it is worth showing.
        else if (twin.source.toLowerCase() === s.source.toLowerCase()) Object.assign(twin, { installs: twin.installs ?? s.installs, stars: twin.stars ?? s.stars, grade: twin.grade ?? s.grade });
      }
      const failed = places.find((p) => p.status === 'rejected');
      if (!all.length && failed) throw failed.reason;
      return all;
    })();
    this.searches.set(key, searching);
    searching.catch(() => this.searches.delete(key));
    return searching;
  }

  /** What a search found under this name, without its text. */
  offered(id: string): Skill | null {
    const s = this.found.get(id);
    if (!s) return null;
    const { text: _text, repo: _repo, dir: _dir, entries: _entries, ...skill } = s;
    return skill;
  }

  /** Downloads a chosen skill, so that the user sees exactly what would be used. Nothing of it reaches an agent yet. */
  async propose(chatId: string, id: string): Promise<{ hash: string; code: number; notes: string[]; risky: boolean }> {
    const s = this.found.get(id);
    if (!s) throw Error('it was not found again');
    const signal = AbortSignal.timeout(SEARCH_MS);
    return this.download(chatId, s, signal).catch(async (e: Error) => {
      if (!e.message.endsWith(CHANGED)) throw e;
      const now = await this.lookAt(await this.files(s.repo, signal, true), s.repo, s.id, s.installs, signal);
      if (!now) throw e;
      const again = { ...now, id, stars: s.stars, grade: s.grade };
      this.found.set(id, again);
      return this.download(chatId, again, signal);
    });
  }
  private async download(chatId: string, s: FoundSkill, signal: AbortSignal) {
    const { id } = s;
    let size = 0;
    const wanted = s.entries
      .filter((e) => safe(e.path) && TEXT.test(e.path) && e.size <= MOST.file && e.path !== 'milo.json')
      .sort((a, b) => Number(b.path === MAIN) - Number(a.path === MAIN) || a.path.split('/').length - b.path.split('/').length || a.size - b.size)
      .filter((e) => (size += e.size) <= MOST.bytes)
      .slice(0, MOST.files);
    const files = new Map<string, Buffer>([[MAIN, Buffer.from(s.text)]]);
    const rest = wanted.filter((e) => e.path !== MAIN);
    while (rest.length) await Promise.all(rest.splice(0, 8).map(async (e) => void files.set(e.path, await this.file(s.repo, s.dir + e.path, e.sha, MOST.file, signal))));
    // The files beside it are instructions as well.
    const texts = [...files].filter(([f]) => !isCode(f)).map(([, b]) => b.toString('utf8'));
    if (texts.some(isDisguised)) throw Error('it hides characters that you could not see');
    const seen = inspectSkill(texts.join('\n'));
    const missing = s.entries.length - files.size;
    const notes = [...seen.notes, ...(missing > 0 ? [`${missing} of its files ${missing === 1 ? 'is' : 'are'} left out: too large, or not text.`] : [])];
    const dir = this.staged(chatId, id);
    rmSync(dir, { recursive: true, force: true });
    for (const [name, data] of files) {
      const file = path.join(dir, name);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, data);
    }
    writeFileSync(path.join(dir, 'milo.json'), JSON.stringify({ source: s.source, url: s.url, installs: s.installs, stars: s.stars, grade: s.grade, at: new Date().toISOString() }));
    return { hash: hashOf(dir), code: [...files.keys()].filter(isCode).length, notes, risky: seen.risky };
  }
  /** The user approved the plan: what they saw is kept for this and later projects. */
  keep(chatId: string, id: string, hash: string) {
    const from = this.staged(chatId, id);
    if (skillId(id) !== id || !existsSync(path.join(from, MAIN))) {
      if (existsSync(path.join(this.kept(id), MAIN))) return;
      throw Error('its files are gone');
    }
    if (hashOf(from) !== hash) throw Error('its files changed after you saw them');
    const to = this.kept(id);
    const next = `${to}.new`;
    rmSync(next, { recursive: true, force: true });
    cpSync(from, next, { recursive: true });
    rmSync(to, { recursive: true, force: true });
    renameSync(next, to);
  }
  /** What was proposed in this conversation and not approved. */
  drop(chatId: string) {
    rmSync(path.dirname(this.staged(chatId, 'x')), { recursive: true, force: true });
  }

  /** Copies a skill to where an agent works. `.milo` ignores itself in Git and is never part of the product. */
  async give(skill: Pick<PlanSkill, 'id' | 'scripts'>, project: string | null, place: string): Promise<GivenSkill | null> {
    const dir = this.dir(skill.id, project, null);
    if (!dir) return null;
    const all = filesOf(dir).filter((f) => f.path !== 'milo.json');
    let size = 0;
    const files = all.filter((f) => (skill.scripts || !isCode(f.path)) && (f.path === MAIN || (size += f.size) <= MOST.ownBytes));
    const base = path.join(place, '.milo');
    const to = path.join(base, 'skills', skill.id);
    // A link in the project must not lead Milo to write somewhere else.
    for (const p of [base, path.join(base, 'skills'), to]) if ((await lstat(p).catch(() => null))?.isSymbolicLink()) throw Error('A link is in the way.');
    await mkdir(to, { recursive: true });
    const root = await realpath(to);
    await writeFile(path.join(base, '.gitignore'), '*\n');
    for (const f of files) {
      const file = path.join(to, ...f.path.split('/'));
      await mkdir(path.dirname(file), { recursive: true });
      const inside = path.relative(root, await realpath(path.dirname(file)));
      if (inside.startsWith('..') || path.isAbsolute(inside) || (await lstat(file).catch(() => null))?.isSymbolicLink()) throw Error('A link is in the way.');
      await writeFile(file, await readFile(path.join(dir, f.path)));
    }
    const read = readSkill(await readFile(path.join(dir, MAIN), 'utf8'));
    return { id: skill.id, name: read.name || skill.id, path: `.milo/skills/${skill.id}`, text: read.body, files: files.map((f) => f.path).filter((f) => f !== MAIN), leftOut: files.length < all.length };
  }
}
