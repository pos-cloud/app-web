import * as FileSaver from 'file-saver';
import * as XLSX from 'xlsx';

export const PRICE_LIST_CODE_HEADER = 'codigo';
export const PRICE_LIST_DESCRIPTION_HEADER = 'descripcion';
export const PRICE_LIST_SALE_PRICE_HEADER = 'Precio de venta';
export const PRICE_LIST_VARIANT_HEADERS = ['Tipo var 1', 'Valor var 1', 'Tipo var 2', 'Valor var 2'] as const;

const VARIANT_PATHS = [
  'variantType1.name',
  'variantValue1.description',
  'variantType2.name',
  'variantValue2.description',
] as const;

const EXCEL_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8';

export const PRICE_LIST_ARTICLE_PROJECT = {
  code: 1,
  description: 1,
  salePrice: 1,
  containsVariants: 1,
  'variantType1.name': 1,
  'variantValue1.description': 1,
  'variantType2.name': 1,
  'variantValue2.description': 1,
};

export interface PriceListExcelList {
  _id: string;
  name: string;
}

export interface PriceListExcelColumn {
  id: string;
  header: string;
}

export interface PriceListPriceGroup {
  priceListId: string;
  items: { article?: unknown; price?: number | string | null }[];
}

export type PriceListImportPlan =
  | { mode: 'legacy' }
  | { mode: 'by-list'; files: { priceListId: string; header: string; rows: (string | number)[][] }[] };

export function priceListExcelColumns(lists: PriceListExcelList[]): PriceListExcelColumn[] {
  const used = new Set<string>([
    normalizeHeader(PRICE_LIST_CODE_HEADER),
    normalizeHeader(PRICE_LIST_DESCRIPTION_HEADER),
    normalizeHeader(PRICE_LIST_SALE_PRICE_HEADER),
    ...PRICE_LIST_VARIANT_HEADERS.map((header) => normalizeHeader(header)),
    'code',
    'código',
    'descripcion',
    'descripción',
  ]);

  return [...(lists || [])]
    .filter((list) => list?._id)
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'es'))
    .map((list) => ({ id: list._id, header: uniqueHeader(list.name, used) }));
}

export function priceListExcelHeaders(columns: PriceListExcelColumn[]): string[] {
  return [
    PRICE_LIST_CODE_HEADER,
    PRICE_LIST_DESCRIPTION_HEADER,
    ...PRICE_LIST_VARIANT_HEADERS,
    PRICE_LIST_SALE_PRICE_HEADER,
    ...columns.map((column) => column.header),
  ];
}

export function pricesByArticleAndList(groups: PriceListPriceGroup[]): Record<string, Record<string, number>> {
  const prices: Record<string, Record<string, number>> = {};

  (groups || []).forEach((group) => {
    (group.items || []).forEach((item) => {
      const articleId = refId(item?.article);
      const price = numericPrice(item?.price);
      if (!articleId || price === null) return;
      prices[articleId] = prices[articleId] || {};
      prices[articleId][group.priceListId] = price;
    });
  });

  return prices;
}

export function priceListImportExcelRows(
  articles: any[],
  columns: PriceListExcelColumn[],
  pricesByArticleId: Record<string, Record<string, number>>
): Record<string, string | number>[] {
  return [...(articles || [])]
    .map((article) => ({ article, code: codeCell(article?.code) }))
    .filter((entry) => entry.code !== '' && entry.article?.containsVariants !== true)
    .sort((a, b) => a.code.localeCompare(b.code, 'es', { numeric: true }))
    .map(({ article, code }) => {
      const row: Record<string, string | number> = {
        [PRICE_LIST_CODE_HEADER]: code,
        [PRICE_LIST_DESCRIPTION_HEADER]: nestedCell(article, 'description'),
        [PRICE_LIST_SALE_PRICE_HEADER]: salePriceCell(article?.salePrice),
      };
      const articleId = refId(article?._id);
      columns.forEach((column) => {
        const price = pricesByArticleId?.[articleId]?.[column.id];
        row[column.header] = price === undefined ? '' : price;
      });
      VARIANT_PATHS.forEach((path, index) => {
        row[PRICE_LIST_VARIANT_HEADERS[index]] = nestedCell(article, path);
      });
      return row;
    });
}

