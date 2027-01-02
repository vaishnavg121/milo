import { createHash, randomBytes } from 'node:crypto';
import { lstat, mkdir, readdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Message } from '../../shared/contracts';
import { MEMORY_LABEL, memoryLine, splitMemory, type MemoryEntry } from '../../shared/projectMemory';
import { VAULT_OWN, type VaultSuggestion } from '../../shared/vault';
import { frontMatter } from './noteFormat';
import { kit } from './notes.mjs';

/** A place for the user's own words. Milo never writes below its part again. */
const MY_NOTES = '\n## My notes\n\n';
/** What the pages of topics say about who wrote them. The import says the same. */
const MADE_BY = 'AI, from my own chats';
/** Until a.68 two comments stood around Milo's part. They showed while a note was edited. */
const OPEN = '<!-- milo:start -->';
const SHUT = '<!-- milo:end -->';
export type ProjectPage = { id: string; name: string; /** It keeps to itself, so other programs should leave the note alone. */ apart: boolean; rules: string[]; entries: MemoryEntry[] };
export type ChatPage = { id: string; title: string; project: string | null; projectId?: string | null; apart: boolean; messages: Message[] };

type Kind = 'Projects' | 'Chats' | 'Diary' | 'Things I learned';
/** The same id as at the message's place in the note. */
export const messageMark = (id: string) => hash(id).slice(0, 10);
const TICK = /^(\s*(?:>\s*)*- \[)[xX](\] )/;
const unticked = (line: string) => line.replace(TICK, '$1 $2').trim();
/**
 * What the user did inside Milo's part since Milo wrote it: tasks they ticked stay ticked, and lines of their own come
 * along below. `was`: what Milo wrote there last, if that is still known.
 */
