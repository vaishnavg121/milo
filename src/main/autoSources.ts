import { lstat, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { AutoReference, AutoRun, AutoSource, AutoTest } from '../shared/auto';

/**
 * Whether everything in a document of the user's really is in the finished product. Milo measures it from the
 * rows of each page, so that it never rests on what an agent says about its own work.
 */
export const isDocument = (r: AutoReference) => r.kind === 'pdf' || r.kind === 'document';

type Part = { name: string; text: string };
/** The pages, sheets or sections of a text that Milo read. */
export function partsOf(text: string): Part[] {
  const marks = [...text.matchAll(/^(?:--- (Page \d+) of \d+ ---|## (Sheet: .+))$/gm)];
  if (marks.length) return marks.map((m, i) => ({ name: m[1] || m[2], text: text.slice(m.index + m[0].length, marks[i + 1]?.index) }));
  const lines = text.split('\n');
  const size = 80;
  return Array.from({ length: Math.ceil(lines.length / size) }, (_, i) => ({ name: `Lines ${i * size + 1} to ${Math.min(lines.length, (i + 1) * size)}`, text: lines.slice(i * size, (i + 1) * size).join('\n') }));
}

const tokens = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
/** A row is in the product when this share of it stands together there. Rare words count more than those of every row. */
const TOGETHER = 0.85;
/** An entry may be this much longer in the product than its row, for the names of its fields. */
const LONGER = 3;
/** Rows with fewer different words could stand anywhere. */
const ROW_WORDS = 4;
/** When the best pages reach this share, the product keeps the rows as they are, and pages can be compared. */
const COMPARABLE = 0.7;
/** More rows would keep Milo busy for too long. */
const MOST_ROWS = 8000;

/** A page counts as there only from this share of its rows on. */
const SURE = 0.85;

export type Coverage = {
  parts: number;
  missing: string[];
  /** Milo cannot tell for these. Only when it is empty does nothing missing mean that everything is there. */
  unsure: string[];
};

/**
 * Compares rows, not single words: names, rooms and hours repeat on many pages, but the same ones together do not.
 * Null when the text says too little to measure.
 */
export function coverage(source: string, product: string): Coverage | null {
  const all = tokens(unescaped(product));
  const places = new Map<string, number[]>();
  all.forEach((w, i) => {
    const at = places.get(w);
    if (at) at.push(i);
    else places.set(w, [i]);
  });
  const said = new Map<string, number>();
  for (const w of tokens(source)) said.set(w, (said.get(w) || 0) + 1);
  const total = [...said.values()].reduce((x, y) => x + y, 0);
  const weight = (w: string) => Math.log(1 + total / said.get(w)!) * (w.length === 1 ? 0.5 : 1);
  const sum = (list: string[]) => list.reduce((x, w) => x + weight(w), 0);
  /** Where the entries of a row may be in the product, each named by the place of its rarest word. */
  const entries = (row: string[]): number[] => {
    const need = sum(row) * TOGETHER;
    // The rarest words lead to the entry fastest; one of them may be written differently in the product.
    const lead = row.filter((w) => places.has(w)).sort((a, b) => places.get(a)!.length - places.get(b)!.length);
    if (sum(lead) < need) return [];
    const length = row.length * LONGER;
    const words = new Set(row);
    const near = (i: number) => {
      // Every stretch of that length around the word.
      const last = new Map<string, number>();
      for (let k = Math.max(0, i - length + 1); k < Math.min(all.length, i + length); k++) {
        if (!words.has(all[k])) continue;
        last.set(all[k], k);
        if (k >= i && sum([...last].filter(([, at]) => at > k - length).map(([x]) => x)) >= need) return true;
      }
      return false;
    };
    for (const w of lead.slice(0, 3)) {
      const at = places.get(w)!.slice(0, 400).filter(near);
      if (at.length) return at;
    }
    return [];
  };
  const rows = partsOf(source).map((p) => ({ name: p.name, empty: /^\s*(\(empty\)|\(nothing to read on this page\))?\s*$/.test(p.text), rows: p.text.split('\n').map((l) => [...new Set(tokens(l))]).filter((r) => r.length >= ROW_WORDS) }));
  // A heading that stands on many pages says nothing about one of them.
  const seen = new Map<string, number>();
  for (const p of rows) for (const key of new Set(p.rows.map((r) => r.join(' ')))) seen.set(key, (seen.get(key) || 0) + 1);
  const often = Math.max(2, rows.length * 0.15);
  const told = rows.map((p) => ({ ...p, rows: p.rows.filter((r) => seen.get(r.join(' '))! <= often) }));
  const every = told.flatMap((p) => p.rows.map((row) => ({ page: p.name, row })));
  if (every.length > MOST_ROWS) return { parts: rows.length, missing: [], unsure: rows.map((p) => p.name) };
  // A row that is printed on four pages has to be there four times: each entry counts for one row, and those with the fewest places choose first.
  const taken = new Set<number>();
  // Which copy of a row is gone cannot be told, so then none of its pages is sure of it.
  const short = new Set<string>();
  const claimed: { page: string; key: string }[] = [];
  const there = new Map<string, number>();
  const own = new Map<string, number>();
  const add = (to: Map<string, number>, name: string) => to.set(name, (to.get(name) || 0) + 1);
  for (const { page, key, at } of every.map((e) => ({ page: e.page, key: e.row.join(' '), at: entries(e.row) })).sort((a, b) => a.at.length - b.at.length)) {
    if (!at.length) continue;
    add(there, page);
    const free = at.find((i) => !taken.has(i));
    if (free === undefined) short.add(key);
    else {
      taken.add(free);
      claimed.push({ page, key });
    }
  }
  for (const c of claimed) if (!short.has(c.key)) add(own, c.page);
  // `share` also counts entries that belong to another page: only what is lost even then is called missing.
  const measured = told.filter((p) => p.rows.length).map((p) => ({ name: p.name, share: (there.get(p.name) || 0) / p.rows.length, sure: (own.get(p.name) || 0) / p.rows.length }));
  if (!measured.length) return null;
  const best = [...measured].sort((a, b) => b.share - a.share)[Math.floor(measured.length * 0.1)].share;
  const silent = told.filter((p) => !p.rows.length && !p.empty).map((p) => p.name);
  // Nothing of any page: it is not there. Something in between: the product keeps the data in another form.
  if (best < COMPARABLE) return measured.every((p) => p.share < 0.05) && !shares(source, places) ? { parts: rows.length, missing: measured.map((p) => p.name), unsure: silent } : { parts: rows.length, missing: [], unsure: rows.map((p) => p.name) };
  return { parts: rows.length, missing: measured.filter((p) => p.share < best * 0.5).map((p) => p.name), unsure: [...measured.filter((p) => p.share >= best * 0.5 && p.sure < SURE).map((p) => p.name), ...silent] };
}

/** A name stored as "Mira\\nHolt" is two words. */
const unescaped = (code: string) => code.replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))).replace(/\\[nrt]/g, ' ');

/** Whether at least some of the source's own words are in the product at all. */
function shares(source: string, places: Map<string, unknown>) {
  const own = [...new Set(tokens(source))].filter((w) => w.length >= 5);
  return own.filter((w) => places.has(w)).length > own.length * 0.2;
}

/** “Page 3 to 9, Page 12”. */
export function ranges(names: string[]): string {
  const out: { first: string; last: string; end: number }[] = [];
  for (const name of names) {
    const n = Number(/^Page (\d+)$/.exec(name)?.[1] || 0);
    const before = out.at(-1);
    if (n && before && before.end === n - 1) Object.assign(before, { last: String(n), end: n });
    else out.push({ first: name, last: '', end: n || -1 });
  }
  const shown = out.map((r) => (r.last ? `${r.first} to ${r.last}` : r.first));
  return shown.length > 8 ? `${shown.slice(0, 8).join(', ')} and ${shown.length - 8} more` : shown.join(', ');
}

const SKIP = /^(references|node_modules|\.git|\.milo|\.venv|venv|__pycache__|tests?|__tests__)$/i;
const BINARY = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|woff2?|ttf|otf|mp[34]|wasm|exe|dll|docx|xlsx|pptx)$/i;
/** What the product itself holds: no tests, no notes, and not the user's file. Null when it is too much to go through. */
export async function productText(root: string): Promise<string | null> {
  const found: string[] = [];
  let left = 16 * 1024 * 1024;
  const walk = async (folder: string, depth: number): Promise<void> => {
    for (const e of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
      if (e.isSymbolicLink() || SKIP.test(e.name)) continue;
      const file = path.join(folder, e.name);
      if (e.isDirectory()) {
        if (depth < 8) await walk(file, depth + 1);
      } else if (e.isFile() && !BINARY.test(e.name) && !/\.(md|log)$|[._-](test|spec)\.\w+$|^\.env/i.test(e.name)) {
        const { size } = await lstat(file);
        left -= size;
        if (left < 0) return;
        found.push(await readFile(file, 'utf8').catch(() => ''));
      }
    }
  };
  await walk(root, 0);
  return left < 0 ? null : found.join('\n');
}

