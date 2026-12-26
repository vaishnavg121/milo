import * as XLSX from '@e965/xlsx';
import WordExtractor from 'word-extractor';
import { PROTECTED } from './sheets';
import { count, type FileReading } from './types';

type Container = { FullPaths: string[]; FileIndex: { name: string; content?: Uint8Array | number[] }[] };
/** The file system inside of old Office files. */
export function container(data: Buffer) {
  const box = XLSX.CFB.read(data, { type: 'buffer' }) as unknown as Container;
  return {
    names: box.FileIndex.map((f) => f.name),
    get: (name: string) => {
      const found = box.FileIndex.find((f) => f.name === name)?.content;
      return found ? Buffer.from(found) : null;
    },
  };
}

export async function readDoc(data: Buffer): Promise<FileReading> {
  const doc = await new WordExtractor().extract(data);
  const notes = [['Footnotes', doc.getFootnotes()], ['Endnotes', doc.getEndnotes()], ['Comments', doc.getAnnotations()], ['Text boxes', doc.getTextboxes({ includeHeadersAndFooters: false })]] as const;
  const text = [doc.getBody(), ...notes.filter(([, x]) => x?.trim()).map(([title, x]) => `## ${title}\n\n${x.trim()}`)].join('\n\n').trim();
  return { text, pictures: [], about: 'Word document, old format: pictures are not included' };
}

/** Old presentations: the words of each slide, in the order of the outline. */
export function readPpt(data: Buffer): FileReading {
  const file = container(data);
  const stream = file.get('PowerPoint Document');
  if (!stream) throw Error(file.names.includes('EncryptedPackage') ? PROTECTED : 'This PowerPoint file has no slides Milo can read.');
  const decode = (type: number, body: Buffer) => (type === 0x0fa0 ? body.toString('utf16le') : body.toString('latin1')).replace(/[\r\v]/g, '\n').trim();
  type Record = { type: number; instance: number; box: boolean; from: number; to: number };
  const records = function* (from: number, to: number): Generator<Record> {
    for (let at = from; at + 8 <= to; ) {
      const head = stream.readUInt16LE(at);
      const end = at + 8 + stream.readUInt32LE(at + 4);
      if (end > to) return;
      yield { type: stream.readUInt16LE(at + 2), instance: head >> 4, box: (head & 15) === 15, from: at + 8, to: end };
      at = end;
    }
  };
  const words = (from: number, to: number, depth = 0): string[] =>
    [...records(from, to)].flatMap((r) => (r.type === 0x0fa0 || r.type === 0x0fa8 ? [decode(r.type, stream.subarray(r.from, r.to))] : r.box && depth < 30 ? words(r.from, r.to, depth + 1) : [])).filter((t) => t && t !== '*');
  // Where each slide starts in the stream; the last save wins.
  const places = new Map<number, number>();
  const top = [...records(0, stream.length)];
  for (const r of top.filter((x) => x.type === 0x1772))
    for (let at = r.from; at + 4 <= r.to; ) {
      const entry = stream.readUInt32LE(at);
      const first = entry & 0xfffff;
      const many = entry >>> 20;
      at += 4;
      for (let i = 0; i < many && at + 4 <= r.to; i++, at += 4) places.set(first + i, stream.readUInt32LE(at));
    }
  const document = top.findLast((r) => r.type === 0x03e8);
  /** Its own text and what the outline holds of it. Lists: 0 slides, 2 notes. */
  const listed = (instance: number) => {
    const out: string[][] = [];
    for (const list of document ? [...records(document.from, document.to)].filter((r) => r.type === 0x0ff0 && r.instance === instance) : [])
      for (const r of records(list.from, list.to)) {
        if (r.type === 0x03f3) {
          const at = places.get(stream.readUInt32LE(r.from));
          const own = at !== undefined && at + 8 <= stream.length ? words(at + 8, Math.min(stream.length, at + 8 + stream.readUInt32LE(at + 4))) : [];
          out.push(own);
        } else if ((r.type === 0x0fa0 || r.type === 0x0fa8) && out.length) out.at(-1)!.push(decode(r.type, stream.subarray(r.from, r.to)));
      }
    return out.map((t) => [...new Set(t)].filter(Boolean));
  };
  const slides = listed(0);
  const notes = listed(2).flat();
  const text = [...slides.map((s, i) => `## Slide ${i + 1}\n\n${s.join('\n\n') || '(no text)'}`), notes.length ? `## Speaker notes\n\n${notes.join('\n\n')}` : ''].filter(Boolean).join('\n\n');
  if (!slides.some((s) => s.length)) throw Error('Milo found no text in this old PowerPoint file. In PowerPoint, save it as .pptx and attach that.');
  return { text, pictures: [], about: `${count(slides.length, 'slide')}, old format: pictures are not included` };
}

