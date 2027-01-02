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

/** What a page tells its visitor after something went to another person. */
const SENT = /["'`>]([^"'`<>\n]{0,60}\b(?:(?:message|inquiry|enquiry|request|form|application|reservation|booking|order|e-?mail)\b[^"'`<>\n]{0,24}\b(?:sent|submitted)\b|(?:sent|submitted) successfully\b|(?:I|we)(?:[’']ll| will) (?:be in touch|get back to you|reply|write (?:back|to you)|e-?mail you)\b)[^"'`<>\n]{0,80})/i;
/** A form that says “sent” although nothing in the page sends anything: the visitor's words would be lost. */
export function pretendedForm(html: string, scripts: string[]): string[] {
  if (!/<form\b/i.test(html) && !scripts.some((s) => /<form\b|createElement\(\s*["']form/i.test(s))) return [];
  // A way to send that only stands in a comment is none.
  const code = scripts.map((s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:"'`\\])\/\/[^\n]*/g, '$1').replace(/\\(['"`])/g, '’')).join('\n'), page = html.replace(/<!--[\s\S]*?-->/g, ' ');
  // An address that still waits for its real value leads nowhere, and neither does one that a script holds back.
  const blank = /\byour[-_ ]?\w*[-_]?(?:id|form|key|endpoint)\b|YOUR_|\bx{4,}\b|\/\/(?:www\.|api\.)?example\.(?:com|org|net)/i;
  const to = [...page.matchAll(/<form\b[^>]*\baction\s*=\s*["']?([^"'\s>]+)/gi)].map((m) => m[1]).filter((a) => !a.startsWith('#') && !blank.test(a));
  const held = /preventDefault\s*\(/.test(code) && !/\.(?:submit|requestSubmit)\s*\(/.test(code);
  if (/\baxios\b|XMLHttpRequest|sendBeacon|WebSocket|mailto:/.test(code) || [...code.matchAll(/\bfetch\s*\(([^\n]{0,120})/g)].some((m) => !blank.test(m[1])) || (to.length && !held)) return [];
  const said = SENT.exec(code) || SENT.exec(page);
  if (!said || /\b(?:not|nothing|never|draft|demo|example)\b/i.test(said[1])) return [];
  return [`The page tells its visitor “${said[1].trim().slice(0, 90)}”, but nothing in it sends anything, so the message would be lost. Without a server, open the visitor's own mail program with the words filled in (mailto:) and say so, or say plainly that nothing was sent.`];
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
  const scripts: string[] = [], others: string[] = [];
  const walk = (folder: string, depth: number) => {
    if (depth > 3 || scripts.length > 200) return;
    let entries: import('node:fs').Dirent[] = [];
    try {
      entries = readdirSync(folder, { withFileTypes: true });
    } catch {}
    for (const e of entries)
      if (e.isDirectory()) SKIP.test(e.name) || walk(path.join(folder, e.name), depth + 1);
      else if (e.isFile() && /\.[cm]?[jt]sx?$/.test(e.name)) (/(^|[.-])(test|spec)[.-]/i.test(e.name) || e.name === 'site3d.js' ? others : scripts).push(read(path.join(folder, e.name)));
  };
  walk(root, 0);
  const all = [html, ...sheets.values(), ...scripts, ...others].join('\n');
  const label = (file: string) => path.relative(root, file).replaceAll('\\', '/');
  return [...pretendedForm(html, [...scripts, ...[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1])]), ...[...sheets].flatMap(([file, css]) => cssFaults(label(file), css, all)), ...(inline ? cssFaults(`${label(page)} (style)`, inline, all) : [])].slice(0, 10);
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
