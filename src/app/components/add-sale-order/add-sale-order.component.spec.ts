/// <reference types="node" />
import { readFileSync } from 'fs';
import { join } from 'path';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { Article } from '../article/article';
import { MovementOfArticle } from '../movement-of-article/movement-of-article';
import { AddSaleOrderComponent } from './add-sale-order.component';

beforeAll(() => {
  try {
    TestBed.configureTestingModule({ imports: [AddSaleOrderComponent] });
  } catch {
    // La primera compilación de AddSaleOrderComponent resuelve TranslateModule fuera del override.
  }
});

const TEMPLATE = readFileSync(join(__dirname, 'add-sale-order.component.html'), 'utf8');
const STYLES = readFileSync(join(__dirname, 'add-sale-order.component.scss'), 'utf8');
const GLOBAL_STYLES = readFileSync(join(__dirname, '../../../styles.css'), 'utf8');
const CATEGORIES_POS_STYLES = readFileSync(
  join(__dirname, '../category/list-categories-pos/list-categories-pos.component.scss'),
  'utf8'
);

function lineItemsTable(): string {
  const start = TEMPLATE.indexOf('line-items-table');
  const tableStart = TEMPLATE.lastIndexOf('<table', start);
  const tableEnd = TEMPLATE.indexOf('</table>', start);

  return TEMPLATE.slice(tableStart, tableEnd);
}

