import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { NgbModal, NgbModule } from '@ng-bootstrap/ng-bootstrap';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { firstValueFrom, Subscription } from 'rxjs';

import { Branch, Deposit, StockMovement, TransactionMovement, TransactionType, User } from '@types';
import { Transaction } from 'app/components/transaction/transaction';
import { AuthService } from 'app/core/services/auth.service';
import { BranchService } from 'app/core/services/branch.service';
import { ConfigService } from 'app/core/services/config.service';
import { DepositService } from 'app/core/services/deposit.service';
import { TransactionService } from 'app/core/services/transaction.service';
import { DeleteTransactionComponent } from 'app/modules/transaction/components/delete-transaction/delete-transaction.component';
import { ViewTransactionComponent } from 'app/modules/transaction/components/view-transaction/view-transaction.component';
import { CreateTransactionService, PosContext } from 'app/modules/transaction/services/create-transaction.service';
import { ProgressbarModule } from 'app/shared/components/progressbar/progressbar.module';
import { SelectDepositComponent } from 'app/shared/components/select-deposit/select-deposit.component';
import { ToastService } from 'app/shared/components/toast/toast.service';
import { PipesModule } from 'app/shared/pipes/pipes.module';

@Component({
  selector: 'app-pos-stock',
  templateUrl: './stock.component.html',
  styleUrls: ['./stock.component.scss'],
  standalone: true,
  providers: [TranslateService],
  encapsulation: ViewEncapsulation.None,
  imports: [CommonModule, NgbModule, FormsModule, TranslateModule, PipesModule, ProgressbarModule],
})
export class StockComponent implements OnInit, OnDestroy {
  public readonly movement = TransactionMovement.Stock;

  public loading = false;
  public transactions: Transaction[] = [];
  public transactionTypes: TransactionType[] = [];
  private allTransactions: Transaction[] = [];

  public sort: Record<string, number> = { startDate: -1 };
  public currentPage = 1;
  public itemsPerPage = 10;
  public totalItems = 0;

  public filterType = '';
  public filterNumber = '';
  public filterDepositOrigin = '';
  public filterDepositDestination = '';
  public filterObservation = '';

  private user: User;
  private config: any;
  private subscription = new Subscription();
  public transaction: Transaction;

  constructor(
    private _depositService: DepositService,
    private _branchService: BranchService,
    private _transactionService: TransactionService,
    private _createTransactionService: CreateTransactionService,
    private _authService: AuthService,
    private _configService: ConfigService,
    private _modalService: NgbModal,
    private _toastService: ToastService,
    private _router: Router,
    private _title: Title
  ) {}

  async ngOnInit(): Promise<void> {
    this._title.setTitle('Stock');
    this.subscription.add(this._authService.getIdentity.subscribe((identity) => (this.user = identity)));
    this.subscription.add(this._configService.getConfig.subscribe((config) => (this.config = config)));
    await this.loadTransactionTypes();
    this.getTransactions();
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }

  public getTransactions(): void {
    this.loading = true;

    this.subscription.add(
      this._transactionService.getPendingStock().subscribe(
        (result) => {
          this.loading = false;
          if (Array.isArray(result?.result)) {
            this.allTransactions = result.result;
            this.applyList();
          } else {
            this._toastService.showToast(result);
          }
        },
        (error) => {
          this.loading = false;
          this._toastService.showToast(error);
        }
      )
    );
  }

