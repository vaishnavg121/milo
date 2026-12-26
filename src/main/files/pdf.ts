import { createRequire } from 'node:module';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { table } from './markup';
import { PROTECTED } from './sheets';
import { count, MAX_TEXT, type FileReading } from './types';

/** Pictures of pages: agents that cannot open a PDF look at these. Longer files get them only for pages without text. */
const DRAWN_PAGES = 40;
const DRAWN_SCANS = 60;
const PAGE_PIXELS = 1500;
/** Fewer letters than this on a page mean that it is a picture. */
const FEW = 25;

let loading: Promise<typeof import('pdfjs-dist')> | null = null;
const library = () => (loading ||= import('pdfjs-dist/legacy/build/pdf.mjs') as unknown as Promise<typeof import('pdfjs-dist')>);
const home = path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
/** The library accepts only a folder that ends with "/", on Windows too. */
const folder = (name: string) => `${path.join(home, name)}/`;

type Word = { x: number; end: number; y: number; size: number; text: string };

/**
 * The words of a page where they stand, so that the columns of a table stay columns. What is on one line is
 * joined, and gaps become spaces in proportion to their width.
 */
export function layout(words: Word[]): string {
  const real = words.filter((w) => w.text.trim());
  if (!real.length) return '';
  const lines: Word[][] = [];
  for (const w of [...real].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const line = lines.at(-1);
    // Raised and lowered letters belong to their line.
    if (line && Math.abs(line[0].y - w.y) < Math.max(1.5, Math.min(line[0].size, w.size) * 0.45)) line.push(w);
    else lines.push([w]);
  }
  // The width of a letter on this page: every column is measured with the same one.
  const widths = real.filter((w) => w.text.length > 2).map((w) => (w.end - w.x) / w.text.length).filter((n) => n > 0).sort((a, b) => a - b);
  const letter = Math.max(1, widths[Math.floor(widths.length * 0.4)] || 5);
  const left = Math.min(...real.map((w) => w.x));
  let last: Word[] | null = null;
  return lines.map((line) => {
    line.sort((a, b) => a.x - b.x);
    let text = '';
    let before: Word | null = null;
    for (const w of line) {
      const gap: number = before ? w.x - before.end : Infinity;
      if (before && gap < w.size * 0.12) text += w.text;
      else if (before && gap < w.size * 0.9) text += `${text.endsWith(' ') || w.text.startsWith(' ') ? '' : ' '}${w.text}`;
      else {
        const column = Math.round((w.x - left) / letter);
        text = `${before ? `${text.trimEnd()}  ` : ''}`.padEnd(Math.min(column, 400)) + w.text;
      }
      before = w;
    }
    const gap = last ? last[0].y - line[0].y > Math.max(last[0].size, line[0].size) * 1.9 : false;
    last = line;
    return `${gap ? '\n' : ''}${text.trimEnd()}`;
  }).join('\n');
}

async function pageWords(page: PDFPageProxy) {
  const { transform } = page.getViewport({ scale: 1 });
  const [a, b, c, d, e, f] = transform;
  const content = await page.getTextContent();
  return content.items.flatMap((item): Word[] => {
    if (!('str' in item) || !item.str) return [];
    const [ta, tb, , , x, y] = item.transform as number[];
    // On the page as it is shown, also when the page is turned.
    const at = [a * x + c * y + e, b * x + d * y + f];
    const direction = [a * ta + c * tb, b * ta + d * tb];
    const size = Math.max(item.height, 1);
    const sideways = Math.abs(direction[1]) > Math.abs(direction[0]) * 2;
    const text = item.str.replace(/\s+/g, ' ');
    return [{ x: at[0], end: at[0] + (sideways ? size : item.width), y: -at[1], size, text }];
  });
}

type Line = { at: number; from: number; to: number };
type Lines = { across: Line[]; down: Line[] };
const NEAR = 2.5;

