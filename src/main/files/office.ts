import path from 'node:path';
import { Parts } from './archive';
import { child, find, isNode, kids, pageText, parseMarkup, table, textOf, type Node } from './markup';
import { count, MOST_PICTURES, type FileReading, type Picture } from './types';

const PICTURE = /\.(png|jpe?g|gif|webp|bmp|tiff?)$/i;
/** Smaller ones are bullets, lines and icons. */
const LEAST_BYTES = 3000;

/** Pictures of a document by the order in which it mentions them, each once. */
class Pictures {
  readonly all: Picture[] = [];
  private known = new Map<string, string>();
  constructor(private parts: Parts) {}
  /** Its name, or null when it is none that is worth keeping. */
  take(part: string | undefined): string | null {
    if (!part || !PICTURE.test(part) || !this.parts.has(part)) return null;
    const before = this.known.get(part);
    if (before) return before;
    if (this.all.length >= MOST_PICTURES || this.parts.size(part) < LEAST_BYTES) return null;
    const name = `picture-${String(this.all.length + 1).padStart(2, '0')}${path.posix.extname(part).toLowerCase()}`;
    this.all.push({ name, data: this.parts.bytes(part)! });
    this.known.set(part, name);
    return name;
  }
}

/** What a part refers to: id -> type and path of the other part. */
function links(parts: Parts, part: string) {
  const { dir, base } = path.posix.parse(part);
  const xml = parts.text(path.posix.join(dir, '_rels', `${base}.rels`));
  return new Map(
    find(xml ? parseMarkup(xml) : null, 'Relationship')
      .filter((r) => r.attrs.TargetMode !== 'External' && r.attrs.Target)
      .map((r) => [r.attrs.Id, { type: r.attrs.Type?.split('/').at(-1) || '', part: r.attrs.Target.startsWith('/') ? r.attrs.Target.slice(1) : path.posix.join(dir, r.attrs.Target) }]),
  );
}
const xmlOf = (parts: Parts, part: string | undefined) => {
  const text = part && parts.text(part);
  return text ? parseMarkup(text) : null;
};
/** Office writes some things twice, for old versions: the first form is enough. */
const onlyNew = (n: Node): Node =>
  n.tag === 'mc:AlternateContent' ? { ...n, children: child(n, 'mc:Choice')?.children || child(n, 'mc:Fallback')?.children || [] } : n;
const lastWith = (xml: Node | null, name: string) => find(xml, name)[0] || null;

/** The numbers behind a chart. */
function chartText(xml: Node | null) {
  const points = (n: Node | null) => new Map(find(n, 'c:pt').map((p) => [Number(p.attrs.idx), textOf(child(p, 'c:v') || '')]));
  const series = find(xml, 'c:ser').map((s) => ({
    name: textOf(find(child(s, 'c:tx'), 'c:v')[0] || ''),
    labels: points(child(s, 'c:cat') || child(s, 'c:xVal')),
    values: points(child(s, 'c:val') || child(s, 'c:yVal')),
  }));
  if (!series.length) return '';
  const title = find(child(lastWith(xml, 'c:chart'), 'c:title'), 'a:t').map(textOf).join('');
  const labels = series.find((s) => s.labels.size)?.labels || new Map<number, string>();
  const rows = [...new Set(series.flatMap((s) => [...s.labels.keys(), ...s.values.keys()]))].sort((a, b) => a - b).slice(0, 500);
  return `Chart${title ? `: ${title}` : ''}\n\n${table([['', ...series.map((s, i) => s.name || `Series ${i + 1}`)], ...rows.map((r) => [labels.get(r) || String(r + 1), ...series.map((s) => s.values.get(r) || '')])])}`;
}

