import { createHash } from 'node:crypto';
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { guideDiff, inspectSkill, isCode, isDisguised, readSkill, skillId, SKILL_LIMITS, type DroppedSkill, type FetchedSkill, type PlanSkill, type Skill, type SkillNews, type SkillPlace, type SkillsView, type SkillText, type SkillUpdate } from '../shared/skills';
import { entryOf, fitting, heldBack, kindsOf, pickFor, type Around } from './catalogue';
import { repoOf } from '../shared/catalogue';
import { LOOKED_THROUGH } from '../shared/skillWork';
import type { Repository } from './database';
import { borrowedName, checkFiles, knownMaker, type SkillFile } from './skillCheck';
import { blocksOf, chosenBlocks, cutByRules, LONG, shortRequest, textOf, type Block } from './skillForm';
import { needOf, type ReaderNote } from './skillReader';

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
type Entry = { path: string; size: number; sha: string };
/** A skill that a search found. Only its SKILL.md is read until the primary agent chooses it. */
export type FoundSkill = Skill & { text: string; repo: string; dir: string; entries: Entry[]; /** The version it was read from, when that is not the newest. */ at?: string };
/** A guide in a package for coding agents. A command or a helper agent is one text, and becomes a skill of its own. */
export type FoundGuide = { kind: 'skill' | 'command' | 'agent'; path: string; id: string };
/** One line of a public list. Nothing of the skill itself is loaded yet. */
type Listed = Pick<Skill, 'id' | 'name' | 'source' | 'installs' | 'stars' | 'grade'> & { /** Its page in Skills Directory, which names the grade. */ slug?: string; /** From Milo's catalogue: 2 when it leads its job there. */ pick?: number; /** The version that was looked through. */ at?: string };
export type SkillOffer = Skill & { /** Its sections, so it can be judged without reading all of it. */ parts: string[]; /** Exactly the files that were checked. Only for one from the internet. */ hash?: string };
/** Has a model read a skill. Null: no model that can be trusted with it is there. */
export type ReadSkill = (skill: { name: string; files: SkillFile[] }, need: string) => Promise<{ note: ReaderNote; by: string } | null>;
/** What an agent gets of a skill. */
export type GivenSkill = {
  id: string; name: string; path: string; text: string; files: string[];
  /** Files that this agent does not get, such as scripts. */
  leftOut: string[];
  /** The same guide with parts left out, for a small or free model. Only of a long one. */
  short?: string;
};

const DIRECTORY = 'https://skills.sh';
/** Its open list, made for tools and without a key. The security grade stands only on each skill's own page. */
const GRADED = 'https://www.skillsdirectory.com';
/** What the security scanners of skills.sh said. Made for its own installer, open and without a key. */
const AUDITS = 'https://add-skill.vercel.sh/audit';
const API = 'https://api.github.com';
const RAW = 'https://raw.githubusercontent.com';
const FOLDERS = 'skills.folders';
const OFF = 'skills.off';
/** Skills with doubts that the user switched on all the same, with the files as they were then. */
const TRUSTED = 'skills.trusted';
/** With fewer results than this, the search is made again with plainer words. */
const ENOUGH = 3;
/** Alone these say nothing about the work. */
const TOO_PLAIN = /^(apps?|bots?|posts?|pages?|writing|extensions?|models?|review|design|analysis|work|tools?|projects?|media)$/i;
const QUICK = 'skills.quick';
/** The files of each approved skill, as they were when the user said yes. */
const HASHES = 'skills.hashes';
/** Which parts of a long guide stay for a small model, by the hash of its text. */
const SHORTER = 'skills.shorter';
const USED = 'skills.used';
/** Where each skill was used last, without the names of the conversations: those can change. */
const PLACES = 'skills.places';
type Place = Omit<SkillPlace, 'title'>;
const MOST_PLACES = 12;
const NEWS = 'skills.news';
type News = { at: string; problem: string; list: SkillNews[] };
/** Where the page for skills keeps what is being read, apart from every conversation. */
const PAGE = 'skills-page';
const NEWER = 'skills-newer';
const REFUSED = 'Milo does not use this skill.';
const MAIN = 'SKILL.md';
/** One search takes no longer than this in all: a plan never waits for a slow site. */
const SEARCH_MS = 25_000;
const MOST = { text: 200_000, file: 300_000, files: 60, bytes: 1_500_000, ownFiles: 300, ownBytes: 8_000_000, skills: 200, json: 12_000_000 };
/** Skills hardly anybody uses are not worth a stranger's instructions in the project. */
const LEAST_INSTALLS = 100;
const LEAST_STARS = 50;
/** From each place for one search, with some in reserve for those that do not pass. GitHub answers only 60 questions an hour. */
const EACH = 6;
/** So many are tried for that: lists still name repositories that are gone. */
const TRIED = 10;
/** How long Milo goes by what GitHub last said about a repository. */
const DAY = 24 * 3600_000;
/** Finding, checking and reading together take no longer than this. What is not done by then is not used. */
const CHOOSE_MS = 5 * 60_000;
/** Notes of a model are read again when what it is asked changes. */
const NOTES = 1;
/** From the internet Milo takes texts, data and code to read, and nothing that is only a program. */
const TEXT = /\.(md|mdx|txt|json|jsonc|ya?ml|toml|csv|tsv|html?|css|scss|svg|xml|glsl|frag|vert|sql|graphql|m?[jt]sx?|cjs|cts|vue|svelte|py|sh|bash|ps1|rb|go|rs|lua)$|(^|\/)(license|notice)$/i;
const REPO = /^[A-Za-z0-9][\w-]{0,38}\/[\w.-]{1,100}$/;
const fromGitHub = (source: string) => REPO.test(source) && !source.includes('..');
const HOMES = ['.claude/skills', '.agents/skills', '.codex/skills', '.config/opencode/skills'];

const results = z.object({ skills: z.array(z.object({ id: z.string().max(400).catch(''), skillId: z.string().max(200).nullish().catch(null), name: z.string().max(200), source: z.string().max(200).catch(''), installs: z.number().nullish().catch(null) }).nullable().catch(null)) });
const graded = z.object({ skills: z.array(z.object({ name: z.string().max(200), slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,250}$/), repository: z.string().max(200), stars: z.number().nullish().catch(null) }).nullable().catch(null)) });
const tree = z.object({ tree: z.array(z.object({ path: z.string(), mode: z.string(), type: z.string(), sha: z.string(), size: z.number().optional() })) });

const about = z.object({ created_at: z.string(), pushed_at: z.string().nullish().catch(null) });
type About = { at: number; created: string; pushed: string | null };
const audits = z.record(z.string(), z.record(z.string(), z.object({ risk: z.string() }).nullable().catch(null)).catch({}));
type Files = z.infer<typeof tree>['tree'];
/** What GitHub said about a repository; `tree` is null when it is gone. */
type Looked = { at: number; tree: Files | null };
const GONE = 'its repository is gone';
const CHANGED = 'changed while Milo read it';

