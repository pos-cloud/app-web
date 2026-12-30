/// <reference types="node" />
import { readFileSync } from 'fs';
import { join } from 'path';

import { PriceList, Type } from '@types';

import { Transaction } from '../../transaction/transaction';
import { Article } from '../article';
import { ListArticlesPosComponent } from './list-articles-pos.component';

const TEMPLATE = readFileSync(join(__dirname, 'list-articles-pos.component.html'), 'utf8');
const STYLES = readFileSync(join(__dirname, 'list-articles-pos.component.scss'), 'utf8');
const VIEW_MODES: Array<'list' | 'grid'> = ['list', 'grid'];

const ARTICLE: Article = {
  _id: 'art-1',
  code: 'A1',
  description: 'Artículo 1',
  salePrice: 100,
  costPrice: 40,
  markupPrice: 100,
  markupPercentage: 0,
  basePrice: 100,
  category: 'cat-1',
  type: Type.Final,
} as unknown as Article;

function percentageList(id: string, percentage: number): PriceList {
  return {
    _id: id,
    name: `Lista ${percentage}%`,
    percentage,
    percentageType: 'final',
    allowSpecialRules: false,
    rules: [],
    exceptions: [],
  } as PriceList;
}

function saleTransaction(): Transaction {
  return {
    _id: 'tx-1',
    quotation: 1,
    type: {
      transactionMovement: 'Venta',
      showPrices: true,
    },
  } as unknown as Transaction;
}

function createComponent(): ListArticlesPosComponent {
  const component = new ListArticlesPosComponent(
    {} as any,
    { url: '/pos/mostrador/venta' } as any,
    {} as any,
    { type: '', dismissible: true } as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    { transform: (value: string) => value } as any,
    { detectChanges: jest.fn(), markForCheck: jest.fn() } as any
  );

  component.transaction = saleTransaction();
  component.priceList = null;
  component.discountCompany = 0;
  component.discountCompanyGroup = 0;
  component.viewMode = 'list';

  return component;
}

function generalSalePrice(discountCompany: number, discountCompanyGroup: number): number {
  return (
    ARTICLE.salePrice - (ARTICLE.salePrice * discountCompany) / 100 - (ARTICLE.salePrice * discountCompanyGroup) / 100
  );
}

function listTemplate(): string {
  return TEMPLATE.split("viewMode === 'list'")[1].split("viewMode !== 'list'")[0];
}

function extractCells(markup: string, tag: 'th' | 'td'): string[] {
  return [...markup.matchAll(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'g'))].map((match) => match[0]);
}

function listHeaderCells(): string[] {
  const thead = listTemplate().split('<thead>')[1].split('</thead>')[0];
  return extractCells(thead, 'th');
}

function listBodyCells(): string[] {
  const tbody = listTemplate().split('<tbody>')[1].split('</tbody>')[0];
  const firstDataRow = tbody.split('<tr *ngFor')[1].split('</tr>')[0];
  return extractCells(firstDataRow, 'td');
}

function extractRule(styles: string, selector: string): string {
  const start = styles.indexOf(selector);
  if (start < 0) {
    return '';
  }

  const open = styles.indexOf('{', start);
  let depth = 0;

  for (let i = open; i < styles.length; i++) {
    if (styles[i] === '{') {
      depth++;
    } else if (styles[i] === '}') {
      depth--;
      if (depth === 0) {
        return styles.slice(start, i + 1);
      }
    }
  }

  return styles.slice(start);
}

function posListTableStyles(): string {
  return extractRule(STYLES, '.pos-list-table');
}

function hasRightAlign(cell: string): boolean {
  return cell.includes('text-end') || cell.includes('text-right') || /text-align\s*:\s*right/.test(cell);
}

function hasNowrap(cell: string): boolean {
  return cell.includes('text-nowrap') || cell.includes('nowrap');
}

