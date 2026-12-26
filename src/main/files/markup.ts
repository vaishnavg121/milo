/** A small reader for the XML inside documents, and for web pages. It never fetches anything or expands declared entities. */
export type Node = { tag: string; attrs: Record<string, string>; children: (Node | string)[] };

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', middot: '·', copy: '©', reg: '®', trade: '™', deg: '°', times: '×', shy: '' };
export const unescape = (text: string) =>
  text.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|[a-z]+);/gi, (all, code: string) => {
    if (code[0] !== '#') return NAMED[code] ?? all;
    const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return n >= 32 && n <= 0x10ffff && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : n === 9 || n === 10 ? String.fromCharCode(n) : all;
  });

const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'col', 'area', 'base', 'embed', 'source', 'track', 'wbr']);
const MOST_DEEP = 400;

/** Tags keep their prefix (w:p). With `html`, names are lower case and tags such as <br> need no end. */
export function parseMarkup(source: string, html = false): Node {
  const root: Node = { tag: '', attrs: {}, children: [] };
  const open: Node[] = [root];
  const add = (n: Node | string) => open.at(-1)!.children.push(n);
  let at = 0;
  while (at < source.length) {
    const lt = source.indexOf('<', at);
    if (lt < 0) {
      add(unescape(source.slice(at)));
      break;
    }
    if (lt > at) add(unescape(source.slice(at, lt)));
    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt + 4);
      at = end < 0 ? source.length : end + 3;
      continue;
    }
    if (source.startsWith('<![CDATA[', lt)) {
      const end = source.indexOf(']]>', lt + 9);
      add(source.slice(lt + 9, end < 0 ? undefined : end));
      at = end < 0 ? source.length : end + 3;
      continue;
    }
    // The end of the tag, leaving out ">" inside of quotes.
    let end = lt + 1;
    for (let quote = ''; end < source.length; end++) {
      const c = source[end];
      if (quote) quote = c === quote ? '' : quote;
      else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
    }
    const inside = source.slice(lt + 1, end);
    at = end + 1;
    if (inside[0] === '!' || inside[0] === '?') continue;
    if (inside[0] === '/') {
      const name = html ? inside.slice(1).trim().toLowerCase() : inside.slice(1).trim();
      const i = open.findLastIndex((n) => n.tag === name);
      if (i > 0) open.length = i;
      continue;
    }
    const name = /^[^\s/>]+/.exec(inside)?.[0];
    if (!name) continue;
    const node: Node = { tag: html ? name.toLowerCase() : name, attrs: {}, children: [] };
    for (const m of inside.slice(name.length).matchAll(/([^\s=/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.attrs[m[1]] = unescape(m[2] ?? m[3]);
    add(node);
    if (html && (node.tag === 'script' || node.tag === 'style')) {
      const close = source.toLowerCase().indexOf(`</${node.tag}`, at);
      at = close < 0 ? source.length : close;
    }
    if (!inside.endsWith('/') && !(html && VOID.has(node.tag)) && open.length < MOST_DEEP) open.push(node);
  }
  return root;
}

export const isNode = (n: Node | string): n is Node => typeof n !== 'string';
export const kids = (n: Node | null | undefined, tag?: string) => (n?.children || []).filter(isNode).filter((c) => !tag || c.tag === tag);
export const child = (n: Node | null | undefined, tag: string) => kids(n, tag)[0] || null;
/** Every node with one of these tags, in order, without looking inside of the found ones. */
export function find(n: Node | null | undefined, ...tags: string[]): Node[] {
  const out: Node[] = [];
  const walk = (x: Node) => {
    for (const c of kids(x)) tags.includes(c.tag) ? out.push(c) : walk(c);
  };
  if (n) walk(n);
  return out;
}
export const textOf = (n: Node | string): string => (typeof n === 'string' ? n : n.children.map(textOf).join(''));

const cell = (text: string) => text.replace(/\s*\n\s*/g, ' / ').replace(/\|/g, '\\|').trim();
/** Rows of cells as a Markdown table, without the empty rows and columns at its end. */
export function table(rows: string[][]): string {
  const kept = rows.map((r) => r.map(cell)).filter((r) => r.some(Boolean));
  const width = Math.max(0, ...kept.map((r) => r.findLastIndex(Boolean) + 1));
  if (!width) return '';
  const line = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => r[i] || '').join(' | ')} |`;
  return [line(kept[0]), `|${' --- |'.repeat(width)}`, ...kept.slice(1).map(line)].join('\n');
}

/** What a reader sees of a web page or a page of an e-book, as Markdown. */
export function pageText(html: string): string {
  const inline = (n: Node | string): string => {
    if (!isNode(n)) return n.replace(/\s+/g, ' ');
    if (n.tag === 'br') return '\n';
    if (n.tag === 'img') return n.attrs.alt ? `[Picture: ${n.attrs.alt}]` : '';
    return n.children.map(inline).join('');
  };
  const out: string[] = [];
  let line = '';
  const flush = () => {
    if (line.trim()) out.push(line.trim());
    line = '';
  };
  const walk = (n: Node | string) => {
    if (!isNode(n)) return void (line += n.replace(/\s+/g, ' '));
    if (/^(script|style|head|template|noscript)$/.test(n.tag)) return;
    if (n.tag === 'pre') {
      flush();
      out.push(`\`\`\`\n${textOf(n).trim()}\n\`\`\``);
    } else if (n.tag === 'table') {
      flush();
      out.push(table(find(n, 'tr').map((r) => kids(r).filter((c) => c.tag === 'td' || c.tag === 'th').map(inline))));
    } else if (/^(p|div|section|article|h[1-6]|li|ul|ol|blockquote|figure|figcaption|header|footer|main|body|html|dt|dd|hr|tr)$/.test(n.tag)) {
      flush();
      if (/^h[1-6]$/.test(n.tag)) line = `${'#'.repeat(Number(n.tag[1]))} `;
      if (n.tag === 'li') line = '- ';
      n.children.forEach(walk);
      flush();
    } else if (n.tag === 'br') line += '\n';
    else if (n.tag === 'img') line += inline(n);
    else n.children.forEach(walk);
  };
  walk(parseMarkup(html, true));
  flush();
  return out.filter(Boolean).join('\n\n');
}