  public applyList(): void {
    const type = this.filterType.trim().toLowerCase();
    const number = this.filterNumber.trim().toLowerCase();
    const depositOrigin = this.filterDepositOrigin.trim().toLowerCase();
    const depositDestination = this.filterDepositDestination.trim().toLowerCase();
    const observation = this.filterObservation.trim().toLowerCase();

    const rows = this.allTransactions.filter((transaction) => {
      if (type && !(transaction.type?.name ?? '').toLowerCase().includes(type)) return false;
      if (
        number &&
        !String(transaction.number ?? '')
          .toLowerCase()
          .includes(number)
      )
        return false;
      if (depositOrigin && !(transaction.depositOrigin?.name ?? '').toLowerCase().includes(depositOrigin)) return false;
      if (
        depositDestination &&
        !(transaction.depositDestination?.name ?? '').toLowerCase().includes(depositDestination)
      )
        return false;
      if (observation && !(transaction.observation ?? '').toLowerCase().includes(observation)) return false;
      return true;
    });

    rows.sort((a, b) => {
      for (const term of Object.keys(this.sort)) {
        const order = this.sort[term];
        const left = this.sortValue(a, term);
        const right = this.sortValue(b, term);
        if (left < right) return -order;
        if (left > right) return order;
      }
      return 0;
    });

    this.totalItems = rows.length;
    const pageSize = Number(this.itemsPerPage) || 10;
    let start = (this.currentPage > 0 ? this.currentPage - 1 : 0) * pageSize;
    if (start >= rows.length && this.currentPage > 1) {
      this.currentPage = 1;
      start = 0;
    }
    this.transactions = rows.slice(start, start + pageSize);
  }

  private sortValue(transaction: Transaction, term: string): string | number {
    if (term === 'type.name') return (transaction.type?.name ?? '').toLowerCase();
    if (term === 'depositOrigin.name') return (transaction.depositOrigin?.name ?? '').toLowerCase();
    if (term === 'depositDestination.name') return (transaction.depositDestination?.name ?? '').toLowerCase();
    if (term === 'number') return Number(transaction.number) || 0;
    if (term === 'startDate') return transaction.startDate ? new Date(transaction.startDate).getTime() : 0;
    const value = (transaction as unknown as Record<string, unknown>)[term];
    return typeof value === 'string' ? value.toLowerCase() : ((value as number) ?? '');
  }

  public refresh(): void {
    this.getTransactions();
  }

  public orderBy(term: string): void {
    this.sort[term] = this.sort[term] ? this.sort[term] * -1 : 1;
    this.applyList();
  }

  public addFilters(): void {
    this.currentPage = 1;
    this.applyList();
  }

  public pageChange(page: number): void {
    this.currentPage = page;
    this.applyList();
  }

  public onPageSizeChange(): void {
    this.itemsPerPage = Number(this.itemsPerPage) || 10;
    this.currentPage = 1;
    this.applyList();
  }

  private async loadTransactionTypes(): Promise<void> {
    this.transactionTypes =
      (await this._createTransactionService.getTransactionTypesByMovement(this.movement, this.user)) ?? [];
  }

  public async onNew(type: TransactionType): Promise<void> {
    const result = await this._createTransactionService.create(type, this.buildContext());
    const transaction =
      result.status === 'redirect' || result.status === 'needs-refresh' ? result.transaction : undefined;
    if (
      transaction?.type?.transactionMovement === TransactionMovement.Stock &&
      transaction?.type?.stockMovement === StockMovement.Transfer &&
      (!transaction.depositDestination || !transaction.depositOrigin)
    ) {
      this.openTransafer(transaction);
      return;
    }

    if (result.status === 'redirect') {
      this.openView(result.transaction);
      return;
    }
    this.refresh();
  }

  private buildContext(): PosContext {
    return {
      posType: 'mostrador',
      transactionMovement: this.movement,
      user: this.user,
      config: this.config,
      returnURL: this._router.url,
    };
  }

  public openView(transaction: Transaction): void {
    this._router.navigate(['/pos/mostrador/editar-transaccion'], {
      queryParams: { transactionId: transaction._id, returnURL: this._router.url },
    });
    //  this._router.navigate(['/transaction/view/stock', transaction._id], {
    //   queryParams: { returnURL: this._router.url },
    // });
  }

  public preview(transaction: Transaction, event: Event): void {
    event.stopPropagation();
    const modalRef = this._modalService.open(ViewTransactionComponent, { size: 'lg', backdrop: 'static' });
    modalRef.componentInstance.transactionId = transaction._id;
  }