describe('ListArticlesPosComponent getListPrice', () => {
  it.each(VIEW_MODES)('en Venta, getListPrice es getRealPrice con viewMode %s', (viewMode) => {
    const component = createComponent();
    component.viewMode = viewMode;
    component.priceList = percentageList('pl-10', 10);

    expect(component.getListPrice(ARTICLE)).toBe(component.getRealPrice(ARTICLE));
  });

  it('en Venta, getListPrice devuelve el mismo valor en lista y en grid, igual a getRealPrice', () => {
    const component = createComponent();
    component.priceList = percentageList('pl-10', 10);

    component.viewMode = 'list';
    const precioLista = component.getListPrice(ARTICLE);
    const precioReal = component.getRealPrice(ARTICLE);

    component.viewMode = 'grid';
    const precioGrid = component.getListPrice(ARTICLE);

    expect(precioLista).toBe(precioGrid);
    expect(precioLista).toBe(precioReal);
    expect(precioGrid).toBe(precioReal);
  });

  it.each(VIEW_MODES)('en Venta sin lista, lista y grid muestran salePrice con descuento (%s)', (viewMode) => {
    const component = createComponent();
    component.viewMode = viewMode;
    component.discountCompany = 10;
    component.discountCompanyGroup = 5;

    const precio = component.getListPrice(ARTICLE);

    expect(precio).toBe(component.getRealPrice(ARTICLE));
    expect(precio).toBe(generalSalePrice(10, 5));
    expect(precio).toBe(85);
  });

  it.each(VIEW_MODES)('en Venta con lista, lista y grid muestran getRealPrice (%s)', (viewMode) => {
    const component = createComponent();
    component.viewMode = viewMode;
    component.priceList = percentageList('pl-10', 10);

    const precio = component.getListPrice(ARTICLE);

    expect(precio).toBe(component.getRealPrice(ARTICLE));
    expect(precio).toBe(110);
  });

  it.each(['Compra', 'Stock'])('en %s, lista y grid muestran costPrice', (movement) => {
    for (const viewMode of VIEW_MODES) {
      const component = createComponent();
      component.viewMode = viewMode;
      component.transaction = {
        ...saleTransaction(),
        type: {
          transactionMovement: movement,
          showPrices: true,
        },
      } as unknown as Transaction;
      component.priceList = percentageList('pl-10', 10);

      expect(component.getListPrice(ARTICLE)).toBe(ARTICLE.costPrice);
      expect(component.getListPrice(ARTICLE)).toBe(40);
    }
  });

  it.each(VIEW_MODES)('con showPrices falso, getListPrice es null (%s)', (viewMode) => {
    const component = createComponent();
    component.viewMode = viewMode;
    component.transaction = {
      ...saleTransaction(),
      type: {
        transactionMovement: 'Venta',
        showPrices: false,
      },
    } as unknown as Transaction;
    component.priceList = percentageList('pl-10', 10);

    expect(component.getListPrice(ARTICLE)).toBeNull();
  });

  describe('plantilla', () => {
    it('lista y grid usan getListPrice en el número principal', () => {
      const listTemplate = TEMPLATE.split("viewMode === 'list'")[1].split("viewMode !== 'list'")[0];
      const gridTemplate = TEMPLATE.split("viewMode !== 'list'")[1];

      expect(listTemplate).toContain('getListPrice(article)');
      expect(gridTemplate).toContain('getListPrice(article)');
    });

    it('el HTML no contiene PL: ni getRealPrice(article)', () => {
      expect(TEMPLATE).not.toContain('PL:');
      expect(TEMPLATE).not.toContain('getRealPrice(article)');
    });

    it('la plantilla de lista no contiene el encabezado Barcode ni article.barcode', () => {
      const listTemplate = TEMPLATE.split("viewMode === 'list'")[1].split("viewMode !== 'list'")[0];

      expect(listTemplate).not.toContain('Barcode');
      expect(listTemplate).not.toContain('article.barcode');
    });

    it('la plantilla de lista sigue Código, Descripción y Precio / getListPrice', () => {
      const listTemplate = TEMPLATE.split("viewMode === 'list'")[1].split("viewMode !== 'list'")[0];

      expect(listTemplate).toContain('Código');
      expect(listTemplate).toContain('Descripción');
      expect(listTemplate).toContain('Precio');
      expect(listTemplate).toContain('getListPrice(article)');
    });

    it('el colspan de la fila vacía es 3 con precios y 2 sin precios', () => {
      const listTemplate = TEMPLATE.split("viewMode === 'list'")[1].split("viewMode !== 'list'")[0];

      expect(listTemplate).toContain('showPrices ? 3 : 2');
    });

    it('en la lista, Precio es la última columna, después de Descripción', () => {
      const headers = listHeaderCells();
      const cells = listBodyCells();
      const headerLabels = headers.map((header) => header.replace(/<[^>]+>/g, '').trim());

      expect(headerLabels[headerLabels.length - 1]).toBe('Precio');
      expect(headerLabels.indexOf('Descripción')).toBeLessThan(headerLabels.indexOf('Precio'));
      expect(cells[cells.length - 1]).toContain('getListPrice(article)');
      expect(cells.findIndex((cell) => cell.includes('article.description'))).toBeLessThan(
        cells.findIndex((cell) => cell.includes('getListPrice(article)'))
      );
    });

    it('th y td de Precio tienen alineación derecha y nowrap', () => {
      const priceHeader = listHeaderCells().find((header) => header.includes('Precio'));
      const priceCell = listBodyCells().find((cell) => cell.includes('getListPrice(article)'));

      expect(priceHeader).toBeDefined();
      expect(priceCell).toBeDefined();
      expect(hasRightAlign(priceHeader as string)).toBe(true);
      expect(hasNowrap(priceHeader as string)).toBe(true);
      expect(hasRightAlign(priceCell as string)).toBe(true);
      expect(hasNowrap(priceCell as string)).toBe(true);
    });

    it('td de Descripción tiene pos-list-description y/o ws-normal, sin text-nowrap', () => {
      const descriptionCell = listBodyCells().find((cell) => cell.includes('article.description'));

      expect(descriptionCell).toBeDefined();
      expect(
        (descriptionCell as string).includes('pos-list-description') ||
          (descriptionCell as string).includes('ws-normal')
      ).toBe(true);
      expect(descriptionCell).not.toContain('text-nowrap');
    });

    it('el SCSS de .pos-list-table deja description en wrap y price alineado a la derecha sin wrap', () => {
      const tableStyles = posListTableStyles();
      const descriptionRule = tableStyles.match(/\.pos-list-description[\s\S]*?\{[\s\S]*?\}/);
      const priceRule = tableStyles.match(/\.pos-list-price\s*\{[\s\S]*?\}/);

      expect(tableStyles).toContain('.pos-list-table');
      expect(descriptionRule).not.toBeNull();
      expect(priceRule).not.toBeNull();
      expect(descriptionRule?.[0]).toMatch(/white-space:\s*normal/);
      expect(priceRule?.[0]).toMatch(/text-align:\s*right/);
      expect(priceRule?.[0]).toMatch(/white-space:\s*nowrap/);
    });

    it('el SCSS ya no fija alturas con 70vh', () => {
      expect(STYLES).not.toContain('70vh');
    });

    it('articles-list tiene overflow auto', () => {
      const articlesListRule = extractRule(STYLES, '.articles-list');

      expect(articlesListRule).toMatch(/overflow:\s*auto/);
    });

    it('pos-list-table no tiene max-height 70vh', () => {
      const tableStyles = posListTableStyles();

      expect(tableStyles).not.toMatch(/max-height:\s*70vh/);
      expect(tableStyles).not.toContain('70vh');
    });
  });
});