/** Only plain names inside the skill's own folder, also on Windows. */
const safe = (file: string) =>
  file.length < 200 && !/[\\:*?"<>|\u0000-\u001f]/.test(file) && file.split('/').every((p) => p && p !== '.' && p !== '..' && !/[ .]$/.test(p) && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p) && !/^\.(git|env)/i.test(p));
type Shorter = Record<string, { keep: number[]; by: string }>;
const shortKey = (body: string) => createHash('sha256').update(body).digest('hex').slice(0, 32);
const why = (e: Error) => (e.name === 'TimeoutError' || e.name === 'AbortError' ? 'it took too long' : e.message.split('\n')[0].slice(0, 160));
/** Who made it counts most, then how many people use it, roughly: a list with a few more is not better. */
const worth = (s: Pick<Skill, 'source' | 'installs' | 'stars'>) => (knownMaker(s.source) ? 100 : 0) + Math.floor(Math.log10(1 + Math.max(s.installs ?? 0, s.stars ?? 0)));
/** Which of a search to look at first: what its name says about the work, then who made it and how many use it. */
const near = (need: string, s: Listed) => {
  const has = new Set(s.name.toLowerCase().split(/[^a-z0-9]+/));
  const words = [...new Set(need.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1))];
  const fits = words.filter((w) => has.has(w) || has.has(w.replace(/s$/, '')) || has.has(`${w}s`)).length / (words.length || 1);
  return fits * 4 + (s.pick || 0) * 1.5 + (knownMaker(s.source) ? 2 : 0) + Math.log10(1 + Math.max(s.installs ?? 0, s.stars ?? 0)) / 2;
};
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
/** The files of a skill on GitHub that Milo loads. */
function wantedOf(entries: Entry[]) {
  let size = 0;
  return entries
    .filter((e) => safe(e.path) && TEXT.test(e.path) && e.size <= MOST.file && e.path !== 'milo.json')
    .sort((a, b) => Number(b.path === MAIN) - Number(a.path === MAIN) || a.path.split('/').length - b.path.split('/').length || a.size - b.size)
    .filter((e) => (size += e.size) <= MOST.bytes)
    .slice(0, MOST.files);
}
/** A file's mark as GitHub lists it. */
const blobOf = (data: Buffer) => createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex');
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
  private listings = new Map<string, Promise<Listed[]>>();
  private repos = new Map<string, { at: number; tree: Promise<Files> }>();
  private found = new Map<string, FoundSkill>();
  /** Until then GitHub answers no more questions about repositories. */
  private shut = 0;

  constructor(private repo: Repository, private deps: { root: string; home: string | null; fetch: Fetch; /** The names of all conversations. */ titles?: () => Map<string, string> }) {}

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
        code: filesOf(dir).filter((f) => isCode(f.path)).length, ...inspectSkill(text), parts: parts(body), ...this.used(id),
        ...(saved.checks ? { checks: saved.checks } : {}), ...(saved.teaches ? { teaches: saved.teaches } : {}), ...(saved.reader !== undefined ? { reader: saved.reader } : {}),
      };
    } catch {
      return null;
    }
  }
  private folders() {
    return this.repo.setting<string[]>(FOLDERS, []);
  }

  private looked = new Map<string, { mark: string; doubts: string[] }>();
  /** What the fixed rules find in a skill on this computer. Read again only when a file changed. */
  private doubts(dir: string): { mark: string; doubts: string[] } {
    try {
      return this.readAll(dir);
    } catch {
      return { mark: '', doubts: ['Milo could not read all of it.'] };
    }
  }
  private readAll(dir: string) {
    const files = filesOf(dir).filter((f) => f.path !== 'milo.json');
    const mark = createHash('sha256').update(JSON.stringify(files.map((f) => [f.path, f.size, statSync(path.join(dir, f.path)).mtimeMs]))).digest('hex').slice(0, 24);
    const known = this.looked.get(dir);
    if (known?.mark === mark) return known;
    let left = MOST.bytes;
    const texts = files.sort((a, b) => Number(b.path === MAIN) - Number(a.path === MAIN) || a.size - b.size).map((f): SkillFile => {
      const take = TEXT.test(f.path) && f.size <= MOST.file && f.size <= left;
      if (take) left -= f.size;
      return { ...f, text: take ? readFileSync(path.join(dir, f.path), 'utf8') : null };
    });
    const now = { mark, doubts: checkFiles(texts) };
    this.looked.set(dir, now);
    return now;
  }
  /** Off by the user's word, or because of what Milo found in it, until they switch it on. */
  private isOn(id: string, dir: string) {
    if (this.repo.setting<string[]>(OFF, []).includes(id)) return false;
    const { mark, doubts } = this.doubts(dir);
    return !doubts.length || this.repo.setting<string[]>(TRUSTED, []).includes(`${id}:${mark}`);
  }
  private used(id: string) {
    const used = this.repo.setting<Record<string, { times: number; helped: number }>>(USED, {})[id];
    return used ? { used } : {};
  }
  /** An agent got it in this conversation or step; later, whether it helped there. */
  usedIn(id: string, at: { chatId: string; step: string | null }, helped: boolean | null = null) {
    const all = this.repo.setting<Record<string, Place[]>>(PLACES, {});
    const others = (all[id] || []).filter((p) => p.chatId !== at.chatId || p.step !== at.step);
    this.repo.saveSetting(PLACES, { ...all, [id]: [{ chatId: at.chatId, step: at.step, at: new Date().toISOString(), helped }, ...others].slice(0, MOST_PLACES) });
  }
  /** The primary agent judged a step that was built with this skill. */
  helped(id: string, yes: boolean, at?: { chatId: string; step: string | null }) {
    if (at) this.usedIn(id, at, yes);
    const all = this.repo.setting<Record<string, { times: number; helped: number }>>(USED, {});
    const was = all[id] || { times: 0, helped: 0 };
    this.repo.saveSetting(USED, { ...all, [id]: { times: was.times + 1, helped: was.helped + Number(yes) } });
  }
  get quick() {
    return this.repo.setting<boolean>(QUICK, true);
  }
  setQuick(on: boolean) {
    this.repo.saveSetting(QUICK, on);
    return this.view();
  }

  /** Skills that agents may use here without a search. */
  list(project: string | null): SkillOffer[] {
    // Those that helped before come first.
    const helped = (s: SkillOffer) => s.used?.helped || 0;
    return [...this.all(project).values()].map((s) => (this.isOn(s.id, s.dir) ? this.describe(s.id, s.dir, s.origin, s.source) : null)).filter((s) => s !== null).sort((a, b) => helped(b) - helped(a));
  }

  view(): SkillsView {
    const titles = this.deps.titles?.() || new Map<string, string>();
    const places = this.repo.setting<Record<string, Place[]>>(PLACES, {});
    const news = this.repo.setting<News | null>(NEWS, null);
    return {
      news: (news?.list || []).filter((n) => existsSync(path.join(this.kept(n.id), MAIN))),
      looked: news && { at: news.at, problem: news.problem },
      quick: this.quick,
      folders: this.folders().map((f) => ({ path: f, count: new Set(this.places(f).flatMap((p) => this.in(p)).map((s) => s.id)).size })),
      skills: [...this.all(null).values()].flatMap((s) => {
        const skill = this.describe(s.id, s.dir, s.origin, s.source);
        if (!skill) return [];
        const { parts: _parts, ...rest } = skill;
        const { doubts } = this.doubts(s.dir);
        // One in a conversation that was deleted since is not shown.
        const used = (places[s.id] || []).flatMap((p) => (titles.has(p.chatId) ? [{ ...p, title: titles.get(p.chatId)! }] : []));
        return [{ ...rest, ...(used.length ? { places: used } : {}), ...(doubts.length ? { doubts } : {}), on: this.isOn(s.id, s.dir) }];
      }),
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
    const dir = this.all(null).get(id)?.dir;
    const trusted = this.repo.setting<string[]>(TRUSTED, []).filter((x) => !x.startsWith(`${id}:`));
    this.repo.saveSetting(TRUSTED, on && dir && this.doubts(dir).doubts.length ? [...trusted, `${id}:${this.doubts(dir).mark}`] : trusted);
    return this.view();
  }
  /** The guide alone, for a conversation without a folder: something to read. */
  guide(id: string, most: number): GivenSkill | null {
    const dir = this.usable({ id }, null, null);
    if (!dir) return null;
    const read = readSkill(start(path.join(dir, MAIN), MOST.text));
    const cut = read.body.length > most;
    const short = this.shorter(read.body);
    return { id, name: read.name || id, path: '', text: cut ? `${read.body.slice(0, most)}\n[It goes on, and was cut here.]` : read.body, files: [], leftOut: filesOf(dir).map((f) => f.path).filter((f) => ![MAIN, 'milo.json'].includes(f)), ...(short ? { short: textOf(short.blocks, short.stays) } : {}) };
  }
  /**
   * The shorter version of a long guide: only what a model chose to keep, or Milo's rules where none did. Null for a
   * guide that is short already.
   */
  private shorter(body: string): { blocks: Block[]; stays: boolean[]; by: string | null } | null {
    if (body.length <= LONG) return null;
    const blocks = blocksOf(body);
    const known = this.repo.setting<Shorter>(SHORTER, {})[shortKey(body)];
    const stays = known && chosenBlocks(blocks, known.keep);
    return stays ? { blocks, stays, by: known.by } : { blocks, stays: cutByRules(blocks), by: null };
  }
  /** What a model has to be asked, once for each text, so that this skill has a shorter version. Null: nothing. */
  shorten(id: string, project: string | null, chatId: string | null): { request: (mark: string) => string; take: (keep: number[], by: string) => boolean } | null {
    const dir = this.dir(id, project, chatId);
    if (!dir) return null;
    const read = readSkill(start(path.join(dir, MAIN), MOST.text));
    const key = shortKey(read.body);
    if (read.body.length <= LONG || this.repo.setting<Shorter>(SHORTER, {})[key]) return null;
    const blocks = blocksOf(read.body);
    return {
      request: (mark) => shortRequest(read.name || id, blocks, mark),
      take: (keep, by) => {
        if (!chosenBlocks(blocks, keep)) return false;
        const all = Object.entries(this.repo.setting<Shorter>(SHORTER, {})).slice(-199);
        this.repo.saveSetting(SHORTER, { ...Object.fromEntries(all), [key]: { keep, by } } satisfies Shorter);
        return true;
      },
    };
  }
  /** Only Milo's own copy: a skill in a folder of the user's is never deleted. */
  remove(id: string) {
    if (skillId(id) !== id || !existsSync(path.join(this.kept(id), 'milo.json'))) throw Error('This skill is in a folder of yours. Remove the folder from the list, or switch the skill off.');
    rmSync(this.kept(id), { recursive: true, force: true });
    this.told(id, null);
    return this.set(id, true);
  }

  private dir(id: string, project: string | null, chatId: string | null) {
    if (skillId(id) !== id) return null;
    const staged = chatId && this.staged(chatId, id);
    // What a plan proposes comes first: that is what the user is asked about.
    return staged && existsSync(path.join(staged, MAIN)) ? staged : this.all(project).get(id)?.dir || null;
  }
  /** All that an agent can read of this skill: the guide and the texts beside it, without scripts. */
  words(id: string, project: string | null, chatId: string | null): string {
    const dir = this.dir(id, project, chatId);
    if (!dir) return '';
    return filesOf(dir).filter((f) => f.path !== 'milo.json' && !isCode(f.path)).sort((a, b) => Number(b.path === MAIN) - Number(a.path === MAIN)).slice(0, MOST.files).map((f) => start(path.join(dir, f.path), Math.min(f.size, MOST.file))).join('\n');
  }
  text(id: string, project: string | null, chatId: string | null): SkillText {
    const dir = this.dir(id, project, chatId);
    if (!dir) throw Error('This skill is not there any more.');
    const text = start(path.join(dir, MAIN), MOST.text);
    const { name, body } = readSkill(text);
    const short = this.shorter(body);
    return {
      name: name || id, text,
      short: short && { parts: short.blocks.map((b, i) => ({ text: b.text, stays: short.stays[i] })), by: short.by, length: textOf(short.blocks, short.stays).length },
      files: filesOf(dir).filter((f) => f.path !== 'milo.json').map((f) => ({ ...f, code: isCode(f.path) })),
    };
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
  private files(repo: string, signal: AbortSignal, fresh = false, at = 'HEAD') {
    const key = `${repo.toLowerCase()}${at === 'HEAD' ? '' : `@${at}`}`;
    const known = this.repos.get(key);
    if (!fresh && known && Date.now() - known.at < DAY) return known.tree;
    const reading = this.readFiles(repo, at, path.join(this.deps.root, 'looked', `${key.replace('/', '__')}.json`), signal, fresh);
    this.repos.set(key, { at: Date.now(), tree: reading });
    reading.catch(() => this.repos.delete(key));
    return reading;
  }
  private async readFiles(repo: string, at: string, kept: string, signal: AbortSignal, fresh: boolean): Promise<Files> {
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
      const all = tree.parse(JSON.parse((await this.get(`${API}/repos/${repo}/git/trees/${at}?recursive=1`, MOST.json, signal)).toString('utf8'))).tree.filter((e) => e.type === 'blob' && e.mode !== '120000');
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
  private async file(repo: string, name: string, sha: string, max: number, signal: AbortSignal, at = 'HEAD') {
    const data = await this.get(`${RAW}/${repo}/${at}/${name.split('/').map(encodeURIComponent).join('/')}`, max, signal);
    if (blobOf(data) !== sha) throw Error(`${name} ${CHANGED}`);
    return data;
  }
  private async look(repo: string, name: string, installs: number | null, signal: AbortSignal, at?: string): Promise<FoundSkill | null> {
    // A version that its maker took back is no longer there: then the newest one, which goes through the same checks.
    if (at) {
      const then = await this.files(repo, signal, false, at).then((all) => this.lookAt(all, repo, name, installs, signal, at)).catch(() => null);
      if (then) return then;
    }
    // What Milo remembers of a repository can be a day old: when a file is not the listed one, it asks again, once.
    return this.lookAt(await this.files(repo, signal), repo, name, installs, signal).catch(async (e: Error) => {
      if (!e.message.endsWith(CHANGED)) throw e;
      return this.lookAt(await this.files(repo, signal, true), repo, name, installs, signal);
    });
  }
  private async lookAt(all: Files, repo: string, name: string, installs: number | null, signal: AbortSignal, at = 'HEAD'): Promise<FoundSkill | null> {
    const id = skillId(name);
    const mains = all.filter((e) => path.posix.basename(e.path) === MAIN).map((e) => ({ e, folder: skillId(path.posix.basename(path.posix.dirname(e.path)) === '.' ? repo.split('/')[1] : path.posix.basename(path.posix.dirname(e.path))) }));
    // Some repositories name the folder a little differently from the skill in it.
    // The guide itself before a translation or a copy of it deeper in the project.
    mains.sort((a, b) => Number(/^docs?\//.test(a.e.path)) - Number(/^docs?\//.test(b.e.path)) || a.e.path.split('/').length - b.e.path.split('/').length);
    const near = [...mains.filter((m) => m.folder === id), ...mains.filter((m) => m.folder !== id && (id.endsWith(m.folder) || m.folder.endsWith(id)))].slice(0, 3);
    for (const { e, folder } of near) {
      if ((e.size ?? 0) > MOST.text) continue;
      const text = (await this.file(repo, e.path, e.sha, MOST.text, signal, at)).toString('utf8');
      const skill = readSkill(text);
      if ((skillId(skill.name) !== id && folder !== id) || !skill.about || isDisguised(text)) continue;
      const dir = path.posix.dirname(e.path) === '.' ? '' : `${path.posix.dirname(e.path)}/`;
      // A skill at the top of a repository would bring the whole repository along.
      const entries = all.filter((x) => (dir ? x.path.startsWith(dir) : x === e)).map((x) => ({ path: x.path.slice(dir.length), size: x.size ?? 0, sha: x.sha }));
      return {
        id, name: skill.name || name, about: skill.about, origin: 'online', source: repo, url: `https://github.com/${repo}/tree/${at}/${dir.replace(/\/$/, '')}`, installs,
        code: entries.filter((x) => isCode(x.path)).length, ...inspectSkill(text), text, repo, dir, entries, ...(at === 'HEAD' ? {} : { at }),
      };
    }
    return null;
  }

  /** All files of a repository, for a package that the user looks at. */
  async everything(repo: string, signal: AbortSignal): Promise<Files> {
    if (!fromGitHub(repo)) throw Error('This is no project on GitHub.');
    if (this.shut > Date.now()) throw this.closed(this.shut);
    return tree.parse(JSON.parse((await this.get(`${API}/repos/${repo}/git/trees/HEAD?recursive=1`, MOST.json, signal).catch((e: Error & { status?: number }) => {
      throw e.status === 404 ? Error('This project is not there, or it is private.') : e;
    })).toString('utf8'))).tree.filter((e) => e.type === 'blob' && e.mode !== '120000');
  }
  async textOf(repo: string, file: { path: string; sha: string }, signal: AbortSignal) {
    return (await this.file(repo, file.path, file.sha, MOST.text * 2, signal)).toString('utf8');
  }
  async rawOf(repo: string, name: string, max: number, signal: AbortSignal) {
    return (await this.get(`${RAW}/${repo}/HEAD/${name}`, max, signal)).toString('utf8');
  }
  /** The guides of a package. Each one is opened, checked and kept like any other skill that was found. */
  async guides(repo: string, all: { path: string; sha: string; size?: number }[], guides: FoundGuide[], signal: AbortSignal): Promise<Skill[]> {
    const waiting = [...guides];
    const found: FoundSkill[] = [];
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let g = waiting.shift(); g; g = waiting.shift()) {
        const e = all.find((x) => x.path === g!.path)!;
        if ((e.size ?? 0) > MOST.text) continue;
        const own = (await this.file(repo, e.path, e.sha, MOST.text, signal)).toString('utf8');
        const read = readSkill(own);
        const text = g.kind === 'skill' ? own : `---\nname: ${JSON.stringify(read.name || g.id)}\ndescription: ${JSON.stringify(read.about || `The ${g.kind} “${g.id}” of ${repo}.`)}\n---\n\n${read.body}\n`;
        const skill = readSkill(text);
        if (!skill.about || !skill.body || isDisguised(text)) continue;
        const dir = path.posix.dirname(e.path) === '.' ? '' : `${path.posix.dirname(e.path)}/`;
        const entries = g.kind === 'skill' ? all.filter((x) => (dir ? x.path.startsWith(dir) : x === e)).map((x) => ({ path: x.path.slice(dir.length), size: x.size ?? 0, sha: x.sha })) : [{ path: MAIN, size: text.length, sha: e.sha }];
        found.push({
          id: g.id, name: skill.name || g.id, about: skill.about, origin: 'online', source: repo, url: `https://github.com/${repo}/tree/HEAD/${g.kind === 'skill' ? dir.replace(/\/$/, '') : e.path}`, installs: null,
          code: entries.filter((x) => isCode(x.path)).length, ...inspectSkill(text), text, repo, dir, entries, ...(g.kind === 'skill' ? {} : { made: true }),
        });
      }
    }));
    for (const s of found) this.found.set(s.id, s);
    return guides.flatMap((g) => found.some((s) => s.id === g.id) ? [this.offered(g.id)!] : []);
  }

  /** When a repository was made and last changed. */
  private async about(repo: string, signal: AbortSignal): Promise<About> {
    const kept = path.join(this.deps.root, 'looked', `${repo.toLowerCase().replace('/', '__')}.about.json`);
    const before = (await readFile(kept, 'utf8').then(JSON.parse).catch(() => null)) as About | null;
    // The day it was made does not change; when it was last changed only helps to choose.
    if (before && (Date.now() - before.at < 7 * DAY || this.shut > Date.now())) return before;
    if (this.shut > Date.now()) throw this.closed(this.shut);
    const said = about.parse(JSON.parse((await this.get(`${API}/repos/${repo}`, 200_000, signal)).toString('utf8')));
    const now: About = { at: Date.now(), created: said.created_at, pushed: said.pushed_at ?? null };
    await mkdir(path.dirname(kept), { recursive: true }).then(() => writeFile(kept, JSON.stringify(now))).catch(() => {});
    return now;
  }
  /** The scanners of skills.sh that looked at a skill, with the risk each one sees. */
  private async audits(repo: string, id: string, signal: AbortSignal) {
    const said = audits.parse(JSON.parse((await this.get(`${AUDITS}?source=${encodeURIComponent(repo)}&skills=${encodeURIComponent(id)}`, 500_000, signal)).toString('utf8')));
    return Object.entries(said[id] || {}).flatMap(([name, a]) => (a ? [{ name, risk: a.risk.toLowerCase() }] : []));
  }

  /**
   * Who made a skill and what the sites say about it, before anything of it is loaded: GitHub answers only 60 questions
   * an hour, and most of those that are dropped are dropped here. `wrong`: why it is not taken.
   */
  private async known(s: Listed) {
    const signal = AbortSignal.timeout(SEARCH_MS);
    const owner = s.source.split('/')[0];
    const known = knownMaker(s.source);
    const wrong: string[] = [];
    const checks: string[] = [];
    // 1: who made it.
    const real = borrowedName(s.id, s.source);
    if (real) wrong.push(`It has the name of a well-known skill by ${real}, and comes from somebody else.`);
    const held = heldBack(s.id, s.source);
    if (held) wrong.push(held);
    let pushed = '';
    if (known) checks.push(`${owner} is a known maker.`);
    else if (!real && !held) {
      let full = '';
      const said = await this.about(s.source, signal).catch((e: Error) => ((full = 'shut' in e ? e.message : ''), null));
      const days = said ? Math.floor((Date.now() - Date.parse(said.created)) / DAY) : NaN;
      pushed = said?.pushed || '';
      if (Number.isNaN(days)) wrong.push(`Milo could not find out how old its project is${full && `, because ${full}`}.`);
      else if (days < SKILL_LIMITS.young) wrong.push(`Its project is only ${days === 1 ? 'one day' : `${days} days`} old.`);
      else checks.push(`Its project is ${days < 730 ? `${Math.floor(days / 30)} months` : `${Math.floor(days / 365)} years`} old.`);
    }
    // 2: what the sites say.
    const grade = s.grade === undefined && s.slug && !wrong.length ? await this.grade(s.slug, signal) : s.grade;
    if (grade && !['A', 'B'].includes(grade)) wrong.push(`Skills Directory gives it the security grade ${grade}.`);
    const scans = wrong.length ? [] : await this.audits(s.source, s.id, signal).catch(() => []);
    const high = scans.filter((a) => !['safe', 'low', 'medium', 'none', 'unknown'].includes(a.risk));
    const clear = scans.filter((a) => ['safe', 'low', 'medium', 'none'].includes(a.risk));
    if (high.length) wrong.push(`${high.length === 1 ? 'A security scanner sees' : `${high.length} security scanners see`} a high risk in it (${high.map((a) => a.name).join(', ')}).`);
    else if (clear.length) checks.push(`${clear.length === 1 ? 'A security scanner' : `${clear.length} security scanners`} found no high risk.`);
    else if (!wrong.length && !known && !grade) wrong.push('No security scanner has looked at it.');
    return { wrong, checks, pushed, grade };
  }
  /** Loads all of it and looks through every file, by fixed rules. */
  private async whole(chatId: string, s: FoundSkill) {
    const got = await this.propose(chatId, s.id, s);
    const files = this.filesFor(this.staged(chatId, s.id), (this.found.get(s.id) || s).entries);
    return { wrong: checkFiles(files), check: `Milo looked through ${files.length === 1 ? 'its one file' : `all ${files.length} files`}.`, files, got };
  }
  /** What was downloaded, and by name what was not. */
  private filesFor(dir: string, entries: Entry[]): SkillFile[] {
    const here = new Set(filesOf(dir).map((f) => f.path));
    return entries.map((e) => ({ path: e.path, size: e.size, text: here.has(e.path) ? readFileSync(path.join(dir, e.path), 'utf8') : null }));
  }
  private noteFile = (hash: string) => path.join(this.deps.root, 'notes', `${hash}.json`);
  /** What a model said about exactly these files before. */
  private async noted(hash: string, need: string): Promise<{ note: ReaderNote; by: string } | null> {
    const kept = await readFile(this.noteFile(hash), 'utf8').then(JSON.parse).catch(() => null);
    return kept?.version === NOTES ? { note: { teaches: kept.teaches, doubts: kept.doubts, fit: kept.fits?.[needOf(need)] ?? null }, by: kept.by } : null;
  }

  /**
   * The skills that the primary agent may choose from: the best for each kind of work, each one checked and read. One
   * that does not pass gives its place to the next. Nothing here can stop a project: without a good one it goes on.
   */
  async choose(chatId: string, words: string[], known: string[], read: ReadSkill, stop: AbortSignal, about?: Around): Promise<{ offers: SkillOffer[]; dropped: DroppedSkill[]; problem: string }> {
    const { lists, problem } = await this.lists(words, (w) => this.listed(w), about);
    const taken = new Set(known);
    const offers: { offer: SkillOffer; pushed: string }[] = [];
    const dropped: DroppedSkill[] = [];
    const end = Date.now() + CHOOSE_MS;
    await Promise.all(lists.map(async ({ need, skills }, i) => {
      // Each kind of work gets its share, so one with many results does not crowd out the others.
      const wanted = Math.min(SKILL_LIMITS.perNeed, Math.floor(SKILL_LIMITS.offers / lists.length) + Number(i < SKILL_LIMITS.offers % lists.length));
      let tries = wanted + SKILL_LIMITS.replace + skills.filter((s) => s.at).length;
      const one = async () => {
        while (tries > 0 && Date.now() < end && !stop.aborted) {
          const s = skills.find((x) => !taken.has(x.id));
          if (!s) return;
          taken.add(s.id);
          tries--;
          const drop = (why: string) => void dropped.push({ name: s.name, source: s.source, why });
          try {
            // One that Milo wanted by itself and cannot reach now is nobody's news: the search brings others.
            const own = s.at ? await this.look(s.source, s.name, null, AbortSignal.timeout(SEARCH_MS), s.at).catch(() => null) : null;
            if (s.at && !own) continue;
            const { wrong, checks, pushed, grade } = await this.known(s);
            if (wrong.length) {
              drop(wrong.join(' '));
              continue;
            }
            const loaded = own || (await this.look(s.source, s.name, s.installs, AbortSignal.timeout(SEARCH_MS)));
            if (!loaded) {
              drop('Milo did not find a usable guide where the list says it is.');
              continue;
            }
            this.found.set(s.id, { ...loaded, ...(s.stars ? { stars: s.stars } : {}), ...(grade !== undefined ? { grade } : {}) });
            const { wrong: bad, check, files, got } = await this.whole(chatId, this.found.get(s.id)!);
            if (bad.length) {
              drop(bad.join(' '));
              continue;
            }
            checks.push(check);
            const said = (await this.noted(got.hash, need)) || (await read({ name: s.name, files }, need).catch(() => null));
            if (stop.aborted) return;
            if (said) {
              const before = await readFile(this.noteFile(got.hash), 'utf8').then(JSON.parse).catch(() => null);
              const fits = { ...(before?.version === NOTES ? before.fits : {}), ...(said.note.fit ? { [needOf(need)]: said.note.fit } : {}) };
              await mkdir(path.join(this.deps.root, 'notes'), { recursive: true });
              await writeFile(this.noteFile(got.hash), JSON.stringify({ version: NOTES, teaches: said.note.teaches, doubts: said.note.doubts, fits, by: said.by, at: new Date().toISOString() }));
            }
            // "Not sure" is a no. Only for a known maker the fixed rules and the scanners are enough.
            if (!said && !knownMaker(s.source)) {
              drop('No model that Milo trusts with it could read it now.');
              continue;
            }
            if (said?.note.doubts.length) {
              drop(`${said.by} read it and had doubts: ${said.note.doubts.join(' ')}`);
              continue;
            }
            const { text, repo: _repo, dir: _dir, entries: _entries, ...skill } = this.found.get(s.id)!;
            const more = { checks: [...checks, ...(said ? [`${said.by} read it and found nothing wrong.`] : ['No model could read it now.'])], reader: said?.by ?? null, ...(said?.note.teaches ? { teaches: said.note.teaches } : {}), ...(said?.note.fit ? { fit: said.note.fit } : {}) };
            this.sign(this.staged(chatId, s.id), more);
            offers.push({ offer: { ...skill, ...got, ...more, parts: parts(readSkill(text).body) }, pushed });
            return;
          } catch (e) {
            drop(`Milo could not load it: ${why(e as Error)}.`);
          }
        }
      };
      await Promise.all(Array.from({ length: wanted }, one));
    }));
    const fit = (s: Skill) => ({ main: 2, part: 1, little: 0 })[s.fit || 'part'];
    offers.sort((a, b) => fit(b.offer) - fit(a.offer) || Number(b.offer.used?.helped || 0) - Number(a.offer.used?.helped || 0) || worth(b.offer) - worth(a.offer) || b.pushed.localeCompare(a.pushed));
    return { offers: offers.map((o) => o.offer), dropped, problem: offers.length || dropped.length ? '' : problem };
  }
  /** Kept with the files, for the pages that show them later. */
  private sign(dir: string, more: Partial<Skill>) {
    const file = path.join(dir, 'milo.json');
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), ...more }));
  }
  /** One that the user chose to read. Whatever does not pass is not shown to them as something to use. */
  async fetch(chatId: string, id: string) {
    const s = this.found.get(id);
    if (!s) throw Error('Search for this skill again.');
    const { wrong, checks } = await this.known(s);
    const loaded = wrong.length ? null : await this.whole(chatId, s);
    if (loaded) wrong.push(...loaded.wrong);
    if (loaded) checks.push(loaded.check);
    const got = loaded?.got;
    const said = got && (await this.noted(got.hash, ''));
    if (said?.note.doubts.length) wrong.push(`${said.by} read it and had doubts: ${said.note.doubts.join(' ')}`);
    if (wrong.length || !got) {
      this.found.delete(id);
      throw Error(`${REFUSED} ${wrong.join(' ')}`);
    }
    const more = { checks: [...checks, ...(said ? [`${said.by} read it and found nothing wrong.`] : [])], ...(said ? { teaches: said.note.teaches, reader: said.by } : {}) };
    this.sign(this.staged(chatId, id), more);
    return { ...got, ...more };
  }

  // ---------- the page for skills ----------

  /** Those that the user has already are left out, also the ones that are switched off. */
  async find(words: string) {
    const { offers, dropped, problem } = await this.search([words], this.view().skills.map((s) => s.id));
    return { skills: offers.map(({ parts: _parts, ...s }): Skill => s), dropped, problem };
  }
  /** Downloaded and checked to be read. No agent has it. */
  async open(id: string, place = PAGE): Promise<FetchedSkill> {
    const { hash, ...got } = await this.fetch(place, id);
    return { skill: { ...this.offered(id)!, ...got }, hash, text: this.text(id, null, place) };
  }
  /** The user read it and wants it for later projects. */
  keepRead(id: string, hash: string) {
    this.keepFrom(PAGE, id, hash);
    return this.view();
  }
  private keepFrom(place: string, id: string, hash: string) {
    if (skillId(id) !== id || !existsSync(path.join(this.staged(place, id), MAIN))) throw Error('Open this skill again first.');
    this.keep(place, id, hash);
    this.drop(place);
  }

  private told(id: string, now: SkillNews | null) {
    const news = this.repo.setting<News | null>(NEWS, null);
    if (news) this.repo.saveSetting(NEWS, { ...news, list: [...news.list.filter((n) => n.id !== id), ...(now ? [now] : [])] } satisfies News);
  }
  private looking: Promise<void> | null = null;
  /**
   * Whether GitHub has a newer version of the skills the user approved. A newer one goes through the same checks and
   * waits for their yes; until then, and when it does not pass, agents work with the files they approved.
   */
  async lookForNews(now: boolean) {
    const last = this.repo.setting<News | null>(NEWS, null);
    const mine = this.in(path.join(this.deps.root, 'approved'));
    if (mine.length && (now || !last || Date.now() - Date.parse(last.at) > (last.problem ? DAY / 24 : DAY))) {
      this.looking ??= this.lookAll(mine.map((s) => s.id), now).finally(() => (this.looking = null));
      await this.looking;
    }
    return this.view();
  }
  private async lookAll(ids: string[], fresh: boolean) {
    const list: SkillNews[] = [];
    let problem = '';
    const waiting = [...ids];
    const before = this.repo.setting<News | null>(NEWS, null)?.list || [];
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let id = waiting.shift(); id; id = waiting.shift()) {
        const news = await this.newer(id, fresh).catch((e: Error) => {
          problem = why(e);
          // What was found before still waits.
          return before.find((n) => n.id === id && (n.state !== 'waiting' || existsSync(path.join(this.staged(NEWER, id!), MAIN)))) || null;
        });
        if (news) list.push(news);
      }
    }));
    this.repo.saveSetting(NEWS, { at: new Date().toISOString(), problem, list } satisfies News);
  }
  private async newer(id: string, fresh: boolean): Promise<SkillNews | null> {
    const dir = this.kept(id);
    const saved = JSON.parse(readFileSync(path.join(dir, 'milo.json'), 'utf8')) as Partial<Skill>;
    // One that Milo made from a command or a helper agent has no folder of its own to compare with.
    if (!saved.source || !fromGitHub(saved.source) || saved.made) return null;
    const signal = AbortSignal.timeout(SEARCH_MS);
    const gone: SkillNews = { id, state: 'gone', why: 'Milo does not find it at its old place any more. It stays as you approved it.' };
    let now: FoundSkill | null;
    try {
      now = await this.lookAt(await this.files(saved.source, signal, fresh), saved.source, id, saved.installs ?? null, signal);
    } catch (e) {
      if ((e as Error).message === GONE) return gone;
      throw e;
    }
    if (!now) return gone;
    const here = new Map(filesOf(dir).filter((f) => f.path !== 'milo.json').map((f) => [f.path, blobOf(readFileSync(path.join(dir, f.path)))]));
    const there = wantedOf(now.entries);
    if (here.size === there.length && there.every((e) => here.get(e.path) === e.sha)) {
      rmSync(this.staged(NEWER, id), { recursive: true, force: true });
      return null;
    }
    // The grade may have changed as well. Its page is known only by a search.
    const slug = saved.grade === undefined ? null : (await this.listGraded(id.replace(/-/g, ' '), signal).catch(() => [])).find((s) => s.id === id && s.source.toLowerCase() === saved.source!.toLowerCase())?.slug;
    this.found.set(id, { ...now, ...(saved.stars ? { stars: saved.stars } : {}), ...(saved.grade === undefined ? {} : { grade: slug ? await this.grade(slug, signal) : null }) });
    try {
      await this.fetch(NEWER, id);
      return { id, state: 'waiting', why: '' };
    } catch (e) {
      if (!(e as Error).message.startsWith(REFUSED)) throw e;
      return { id, state: 'refused', why: (e as Error).message.slice(REFUSED.length).trim() };
    }
  }
  /** The newer version beside the one that agents have now. */
  news(id: string): SkillUpdate {
    const dir = this.staged(NEWER, id);
    const old = this.kept(id);
    const skill = skillId(id) === id && existsSync(path.join(dir, MAIN)) && existsSync(path.join(old, MAIN)) ? this.describe(id, dir, 'online', '') : null;
    if (!skill) throw Error('This newer version is not here any more. Look for newer versions again.');
    const { parts: _parts, ...rest } = skill;
    const sums = (d: string) => new Map(filesOf(d).filter((f) => f.path !== 'milo.json' && f.path !== MAIN).map((f) => [f.path, blobOf(readFileSync(path.join(d, f.path)))]));
    const [was, is] = [sums(old), sums(dir)];
    const guide = (d: string) => start(path.join(d, MAIN), MOST.text);
    return {
      skill: rest, hash: hashOf(dir), text: this.text(id, null, NEWER), lines: guideDiff(guide(old), guide(dir)),
      files: [
        ...[...is].flatMap(([file, sum]) => (was.get(file) === sum ? [] : [{ path: file, what: was.has(file) ? ('changed' as const) : ('new' as const) }])),
        ...[...was.keys()].filter((f) => !is.has(f)).map((f) => ({ path: f, what: 'gone' as const })),
      ],
    };
  }
  /** The user's yes to the newer version, for exactly the files they saw. */
  update(id: string, hash: string) {
    if (skillId(id) !== id || !existsSync(path.join(this.staged(NEWER, id), MAIN))) throw Error('This newer version is not here any more. Look for newer versions again.');
    this.keep(NEWER, id, hash);
    rmSync(this.staged(NEWER, id), { recursive: true, force: true });
    this.told(id, null);
    return this.view();
  }

  /** What the searches found, for each kind of work the best first. */
  private async lists<T extends Listed>(words: string[], look: (need: string) => Promise<T[]>, about?: Around, first?: (s: Listed) => Promise<T | null>) {
    const wanted = [...new Set(words.map((w) => w.trim().replace(/\s+/g, ' ')).filter((w) => w.length > 1))].slice(0, SKILL_LIMITS.words);
    let problem = '';
    const best = async (need: string) => [...(await look(need).catch((e: Error) => ((problem = why(e)), [])))].sort((a, b) => near(need, b) - near(need, a));
    const lists = await Promise.all(wanted.map(async (need) => {
      const { lead, without } = this.leading(need, about);
      if (without) return { need, skills: [] };
      const [found, front] = await Promise.all([best(need), first ? Promise.all(lead.map((s) => first(s).catch(() => null))).then((all) => all.filter((s) => s !== null)) : (lead as T[])]);
      const skills = [...front, ...found.filter((s) => !front.some((x) => x.id === s.id))];
      // Little for “react dashboard”: “dashboard” alone finds more. What fits all the words stays in front.
      const plainer = need.split(' ').slice(1).join(' ');
      if (skills.length < ENOUGH && plainer.length > 2 && !TOO_PLAIN.test(plainer) && !problem) skills.push(...(await best(plainer)).filter((s) => !skills.some((x) => x.id === s.id)));
      return { need, skills };
    }));
    return { lists: lists.filter((l) => l.skills.length), problem };
  }
  /** Skills for these words that Milo does not have yet. A search that fails is no reason to stop: the plan goes on. */
  async search(words: string[], known: string[]): Promise<{ offers: SkillOffer[]; dropped: DroppedSkill[]; problem: string }> {
    const { lists, problem } = await this.lists(words, (w) => this.one(w), undefined, (s) => this.look(s.source, s.name, null, AbortSignal.timeout(SEARCH_MS), s.at));
    const offers = new Map<string, FoundSkill>();
    const dropped: DroppedSkill[] = [];
    // Each search gets its turn, so one with many results does not crowd out the others.
    for (let i = 0; i < 10; i++)
      for (const s of lists.flatMap((l) => l.skills[i] || [])) {
        if (known.includes(s.id) || offers.has(s.id) || dropped.some((d) => d.name === s.name && d.source === s.source) || offers.size >= SKILL_LIMITS.offers) continue;
        const real = borrowedName(s.id, s.repo);
        // The guide alone shows some of it already. All files are looked at when the user opens it.
        const held = heldBack(s.id, s.repo);
        const wrong = [...(held ? [held] : []), ...(real ? [`It has the name of a well-known skill by ${real}, and comes from somebody else.`] : []), ...checkFiles([{ path: MAIN, size: s.text.length, text: s.text }])];
        if (wrong.length) dropped.push({ name: s.name, source: s.source, why: wrong.join(' ') });
        else offers.set(s.id, s);
      }
    for (const s of offers.values()) this.found.set(s.id, s);
    return { offers: [...offers.values()].map(({ text, repo: _repo, dir: _dir, entries: _entries, ...s }) => ({ ...s, parts: parts(readSkill(text).body) })), dropped, problem: offers.size || dropped.length ? '' : problem };
  }
  /** skills.sh: what people install. */
  private async listInstalled(words: string, signal: AbortSignal): Promise<Listed[]> {
    const answer = results.parse(JSON.parse((await this.get(`${DIRECTORY}/api/search?q=${encodeURIComponent(words)}&limit=20`, 2_000_000, signal)).toString('utf8')));
    return answer.skills.filter((s) => s !== null).map((s) => ({ ...s, name: s.skillId || s.name, source: s.source || s.id.split('/').slice(0, -1).join('/') })).filter((s) => fromGitHub(s.source) && skillId(s.name) && (s.installs ?? 0) >= LEAST_INSTALLS).slice(0, TRIED)
      .map((s) => ({ id: skillId(s.name), name: s.name, source: s.source, installs: s.installs ?? null }));
  }
  /** Skills Directory: scanned for what could harm. Whatever it grades below B is not offered. */
  private async listGraded(words: string, signal: AbortSignal): Promise<Listed[]> {
    const answer = graded.parse(JSON.parse((await this.get(`${GRADED}/api/registry?q=${encodeURIComponent(words)}&limit=20`, 2_000_000, signal)).toString('utf8')));
    return answer.skills.filter((s) => s !== null).filter((s) => fromGitHub(s.repository) && skillId(s.name) && (s.stars ?? 0) >= LEAST_STARS)
      // A collection that has the words everywhere must not fill the whole list.
      .filter((s, i, all) => all.slice(0, i).filter((x) => x.repository === s.repository).length < 2).slice(0, TRIED)
      .map((s) => ({ id: skillId(s.name), name: s.name, source: s.repository, installs: null, stars: s.stars ?? null, slug: s.slug }));
  }
  private async installed(words: string, signal: AbortSignal) {
    return this.read((await this.listInstalled(words, signal)).map((s) => () => this.look(s.source, s.name, s.installs, signal)));
  }
  private async graded(words: string, signal: AbortSignal) {
    return this.read((await this.listGraded(words, signal)).map((s) => async () => {
      const grade = await this.grade(s.slug!, signal);
      if (grade && !['A', 'B'].includes(grade)) return null;
      const skill = await this.look(s.source, s.name, null, signal);
      return skill && { ...skill, stars: s.stars, grade };
    }));
  }
  /** The first few that can be read: in place of one that is gone or does not fit, the next is tried. */
  private async read(work: (() => Promise<FoundSkill | null>)[], most = EACH) {
    let failed: Error | null = null;
    const waiting = [...work];
    const good = (await Promise.all(Array.from({ length: most }, async () => {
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
  /** Both lists as one. A place that does not answer is left out, unless nothing is left then. */
  private async both<T extends Listed>(words: string, most: number, ...lists: ((words: string, signal: AbortSignal) => Promise<T[]>)[]) {
    const signal = AbortSignal.timeout(SEARCH_MS);
    const places = await Promise.allSettled(lists.map((l) => l(words, signal)));
    const good = places.map((p) => (p.status === 'fulfilled' ? p.value : []));
    const all: T[] = [];
    for (let i = 0; i < most; i++) for (const s of good.flatMap((list) => list[i] || [])) {
      const twin = all.find((x) => x.id === s.id);
      if (!twin) all.push(s);
      // Two with one name: the better known one, never the one that borrowed it.
      else if (twin.source.toLowerCase() !== s.source.toLowerCase()) worth(s) > worth(twin) && all.splice(all.indexOf(twin), 1, s);
      // Both places list the same skill: what each knows about it is worth showing.
      else Object.assign(twin, { installs: twin.installs ?? s.installs, stars: twin.stars ?? s.stars, grade: twin.grade ?? s.grade, ...(s.slug ? { slug: s.slug } : {}) });
    }
    const failed = places.find((p) => p.status === 'rejected');
    if (!all.length && failed) throw failed.reason;
    return all;
  }
  private once<T>(kept: Map<string, Promise<T>>, words: string, look: () => Promise<T>) {
    const key = words.toLowerCase();
    const known = kept.get(key);
    if (known) return known;
    const searching = look();
    kept.set(key, searching);
    searching.catch(() => kept.delete(key));
    return searching;
  }
  /** Loaded from GitHub already, for a list that the user looks at. */
  private one(words: string) {
    const repo = repoOf(words) || (fromGitHub(words) ? words : null);
    if (repo) return this.once(this.searches, repo, () => this.inProject(repo, AbortSignal.timeout(SEARCH_MS)));
    return this.once(this.searches, words, () => this.both(words, EACH, (w, s) => this.installed(w, s), (w, s) => this.graded(w, s)));
  }
  /** Only what the lists say. */
  private listed(words: string) {
    const repo = repoOf(words);
    if (repo) return this.once(this.listings, repo, async () => (await this.guidesIn(repo, AbortSignal.timeout(SEARCH_MS))).slice(0, TRIED).map((name): Listed => ({ id: skillId(name), name, source: repo, installs: null, pick: 1 })));
    return this.once(this.listings, words, () => this.both<Listed>(words, TRIED, (w, s) => this.picked(w, s), (w, s) => this.listInstalled(w, s), (w, s) => this.listGraded(w, s)));
  }
  /** The guides that lead for these words: one for each kind of work, and others to choose from. None at all, when the work is better done without. */
  private leading(need: string, about?: Around): { lead: Listed[]; without: boolean } {
    if (repoOf(need) || fromGitHub(need)) return { lead: [], without: false };
    const all = kindsOf(need).map((k) => pickFor(k, need, about));
    const lead = [0, 1, 2].flatMap((i) => all.flatMap(({ picks }) => picks[i] || [])).map((p): Listed => ({ id: p.id, name: p.id, source: p.from, installs: null, pick: 2, at: LOOKED_THROUGH[p.from] }));
    return { lead: lead.filter((s, i) => !heldBack(s.id, s.source) && lead.findIndex((x) => x.id === s.id) === i), without: all.length > 0 && all.every((x) => x.without) };
  }
  /** From Milo's catalogue: the guides in the projects that fit this kind of work. */
  private async picked(words: string, signal: AbortSignal): Promise<Listed[]> {
    const all = await Promise.all(fitting(words).map(async (i) => {
      const repo = repoOf(i.source)!;
      const listed = (await this.guidesIn(repo, signal)).filter((n) => !heldBack(skillId(n), repo)).map((n): Listed => ({ id: skillId(n), name: n, source: repo, installs: null, pick: i.lead === skillId(n) ? 2 : 1 }));
      return listed.sort((a, b) => near(words, b) - near(words, a)).slice(0, 2);
    }).map((p) => p.catch(() => [])));
    return all.flat();
  }
  /** The names of the guides in a project, the leading one first. */
  private async guidesIn(repo: string, signal: AbortSignal) {
    const names = [...new Set((await this.files(repo, signal)).filter((e) => path.posix.basename(e.path) === MAIN).map((e) => (path.posix.dirname(e.path) === '.' ? repo.split('/')[1] : path.posix.basename(path.posix.dirname(e.path)))))].filter((n) => skillId(n));
    const lead = entryOf('', repo)?.lead ?? skillId(repo.split('/')[1]);
    return names.sort((a, b) => Number(skillId(b) === lead) - Number(skillId(a) === lead));
  }
  /** Every guide of one project on GitHub, when the user writes its address. */
  private async inProject(repo: string, signal: AbortSignal) {
    return this.read((await this.guidesIn(repo, signal)).map((n) => () => this.look(repo, n, null, signal)), SKILL_LIMITS.offers);
  }
  /** Asks the lists already, while the user reads and answers. */
  prepare(words: string[]) {
    void this.lists(words, (w) => this.listed(w)).catch(() => {});
  }

  /** What a search found under this name, without its text. */
  offered(id: string): Skill | null {
    const s = this.found.get(id);
    if (!s) return null;
    const { text: _text, repo: _repo, dir: _dir, entries: _entries, ...skill } = s;
    return skill;
  }

  /** Downloads a chosen skill, so that the user sees exactly what would be used. Nothing of it reaches an agent yet. */
  async propose(chatId: string, id: string, s = this.found.get(id)): Promise<{ hash: string; code: number; notes: string[]; risky: boolean }> {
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
    const wanted = wantedOf(s.entries);
    const files = new Map<string, Buffer>([[MAIN, Buffer.from(s.text)]]);
    const rest = wanted.filter((e) => e.path !== MAIN);
    while (rest.length) await Promise.all(rest.splice(0, 8).map(async (e) => void files.set(e.path, await this.file(s.repo, s.dir + e.path, e.sha, MOST.file, signal, s.at))));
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
    writeFileSync(path.join(dir, 'milo.json'), JSON.stringify({ source: s.source, url: s.url, installs: s.installs, stars: s.stars, grade: s.grade, ...(s.made ? { made: true } : {}), at: new Date().toISOString() }));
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
    this.repo.saveSetting(HASHES, { ...this.repo.setting<Record<string, string>>(HASHES, {}), [id]: hash });
  }
  /** What was proposed in this conversation and not approved. */
  drop(chatId: string) {
    rmSync(path.dirname(this.staged(chatId, 'x')), { recursive: true, force: true });
  }

  /**
   * The folder of a skill that an agent may get, with exactly the files that were checked or approved. A Quick project
   * uses one from the internet without keeping it for others: it stays in the place of its conversation.
   */
  private usable(skill: Pick<PlanSkill, 'id'> & Partial<Pick<PlanSkill, 'origin' | 'hash'>>, project: string | null, chatId: string | null) {
    const online = chatId && skill.origin === 'online';
    const dir = online ? this.staged(chatId, skill.id) : this.dir(skill.id, project, null);
    if (!dir || !existsSync(path.join(dir, MAIN))) return null;
    const hashes = this.repo.setting<Record<string, string>>(HASHES, {});
    const now = online || dir === this.kept(skill.id) ? hashOf(dir) : '';
    if (now && now !== (online ? skill.hash : hashes[skill.id] || now)) throw Error('its files changed after they were checked');
    // One from before Milo kept this.
    if (now && !online && !hashes[skill.id]) this.repo.saveSetting(HASHES, { ...hashes, [skill.id]: now });
    return dir;
  }
  /** Copies a skill to where an agent works. `.milo` ignores itself in Git and is never part of the product. */
  async give(skill: Pick<PlanSkill, 'id' | 'scripts'> & Partial<Pick<PlanSkill, 'origin' | 'hash'>>, project: string | null, place: string, chatId: string | null = null): Promise<GivenSkill | null> {
    const dir = this.usable(skill, project, chatId);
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
    const short = this.shorter(read.body);
    return { id: skill.id, name: read.name || skill.id, path: `.milo/skills/${skill.id}`, text: read.body, files: files.map((f) => f.path).filter((f) => f !== MAIN), leftOut: all.filter((f) => !files.includes(f)).map((f) => f.path), ...(short ? { short: textOf(short.blocks, short.stays) } : {}) };
  }
}