export function buildPriceListImportWorkbook(
  articles: any[],
  columns: PriceListExcelColumn[],
  pricesByArticleId: Record<string, Record<string, number>>
): XLSX.WorkBook {
  const headers = priceListExcelHeaders(columns);
  const rows = priceListImportExcelRows(articles, columns, pricesByArticleId);
  const matrix = [headers, ...rows.map((row) => headers.map((header) => row[header] ?? ''))];
  const worksheet = XLSX.utils.aoa_to_sheet(matrix);
  rows.forEach((row, index) => {
    const address = XLSX.utils.encode_cell({ r: index + 1, c: 0 });
    worksheet[address] = { t: 's', v: String(row[PRICE_LIST_CODE_HEADER] ?? '') };
  });
  return {
    Sheets: { Precios: worksheet },
    SheetNames: ['Precios'],
  };
}

export function buildPriceListModelWorkbook(columns: PriceListExcelColumn[]): XLSX.WorkBook {
  const headers = priceListExcelHeaders(columns);
  return {
    Sheets: { Precios: XLSX.utils.aoa_to_sheet([headers]) },
    SheetNames: ['Precios'],
  };
}

export function downloadPriceListModelExcel(columns: PriceListExcelColumn[]): void {
  const buffer = XLSX.write(buildPriceListModelWorkbook(columns), { bookType: 'xlsx', type: 'array' });
  FileSaver.saveAs(new Blob([buffer], { type: EXCEL_TYPE }), 'modelo-listas-de-precios.xlsx');
}

export function downloadPriceListImportExcel(
  articles: any[],
  columns: PriceListExcelColumn[],
  pricesByArticleId: Record<string, Record<string, number>>
): void {
  const buffer = XLSX.write(buildPriceListImportWorkbook(articles, columns, pricesByArticleId), {
    bookType: 'xlsx',
    type: 'array',
  });
  FileSaver.saveAs(new Blob([buffer], { type: EXCEL_TYPE }), 'listas-de-precios.xlsx');
}

export function planPriceListImport(data: ArrayBuffer, lists: PriceListExcelList[]): PriceListImportPlan {
  const workbook = XLSX.read(data, { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return { mode: 'legacy' };

  const matrix = XLSX.utils.sheet_to_json<(string | number)[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  });
  const headers = (matrix[0] || []).map((header) => String(header ?? '').trim());
  const normalized = headers.map((header) => normalizeHeader(header));
  const codeIndex = normalized.findIndex((header) => header === 'codigo' || header === 'código' || header === 'code');
  if (codeIndex < 0) return { mode: 'legacy' };

  const columns = priceListExcelColumns(lists);
  const matched = columns
    .map((column) => {
      const list = (lists || []).find((item) => item._id === column.id);
      const byHeader = normalized.indexOf(normalizeHeader(column.header));
      const byName = normalized.indexOf(normalizeHeader(list?.name || ''));
      const columnIndex = byHeader >= 0 ? byHeader : byName;
      return columnIndex >= 0 ? { priceListId: column.id, columnIndex, header: column.header } : null;
    })
    .filter((column): column is { priceListId: string; columnIndex: number; header: string } => !!column);

  if (!matched.length) return { mode: 'legacy' };

  const variantIndexes = PRICE_LIST_VARIANT_HEADERS.map((header) => normalized.indexOf(normalizeHeader(header)));
  const files = matched
    .map((column) => {
      const rows: (string | number)[][] = [['codigo', 'price', ...PRICE_LIST_VARIANT_HEADERS]];
      matrix.slice(1).forEach((source) => {
        const code = String(source?.[codeIndex] ?? '').trim();
        const price = String(source?.[column.columnIndex] ?? '').trim();
        if (!code || !price) return;
        rows.push([
          code,
          price,
          ...variantIndexes.map((index) => (index >= 0 ? String(source?.[index] ?? '').trim() : '')),
        ]);
      });
      if (rows.length === 1) return null;
      return { priceListId: column.priceListId, header: column.header, rows };
    })
    .filter((file): file is { priceListId: string; header: string; rows: (string | number)[][] } => !!file);

  return { mode: 'by-list', files };
}

function uniqueHeader(name: string, used: Set<string>): string {
  const base = (name || '').trim() || 'Lista';
  let header = base;
  let suffix = 2;
  while (used.has(normalizeHeader(header))) {
    header = `${base} (${suffix})`;
    suffix += 1;
  }
  used.add(normalizeHeader(header));
  return header;
}

function normalizeHeader(value: string): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function codeCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function nestedCell(article: any, path: string): string {
  const value = path.split('.').reduce((current, key) => (current == null ? undefined : current[key]), article);
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function salePriceCell(value: unknown): number | '' {
  const price = numericPrice(value);
  return price === null ? '' : price;
}

function numericPrice(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const price = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
  return Number.isFinite(price) ? price : null;
}

function refId(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (typeof value === 'object' && value && '_id' in value && (value as { _id?: unknown })._id != null) {
    return String((value as { _id?: unknown })._id);
  }
  return '';
}
