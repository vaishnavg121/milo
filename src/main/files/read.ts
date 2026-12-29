import path from 'node:path';
import { inspectZip } from './archive';
import { readDocx, readEpub, readOpenDocument, readPptx } from './office';
import { container, readDoc, readNotebook, readPpt, readRtf } from './older';
import { readPdf } from './pdf';
import { pictureType, plainText } from './kinds';
import { fit } from './pictures';
import { readProgram } from './programs';
import { PROTECTED, readSheets } from './sheets';
import { MAX_TEXT, type FileReading } from './types';

const EXTENSION: Record<string, 'docx' | 'pptx' | 'sheet' | 'odf' | 'epub'> = {
  '.docx': 'docx', '.docm': 'docx', '.dotx': 'docx', '.pptx': 'pptx', '.pptm': 'pptx', '.ppsx': 'pptx', '.potx': 'pptx',
  '.xlsx': 'sheet', '.xlsm': 'sheet', '.xltx': 'sheet', '.xlsb': 'sheet', '.ods': 'sheet', '.numbers': 'sheet', '.odt': 'odf', '.odp': 'odf', '.epub': 'epub',
};
/** What a ZIP file really is, when its name does not say it. */
function inZip(data: Buffer) {
  const names = new Set(inspectZip(data, true).map((e) => e.name));
  return names.has('word/document.xml') ? 'docx' : names.has('ppt/presentation.xml') ? 'pptx' : names.has('xl/workbook.xml') || names.has('xl/workbook.bin') ? 'sheet' : names.has('META-INF/container.xml') ? 'epub' : null;
}

const about = (reading: FileReading): FileReading => {
  const text = reading.text.replace(/\r\n?/g, '\n').replace(/\0/g, '').trim();
  if (!text) return { ...reading, text: '(There is no text in this document.)' };
  return { ...reading, text: text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n\n(Milo cut this text here: it is ${text.length.toLocaleString('en-US')} characters long.)` : text };
};

/** Reads a document or a picture, and looks at a program from the outside. Null when it is none of them: plain text, an archive or something Milo does not know. */
export async function readFileContent(name: string, data: Buffer): Promise<FileReading | null> {
  const ext = path.extname(name).toLowerCase();
  if (data.subarray(0, 1024).includes('%PDF-')) return about(await readPdf(data));
  const picture = pictureType(data);
  if (picture) return { text: '', pictures: [], about: '', image: (await fit(data, picture).catch((e) => {
    throw Error(/^(This|Milo)/.test((e as Error).message) ? (e as Error).message : 'Milo could not open this picture. It may be damaged.');
  })) || undefined };
  const program = readProgram(data);
  if (program) return about(program);
  if (data.length > 4 && data.readUInt32LE(0) === 0x04034b50) {
    const kind = EXTENSION[ext] || inZip(data);
    if (!kind) return null;
    const read = { docx: readDocx, pptx: readPptx, sheet: readSheets, odf: readOpenDocument, epub: readEpub }[kind];
    const reading = about(read(data));
    // Pictures inside documents, in types and sizes that agents can open.
    const pictures = await Promise.all(reading.pictures.map(async (p) => {
      const type = pictureType(p.data);
      const made = type && (await fit(p.data, type).catch(() => null));
      return made ? { name: p.name.replace(/\.\w+$/, made.mime === 'image/png' ? '.png' : '.jpg'), data: made.data, was: p.name } : { ...p, was: p.name };
    }));
    let { text } = reading;
    for (const p of pictures) if (p.was !== p.name) text = text.replaceAll(`[Picture: ${p.was}`, `[Picture: ${p.name}`);
    return { ...reading, text, pictures: pictures.map(({ name, data }) => ({ name, data })) };
  }
  if (data.length > 512 && data.readUInt32BE(0) === 0xd0cf11e0) {
    const { names } = container(data);
    if (names.includes('EncryptedPackage')) throw Error(PROTECTED);
    if (names.includes('WordDocument')) return about(await readDoc(data));
    if (names.includes('PowerPoint Document')) return about(readPpt(data));
    if (names.includes('Workbook') || names.includes('Book')) return about(readSheets(data));
    return null;
  }
  if (data.subarray(0, 5).toString() === '{\\rtf') return about(readRtf(data));
  if (ext === '.ipynb') return about(readNotebook(data.toString('utf8')));
  if (ext === '.svg') {
    const image = await fit(data, 'image/svg+xml').catch(() => null);
    return { text: plainText(data) || '', pictures: image ? [{ name: 'picture-01.png', data: image.data }] : [], about: 'Drawing (SVG)' };
  }
  if (EXTENSION[ext] || ['.pdf', '.doc', '.xls', '.ppt'].includes(ext)) throw Error(`This is not a valid ${ext.slice(1).toUpperCase()} file.`);
  return null;
}