export function readDocx(data: Buffer): FileReading {
  const parts = new Parts(data);
  const main = parts.names().find((n) => /^word\/document\d*\.xml$/.test(n));
  const xml = xmlOf(parts, main);
  if (!xml) throw Error('This Word document has no text Milo can read.');
  const rels = links(parts, main!);
  const pictures = new Pictures(parts);
  // Headings by their level, because the names of styles differ between languages.
  const levels = new Map(find(xmlOf(parts, 'word/styles.xml'), 'w:style').map((s) => {
    const level = child(child(s, 'w:pPr'), 'w:outlineLvl')?.attrs['w:val'];
    return [s.attrs['w:styleId'], level !== undefined ? Number(level) + 1 : /^title$/i.test(s.attrs['w:styleId'] || '') ? 1 : 0];
  }));
  const lists = new Set(find(xmlOf(parts, 'word/styles.xml'), 'w:style').filter((s) => child(child(s, 'w:pPr'), 'w:numPr')).map((s) => s.attrs['w:styleId']));
  const inline = (given: Node | string): string => {
    if (!isNode(given)) return '';
    const n = onlyNew(given);
    switch (n.tag) {
      case 'w:t': case 'm:t': return textOf(n);
      case 'w:tab': return '\t';
      case 'w:br': case 'w:cr': return '\n';
      case 'w:noBreakHyphen': return '-';
      case 'w:del': case 'w:moveFrom': case 'w:pPr': case 'w:rPr': case 'w:instrText': return '';
      case 'w:footnoteReference': return `[note ${n.attrs['w:id']}]`;
      case 'w:endnoteReference': return `[endnote ${n.attrs['w:id']}]`;
      case 'w:commentReference': return `[comment ${n.attrs['w:id']}]`;
      case 'w:drawing': case 'w:pict': case 'w:object': {
        const alt = find(n, 'wp:docPr')[0]?.attrs.descr;
        const seen = [...find(n, 'a:blip').map((b) => b.attrs['r:embed']), ...find(n, 'v:imagedata').map((b) => b.attrs['r:id'])].map((id) => pictures.take(rels.get(id)?.part)).filter(Boolean);
        const charts = find(n, 'c:chart').map((c) => chartText(xmlOf(parts, rels.get(c.attrs['r:id'])?.part))).filter(Boolean);
        const boxes = find(n, 'w:txbxContent').map((b) => blocks(b));
        return [...seen.map((name) => `[Picture: ${name}${alt ? `, ${alt}` : ''}]`), ...charts.map((c) => `\n${c}\n`), ...boxes].join('\n');
      }
      default: return n.children.map(inline).join('');
    }
  };
  const blocks = (n: Node): string => {
    const out: string[] = [];
    for (const given of kids(n)) {
      const b = onlyNew(given);
      if (b.tag === 'w:p') {
        const text = b.children.map(inline).join('').trimEnd();
        if (!text.trim()) continue;
        const props = child(b, 'w:pPr');
        const own = child(props, 'w:outlineLvl')?.attrs['w:val'];
        const level = own !== undefined ? Number(own) + 1 : levels.get(child(props, 'w:pStyle')?.attrs['w:val'] || '') || 0;
        const list = child(props, 'w:numPr');
        const depth = Number(child(list, 'w:ilvl')?.attrs['w:val'] || 0);
        out.push(level >= 1 && level <= 6 ? `${'#'.repeat(level)} ${text.trim()}` : list || lists.has(child(props, 'w:pStyle')?.attrs['w:val'] || '') ? `${'  '.repeat(depth)}- ${text.trim()}` : text);
      } else if (b.tag === 'w:tbl') out.push(table(find(b, 'w:tr').map((r) => find(r, 'w:tc').map((c) => blocks(c)))));
      else if (!/Pr$/.test(b.tag)) out.push(blocks(b));
    }
    // A list stays together.
    return out.filter(Boolean).reduce((all, x) => all + (all ? (/^\s*- /.test(x) && /(^|\n)\s*- [^\n]*$/.test(all) ? '\n' : '\n\n') : '') + x, '');
  };
  const body = blocks(find(xml, 'w:body')[0] || xml);
  const notes = (part: string, tag: string, title: string) => {
    const rows = find(xmlOf(parts, part), tag).filter((x) => !['separator', 'continuationSeparator'].includes(x.attrs['w:type'])).map((x) => `[${x.attrs['w:id']}] ${x.attrs['w:author'] ? `${x.attrs['w:author']}: ` : ''}${blocks(x)}`);
    return rows.length ? `## ${title}\n\n${rows.join('\n')}` : '';
  };
  const text = [body, notes('word/footnotes.xml', 'w:footnote', 'Footnotes'), notes('word/endnotes.xml', 'w:endnote', 'Endnotes'), notes('word/comments.xml', 'w:comment', 'Comments')].filter(Boolean).join('\n\n');
  return { text, pictures: pictures.all, about: ['Word document', pictures.all.length && count(pictures.all.length, 'picture')].filter(Boolean).join(', ') };
}

