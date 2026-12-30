import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import path from 'node:path';

/**
 * Faults in a page's styles that a browser ignores without a word: a value without its colon, or a variable
 * that is used and never set. The page then shows plain text, although every test passes.
 */
export function cssFaults(name: string, css: string, elsewhere = ''): string[] {
  const clean = css
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/url\([^)]*\)/gi, 'url()')
    .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
  const wrong: string[] = [];
  let depth = 0;
  let from = 0;
  const check = (end: number) => {
    const text = clean.slice(from, end).trim();
    if (!depth || !text || text.startsWith('@') || /^[-\w*]+\s*:/.test(text)) return;
    const line = clean.slice(0, from + clean.slice(from, end).search(/\S/)).split('\n').length;
    wrong.push(`${name}, line ${line}: “${text.replace(/\s+/g, ' ').slice(0, 60)}” is not a valid setting (name: value), so the browser ignores it.`);
  };
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (c !== '{' && c !== '}' && c !== ';') continue;
    if (c === '{') depth++;
    else {
      check(i);
      if (c === '}') depth = Math.max(0, depth - 1);
    }
    from = i + 1;
  }
  const out = wrong.slice(0, 3);
  if (wrong.length > 3) out.push(`${name}: ${wrong.length - 3} more settings of this kind are ignored.`);
  if (depth) out.push(`${name}: a “}” is missing, so rules at the end are ignored.`);
  const all = `${clean}\n${elsewhere}`;
  const unset = [...new Set([...clean.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].map((m) => m[1]))].filter((v) => !new RegExp(`${v}(?![\\w-])\\s*(:|['"\`]\\s*[,:\\]])`).test(all));
  if (unset.length) out.push(`${name}: used but never set: ${unset.slice(0, 8).join(', ')}${unset.length > 8 ? ` and ${unset.length - 8} more` : ''}.`);
  return out;
}

const SKIP = /^(node_modules|\.git|\.milo|dist|build|out|coverage|references)$/;

/** The styles of the page itself: linked files inside the project, and what stands in the page. */
export function pageCssFaults(root: string, page: string): string[] {
  const read = (file: string) => {
    try {
      const real = realpathSync(file);
      return real.toLowerCase().startsWith(realpathSync(root).toLowerCase() + path.sep) && lstatSync(real).size < 1_000_000 ? readFileSync(real, 'utf8') : '';
    } catch {
      return '';
    }
  };
  const html = read(page);
  const sheets = new Map<string, string>();
  const add = (from: string, href: string) => {
    if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(href)) return;
    const file = path.resolve(path.dirname(from), decodeURI(href.split(/[?#]/)[0]));
    if (sheets.has(file) || sheets.size >= 30) return;
    const css = read(file);
    sheets.set(file, css);
    for (const m of css.matchAll(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)/g)) add(file, m[1]);
  };
  try {
    for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) if (/rel\s*=\s*["']?stylesheet/i.test(tag)) add(page, /href\s*=\s*["']?([^"'\s>]+)/i.exec(tag)?.[1] || 'data:');
  } catch {}
  const inline = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
  // A script may set a variable, and so may another sheet.
  const scripts: string[] = [];
  const walk = (folder: string, depth: number) => {
    if (depth > 3 || scripts.length > 200) return;
    let entries: import('node:fs').Dirent[] = [];
    try {
      entries = readdirSync(folder, { withFileTypes: true });
    } catch {}
    for (const e of entries)
      if (e.isDirectory()) SKIP.test(e.name) || walk(path.join(folder, e.name), depth + 1);
      else if (e.isFile() && /\.[cm]?[jt]sx?$/.test(e.name)) scripts.push(read(path.join(folder, e.name)));
  };
  walk(root, 0);
  const all = [html, ...sheets.values(), ...scripts].join('\n');
  const label = (file: string) => path.relative(root, file).replaceAll('\\', '/');
  return [...[...sheets].flatMap(([file, css]) => cssFaults(label(file), css, all)), ...(inline ? cssFaults(`${label(page)} (style)`, inline, all) : [])].slice(0, 10);
}

/** Words of a section that is only announced. */
const LATER = /\b(coming soon|under construction|not (?:yet )?implemented|placeholder|will (?:go|be (?:added|available)) here|to be added|lorem ipsum)\b/i;
/** “This section will appear here soon” announces a part; “Finished books will appear here” is how an empty list should speak. */
const SOON = /\b(?:section|view|page|screen|tab|part|feature|content|text)s? (will (?:appear|be shown|be) here)\b|\b(will (?:appear|be shown|be) here soon)\b/i;
/** The words with which a page only announces a part of itself. */
export const announced = (text: string) => {
  const found = LATER.exec(text) || SOON.exec(text);
  return found ? found[1] || found[2] : null;
};