export function handmade(now: string, was: string, next: string): { body: string; own: string[] } {
  const lines = now.split('\n');
  const ticked = new Set(lines.filter((l) => TICK.test(l)).map(unticked));
  const body = ticked.size ? next.split('\n').map((l) => (ticked.has(l.trim()) ? l.replace(/^(\s*(?:>\s*)*- \[) (\] )/, '$1x$2') : l)).join('\n') : next;
  const milos = new Set([...was.split('\n'), ...next.split('\n')].map(unticked));
  return { body, own: lines.filter((l) => l.trim() && !milos.has(unticked(l))) };
}

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
/** How many lines Milo's part has and what they are, as the property `milo-text` says it. The import of old chats writes the same. */
const sign = (part: string) => `${part.split('\n').length}-${hash(part).slice(0, 20)}`;
type Parts = { mine: string; /** Nobody changed it. */ whole: boolean; above: string; below: string };
/** What of a note is Milo's and what is the user's, or null when nothing in it says that. */
export function partsIn(note: string): Parts | null {
  const all = frontMatter(note);
  if (!all) return null;
  const { props } = all;
  const body = all.body.replace(/^(?:[ \t]*\n)+/, '');
  const from = body.indexOf(OPEN), to = body.lastIndexOf(SHUT);
  if (from >= 0 && to > from) return { mine: body.slice(from + OPEN.length, to).trim(), whole: false, above: body.slice(0, from).trim(), below: body.slice(to + SHUT.length).replace(/^\n+/, '\n') };
  const signed = String(props['milo-text'] ?? '').match(/^(\d+)-([0-9a-f]{20})$/);
  if (!signed) return null;
  const lines = body.split('\n'), part = lines.slice(0, Number(signed[1])).join('\n');
  if (sign(part) === signed[0]) return { mine: part, whole: true, above: '', below: lines.slice(Number(signed[1])).join('\n') };
  // Somebody wrote inside it. Milo's part then ends where the user's own begins, and not inside of code.
  let fence = false;
  const own = lines.findIndex((l) => (/^\s*(?:`{3}|~{3})/.test(l) && (fence = !fence), !fence && l.trim() === MY_NOTES.trim()));
  return own < 0 ? { mine: body.trim(), whole: false, above: '', below: '' } : { mine: lines.slice(0, own).join('\n').trim(), whole: false, above: '', below: `\n${lines.slice(own).join('\n')}` };
}
/** A name that Windows, Android and Obsidian's links all take. */
export function fileName(name: string) {
  const clean = name.replace(/[\\/:*?"<>|#^[\]\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '').replace(/^\.+/, '').trim();
  return !clean || /^(?:con|prn|aux|nul|com\d|lpt\d)$/i.test(clean.split('.')[0]) ? `Note ${clean}`.trim() : clean;
}
const two = (n: number) => String(n).padStart(2, '0');
const day = (at: string) => ((d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`)(new Date(at));
const minute = (at: string) => ((d) => `${day(at)} ${two(d.getHours())}:${two(d.getMinutes())}`)(new Date(at));
/** Milo's marks and Obsidian's links in what others wrote would change the note. */
const tame = (s: string) => s.replaceAll('<!--', '<! --');
/** Headings inside a message start at "###", outside of code. */
function lower(text: string) {
  let fence = '';
  return text.split('\n').map((line) => {
    const mark = line.match(/^\s*(`{3,}|~{3,})/)?.[1];
    if (mark) fence = !fence ? mark : mark[0] === fence[0] && mark.length >= fence.length ? '' : fence;
    return !fence && !mark ? line.replace(/^(#{1,4}) /, (_, h: string) => `${'#'.repeat(Math.min(6, h.length + 2))} `) : line;
  }).join('\n') + (fence ? `\n${fence}` : '');
}

function head(p: Record<string, string | boolean | string[]>) {
  const lines = Object.entries(p).map(([k, v]) => (Array.isArray(v) ? (v.length ? `${k}:\n${v.map((x) => `  - ${JSON.stringify(x)}`).join('\n')}` : `${k}: []`) : `${k}: ${typeof v === 'boolean' || /^\d{4}-\d\d-\d\d$/.test(v) ? v : JSON.stringify(v)}`));
  return `---\n${lines.join('\n')}\nmilo-format: 1\n---\n`;
}

/** What was said, without Milo's own notes in it and without keys or passwords. */
export const conversation = (c: Pick<ChatPage, 'messages'>, clean: (text: string) => string, label: (runtime: string | null) => string) =>
  c.messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && m.state !== 'streaming').map((m) => ({ id: m.id, you: m.role === 'user', who: m.role === 'user' ? 'You' : label(m.agentId), at: m.createdAt, model: m.role === 'assistant' ? m.modelId : null, text: tame(clean(m.role === 'assistant' ? splitMemory(m.content).text : m.content)).trim() })).filter((m) => m.text);

/** Writes Milo's own notes. Everything it touches lies in the folder "Milo" of the vault, and carries `made-by: "Milo"`. */
export class VaultWriter {
  constructor(
    private store: { get: <T>(key: string, fallback: T) => T; set: (key: string, value: unknown) => void },
    private clean: (text: string) => string,
    private label: (runtime: string | null) => string,
    /** Where pages are kept as they were before Milo changed what somebody else had written in them. */
    private copies: string | null = null,
  ) {}

  /** The real place of "Milo", or an error when it is a link to somewhere else. */
  private async home(root: string) {
    const real = await realpath(root);
    const folder = path.join(real, VAULT_OWN);
    await mkdir(folder, { recursive: true });
    if ((await realpath(folder)).toLowerCase() !== folder.toLowerCase()) throw Error('The folder “Milo” in your vault leads somewhere else, so Milo writes nothing there.');
    return folder;
  }
  private async inside(home: string, rel: string) {
    const file = path.resolve(home, rel);
    if (!file.startsWith(home + path.sep)) throw Error('Milo writes only in its own folder.');
    await mkdir(path.dirname(file), { recursive: true });
    if ((await realpath(path.dirname(file))).toLowerCase() !== path.dirname(file).toLowerCase()) throw Error('A folder in “Milo” leads somewhere else, so Milo writes nothing there.');
    if ((await lstat(file).catch(() => null))?.isSymbolicLink()) throw Error('A note in “Milo” leads somewhere else, so Milo leaves it alone.');
    return file;
  }
  private async idOf(file: string) {
    const all = frontMatter(await readFile(file, 'utf8').catch(() => ''));
    return all?.props['made-by'] === 'Milo' ? String(all.props['milo-id'] || '') : '';
  }
  /** One of Milo's own notes, such as what agents should know about a project. */
  isOwn = async (root: string, rel: string) => Boolean(await this.idOf(path.join(await realpath(root), VAULT_OWN, rel)));
  /** Where a page of Milo's is now: the user may have renamed or moved it inside "Milo". */
  private async place(home: string, kind: Kind, id: string, name: string): Promise<string> {
    const key = `vault.page/${id}`;
    const last = this.store.get<string | null>(key, null);
    if (last && (await this.idOf(await this.inside(home, last))) === id) return last;
    const look = async (rel: string): Promise<string | null> => {
      for (const e of await readdir(path.join(home, rel), { withFileTypes: true }).catch(() => [])) {
        const at = rel ? `${rel}/${e.name}` : e.name;
        if (e.isSymbolicLink() || e.name.startsWith('.')) continue;
        const found = e.isDirectory() ? await look(at) : /\.md$/i.test(e.name) && (await this.idOf(path.join(home, at))) === id ? at : null;
        if (found) return found;
      }
      return null;
    };
    const moved = last ? await look('') : await look(kind);
    if (moved) return moved;
    for (let n = 1; ; n++) {
      const rel = `${kind}/${name}${n > 1 ? ` (${n})` : ''}.md`;
      // A note of the same name that is not this one stays as it is.
      if (!(await lstat(path.join(home, rel)).catch(() => null))) return rel;
    }
  }
  /** Milo's part is replaced, and what the user wrote around it stays. */
  private async put(root: string, kind: Kind, id: string, name: string, front: string, body: string, /** What a new note has below Milo's part. */ below = ''): Promise<{ rel: string; wrote: boolean }> {
    const home = await this.home(root);
    const rel = await this.place(home, kind, id, name);
    const file = await this.inside(home, rel);
    const read = () => readFile(file, 'utf8').catch(() => '');
    const next = body.trim();
    const last = this.store.get<{ hash: string; text?: string } | null>(`vault.wrote/${id}`, null);
    // Another program made this page for Milo, such as the import of old chats: Milo knows none of its words, so it only adds.
    const foreign = !last && !this.store.get<string | null>(`vault.page/${id}`, null);
    const made = (note: string) => {
      const before = note.replace(/\r\n?/g, '\n');
      const old = partsIn(before);
      const moved = old?.above ? [old.above] : [];
      let part = next;
      let yours = old ? old.below : before ? `\n${before.trim() ? `${(frontMatter(before)?.body ?? before).trim()}\n` : ''}` : below;
      if (old && foreign) part = `\n${old.mine}\n`.includes(`\n${next}\n`) ? old.mine : `${old.mine}\n\n${next}`.trim();
      else if (old && last?.hash === hash(next)) part = old.mine;
      else if (old) {
        // What stands in the note tells whether somebody changed it. A whole conversation is not kept a second time.
        const { body: now, own } = handmade(old.mine, old.whole || !last || last.hash === hash(old.mine) ? old.mine : (last.text ?? ''), next);
        part = now;
        moved.push(...own);
      }
      if (moved.length) yours = `${yours.trimEnd()}\n\n**What I had added above**\n\n${moved.join('\n')}\n`;
      if (yours && !yours.startsWith('\n')) yours = `\n${yours}`;
      return { before, text: `${front.replace(/\n---\n$/, `\nmilo-text: ${JSON.stringify(sign(part))}\n---\n`)}${part}\n${yours}`, strange: Boolean(before) && (foreign || !old?.whole) };
    };
    let note = await read();
    let { before, text, strange } = made(note);
    // Obsidian or the phone may have saved the page in between.
    for (let n = 0, now = await read(); now !== note && n < 3; n++, now = await read()) ({ before, text, strange } = made((note = now)));
    if (text !== before && strange) await this.copy(rel, note);
    this.store.set(`vault.page/${id}`, rel);
    if (text !== before) await this.save(file, text);
    if (last?.hash !== hash(next)) this.store.set(`vault.wrote/${id}`, { hash: hash(next), ...(kind === 'Chats' ? {} : { text: next }) });
    return { rel, wrote: text !== before };
  }
  /** Where a note of Milo's is, as Obsidian's links name it. */
  at(id: string) {
    const rel = this.store.get<string | null>(`vault.page/${id}`, null);
    return rel && `${VAULT_OWN}/${rel.replace(/\.md$/i, '')}`;
  }
  /** A page of the diary, as the shared template made it. A page that the user moved inside "Milo" stays where it is. */
  async page(root: string, kind: 'Diary' | 'Things I learned', id: string, name: string, text: string) {
    const cut = text.indexOf('\n---\n', 4) + 5;
    const front = text.slice(0, cut).replace(/\n---\n$/, `\nmilo-id: ${JSON.stringify(id)}\nmilo-format: 1\n---\n`);
    return this.put(root, kind, id, name, front, text.slice(cut), MY_NOTES);
  }
  /**
   * A page in the layout of topics: `edit` gets the words that stand in Milo's part, whoever put them there, and gives
   * back the same words with the new ones added. Null for a page that does not exist yet. `base` is where the folders
   * stand: in “Milo”, or at the top of the vault, where the import put them and the user lets Milo go on.
   */
  async change(root: string, base: '' | typeof VAULT_OWN, rel: string, front: Record<string, string | boolean>, edit: (part: string | null) => string | null): Promise<'wrote' | 'same' | /** A page of that name is not one of these. */ 'taken'> {
    if (!/^(?:Start here|(?:Topics\/[^/]+|Diary|Projects)\/[^/]+)\.md$/.test(rel)) throw Error('Milo writes only in its own folders.');
    const home = base ? await this.home(root) : await realpath(root);
    const file = await this.inside(home, rel);
    const at = base ? `${base}/${rel}` : rel;
    const made = (note: string): { text: string; known: boolean } | 'taken' | null => {
      const before = note.replace(/\r\n?/g, '\n');
      const all = before.trim() ? frontMatter(before) : null;
      if (before.trim() && !/^\d+-[0-9a-f]{20}$/.test(String(all?.props['milo-text'] ?? ''))) return 'taken';
      const old = all && partsIn(before);
      // More lines than there are: nothing says what is Milo's, so everything is the user's.
      const lost = all && (!old || Number(String(all.props['milo-text']).split('-')[0]) > all.body.replace(/^(?:[ \t]*\n)+/, '').split('\n').length);
      const part = edit(old && !lost ? old.mine : null)?.replace(/\n+$/, '');
      if (part === undefined || (old && !lost && part === old.mine && old.whole)) return null;
      const signed = `milo-text: ${JSON.stringify(sign(part))}`;
      // Properties that the user or Obsidian added stay.
      const top = all ? `${before.slice(0, before.length - all.body.length).replace(/^milo-text:.*$/m, signed).trimEnd()}\n` : kit.top({ ...front, private: true, 'made-by': MADE_BY }).replace(/\n---\n$/, `\n${signed}\n---\n`);
      const yours = lost ? `\n${all.body.trim()}\n` : old ? old.below : MY_NOTES;
      return { text: `${top}${part}\n${yours && !yours.startsWith('\n') ? '\n' : ''}${yours}`, known: !all || Boolean(old?.whole && !lost) };
    };
    const read = () => readFile(file, 'utf8').catch(() => '');
    let note = await read();
    let next = made(note);
    for (let n = 0, now = await read(); now !== note && n < 3; n++, now = await read()) next = made((note = now));
    if (next === 'taken') return next;
    if (!next) return 'same';
    const first = `vault.kept/${hash(root).slice(0, 8)}/${at}`;
    if (note && (!next.known || !this.store.get(first, false))) await this.copy(at, note);
    this.store.set(first, true);
    await this.save(file, next.text);
    return 'wrote';
  }
  /** The words in Milo's part of such a page. Null: there is no page, or it is another one. */
  async part(root: string, base: '' | typeof VAULT_OWN, rel: string): Promise<{ type: string; part: string } | null> {
    const note = await readFile(path.join(await realpath(root), base, rel), 'utf8').catch(() => '');
    const all = note && frontMatter(note);
    if (!all || !all.props['milo-text']) return null;
    return { type: String(all.props.type || ''), part: partsIn(note.replace(/\r\n?/g, '\n'))?.mine ?? '' };
  }
  /** The names in one folder of the topic layout. */
  async names(root: string, base: '' | typeof VAULT_OWN, rel: string): Promise<{ folders: string[]; notes: string[] }> {
    const all = await readdir(path.join(await realpath(root), base, rel), { withFileTypes: true }).catch(() => []);
    const real = all.filter((e) => !e.isSymbolicLink() && !e.name.startsWith('.'));
    return { folders: real.filter((e) => e.isDirectory()).map((e) => e.name).sort(), notes: real.filter((e) => e.isFile() && /\.md$/i.test(e.name)).map((e) => e.name.slice(0, -3)).sort() };
  }
  /** A page that holds more than what Milo wrote is kept as it was, outside of the vault, before Milo changes it. */
  private async copy(rel: string, text: string) {
    if (!this.copies) return;
    const to = path.join(this.copies, hash(`${rel}\n${text}`).slice(0, 8), path.basename(rel));
    await mkdir(path.dirname(to), { recursive: true });
    await writeFile(to, text, 'utf8');
  }
  private async save(file: string, text: string) {
    const draft = path.join(path.dirname(file), `.milo-${randomBytes(6).toString('hex')}.tmp`);
    try {
      await writeFile(draft, text, 'utf8');
      await rename(draft, file);
    } catch (e) {
      await rm(draft, { force: true });
      throw e;
    }
  }

  /** `story`: the project's page of the diary, without its properties. It stands first, and what agents noted comes below it. */
  async project(root: string, p: ProjectPage, story: string | null = null): Promise<boolean> {
    if (!p.entries.length && !p.rules.length && !story) return false;
    const line = (e: MemoryEntry) => `- ${tame(this.clean(memoryLine(e)))} _(${e.at.slice(0, 10)}, ${e.by})_`;
    const part = (kind: MemoryEntry['kind']) => {
      const all = p.entries.filter((e) => e.kind === kind).reverse();
      return all.length ? `${story ? '###' : '##'} ${MEMORY_LABEL[kind]}\n${all.map(line).join('\n')}` : '';
    };
    const noted = [
      part('state'), part('decided'), p.rules.length ? `${story ? '###' : '##'} Your rules\n${p.rules.map((r) => `- ${tame(this.clean(r))}`).join('\n')}` : '', part('fact'), part('worked'), part('failed'),
    ].filter(Boolean).join('\n\n');
    const body = story ? [story.trim(), noted && `## What Milo keeps in mind for its agents\n\n${noted}`].filter(Boolean).join('\n\n') : `> [!info] Milo wrote this part and keeps it up to date. What you write below it stays.\n\n${noted}`;
    // The day changes only together with the words, so that a note does not change for nothing.
    const key = `vault.said/${p.id}`;
    const now = hash(`${p.name}\n${p.apart}\n${body}`);
    const last = this.store.get<{ hash: string; day: string } | null>(key, null);
    const updated = last?.hash === now ? last.day : day(new Date().toISOString());
    const { wrote } = await this.put(root, 'Projects', p.id, fileName(p.name), head({ title: p.name, type: 'project', 'made-by': 'Milo', updated, private: p.apart || Boolean(story), 'milo-id': p.id }), body, story ? MY_NOTES : '');
    this.store.set(key, { hash: now, day: updated });
    return wrote;
  }

  async chat(root: string, c: ChatPage): Promise<boolean> {
    const said = conversation(c, this.clean, this.label);
    if (!said.length) return false;
    const first = said[0].at;
    const body = said.map((m) => `## ${m.who}\n${minute(m.at)}${m.model ? ` · ${tame(m.model)}` : ''} ^m-${messageMark(m.id)}\n\n${lower(m.text)}`).join('\n\n');
    const front = head({ title: c.title, type: 'chat', service: 'Milo', 'made-by': 'Milo', date: day(first), updated: day(said.at(-1)!.at), project: c.project ? [c.project] : [], private: c.apart, 'milo-id': c.id });
    return (await this.put(root, 'Chats', c.id, `${new Date(first).getFullYear()}/${day(first)} ${fileName(c.title)}`, front, body)).wrote;
  }

  /** What agents would change in the user's own notes. Milo never changes those itself. */
  async suggestions(root: string, all: (VaultSuggestion & { path: string; message: string })[]): Promise<boolean> {
    const home = await this.home(root);
    const file = await this.inside(home, 'Suggestions.md');
    const before = await readFile(file, 'utf8').catch(() => '');
    if (before && (await this.idOf(file)) !== 'suggestions') return false;
    if (!before && !all.length) return false;
    const link = (s: { path: string; message: string; title: string }) => `[[${s.path.replace(/\.md$/i, '')}${s.message ? `#^${s.message}` : ''}|${s.title.replace(/[[\]|]/g, ' ')}]]`;
    const body = all.length ? all.map((s) => `- ${link(s)}: ${tame(this.clean(s.text)).replace(/\s+/g, ' ')} _(${s.at.slice(0, 10)}, ${s.by})_`).join('\n') : 'Nothing is waiting.';
    const text = `${head({ title: 'Suggestions', type: 'suggestions', 'made-by': 'Milo', private: false, 'milo-id': 'suggestions' })}> [!info] Changes that agents suggest for your own notes. Milo never changes those itself. Put a line away in Milo, under Settings, Memory, Your vault.\n\n${body}\n`;
    if (text === before) return false;
    await this.save(file, text);
    return true;
  }
}
