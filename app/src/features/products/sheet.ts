import 'server-only';
import Papa from 'papaparse';
import { readSheet } from 'read-excel-file/node';
import { z } from 'zod';
import { FLAGS, type Flag } from './schema';

// The CSV/Excel layout for importing and exporting products. Export → edit in Excel → import works.
export const COLUMNS = [
  'sku', 'name', 'category', 'subcategory', 'brand', 'pack', 'price', 'mrp',
  ...FLAGS, 'member_discount_pct', 'short_desc', 'usage', 'storage', 'compliance_note', 'sizes',
] as const;
export type Column = (typeof COLUMNS)[number];
export const REQUIRED: Column[] = ['sku', 'name', 'category'];
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_ROWS = 5000;

const norm = (h: unknown) => String(h ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');

export type SheetRow = { line: number; values: Partial<Record<Column, string>> };
export type Sheet = { columns: Column[]; unknown: string[]; rows: SheetRow[] };

/** Reads the first sheet of an .xlsx or a .csv. Everything comes back as trimmed text. */
export async function readProductSheet(file: File): Promise<Sheet> {
  if (file.size > MAX_FILE_BYTES) throw new SheetError('The file is bigger than 4 MB. Split it into smaller files.');
  const name = file.name.toLowerCase();
  const buf = Buffer.from(await file.arrayBuffer());
  let grid: unknown[][];
  if (name.endsWith('.xlsx')) {
    if (buf.toString('latin1', 0, 2) !== 'PK') throw new SheetError('This is not a real Excel (.xlsx) file.');
    try {
      grid = (await readSheet(buf)) as unknown[][];
    } catch {
      throw new SheetError('Could not read this Excel file. Save it again as .xlsx or .csv.');
    }
  } else if (name.endsWith('.csv')) {
    // Blank rows are kept here (and skipped below) so error messages give the real spreadsheet row number.
    const parsed = Papa.parse<string[]>(buf.toString('utf8').replace(/^\uFEFF/, ''));
    grid = parsed.data;
  } else {
    throw new SheetError('Use an Excel (.xlsx) or CSV file.');
  }
  if (!grid.length) throw new SheetError('The file is empty.');
  if (grid.length - 1 > MAX_ROWS) throw new SheetError(`At most ${MAX_ROWS} products per file.`);

  const header = grid[0].map(norm);
  const columns = header.filter((h): h is Column => (COLUMNS as readonly string[]).includes(h));
  const unknown = header.filter((h) => h && !(COLUMNS as readonly string[]).includes(h));
  const missing = REQUIRED.filter((c) => !columns.includes(c));
  if (missing.length) throw new SheetError(`The header row needs these columns: ${missing.join(', ')}. Download the template to see the layout.`);
  if (new Set(columns).size !== columns.length) throw new SheetError('A column appears twice in the header row.');

  const rows = grid.slice(1).flatMap((cells, i) => {
    const values: Partial<Record<Column, string>> = {};
    header.forEach((h, j) => {
      if ((COLUMNS as readonly string[]).includes(h)) {
        const v = cells[j];
        values[h as Column] = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim();
      }
    });
    return Object.values(values).some((v) => v) ? [{ line: i + 2, values }] : [];
  });
  if (!rows.length) throw new SheetError('The file has no product rows under the header row.');
  return { columns, unknown, rows };
}

export class SheetError extends Error {}

const YES = new Set(['yes', 'y', 'true', '1', 'x', 'हो']);
const NO = new Set(['no', 'n', 'false', '0', 'होइन']);
/** '' → undefined (keep current), yes/no words → boolean, anything else → error text. */
export function parseFlag(v: string | undefined): boolean | undefined | string {
  if (v === undefined || v.trim() === '') return undefined;
  const s = v.trim().toLowerCase();
  if (YES.has(s)) return true;
  if (NO.has(s)) return false;
  return `"${v}" should be yes or no`;
}

export const isFlag = (c: string): c is Flag => (FLAGS as readonly string[]).includes(c);

/** CSV cell safe to open in Excel: stops formulas like =HYPERLINK(...) from running. */
export function csvCell(v: unknown) {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const zSku = z.string().regex(/^[A-Za-z0-9._-]{1,40}$/);
