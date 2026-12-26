import * as XLSX from '@e965/xlsx';
import { count, MAX_TEXT, type FileReading } from './types';

const MOST_FORMULAS = 300;

/** Workbooks of Excel (new, old and binary), LibreOffice and Numbers: the values as they are shown, and the formulas behind them. */
export function readSheets(data: Buffer): FileReading {
  let book: XLSX.WorkBook;
  try {
    book = XLSX.read(data, { type: 'buffer', cellFormula: true, sheetStubs: true, cellStyles: false, cellHTML: false, cellDates: false });
  } catch (e) {
    throw Error(/password|encrypt/i.test((e as Error).message) ? PROTECTED : 'Milo could not read this workbook. Save it again as .xlsx and attach that.');
  }
  let left = MAX_TEXT;
  const sheets = book.SheetNames.map((name, i) => {
    const sheet = book.Sheets[name];
    const hidden = book.Workbook?.Sheets?.[i]?.Hidden ? ' (hidden)' : '';
    const range = sheet['!ref'];
    if (!range) return `## Sheet: ${name}${hidden}\n\n(empty)`;
    const formulas: string[] = [];
    const notes: string[] = [];
    let more = 0;
    for (const [at, cell] of Object.entries(sheet) as [string, XLSX.CellObject][]) {
      if (at[0] === '!') continue;
      if (cell.f) formulas.length < MOST_FORMULAS ? formulas.push(`${at} = ${cell.f}`) : more++;
      if (cell.c?.length && notes.length < 200) notes.push(`${at}: ${cell.c.map((c) => c.t).join(' ')}`);
    }
    const merged = (sheet['!merges'] || []).slice(0, 200).map((m) => XLSX.utils.encode_range(m));
    // Formatted cells far below the values make thousands of empty lines.
    const rows = XLSX.utils.sheet_to_csv(sheet, { strip: true, blankrows: true }).replace(/[,\s]+$/, '').split('\n');
    const first = XLSX.utils.decode_range(range).s;
    let text = '';
    let empty = 0;
    for (const [n, row] of rows.entries()) {
      if (!row.replace(/,/g, '').trim()) {
        empty++;
        continue;
      }
      // Without the row numbers, "B7" could not be found.
      text += `${first.r + n + 1}: ${row}\n`;
      if (text.length > left) break;
    }
    left = Math.max(0, left - text.length);
    return [
      `## Sheet: ${name}${hidden}`,
      `Cells ${range}, as comma-separated values. Each line starts with its row number; the first value is column ${XLSX.utils.encode_col(first.c)}.${empty ? ` ${count(empty, 'empty row')} left out.` : ''}`,
      text.trimEnd() || '(empty)',
      merged.length ? `Merged cells: ${merged.join(', ')}` : '',
      formulas.length ? `Formulas:\n${formulas.join('\n')}${more ? `\n(${more} more formulas)` : ''}` : '',
      notes.length ? `Comments:\n${notes.join('\n')}` : '',
    ].filter(Boolean).join('\n\n');
  });
  return { text: sheets.join('\n\n'), pictures: [], about: count(sheets.length, 'sheet') };
}

export const PROTECTED = 'This file is protected with a password. Save a copy without it and attach that.';
