import * as XLSX from 'xlsx';

import {
  ARTICLE_IMPORT_EXCEL_COLUMNS,
  articleImportExcelRows,
  buildArticlesImportWorkbook,
} from './article-import-excel';

const article = {
  code: '00021',
  barcode: '000000021',
  make: { description: 'MARCA01' },
  category: { description: 'CATEGORIA01', parent: { description: 'TEST' } },
  description: 'DOSVariantes',
  posDescription: 'DOSVariantes',
  observation: '<p>TEST 1</p>',
  basePrice: 10000,
  taxesPercentage: '21',
  markupPercentage: 30,
  salePrice: 15000,
  weight: 2,
  width: 1,
  height: 3,
  depth: 4,
  season: 'Verano',
  codeProvider: 'PROV-1',
  variantType1: { name: 'Color' },
  variantValue1: { description: 'Rojo' },
  variantType2: { name: 'Talle' },
  variantValue2: { description: 'M' },
};

describe('Excel de artículos con la estructura del modelo', () => {
  it('usa las columnas del excel de importación, en el mismo orden', () => {
    expect(ARTICLE_IMPORT_EXCEL_COLUMNS.map((column) => column.header)).toEqual([
      'Código Pos',
      'Código de barra',
      'Marca',
      'Categoria padre',
      'Categoria',
      'Descripcion',
      'Descripcion corta',
      'Observación',
      'Precio base',
      'Impuesto',
      'Margen',
      'Precio de Venta',
      'Peso',
      'Ancho',
      'Alto',
      'Largo',
      'Temporada',
      'Código de Proveedor',
      'Tipo variante 1',
      'Valor variante 1',
      'Tipo variante 2',
      'Valor variante 2',
    ]);
  });

  it('completa la fila con los datos del artículo', () => {
    expect(articleImportExcelRows([article])).toEqual([
      {
        'Código Pos': '00021',
        'Código de barra': '000000021',
        Marca: 'MARCA01',
        'Categoria padre': 'TEST',
        Categoria: 'CATEGORIA01',
        Descripcion: 'DOSVariantes',
        'Descripcion corta': 'DOSVariantes',
        Observación: 'TEST 1',
        'Precio base': 10000,
        Impuesto: 21,
        Margen: 30,
        'Precio de Venta': 15000,
        Peso: 2,
        Ancho: 1,
        Alto: 3,
        Largo: 4,
        Temporada: 'Verano',
        'Código de Proveedor': 'PROV-1',
        'Tipo variante 1': 'Color',
        'Valor variante 1': 'Rojo',
        'Tipo variante 2': 'Talle',
        'Valor variante 2': 'M',
      },
    ]);
  });

  it('deja vacíos los datos que el artículo no tiene y toma el impuesto de taxes', () => {
    expect(articleImportExcelRows([{ code: '1', taxes: [{ percentage: 21 }, { percentage: 10.5 }] }])[0]).toEqual(
      expect.objectContaining({
        'Código Pos': '1',
        Marca: '',
        Impuesto: '21; 10.5',
        'Precio de Venta': '',
      })
    );
  });

  it('arma un xlsx con los artículos', () => {
    const workbook = buildArticlesImportWorkbook([article, { code: '00022', description: 'Otro' }]);
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets.Articulos);

    expect(workbook.SheetNames).toEqual(['Articulos']);
    expect(rows).toHaveLength(2);
    expect(rows[0]['Código Pos']).toBe('00021');
    expect(rows[1]['Descripcion']).toBe('Otro');
  });
});
