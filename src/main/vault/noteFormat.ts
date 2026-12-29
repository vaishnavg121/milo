import { VAULT_FORMAT } from '../../shared/vault';

/**
 * Notes of the vault in format 1, as the importer "chats to vault" writes them (its docs/NOTE-FORMAT.md). What this
 * does not know for sure it does not read: a note without a clear "private: false" stays closed.
 */
export type Properties = Record<string, string | number | boolean | null | (string | number | boolean | null)[]>;
export type NoteMessage = { /** `m-ca978112ca`, empty for the user's own text around the chat. */ id: string; who: string; mine: boolean; at: string; text: string };
export type Note =
  | { state: 'private' | 'other' | 'unreadable' }
  | { state: 'ready'; id: string; title: string; type: string; service: string; accounts: string[]; date: string; messages: NoteMessage[] };

const PLAIN: Record<string, string> = { n: '\n', t: '\t', r: '\r', '0': '\0', '"': '"', '\\': '\\', '/': '/', ' ': ' ' };
/** One value on its line. Throws on everything that is not simple, so that nothing is guessed. */
function scalar(raw: string): string | number | boolean | null {
  const s = raw.trim();
  if (s.startsWith('"')) {
    const m = s.match(/^"((?:[^"\\]|\\.)*)"\s*(?:#.*)?$/);
    if (!m) throw Error('quotes');
    return m[1].replace(/\\(?:x([0-9a-fA-F]{2})|u([0-9a-fA-F]{4})|U([0-9a-fA-F]{8})|(.))/g, (_, x, u, U, c) => {
      if (c === undefined) return String.fromCodePoint(parseInt(x || u || U, 16));
      if (!(c in PLAIN)) throw Error('escape');
      return PLAIN[c];
    });
  }
  if (s.startsWith("'")) {
    const m = s.match(/^'((?:[^']|'')*)'\s*(?:#.*)?$/);
    if (!m) throw Error('quotes');
    return m[1].replaceAll("''", "'");
  }
  const plain = s.replace(/(?:^|\s)#.*$/, '').trim();
  if (/^[&*!|>%@`{}[\],]/.test(plain) || /^[-?:](?:\s|$)/.test(plain) || /:\s|:$/.test(plain)) throw Error('not simple');
  if (/^(?:|~|null|Null|NULL)$/.test(plain)) return null;
  if (/^(?:true|True|TRUE)$/.test(plain)) return true;
  if (/^(?:false|False|FALSE)$/.test(plain)) return false;
  if (/^[-+]?\d+$/.test(plain)) return Number(plain);
  return plain;
}
function flow(raw: string) {
  const m = raw.trim().match(/^\[(.*)\]\s*(?:#.*)?$/);
  if (!m) throw Error('list');
  const parts = m[1].match(/\s*(?:"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^,"'[\]]+)\s*(?:,|$)/g) || [];
  if (parts.join('').length !== m[1].length) throw Error('list');
  return parts.map((p) => scalar(p.replace(/,\s*$/, '')));
}

/** The YAML at the top. Obsidian writes only simple values and lists of them; anything else makes the note unreadable. */
export function properties(yaml: string): Properties {
  const out: Properties = Object.create(null);
  const lines = yaml.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const m = line.match(/^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s:#"'[\]{},&*!|>%@`-][^:#]*?)\s*:(?:\s(.*))?$/);
    if (!m) throw Error('line');
    const key = String(scalar(m[1]));
    if (key in out) throw Error('twice');
    const rest = (m[2] || '').trim();
    const follows: string[] = [];
    while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || /^-\s/.test(lines[i + 1]) || lines[i + 1] === '-' || (!lines[i + 1].trim() && /^\s+\S/.test(lines[i + 2] || '')))) follows.push(lines[++i]);
    if (/^[|>][-+]?\d?$/.test(rest)) out[key] = follows.map((l) => l.trim()).join(rest[0] === '|' ? '\n' : ' ').trim();
    else if (!rest || rest.startsWith('#')) {
      const items = follows.filter((l) => l.trim() && !/^\s*#/.test(l));
      if (!items.every((l) => /^\s*-(?:\s|$)/.test(l))) throw Error('nested');
      out[key] = items.length ? items.map((l) => scalar(l.replace(/^\s*-/, ''))) : null;
    } else if (follows.some((l) => l.trim())) throw Error('continued');
    else out[key] = rest.startsWith('[') ? flow(rest) : scalar(rest);
  }
  return out;
}
/** Splits a note into its properties and the rest. Null: it has none that can be read. */
export function frontMatter(text: string): { props: Properties; body: string } | null {
  const all = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const m = all.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!m) return null;
  try {
    return { props: properties(m[1]), body: all.slice(m[0].length) };
  } catch {
    return null;
  }
}