/** The straight lines drawn on a page, thin filled boxes too: many programs draw the lines of a table like that. */
async function pageLines(page: PDFPageProxy): Promise<Lines> {
  const { OPS } = await library();
  const { fnArray, argsArray } = await page.getOperatorList();
  type Matrix = number[];
  const times = ([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix => [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
  const view = page.getViewport({ scale: 1 });
  let now: Matrix = view.transform;
  const before: Matrix[] = [];
  const out: Lines = { across: [], down: [] };
  const line = (x1: number, y1: number, x2: number, y2: number) => {
    if (out.across.length + out.down.length > 8000) return;
    if (Math.abs(y1 - y2) < 1 && Math.abs(x1 - x2) > 4) out.across.push({ at: (y1 + y2) / 2, from: Math.min(x1, x2), to: Math.max(x1, x2) });
    else if (Math.abs(x1 - x2) < 1 && Math.abs(y1 - y2) > 4) out.down.push({ at: (x1 + x2) / 2, from: Math.min(y1, y2), to: Math.max(y1, y2) });
  };
  for (const [i, fn] of fnArray.entries()) {
    const args = argsArray[i];
    if (fn === OPS.save) before.push(now);
    else if (fn === OPS.restore) now = before.pop() || now;
    else if (fn === OPS.transform) now = times(now, args);
    else if (fn === OPS.paintFormXObjectBegin) {
      before.push(now);
      if (args[0]) now = times(now, args[0]);
    } else if (fn === OPS.paintFormXObjectEnd) now = before.pop() || now;
    else if (fn === OPS.constructPath) {
      const path = args[1]?.[0] as ArrayLike<number> | null;
      // A path that only cuts out what follows is not drawn.
      if (!path?.length || args[0] === OPS.endPath) continue;
      const place = (x: number, y: number) => [now[0] * x + now[2] * y + now[4], now[1] * x + now[3] * y + now[5]];
      let start = [0, 0];
      let at = [0, 0];
      const shape: number[][] = [];
      // 0 move, 1 line, 2 curve, 3 simple curve, 4 close.
      for (let k = 0; k < path.length; ) {
        const step = path[k++];
        if (step === 0) shape.push((start = at = place(path[k++], path[k++])));
        else if (step === 1) {
          const next = place(path[k++], path[k++]);
          line(at[0], at[1], next[0], next[1]);
          shape.push((at = next));
        } else if (step === 2 || step === 3) {
          k += step === 2 ? 4 : 2;
          shape.push((at = place(path[k++], path[k++])));
        } else if (step === 4) {
          line(at[0], at[1], start[0], start[1]);
          at = start;
        } else break;
      }
      // Long and thinner than a letter: one line, not the two sides of a box.
      const [x, y] = [shape.map((p) => p[0]), shape.map((p) => p[1])];
      const [l, r, t, b] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)];
      if (shape.length >= 4 && Math.min(r - l, b - t) < 2 && Math.min(r - l, b - t) >= 1) r - l > b - t ? line(l, (t + b) / 2, r, (t + b) / 2) : line((l + r) / 2, t, (l + r) / 2, b);
    }
  }
  return out;
}

const distinct = (numbers: number[]) => numbers.sort((a, b) => a - b).reduce<number[]>((all, n) => (all.length && n - all.at(-1)! < NEAR ? all : [...all, n]), []);

/** Tables with drawn lines, cell by cell: a cell whose text runs over several lines stays one cell. */
export function drawnTables({ across, down }: Lines, words: Word[]): { top: number; bottom: number; left: number; right: number; text: string }[] {
  if (across.length < 3 || down.length < 3) return [];
  // Lines that touch each other belong to one table.
  const all = [...across.map((l) => ({ ...l, flat: true })), ...down.map((l) => ({ ...l, flat: false }))];
  const group = all.map((_, i) => i);
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])));
  for (let i = 0; i < across.length; i++)
    for (let j = across.length; j < all.length; j++) {
      const [h, v] = [all[i], all[j]];
      if (v.at >= h.from - NEAR && v.at <= h.to + NEAR && h.at >= v.from - NEAR && h.at <= v.to + NEAR) group[root(i)] = root(j);
    }
  const found = Map.groupBy(all, (_, i) => root(i));
  return [...found.values()].flatMap((lines) => {
    const flat = lines.filter((l) => l.flat);
    const upright = lines.filter((l) => !l.flat);
    const ys = distinct(flat.map((l) => l.at));
    const xs = distinct(upright.map((l) => l.at));
    if (ys.length < 3 || xs.length < 3 || xs.length > 80) return [];
    const [rows, columns] = [ys.length - 1, xs.length - 1];
    const drawn = (some: Line[], at: number, from: number, to: number) => some.some((l) => Math.abs(l.at - at) < NEAR && l.from <= from + (to - from) * 0.25 && l.to >= to - (to - from) * 0.25);
    // Cells without a line between them are one.
    const cells = Array.from({ length: rows * columns }, (_, i) => i);
    const cell = (i: number): number => (cells[i] === i ? i : (cells[i] = cell(cells[i])));
    const join = (a: number, b: number) => {
      const [x, y] = [cell(a), cell(b)];
      cells[Math.max(x, y)] = Math.min(x, y);
    };
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < columns; c++) {
        if (c + 1 < columns && !drawn(upright, xs[c + 1], ys[r], ys[r + 1])) join(r * columns + c, r * columns + c + 1);
        if (r + 1 < rows && !drawn(flat, ys[r + 1], xs[c], xs[c + 1])) join(r * columns + c, (r + 1) * columns + c);
      }
    const inside = new Map<number, Word[]>();
    for (const w of words) {
      // Where most of its first letters are, half a letter above the line it stands on.
      const [x, y] = [w.x + Math.min(w.end - w.x, w.size) / 2, -w.y - w.size * 0.3];
      const c = xs.findLastIndex((v) => v <= x);
      const r = ys.findLastIndex((v) => v <= y);
      if (c < 0 || r < 0 || c >= columns || r >= rows) continue;
      const at = cell(r * columns + c);
      inside.set(at, [...(inside.get(at) || []), w]);
    }
    if (inside.size < 4) return [];
    const text = table(Array.from({ length: rows }, (_, r) => Array.from({ length: columns }, (_, c) => layout(inside.get(r * columns + c) || []).replace(/ {2,}/g, ' ').replace(/\n+/g, ' '))));
    return [{ top: ys[0], bottom: ys.at(-1)!, left: xs[0], right: xs.at(-1)!, text }];
  }).sort((a, b) => a.top - b.top);
}

