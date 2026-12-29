import { createHash, randomBytes } from 'node:crypto';
import { lstat, mkdir, readdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Message } from '../../shared/contracts';
import { MEMORY_LABEL, memoryLine, splitMemory, type MemoryEntry } from '../../shared/projectMemory';
import { VAULT_OWN, type VaultSuggestion } from '../../shared/vault';
import { frontMatter } from './noteFormat';

const OPEN = '<!-- milo:start -->';
const SHUT = '<!-- milo:end -->';
export type ProjectPage = { id: string; name: string; /** It keeps to itself, so other programs should leave the note alone. */ apart: boolean; rules: string[]; entries: MemoryEntry[] };
export type ChatPage = { id: string; title: string; project: string | null; apart: boolean; messages: Message[] };

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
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

/** Writes Milo's own notes. Everything it touches lies in the folder "Milo" of the vault, and carries `made-by: "Milo"`. */
export class VaultWriter {
  constructor(
    private store: { get: <T>(key: string, fallback: T) => T; set: (key: string, value: unknown) => void },
    private clean: (text: string) => string,
    private label: (runtime: string | null) => string,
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
  /** Where a page of Milo's is now: the user may have renamed or moved it inside "Milo". */
  private async place(home: string, kind: 'Projects' | 'Chats', id: string, name: string): Promise<string> {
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
  private async put(root: string, kind: 'Projects' | 'Chats', id: string, name: string, front: string, body: string): Promise<{ rel: string; wrote: boolean }> {
    const home = await this.home(root);
    const rel = await this.place(home, kind, id, name);
    const file = await this.inside(home, rel);
    const before = (await readFile(file, 'utf8').catch(() => '')).replace(/\r\n?/g, '\n');
    const rest = frontMatter(before)?.body ?? '';
    const from = rest.indexOf(OPEN);
    const to = rest.lastIndexOf(SHUT);
    const kept = from >= 0 && to > from ? [rest.slice(0, from), rest.slice(to + SHUT.length)] : ['', rest.trim() ? `\n\n${rest.trim()}\n` : '\n'];
    const text = `${front}${kept[0]}${OPEN}\n${body.trim()}\n${SHUT}${kept[1]}`;
    this.store.set(`vault.page/${id}`, rel);
    if (text === before) return { rel, wrote: false };
    await this.save(file, text);
    return { rel, wrote: true };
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

  async project(root: string, p: ProjectPage): Promise<boolean> {
    if (!p.entries.length && !p.rules.length) return false;
    const line = (e: MemoryEntry) => `- ${tame(this.clean(memoryLine(e)))} _(${e.at.slice(0, 10)}, ${e.by})_`;
    const part = (kind: MemoryEntry['kind']) => {
      const all = p.entries.filter((e) => e.kind === kind).reverse();
      return all.length ? `## ${MEMORY_LABEL[kind]}\n${all.map(line).join('\n')}` : '';
    };
    const body = [
      '> [!info] Milo wrote this part and keeps it up to date. What you write above or below it stays.',
      part('state'), part('decided'), p.rules.length ? `## Your rules\n${p.rules.map((r) => `- ${tame(this.clean(r))}`).join('\n')}` : '', part('fact'), part('worked'), part('failed'),
    ].filter(Boolean).join('\n\n');
    // The day changes only together with the words, so that a note does not change for nothing.
    const key = `vault.said/${p.id}`;
    const now = hash(`${p.name}\n${p.apart}\n${body}`);
    const last = this.store.get<{ hash: string; day: string } | null>(key, null);
    const updated = last?.hash === now ? last.day : day(new Date().toISOString());
    const { wrote } = await this.put(root, 'Projects', p.id, fileName(p.name), head({ title: p.name, type: 'project', 'made-by': 'Milo', updated, private: p.apart, 'milo-id': p.id }), body);
    this.store.set(key, { hash: now, day: updated });
    return wrote;
  }

  async chat(root: string, c: ChatPage): Promise<boolean> {
    const said = c.messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && m.state !== 'streaming').map((m) => ({ m, text: tame(this.clean(m.role === 'assistant' ? splitMemory(m.content).text : m.content)).trim() })).filter((x) => x.text);
    if (!said.length) return false;
    const first = said[0].m.createdAt;
    const body = said.map(({ m, text }) => `## ${m.role === 'user' ? 'You' : this.label(m.agentId)}\n${minute(m.createdAt)}${m.role === 'assistant' && m.modelId ? ` · ${tame(m.modelId)}` : ''} ^m-${hash(m.id).slice(0, 10)}\n\n${lower(text)}`).join('\n\n');
    const front = head({ title: c.title, type: 'chat', service: 'Milo', 'made-by': 'Milo', date: day(first), updated: day(said.at(-1)!.m.createdAt), project: c.project ? [c.project] : [], private: c.apart, 'milo-id': c.id });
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
    const text = `${head({ title: 'Suggestions', type: 'suggestions', 'made-by': 'Milo', private: false, 'milo-id': 'suggestions' })}${OPEN}\n> [!info] Changes that agents suggest for your own notes. Milo never changes those itself. Put a line away in Milo, under Settings, Memory, Your vault.\n\n${body}\n${SHUT}\n`;
    if (text === before) return false;
    await this.save(file, text);
    return true;
  }
}