  public deleteTransaction(transaction: Transaction, event?: Event): void {
    event?.stopPropagation();
    const modalRef = this._modalService.open(DeleteTransactionComponent, { size: 'lg', backdrop: 'static' });
    modalRef.componentInstance.transactionId = transaction._id;
    modalRef.result.then(
      (result) => {
        if (result === 'delete_close') this.refresh();
      },
      () => {}
    );
  }

  private openTransafer(transaction: Transaction): void {
    this.transaction = transaction;
    const modalRef = this._modalService.open(SelectDepositComponent);
    modalRef.componentInstance.op = 'transfer';
    modalRef.result.then(
      async (result) => {
        if (result && result.origin && result.destination) {
          const depositOrigin = await this.getDeposits(result.origin);
          if (!depositOrigin?.branch) {
            this.showMessage('No se pudo cargar el depósito de origen.', 'danger', false);
            return;
          }
          transaction.depositOrigin = depositOrigin;
          const branchO = await this.getBranches(this.idOf(depositOrigin.branch));
          if (!branchO?._id) {
            this.showMessage('No se pudo cargar la sucursal de origen.', 'danger', false);
            return;
          }
          transaction.branchOrigin = branchO;
          await this.setTransactionBranch(branchO._id);
          const depositDestination = await this.getDeposits(result.destination);
          if (!depositDestination?.branch) {
            this.showMessage('No se pudo cargar el depósito de destino.', 'danger', false);
            return;
          }
          const branchD = await this.getBranches(this.idOf(depositDestination.branch));
          if (!branchD?._id) {
            this.showMessage('No se pudo cargar la sucursal de destino.', 'danger', false);
            return;
          }
          transaction.branchDestination = branchD;
          transaction.depositDestination = depositDestination;
          this.nextStepTransaction();
        } else {
          this.hideMessage();
        }
      },
      () => {
        this.hideMessage();
      }
    );
  }

  public async getBranches(id: string): Promise<Branch | null> {
    if (!id) {
      return null;
    }
    try {
      const payload = await firstValueFrom(this._branchService.find({ query: { operationType: { $ne: 'D' } } }));
      const branches = this.asList<Branch>(payload);
      if (!branches) {
        return null;
      }
      return branches.find((item) => item._id === id) ?? null;
    } catch {
      return null;
    }
  }

  public async getDeposits(id: string): Promise<Deposit | null> {
    if (!id) {
      return null;
    }
    try {
      const payload = await firstValueFrom(this._depositService.find({ query: { operationType: { $ne: 'D' } } }));
      const deposits = this.asList<Deposit>(payload);
      if (!deposits) {
        return null;
      }
      return deposits.find((item) => item._id === id) ?? null;
    } catch {
      return null;
    }
  }

  public setTransactionBranch(branchId: string): Promise<void> {
    if (!this.transaction || !branchId) {
      return Promise.resolve();
    }
    if (this.transaction.branchOrigin?._id === branchId) {
      this.transaction.branch = this.transaction.branchOrigin;
      return Promise.resolve();
    }
    return this.getBranches(branchId).then((branch) => {
      if (branch) {
        this.transaction.branch = branch;
      }
    });
  }

  public nextStepTransaction(): void {
    if (this.transaction?._id) {
      this.openView(this.transaction);
      return;
    }
    this.refresh();
  }

  public showMessage(message: string, type: string, _dismissible: boolean): void {
    this._toastService.showToast(null, type, '', message);
  }

  public hideMessage(): void {
    this._toastService.toasts = [];
  }

  private asList<T>(payload: any): T[] | null {
    if (Array.isArray(payload)) {
      return payload;
    }
    if (payload?.status && payload.status !== 200) {
      return null;
    }
    if (Array.isArray(payload?.result)) {
      return payload.result;
    }
    return null;
  }

  private idOf(value: string | { _id?: string } | null | undefined): string {
    if (!value) {
      return '';
    }
    if (typeof value === 'string') {
      return value;
    }
    return value._id ?? '';
  }
}