export type Measured = Record<string, Coverage | null>;
export async function measureSources(root: string, references: AutoReference[]): Promise<Measured> {
  const documents = references.filter((r) => isDocument(r) && r.text);
  if (!documents.length) return {};
  const product = await productText(root);
  const out: Measured = {};
  for (const r of documents) {
    const text = await readFile(path.join(root, r.text!), 'utf8').catch(() => '');
    // A product that opens the text itself cannot be measured by what its own files hold.
    out[r.path] = text && product !== null && !product.includes(path.basename(r.text!)) ? coverage(text, product) : null;
  }
  return out;
}

/** What the tester is told before it starts. */
export const measuredText = (run: AutoRun, measured: Measured) =>
  (run.references || []).filter(isDocument).map((r) => {
    const m = measured[r.path];
    const use = run.sourceUse?.[r.path];
    const what = !m ? 'Milo could not measure it.' : m.missing.length ? `Milo finds hardly any of the rows of these parts in the product’s files: ${ranges(m.missing)} (of ${m.parts}).` : m.unsure.length ? `Milo cannot tell for ${m.unsure.length === m.parts ? 'any part' : ranges(m.unsure)} (of ${m.parts}), so your count decides.` : `Milo finds the rows of all ${m.parts} parts in the product’s files.`;
    return `${r.path}${use ? ` (${{ all: 'everything in it belongs in the product', some: 'part of it belongs in the product', guide: 'only a guide' }[use]})` : ''}: ${what}`;
  });

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
/** How far each document is in the product: from Milo's measurement and what the tester counted. `again`: this was sent back before. */
export function judgeSources(run: AutoRun, measured: Measured, answers: AutoTest['sources'], again: boolean): { sources: AutoSource[]; issues: string[] } {
  const sources: AutoSource[] = [];
  const issues: string[] = [];
  for (const r of (run.references || []).filter(isDocument)) {
    const said = answers.find((a) => a.file.replaceAll('\\', '/').replace(/^\.\//, '') === r.path || a.file === r.text || path.posix.basename(a.file.replaceAll('\\', '/')) === path.posix.basename(r.path));
    const use = run.sourceUse?.[r.path] || said?.use;
    if (use === 'guide') continue;
    const m = measured[r.path];
    const pages = m && r.kind === 'pdf' ? `all ${m.parts} pages` : 'everything';
    // A yes without what was counted is only an opinion.
    const whole = said?.complete === true && Boolean(said.found);
    const lost = use === 'all' && m ? m.missing : [];
    const missing = [...(lost.length ? [ranges(lost)] : []), ...(said?.complete === false ? said.missing : [])];
    const add = (state: AutoSource['state'], text: string) => sources.push({ file: r.name, state, text: cut(text, 500) });
    // Milo's measurement and an agent that counted twice disagree: neither is certain.
    if (lost.length && whole && again) add('unchecked', `It is not certain that everything in ${r.name} is in the project. The tester found it complete (${said!.found}), but Milo finds little of ${ranges(lost)}.`);
    else if (missing.length) {
      add('missing', `Not everything in ${r.name} is in the project. Missing: ${missing.join('; ')}`);
      issues.push(`Not everything in ${r.path} is in the product. Missing: ${missing.join('; ')}. ${said?.found ? `Counted: ${said.found}. ` : ''}${r.text ? `Its whole text is in ${r.text}: ` : ''}take over what is missing, from the first page to the last, and add a test that compares the counts with the source.`);
    } else if (whole) add('whole', use === 'some' ? `What the project needs from ${r.name} was compared with it: ${said!.found}` : `Checked against ${r.name}, ${pages}: ${said!.found}`);
    else if (use === 'all' && m && !m.unsure.length) add('whole', `Milo found the contents of ${pages === 'everything' ? r.name : `${pages} of ${r.name}`} in the project. Single entries were not compared.`);
    else add('unchecked', `Nobody could check whether everything needed from ${r.name} is in the project${said?.found ? `: ${said.found}` : '.'}`);
  }
  return { sources, issues };
}

/** Documents the tester said nothing about, although it matters. */
export const unanswered = (run: AutoRun, answers: AutoTest['sources']) =>
  (run.references || []).filter((r) => isDocument(r) && run.sourceUse?.[r.path] !== 'guide' && !answers.some((a) => path.posix.basename(a.file.replaceAll('\\', '/')).startsWith(path.posix.basename(r.path))));
