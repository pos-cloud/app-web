import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnInit,
  Output,
  ViewChild,
  ViewEncapsulation,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { NgbAlertConfig, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import * as moment from 'moment';
import 'moment/locale/es';

import {
  Branch,
  CashBox,
  CashBoxState,
  Currency,
  CurrentAccount,
  Deposit,
  Movements,
  Origin,
  Printer,
  PrinterPrintIn,
  StockMovement,
  TransactionMovement,
  TransactionType,
} from '@types';
import { Transaction, TransactionState } from '../transaction/transaction';

import { PrinterService } from '../../core/services/printer.service';
import { TransactionTypeService } from '../../core/services/transaction-type.service';
import { TransactionService } from '../../core/services/transaction.service';

import { ImportComponent } from '@shared/components/import/import.component';
import { ApiResponse, Company, CompanyType, EmployeeType, Table, TableState, User, View } from '@types';
import { SelectCompanyComponent } from 'app/modules/entities/company/select-company/select-company.component';
import { DeleteTransactionComponent } from 'app/modules/transaction/components/delete-transaction/delete-transaction.component';
import { FinishTransactionDialogComponent } from 'app/modules/transaction/components/finish-transaction-dialog/finish-transaction-dialog.component';
import { AddCashBoxComponent } from 'app/modules/transaction/views/cash-box/add-cash-box.component';
import { TransferCashBoxComponent } from 'app/modules/transaction/views/cash-box/components/transfer-cash-box/transfer-cash-box.component';
import { ToastService } from 'app/shared/components/toast/toast.service';
import { Subscription } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { BranchService } from '../../core/services/branch.service';
import { CashBoxService } from '../../core/services/cash-box.service';
import { ConfigService } from '../../core/services/config.service';
import { CurrencyService } from '../../core/services/currency.service';
import { DepositService } from '../../core/services/deposit.service';
import { MovementOfCancellationService } from '../../core/services/movement-of-cancellation.service';
import { MovementOfCashService } from '../../core/services/movement-of-cash.service';
import { OriginService } from '../../core/services/origin.service';
import { TableService } from '../../core/services/table.service';
import { UserService } from '../../core/services/user.service';
import { SelectOriginComponent } from '../../modules/transaction/components/select-origin/select-origin.component';
import { ViewTransactionComponent } from '../../modules/transaction/components/view-transaction/view-transaction.component';
import { SelectBranchComponent } from '../../shared/components/select-branch/select-branch.component';
import { SelectDepositComponent } from '../../shared/components/select-deposit/select-deposit.component';
import { SelectEmployeeComponent } from '../../shared/components/select-employee/select-employee.component';
import { TranslateMePipe } from '../../shared/pipes/translate-me';
import { MovementOfCancellation } from '../movement-of-cancellation/movement-of-cancellation';
import { AddMovementOfCashComponent } from '../movement-of-cash/add-movement-of-cash/add-movement-of-cash.component';
import { MovementOfCash } from '../movement-of-cash/movement-of-cash';
import { AddTransactionComponent } from '../transaction/add-transaction/add-transaction.component';
import { Config } from './../../app.config';

@Component({
  selector: 'app-point-of-sale',
  templateUrl: './point-of-sale.component.html',
  styleUrls: ['./point-of-sale.component.scss'],
  providers: [NgbAlertConfig, TranslateMePipe],
  encapsulation: ViewEncapsulation.None,
})
export class PointOfSaleComponent implements OnInit {
  public transactions: Transaction[] = new Array();
  public transactionStates: string[];
  public validTransactionStates: string[] = [
    TransactionState.Delivered.toString(),
    TransactionState.Open.toString(),
    TransactionState.Pending.toString(),
    TransactionState.Sent.toString(),
    TransactionState.Preparing.toString(),
    TransactionState.Packing.toString(),
    TransactionState.Outstanding.toString(),
    TransactionState.PaymentDeclined.toString(),
    TransactionState.PaymentConfirmed.toString(),
  ];
  public originsToFilter: number[];
  public transactionTypes: TransactionType[];
  public transactionMovement: TransactionMovement = TransactionMovement.Sale;
  public userType: string;
  public propertyTerm: string;
  public orderTerm: string[] = ['startDate'];
  public posType: string;
  public alertMessage: string = '';
  public areFiltersVisible: boolean = false;
  public loading: boolean = false;
  public itemsPerPage = 10;
  public printers: Printer[];
  @ViewChild('contentPrinters', { static: true }) contentPrinters: ElementRef;
  @Output() eventRefreshCurrentAccount: EventEmitter<any> = new EventEmitter<any>();
  public transaction: Transaction;
  public printerSelected: Printer;
  public employeeTypeSelected: EmployeeType;
  public tableSelected: Table;
  public config: Config;
  public transactionTypeId: string;
  private subscription: Subscription = new Subscription();
  public identity: User;
  public user: User;
  public movementsOfCashes: MovementOfCash[];
  public movementsOfCancellations: any[] = [];
  private cancellationsChanged: boolean = false;
  private database: string;

  // CAMPOS TRAIDOS DE LA CUENTA CTE.
  @Input() company: Company;
  @Input() totalPrice: number;
  public companyType: CompanyType;

  constructor(
    public alertConfig: NgbAlertConfig,
    private _transactionService: TransactionService,
    private _transactionTypeService: TransactionTypeService,
    private _printerService: PrinterService,
    private _depositService: DepositService,
    private _branchService: BranchService,
    private _router: Router,
    private _route: ActivatedRoute,
    private _modalService: NgbModal,
    private _currencyService: CurrencyService,
    private _cashBoxService: CashBoxService,
    private _tableService: TableService,
    private _authService: AuthService,
    private _originService: OriginService,
    private _configService: ConfigService,
    private _userService: UserService,
    public translatePipe: TranslateMePipe,
    private _toastService: ToastService,
    private _movementOfCashService: MovementOfCashService,
    private _movementOfCancellationService: MovementOfCancellationService
  ) {
    this.transactionTypes = new Array();
    this.originsToFilter = new Array();
  }

  async ngOnInit() {
    this.database = localStorage.getItem('company');
    let pathLocation: string[] = this._router.url.split('/');
    this.userType = pathLocation[1].split('?')[0];
    this.posType = pathLocation[2].split('?')[0];

    this._configService.getConfig.subscribe((config) => {
      this.config = config;
    });

    this._authService.getIdentity.subscribe((identity) => {
      this.identity = identity;
      this.user = identity;
    });

    this.processParams();
    this.initInterval();
  }

  public initInterval(): void {
    setInterval(() => {
      if (this.posType === 'delivery' || this.posType === 'pedidos-web') {
        this.refresh();
      }
    }, 300000);
  }

  /**
   * Tras el login v2, `origin.branch` puede venir solo como ObjectId/string (sin objeto `{ _id }`).
   * Si usamos `branch._id` siendo undefined, `JSON.stringify({ $oid: undefined })` arma `{}` y el $match de Mongo no coincide con ningún documento.
   */
  private getOriginBranchId(): string | null {
    const branch = this.identity?.origin?.branch as unknown;
    if (branch == null) {
      return null;
    }
    if (typeof branch === 'string') {
      return branch;
    }
    if (typeof branch === 'object') {
      const b = branch as { _id?: string | { $oid?: string; toString?: () => string }; $oid?: string };
      if (b._id != null) {
        if (typeof b._id === 'string') {
          return b._id;
        }
        if (typeof b._id === 'object' && b._id !== null && '$oid' in b._id) {
          return (b._id as { $oid: string }).$oid;
        }
        return typeof b._id.toString === 'function' ? b._id.toString() : String(b._id);
      }
      if (b.$oid) {
        return b.$oid;
      }
    }
    return null;
  }

  /**
   * `assignDeposit` y `assignOrigin` usan `branchOrigin._id` / `branchDestination._id`.
   * Si el login solo trae la ref de sucursal como string, armamos `{ _id }` mínimo.
   */
  private getOriginBranchForTransaction(): Branch | null {
    const branch = this.identity?.origin?.branch as unknown;
    if (branch && typeof branch === 'object') {
      const b = branch as { _id?: unknown };
      if (b._id != null) {
        return branch as Branch;
      }
    }
    const id = this.getOriginBranchId();
    return id ? ({ _id: id } as Branch) : null;
  }

  private processParams(): void {
    let isLoadRefresh: boolean = false;
    this._route.queryParams.subscribe((params) => {
      this.companyType = params['companyType'];
      this.transactionTypeId = params['automaticCreation'];
      this.transactionStates = new Array();
      // RECORRER POS INSERTADOS
      if (params['origins']) {
        for (let origin of params['origins'].split(',')) {
          this.originsToFilter.push(parseInt(origin));
        }
      }
      // RECORRER ESTADOS INSERTADOS
      Object.keys(params).map((key) => {
        if (this.posType === 'delivery' || this.posType === 'pedidos-web') {
          for (const s of params[key].split(',')) {
            if (this.validTransactionStates.includes(s)) {
              this.transactionStates.push(s);
            }
          }
          isLoadRefresh = true;
          this.refresh();
        }
      });
      if (this.posType === 'delivery' && this.transactionStates.length === 0) {
        this.transactionStates.push(TransactionState.Open.toString());
        isLoadRefresh = true;
        this.refresh();
      }

      if (!isLoadRefresh) {
        this.refresh();
      }
    });
  }

  private setTransactionBranch(branchId: string): Promise<void> {
    if (!branchId) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this._branchService
        .getAll({
          project: {
            _id: 1,
            number: 1,
            name: 1,
            default: 1,
            legalName: 1,
            fantasyName: 1,
            identificationValue: 1,
            'identificationType._id': 1,
            'identificationType.code': 1,
            'identificationType.name': 1,
            'vatCondition._id': 1,
            'vatCondition.code': 1,
            'vatCondition.description': 1,
            'vatCondition.discriminate': 1,
            'vatCondition.transactionLetter': 1,
            'vatCondition.observation': 1,
            startOfActivity: 1,
            grossIncome: 1,
            address: 1,
            image: 1,
            phone: 1,
            postalCode: 1,
            latitude: 1,
            longitude: 1,
            operationType: 1,
          },
          match: {
            _id: { $oid: branchId },
            operationType: { $ne: 'D' },
          },
        })
        .subscribe(
          (result) => {
            this.transaction.branch = result?.status === 200 ? result.result?.[0] : null;
            resolve();
          },
          () => resolve()
        );
    });
  }

  public getBranches(match: {} = {}): Promise<Branch[]> {
    return new Promise<Branch[]>((resolve) => {
      this.subscription.add(
        this._branchService
          .getAll({
            project: {
              _id: 1,
              number: 1,
              name: 1,
              operationType: 1,
            },
            match,
            sort: { number: 1 },
          })
          .subscribe(
            (result) => {
              if (result?.status === 200 && Array.isArray(result.result) && result.result.length > 0) {
                resolve(result.result);
              } else {
                if (result?.status !== 200) {
                  this.showMessage('No se pudieron cargar las sucursales.', 'danger', false);
                }
                resolve(null);
              }
            },
            (error) => {
              this.showMessage(error._body, 'danger', false);
              resolve(null);
            }
          )
      );
    });
  }

  public getDeposits(match: {} = {}): Promise<Deposit[]> {
    return new Promise<Deposit[]>((resolve) => {
      this.subscription.add(
        this._depositService
          .getAll({
            project: {
              _id: 1,
              name: 1,
              branch: 1,
              default: 1,
              operationType: 1,
            },
            match,
            sort: { name: 1 },
          })
          .subscribe(
            (result) => {
              if (result?.status === 200 && Array.isArray(result.result) && result.result.length > 0) {
                resolve(result.result);
              } else {
                if (result?.status !== 200) {
                  this.showMessage('No se pudieron cargar los depósitos.', 'danger', false);
                }
                resolve(null);
              }
            },
            (error) => {
              this.showMessage(error._body, 'danger', false);
              resolve(null);
            }
          )
      );
    });
  }

  public getOrigins(match: {} = {}): Promise<Origin[]> {
    return new Promise<Origin[]>((resolve, reject) => {
      this.subscription.add(
        this._originService
          .getAll({
            project: { _id: 1, number: 1, branch: 1, operationType: 1 }, // PROJECT
            match, // MATCH
            sort: { number: 1 }, // SORT
            group: {}, // GROUP
            limit: 0, // LIMIT
            skip: 0, // SKIP
          })
          .subscribe(
            (result) => {
              if (result.result) {
                resolve(result.result);
              } else {
                resolve(null);
              }
            },
            (error) => {
              this.showMessage(error._body, 'danger', false);
              resolve(null);
            }
          )
      );
    });
  }

  public getCurrencies(): Promise<Currency[]> {
    return new Promise<Currency[]>((resolve, reject) => {
      this.subscription.add(
        this._currencyService.getCurrencies('sort="name":1').subscribe(
          (result) => {
            if (!result.currencies) {
              resolve(null);
            } else {
              resolve(result.currencies);
            }
          },
          (error) => {
            this.showMessage(error._body, 'danger', false);
            resolve(null);
          }
        )
      );
    });
  }

  public getPrinters(): Promise<Printer[]> {
    return new Promise<Printer[]>((resolve) => {
      this.subscription.add(
        this._printerService
          .getAll({
            project: {
              _id: 1,
              name: 1,
              printIn: 1,
              operationType: 1,
            },
            match: {
              operationType: { $ne: 'D' },
            },
          })
          .subscribe(
            (result) => {
              if (result?.status === 200 && Array.isArray(result.result) && result.result.length > 0) {
                resolve(result.result);
              } else {
                const message =
                  result?.status === 200 && typeof result?.message === 'string' && result.message !== ''
                    ? result.message
                    : result?.status === 200
                      ? 'No se encontraron impresoras.'
                      : 'No se pudieron cargar las impresoras.';
                this.showMessage(message, result?.status === 200 ? 'info' : 'danger', true);
                resolve(null);
              }
            },
            (error) => {
              this.showMessage(error._body, 'danger', false);
              resolve(null);
            }
          )
      );
    });
  }

  public getTransactionTypes(match?): Promise<TransactionType[]> {
    return new Promise<TransactionType[]>((resolve, reject) => {
      this.loading = true;

      let project = {
        _id: 1,
        defectShipmentMethod: 1,
        fixedLetter: 1,
        currentAccount: 1,
        cashBoxImpact: 1,
        fixedOrigin: 1,
        transactionMovement: 1,
        movement: 1,
        stockMovement: 1,
        maxOrderNumber: 1,
        requestEmployee: 1,
        requestArticles: 1,
        requestCurrency: 1,
        allowPromotion: 1,
        requestCompany: 1,
        automaticNumbering: 1,
        company: 1,
        automaticCreation: 1,
        requestPaymentMethods: 1,
        readLayout: 1,
        defectPrinter: 1,
        name: 1,
        labelPrint: 1,
        electronics: 1,
        'defectEmailTemplate._id': 1,
        'defectEmailTemplate.design': 1,
        printable: 1,
        requestEmailTemplate: 1,
        allowAPP: 1,
        order: 1,
        cashOpening: 1,
        cashClosing: 1,
        level: 1,
        branch: 1,
        defectOrders: 1,
        operationType: 1,
        finishCharge: 1,
        view: 1,
      };

      match['operationType'] = { $ne: 'D' };

      if (
        this.user &&
        this.user.permission &&
        this.user.permission.transactionTypes &&
        this.user.permission.transactionTypes.length > 0 &&
        !match['_id']
      ) {
        let transactionTypes = [];
        this.user.permission.transactionTypes.forEach((element) => {
          transactionTypes.push({ $oid: element });
        });
        match['_id'] = { $in: transactionTypes };
      }

      this.subscription.add(
        this._transactionTypeService
          .getAll({
            project,
            match,
            sort: { order: 1 },
          })
          .subscribe(
            (result) => {
              this.loading = false;
              if (result.status === 200) {
                resolve(result.result);
              } else {
                resolve(null);
                this._toastService.showToast(result);
              }
            },
            (error) => {
              this._toastService.showToast(error);
              resolve(null);
            }
          )
      );
    });
  }

  async refresh() {
    let pathLocation: string[] = this._router.url.split('/');

    if (this.posType === 'mostrador') {
      if (pathLocation[3] === 'venta') {
        this.transactionMovement = TransactionMovement.Sale;
      } else if (pathLocation[3] === 'compra') {
        this.transactionMovement = TransactionMovement.Purchase;
      } else if (pathLocation[3] === 'stock') {
        this.transactionMovement = TransactionMovement.Stock;
      } else if (pathLocation[3] === 'fondo') {
        this.transactionMovement = TransactionMovement.Money;
      } else if (pathLocation[3] === 'production') {
        this.transactionMovement = TransactionMovement.Production;
      }
    } else if (this.posType === 'cuentas-corrientes') {
      if (this.companyType === CompanyType.Client) {
        this.transactionMovement = TransactionMovement.Sale;
      } else {
        this.transactionMovement = TransactionMovement.Purchase;
      }
    } else {
      this.transactionMovement = TransactionMovement.Sale;
    }

    if (!this.transaction && this.transactionTypeId && this.transactionTypeId !== '') {
      let match = {
        _id: { $oid: this.transactionTypeId },
      };

      this.getTransactionTypes(match).then((transactionTypes) => {
        if (transactionTypes) {
          this.addTransaction(transactionTypes[0]);
        }
      });
    } else {
      if (this.posType === 'delivery') {
        let match = {
          $or: [{ cashOpening: true }, { cashClosing: true }],
        };
        await this.getTransactionTypes(match).then((transactionTypes) => {
          if (transactionTypes) {
            this.transactionTypes = transactionTypes;
          }
        });
        let query = {};

        if (this.originsToFilter && this.originsToFilter.length > 0) {
          query['origin'] = { $in: this.originsToFilter };
        }
        query['state'] = { $in: this.transactionStates };
        query['operationType'] = { $ne: 'D' };

        await this.getTransactionsV2(query).then((transactions) => {
          this.hideMessage();
          this.transactions = transactions;
        });
      } else if (this.posType === 'pedidos-web') {
        let query;
        if (this.transactionStates.length > 0) {
          query = {
            state: { $in: this.transactionStates },
            madein: {
              $in: ['pedidos-web', 'mercadolibre', 'woocommerce', 'tiendanube'],
            },
            operationType: { $ne: 'D' },
            'type.transactionMovement': this.transactionMovement,
          };
        } else {
          query = {
            $or: [
              {
                $and: [
                  {
                    $or: [{ state: TransactionState.Closed }, { state: TransactionState.Outstanding }],
                  },
                  { balance: { $gt: 0 } },
                ],
              },
              { state: TransactionState.PaymentConfirmed },
              { state: TransactionState.Delivered },
              { state: TransactionState.Sent },
              { state: TransactionState.Open },
              { state: TransactionState.Canceled },
            ],
            madein: {
              $in: ['pedidos-web', 'mercadolibre', 'woocommerce', 'tiendanube'],
            },
            operationType: { $ne: 'D' },
            'type.transactionMovement': this.transactionMovement,
          };
        }
        await this.getTransactionsV2(query).then((transactions) => {
          this.hideMessage();
          this.transactions = transactions;
        });
      } else if (this.posType === 'carritos-abandonados') {
        let query = {
          state: TransactionState.Open,
          madein: 'pedidos-web',
          totalPrice: { $gt: 0 },
          operationType: { $ne: 'D' },
          'type.transactionMovement': this.transactionMovement,
        };
        await this.getTransactionsV2(query).then((transactions) => {
          this.hideMessage();
          this.transactions = transactions;
        });
      } else if (this.posType === 'mostrador') {
        let match;

        if (this.user.branch && this.user.branch._id) {
          match = {
            level: { $lt: this.user.level },
            $or: [{ branch: { $exists: false } }, { branch: null }, { branch: { $oid: this.user.branch._id } }],
            transactionMovement: this.transactionMovement,
            allowAPP: false,
          };
        } else {
          match = {
            level: { $lt: this.user.level },
            transactionMovement: this.transactionMovement,
            allowAPP: false,
          };
        }

        await this.getTransactionTypes(match).then((transactionTypes) => {
          if (transactionTypes) {
            this.transactionTypes = transactionTypes;
          }
        });

        let query = {
          state: { $in: [TransactionState.Open, TransactionState.Pending] },
          madein: this.posType,
          'type.transactionMovement': this.transactionMovement,
        };

        const originBranchId = this.getOriginBranchId();
        if (originBranchId) {
          query['branchOrigin'] = { $oid: originBranchId };
        }

        query['type.level'] = { $lt: this.user.level };
        query['operationType'] = { $ne: 'D' };

        if (this.user?.permission?.filterTransaction) {
          query['creationUser'] = { $oid: this.user._id };
        }

        await this.getTransactionsV2(query).then((transactions) => {
          this.hideMessage();
          this.transactions = transactions;
        });
      } else if (this.posType === 'cuentas-corrientes') {
        let match;

        if (this.user.branch && this.user.branch._id) {
          match = {
            level: { $lt: this.user.level },
            $or: [{ branch: { $exists: false } }, { branch: null }, { branch: { $oid: this.user.branch._id } }],
            transactionMovement: this.transactionMovement,
            allowAPP: false,
          };
        } else {
          match = {
            level: { $lt: this.user.level },
            transactionMovement: this.transactionMovement,
            allowAPP: false,
          };
        }

        await this.getTransactionTypes(match).then((transactionTypes) => {
          if (transactionTypes) {
            this.transactionTypes = transactionTypes;
          }
        });
        this.eventRefreshCurrentAccount.emit();
      }
    }
  }

  public async initTransactionByType(op: string, openPending: boolean = false) {
    let match = JSON.parse(`{"${op}": true}`);

    await this.getTransactionTypes(match).then(async (transactionTypes) => {
      if (transactionTypes && transactionTypes.length > 0) {
        if (openPending) {
          const originBranchId = this.getOriginBranchId();
          const match: Record<string, unknown> = {
            operationType: { $ne: 'D' },
            state: { $nin: [TransactionState.Closed, TransactionState.Canceled] },
            madein: this.posType,
            'type._id': { $oid: transactionTypes[0]._id },
            $or: [{ table: { $exists: false } }, { table: null }],
          };
          if (originBranchId) {
            match.branch = { $oid: originBranchId };
          }

          const project = {
            _id: 1,
            operationType: 1,
            state: 1,
            madein: 1,
            branch: 1,
            table: 1,
            number: 1,
            origin: 1,
            letter: 1,
            orderNumber: 1,
            endDate: 1,
            CAE: 1,
            SATStamp: 1,
            stringSAT: 1,
            CFDStamp: 1,
            'type._id': 1,
            'type.orderNumber': 1,
            'company._id': 1,
            'depositOrigin._id': 1,
            'depositDestination._id': 1,
            'branchOrigin._id': 1,
            'branchDestination._id': 1,
          };

          await this.getTransactions(project, match, 1).then((transactions) => {
            if (transactions && transactions.length > 0) {
              this.transaction = transactions[0];
              this.tableSelected = this.transaction.table;
              this.nextStepTransaction();
            } else {
              this.addTransaction(transactionTypes[0]);
            }
          });
        } else {
          this.addTransaction(transactionTypes[0]);
        }
      } else {
        this.showMessage('Es necesario configurar el tipo de transacción.', 'info', true);
      }
    });
  }

  async addTransaction(type: TransactionType) {
    this.transaction = new Transaction();
    this.transaction.type = type;
    if (this.transaction.type.defectShipmentMethod) {
      this.transaction.shipmentMethod = this.transaction.type.defectShipmentMethod as any;
    }
    this.transaction.table = this.tableSelected;

    if (this.transaction.type.fixedLetter && this.transaction.type.fixedLetter !== '') {
      this.transaction.letter = this.transaction.type.fixedLetter.toUpperCase();
    }

    if (this.posType === 'cuentas-corrientes' && this.transaction.type.currentAccount === CurrentAccount.Charge) {
      if (this.transactionMovement === TransactionMovement.Sale) {
        this.totalPrice *= -1;
      }

      if (this.totalPrice < 0) {
        this.totalPrice = 0;
      }

      this.transaction.totalPrice = this.totalPrice;
    }

    if (type.cashOpening || type.cashClosing) {
      this.openModal('cash-box');
    } else if (type.movement === Movements.Transfer && type.transactionMovement === TransactionMovement.Money) {
      this.openModal('cash-transfer');
    } else if (this.transaction.type.cashBoxImpact) {
      let match: {
        state: CashBoxState;
        creationUser?: { $oid: string };
        type?: { $oid: string } | null;
        operationType: { $ne: string };
      } = {
        state: CashBoxState.Open,
        operationType: { $ne: 'D' },
      };

      if (this.config.cashBox.perUser) {
        match.creationUser = { $oid: this.identity._id };
      } else if (this.identity.cashBoxType) {
        match.type = { $oid: this.identity.cashBoxType._id };
      } else {
        match.type = null;
      }

      await this.getCashBoxes(match).then(async (cashBoxes) => {
        if (cashBoxes && cashBoxes.length > 0) {
          this.transaction.cashBox = cashBoxes[0];
          this.nextStepTransaction();
        } else {
          let match = {
            cashOpening: true,
          };
          await this.getTransactionTypes(match).then((transactionTypes) => {
            if (transactionTypes && transactionTypes.length > 0) {
              this.transaction.type = transactionTypes[0];
              this.openModal('cash-box');
            } else {
              this.showMessage(
                'Debe configurar un tipo de transacción para realizar la apertura de caja.',
                'info',
                true
              );
            }
          });
        }
      });
    } else {
      this.nextStepTransaction();
    }
  }

  public getCashBoxes(match?: {}): Promise<CashBox[]> {
    return new Promise<CashBox[]>((resolve, reject) => {
      this._cashBoxService
        .getAll({
          project: { _id: 1, creationUser: 1, state: 1, type: 1, operationType: 1 },
          match,
          sort: { number: -1 },
          limit: 1,
        })
        .subscribe(
          (result) => {
            if (!result.result) {
              resolve(null);
            } else {
              resolve(result.result);
            }
          },
          (error) => {
            this.showMessage(error._body, 'danger', false);
            resolve(null);
          }
        );
    });
  }

  async assignBranch(): Promise<boolean> {
    return new Promise<boolean>(async (resolve, reject) => {
      if (!this.transaction.branchDestination || !this.transaction.branchOrigin) {
        // CONSULTAMOS SI TIENE PUNTO DE VENTA ASIGNADO AL USUARIO
        if (this.identity.origin) {
          // PREDOMINIA PUNTO DE VENTA DEL TIPO DE TRANSACCION
          if (this.transaction.type.fixedOrigin && this.transaction.type.fixedOrigin !== 0) {
            this.transaction.origin = this.transaction.type.fixedOrigin;
          } else {
            if (this.transaction.type.transactionMovement !== TransactionMovement.Purchase) {
              this.transaction.origin = this.identity.origin.number;
            }
          }
          // ASIGNAMOS A LA TRANSACCIÓN LA SUCURSAL DEL PV DEL USUARIO
          const originBranch = this.getOriginBranchForTransaction();
          if (originBranch) {
            this.transaction.branchOrigin = originBranch;
            this.transaction.branchDestination = originBranch;
          }
          await this.setTransactionBranch(this.transaction.branchOrigin?._id);
          if (
            !this.transaction.type.fixedOrigin ||
            (this.transaction.type.fixedOrigin === 0 && this.transaction.origin === 0)
          ) {
            let originAssigned = await this.assignOrigin();
            resolve(originAssigned);
          } else {
            resolve(true);
          }
          let depositAssigned = await this.assignDeposit();
          if (depositAssigned) {
            if (
              !this.transaction.type.fixedOrigin ||
              (this.transaction.type.fixedOrigin === 0 && this.transaction.origin === 0)
            ) {
              let originAssigned = await this.assignOrigin();
              resolve(originAssigned);
            } else {
              resolve(depositAssigned);
            }
          } else {
            resolve(depositAssigned);
          }
        } else {
          // SI NO TIENE ASIGNADO PV
          if (this.transaction.type.fixedOrigin && this.transaction.type.fixedOrigin !== 0) {
            this.transaction.origin = this.transaction.type.fixedOrigin;
          }

          // CONSULTAMOS LAS SUCURSALES
          if (!this.transaction.branchDestination || !this.transaction.branchOrigin) {
            await this.getBranches({ operationType: { $ne: 'D' } }).then(async (branches) => {
              if (branches && branches.length > 0) {
                if (branches.length > 1) {
                  // SOLICITAR SUCURSAL
                  this.openModal('select-branch');
                } else {
                  // ASIGNAR ÚNICA SUCURSAL
                  let defaultBranch = branches[0];
                  this.transaction.branchOrigin = defaultBranch;
                  this.transaction.branchDestination = defaultBranch;
                  await this.setTransactionBranch(defaultBranch._id);
                  if (
                    !this.transaction.type.fixedOrigin ||
                    (this.transaction.type.fixedOrigin === 0 && this.transaction.origin === 0)
                  ) {
                    let originAssigned = await this.assignOrigin();
                    resolve(originAssigned);
                  } else {
                    resolve(true);
                  }
                  let depositAssigned = await this.assignDeposit();
                  if (depositAssigned) {
                    if (
                      !this.transaction.type.fixedOrigin ||
                      (this.transaction.type.fixedOrigin === 0 && this.transaction.origin === 0)
                    ) {
                      let originAssigned = await this.assignOrigin();
                      resolve(originAssigned);
                    } else {
                      resolve(depositAssigned);
                    }
                  } else {
                    resolve(depositAssigned);
                  }
                }
              } else {
                this.showMessage('Debe crear un sucursal para poder poder crear una transacción', 'info', true);
                resolve(false);
              }
            });
          }
        }
      } else if (!this.transaction.depositDestination || !this.transaction.depositOrigin) {
        let depositAssigned = await this.assignDeposit();
        if (depositAssigned) {
          if (
            !this.transaction.type.fixedOrigin ||
            (this.transaction.type.fixedOrigin === 0 && this.transaction.origin === 0)
          ) {
            let originAssigned = await this.assignOrigin();
            resolve(originAssigned);
          } else {
            resolve(depositAssigned);
          }
        } else {
          resolve(depositAssigned);
        }
      } else if (
        !this.transaction.type.fixedOrigin ||
        (this.transaction.type.fixedOrigin === 0 && this.transaction.origin === 0)
      ) {
        let originAssigned = await this.assignOrigin();
        resolve(originAssigned);
      } else {
        resolve(true);
      }
    });
  }

  async assignDeposit(): Promise<boolean> {
    return new Promise<boolean>(async (resolve, reject) => {
      if (!this.transaction.depositDestination || !this.transaction.depositOrigin) {
        await this.getDeposits({
          branch: { $oid: this.transaction.branchOrigin._id },
          operationType: { $ne: 'D' },
        }).then((deposits) => {
          if (deposits && deposits.length > 0) {
            if (deposits.length === 1) {
              this.transaction.depositOrigin = deposits[0];
              this.transaction.depositDestination = deposits[0];
              resolve(true);
            } else {
              let depositDefault: Deposit;
              deposits.forEach((element) => {
                if (element && element.default) {
                  depositDefault = element;
                }
              });
              if (depositDefault) {
                this.transaction.depositOrigin = depositDefault;
                this.transaction.depositDestination = depositDefault;
                resolve(true);
              } else {
                this.showMessage(
                  'Debe asignar un depósito principal para la sucursal ' + this.transaction.branchDestination.name,
                  'info',
                  true
                );
                resolve(false);
              }
            }
          } else {
            this.showMessage(
              'Debe crear un depósito para la sucursal ' + this.transaction.branchDestination.name,
              'info',
              true
            );
            resolve(false);
          }
        });
      } else {
        resolve(true);
      }
    });
  }

  async assignOrigin(): Promise<boolean> {
    return new Promise<boolean>(async (resolve, reject) => {
      if (this.transaction.origin === 0) {
        // ASIGNAMOS EL ÚNICO DEPOSITO DE LA LA SUCURSAL
        await this.getOrigins({
          branch: { $oid: this.transaction.branchDestination._id },
          operationType: { $ne: 'D' },
        }).then((origins) => {
          if (origins && origins.length > 0) {
            if (origins.length > 1) {
              this.openModal('select-origin');
            } else {
              this.transaction.origin = origins[0].number;
              resolve(true);
            }
          } else {
            this.showMessage(
              'Debe crear un punto de venta defecto para la sucursal ' + this.transaction.branchDestination.name,
              'info',
              true
            );
            resolve(false);
          }
        });
      } else {
        resolve(true);
      }
    });
  }

  async nextStepTransaction() {
    try {
      if (this.transaction && (!this.transaction._id || this.transaction._id === '')) {
        let result;
        if (
          this.transaction.type.transactionMovement === TransactionMovement.Stock &&
          this.transaction.type.stockMovement === StockMovement.Transfer &&
          (!this.transaction.depositDestination || !this.transaction.depositOrigin)
        ) {
          this.openModal('transfer');
        } else {
          result = await this.assignBranch();
        }
        if (result) {
          this.transaction.currency = Config.currency;
          this.transaction.quotation = 1;
          this.transaction = await this.saveTransaction();
          if (this.posType === 'resto' && this.tableSelected) {
            this.tableSelected.lastTransaction = this.transaction;
            this.tableSelected.state = TableState.Busy;
            this.tableSelected = await this.updateTable();
          }
        }
      }

      if (this.transaction && this.transaction._id && this.transaction._id !== '') {
        if (this.company && this.posType === 'cuentas-corrientes') {
          this.transaction.company = this.company;
        }

        this.transaction = await this.updateTransaction(this.transaction);

        if (
          !this.transaction.branchDestination ||
          !this.transaction.branchOrigin ||
          !this.transaction.depositDestination ||
          !this.transaction.depositOrigin
        ) {
          let branchAssigned = await this.assignBranch();
          if (branchAssigned) {
            this.nextStepTransaction();
          }
        } else if (
          !this.transaction.employeeClosing &&
          this.transaction.type.requestEmployee &&
          this.transaction.type.requestArticles &&
          (this.posType === 'mostrador' || (this.posType === 'resto' && this.transaction.table))
        ) {
          const employee = this.user?.employee._id ? this.user?.employee : false;
          if (employee) {
            this.transaction.employeeOpening = employee;
            this.transaction.employeeClosing = employee;
            if (this.posType === 'resto' && this.tableSelected) {
              this.tableSelected.employee = employee;
              const table = await this.updateTable();
              if (table) {
                this.tableSelected = table;
                await this.nextStepTransaction();
              }
            } else {
              await this.nextStepTransaction();
            }
          } else {
            this.openModal('select-employee');
          }
        } else if (
          !this.transaction.company &&
          (this.transaction.type.requestCompany ||
            (this.transaction.type.requestArticles && this.posType === 'cuentas-corrientes')) &&
          !this.transaction.type.company
        ) {
          if (!this.company) {
            if (this.transaction.type.company) {
              this.transaction.company = this.transaction.type.company;
              this.nextStepTransaction();
            } else {
              this.openModal('company');
            }
          } else {
            this.transaction.company = this.company;
            this.nextStepTransaction();
          }
        } else if (this.transaction.type.automaticNumbering && this.transaction.type.requestArticles) {
          if (this.transaction.type.view === View.Formal) {
            this._router.navigateByUrl('/transaction/view/formal/' + this.transaction._id);
          } else {
            let route = '/pos/' + this.posType + '/editar-transaccion';
            if (this.posType === 'cuentas-corrientes') {
              route = '/pos/mostrador/editar-transaccion';
            }

            let queryParams = {
              transactionId: this.transaction._id,
              returnURL: this.removeParam(this._router.url, 'automaticCreation'),
            };

            if (this.transaction.type.automaticCreation && this.posType !== 'resto') {
              queryParams['automaticCreation'] = this.transaction.type._id;
            }

            this._router.navigate([route], {
              queryParams,
            });
          }
        } else {
          if (this.transaction.type.view === View.Formal) {
            this._router.navigateByUrl('/transaction/view/formal/' + this.transaction._id);
          } else {
            this.openModal('transaction');
          }
        }
      }
    } catch (error) {
      this._toastService.showToast(error);
    }
  }

  public async cancelTransaction(transaction: Transaction) {
    this.transaction = await this.getTransaction(transaction._id);
    if (this.transaction) {
      this.openModal('cancel-transaction');
    }
  }

  public async viewTransaction(transaction: Transaction) {
    this.transaction = await this.getTransaction(transaction._id);
    if (this.transaction) {
      this.openModal('view-transaction');
    }
  }

  public async chargeTransaction(transaction: Transaction, state: TransactionState = TransactionState.Closed) {
    this.transaction = await this.getTransaction(transaction._id);
    if (this.transaction) {
      this.openModal('charge', state);
    }
  }

  public async changeCompany(transaction: Transaction) {
    this.transaction = await this.getTransaction(transaction._id);
    if (this.transaction) {
      this.openModal('edit');
    }
  }

  public async printTransaction(transaction: Transaction) {
    this.transaction = await this.getTransaction(transaction._id);
    if (this.transaction) {
      this.openModal('print');
    }
  }

  public async openTransaction(transaction: Transaction) {
    this.transaction = await this.getTransaction(transaction._id);
    if (this.transaction) {
      this.nextStepTransaction();
    }
  }

  public getTransaction(transactionId: string): Promise<Transaction> {
    return new Promise<Transaction>((resolve, reject) => {
      this._transactionService.getTransaction(transactionId).subscribe(
        async (result) => {
          if (!result.transaction) {
            this.showMessage(result.message, 'danger', false);
            resolve(null);
          } else {
            resolve(result.transaction);
          }
        },
        (error) => {
          this.showMessage(error._body, 'danger', false);
          resolve(null);
        }
      );
    });
  }

  async openModal(op: string, state: TransactionState = TransactionState.Closed) {
    let modalRef;

    switch (op) {
      case 'company':
        modalRef = this._modalService.open(SelectCompanyComponent, {
          size: 'lg',
          backdrop: 'static',
        });
        modalRef.componentInstance.type = this.transaction.type.requestCompany;
        modalRef.result.then(
          async (result) => {
            if (result.company) {
              this.transaction.company = result.company;
              this.nextStepTransaction();
            } else {
              this.refresh();
            }
          },
          (reason) => {
            this.refresh();
          }
        );
        break;
      case 'transaction':
        modalRef = this._modalService.open(AddTransactionComponent, {
          size: 'lg',
          backdrop: 'static',
        });
        modalRef.componentInstance.transactionId = this.transaction._id;
        modalRef.result.then(
          async (result) => {
            if (result) {
              this.transaction = result.transaction;
              this.movementsOfCashes = result.movementsOfCashes;
              if (result.cancellationsChanged) {
                this.movementsOfCancellations = result.movementsOfCancellations ?? [];
                this.cancellationsChanged = true;
              }
              if (this.transaction) {
                if (this.transaction.type && this.transaction.type.requestArticles) {
                  if (this.transaction.type.view === View.Formal) {
                    this._router.navigateByUrl('/transaction/view/formal/' + this.transaction._id);
                  } else {
                    let route = '/pos/mostrador/editar-transaccion';
                    this._router.navigate([route], {
                      queryParams: {
                        transactionId: this.transaction._id,
                        returnURL: this._router.url,
                      },
                    });
                  }
                } else if (this.transaction.type.requestPaymentMethods) {
                  if (this.transaction.type.view === View.Formal) {
                    this._router.navigateByUrl('/transaction/view/formal/' + this.transaction._id);
                  } else {
                    this.openModal('charge');
                  }
                } else {
                  this.finishTransaction();
                }
              } else if (result === 'change-company' && !this.transaction.type.company) {
                this.openModal('company');
              } else {
                this.refresh();
              }
            }
          },
          (reason) => {
            this.refresh();
          }
        );
        break;
      case 'charge':
        if (await this.isValidCharge()) {
          modalRef = this._modalService.open(AddMovementOfCashComponent, {
            size: 'lg',
            backdrop: 'static',
          });
          modalRef.componentInstance.transaction = this.transaction;
          modalRef.result.then(
            async (result) => {
              if (result.movementsOfCashes) {
                this.transaction.commissionAmount = 0;
                for (let mov of result.movementsOfCashes) {
                  this.transaction.commissionAmount += mov.commissionAmount;
                }
                await this.updateTransaction(this.transaction).then(async (transaction) => {
                  if (transaction) {
                    this.transaction = transaction;
                    this.changeStateOfTransaction(this.transaction, state);
                  } else {
                    this.refresh();
                  }
                });
                if (
                  this.transaction.type.currentAccount === CurrentAccount.Charge &&
                  this.transaction.type.electronics
                ) {
                  this.validateArcaCharge();
                }
              } else {
                this.refresh();
              }
            },
            (reason) => {
              this.refresh();
            }
          );
        }
        break;
      case 'print':
        modalRef = this._modalService.open(FinishTransactionDialogComponent, {
          size: 'md',
          backdrop: 'static',
        });
        modalRef.componentInstance.transaction = this.transaction;

        modalRef.result.then(
          async (result) => {},
          async (reason) => {
            if (this.transaction.state === TransactionState.Packing) {
              // PONEMOS LA TRANSACCION EN ESTADO EN ENTREGADO
              await this.getTransaction(this.transaction._id).then(async (transaction) => {
                if (transaction) {
                  transaction.state = TransactionState.Delivered;
                  await this.updateTransaction(transaction);
                  this.refresh();
                }
              });
            }
          }
        );
        break;
      case 'printers':
        await this.getPrinters().then((printers) => {
          this.printers = printers;
        });
        if (!this.transaction.type.defectPrinter) {
          this.printerSelected = this.printers[0];
          this.openModal('print');
        } else if (this.countPrinters() > 1) {
          modalRef = this._modalService.open(this.contentPrinters, { size: 'lg', backdrop: 'static' }).result.then(
            (result) => {
              if (result !== 'cancel' && result !== '') {
                this.printerSelected = result;
                this.openModal('print');
              } else {
                if (
                  this.posType !== 'delivery' &&
                  this.transaction.state === TransactionState.Closed &&
                  this.transaction.type.automaticCreation
                ) {
                  this.transactionTypeId = this.transaction.type._id;
                  this.transaction = undefined;
                }
                this.refresh();
              }
            },
            (reason) => {
              if (
                this.posType !== 'delivery' &&
                this.transaction.state === TransactionState.Closed &&
                this.transaction.type.automaticCreation
              ) {
                this.transactionTypeId = this.transaction.type._id;
                this.transaction = undefined;
              }
              this.refresh();
            }
          );
        } else if (this.countPrinters() === 1) {
          this.printerSelected = this.printers[0];
          this.openModal('print');
        }
        break;
      case 'view-transaction':
        modalRef = this._modalService.open(ViewTransactionComponent, {
          size: 'lg',
          backdrop: 'static',
        });
        modalRef.componentInstance.transactionId = this.transaction._id;
        break;
      case 'cancel-transaction':
        modalRef = this._modalService.open(DeleteTransactionComponent, {
          size: 'lg',
          backdrop: 'static',
        });
        modalRef.componentInstance.transactionId = this.transaction._id;
        modalRef.result.then(
          (result) => {
            if (result === 'delete_close') {
              this.refresh();
            }
          },
          (reason) => {}
        );
        break;
      case 'open-turn':
        modalRef = this._modalService.open(SelectEmployeeComponent);
        modalRef.componentInstance.requireLogin = false;
        modalRef.componentInstance.typeEmployee = this.employeeTypeSelected;
        modalRef.componentInstance.op = 'open-turn';
        modalRef.result.then(
          (result) => {
            if (result.turn) {
              this.showMessage('El turno se ha abierto correctamente', 'success', true);
            }
          },
          (reason) => {}
        );
        break;
      case 'close-turn':
        modalRef = this._modalService.open(SelectEmployeeComponent);
        modalRef.componentInstance.requireLogin = false;
        modalRef.componentInstance.typeEmployee = this.employeeTypeSelected;
        modalRef.componentInstance.op = 'close-turn';
        modalRef.result.then(
          (result) => {
            if (result.turn) {
              this.showMessage('El turno se ha cerrado correctamente', 'success', true);
            }
          },
          (reason) => {}
        );
        break;
      case 'cash-box':
        modalRef = this._modalService.open(AddCashBoxComponent, {
          size: 'lg',
          backdrop: 'static',
          windowClass: 'cash-box-modal-pending',
          backdropClass: 'cash-box-modal-pending',
        });
        modalRef.componentInstance.transactionType = this.transaction.type;
        modalRef.result.then(
          (result) => {
            if (result && result.cashBox) {
            } else {
              this.hideMessage();
            }
          },
          (reason) => {
            this.hideMessage();
          }
        );
        break;

      case 'cash-transfer':
        modalRef = this._modalService.open(TransferCashBoxComponent, {
          size: 'lg',
          backdrop: 'static',
          windowClass: 'cash-box-modal-pending',
          backdropClass: 'cash-box-modal-pending',
        });
        modalRef.componentInstance.transactionType = this.transaction.type;
        modalRef.result.then(
          (result) => {
            if (result && (result.cashBoxOrigin || result.cashBoxDestination)) {
            } else {
              this.hideMessage();
            }
          },
          (reason) => {
            this.hideMessage();
          }
        );
        break;
      case 'select-branch':
        modalRef = this._modalService.open(SelectBranchComponent);
        modalRef.result.then(
          async (result) => {
            if (result && result.branch) {
              this.transaction.branchOrigin = result.branch;
              this.transaction.branchDestination = result.branch;
              await this.setTransactionBranch(result.branch._id);
              this.nextStepTransaction();
            } else {
              this.hideMessage();
            }
          },
          (reason) => {
            this.hideMessage();
          }
        );
        break;
      case 'select-origin':
        modalRef = this._modalService.open(SelectOriginComponent);
        modalRef.componentInstance.branchId = this.transaction.branchDestination._id;
        modalRef.result.then(
          (result) => {
            if (result && result.origin) {
              this.transaction.origin = result.origin.number;
              this.nextStepTransaction();
            } else {
              this.hideMessage();
            }
          },
          (reason) => {
            this.hideMessage();
          }
        );
        break;
      case 'select-employee':
        modalRef = this._modalService.open(SelectEmployeeComponent);
        modalRef.componentInstance.requireLogin = false;
        if (this.posType === 'resto' && this.tableSelected) {
          modalRef.componentInstance.op = 'open-table';
          modalRef.componentInstance.table = this.tableSelected;
        } else {
          modalRef.componentInstance.op = 'select-employee';
        }
        modalRef.componentInstance.typeEmployee = this.transaction.type.requestEmployee;
        modalRef.result.then(
          async (result) => {
            if (result.employee) {
              this.transaction.employeeOpening = result.employee;
              this.transaction.employeeClosing = result.employee;
              if (this.posType === 'delivery') {
                this.transaction.state = TransactionState.Sent;
                this.transaction = await this.updateTransaction(this.transaction);
                this.refresh();
              } else if (this.posType === 'resto' && this.tableSelected) {
                this.tableSelected.employee = result.employee;
                this.tableSelected.diners = result.diners;
                await this.updateTable().then((table) => {
                  if (table) {
                    this.tableSelected = table;
                    this.transaction.diners = this.tableSelected.diners;
                    this.nextStepTransaction();
                  }
                });
              } else {
                this.nextStepTransaction();
              }
            } else {
              this.refresh();
            }
          },
          (reason) => {
            this.refresh();
          }
        );
        break;
      case 'transfer':
        modalRef = this._modalService.open(SelectDepositComponent);
        modalRef.componentInstance.op = op;
        modalRef.result.then(
          async (result) => {
            if (result && result.origin && result.destination) {
              let depositOrigin = await this.getDeposits({
                _id: { $oid: result.origin },
                operationType: { $ne: 'D' },
              });
              if (!depositOrigin?.[0]?.branch) {
                this.showMessage('No se pudo cargar el depósito de origen.', 'danger', false);
                return;
              }
              this.transaction.depositOrigin = depositOrigin[0];
              let branchO = await this.getBranches({
                _id: { $oid: depositOrigin[0].branch },
                operationType: { $ne: 'D' },
              });
              if (!branchO?.[0]?._id) {
                this.showMessage('No se pudo cargar la sucursal de origen.', 'danger', false);
                return;
              }
              this.transaction.branchOrigin = branchO[0];
              await this.setTransactionBranch(branchO[0]._id);
              let depositDestination = await this.getDeposits({
                _id: { $oid: result.destination },
                operationType: { $ne: 'D' },
              });
              if (!depositDestination?.[0]?.branch) {
                this.showMessage('No se pudo cargar el depósito de destino.', 'danger', false);
                return;
              }
              let branchD = await this.getBranches({
                _id: { $oid: depositDestination[0].branch },
                operationType: { $ne: 'D' },
              });
              if (!branchD?.[0]?._id) {
                this.showMessage('No se pudo cargar la sucursal de destino.', 'danger', false);
                return;
              }
              this.transaction.branchDestination = branchD[0];
              this.transaction.depositDestination = depositDestination[0];
              this.nextStepTransaction();
            } else {
              this.hideMessage();
            }
          },
          (reason) => {
            this.hideMessage();
          }
        );
        break;
      case 'edit':
        modalRef = this._modalService.open(AddTransactionComponent, {
          size: 'lg',
          backdrop: 'static',
        });
        modalRef.componentInstance.transactionId = this.transaction._id;
        modalRef.result.then(
          async (result) => {
            if (result && result.transaction) {
              await this.updateTransaction(result.transaction);
              this.refresh();
            } else {
              this.refresh();
            }
          },
          (reason) => {
            this.refresh();
          }
        );
        break;
      case 'uploadFile':
        modalRef = this._modalService.open(ImportComponent, {
          size: 'lg',
          backdrop: 'static',
        });
        modalRef.componentInstance.model = 'purchase';
        modalRef.componentInstance.title = 'Importar ARCA';
        modalRef.result.then(
          (result) => {
            if (result === 'save_close') {
              this.refresh();
            }
          },
          (reason) => {}
        );

        break;
      default:
    }
  }

  validateArcaCharge() {
    if (
      this.transaction.type.transactionMovement === TransactionMovement.Sale ||
      this.transaction.type.currentAccount === CurrentAccount.Charge
    ) {
      if (!this.transaction.type.electronics && !this.transaction.CAE) {
        return;
      }
      if (this.transaction.type.fixedLetter !== this.transaction.letter) {
        this.assignTransactionNumber();
      }

      if (this.transaction.type.fixedOrigin && this.transaction.type.fixedOrigin !== 0) {
        this.transaction.origin = this.transaction.type.fixedOrigin;
      }

      if (this.config['country'] === 'AR') {
        this.validateElectronicTransactionAR();
      } else {
        this.showMessage('Facturación electrónica no esta habilitada para tu país.', 'info', true);
      }
    } else {
      return;
    }
  }

  async assignTransactionNumber() {
    try {
      this._transactionService
        .getNextNumber(
          this.transaction.type._id,
          this.transaction.origin,
          this.transaction.letter,
          this.transaction._id
        )
        .subscribe(
          async (result) => {
            if (result.status === 200 && result.result?.number != null) {
              this.transaction.number = result.result.number;
            } else {
              this.transaction.number = 1;
            }
            this.transaction = await this.updateTransaction(this.transaction);
            return;
          },
          (error) => {
            throw error;
          }
        );
    } catch (error) {
      this._toastService.showToast(error);
    }
  }

  public async validateElectronicTransactionAR() {
    this.showMessage('Validando comprobante con AFIP...', 'info', false);
    this.loading = true;
    this.transaction.type.defectEmailTemplate = null;

    this._transactionService.validateElectronicTransactionAR(this.transaction, null).subscribe(
      (result: ApiResponse) => {
        if (result.status === 200) {
          let transactionResponse: Transaction = result.result;
          this.transaction.CAE = transactionResponse.CAE;
          this.transaction.CAEExpirationDate = transactionResponse.CAEExpirationDate;
          this.transaction.number = transactionResponse.number;
          this.transaction.state = transactionResponse.state;

          if (this.transaction && this.transaction.type.printable) {
            this.refresh();
            if (this.transaction.type.defectPrinter) {
              this.printerSelected = this.printerSelected;
              this.openModal('print');
            } else {
              this.openModal('printers');
            }
          } else {
            this.refresh();
          }
        } else this._toastService.showToast(result);
      },
      (error) => {
        this.showMessage('Ha ocurrido un error en el servidor. Comuníquese con Soporte.', 'danger', false);
        this.loading = false;
      }
    );
  }

  public getMovementsOfCancellations(): Promise<MovementOfCancellation[]> {
    return new Promise<MovementOfCancellation[]>((resolve, reject) => {
      this._movementOfCancellationService
        .getAll({
          project: {
            _id: 1,
            transactionDestination: 1,
            'transactionOrigin._id': 1,
            'transactionOrigin.type.codes': 1,
            'transactionOrigin.letter': 1,
            'transactionOrigin.origin': 1,
            'transactionOrigin.number': 1,
          },
          match: { transactionDestination: { $oid: this.transaction._id } },
        })
        .subscribe(
          (result) => {
            if (result.status == 200) {
              resolve(result.result);
            } else {
              resolve(null);
            }
          },
          (error) => {
            this.showMessage(error._body, 'danger', false);
            resolve(null);
          }
        );
    });
  }

  public updateTable(): Promise<Table> {
    return new Promise<Table>((resolve, reject) => {
      this._tableService.update(this.tableSelected).subscribe(
        (result) => {
          if (result.result) {
            resolve(result.result);
          } else reject(result);
        },
        (error) => reject(error)
      );
    });
  }

  async isValidCharge(): Promise<boolean> {
    return new Promise<boolean>((resolve, reject) => {
      let isValid = true;

      if (
        isValid &&
        this.transaction.type.transactionMovement === TransactionMovement.Purchase &&
        !this.transaction.company
      ) {
        isValid = false;
        this.showMessage('Debe seleccionar un proveedor para la transacción.', 'info', true);
      }

      if (
        isValid &&
        this.transaction.type.electronics &&
        this.transaction.totalPrice >= 5000 &&
        !this.transaction.company &&
        Config.country === 'AR'
      ) {
        isValid = false;
        this.showMessage(
          'Debe indentificar al cliente para transacciones electrónicos con monto mayor a $5.000,00.',
          'info',
          true
        );
      }

      if (
        isValid &&
        this.transaction.type.electronics &&
        this.transaction.company &&
        (!this.transaction.company.identificationType ||
          !this.transaction.company.identificationValue ||
          this.transaction.company.identificationValue === '')
      ) {
        isValid = false;
        this.showMessage('El cliente ingresado no tiene número de identificación', 'info', true);
        this.loading = false;
      }

      if (
        isValid &&
        this.transaction.type.fixedOrigin &&
        this.transaction.type.fixedOrigin === 0 &&
        this.transaction.type.electronics &&
        Config.country === 'MX'
      ) {
        isValid = false;
        this.showMessage(
          'Debe configurar un punto de venta para transacciones electrónicos. Lo puede hacer en /Configuración/Tipos de Transacción.',
          'info',
          true
        );
        this.loading = false;
      }

      resolve(isValid);
    });
  }

  async finishTransaction(state: TransactionState = TransactionState.Closed) {
    try {
      if (this.movementsOfCashes && this.movementsOfCashes.length > 0) {
        for (let movementOfCash of this.movementsOfCashes) {
          if (movementOfCash.balanceCanceled > 0) {
            movementOfCash.cancelingTransaction = this.transaction;
            await this.updateMovementOfCash(movementOfCash);
          }
        }
      }

      if (this.cancellationsChanged) {
        await this.persistCancellations();
        this.cancellationsChanged = false;
      }

      let result: ApiResponse = await this._transactionService.updateBalance(this.transaction).toPromise();
      if (result.status !== 200) throw result;
      this.transaction.balance = result.result.balance;

      if (this.posType === 'resto' || this.posType === 'delivery') {
        this.transaction.endDate = moment().format('YYYY-MM-DDTHH:mm:ssZ');
        this.transaction.VATPeriod = moment().format('YYYYMM');
      } else {
        if (!this.transaction.endDate) {
          this.transaction.endDate = moment().format('YYYY-MM-DDTHH:mm:ssZ');
        }
        if (this.transaction.type.transactionMovement !== TransactionMovement.Purchase || !this.transaction.VATPeriod) {
          this.transaction.VATPeriod = moment(this.transaction.endDate, 'YYYY-MM-DDTHH:mm:ssZ').format('YYYYMM');
        }
      }
      this.transaction.expirationDate = this.transaction.endDate;
      this.transaction.state = state;
      let print: boolean = false;
      if (this.transaction.type.printable && this.transaction.printed === 0) {
        this.transaction.printed = 1;
        print = true;
      }
      this.transaction = await this.updateTransaction(this.transaction);
      if (print) {
        //a futuro integrar createAttatchment --->
        this.refresh();
        if (this.transaction.type.defectPrinter) {
          this.openModal('print');
        } else {
          this.openModal('printers');
        }
      } else {
        if (
          this.posType !== 'delivery' &&
          this.transaction.state === TransactionState.Closed &&
          this.transaction.type.automaticCreation
        ) {
          this.transactionTypeId = this.transaction.type._id;
          this.transaction = undefined;
        }
        this.refresh();
      }
    } catch (error) {
      this._toastService.showToast(error);
    }
  }

  padNumber(n, length): string {
    n = n.toString();
    while (n.length < length) n = '0' + n;

    return n;
  }

  private async persistCancellations(): Promise<void> {
    const destinationId = this.transaction?._id;
    if (!destinationId) return;

    const payload = (this.movementsOfCancellations ?? []).map((movement) => ({
      transactionOrigin: { _id: movement.transactionOrigin?._id || movement.transactionOrigin },
      transactionDestination: { _id: movement.transactionDestination?._id || destinationId },
      type: movement.type ? { _id: movement.type._id || movement.type } : undefined,
      balance: movement.balance,
    }));
    const saved = await this._movementOfCancellationService.updateByDestination(destinationId, payload).toPromise();
    if (saved?.status && saved.status !== 200) throw saved;
  }

  public updateMovementOfCash(movementOfCash: MovementOfCash): Promise<MovementOfCash> {
    return new Promise<MovementOfCash>((resolve, reject) => {
      this._movementOfCashService.update(movementOfCash).subscribe(
        async (result) => {
          if (result.status === 200) {
            resolve(result.result);
          } else reject(result);
        },
        (error) => reject(error)
      );
    });
  }

  public getTransactions(
    project: Record<string, unknown>,
    match: Record<string, unknown>,
    limit = 0
  ): Promise<Transaction[]> {
    return new Promise<Transaction[]>((resolve) => {
      this._transactionService.getAll({ project, match, sort: {}, group: {}, limit, skip: 0 }).subscribe(
        (result) => {
          resolve(Array.isArray(result?.result) ? result.result : []);
        },
        (error) => {
          this.showMessage(error._body, 'danger', false);
          resolve([]);
        }
      );
    });
  }

  public getTransactionsV2(match: {}): Promise<Transaction[]> {
    return new Promise<Transaction[]>((resolve, reject) => {
      this.loading = true;

      let project = {
        _id: 1,
        startDate: 1,
        endDate: 1,
        origin: 1,
        number: 1,
        orderNumber: 1,
        observation: 1,
        totalPrice: 1,
        balance: 1,
        state: 1,
        madein: 1,
        operationType: 1,
        taxes: 1,
        CAE: 1,
        creationUser: 1,
        tiendaNubeId: 1,
        'company.name': 1,
        'company.address': 1,
        'company.phones': 1,
        'type._id': 1,
        'type.allowEdit': 1,
        'type.name': 1,
        'type.level': 1,
        'type.transactionMovement': 1,
        'type.electronics': 1,
        'type.paymentMethods': 1,
        branchOrigin: 1,
        'deliveryAddress.name': 1,
        'deliveryAddress.number': 1,
        'deliveryAddress.floor': 1,
        'deliveryAddress.flat': 1,
        'deliveryAddress.city': 1,
        'deliveryAddress.state': 1,
        'deliveryAddress.observation': 1,
        'shipmentMethod.name': 1,
        paymentMethodEcommerce: 1,
      };

      if (this.transactionMovement === TransactionMovement.Stock) {
        project['type.stockMovement'] = 1;
        project['depositOrigin._id'] = 1;
        project['depositOrigin.name'] = 1;
        project['depositDestination._id'] = 1;
        project['depositDestination.name'] = 1;
      }

      if (this.transactionMovement !== TransactionMovement.Stock) {
        project['company._id'] = 1;
        project['company.name'] = 1;
      }

      if (this.transactionMovement === TransactionMovement.Sale) {
        project['employeeClosing._id'] = 1;
        project['employeeClosing.name'] = 1;
      }

      let sort: {} = { startDate: -1 };

      if (
        this.posType === 'pedidos-web' ||
        this.posType === 'mercadolibre' ||
        this.posType === 'woocommerce' ||
        this.posType === 'carritos-abandonados'
      ) {
        sort = { orderNumber: -1 };
        this.orderTerm = ['-orderNumber'];
      }

      if (
        this.user &&
        this.user.permission &&
        this.user.permission.transactionTypes &&
        this.user.permission.transactionTypes.length > 0
      ) {
        let transactionTypes = [];
        this.user.permission.transactionTypes.forEach((element) => {
          transactionTypes.push({ $oid: element });
        });
        match['type._id'] = { $in: transactionTypes };
      }

      this.subscription.add(
        this._transactionService
          .getAll({
            project,
            match,
            sort,
            group: {},
            limit: 0,
            skip: 0,
          })
          .subscribe(
            (result) => {
              this.loading = false;
              this.hideMessage();
              resolve(Array.isArray(result?.result) ? result.result : []);
            },
            (error) => {
              this.showMessage(error._body, 'danger', false);
              this.loading = false;
              resolve(new Array());
            }
          )
      );
    });
  }

  public updateBalance(): Promise<number> {
    return new Promise<number>((resolve, reject) => {
      this._transactionService.updateBalance(this.transaction).subscribe(
        async (result) => {
          if (!result.transaction) {
            if (result.message && result.message !== '') this.showMessage(result.message, 'info', true);
            resolve(null);
          } else {
            resolve(result.transaction.balance);
          }
        },
        (error) => {
          this.showMessage(error._body, 'danger', false);
          reject(null);
        }
      );
    });
  }

  public saveTransaction(): Promise<Transaction> {
    return new Promise<Transaction>((resolve, reject) => {
      this.posType === 'cuentas-corrientes'
        ? (this.transaction.madein = 'mostrador')
        : (this.transaction.madein = this.posType);
      this._transactionService.save(this.transaction).subscribe(
        (result: ApiResponse) => {
          if (result.status === 200) {
            resolve(result.result);
          } else {
            this._toastService.showToast(result);
            reject(result);
          }
        },
        (error) => {
          this._toastService.showToast(error);
          reject(error);
        }
      );
    });
  }

  public countPrinters(): number {
    let numberOfPrinters: number = 0;
    let printersAux = new Array();

    if (this.printers && this.printers.length > 0) {
      for (let printer of this.printers) {
        if (printer.printIn === PrinterPrintIn.Counter) {
          printersAux.push(printer);
          numberOfPrinters++;
        }
      }
    } else {
      numberOfPrinters = 0;
    }

    this.printers = printersAux;

    return numberOfPrinters;
  }

  public updateTransaction(transaction: Transaction): Promise<Transaction> {
    return new Promise<Transaction>((resolve, reject) => {
      this._transactionService.update(transaction).subscribe(
        (result: ApiResponse) => {
          if (result.status === 200) {
            resolve(result.result);
          } else {
            this._toastService.showToast(result);
            reject(result);
          }
        },
        (error) => {
          this._toastService.showToast(error);
          reject(error);
        }
      );
    });
  }

  async selectTable(table: Table) {
    this.loading = true;
    this.tableSelected = await this.getTable(table._id);
    if (!this.tableSelected) {
      return;
    }
    if (this.tableSelected.state !== TableState.Disabled && this.tableSelected.state !== TableState.Reserved) {
      if (this.tableSelected.state === TableState.Busy || this.tableSelected.state === TableState.Pending) {
        if (this.tableSelected.lastTransaction) {
          this.transaction = await this.getTransaction(this.tableSelected.lastTransaction._id);
          if (this.transaction) {
            this.transaction.state = TransactionState.Open;
            this.transaction = await this.updateTransaction(this.transaction);
            this.nextStepTransaction();
          } else {
            this.hideMessage();
            this.checkFreeTable();
          }
        } else {
          this.checkFreeTable();
        }
      } else {
        this.checkFreeTable();
      }
    } else {
      this.showMessage('La mesa seleccionada se encuentra ' + this.tableSelected.state, 'info', true);
    }
  }

  public checkFreeTable(): void {
    // Consultamos si existen transacciones abiertas por si perdio la relación.
    this.getTransactions(
      {
        _id: 1,
        table: 1,
        state: 1,
        operationType: 1,
      },
      {
        table: { $oid: this.tableSelected._id },
        state: TransactionState.Open,
        operationType: { $ne: 'D' },
      }
    ).then(async (transactions) => {
      if (transactions && transactions.length > 0) {
        this.tableSelected.state = TableState.Busy;
        this.tableSelected.lastTransaction = transactions[0];
      } else {
        this.tableSelected.state = TableState.Available;
      }
      await this.updateTable().then((table) => {
        if (table && table.state === TableState.Available) {
          this.initTransactionByType('defectOrders');
        } else {
          this.selectTable(table);
        }
      });
    });
  }

  public getTable(tableId: string) {
    return new Promise<Table>((resolve, reject) => {
      this._tableService.getTableObjById(tableId).subscribe(
        (result) => {
          if (!result.result || result.result.length === 0) {
            resolve(null);
          } else {
            resolve(result.result);
          }
        },
        (error) => {
          this.showMessage(error._body, 'danger', false);
          resolve(null);
        }
      );
    });
  }

  async changeStateOfTransaction(transaction: Transaction, state: TransactionState) {
    this.transaction = await this.getTransaction(transaction._id);
    let email: string;
    if (this.transaction && !this.transaction.tiendaNubeId) {
      let oldState = this.transaction.state;
      this.transaction.state = state;
      let newState = (this.transaction.state || '').toString();

      if (this.transaction.state === TransactionState.Closed) {
        this.finishTransaction();
      } else {
        let print: boolean = false;
        if (this.transaction.type.printable && this.transaction.printed === 0) {
          this.transaction.printed = 1;
          print = true;
        }
        if (
          this.transaction.state === TransactionState.Open ||
          this.transaction.state === TransactionState.Pending ||
          this.transaction.state === TransactionState.Outstanding ||
          this.transaction.state === TransactionState.PaymentDeclined ||
          this.transaction.state === TransactionState.Canceled
        ) {
          print = false;
        }
        await this.updateTransaction(this.transaction).then((transaction) => {
          if (transaction) {
            this.transaction = transaction;
            if (print) {
              this.refresh();
              if (this.transaction.type.defectPrinter) {
                this.printerSelected = this.printerSelected;
                this.openModal('print');
              } else {
                this.openModal('printers');
              }
            } else {
              if (
                this.posType !== 'delivery' &&
                this.transaction.state === TransactionState.Closed &&
                this.transaction.type.automaticCreation
              ) {
                this.transactionTypeId = this.transaction.type._id;
                this.transaction = undefined;
              }
              this.refresh();
            }
          }
        });
      }
    }
  }

  public orderBy(term: string, property?: string): void {
    if (this.orderTerm[0] === term) {
      this.orderTerm[0] = '-' + term;
    } else {
      this.orderTerm[0] = term;
    }
    this.propertyTerm = property;
  }

  public removeParam(sourceURL: string, key: string) {
    let rtn = sourceURL.split('?')[0],
      param,
      params_arr = [],
      queryString = sourceURL.indexOf('?') !== -1 ? sourceURL.split('?')[1] : '';

    if (queryString !== '') {
      params_arr = queryString.split('&');
      for (let i = params_arr.length - 1; i >= 0; i -= 1) {
        param = params_arr[i].split('=')[0];
        if (param === key) {
          params_arr.splice(i, 1);
        }
      }
      rtn = rtn + '?' + params_arr.join('&');
    }

    return rtn;
  }

  public ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }

  public showMessage(message: string, type: string, dismissible: boolean): void {
    this.alertMessage = message;
    this.alertConfig.type = type;
    this.alertConfig.dismissible = dismissible;
    this.loading = false;
  }

  public hideMessage(): void {
    this.alertMessage = '';
  }
}
