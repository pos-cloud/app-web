import * as XLSX from 'xlsx';

import {
  buildPriceListImportWorkbook,
  buildPriceListModelWorkbook,
  planPriceListImport,
  priceListExcelHeaders,
  priceListExcelColumns,
  priceListImportExcelRows,
  pricesByArticleAndList,
} from './price-list-import-excel';

const lists = [
  { _id: 'mayorista', name: 'Mayorista' },
  { _id: 'minorista', name: 'Minorista' },
];

const article = {
  _id: 'art-1',
  code: '0001',
  description: 'Remera',
  salePrice: 2500,
  variantType1: { name: 'Color' },
  variantValue1: { description: 'Rojo' },
  variantType2: { name: 'Talle' },
  variantValue2: { description: 'M' },
};

describe('Excel de listas de precios', () => {
  const columns = priceListExcelColumns(lists);
  const prices = pricesByArticleAndList([
    { priceListId: 'mayorista', items: [{ article: 'art-1', price: 100 }] },
    { priceListId: 'minorista', items: [{ article: { _id: 'art-1' }, price: 150 }] },
  ]);

  it('pone el nombre de cada lista en el título de la columna', () => {
    expect(priceListExcelHeaders(columns)).toEqual([
      'codigo',
      'descripcion',
      'Tipo var 1',
      'Valor var 1',
      'Tipo var 2',
      'Valor var 2',
      'Precio de venta',
      'Mayorista',
      'Minorista',
    ]);
  });

  it('el modelo vacío trae solo los títulos', () => {
    const workbook = buildPriceListModelWorkbook(columns);
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets.Precios, { header: 1 });

    expect(rows).toEqual([priceListExcelHeaders(columns)]);
  });

  it('no incluye el producto padre, solo la variante y el artículo sin variantes', () => {
    const rows = priceListImportExcelRows(
      [
        { _id: 'padre', code: '0001', description: 'Remera', containsVariants: true },
        article,
        { _id: 'simple', code: '0003', description: 'Gorra', containsVariants: false },
      ],
      columns,
      prices
    );

    expect(rows.map((row) => row.codigo)).toEqual(['0001', '0003']);
    expect(rows.map((row) => row.descripcion)).toEqual(['Remera', 'Gorra']);
  });

  it('completa la fila con el precio de cada lista', () => {
    expect(priceListImportExcelRows([article, { code: '0002' }], columns, prices)).toEqual([
      {
        codigo: '0001',
        descripcion: 'Remera',
        'Tipo var 1': 'Color',
        'Valor var 1': 'Rojo',
        'Tipo var 2': 'Talle',
        'Valor var 2': 'M',
        'Precio de venta': 2500,
        Mayorista: 100,
        Minorista: 150,
      },
      {
        codigo: '0002',
        descripcion: '',
        'Tipo var 1': '',
        'Valor var 1': '',
        'Tipo var 2': '',
        'Valor var 2': '',
        'Precio de venta': '',
        Mayorista: '',
        Minorista: '',
      },
    ]);
  });

  it('arma un xlsx con los artículos y los precios', () => {
    const workbook = buildPriceListImportWorkbook([article], columns, prices);
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets.Precios);

    expect(workbook.SheetNames).toEqual(['Precios']);
    expect(rows).toEqual([
      expect.objectContaining({
        codigo: '0001',
        descripcion: 'Remera',
        'Precio de venta': 2500,
        Mayorista: 100,
        Minorista: 150,
      }),
    ]);
  });

  it('al reimportar separa un archivo por lista y no manda precios vacíos', () => {
    const workbook = buildPriceListImportWorkbook([article, { _id: 'art-2', code: '0002' }], columns, prices);
    const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const plan = planPriceListImport(buffer, lists);

    expect(plan.mode).toBe('by-list');
    if (plan.mode !== 'by-list') return;

    expect(plan.files.map((item) => item.priceListId)).toEqual(['mayorista', 'minorista']);
    expect(plan.files[0].rows).toEqual([
      ['codigo', 'price', 'Tipo var 1', 'Valor var 1', 'Tipo var 2', 'Valor var 2'],
      ['0001', '100', 'Color', 'Rojo', 'Talle', 'M'],
    ]);
    expect(plan.files[1].rows).toEqual([
      ['codigo', 'price', 'Tipo var 1', 'Valor var 1', 'Tipo var 2', 'Valor var 2'],
      ['0001', '150', 'Color', 'Rojo', 'Talle', 'M'],
    ]);
  });

  it('deja el excel viejo de una sola columna de precio para la lista elegida', () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ['codigo', 'precios'],
        ['0001', 80],
      ]),
      'Precios'
    );
    const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });

    expect(planPriceListImport(buffer, lists)).toEqual({ mode: 'legacy' });
  });
});
