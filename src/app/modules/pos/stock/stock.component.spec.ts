import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { Branch, Deposit } from '@types';
import { AuthService } from 'app/core/services/auth.service';
import { BranchService } from 'app/core/services/branch.service';
import { ConfigService } from 'app/core/services/config.service';
import { DepositService } from 'app/core/services/deposit.service';
import { TransactionService } from 'app/core/services/transaction.service';
import { CreateTransactionService } from 'app/modules/transaction/services/create-transaction.service';
import { ToastService } from 'app/shared/components/toast/toast.service';
import { of } from 'rxjs';

import { StockComponent } from './stock.component';

const FIND_ACTIVE = { query: { operationType: { $ne: 'D' } } };

const BRANCH_A = { _id: 'sucursal-1', name: 'Centro' } as Branch;
const BRANCH_B = { _id: 'sucursal-2', name: 'Norte' } as Branch;

const DEPOSIT_A = {
  _id: 'deposito-1',
  name: 'Depósito Centro',
  branch: BRANCH_A,
} as Deposit;
const DEPOSIT_B = {
  _id: 'deposito-2',
  name: 'Depósito Norte',
  branch: BRANCH_B,
} as Deposit;

type Setup = {
  branchFind?: jest.Mock;
  depositFind?: jest.Mock;
};

beforeAll(() => {
  try {
    TestBed.configureTestingModule({ imports: [StockComponent] });
  } catch {
    // La primera compilación de StockComponent resuelve TranslateModule fuera del override.
  }
});

function createComponent({ branchFind, depositFind }: Setup = {}) {
  const branchService = {
    find: branchFind ?? jest.fn().mockReturnValue(of([BRANCH_A, BRANCH_B])),
  };
  const depositService = {
    find: depositFind ?? jest.fn().mockReturnValue(of([DEPOSIT_A, DEPOSIT_B])),
  };

  const component = new StockComponent(
    depositService as unknown as DepositService,
    branchService as unknown as BranchService,
    {} as TransactionService,
    {} as CreateTransactionService,
    {} as AuthService,
    {} as ConfigService,
    {} as NgbModal,
    { showToast: jest.fn(), toasts: [] } as unknown as ToastService,
    { url: '/pos/stock', navigate: jest.fn() } as unknown as Router,
    { setTitle: jest.fn() } as unknown as Title
  );

  return { component, branchService, depositService };
}

describe('StockComponent getBranches', () => {
  it('carga sucursales activas y devuelve la del id pedido', async () => {
    const { component, branchService } = createComponent();

    const branch = await component.getBranches('sucursal-2');

    expect(branchService.find).toHaveBeenCalledWith(FIND_ACTIVE);
    expect(branch).toEqual(BRANCH_B);
  });

  it('devuelve null si el id no está en las sucursales cargadas', async () => {
    const { component, branchService } = createComponent();

    const branch = await component.getBranches('sucursal-ausente');

    expect(branchService.find).toHaveBeenCalledWith(FIND_ACTIVE);
    expect(branch).toBeNull();
  });

  it('devuelve null si falla la carga de sucursales', async () => {
    const branchFind = jest.fn().mockReturnValue(of({ status: 500 }));
    const { component } = createComponent({ branchFind });

    await expect(component.getBranches('sucursal-1')).resolves.toBeNull();
  });
});

describe('StockComponent getDeposits', () => {
  it('carga depósitos y devuelve el del id pedido con su sucursal', async () => {
    const { component, depositService } = createComponent();

    const deposit = await component.getDeposits('deposito-1');

    expect(depositService.find).toHaveBeenCalled();
    expect(deposit).toEqual(DEPOSIT_A);
    expect(deposit?.branch).toEqual(BRANCH_A);
  });

  it('devuelve null si el id no está en los depósitos cargados', async () => {
    const { component, depositService } = createComponent();

    const deposit = await component.getDeposits('deposito-ausente');

    expect(depositService.find).toHaveBeenCalled();
    expect(deposit).toBeNull();
  });

  it('devuelve null si falla la carga de depósitos', async () => {
    const depositFind = jest.fn().mockReturnValue(of({ status: 500 }));
    const { component } = createComponent({ depositFind });

    await expect(component.getDeposits('deposito-1')).resolves.toBeNull();
  });
});
