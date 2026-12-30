/// <reference types="node" />
import { readFileSync } from 'fs';
import { join } from 'path';

import { PriceList, Type } from '@types';

import { Transaction } from '../../transaction/transaction';
import { Article } from '../article';
import { ListArticlesPosComponent } from './list-articles-pos.component';

const TEMPLATE = readFileSync(join(__dirname, 'list-articles-pos.component.html'), 'utf8');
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
  });
});
