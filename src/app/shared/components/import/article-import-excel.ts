import * as FileSaver from 'file-saver';
import * as XLSX from 'xlsx';

export interface ArticleImportExcelColumn {
  header: string;
  path: string;
}

const EXCEL_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8';

export const ARTICLE_IMPORT_EXCEL_COLUMNS: ArticleImportExcelColumn[] = [
  { header: 'Código Pos', path: 'code' },
  { header: 'Código de barra', path: 'barcode' },
  { header: 'Marca', path: 'make.description' },
  { header: 'Categoria padre', path: 'category.parent.description' },
  { header: 'Categoria', path: 'category.description' },
  { header: 'Descripcion', path: 'description' },
  { header: 'Descripcion corta', path: 'posDescription' },
  { header: 'Observación', path: 'observation' },
  { header: 'Precio base', path: 'basePrice' },
  { header: 'Impuesto', path: 'taxesPercentage' },
  { header: 'Margen', path: 'markupPercentage' },
  { header: 'Precio de Venta', path: 'salePrice' },
  { header: 'Peso', path: 'weight' },
  { header: 'Ancho', path: 'width' },
  { header: 'Alto', path: 'height' },
  { header: 'Largo', path: 'depth' },
  { header: 'Temporada', path: 'season' },
  { header: 'Código de Proveedor', path: 'codeProvider' },
  { header: 'Tipo variante 1', path: 'variantType1.name' },
  { header: 'Valor variante 1', path: 'variantValue1.description' },
  { header: 'Tipo variante 2', path: 'variantType2.name' },
  { header: 'Valor variante 2', path: 'variantValue2.description' },
];

export const ARTICLE_IMPORT_EXCEL_PROJECT = {
  code: 1,
  barcode: 1,
  'make.description': 1,
  'category.parent.description': 1,
  'category.description': 1,
  description: 1,
  posDescription: 1,
  observation: 1,
  basePrice: 1,
  taxesPercentage: {
    $reduce: {
      input: { $ifNull: ['$taxes.percentage', []] },
      initialValue: '',
      in: {
        $concat: [
          '$$value',
          { $cond: { if: { $eq: ['$$value', ''] }, then: '', else: '; ' } },
          { $toString: '$$this' },
        ],
      },
    },
  },
  markupPercentage: 1,
  salePrice: 1,
  weight: 1,
  width: 1,
  height: 1,
  depth: 1,
  season: 1,
  codeProvider: 1,
  'variantType1.name': 1,
  'variantValue1.description': 1,
  'variantType2.name': 1,
  'variantValue2.description': 1,
  taxes: 1,
};

export function articleImportExcelRows(articles: any[]): Record<string, string | number>[] {
  return articles.map((article) => {
    const row: Record<string, string | number> = {};
    ARTICLE_IMPORT_EXCEL_COLUMNS.forEach((column) => {
      row[column.header] = cellValue(article, column.path);
    });
    return row;
  });
}

export function buildArticlesImportWorkbook(articles: any[]): XLSX.WorkBook {
  const headers = ARTICLE_IMPORT_EXCEL_COLUMNS.map((column) => column.header);
  const worksheet = XLSX.utils.json_to_sheet(articleImportExcelRows(articles), { header: headers });
  return {
    Sheets: { Articulos: worksheet },
    SheetNames: ['Articulos'],
  };
}

export function downloadArticlesImportExcel(articles: any[]): void {
  const buffer = XLSX.write(buildArticlesImportWorkbook(articles), { bookType: 'xlsx', type: 'array' });
  FileSaver.saveAs(new Blob([buffer], { type: EXCEL_TYPE }), 'articulos.xlsx');
}

function cellValue(article: any, path: string): string | number {
  if (path === 'taxesPercentage') {
    return taxValue(article);
  }

  const value = path.split('.').reduce((current, key) => (current == null ? undefined : current[key]), article);
  return formatCell(value);
}

function taxValue(article: any): string | number {
  const projected = formatCell(article?.taxesPercentage);
  if (projected !== '') {
    return typeof projected === 'string' && /^-?\d+(\.\d+)?$/.test(projected) ? Number(projected) : projected;
  }
  if (!Array.isArray(article?.taxes)) {
    return '';
  }
  return formatCell(
    article.taxes
      .map((tax) => tax?.percentage)
      .filter((percentage) => percentage !== null && percentage !== undefined && percentage !== '')
      .join('; ')
  );
}

function formatCell(value: any): string | number {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : '';
  }
  return String(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
