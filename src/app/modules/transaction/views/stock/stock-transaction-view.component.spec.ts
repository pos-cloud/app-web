import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { ArticleStockService } from '@core/services/article-stock.service';
import { ArticleService } from '@core/services/article.service';
import { MovementOfArticleService } from '@core/services/movement-of-article.service';
import { TransactionService } from '@core/services/transaction.service';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { ToastService } from '@shared/components/toast/toast.service';
import { of } from 'rxjs';

import { StockTransactionViewComponent } from './stock-transaction-view.component';

const ARTICLE_ID = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const TRANSACTION_ID = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const DEPOSIT_ID = 'cccccccccccccccccccccccc';

function makeMovement(overrides: Record<string, unknown> = {}) {
  return {
    _id: 'mov-1',
    amount: 2,
    article: { _id: ARTICLE_ID, description: 'Remera', taxes: [{ tax: 'iva' }] },
    transaction: { _id: TRANSACTION_ID, type: { name: 'Ingreso' } },
    deposit: { _id: DEPOSIT_ID, name: 'Central' },
    ...overrides,
  } as any;
}

async function createComponent(update: jest.Mock) {
  const toast = { showToast: jest.fn() };

  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [StockTransactionViewComponent],
    providers: [
      { provide: ActivatedRoute, useValue: { snapshot: { params: { id: TRANSACTION_ID }, queryParams: {} } } },
      { provide: Router, useValue: { navigateByUrl: jest.fn() } },
      { provide: TransactionService, useValue: {} },
      { provide: MovementOfArticleService, useValue: { update } },
      { provide: ArticleService, useValue: {} },
      { provide: ArticleStockService, useValue: {} },
      { provide: ToastService, useValue: toast },
      { provide: NgbModal, useValue: {} },
    ],
  })
    .overrideComponent(StockTransactionViewComponent, { set: { imports: [], template: '' } })
    .compileComponents();

  // Sin detectChanges: no corre ngOnInit, el estado se arma a mano.
  const component = TestBed.createComponent(StockTransactionViewComponent).componentInstance;
  (component as any).transactionId = TRANSACTION_ID;
  return { component, toast };
}

describe('StockTransactionViewComponent al cambiar la cantidad', () => {
  it('manda un payload mínimo con ids como string', async () => {
    const update = jest.fn().mockReturnValue(of({ status: 200, result: { _id: 'mov-1' } }));
    const { component, toast } = await createComponent(update);
    const movement = makeMovement();

    (component as any).saveQuantity(movement, 5);

    expect(update).toHaveBeenCalledWith({
      _id: 'mov-1',
      amount: 5,
      article: ARTICLE_ID,
      transaction: TRANSACTION_ID,
      deposit: DEPOSIT_ID,
    });
    expect(movement.amount).toBe(5);
    expect(toast.showToast).not.toHaveBeenCalled();
  });

  it('acepta article como string', async () => {
    const update = jest.fn().mockReturnValue(of({ status: 200, result: {} }));
    const { component } = await createComponent(update);

    (component as any).saveQuantity(makeMovement({ article: ARTICLE_ID, transaction: TRANSACTION_ID }), 3);

    expect(update.mock.calls[0][0]).toMatchObject({ article: ARTICLE_ID, transaction: TRANSACTION_ID });
  });

  it.each([
    ['article null', null],
    ['article huérfano { taxes: [] }', { taxes: [] }],
    ['article con _id inválido', { _id: 'no-es-un-object-id' }],
  ])('no llama al PUT y revierte si %s', async (_label, article) => {
    const update = jest.fn();
    const { component, toast } = await createComponent(update);
    const movement = makeMovement({ article });
    component.quantityDrafts['mov-1'] = '5';

    (component as any).saveQuantity(movement, 5);

    expect(update).not.toHaveBeenCalled();
    expect(movement.amount).toBe(2);
    expect(component.quantityDrafts['mov-1']).toBe('2');
    expect(toast.showToast).toHaveBeenCalledWith(
      null,
      'danger',
      '',
      'Este renglón no tiene un artículo válido; no se puede editar la cantidad.'
    );
  });

  it('muestra el mensaje del backend y revierte cuando la API responde 400', async () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: { status: 400, message: 'El artículo del movimiento del producto es inválido' },
    });
    const update = jest.fn().mockReturnValue(of(error));
    const { component, toast } = await createComponent(update);
    const movement = makeMovement();

    (component as any).saveQuantity(movement, 5);

    expect(movement.amount).toBe(2);
    expect(toast.showToast).toHaveBeenCalledWith(
      null,
      'danger',
      '',
      'El artículo del movimiento del producto es inválido'
    );
  });

  it('usa un mensaje genérico si el error no trae mensaje del backend', async () => {
    const update = jest.fn().mockReturnValue(of(new HttpErrorResponse({ status: 500 })));
    const { component, toast } = await createComponent(update);

    (component as any).saveQuantity(makeMovement(), 5);

    expect(toast.showToast).toHaveBeenCalledWith(null, 'danger', '', 'No se pudo actualizar la cantidad.');
  });
});
