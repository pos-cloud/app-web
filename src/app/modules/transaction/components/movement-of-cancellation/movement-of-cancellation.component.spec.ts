import { TestBed } from '@angular/core/testing';
import { ArticleService } from '@core/services/article.service';
import { CancellationTypeService } from '@core/services/cancellation-type.service';
import { MovementOfArticleService } from '@core/services/movement-of-article.service';
import { MovementOfCancellationService } from '@core/services/movement-of-cancellation.service';
import { MovementOfCashService } from '@core/services/movement-of-cash.service';
import { TransactionService } from '@core/services/transaction.service';
import { NgbActiveModal, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { ToastService } from '@shared/components/toast/toast.service';
import { of } from 'rxjs';

import { MovementOfCancellationComponent } from './movement-of-cancellation.component';

// Un cobro que cancela una factura que no pide artículos: el modal no copia nada,
// solo tiene que guardar la cancelación antes de cerrarse.
const DESTINATION = { _id: 'cobro', type: { _id: 'tipo-cobro', requestArticles: false } };
const ORIGIN = { _id: 'factura', balance: 1000, type: { _id: 'tipo-factura', requestArticles: false } };
const CANCELLATION_TYPE = { _id: 'tipo-cancelacion', origin: { _id: 'tipo-factura' }, modifyBalance: true };

async function createComponent(updateByDestination: jest.Mock) {
  const activeModal = { close: jest.fn(), dismiss: jest.fn() };
  const toast = { showToast: jest.fn() };

  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [MovementOfCancellationComponent],
    providers: [
      { provide: MovementOfCancellationService, useValue: { updateByDestination } },
      { provide: CancellationTypeService, useValue: {} },
      { provide: TransactionService, useValue: {} },
      { provide: MovementOfCashService, useValue: {} },
      { provide: MovementOfArticleService, useValue: {} },
      { provide: ArticleService, useValue: {} },
      { provide: ToastService, useValue: toast },
      { provide: NgbActiveModal, useValue: activeModal },
      { provide: NgbModal, useValue: {} },
    ],
  })
    .overrideComponent(MovementOfCancellationComponent, { set: { imports: [], template: '' } })
    .compileComponents();

  // Sin detectChanges: no corre ngOnInit, el estado se arma a mano.
  const component = TestBed.createComponent(MovementOfCancellationComponent).componentInstance;
  component.transactionDestination = { ...DESTINATION } as any;
  component.cancellationTypes = [CANCELLATION_TYPE as any];
  component.totalPrice = 0;

  return { component, activeModal, toast };
}

describe('MovementOfCancellationComponent al aceptar', () => {
  it('guarda la cancelación y después cierra el modal', async () => {
    const order: string[] = [];
    const updateByDestination = jest.fn().mockImplementation(() => {
      order.push('guardar');
      return of({ status: 200, result: [{ _id: 'mc-1' }] });
    });
    const { component, activeModal } = await createComponent(updateByDestination);
    activeModal.close.mockImplementation(() => order.push('cerrar'));
    component.movementsOfCancellations = [{ transactionOrigin: { ...ORIGIN }, balance: 400 } as any];

    await component.finish();

    expect(updateByDestination).toHaveBeenCalledWith('cobro', [
      {
        transactionOrigin: { _id: 'factura' },
        transactionDestination: { _id: 'cobro' },
        type: { _id: 'tipo-cancelacion' },
        balance: 400,
      },
    ]);
    expect(order).toEqual(['guardar', 'cerrar']);
  });

  it('si el guardado falla, avisa y no cierra', async () => {
    const updateByDestination = jest.fn().mockReturnValue(of({ status: 500, message: 'error' }));
    const { component, activeModal, toast } = await createComponent(updateByDestination);
    component.movementsOfCancellations = [{ transactionOrigin: { ...ORIGIN }, balance: 400 } as any];

    await component.finish();

    expect(activeModal.close).not.toHaveBeenCalled();
    expect(toast.showToast).toHaveBeenCalled();
  });

  it('sin nada seleccionado no llama al back', async () => {
    const updateByDestination = jest.fn();
    const { component, activeModal } = await createComponent(updateByDestination);
    component.movementsOfCancellations = [];

    await component.finish();

    expect(updateByDestination).not.toHaveBeenCalled();
    expect(activeModal.close).toHaveBeenCalledWith({ movementsOfCancellations: [], movementsOfCashes: [] });
  });
});
