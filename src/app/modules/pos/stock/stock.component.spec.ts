import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { StockMovement, TransactionMovement, TransactionType } from '@types';
import { Transaction } from 'app/components/transaction/transaction';
import { AuthService } from 'app/core/services/auth.service';
import { ConfigService } from 'app/core/services/config.service';
import { TransactionService } from 'app/core/services/transaction.service';
import {
  CreateTransactionService,
  CreateTransactionResult,
} from 'app/modules/transaction/services/create-transaction.service';
import { SelectBranchComponent } from 'app/shared/components/select-branch/select-branch.component';
import { SelectDepositComponent } from 'app/shared/components/select-deposit/select-deposit.component';
import { ToastService } from 'app/shared/components/toast/toast.service';
import { of } from 'rxjs';

import { StockComponent } from './stock.component';

beforeAll(() => {
  try {
    TestBed.configureTestingModule({ imports: [StockComponent] });
  } catch {
    // La primera compilación de StockComponent resuelve TranslateModule fuera del override.
  }
});

function stockType(name: string, stockMovement: StockMovement): TransactionType {
  return {
    _id: `tipo-${name.toLowerCase()}`,
    name,
    transactionMovement: TransactionMovement.Stock,
    stockMovement,
  } as TransactionType;
}

const TRANSFER_TYPE = stockType('Transferencia', StockMovement.Transfer);
const IN_TYPE = stockType('Ingreso', StockMovement.Inflows);
const OUT_TYPE = stockType('Egreso', StockMovement.Outflows);
const INVENTORY_TYPE = stockType('Inventario', StockMovement.Inventory);

const DEPOSIT_ORIGIN = { _id: 'deposito-1', name: 'Depósito Centro' };
const DEPOSIT_DESTINATION = { _id: 'deposito-2', name: 'Depósito Norte' };

function makeTransaction(id: string, type: TransactionType, extras: Record<string, unknown> = {}): Transaction {
  return { _id: id, type, ...extras } as Transaction;
}

type Setup = {
  createResult?: CreateTransactionResult;
};

function createComponent({ createResult }: Setup = {}) {
  const create = jest.fn().mockResolvedValue(createResult ?? { status: 'cancelled' });
  const getPendingStock = jest.fn().mockReturnValue(of({ result: [] }));
  const navigate = jest.fn();
  const modalOpen = jest.fn();

  const component = new StockComponent(
    { getPendingStock } as unknown as TransactionService,
    { create } as unknown as CreateTransactionService,
    {} as AuthService,
    {} as ConfigService,
    { open: modalOpen } as unknown as NgbModal,
    { showToast: jest.fn(), toasts: [] } as unknown as ToastService,
    { url: '/pos/stock', navigate } as unknown as Router,
    { setTitle: jest.fn() } as unknown as Title
  );

  return { component, create, getPendingStock, navigate, modalOpen };
}

function expectNoDepositOrBranchModal(modalOpen: jest.Mock): void {
  const opened = modalOpen.mock.calls.map((call) => call[0]);
  expect(opened).not.toContain(SelectDepositComponent);
  expect(opened).not.toContain(SelectBranchComponent);
  expect(modalOpen).not.toHaveBeenCalled();
}

function expectEditorNavigation(navigate: jest.Mock, transactionId: string): void {
  expect(navigate).toHaveBeenCalledWith(['/pos/mostrador/editar-transaccion'], {
    queryParams: { transactionId, returnURL: '/pos/stock' },
  });
}

describe('StockComponent onNew', () => {
  it('transferencia redirigida llama a create, va al editor y no abre modal de depósito', async () => {
    const transaction = makeTransaction('tx-transfer', TRANSFER_TYPE, {
      depositOrigin: DEPOSIT_ORIGIN,
      depositDestination: DEPOSIT_DESTINATION,
    });
    const { component, create, navigate, modalOpen, getPendingStock } = createComponent({
      createResult: { status: 'redirect', transaction, commands: ['/pos/mostrador/editar-transaccion'] },
    });

    await component.onNew(TRANSFER_TYPE);

    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(
      TRANSFER_TYPE,
      expect.objectContaining({
        posType: 'mostrador',
        transactionMovement: TransactionMovement.Stock,
        returnURL: '/pos/stock',
      })
    );
    expectEditorNavigation(navigate, 'tx-transfer');
    expectNoDepositOrBranchModal(modalOpen);
    expect(getPendingStock).not.toHaveBeenCalled();
  });

  it.each([
    ['ingreso', IN_TYPE, 'tx-ingreso'],
    ['egreso', OUT_TYPE, 'tx-egreso'],
    ['inventario', INVENTORY_TYPE, 'tx-inventario'],
  ])('%s redirigido va al editor sin modal de transferencia', async (_label, type, transactionId) => {
    const transaction = makeTransaction(transactionId, type);
    const { component, create, navigate, modalOpen, getPendingStock } = createComponent({
      createResult: { status: 'redirect', transaction, commands: ['/pos/mostrador/editar-transaccion'] },
    });

    await component.onNew(type);

    expect(create).toHaveBeenCalledWith(
      type,
      expect.objectContaining({ transactionMovement: TransactionMovement.Stock })
    );
    expectEditorNavigation(navigate, transactionId);
    expectNoDepositOrBranchModal(modalOpen);
    expect(getPendingStock).not.toHaveBeenCalled();
  });

  it.each([
    ['cancelled', { status: 'cancelled' } as CreateTransactionResult],
    ['needs-refresh', { status: 'needs-refresh' } as CreateTransactionResult],
    ['error', { status: 'error', error: { message: 'falló' } } as CreateTransactionResult],
  ])('si create responde %s no navega y refresca el listado', async (_label, createResult) => {
    const { component, create, navigate, modalOpen, getPendingStock } = createComponent({ createResult });

    await component.onNew(TRANSFER_TYPE);

    expect(create).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    expectNoDepositOrBranchModal(modalOpen);
    expect(getPendingStock).toHaveBeenCalledTimes(1);
  });

  it('transferencia redirigida sin depósitos va al editor y no abre modal', async () => {
    const transaction = makeTransaction('tx-transfer-sin-depositos', TRANSFER_TYPE);
    const { component, create, navigate, modalOpen, getPendingStock } = createComponent({
      createResult: { status: 'redirect', transaction, commands: ['/pos/mostrador/editar-transaccion'] },
    });

    await component.onNew(TRANSFER_TYPE);

    expect(transaction.depositOrigin).toBeUndefined();
    expect(transaction.depositDestination).toBeUndefined();
    expect(create).toHaveBeenCalledTimes(1);
    expectEditorNavigation(navigate, 'tx-transfer-sin-depositos');
    expectNoDepositOrBranchModal(modalOpen);
    expect(getPendingStock).not.toHaveBeenCalled();
  });
});