const SKIP = /^(fonttbl|colortbl|stylesheet|info|pict|object|themedata|colorschememapping|datastore|latentstyles|listtable|listoverridetable|rsidtbl|generator|xmlnstbl|mmathPr|fldinst|header\w?|footer\w?|filetbl|revtbl)$/;
const SAID: Record<string, string> = { par: '\n', line: '\n', sect: '\n\n', page: '\n\n', row: '\n', cell: '\t', tab: '\t', emdash: '—', endash: '–', bullet: '•', lquote: '‘', rquote: '’', ldblquote: '“', rdblquote: '”', emspace: ' ', enspace: ' ' };
export function readRtf(data: Buffer): FileReading {
  const source = data.toString('latin1');
  const page = Number(/\\ansicpg(\d+)/.exec(source)?.[1] || 1252);
  let decoder: TextDecoder;
  try {
    decoder = new TextDecoder(page === 932 ? 'shift_jis' : page === 936 ? 'gbk' : page === 949 ? 'euc-kr' : page === 950 ? 'big5' : `windows-${page}`);
  } catch {
    decoder = new TextDecoder('windows-1252');
  }
  let out = '';
  let bytes: number[] = [];
  const flush = () => {
    if (bytes.length) out += decoder.decode(Buffer.from(bytes));
    bytes = [];
  };
  let state = { skip: false, uc: 1 };
  const stack: (typeof state)[] = [];
  let drop = 0;
  let start = false;
  for (const m of source.matchAll(/\\([a-z]+)(-?\d+)? ?|\\'([\da-f]{2})|\\([^a-z])|([{}])|([^\\{}\r\n]+)|[\r\n]+/gi)) {
    const [, word, number, hex, symbol, brace, plain] = m;
    if (hex === undefined) flush();
    if (brace === '{') {
      stack.push({ ...state });
      start = true;
      drop = 0;
      continue;
    }
    if (brace === '}') {
      state = stack.pop() || state;
      drop = 0;
    } else if (word) {
      if (start && SKIP.test(word)) state.skip = true;
      else if (word === 'uc') state.uc = Number(number || 1);
      else if (state.skip) continue;
      else if (word === 'u') {
        out += String.fromCharCode((Number(number) + 65536) % 65536);
        drop = state.uc;
      } else out += SAID[word] || '';
    } else if (symbol === '*') state.skip = true;
    else if (state.skip) continue;
    else if (hex) drop > 0 ? drop-- : bytes.push(parseInt(hex, 16));
    else if (symbol) out += symbol === '~' ? ' ' : symbol === '_' ? '-' : '{}\\'.includes(symbol) ? symbol : '';
    else if (plain) {
      out += plain.slice(drop);
      drop = Math.max(0, drop - plain.length);
    }
    start = false;
  }
  flush();
  const text = out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) throw Error('Milo found no text in this file.');
  return { text, pictures: [], about: 'Text document' };
}

/** Notebooks: the cells and what they printed, without the pictures that make these files huge. */
export function readNotebook(source: string): FileReading {
  const book = JSON.parse(source) as { cells?: any[]; metadata?: any };
  if (!Array.isArray(book.cells)) throw Error('This notebook has no cells.');
  const joined = (x: unknown) => (Array.isArray(x) ? x.join('') : typeof x === 'string' ? x : '');
  const language = String(book.metadata?.kernelspec?.language || book.metadata?.language_info?.name || 'python');
  const pictures: FileReading['pictures'] = [];
  const text = book.cells.map((cell, i) => {
    const body = joined(cell.source);
    if (cell.cell_type !== 'code') return body;
    const printed = (cell.outputs || []).map((o: any) => {
      const png = joined(o.data?.['image/png']);
      let seen = '';
      if (png && pictures.length < 60) {
        const name = `picture-${String(pictures.length + 1).padStart(2, '0')}.png`;
        pictures.push({ name, data: Buffer.from(png, 'base64') });
        seen = `[Picture: ${name}]`;
      }
      return [o.output_type === 'error' ? `${o.ename}: ${o.evalue}` : joined(o.text) || joined(o.data?.['text/plain']), seen].filter(Boolean).join('\n');
    }).filter(Boolean).join('\n').slice(0, 20_000);
    return `Cell ${i + 1}:\n\`\`\`${language}\n${body}\n\`\`\`${printed ? `\nOutput:\n\`\`\`\n${printed}\n\`\`\`` : ''}`;
  }).join('\n\n');
  return { text, pictures, about: count(book.cells.length, 'cell') };
}
