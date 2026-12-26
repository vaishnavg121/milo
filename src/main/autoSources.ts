import { lstat, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { AutoReference, AutoRun, AutoSource, AutoTest } from '../shared/auto';

/**
 * Whether everything in a document of the user's really is in the finished product. Milo measures it from the
 * words and numbers of each page, so that it never rests on what an agent says about its own work.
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

/** Codes, numbers and longer words: what tells one page from another. */
const words = (text: string) => new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => (/\p{N}/u.test(w) ? w.length >= 3 : w.length >= 5)));
const FEW_WORDS = 8;
/** A page with less than this share of its words in the product is missing there. Data may be stored in another form, so it is low. */
const MISSING_SHARE = 0.35;

export type Coverage = { parts: number; missing: string[] };
/** Null when the text says too little to measure. */
export function coverage(source: string, product: string): Coverage | null {
  const parts = partsOf(source).map((p) => ({ ...p, words: words(p.text) }));
  const seen = new Map<string, number>();
  for (const p of parts) for (const w of p.words) seen.set(w, (seen.get(w) || 0) + 1);
  const there = words(product);
  // What stands on many pages, such as a heading, says nothing about one of them.
  const often = Math.max(2, parts.length * 0.15);
  const told = parts.map((p) => ({ name: p.name, own: [...p.words].filter((w) => seen.get(w)! <= often) })).filter((p) => p.own.length >= FEW_WORDS);
  if (!told.length) return null;
  return { parts: parts.length, missing: told.filter((p) => p.own.filter((w) => there.has(w)).length / p.own.length < MISSING_SHARE).map((p) => p.name) };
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
/** What the product itself holds: no tests, no notes, and not the user's file. */
export async function productText(root: string): Promise<string> {
  const found: string[] = [];
  let left = 60 * 1024 * 1024;
  const walk = async (folder: string, depth: number): Promise<void> => {
    for (const e of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
      if (e.isSymbolicLink() || SKIP.test(e.name)) continue;
      const file = path.join(folder, e.name);
      if (e.isDirectory()) {
        if (depth < 8) await walk(file, depth + 1);
      } else if (e.isFile() && !BINARY.test(e.name) && !/\.(md|log)$|[._-](test|spec)\.\w+$|^\.env/i.test(e.name)) {
        const { size } = await lstat(file);
        if (size > left || size > 20 * 1024 * 1024) continue;
        left -= size;
        found.push(await readFile(file, 'utf8').catch(() => ''));
      }
    }
  };
  await walk(root, 0);
  return found.join('\n');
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
    out[r.path] = text && !product.includes(path.basename(r.text!)) ? coverage(text, product) : null;
  }
  return out;
}

/** What the tester is told before it starts. */
export const measuredText = (run: AutoRun, measured: Measured) =>
  (run.references || []).filter(isDocument).map((r) => {
    const m = measured[r.path];
    const use = run.sourceUse?.[r.path];
    const what = !m ? 'Milo could not measure it.' : m.missing.length ? `Milo finds hardly any of the words and numbers of these parts in the product’s files: ${ranges(m.missing)} (of ${m.parts}).` : `Milo finds the words and numbers of all ${m.parts} parts in the product’s files.`;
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
    else if (use === 'all' && m) add('whole', `Milo found the contents of ${pages === 'everything' ? r.name : `${pages} of ${r.name}`} in the project. Single entries were not compared.`);
    else add('unchecked', `Nobody could check whether everything needed from ${r.name} is in the project${said?.found ? `: ${said.found}` : '.'}`);
  }
  return { sources, issues };
}

/** Documents the tester said nothing about, although it matters. */
export const unanswered = (run: AutoRun, answers: AutoTest['sources']) =>
  (run.references || []).filter((r) => isDocument(r) && run.sourceUse?.[r.path] !== 'guide' && !answers.some((a) => path.posix.basename(a.file.replaceAll('\\', '/')).startsWith(path.posix.basename(r.path))));