export function readPptx(data: Buffer): FileReading {
  const parts = new Parts(data);
  const deck = xmlOf(parts, 'ppt/presentation.xml');
  const slides = links(parts, 'ppt/presentation.xml');
  const order = find(deck, 'p:sldId').map((s) => slides.get(s.attrs['r:id'])?.part).filter((s): s is string => Boolean(s));
  if (!order.length) throw Error('This PowerPoint file has no slides Milo can read.');
  const pictures = new Pictures(parts);
  const paragraphs = (n: Node) =>
    find(n, 'a:p').map((p) => {
      const line = kids(p).flatMap((r) => (r.tag === 'a:br' ? ['\n'] : ['a:r', 'a:fld'].includes(r.tag) ? [textOf(child(r, 'a:t') || '')] : find({ tag: '', attrs: {}, children: [r] }, 'm:t', 'a:t').map(textOf))).join('');
      return line.trim() && `${'  '.repeat(Number(child(p, 'a:pPr')?.attrs.lvl || 0))}${line.trimEnd()}`;
    }).filter(Boolean).join('\n');
  const slideText = (part: string, notes = false) => {
    const rels = links(parts, part);
    const shapes = (n: Node): string[] =>
      kids(n).map(onlyNew).flatMap((s) => {
        const kind = find(child(s, 'p:nvSpPr'), 'p:ph')[0]?.attrs.type || '';
        if (s.tag === 'p:sp') {
          // The slide number and date boxes are not content.
          if (/^(sldNum|dt|ftr|hdr)$/.test(kind)) return [];
          const text = paragraphs(s);
          return [text && /^(title|ctrTitle)$/.test(kind) ? `### ${text.replace(/\n/g, ' ')}` : text];
        }
        if (s.tag === 'p:pic') {
          const name = pictures.take(rels.get(find(s, 'a:blip')[0]?.attrs['r:embed'])?.part);
          const alt = find(s, 'p:cNvPr')[0]?.attrs.descr;
          return name && !notes ? [`[Picture: ${name}${alt ? `, ${alt}` : ''}]`] : [];
        }
        if (s.tag === 'p:graphicFrame')
          return [
            ...find(s, 'a:tbl').map((t) => table(find(t, 'a:tr').map((r) => find(r, 'a:tc').map(paragraphs)))),
            ...find(s, 'c:chart').map((c) => chartText(xmlOf(parts, rels.get(c.attrs['r:id'])?.part))),
            // SmartArt keeps its words in a part of its own.
            ...find(s, 'dgm:relIds').map((d) => find(xmlOf(parts, rels.get(d.attrs['r:dm'])?.part), 'a:p').map((p) => find(p, 'a:t').map(textOf).join('')).filter(Boolean).map((x) => `- ${x}`).join('\n')),
          ];
        return ['p:nvGrpSpPr', 'p:grpSpPr'].includes(s.tag) ? [] : shapes(s);
      });
    return shapes(find(xmlOf(parts, part), 'p:spTree')[0] || xmlOf(parts, part)!).filter(Boolean).join('\n\n');
  };
  const text = order.map((part, i) => {
    if (!parts.has(part)) return `## Slide ${i + 1}\n\n(missing)`;
    const notesPart = [...links(parts, part).values()].find((l) => l.type === 'notesSlide')?.part;
    const notes = notesPart && parts.has(notesPart) ? slideText(notesPart, true).replace(/^### /gm, '') : '';
    const hidden = child(xmlOf(parts, part), 'p:sld')?.attrs.show === '0' ? ' (hidden)' : '';
    return `## Slide ${i + 1}${hidden}\n\n${slideText(part) || '(no text)'}${notes ? `\n\nSpeaker notes:\n${notes}` : ''}`;
  }).join('\n\n');
  return { text, pictures: pictures.all, about: [count(order.length, 'slide'), pictures.all.length && count(pictures.all.length, 'picture')].filter(Boolean).join(', ') };
}

/** Texts and presentations of LibreOffice and OpenOffice. */
export function readOpenDocument(data: Buffer): FileReading {
  const parts = new Parts(data);
  const xml = xmlOf(parts, 'content.xml');
  if (!xml) throw Error('This document has no text Milo can read.');
  const pictures = new Pictures(parts);
  let slides = 0;
  const inline = (n: Node | string): string => {
    if (!isNode(n)) return n.replace(/\s+/g, ' ');
    if (n.tag === 'text:s') return ' '.repeat(Math.min(100, Number(n.attrs['text:c'] || 1)));
    if (n.tag === 'text:tab') return '\t';
    if (n.tag === 'text:line-break') return '\n';
    if (n.tag === 'text:note') return ` (note: ${find(n, 'text:note-body').map(textOf).join(' ').trim()})`;
    if (n.tag === 'office:annotation') return ` (comment: ${find(n, 'text:p').map(textOf).join(' ')})`;
    if (n.tag === 'draw:frame') return block(n);
    return n.children.map(inline).join('');
  };
  const blocks = (n: Node) => kids(n).map(block).filter(Boolean).join('\n\n');
  const block = (n: Node): string => {
    switch (n.tag) {
      case 'text:h': return `${'#'.repeat(Math.min(6, Number(n.attrs['text:outline-level'] || 1)))} ${inline(n).trim()}`;
      case 'text:p': return n.children.map(inline).join('').trim();
      case 'text:list': return kids(n).map((item) => `- ${kids(item).map(block).join('\n').replace(/\n/g, '\n  ')}`).join('\n');
      case 'table:table': return table(find(n, 'table:table-row').map((r) => find(r, 'table:table-cell').map((c) => kids(c).map(block).join('\n'))));
      case 'draw:page': return `## Slide ${++slides}\n\n${blocks({ ...n, children: kids(n).filter((c) => c.tag !== 'presentation:notes') }) || '(no text)'}${kids(n, 'presentation:notes').map((x) => blocks(x)).filter(Boolean).map((x) => `\n\nSpeaker notes:\n${x}`).join('')}`;
      case 'draw:image': {
        const name = pictures.take(n.attrs['xlink:href']?.replace(/^\.\//, ''));
        return name ? `[Picture: ${name}]` : '';
      }
      case 'draw:frame': {
        // A picture can stand there twice, as a drawing and as a photo of it.
        const seen = kids(n).map(block).filter(Boolean);
        return seen[0]?.startsWith('[Picture') ? seen[0] : seen.join('\n');
      }
      case 'text:tracked-changes': case 'presentation:notes': case 'office:automatic-styles': case 'office:font-face-decls': return '';
      default: return blocks(n);
    }
  };
  const text = blocks(xml);
  return { text, pictures: pictures.all, about: slides ? count(slides, 'slide') : 'Document' };
}

export function readEpub(data: Buffer): FileReading {
  const parts = new Parts(data);
  const opf = find(xmlOf(parts, 'META-INF/container.xml'), 'rootfile')[0]?.attrs['full-path'];
  const book = opf ? parseMarkup((parts.text(opf) || '').replace(/<(\/?)opf:/g, '<$1')) : null;
  const items = new Map(find(book, 'item').map((i) => [i.attrs.id, i.attrs.href]));
  const pages = find(book, 'itemref').map((r) => items.get(r.attrs.idref)).filter(Boolean).map((href) => path.posix.join(path.posix.dirname(opf!), decodeURI(href!)));
  if (!pages.length) throw Error('This e-book has no pages Milo can read.');
  const text = pages.map((p) => pageText(parts.text(p) || '')).filter(Boolean).join('\n\n');
  if (!text) throw Error('This e-book has no text Milo can read. It may be protected.');
  return { text, pictures: [], about: 'E-book' };
}