/** The words of a page in reading order, tables as tables. */
function pageText(words: Word[], tables: ReturnType<typeof drawnTables>) {
  const parts: string[] = [];
  let left = words;
  for (const t of tables) {
    const y = (w: Word) => -w.y - w.size * 0.3;
    const within = (w: Word) => y(w) >= t.top && y(w) <= t.bottom && w.x + Math.min(w.end - w.x, w.size) / 2 >= t.left && w.x <= t.right;
    parts.push(layout(left.filter((w) => y(w) < t.top)), t.text);
    left = left.filter((w) => y(w) >= t.top && !within(w));
  }
  return [...parts, layout(left)].filter(Boolean).join('\n\n');
}

async function draw(page: PDFPageProxy) {
  const plain = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(4, PAGE_PIXELS / Math.max(plain.width, plain.height)) });
  const made = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({ canvas: made as never, canvasContext: made.getContext('2d') as never, viewport, background: '#fff' }).promise;
  return made.toBuffer('image/jpeg', 82);
}

export async function readPdf(data: Buffer): Promise<FileReading> {
  const { getDocument, VerbosityLevel } = await library();
  const task = getDocument({
    data: new Uint8Array(data), enableXfa: false, disableFontFace: true, useSystemFonts: false, verbosity: VerbosityLevel.ERRORS,
    cMapUrl: folder('cmaps'), cMapPacked: true, standardFontDataUrl: folder('standard_fonts'), wasmUrl: folder('wasm'), iccUrl: folder('iccs'),
  });
  let pdf: PDFDocumentProxy;
  try {
    pdf = await task.promise;
  } catch (e) {
    throw Error((e as Error).name === 'PasswordException' ? PROTECTED : 'Milo could not read this PDF. It may be damaged.');
  }
  try {
    const texts: string[] = [];
    const pictures: FileReading['pictures'] = [];
    let scans = 0;
    let length = 0;
    let undrawn = 0;
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const words = length < MAX_TEXT ? await pageWords(page).catch(() => []) : [];
      const text = pageText(words, words.length ? drawnTables(await pageLines(page).catch(() => ({ across: [], down: [] })), words) : []);
      const scan = text.replace(/\s/g, '').length < FEW;
      let note = '';
      if (scan ? scans < DRAWN_SCANS : pdf.numPages <= DRAWN_PAGES) {
        const name = `page-${String(n).padStart(3, '0')}.jpg`;
        const picture = await draw(page).catch(() => null);
        if (picture) pictures.push({ name, data: picture });
        if (scan && picture) note = `(This page is a picture: ${name})`;
      } else if (scan) undrawn++;
      if (scan) scans++;
      texts.push(`--- Page ${n} of ${pdf.numPages} ---\n${[text, note].filter(Boolean).join('\n') || '(nothing to read on this page)'}`);
      length += text.length;
      page.cleanup();
    }
    const title = ((await pdf.getMetadata().catch(() => null))?.info as { Title?: string } | undefined)?.Title?.trim();
    const contents = (await pdf.getOutline().catch(() => null)) || [];
    const head = [title && `Title: ${title}`, contents.length > 1 && `Contents: ${contents.slice(0, 60).map((c) => c.title.trim()).join(' · ')}`].filter(Boolean).join('\n');
    return {
      text: [head, ...texts].filter(Boolean).join('\n\n'), pictures,
      about: [count(pdf.numPages, 'page'), scans === pdf.numPages ? 'scanned' : scans && `${count(scans, 'page')} without text`, undrawn && `${undrawn} of them not shown`].filter(Boolean).join(', '),
      ...(scans === pdf.numPages ? { scanned: true } : {}),
    };
  } finally {
    await task.destroy().catch(() => {});
  }
}