function lineItemsHeader(): string {
  return lineItemsTable().split('<thead>')[1].split('</thead>')[0];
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

function createComponent(): AddSaleOrderComponent {
  return new AddSaleOrderComponent(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    { queryParams: of({ transactionId: 'tx-1' }) } as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any
  );
}

function movementWithPicture(picture: string | undefined | null): MovementOfArticle {
  const movement = new MovementOfArticle();
  movement.article = { picture } as Article;
  return movement;
}

function allowedChangeStatesButton(): string {
  const start = TEMPLATE.indexOf('*ngFor="let state of allowedChangeStates"');
  const buttonStart = TEMPLATE.lastIndexOf('<button', start);
  const buttonEnd = TEMPLATE.indexOf('</button>', start);

  return TEMPLATE.slice(buttonStart, buttonEnd);
}

describe('AddSaleOrderComponent ticket de líneas', () => {
  describe('plantilla', () => {
    it('el encabezado de la tabla de líneas es Precio y no Monto', () => {
      const header = lineItemsHeader();

      expect(header).toContain('Precio');
      expect(header).not.toContain('Monto');
      expect(lineItemsTable()).not.toContain('Monto');
    });

    it('la tabla de líneas usa line-items-table y la columna col-price', () => {
      const table = lineItemsTable();

      expect(TEMPLATE).toContain('class="table table-striped line-items-table"');
      expect(table).toContain('class="col-price"');
      expect(table).toContain('>Precio</th>');
    });

    it('el HTML usa hasLineArticlePicture, col-qty--solo y (error) onLineArticlePictureError', () => {
      const table = lineItemsTable();

      expect(table).toContain('hasLineArticlePicture(movementOfArticle)');
      expect(table).toContain('[class.col-qty--solo]="!hasLineArticlePicture(movementOfArticle)"');
      expect(table).toContain('*ngIf="hasLineArticlePicture(movementOfArticle)"');
      expect(table).toContain('(error)="onLineArticlePictureError(movementOfArticle)"');
    });

    it('el ticket usa table-container y el catálogo catalog-container', () => {
      expect(TEMPLATE).toContain('class="table-container"');
      expect(TEMPLATE).toContain('class="catalog-container"');
      expect(TEMPLATE).not.toContain('class="col-md-6 table-container"');
      expect(TEMPLATE).not.toContain('class="col-md-6 catalog-container"');
      expect(TEMPLATE).not.toContain('col-md-5 table-container');
      expect(TEMPLATE).not.toContain('class="col-md-7"');
    });

    it('los botones del ticket están en ticket-footer', () => {
      expect(TEMPLATE).toContain('class="ticket-footer"');
      expect(TEMPLATE).toContain('btn-large');
    });

    it('el botón de allowedChangeStates solo se deshabilita por loading', () => {
      const button = allowedChangeStatesButton();

      expect(button).toContain('[disabled]="loading"');
      expect(button).not.toContain('[disabled]="loading || transaction?.state?.toString() === state"');
      expect(TEMPLATE).not.toContain('[disabled]="loading || transaction?.state?.toString() === state"');
    });

    it('el click del botón de allowedChangeStates llama onChangeStateClick(state)', () => {
      const button = allowedChangeStatesButton();

      expect(button).toContain('(click)="!loading ? onChangeStateClick(state) : $event.stopPropagation()"');
      expect(button).not.toContain('changeTransactionState(state)');
    });
  });

  describe('estilos', () => {
    it('line-items-table ocupa el 100% del ancho', () => {
      const tableRule = extractRule(STYLES, 'table.line-items-table');

      expect(tableRule).toMatch(/width:\s*100%/);
    });

    it('el SCSS de col-price tiene nowrap y un ancho de 128px', () => {
      const nowrapRule = extractRule(STYLES, '.col-price,');
      const priceRule = extractRule(STYLES, '.col-price {');

      expect(nowrapRule).toMatch(/white-space:\s*nowrap/);
      expect(priceRule).toMatch(/white-space:\s*nowrap|width:\s*128px/);
      expect(priceRule).toMatch(/width:\s*128px/);
      expect(priceRule).toMatch(/min-width:\s*128px/);
    });

    it('sin imagen, col-qty queda centrada y el badge solo usa font-size 80%', () => {
      const qtyRule = extractRule(STYLES, '.col-qty {');
      const soloBadgeRule = extractRule(STYLES, '.col-qty--solo .line-qty-badge');

      expect(qtyRule).toMatch(/text-align:\s*center/);
      expect(soloBadgeRule).toMatch(/font-size:\s*80%/);
      expect(soloBadgeRule).not.toContain('1.25rem');
      expect(STYLES).not.toContain('1.25rem');
    });

    it('el ticket ocupa el 45% y el catálogo el 55%', () => {
      const tableContainerRule = extractRule(STYLES, '.table-container {');
      const catalogContainerRule = extractRule(STYLES, '.catalog-container {');

      expect(tableContainerRule).toMatch(/flex:\s*0 0 45%/);
      expect(tableContainerRule).toMatch(/width:\s*45%/);
      expect(tableContainerRule).toMatch(/max-width:\s*45%/);
      expect(catalogContainerRule).toMatch(/flex:\s*0 0 55%/);
      expect(catalogContainerRule).toMatch(/width:\s*55%/);
      expect(catalogContainerRule).toMatch(/max-width:\s*55%/);
    });

    it('en móvil el SCSS usa .catalog-container', () => {
      const mobileRule = extractRule(STYLES, '@media (max-width: 767px)');

      expect(mobileRule).toContain('.catalog-container');
      expect(mobileRule).not.toContain('.col-md-7');
    });

    it('en móvil el ticket y el catálogo ocupan el 100%', () => {
      const mobileRule = extractRule(STYLES, '@media (max-width: 767px)');
      const tableContainerRule = extractRule(mobileRule, '.table-container {');
      const catalogStart = mobileRule.indexOf('.catalog-container,');
      const catalogRule = mobileRule.slice(catalogStart, mobileRule.indexOf('}', catalogStart) + 1);

      expect(tableContainerRule).toMatch(/flex:\s*0 0 100%/);
      expect(tableContainerRule).toMatch(/width:\s*100%/);
      expect(tableContainerRule).toMatch(/max-width:\s*100%/);
      expect(catalogRule).toMatch(/flex:\s*0 0 100%/);
      expect(catalogRule).toMatch(/width:\s*100%/);
      expect(catalogRule).toMatch(/max-width:\s*100%/);
    });

    it('el SCSS ya no fija alturas con 48vh ni 46vh', () => {
      expect(STYLES).not.toContain('48vh');
      expect(STYLES).not.toContain('46vh');
    });

    it('articles-container tiene overflow auto', () => {
      const articlesRule = extractRule(STYLES, '.articles-container');

      expect(articlesRule).toMatch(/overflow:\s*auto/);
    });

    it('btn-large mide 64px de alto y 18px de fuente', () => {
      const btnLargeRule = extractRule(STYLES, '.btn-large {');

      expect(btnLargeRule).toMatch(/height:\s*64px/);
      expect(btnLargeRule).toMatch(/font-size:\s*18px/);
    });

    it('en móvil btn-large mide 48px de alto y 15px de fuente', () => {
      const mobileRule = extractRule(STYLES, '@media (max-width: 767px)');
      const mobileBtnLargeRule = extractRule(mobileRule, '.btn-large {');

      expect(mobileBtnLargeRule).toMatch(/height:\s*48px/);
      expect(mobileBtnLargeRule).toMatch(/font-size:\s*15px/);
    });

    it('styles.css fija app-main con :has(app-add-sale-order)', () => {
      expect(GLOBAL_STYLES).toContain('.app-main:has(app-add-sale-order)');
      expect(GLOBAL_STYLES).toMatch(/\.app-main:has\(app-add-sale-order\)\s*\{[^}]*height:\s*100dvh/);
      expect(GLOBAL_STYLES).toMatch(/\.app-main:has\(app-add-sale-order\)\s*\{[^}]*overflow:\s*hidden/);
    });

    it('list-categories-pos.scss ya no usa 70vh', () => {
      expect(CATEGORIES_POS_STYLES).not.toContain('70vh');
    });
  });

  describe('hasLineArticlePicture y onLineArticlePictureError', () => {
    it('sin artículo, picture vacía, nula o default.jpg no hay foto de línea', () => {
      const component = createComponent();
      const withoutArticle = new MovementOfArticle();

      expect(component.hasLineArticlePicture(withoutArticle)).toBe(false);
      expect(component.hasLineArticlePicture(movementWithPicture(undefined))).toBe(false);
      expect(component.hasLineArticlePicture(movementWithPicture(null))).toBe(false);
      expect(component.hasLineArticlePicture(movementWithPicture(''))).toBe(false);
      expect(component.hasLineArticlePicture(movementWithPicture('default.jpg'))).toBe(false);
      expect(component.hasLineArticlePicture(movementWithPicture('./../../../assets/img/default.jpg'))).toBe(false);
    });

    it('con una foto real, hasLineArticlePicture es verdadero', () => {
      const component = createComponent();

      expect(component.hasLineArticlePicture(movementWithPicture('https://cdn.example/foto.jpg'))).toBe(true);
    });

    it('onLineArticlePictureError hace que hasLineArticlePicture pase a falso', () => {
      const component = createComponent();
      const movement = movementWithPicture('https://cdn.example/foto.jpg');

      expect(component.hasLineArticlePicture(movement)).toBe(true);

      component.onLineArticlePictureError(movement);

      expect(component.hasLineArticlePicture(movement)).toBe(false);
    });
  });

  describe('onChangeStateClick', () => {
    it('si el estado es el de la transacción, llama close() y no changeTransactionState ni updateTransaction', () => {
      const component = createComponent();
      component.transaction = { state: 'Pendiente' } as any;
      const closeSpy = jest.spyOn(component, 'close').mockResolvedValue(undefined);
      const changeSpy = jest.spyOn(component, 'changeTransactionState').mockResolvedValue(undefined);
      const updateSpy = jest.spyOn(component, 'updateTransaction').mockResolvedValue({} as any);

      component.onChangeStateClick('Pendiente');

      expect(closeSpy).toHaveBeenCalledWith();
      expect(changeSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('si el estado es distinto, llama changeTransactionState', () => {
      const component = createComponent();
      component.transaction = { state: 'Pendiente' } as any;
      const closeSpy = jest.spyOn(component, 'close').mockResolvedValue(undefined);
      const changeSpy = jest.spyOn(component, 'changeTransactionState').mockResolvedValue(undefined);
      const updateSpy = jest.spyOn(component, 'updateTransaction').mockResolvedValue({} as any);

      component.onChangeStateClick('Cerrado');

      expect(changeSpy).toHaveBeenCalledWith('Cerrado');
      expect(closeSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
    });
  });
});