const said = (v: Properties[string]) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
/** Closed callouts hold tool calls, thinking, sources and attached text. */
function visible(lines: string[]) {
  const out: string[] = [];
  let shut = false;
  for (const line of lines) {
    if (/^>\s*\[!(?:example|quote|note)\]-/i.test(line)) shut = true;
    else if (!line.startsWith('>')) shut = false;
    if (!shut) out.push(line);
  }
  return out.join('\n').trim();
}
const STAMP = /^(\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2})?)?.*?\^(m-[0-9a-f]{10})\s*$/;

/** The next words are the heading of a message, with its stamp. */
function followed(lines: string[], from: number) {
  while (from < lines.length && !lines[from].trim()) from++;
  return /^## \S/.test(lines[from] || '') && STAMP.test(lines[from + 1] || '');
}
/** The visible messages between the importer's marks. A step in between and older versions of an answer are left out. */
function messages(text: string): NoteMessage[] {
  const out: NoteMessage[] = [];
  const lines = text.split('\n');
  let now: (Omit<NoteMessage, 'text'> & { lines: string[] }) | null = null;
  let fence = '';
  const end = () => {
    if (now) {
      const { lines: own, ...head } = now;
      const words = visible(own);
      if (words) out.push({ ...head, text: words });
    }
    now = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const heading = line.match(/^(#{2}|#{5}) (\S.*)$/);
    const stamp = heading && lines[i + 1]?.match(STAMP);
    // A heading with its stamp is a message, also when a code block before it was never closed.
    if (heading && stamp) {
      end();
      fence = '';
      if (heading[1].length === 2) now = { id: stamp[2], who: heading[2].trim(), mine: heading[2].trim() === 'You', at: (stamp[1] || '').slice(0, 10), lines: [] };
      i++;
      continue;
    }
    const mark = line.match(/^\s*(`{3,}|~{3,})/)?.[1];
    if (mark) fence = !fence ? mark : mark[0] === fence[0] && mark.length >= fence.length ? '' : fence;
    if (line.trim() === '# Other versions' && (!fence || followed(lines, i + 1))) break;
    (now as { lines: string[] } | null)?.lines.push(line);
  }
  end();
  return out;
}

export function readNote(text: string): Note {
  const all = frontMatter(text);
  // A note whose "private" is missing or cannot be read counts as private.
  if (!all || all.props.private !== false) return { state: 'private' };
  const p = all.props;
  if (p['ctv-format'] !== VAULT_FORMAT) return { state: 'other' };
  const id = said(p['ctv-id']);
  const open = all.body.match(/^<!-- ctv:([0-9a-zA-Z-]+) -->[ \t]*$/m);
  const close = all.body.match(/^<!-- \/ctv -->[ \t]*$/m);
  if (!id || !open || !close || close.index! < open.index!) return { state: 'unreadable' };
  const inner = all.body.slice(open.index! + open[0].length, close.index!);
  const own = [all.body.slice(0, open.index!), all.body.slice(close.index! + close[0].length)].join('\n').trim();
  const type = said(p.type) || 'chat';
  const service = said(p.service);
  const list = Array.isArray(p.account) ? p.account : [p.account];
  const date = (said(p.updated) || said(p.date)).slice(0, 10);
  const found = type === 'chat' ? messages(inner) : [{ id: '', who: service || 'a chat service', mine: false, at: date, text: visible(inner.split('\n')) }].filter((m) => m.text);
  return {
    state: 'ready', id, title: said(p.title) || 'Untitled', type, service, accounts: list.map(said).filter(Boolean), date,
    messages: [...found, ...(own ? [{ id: '', who: 'You', mine: true, at: date, text: own }] : [])],
  };
}
