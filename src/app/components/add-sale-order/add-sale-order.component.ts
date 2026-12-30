import { Component, ElementRef, EventEmitter, HostListener, ViewChild, ViewEncapsulation } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { extractApiResult } from '@core/http';
import { NgbActiveModal, NgbAlertConfig, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { ImportComponent } from '@shared/components/import/import.component';

import { PaymentMethod, PrintType, User } from '@types';
import { MovementOfCash } from 'app/components/movement-of-cash/movement-of-cash';
import { CancellationTypeService } from 'app/core/services/cancellation-type.service';
import { ConfigService } from 'app/core/services/config.service';
import { MovementOfCancellationService } from 'app/core/services/movement-of-cancellation.service';
import { PriceListArticleService } from 'app/core/services/price-list-article.service';
import { PriceListService } from 'app/core/services/price-list.service';
import { StructureService } from 'app/core/services/structure.service';
import { TranslateMePipe } from 'app/shared/pipes/translate-me';
import * as moment from 'moment';
import 'moment/locale/es';

import {
  ArticleStock,
  CancellationType,
  Category,
  CompanyType,
  optionalAFIP,
  PriceList,
  Print,
  Printer,
  PrinterPrintIn,
  RelationType,
  StockMovement,
  Table,
  TableState,
  TaxBase,
  TaxClassification,
  TransactionMovement,
  TransactionType,
  Transport,
  UseOfCFDI,
} from '@types';
import { MovementOfCancellationComponent } from 'app/modules/transaction/components/movement-of-cancellation/movement-of-cancellation.component';
import { ArticleStockService } from '../../core/services/article-stock.service';
import { MovementOfArticleService } from '../../core/services/movement-of-article.service';
import { PrinterService } from '../../core/services/printer.service';
import { TableService } from '../../core/services/table.service';
import { TransactionService } from '../../core/services/transaction.service';
import { UserService } from '../../core/services/user.service';
import { ArticleComponent } from '../../modules/entities/article/crud/article.component';
import { SelectTransportComponent } from '../../modules/transaction/components/select-transport/select-transport.component';
import { SelectEmployeeComponent } from '../../shared/components/select-employee/select-employee.component';
import { DateFormatPipe } from '../../shared/pipes/date-format.pipe';
import { RoundNumberPipe } from '../../shared/pipes/round-number.pipe';
import { ApplyDiscountComponent } from '../apply-discount/apply-discount.component';
import { Article, ArticlePrintIn } from '../article/article';
import { ListArticlesPosComponent } from '../article/list-articles-pos/list-articles-pos.component';
import { CancellationTypeAutomaticComponent } from '../cancellation-type/cancellation-types-automatic/cancellation-types-automatic.component';
import { ListCategoriesPosComponent } from '../category/list-categories-pos/list-categories-pos.component';
import { AddMovementOfArticleComponent } from '../movement-of-article/add-movement-of-article/add-movement-of-article.component';
import { MovementOfArticle, MovementOfArticleStatus } from '../movement-of-article/movement-of-article';
import { MovementOfCancellation } from '../movement-of-cancellation/movement-of-cancellation';
import { AddMovementOfCashComponent } from '../movement-of-cash/add-movement-of-cash/add-movement-of-cash.component';
import { Taxes } from '../tax/taxes';
import { Transaction, TransactionState } from '../transaction/transaction';

import { PrintService } from '@core/services/print.service';
import { ApiResponse, Currency, EmailProps } from '@types';
import { AuthService } from 'app/core/services/auth.service';
import { SelectCompanyComponent } from 'app/modules/entities/company/select-company/select-company.component';
import { CancelledTransactionsComponent } from 'app/modules/transaction/components/canceled-transactions/canceled-transactions.component';
import { ChangeObservationComponent } from 'app/modules/transaction/components/change-observation/change-observation.component';
import { DeleteTransactionComponent } from 'app/modules/transaction/components/delete-transaction/delete-transaction.component';
import { FinishTransactionDialogComponent } from 'app/modules/transaction/components/finish-transaction-dialog/finish-transaction-dialog.component';
import { SelectPriceListComponent } from 'app/modules/transaction/components/select-price-list/select-price-list.component';
import { SelectShipmentMethodComponentNew } from 'app/modules/transaction/components/select-shipment-method/select-shipment-method';
import { SelectTableComponent } from 'app/modules/transaction/components/select-table/select-table.component';
import { ToastService } from 'app/shared/components/toast/toast.service';
import * as printJS from 'print-js';
import { Subject, takeUntil } from 'rxjs';
import { ApplyBusinessRuleComponent } from '../../modules/transaction/components/apply-business-rule/apply-business-rule.component';
import { ChangeDateComponent } from '../../modules/transaction/components/change-date/change-date.component';
import { Config } from './../../app.config';

@Component({
  selector: 'app-add-sale-order',
  templateUrl: './add-sale-order.component.html',
  styleUrls: ['./add-sale-order.component.scss'],
  providers: [NgbAlertConfig, DateFormatPipe, RoundNumberPipe, TranslateMePipe],
  encapsulation: ViewEncapsulation.None,
})
export class AddSaleOrderComponent {
  @ViewChild('contentPrinters', { static: true }) contentPrinters: ElementRef;
  @ViewChild('contentOptionalAFIP', { static: true }) contentChangeOptionalAFIP: ElementRef;
  @ViewChild('contentChangeQuotation', { static: true }) contentChangeQuotation: ElementRef;
  @ViewChild('containerMovementsOfArticles', { static: true }) containerMovementsOfArticles: ElementRef;
  @ViewChild('containerTaxes', { static: true }) containerTaxes: ElementRef;
  @ViewChild(ListArticlesPosComponent) listArticlesComponent: ListArticlesPosComponent;
  @ViewChild(ListCategoriesPosComponent) listCategoriesComponent: ListCategoriesPosComponent;
  optional: string = '';
  transaction: Transaction;
  transactionId: string;
  article: Article;
  transactionMovement: string;
  alertMessage: string = '';
  display = true;
  browseViewMode: 'grid' | 'list' = 'grid';
  discountApply = 0;
  movementsOfArticles: MovementOfArticle[];
  movementsOfCashes: MovementOfCash[];
  usesOfCFDI: UseOfCFDI[];
  relationTypes: RelationType[];
  printers: Printer[];
  currencies: Currency[];
  cancellationTypes: CancellationType[];
  private failedLinePictures = new WeakSet<MovementOfArticle>();
  showButtonCancelation: boolean;
  showButtonInformCancellation: boolean;
  printerSelected: Printer;
  printersAux: Printer[]; //Variable utilizada para guardar las impresoras de una operación determinada (Cocina, mostrador, Bar)
  posType: string;
  loading: boolean;
  isCharge: boolean;
  optionalAFIP: optionalAFIP;
  paymentAmount: number = 0.0;
  typeOfOperationToPrint: string;
  kitchenArticlesToPrint: MovementOfArticle[];
  kitchenArticlesPrinted: number = 0;
  barArticlesToPrint: MovementOfArticle[];
  barArticlesPrinted: number = 0;
  printSelected: Print;
  filterArticle: string = '';
  focusEvent = new EventEmitter<boolean>();
  roundNumber = new RoundNumberPipe();
  areMovementsOfArticlesEmpty: boolean = true;
  userCountry: string = 'AR';
  lastQuotation: number = 1;
  categorySelected: Category;
  totalTaxesAmount: number = 0;
  totalTaxesBase: number = 0;
  filtersTaxClassification: TaxClassification[];
  fastPayment: PaymentMethod;
  transports: Transport[];
  config: Config;
  database: string;
  lastMovementOfArticle: MovementOfArticle;
  isCancellationAutomatic: boolean = false;
  private destroy$ = new Subject<void>();
  private printChain: Promise<void> = Promise.resolve();
  private totalSyncGeneration = 0;
  private totalSyncChain: Promise<void> = Promise.resolve();

  priceList: PriceList;
  newPriceList: any;
  increasePrice = 0;
  lastIncreasePrice = 0;
  companyOld: boolean = false;
  quantity = 0;

  private manualPricesByArticleId: Record<string, Record<string, number>> = {};
  private manualPricesInflightByArticleId: Record<string, Promise<Record<string, number>>> = {};
  private explicitNoPriceList = false;

  movementsOfCancellations: MovementOfCancellation[] = new Array();
  email: EmailProps;
  m3: number = 0;
  weight: number = 0;
  width: number = 0;
  depth: number = 0;
  height: number = 0;
  user: User;

  get allowedChangeStates(): string[] {
    return this.user?.permission?.changeStates ?? [];
  }

  constructor(
    private _transactionService: TransactionService,
    private _movementOfArticleService: MovementOfArticleService,
    private _articleStockService: ArticleStockService,
    private _tableService: TableService,
    private _router: Router,
    private _route: ActivatedRoute,
    private _modalService: NgbModal,
    private _printerService: PrinterService,
    private _userService: UserService,
    private _movementOfCancellationService: MovementOfCancellationService,
    private _cancellationTypeService: CancellationTypeService,
    private _priceListService: PriceListService,
    private _priceListArticleService: PriceListArticleService,
    private _configService: ConfigService,
    private _structureService: StructureService,
    private _toastService: ToastService,
    public translatePipe: TranslateMePipe,
    public activeModal: NgbActiveModal,
    public alertConfig: NgbAlertConfig,
    public _authService: AuthService,
    public _printService: PrintService
  ) {
    this.initVariables();
    this.processParams();
    this.browseViewMode = (localStorage.getItem('posBrowseViewMode') as 'grid' | 'list') || 'grid';
  }

  private async getManualPricesMapForArticle(articleId: string): Promise<Record<string, number>> {
    if (!articleId) return {};
    if (this.manualPricesByArticleId[articleId]) return this.manualPricesByArticleId[articleId];
    if (this.manualPricesInflightByArticleId[articleId]) return this.manualPricesInflightByArticleId[articleId];

    this.manualPricesInflightByArticleId[articleId] = new Promise<Record<string, number>>((resolve) => {
      this._priceListArticleService.getByArticle(articleId).subscribe({
        next: (res: any) => {
          // Ojo: este service hace catchError(of(err)), así que errores llegan por "next".
          const itemsCandidate = (extractApiResult(res) as any[]) ?? [];

          if (!Array.isArray(itemsCandidate)) {
            delete this.manualPricesInflightByArticleId[articleId];
            resolve({});
            return;
          }

          const items = itemsCandidate;
          const byPriceListId: Record<string, number> = {};
          for (const it of items) {
            const plId =
              (typeof it.priceList === 'string' ? it.priceList : it.priceList?._id) ||
              it.priceListId ||
              it.price_list ||
              it.price_list_id;
            if (plId && it?.price != null && !isNaN(Number(it.price))) {
              byPriceListId[plId] = Number(it.price);
            }
          }

          // Cacheamos aunque venga vacío, pero solo si la forma de respuesta fue válida (array).
          this.manualPricesByArticleId[articleId] = byPriceListId;
          delete this.manualPricesInflightByArticleId[articleId];
          resolve(byPriceListId);
        },
        error: () => {
          delete this.manualPricesInflightByArticleId[articleId];
          resolve({});
        },
      });
    });

    return this.manualPricesInflightByArticleId[articleId];
  }

  private async getManualPriceForArticle(priceListId: string, articleId: string): Promise<number | null> {
    if (!priceListId || !articleId) return null;
    const map = await this.getManualPricesMapForArticle(articleId);
    const price = map?.[priceListId];
    return price != null && !isNaN(Number(price)) ? Number(price) : null;
  }

  initVariables(): void {
    this.transaction = new Transaction();
    this.transaction.type = {} as TransactionType;
    this.movementsOfArticles = new Array();
    this.printers = new Array();
    this.printersAux = new Array();
    this.barArticlesToPrint = new Array();
    this.kitchenArticlesToPrint = new Array();
    this.usesOfCFDI = new Array();
    this.relationTypes = new Array();
    this.currencies = new Array();
    this.cancellationTypes = new Array();
  }

  hasLineArticlePicture(movementOfArticle: MovementOfArticle): boolean {
    if (!movementOfArticle?.article || this.failedLinePictures.has(movementOfArticle)) {
      return false;
    }
    const picture = movementOfArticle.article.picture;
    if (picture === undefined || picture === null || picture === '') {
      return false;
    }
    return picture !== 'default.jpg' && !picture.includes('default.jpg');
  }

  onLineArticlePictureError(movementOfArticle: MovementOfArticle): void {
    if (movementOfArticle) {
      this.failedLinePictures.add(movementOfArticle);
    }
  }

  private processParams(): void {
    this._route.queryParams.subscribe((params) => {
      this.transactionId = params['transactionId'];
      if (!this.transactionId) {
        this.backFinal();
      }
    });
  }

  async ngOnInit() {
    this.database = localStorage.getItem('company');

    this._configService.getConfig.subscribe((config) => {
      this.config = config;
      this.userCountry = this.config['country'];
    });

    this._authService.getIdentity.subscribe((identity) => {
      if (identity) {
        this.user = identity;
      }
    });

    let pathLocation: string[] = this._router.url.split('/');
    this.posType = pathLocation[2];

    this.initComponent();
  }

  async initComponent() {
    try {
      this.loading = true;

      const user = await this.getUser();
      if (user) {
        this.user = user;
      }

      if (this.transactionId) {
        this.transaction = await this.getTransaction();

        if (this.transaction.type.optionalAFIP && !this.transaction.optionalAFIP) {
          this.transaction.optionalAFIP = this.transaction.type.optionalAFIP;
        }

        if (!this.transaction.company && this.transaction.type.company) {
          this.transaction.company = this.transaction.type.company;
        }

        if (this.transaction && this.transaction.company && this.transaction.company.transport) {
          this.transaction.transport = this.transaction.company.transport;
        }
        if (
          this.transaction.state === TransactionState.Closed ||
          this.transaction.state === TransactionState.Canceled ||
          this.transaction.CAE
        ) {
          if (this.posType === 'resto' && this.transaction.table) {
            this.transaction.table.employee = null;
            this.transaction.table.state = TableState.Available;
            this.transaction.table = await this.updateTable(this.transaction.table);
          }
          this.backFinal();
        } else {
          this.transactionMovement = '' + this.transaction.type.transactionMovement || '';
          this.filtersTaxClassification = [TaxClassification.Withholding, TaxClassification.Perception];
          this.lastQuotation = this.transaction.quotation;

          // Cargar categorías después de tener el TransactionMovement
          if (this.listCategoriesComponent) {
            this.listCategoriesComponent.loadCategories();
          }

          if (this.userCountry === 'MX' && this.transaction.type.defectUseOfCFDI && !this.transaction.useOfCFDI) {
            this.transaction.useOfCFDI = this.transaction.type.defectUseOfCFDI;
          }

          this.cancellationTypes = await this.getCancellationTypes();
          if (this.cancellationTypes) {
            this.cancellationTypes = this.cancellationTypes;
            this.showButtonInformCancellation = true;
            this.showButtonCancelation = true;
          } else {
            this.showButtonCancelation = false;
          }

          this.movementsOfCancellations = await this.getMovementsOfCancellations();
          if (this.movementsOfCancellations && this.movementsOfCancellations.length > 0) {
            this.showButtonCancelation = false;
          } else {
            this.showButtonCancelation = true;
          }

          this.getMovementsOfTransaction();
        }
      }

      this.loading = false;
    } catch (error) {
      this._toastService.showToast(error);
    }
  }

  ngAfterViewInit() {
    setTimeout(() => {
      if (!/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)) {
        this.focusEvent.emit(true);
      }
      // Verificar si ya tenemos TransactionMovement y cargar categorías si es necesario
      if (this.transactionMovement && this.listCategoriesComponent) {
        this.listCategoriesComponent.loadCategories();
      }
      // Vista inicial: en modo lista mostramos artículos directo
      if (this.browseViewMode === 'list') {
        this.showArticles();
        this.listArticlesComponent?.filterItem(null, this.categorySelected);
      }
    }, 1000);
  }

  toggleBrowseViewMode(): void {
    this.browseViewMode = this.browseViewMode === 'grid' ? 'list' : 'grid';
    localStorage.setItem('posBrowseViewMode', this.browseViewMode);

    if (this.browseViewMode === 'list') {
      this.showArticles();
      this.listArticlesComponent?.filterItem(null, this.categorySelected);
    } else {
      // Volvemos al flujo tradicional (rubros)
      this.showCategories();
    }
  }

  getPriceList(id: string): Promise<PriceList> {
    return new Promise<PriceList>((resolve) => {
      this._priceListService.getById(id).subscribe({
        next: (response: ApiResponse) => {
          if (response.status === 200) {
            resolve(response.result);
          } else {
            resolve(null);
          }
        },
        error: (error) => {
          this._toastService.showToast(error);
          resolve(null);
        },
      });
    });
  }

  getCancellationTypes(): Promise<CancellationType[]> {
    return new Promise<CancellationType[]>((resolve) => {
      this._cancellationTypeService
        .getAll({
          project: {
            _id: 1,
            'destination._id': 1,
            'destination.name': 1,
            'origin._id': 1,
            'origin.name': 1,
            operationType: 1,
          },
          match: {
            'destination._id': { $oid: this.transaction.type._id },
            operationType: { $ne: 'D' },
          },
          sort: { order: 1 },
          group: {},
          limit: 0,
          skip: 0,
        })
        .subscribe(
          (result) => {
            if (result?.status === 200 && Array.isArray(result.result) && result.result.length > 0) {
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

  getMovementsOfCancellations(): Promise<MovementOfCancellation[]> {
    return new Promise<MovementOfCancellation[]>((resolve) => {
      this._movementOfCancellationService
        .getAll({
          project: {
            _id: 1,
            transactionDestination: 1,
            'transactionOrigin._id': 1,
            'transactionOrigin.type.codes': 1,
            'transactionOrigin.type.electronics': 1,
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

  async changeUseOfCFDI(useOfCFDI) {
    this.transaction.useOfCFDI = useOfCFDI;
    this.transaction = await this.updateTransaction();
  }

  getTransaction(): Promise<Transaction> {
    return new Promise<Transaction>((resolve, reject) => {
      this._transactionService.getTransaction(this.transactionId).subscribe(
        async (result) => {
          if (result.transaction) {
            resolve(result.transaction);
          } else reject(result);
        },
        (error) => reject(error)
      );
    });
  }

  updateTransaction(): Promise<Transaction> {
    return new Promise<Transaction>((resolve, reject) => {
      this.transaction.exempt = this.roundNumber.transform(this.transaction.exempt);
      this.transaction.discountAmount = this.roundNumber.transform(this.transaction.discountAmount, 6);
      this.transaction.totalPrice = this.roundNumber.transform(this.transaction.totalPrice);
      this._transactionService.update(this.transaction).subscribe(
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

  async changeCurrency(currency: Currency) {
    this.transaction.currency = currency;
    if (this.config['currency'] && this.transaction.currency._id !== this.config['currency']._id) {
      for (let currency of this.currencies) {
        if (currency._id !== this.config['currency']._id) {
          this.transaction.quotation = currency.quotation;
        }
      }
    } else {
      if (!this.transaction.quotation) {
        this.transaction.quotation = currency.quotation;
      }
    }
    await this.updateTransaction().then(async (transaction) => {
      if (transaction) {
        this.transaction = transaction;
        this.lastQuotation = this.transaction.quotation;
      } else {
        this.hideMessage();
        this.getMovementsOfTransaction();
      }
    });
  }

  updateTable(table): Promise<Table> {
    return new Promise<Table>((resolve, reject) => {
      this.loading = true;

      this._tableService.update(table).subscribe(
        (result) => {
          this.loading = false;
          if (!result.result) {
            resolve(null);
          } else {
            resolve(result.result);
          }
        },
        (error) => {
          this.loading = false;
          this.showMessage(error._body, 'danger', false);
          reject(null);
        }
      );
    });
  }

  getMovementsOfTransaction(): void {
    this.hideMessage();

    this.loading = true;

    this._movementOfArticleService.getMovementsOfArticlesByTransaction(this.transaction._id).subscribe(
      (result) => {
        if (!result.result) {
          this.areMovementsOfArticlesEmpty = true;
          this.movementsOfArticles = new Array();
          this.lastMovementOfArticle = null;
          this.updatePrices();
          this.updateQuantity();
        } else {
          this.areMovementsOfArticlesEmpty = false;
          this.movementsOfArticles = result.result;
          this.lastMovementOfArticle = this.movementsOfArticles[this.movementsOfArticles.length - 1];
          this.containerMovementsOfArticles.nativeElement.scrollTop =
            this.containerMovementsOfArticles.nativeElement.scrollHeight;
          this.updateQuantity();
          if (this.discountApply > 0) {
            // esto es solo para borlaschic e insumosmaxs
            this.updatePrices(this.discountApply);
          } else {
            this.updatePrices();
          }
        }
        this.loading = false;
      },
      (error) => {
        this.showMessage(error._body, 'danger', false);
        this.loading = false;
      }
    );
  }

  updateQuantity(): void {
    this.quantity = 0;
    this.m3 = 0;
    this.height = 0;
    this.weight = 0;
    this.depth = 0;
    this.width = 0;
    if (this.movementsOfArticles && this.movementsOfArticles.length > 0) {
      for (let movementOfArticle of this.movementsOfArticles) {
        if (!movementOfArticle.movementParent) {
          this.quantity += movementOfArticle.amount;
          this.m3 += (movementOfArticle.article?.m3 ?? 0) * movementOfArticle.amount;
          this.height += (movementOfArticle.article?.height ?? 0) * movementOfArticle.amount;
          this.weight += (movementOfArticle.article?.weight ?? 0) * movementOfArticle.amount;
          this.depth += (movementOfArticle.article?.depth ?? 0) * movementOfArticle.amount;
          this.width += (movementOfArticle.article?.width ?? 0) * movementOfArticle.amount;
        }
      }

      this.m3 = +this.m3.toFixed(2);
      this.height = +this.height.toFixed(2);
      this.width = +this.width.toFixed(2);
      this.depth = +this.depth.toFixed(2);
      this.weight = +this.weight.toFixed(2);
    }
  }

  async addItem(event) {
    if (event && event['parent']) {
      let itemData: MovementOfArticle = event['parent'];
      let child: MovementOfArticle[] = event['child'];

      // Mantener la última vista elegida por el usuario
      if (this.browseViewMode === 'list') {
        this.showArticles(this.categorySelected);
      } else {
        this.showCategories();
      }

      if (itemData && itemData.article && itemData.article._id) {
        const hasOptionalStructure = itemData.article.containsStructure
          ? await this.getStructure(itemData.article._id)
          : false;
        if (!itemData.article.containsVariants && !itemData.article.allowMeasure && !hasOptionalStructure) {
          let movementOfArticle: MovementOfArticle;

          if (!itemData.article.isWeigth || this.transaction.type.stockMovement == StockMovement.Inventory) {
            if (this.filterArticle && this.filterArticle !== '' && this.filterArticle.slice(0, 1) === '*') {
              if (this.lastMovementOfArticle) {
                await this.getMovementsOfArticles({
                  _id: { $oid: this.lastMovementOfArticle._id },
                  operationType: { $ne: 'D' },
                }).then((movementsOfArticles) => {
                  if (movementsOfArticles && movementsOfArticles.length > 0) {
                    movementOfArticle = movementsOfArticles[0];
                  }
                });
              }
            } else if (this.transaction.type.stockMovement == StockMovement.Inventory) {
              await this.getMovementsOfArticles({
                transaction: { $oid: this.transactionId },
                operationType: { $ne: 'D' },
                'article._id': { $oid: itemData.article._id },
              }).then((movementsOfArticles) => {
                if (movementsOfArticles && movementsOfArticles.length > 0) {
                  movementOfArticle = movementsOfArticles[0];
                }
              });
            }
          }
          if (!movementOfArticle) {
            movementOfArticle = itemData;
            movementOfArticle._id = '';
            movementOfArticle.transaction = this.transaction;
            movementOfArticle.modifyStock = this.transaction.type.modifyStock;
            movementOfArticle.stockMovement = this.transaction.type.stockMovement;
            movementOfArticle.deposit =
              this.transaction.type.stockMovement === StockMovement.Transfer
                ? this.transaction.depositOrigin
                : this.transaction.depositDestination;
            movementOfArticle.printed = 0;
            movementOfArticle.read = 0;
            if (child && child.length === 0) {
              if (await this.isValidMovementOfArticle(movementOfArticle)) {
                const sentLine = movementOfArticle;
                await this.saveMovementOfArticle(sentLine).then((saved) => {
                  if (saved) {
                    const refreshReason = this.scanRefreshReason();
                    if (!refreshReason) {
                      this.appendScannedMovement(sentLine, saved);
                    } else {
                      this.getMovementsOfTransaction();
                    }
                  }
                });
              }
            } else {
              let movsArticle: MovementOfArticle[] = new Array();

              for (const movArticle of child) {
                let stock: boolean = await this.getUtilization(movementOfArticle.article._id, movArticle.article._id);

                if (await this.isValidMovementOfArticle(movArticle, stock)) {
                  movsArticle.push(movArticle);
                }
              }
              if (movsArticle.length === child.length) {
                await this.saveMovementOfArticle(movementOfArticle).then(async (movementOfArticle) => {
                  if (movementOfArticle) {
                    movsArticle = new Array();
                    for (const movArticle of child) {
                      movArticle.movementParent = movementOfArticle;
                      movArticle.movementOrigin = null;
                      movsArticle.push(movArticle);
                    }
                    await this.saveMovementsOfArticles(movsArticle).then((result) => {
                      if (result) {
                        this.getMovementsOfTransaction();
                      } else {
                        this.showMessage('No se pudo crear la estructura de producto', 'info', false);
                      }
                    });
                  }
                });
              }
            }
          } else {
            if (this.filterArticle && this.filterArticle !== '' && this.filterArticle.slice(0, 1) === '*') {
              movementOfArticle.amount = itemData.amount;
              this.filterArticle = '';
            } else {
              movementOfArticle.amount += 1;
            }
            await this.flushTotalSync();
            if (await this.isValidMovementOfArticle(movementOfArticle)) {
              if (this.transaction.type.transactionMovement === TransactionMovement.Sale) {
                await this.updateMovementOfArticle(await this.recalculateSalePrice(movementOfArticle)).then(
                  (movementOfArticle) => {
                    if (movementOfArticle) {
                      this.getMovementsOfTransaction();
                    }
                  }
                );
              } else {
                await this.updateMovementOfArticle(this.recalculateCostPrice(movementOfArticle)).then(
                  (movementOfArticle) => {
                    if (movementOfArticle) {
                      this.getMovementsOfTransaction();
                    }
                  }
                );
              }
            } else {
              movementOfArticle.amount -= 1;
            }
          }
        } else {
          let movementOfArticle: MovementOfArticle;

          movementOfArticle = itemData;
          movementOfArticle._id = '';
          movementOfArticle.transaction = this.transaction;
          movementOfArticle.modifyStock = this.transaction.type.modifyStock;
          movementOfArticle.stockMovement = this.transaction.type.stockMovement;
          movementOfArticle.printed = 0;
          movementOfArticle.amount = 1;
          this.openModal('movement_of_article', movementOfArticle);
        }
      } else {
        this._toastService.showToast({
          type: 'danger',
          message: 'Error al agregar el artículo, por favor inténtelo de nuevo.',
        });
      }
    } else {
      this.showArticles();
    }
  }

  private getStructure(articleId: string): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      this.loading = true;

      let match = {
        operationType: { $ne: 'D' },
        parent: { $oid: articleId },
        optional: true,
      };

      let project = {
        _id: 1,
        parent: 1,
        optional: 1,
        utilization: 1,
        operationType: 1,
      };

      this._structureService
        .getAll({
          project, // PROJECT
          match, // MATCH
          sort: {},
        })
        .subscribe(
          (result) => {
            this.loading = false;
            if (result && result.result && result.result.length > 0) {
              resolve(true);
            } else {
              resolve(false);
            }
          },
          (error) => {
            this.showMessage(error._body, 'danger', false);
            this.loading = false;
            resolve(false);
          }
        );
    });
  }

  private getUtilization(parent: string, child: string): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      this.loading = true;

      let match = `{
			"operationType": { "$ne": "D" },
			"parent._id": { "$oid" : "${parent}"},
			"child._id" : { "$oid" : "${child}"},
			"child.operationType": { "$ne": "D" },
			"utilization" : "Venta"
		  }`;

      match = JSON.parse(match);

      let project = {
        _id: 1,
        'parent._id': 1,
        'parent.description': 1,
        'child._id': 1,
        'child.description': 1,
        'child.operationType': 1,
        optional: 1,
        utilization: 1,
        operationType: 1,
      };

      let group = {
        _id: null,
        count: { $sum: 1 },
        structures: { $push: '$$ROOT' },
      };

      this._structureService.getAll({ project, match, sort: {}, group, limit: 0, skip: 0 }).subscribe(
        (result) => {
          this.loading = false;
          if (result && result[0] && result[0].structures) {
            resolve(true);
          } else {
            resolve(false);
          }
        },
        (error) => {
          this.showMessage(error._body, 'danger', false);
          this.loading = false;
          resolve(false);
        }
      );
    });
  }

  getMovementsOfArticles(match: {}): Promise<MovementOfArticle[]> {
    return new Promise<MovementOfArticle[]>((resolve) => {
      this.loading = true;

      this._movementOfArticleService
        .getAll({
          project: {
            _id: 1,
            operationType: 1,
            transaction: 1,
            amount: 1,
            unitPrice: 1,
            transactionDiscountAmount: 1,
            discountAmount: 1,
            basePrice: 1,
            markupPrice: 1,
            markupPercentage: 1,
            costPrice: 1,
            salePrice: 1,
            roundingAmount: 1,
            modifyStock: 1,
            stockMovement: 1,
            'article._id': 1,
            'article.allowSale': 1,
            'article.description': 1,
            'article.code': 1,
            'article.allowPurchase': 1,
            'article.allowSaleWithoutStock': 1,
            'article.basePrice': 1,
            'article.costPrice': 1,
            'article.salePrice': 1,
            'article.currency._id': 1,
            'article.taxes': 1,
            'category._id': 1,
            'make._id': 1,
            'deposit._id': 1,
            taxes: 1,
          },
          match,
          sort: {},
          group: {},
          limit: 1,
          skip: 0,
        })
        .subscribe(
          (result) => {
            this.loading = false;
            const movements = result?.status === 200 && Array.isArray(result.result) ? result.result : [];
            resolve(movements.map((movement) => this.withTaxesFromList(movement)));
          },
          (error) => {
            this.loading = false;
            this.showMessage(error._body, 'danger', false);
            resolve([]);
          }
        );
    });
  }

  /** El listado de la transacción trae taxes como array. El getAll con taxes.tax.* lo convierte en objeto y el update responde 400. */
  private withTaxesFromList(movement: MovementOfArticle): MovementOfArticle {
    const current = (this.movementsOfArticles || []).find((item) => String(item?._id) === String(movement?._id));
    if (current && Array.isArray(current.taxes)) {
      movement.taxes = current.taxes;
    } else if (!Array.isArray(movement.taxes)) {
      movement.taxes = [];
    }
    if (movement.article) {
      if (current?.article && Array.isArray(current.article.taxes)) {
        movement.article.taxes = current.article.taxes;
      } else if (!Array.isArray(movement.article.taxes)) {
        movement.article.taxes = [];
      }
    }
    return movement;
  }

  saveMovementOfArticle(movementOfArticle: MovementOfArticle): Promise<MovementOfArticle> {
    return new Promise<MovementOfArticle>((resolve) => {
      this.loading = true;
      movementOfArticle.basePrice = this.roundNumber.transform(movementOfArticle.basePrice);
      movementOfArticle.costPrice = this.roundNumber.transform(movementOfArticle.costPrice);
      movementOfArticle.salePrice = this.roundNumber.transform(movementOfArticle.salePrice);

      this._movementOfArticleService.save(movementOfArticle).subscribe(
        (result) => {
          this.loading = false;
          if (result?.status !== 200 || !result.result) {
            if (result.message && result.message !== '') this.showMessage(result.message, 'info', true);
            resolve(null);
          } else {
            this.hideMessage();
            movementOfArticle = result.result;
            resolve(movementOfArticle);
          }
        },
        (error) => {
          this.loading = false;
          this.showMessage(error._body, 'danger', false);
          resolve(null);
        }
      );
    });
  }

  /** Venta simple, sin descuento ni cambio de lista: el precio de la línea ya viene calculado. */
  private scanRefreshReason(): string | null {
    if (this.transaction?.type?.transactionMovement !== TransactionMovement.Sale) return 'not-sale';
    if (this.discountApply > 0) return 'discount-apply';
    if (this.newPriceList || this.priceList || this.explicitNoPriceList) return 'price-list';
    if ((this.transaction?.discountPercent || 0) !== 0) return 'discount-percent';
    const companyDiscount = this.transaction?.type?.allowCompanyDiscount
      ? (Number(this.transaction.company?.discount) || 0) + (Number(this.transaction.company?.group?.discount) || 0)
      : 0;
    if (companyDiscount > 0) return 'company-discount';
    return null;
  }

  private appendScannedMovement(sent: MovementOfArticle, saved: MovementOfArticle): void {
    const line = Object.assign(new MovementOfArticle(), sent);
    line._id = saved?._id || sent._id;
    line.article = sent.article;
    line.make = sent.make;
    line.category = sent.category;
    line.description = sent.description;
    line.code = sent.code;
    if (typeof saved?.salePrice === 'number') line.salePrice = saved.salePrice;
    if (typeof saved?.basePrice === 'number') line.basePrice = saved.basePrice;
    if (typeof saved?.costPrice === 'number') line.costPrice = saved.costPrice;
    if (Array.isArray(sent.taxes) && sent.taxes.length > 0) line.taxes = sent.taxes;
    else if (Array.isArray(saved?.taxes) && saved.taxes.length > 0) line.taxes = saved.taxes;

    this.movementsOfArticles = [...(this.movementsOfArticles || []), line];
    this.areMovementsOfArticlesEmpty = false;
    this.lastMovementOfArticle = line;
    this.updateQuantity();
    this.recomputeTicketTotalsFromLines();
    this.scheduleTotalSync();
    setTimeout(() => this.scrollMovementsToEnd());
  }

  private scrollMovementsToEnd(): void {
    const element = this.containerMovementsOfArticles?.nativeElement;
    if (!element) return;
    element.scrollTop = element.scrollHeight;
  }

  /** Misma suma que updatePrices / updateTaxes, sobre las líneas que ya están en memoria. */
  private recomputeTicketTotalsFromLines(): void {
    const lines = this.movementsOfArticles || [];
    const pricedLines = lines.filter((line) => !line.movementParent || (line.movementParent && line.isOptional));

    let totalPriceAux = 0;
    let discountAmountAux = 0;
    for (const line of pricedLines) {
      totalPriceAux += this.roundNumber.transform(line.salePrice);
      discountAmountAux += this.roundNumber.transform((line.transactionDiscountAmount || 0) * (line.amount || 0), 6);
    }

    if (!this.transaction.type?.requestTaxes) {
      this.transaction.totalPrice = this.roundNumber.transform(totalPriceAux);
      this.transaction.discountAmount = this.roundNumber.transform(discountAmountAux, 6);
      this.transaction.exempt = this.transaction.totalPrice;
      return;
    }

    const lineTaxIds = new Set<string>();
    for (const line of lines) {
      for (const tax of line.taxes || []) {
        const taxId = this.taxReferenceId(tax?.tax);
        if (taxId) lineTaxIds.add(taxId);
      }
    }
    const manualTaxes = (this.transaction.taxes || []).filter((tax) => {
      const taxId = this.taxReferenceId(tax?.tax);
      if (!taxId || lineTaxIds.has(taxId)) return false;
      return tax.tax.classification !== TaxClassification.Tax;
    });
    const transactionTaxes: Taxes[] = [];
    this.transaction.exempt = 0;
    this.transaction.basePrice = 0;
    this.totalTaxesAmount = 0;
    this.totalTaxesBase = 0;
    totalPriceAux = 0;

    for (const line of lines) {
      if (line.taxes && line.taxes.length !== 0) {
        let taxBaseTotal = 0;
        let taxAmountTotal = 0;
        for (const taxesAux of line.taxes) {
          const taxBase = this.roundNumber.transform(taxesAux.taxBase, 4);
          const taxAmount = this.roundNumber.transform(taxesAux.taxAmount, 4);
          const taxId = this.taxReferenceId(taxesAux.tax);
          const existing = taxId ? transactionTaxes.find((tax) => this.taxReferenceId(tax.tax) === taxId) : undefined;
          if (existing) {
            existing.taxAmount += taxAmount;
            existing.taxBase += taxBase;
          } else {
            const bucket = new Taxes();
            bucket.percentage = this.roundNumber.transform(taxesAux.percentage);
            bucket.tax = taxesAux.tax;
            bucket.taxBase = taxBase;
            bucket.taxAmount = taxAmount;
            transactionTaxes.push(bucket);
          }
          this.transaction.basePrice += this.roundNumber.transform(taxBase);
          taxBaseTotal += this.roundNumber.transform(taxBase);
          taxAmountTotal += this.roundNumber.transform(taxAmount);
        }
        if (taxBaseTotal === 0) {
          this.transaction.exempt += this.roundNumber.transform(line.salePrice - taxAmountTotal);
        }
      } else {
        this.transaction.exempt += this.roundNumber.transform(line.salePrice);
      }
      totalPriceAux += this.roundNumber.transform(line.salePrice);
    }

    this.transaction.basePrice = this.roundNumber.transform(this.transaction.basePrice);
    for (const taxes of transactionTaxes) {
      taxes.taxBase = this.roundNumber.transform(taxes.taxBase);
      taxes.taxAmount = this.roundNumber.transform(taxes.taxAmount);
      this.totalTaxesAmount += taxes.taxAmount;
      this.totalTaxesBase += taxes.taxBase;
    }

    this.transaction.taxes = transactionTaxes;
    for (const oldTax of manualTaxes) {
      this.transaction.taxes.push(oldTax);
      this.totalTaxesAmount += this.roundNumber.transform(oldTax.taxAmount);
      totalPriceAux += oldTax.taxAmount;
    }

    this.totalTaxesAmount = this.roundNumber.transform(this.totalTaxesAmount);
    this.totalTaxesBase = this.roundNumber.transform(this.totalTaxesBase);
    this.transaction.exempt = this.roundNumber.transform(this.transaction.exempt);
    this.transaction.totalPrice = this.roundNumber.transform(totalPriceAux);
    this.transaction.discountAmount = this.roundNumber.transform(discountAmountAux, 6);
  }

  private scheduleTotalSync(): void {
    const generation = ++this.totalSyncGeneration;
    this.totalSyncChain = this.totalSyncChain.catch(() => undefined).then(() => this.runTotalSync(generation));
  }

  private async runTotalSync(generation: number): Promise<void> {
    if (generation !== this.totalSyncGeneration) return;

    try {
      if (this.transaction?.type?.requestTaxes && !(this.transaction.taxes || []).length && this.linesHaveTaxes()) {
        const taxes = await this.recalculateServerTaxes();
        if (generation !== this.totalSyncGeneration) return;
        if (taxes?.length) this.applyRecalculatedTaxes(taxes);
      }

      const saved = await this.updateTransaction();
      if (generation !== this.totalSyncGeneration || !saved) return;
      if (saved.number) this.transaction.number = saved.number;
      if (saved.orderNumber) this.transaction.orderNumber = saved.orderNumber;
      if (saved.quotation) this.lastQuotation = saved.quotation;
    } catch {
      return;
    }
  }

  private linesHaveTaxes(): boolean {
    return (this.movementsOfArticles || []).some((line) => (line.taxes || []).length > 0);
  }

  /** El guardado del renglón ya calculó el IVA. Si la pantalla no lo armó, lo pedimos antes de grabar la cabecera. */
  private recalculateServerTaxes(): Promise<Taxes[] | null> {
    return new Promise((resolve) => {
      this._transactionService.recalculateTaxes({ _id: this.transaction._id }).subscribe(
        (result: ApiResponse) => {
          resolve(result?.status === 200 && Array.isArray(result.result) ? result.result : null);
        },
        () => resolve(null)
      );
    });
  }

  private applyRecalculatedTaxes(taxes: Taxes[]): void {
    this.transaction.taxes = taxes;
    const base = taxes.reduce((sum, tax) => sum + this.roundNumber.transform(tax?.taxBase), 0);
    const taxAmount = taxes.reduce((sum, tax) => sum + this.roundNumber.transform(tax?.taxAmount), 0);
    const linesTotal = (this.movementsOfArticles || [])
      .filter((line) => !line.movementParent || line.isOptional)
      .reduce((sum, line) => sum + this.roundNumber.transform(line.salePrice), 0);

    this.transaction.basePrice = this.roundNumber.transform(base);
    this.totalTaxesBase = this.transaction.basePrice;
    this.totalTaxesAmount = this.roundNumber.transform(taxAmount);
    const exempt = linesTotal - this.transaction.basePrice - this.totalTaxesAmount;
    this.transaction.exempt = this.roundNumber.transform(exempt > 0 ? exempt : 0);
    this.transaction.totalPrice = this.roundNumber.transform(linesTotal);
  }

  private taxReferenceId(tax: { _id?: string } | string | null | undefined): string {
    if (!tax) return '';
    if (typeof tax === 'string') return tax;
    return tax._id ? String(tax._id) : '';
  }

  /** El guardado devuelve el impuesto como id. Para recalcular hace falta el documento, con Gravado. */
  private taxMaster(taxRef: any, articleTaxes: any[]): any {
    if (taxRef && typeof taxRef === 'object' && taxRef.taxBase) return taxRef;
    const id = this.taxReferenceId(taxRef);
    if (!id) return taxRef;
    for (const articleTax of articleTaxes || []) {
      const candidate = articleTax?.tax;
      if (this.taxReferenceId(candidate) === id && candidate && typeof candidate === 'object' && candidate.taxBase) {
        return candidate;
      }
    }
    return taxRef;
  }

  private async flushTotalSync(): Promise<void> {
    let pending = this.totalSyncChain;
    await pending;
    while (pending !== this.totalSyncChain) {
      pending = this.totalSyncChain;
      await pending;
    }
  }

  private saveMovementsOfArticles(movementsOfArticles: MovementOfArticle[]): Promise<boolean> {
    return new Promise<boolean>(async (resolve) => {
      this.loading = true;

      let movsArticles: MovementOfArticle[] = new Array();

      for (const movArticle of movementsOfArticles) {
        movArticle.basePrice = 0;
        movArticle.costPrice = 0;
        movArticle.salePrice = 0;
        movArticle.unitPrice = 0;
        movArticle.status = MovementOfArticleStatus.Ready;

        if (await this.recalculateSalePrice(movArticle)) {
          movsArticles.push(movArticle);
        } else {
          resolve(false);
        }
      }

      this._movementOfArticleService.saveMovementsOfArticles(movsArticles).subscribe(
        (result) => {
          this.loading = false;
          if (result.status !== 200) {
            if (result.message && result.message !== '') this.showMessage(result.message, 'info', true);
            resolve(false);
          } else {
            this.hideMessage();
            resolve(true);
          }
        },
        (error) => {
          this.loading = false;
          this.showMessage(error._body, 'danger', false);
          resolve(false);
        }
      );
    });
  }

  async isValidMovementOfArticle(movementOfArticle: MovementOfArticle, verifyStock: boolean = true): Promise<boolean> {
    return new Promise<boolean>(async (resolve) => {
      try {
        if (
          this.transaction.type &&
          this.transaction.type.transactionMovement === TransactionMovement.Sale &&
          movementOfArticle.article &&
          !movementOfArticle.article.allowSale
        ) {
          throw new Error(
            `El producto ${movementOfArticle.article.description} (${movementOfArticle.article.code}) no esta habilitado para la venta`
          );
        }

        if (
          this.transaction.type &&
          this.transaction.type.transactionMovement === TransactionMovement.Purchase &&
          movementOfArticle.article &&
          !movementOfArticle.article.allowPurchase
        ) {
          throw new Error(
            `El producto ${movementOfArticle.article.description} (${movementOfArticle.article.code}) no esta habilitado para la compra`
          );
        }

        if (verifyStock && !(await this.hasStock(movementOfArticle))) {
          this.beep();
          throw new Error(
            `No tiene el stock suficiente del producto ${movementOfArticle.article.description} (${movementOfArticle.article.code}).`
          );
        }

        resolve(true);
      } catch (error) {
        this._toastService.showToast(error);
        resolve(false);
      }
    });
  }

  beep() {
    var snd = new Audio(
      'data:audio/wav;base64,//uQRAAAAWMSLwUIYAAsYkXgoQwAEaYLWfkWgAI0wWs/ItAAAGDgYtAgAyN+QWaAAihwMWm4G8QQRDiMcCBcH3Cc+CDv/7xA4Tvh9Rz/y8QADBwMWgQAZG/ILNAARQ4GLTcDeIIIhxGOBAuD7hOfBB3/94gcJ3w+o5/5eIAIAAAVwWgQAVQ2ORaIQwEMAJiDg95G4nQL7mQVWI6GwRcfsZAcsKkJvxgxEjzFUgfHoSQ9Qq7KNwqHwuB13MA4a1q/DmBrHgPcmjiGoh//EwC5nGPEmS4RcfkVKOhJf+WOgoxJclFz3kgn//dBA+ya1GhurNn8zb//9NNutNuhz31f////9vt///z+IdAEAAAK4LQIAKobHItEIYCGAExBwe8jcToF9zIKrEdDYIuP2MgOWFSE34wYiR5iqQPj0JIeoVdlG4VD4XA67mAcNa1fhzA1jwHuTRxDUQ//iYBczjHiTJcIuPyKlHQkv/LHQUYkuSi57yQT//uggfZNajQ3Vmz+Zt//+mm3Wm3Q576v////+32///5/EOgAAADVghQAAAAA//uQZAUAB1WI0PZugAAAAAoQwAAAEk3nRd2qAAAAACiDgAAAAAAABCqEEQRLCgwpBGMlJkIz8jKhGvj4k6jzRnqasNKIeoh5gI7BJaC1A1AoNBjJgbyApVS4IDlZgDU5WUAxEKDNmmALHzZp0Fkz1FMTmGFl1FMEyodIavcCAUHDWrKAIA4aa2oCgILEBupZgHvAhEBcZ6joQBxS76AgccrFlczBvKLC0QI2cBoCFvfTDAo7eoOQInqDPBtvrDEZBNYN5xwNwxQRfw8ZQ5wQVLvO8OYU+mHvFLlDh05Mdg7BT6YrRPpCBznMB2r//xKJjyyOh+cImr2/4doscwD6neZjuZR4AgAABYAAAABy1xcdQtxYBYYZdifkUDgzzXaXn98Z0oi9ILU5mBjFANmRwlVJ3/6jYDAmxaiDG3/6xjQQCCKkRb/6kg/wW+kSJ5//rLobkLSiKmqP/0ikJuDaSaSf/6JiLYLEYnW/+kXg1WRVJL/9EmQ1YZIsv/6Qzwy5qk7/+tEU0nkls3/zIUMPKNX/6yZLf+kFgAfgGyLFAUwY//uQZAUABcd5UiNPVXAAAApAAAAAE0VZQKw9ISAAACgAAAAAVQIygIElVrFkBS+Jhi+EAuu+lKAkYUEIsmEAEoMeDmCETMvfSHTGkF5RWH7kz/ESHWPAq/kcCRhqBtMdokPdM7vil7RG98A2sc7zO6ZvTdM7pmOUAZTnJW+NXxqmd41dqJ6mLTXxrPpnV8avaIf5SvL7pndPvPpndJR9Kuu8fePvuiuhorgWjp7Mf/PRjxcFCPDkW31srioCExivv9lcwKEaHsf/7ow2Fl1T/9RkXgEhYElAoCLFtMArxwivDJJ+bR1HTKJdlEoTELCIqgEwVGSQ+hIm0NbK8WXcTEI0UPoa2NbG4y2K00JEWbZavJXkYaqo9CRHS55FcZTjKEk3NKoCYUnSQ0rWxrZbFKbKIhOKPZe1cJKzZSaQrIyULHDZmV5K4xySsDRKWOruanGtjLJXFEmwaIbDLX0hIPBUQPVFVkQkDoUNfSoDgQGKPekoxeGzA4DUvnn4bxzcZrtJyipKfPNy5w+9lnXwgqsiyHNeSVpemw4bWb9psYeq//uQZBoABQt4yMVxYAIAAAkQoAAAHvYpL5m6AAgAACXDAAAAD59jblTirQe9upFsmZbpMudy7Lz1X1DYsxOOSWpfPqNX2WqktK0DMvuGwlbNj44TleLPQ+Gsfb+GOWOKJoIrWb3cIMeeON6lz2umTqMXV8Mj30yWPpjoSa9ujK8SyeJP5y5mOW1D6hvLepeveEAEDo0mgCRClOEgANv3B9a6fikgUSu/DmAMATrGx7nng5p5iimPNZsfQLYB2sDLIkzRKZOHGAaUyDcpFBSLG9MCQALgAIgQs2YunOszLSAyQYPVC2YdGGeHD2dTdJk1pAHGAWDjnkcLKFymS3RQZTInzySoBwMG0QueC3gMsCEYxUqlrcxK6k1LQQcsmyYeQPdC2YfuGPASCBkcVMQQqpVJshui1tkXQJQV0OXGAZMXSOEEBRirXbVRQW7ugq7IM7rPWSZyDlM3IuNEkxzCOJ0ny2ThNkyRai1b6ev//3dzNGzNb//4uAvHT5sURcZCFcuKLhOFs8mLAAEAt4UWAAIABAAAAAB4qbHo0tIjVkUU//uQZAwABfSFz3ZqQAAAAAngwAAAE1HjMp2qAAAAACZDgAAAD5UkTE1UgZEUExqYynN1qZvqIOREEFmBcJQkwdxiFtw0qEOkGYfRDifBui9MQg4QAHAqWtAWHoCxu1Yf4VfWLPIM2mHDFsbQEVGwyqQoQcwnfHeIkNt9YnkiaS1oizycqJrx4KOQjahZxWbcZgztj2c49nKmkId44S71j0c8eV9yDK6uPRzx5X18eDvjvQ6yKo9ZSS6l//8elePK/Lf//IInrOF/FvDoADYAGBMGb7FtErm5MXMlmPAJQVgWta7Zx2go+8xJ0UiCb8LHHdftWyLJE0QIAIsI+UbXu67dZMjmgDGCGl1H+vpF4NSDckSIkk7Vd+sxEhBQMRU8j/12UIRhzSaUdQ+rQU5kGeFxm+hb1oh6pWWmv3uvmReDl0UnvtapVaIzo1jZbf/pD6ElLqSX+rUmOQNpJFa/r+sa4e/pBlAABoAAAAA3CUgShLdGIxsY7AUABPRrgCABdDuQ5GC7DqPQCgbbJUAoRSUj+NIEig0YfyWUho1VBBBA//uQZB4ABZx5zfMakeAAAAmwAAAAF5F3P0w9GtAAACfAAAAAwLhMDmAYWMgVEG1U0FIGCBgXBXAtfMH10000EEEEEECUBYln03TTTdNBDZopopYvrTTdNa325mImNg3TTPV9q3pmY0xoO6bv3r00y+IDGid/9aaaZTGMuj9mpu9Mpio1dXrr5HERTZSmqU36A3CumzN/9Robv/Xx4v9ijkSRSNLQhAWumap82WRSBUqXStV/YcS+XVLnSS+WLDroqArFkMEsAS+eWmrUzrO0oEmE40RlMZ5+ODIkAyKAGUwZ3mVKmcamcJnMW26MRPgUw6j+LkhyHGVGYjSUUKNpuJUQoOIAyDvEyG8S5yfK6dhZc0Tx1KI/gviKL6qvvFs1+bWtaz58uUNnryq6kt5RzOCkPWlVqVX2a/EEBUdU1KrXLf40GoiiFXK///qpoiDXrOgqDR38JB0bw7SoL+ZB9o1RCkQjQ2CBYZKd/+VJxZRRZlqSkKiws0WFxUyCwsKiMy7hUVFhIaCrNQsKkTIsLivwKKigsj8XYlwt/WKi2N4d//uQRCSAAjURNIHpMZBGYiaQPSYyAAABLAAAAAAAACWAAAAApUF/Mg+0aohSIRobBAsMlO//Kk4soosy1JSFRYWaLC4qZBYWFRGZdwqKiwkNBVmoWFSJkWFxX4FFRQWR+LsS4W/rFRb/////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////VEFHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAU291bmRib3kuZGUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMjAwNGh0dHA6Ly93d3cuc291bmRib3kuZGUAAAAAAAAAACU='
    );
    snd.play();
  }
  async hasStock(movementOfArticle: MovementOfArticle): Promise<boolean> {
    return new Promise<boolean>(async (resolve, reject) => {
      try {
        let has: boolean = true;

        if (
          movementOfArticle.article &&
          movementOfArticle.modifyStock &&
          (movementOfArticle.stockMovement === StockMovement.Outflows ||
            movementOfArticle.stockMovement === StockMovement.Transfer) &&
          !movementOfArticle.article.allowSaleWithoutStock
        ) {
          let articleStocks: ArticleStock[] = await this.getArticleStock(movementOfArticle);
          let articleStock: ArticleStock;

          if (articleStocks && articleStocks.length > 0) articleStock = articleStocks[0];
          let totalStock: number = movementOfArticle.amount;

          this.movementsOfArticles.forEach((mov: MovementOfArticle) => {
            if (
              mov?._id?.toString() !== movementOfArticle?._id?.toString() &&
              mov?.article?._id?.toString() === movementOfArticle?.article?._id?.toString()
            ) {
              totalStock += mov.amount - mov.quantityForStock;
            }
          });
          if (!articleStock || totalStock > articleStock.realStock) {
            if (
              !(
                this.transaction.type.stockMovement === StockMovement.Transfer &&
                movementOfArticle.deposit &&
                movementOfArticle.deposit._id.toString() === this.transaction.depositDestination._id.toString()
              )
            ) {
              has = false;
            }
          }
        }
        resolve(has);
      } catch (error) {
        reject(error);
      }
    });
  }

  getArticleStock(movementOfArticle: MovementOfArticle): Promise<ArticleStock[]> {
    return new Promise<ArticleStock[]>((resolve, reject) => {
      let project = {
        _id: 1,
        article: 1,
        branch: 1,
        deposit: 1,
        realStock: 1,
        minStock: 1,
        maxStock: 1,
        operationType: 1,
      };

      let match = {
        article: { $oid: movementOfArticle.article._id },
        branch: { $oid: this.transaction.branchOrigin._id },
        deposit: { $oid: this.transaction.depositOrigin._id },
        operationType: { $ne: 'D' },
      };

      this._articleStockService.getAll({ project, match }).subscribe(
        (result) => {
          if (result.result) resolve(result.result);
          else reject(result);
        },
        (error) => reject(error)
      );
    });
  }

  private getConfigCurrencyId(): string | null {
    const currency = this.config?.['currency'];
    if (!currency) return null;
    return String(currency._id ?? currency);
  }

  private isForeignCurrencyArticle(article: { currency?: any } | null | undefined): boolean {
    if (!article?.currency) return false;
    const configCurrencyId = this.getConfigCurrencyId();
    if (!configCurrencyId) return false;
    const articleCurrencyId = String(article.currency._id ?? article.currency);
    return articleCurrencyId !== configCurrencyId;
  }

  /** Reescala unitPrice solo si la cotización cambió respecto de la ya aplicada a las líneas. */
  private applyQuotationToUnitPrice(unitPrice: number, quotation: number): number {
    const lastQ = this.lastQuotation > 0 ? this.lastQuotation : 1;
    if (lastQ === quotation) {
      return unitPrice;
    }
    return this.roundNumber.transform((unitPrice / lastQ) * quotation);
  }

  recalculateCostPrice(movementOfArticle: MovementOfArticle): MovementOfArticle {
    let quotation = 1;

    if (this.transaction.quotation) {
      quotation = this.transaction.quotation;
    }

    movementOfArticle.unitPrice = this.roundNumber.transform(
      movementOfArticle.unitPrice + movementOfArticle.transactionDiscountAmount
    );

    if (this.isForeignCurrencyArticle(movementOfArticle.article)) {
      movementOfArticle.unitPrice = this.applyQuotationToUnitPrice(movementOfArticle.unitPrice, quotation);
    }

    movementOfArticle.transactionDiscountAmount = this.roundNumber.transform(
      (movementOfArticle.unitPrice * this.transaction.discountPercent) / 100,
      6
    );
    movementOfArticle.unitPrice -= this.roundNumber.transform(movementOfArticle.transactionDiscountAmount);
    movementOfArticle.basePrice = this.roundNumber.transform(movementOfArticle.unitPrice * movementOfArticle.amount);
    movementOfArticle.markupPrice = 0.0;
    movementOfArticle.markupPercentage = 0.0;

    let taxedAmount = movementOfArticle.basePrice;

    movementOfArticle.costPrice = 0;

    if (this.transaction.type.requestTaxes) {
      if (movementOfArticle.taxes && movementOfArticle.taxes.length > 0) {
        let taxes: Taxes[] = new Array();

        for (let articleTax of movementOfArticle.taxes) {
          if (articleTax.tax.taxBase === TaxBase.Neto) {
            articleTax.taxBase = this.roundNumber.transform(taxedAmount);
          } else {
            articleTax.taxBase = 0;
          }
          if (articleTax.percentage === 0) {
            for (let artTax of movementOfArticle.article.taxes) {
              if (artTax.tax._id === articleTax.tax._id) {
                articleTax.taxAmount = this.roundNumber.transform(artTax.taxAmount * movementOfArticle.amount);
              }
            }
          } else {
            articleTax.taxAmount = this.roundNumber.transform((articleTax.taxBase * articleTax.percentage) / 100);
          }
          taxes.push(articleTax);
          movementOfArticle.costPrice += this.roundNumber.transform(articleTax.taxAmount);
        }
        movementOfArticle.taxes = taxes;
      }
    }
    movementOfArticle.costPrice += this.roundNumber.transform(taxedAmount);
    movementOfArticle.costPrice = this.roundNumber.transform(movementOfArticle.costPrice);
    movementOfArticle.salePrice = this.roundNumber.transform(
      movementOfArticle.costPrice + movementOfArticle.roundingAmount
    );

    return movementOfArticle;
  }

  recalculateSalePrice(movementOfArticle: MovementOfArticle): Promise<MovementOfArticle> {
    return new Promise<MovementOfArticle>(async (resolve) => {
      this.loading = true;

      let quotation = 1;

      if (this.transaction.quotation) {
        quotation = this.transaction.quotation;
      }

      const isForeignCurrency = this.isForeignCurrencyArticle(movementOfArticle.article);

      if (movementOfArticle.article) {
        movementOfArticle.basePrice = this.roundNumber.transform(
          movementOfArticle.article.basePrice * movementOfArticle.amount
        );

        if (isForeignCurrency) {
          movementOfArticle.basePrice = this.roundNumber.transform(movementOfArticle.basePrice * quotation);
        }
      }

      if (movementOfArticle.article) {
        movementOfArticle.costPrice = this.roundNumber.transform(
          movementOfArticle.article.costPrice * movementOfArticle.amount
        );
        if (isForeignCurrency) {
          movementOfArticle.costPrice = this.roundNumber.transform(movementOfArticle.costPrice * quotation);
        }
      }

      movementOfArticle.unitPrice = this.roundNumber.transform(
        movementOfArticle.unitPrice + movementOfArticle.transactionDiscountAmount + movementOfArticle.discountAmount
      );
      if (isForeignCurrency) {
        const lastQ = this.lastQuotation > 0 ? this.lastQuotation : 1;
        if (lastQ !== quotation) {
          movementOfArticle.unitPrice = this.applyQuotationToUnitPrice(movementOfArticle.unitPrice, quotation);
        } else if (quotation !== 1 && movementOfArticle.article) {
          // Cotización ya sincronizada en lastQuotation (p.ej. seteada con carrito vacío) pero la
          // línea quedó en moneda del artículo: convertir desde el precio del artículo.
          const articleUnitPrice = movementOfArticle.article.salePrice ?? 0;
          if (articleUnitPrice > 0 && Math.abs(movementOfArticle.unitPrice - articleUnitPrice) < 0.0001) {
            movementOfArticle.unitPrice = this.roundNumber.transform(articleUnitPrice * quotation);
          }
        }
      }

      // Solo forzar precio de lista cuando el usuario está cambiando la lista (newPriceList/priceList).
      // Si usamos siempre transaction.priceList, getMovementsOfTransaction → updatePrices pisa el
      // precio que el usuario acaba de editar en el modal de movimiento.
      const isApplyingPriceList = !!(this.newPriceList || this.priceList);
      const activePriceList: PriceList | undefined = (this.newPriceList ??
        this.priceList ??
        this.transaction?.priceList) as PriceList | undefined;
      const isManualPriceList = !!activePriceList && (activePriceList as any)?.pricingMode === 'manual';

      // Si el usuario eligió explícitamente "Sin lista", volvemos al precio base del artículo.
      // Esto evita que se aplique la lista por defecto del cliente y asegura que los movimientos
      // ya cargados vuelvan a su precio original.
      if (movementOfArticle.article && this.explicitNoPriceList) {
        let unitPrice = movementOfArticle.article.salePrice ?? 0;
        if (isForeignCurrency) {
          unitPrice = this.roundNumber.transform(unitPrice * quotation);
        } else {
          unitPrice = this.roundNumber.transform(unitPrice);
        }
        movementOfArticle.unitPrice = unitPrice;
      }

      if (movementOfArticle.article && isManualPriceList && isApplyingPriceList) {
        const manualPrice = await this.getManualPriceForArticle(activePriceList._id, movementOfArticle.article._id);
        let unitPrice = manualPrice ?? movementOfArticle.article.salePrice ?? 0;

        if (isForeignCurrency) {
          unitPrice = this.roundNumber.transform(unitPrice * quotation);
        } else {
          unitPrice = this.roundNumber.transform(unitPrice);
        }

        movementOfArticle.unitPrice = unitPrice;
      }

      if (
        !isManualPriceList &&
        movementOfArticle.article &&
        this.priceList &&
        this.priceList?.percentageType === 'final'
      ) {
        let increasePrice = 0;

        if (this.priceList?.rules && this.priceList?.rules?.length > 0) {
          this.priceList.rules.forEach((rule) => {
            if (rule) {
              if (
                rule.category &&
                movementOfArticle.category &&
                rule.make &&
                movementOfArticle.make &&
                rule.category === movementOfArticle.category._id &&
                rule.make === movementOfArticle.make._id
              ) {
                increasePrice = this.roundNumber.transform(rule.percentage + this.priceList.percentage);
              }
              if (
                rule.make &&
                movementOfArticle.make &&
                rule.category == null &&
                rule.make === movementOfArticle.make._id
              ) {
                increasePrice = this.roundNumber.transform(rule.percentage + this.priceList.percentage);
              }
              if (
                rule.category &&
                movementOfArticle.category &&
                rule.make == null &&
                rule.category === movementOfArticle.category._id
              ) {
                increasePrice = this.roundNumber.transform(rule.percentage + this.priceList.percentage);
              }
            }
          });
          if (increasePrice === 0) {
            increasePrice = this.roundNumber.transform(this.priceList.percentage);
          }
        } else {
          increasePrice = this.roundNumber.transform(this.priceList.percentage);
        }

        if (this.priceList.exceptions && this.priceList.exceptions.length > 0) {
          this.priceList.exceptions.forEach((exception) => {
            if (exception) {
              if (exception.article === movementOfArticle.article._id) {
                increasePrice = this.roundNumber.transform(exception.percentage);
              }
            }
          });
        }

        if (increasePrice != 0) {
          movementOfArticle.unitPrice = this.roundNumber.transform(
            (movementOfArticle.unitPrice * 100) / (100 + increasePrice)
          );
        }
      }

      if (
        !isManualPriceList &&
        movementOfArticle.article &&
        this.newPriceList &&
        this.newPriceList?.percentageType === 'final'
      ) {
        let increasePrice = 0;

        if (this.newPriceList.rules && this.newPriceList.rules.length > 0) {
          this.newPriceList.rules.forEach((rule) => {
            if (rule) {
              if (
                rule.category &&
                movementOfArticle.category &&
                rule.make &&
                movementOfArticle.make &&
                rule.category._id === movementOfArticle.category._id &&
                rule.make._id === movementOfArticle.make._id
              ) {
                increasePrice = this.roundNumber.transform(rule.percentage + this.newPriceList.percentage);
              }
              if (
                rule.make &&
                movementOfArticle.make &&
                rule.category == null &&
                rule.make._id === movementOfArticle.make._id
              ) {
                increasePrice = this.roundNumber.transform(rule.percentage + this.newPriceList.percentage);
              }
              if (
                rule.category &&
                movementOfArticle.category &&
                rule.make == null &&
                rule.category._id === movementOfArticle.category._id
              ) {
                increasePrice = this.roundNumber.transform(rule.percentage + this.newPriceList.percentage);
              }
            }
          });
          if (increasePrice === 0) {
            increasePrice = this.roundNumber.transform(this.newPriceList.percentage);
          }
        } else {
          increasePrice = this.roundNumber.transform(this.newPriceList.percentage);
        }

        if (this.newPriceList.exceptions && this.newPriceList.exceptions.length > 0) {
          this.newPriceList.exceptions.forEach((exception) => {
            if (exception?.article) {
              const exceptionArticleId =
                typeof exception.article === 'string' ? exception.article : exception.article._id;
              if (exceptionArticleId === movementOfArticle.article._id) {
                increasePrice = this.roundNumber.transform(exception.percentage);
              }
            }
          });
        }

        if (increasePrice != 0) {
          movementOfArticle.unitPrice = this.roundNumber.transform(
            movementOfArticle.unitPrice + (movementOfArticle.unitPrice * increasePrice) / 100
          );
        }
      }

      movementOfArticle.transactionDiscountAmount = this.roundNumber.transform(
        (movementOfArticle.unitPrice * this.transaction.discountPercent) / 100,
        6
      );
      movementOfArticle.unitPrice -= this.roundNumber.transform(movementOfArticle.transactionDiscountAmount);
      movementOfArticle.unitPrice -= this.roundNumber.transform(movementOfArticle.discountAmount);

      //logic for sangenemi quiere que se updatee por lista de precios esto lo vamos a mejorar y agregar una funcion en apiv2
      if (
        !isManualPriceList &&
        (this.priceList?.percentageType === 'margin' || this.newPriceList?.percentageType === 'margin')
      ) {
        const priceListToUse = this.newPriceList ?? this.priceList;
        let markupPrice = this.getIncreasePercentage(priceListToUse, movementOfArticle);
        if (markupPrice) {
          movementOfArticle.unitPrice -= movementOfArticle.markupPrice;
          let aux = (movementOfArticle.unitPrice * markupPrice) / 100;
          movementOfArticle.unitPrice = movementOfArticle.unitPrice + aux;
        }
      }

      movementOfArticle.salePrice = this.roundNumber.transform(movementOfArticle.unitPrice * movementOfArticle.amount);
      movementOfArticle.markupPrice = this.roundNumber.transform(
        movementOfArticle.salePrice - movementOfArticle.costPrice
      );
      movementOfArticle.markupPercentage = this.roundNumber.transform(
        (movementOfArticle.markupPrice / movementOfArticle.costPrice) * 100,
        3
      );

      if (this.transaction.type.requestTaxes) {
        let taxes: Taxes[] = new Array();

        if (movementOfArticle.taxes) {
          let impInt: number = 0;

          if (movementOfArticle.article) {
            for (let taxAux of movementOfArticle.article.taxes) {
              if (taxAux.percentage === 0) {
                impInt = this.roundNumber.transform(taxAux.taxAmount * movementOfArticle.amount, 4);
              }
            }
          }
          for (let taxAux of movementOfArticle.taxes) {
            let tax: Taxes = new Taxes();

            tax.tax = this.taxMaster(taxAux.tax, movementOfArticle.article?.taxes);
            tax.percentage = this.roundNumber.transform(taxAux.percentage);
            if (tax.tax?.taxBase == TaxBase.Neto) {
              tax.taxBase = this.roundNumber.transform(
                (movementOfArticle.salePrice - impInt) / (tax.percentage / 100 + 1),
                4
              );
            }
            if (taxAux.percentage === 0) {
              for (let artTax of movementOfArticle.article.taxes) {
                if (artTax.tax._id === tax.tax._id) {
                  tax.taxAmount = this.roundNumber.transform(artTax.taxAmount * movementOfArticle.amount, 4);
                }
              }
            } else {
              tax.taxAmount = this.roundNumber.transform((tax.taxBase * tax.percentage) / 100, 4);
            }
            taxes.push(tax);
          }
        }
        movementOfArticle.taxes = taxes;
      }
      this.loading = false;
      //guardamos la lista con la que se calculo el precio

      // Si el cliente tiene lista por defecto y aún no se seleccionó una lista para la transacción,
      // tomamos esa. Si ya hay una lista seleccionada (p.ej. manual), no la pisamos.
      if (
        !this.explicitNoPriceList &&
        !this.transaction.priceList &&
        this.transaction.company &&
        this.transaction.company.priceList
      ) {
        this.transaction.priceList = this.transaction.company.priceList;
      }

      resolve(movementOfArticle);
    });
  }

  getMovementOfArticleByArticle(articleId: string): MovementOfArticle {
    let movementOfArticle: MovementOfArticle;
    if (this.movementsOfArticles && this.movementsOfArticles.length > 0) {
      for (let movementOfArticleAux of this.movementsOfArticles) {
        if (movementOfArticleAux.article && movementOfArticleAux.article._id === articleId) {
          movementOfArticle = movementOfArticleAux;
        }
      }
    }

    return movementOfArticle;
  }

  updateMovementOfArticle(movementOfArticle: MovementOfArticle): Promise<MovementOfArticle> {
    return new Promise<MovementOfArticle>(async (resolve, reject) => {
      this.loading = true;
      movementOfArticle.basePrice = this.roundNumber.transform(movementOfArticle.basePrice);
      movementOfArticle.costPrice = this.roundNumber.transform(movementOfArticle.costPrice);
      movementOfArticle.salePrice = this.roundNumber.transform(movementOfArticle.salePrice);

      // LIMPIAR UN POCO LA RELACIÓN
      movementOfArticle.transaction = new Transaction();
      movementOfArticle.transaction._id = this.transaction._id;
      if (!Array.isArray(movementOfArticle.taxes)) {
        delete movementOfArticle.taxes;
      }
      // FIN DE LIMPIADO

      this._movementOfArticleService.update(movementOfArticle).subscribe(
        (result) => {
          this.loading = false;
          if (result?.status !== 200 || !result.result) {
            if (result.message && result.message !== '') this.showMessage(result.message, 'info', true);
            reject(result.message);
          } else {
            this.containerMovementsOfArticles.nativeElement.scrollTop =
              this.containerMovementsOfArticles.nativeElement.scrollHeight;
            resolve(result.result);
          }
        },
        (error) => {
          this.loading = false;
          this.showMessage(error._body, 'danger', false);
          reject(error);
        }
      );
    });
  }

  async addTransactionTaxes(taxes: Taxes[]) {
    this.transaction.taxes = taxes;
    this.updatePrices();
  }

  /** Solo los importes que recalculateSalePrice / recalculateCostPrice pueden cambiar. */
  private priceNumbers(movementOfArticle: MovementOfArticle): string {
    const taxes = (movementOfArticle.taxes || [])
      .map(
        (tax) =>
          `${this.roundNumber.transform(tax?.percentage)}:${this.roundNumber.transform(tax?.taxBase, 4)}:${this.roundNumber.transform(tax?.taxAmount, 4)}`
      )
      .join('|');

    return [
      this.roundNumber.transform(movementOfArticle.unitPrice),
      this.roundNumber.transform(movementOfArticle.salePrice),
      this.roundNumber.transform(movementOfArticle.basePrice),
      this.roundNumber.transform(movementOfArticle.costPrice),
      this.roundNumber.transform(movementOfArticle.discountAmount),
      this.roundNumber.transform(movementOfArticle.transactionDiscountAmount, 6),
      this.roundNumber.transform(movementOfArticle.markupPrice),
      // markupPercentage no viene en el listado y se recalcula siempre; si se compara, cada renglón se graba.
      taxes,
    ].join(';');
  }

  async updatePrices(discountPercent?: number) {
    this.loading = true;

    let totalPriceAux: number = 0;
    let discountAmountAux: number = 0;

    if (!discountPercent && this.transaction.discountPercent === 0) {
      if (
        this.transaction.company &&
        this.transaction.company.discount > 0 &&
        this.transaction.type.allowCompanyDiscount
      )
        this.transaction.discountPercent += this.transaction.company.discount;
      if (
        this.transaction.company &&
        this.transaction.company.group &&
        this.transaction.company.group.discount > 0 &&
        this.transaction.type.allowCompanyDiscount
      )
        this.transaction.discountPercent += this.transaction.company.group.discount;
    }

    if (discountPercent !== undefined) {
      this.transaction.discountPercent = this.roundNumber.transform(discountPercent, 6);
      if (
        this.transaction.company &&
        this.transaction.company.discount > 0 &&
        this.transaction.type.allowCompanyDiscount
      )
        this.transaction.discountPercent += this.transaction.company.discount;
      if (
        this.transaction.company &&
        this.transaction.company.group &&
        this.transaction.company.group.discount > 0 &&
        this.transaction.type.allowCompanyDiscount
      )
        this.transaction.discountPercent += this.transaction.company.group.discount;
    }

    let isUpdateValid: boolean = true;

    if (this.movementsOfArticles && this.movementsOfArticles.length > 0) {
      for (let movementOfArticle of this.movementsOfArticles) {
        if (!movementOfArticle.movementParent || (movementOfArticle.movementParent && movementOfArticle.isOptional)) {
          const priceBefore = this.priceNumbers(movementOfArticle);
          this.transaction.discountPercent = this.roundNumber.transform(this.transaction.discountPercent, 6);
          if (this.transaction.type.transactionMovement === TransactionMovement.Sale) {
            movementOfArticle = await this.recalculateSalePrice(movementOfArticle);
          } else {
            movementOfArticle = this.recalculateCostPrice(movementOfArticle);
          }
          totalPriceAux += this.roundNumber.transform(movementOfArticle.salePrice);
          discountAmountAux += this.roundNumber.transform(
            movementOfArticle.transactionDiscountAmount * movementOfArticle.amount,
            6
          );
          if (priceBefore !== this.priceNumbers(movementOfArticle)) {
            try {
              let result = await this.updateMovementOfArticle(movementOfArticle);

              if (!result) {
                isUpdateValid = false;
                break;
              }
            } catch (error) {
              isUpdateValid = false;
            }
          }
        }
      }
    } else {
      isUpdateValid = true;
      totalPriceAux = 0;
      this.transaction.discountPercent = 0;
      discountAmountAux = 0;
    }

    this.priceList = null;
    this.newPriceList = null;
    // Ya se aplicó el revert a precio base; si queda en true, el próximo updatePrices
    // (p.ej. al editar un movimiento) vuelve a pisar el precio editado por el usuario.
    this.explicitNoPriceList = false;

    if (isUpdateValid) {
      this.transaction.totalPrice = totalPriceAux;
      this.transaction.discountAmount = discountAmountAux;
      if (this.transaction.type.requestTaxes) {
        this.loading = false;
        await this.updateTaxes();
      } else {
        this.transaction.exempt = this.transaction.totalPrice;
        await this.updateTransaction().then(async (transaction) => {
          if (transaction) {
            this.loading = false;
            this.transaction = transaction;
            this.lastQuotation = this.transaction.quotation;
            if (this.isCancellationAutomatic) {
              this.openModal('charge');
            }
          } else {
            this.loading = false;
            this.hideMessage();
            this.getMovementsOfTransaction();
          }
        });
      }
    } else {
      this.loading = false;
      this.getMovementsOfTransaction(); // EN CASO DE QUE DE ERROR DE ACTUALIZAR ALGÚN PRODUCTO.
    }
  }

  async updateTaxes() {
    this.loading = true;

    let oldTaxes: Taxes[] = this.transaction.taxes;
    let totalPriceAux = 0;

    let transactionTaxes: Taxes[] = new Array();
    let transactionTaxesAUX: Taxes[] = new Array();

    this.transaction.exempt = 0;
    this.transaction.basePrice = 0;
    if (this.movementsOfArticles) {
      for (let movementOfArticle of this.movementsOfArticles) {
        if (movementOfArticle.taxes && movementOfArticle.taxes.length !== 0) {
          let taxBaseTotal = 0;
          let taxAmountTotal = 0;

          for (let taxesAux of movementOfArticle.taxes) {
            let transactionTax: Taxes = new Taxes();

            transactionTax.percentage = this.roundNumber.transform(taxesAux.percentage);
            transactionTax.tax = taxesAux.tax;
            transactionTax.taxBase = this.roundNumber.transform(taxesAux.taxBase, 4);
            transactionTax.taxAmount = this.roundNumber.transform(taxesAux.taxAmount, 4);
            transactionTaxesAUX.push(transactionTax);
            this.transaction.basePrice += this.roundNumber.transform(transactionTax.taxBase);
            taxBaseTotal += this.roundNumber.transform(transactionTax.taxBase);
            taxAmountTotal += this.roundNumber.transform(transactionTax.taxAmount);
          }
          if (taxBaseTotal === 0) {
            this.transaction.exempt += this.roundNumber.transform(movementOfArticle.salePrice - taxAmountTotal);
          }
        } else {
          this.transaction.exempt += this.roundNumber.transform(movementOfArticle.salePrice);
        }
        totalPriceAux += this.roundNumber.transform(movementOfArticle.salePrice);
      }
    }

    this.transaction.basePrice = this.roundNumber.transform(this.transaction.basePrice);

    if (transactionTaxesAUX) {
      for (let transactionTaxAux of transactionTaxesAUX) {
        let exists: boolean = false;

        for (let transactionTax of transactionTaxes) {
          if (transactionTaxAux.tax._id.toString() === transactionTax.tax._id.toString()) {
            transactionTax.taxAmount += this.roundNumber.transform(transactionTaxAux.taxAmount, 4);
            transactionTax.taxBase += this.roundNumber.transform(transactionTaxAux.taxBase, 4);
            exists = true;
          }
        }
        if (!exists) {
          transactionTaxes.push(transactionTaxAux);
        }
      }
    }

    this.totalTaxesAmount = 0;
    this.totalTaxesBase = 0;

    // REDONDEAMOS IMPUESTO
    for (let taxes of transactionTaxes) {
      taxes.taxBase = this.roundNumber.transform(taxes.taxBase);
      taxes.taxAmount = this.roundNumber.transform(taxes.taxAmount);
      this.totalTaxesAmount += taxes.taxAmount;
      this.totalTaxesBase += taxes.taxBase;
    }

    this.transaction.taxes = transactionTaxes;

    if (oldTaxes && oldTaxes.length > 0) {
      for (let oldTax of oldTaxes) {
        if (oldTax.tax.classification !== TaxClassification.Tax) {
          this.transaction.taxes.push(oldTax);
          this.totalTaxesAmount += this.roundNumber.transform(oldTax.taxAmount);
          // SUMAMOS AL TOTAL DE LA TRANSACCION LOS IMPUESTOS CARGADOS MANUALMENTE COMO PERCEPCIONES Y RETENCIONES
          totalPriceAux += oldTax.taxAmount;
        }
      }
    }
    this.totalTaxesAmount = this.roundNumber.transform(this.totalTaxesAmount);
    this.transaction.totalPrice = this.roundNumber.transform(totalPriceAux);

    await this.updateTransaction().then(async (transaction) => {
      if (transaction) {
        this.loading = false;
        this.transaction = transaction;
        this.lastQuotation = this.transaction.quotation;
        if (this.isCancellationAutomatic) {
          this.openModal('charge');
        }
      } else {
        this.loading = false;
        this.hideMessage();
        this.getMovementsOfTransaction();
      }
    });
  }

  async validateElectronicTransactionAR() {
    this.showMessage('Validando comprobante con AFIP...', 'info', false);
    this.loading = true;
    this.transaction.type.defectEmailTemplate = null;

    this.transaction.canceledTransactions = this.transaction?.canceledTransactions?.typeId?._id
      ? this.transaction.canceledTransactions
      : null;
    this._transactionService
      .validateElectronicTransactionAR(this.transaction, this.transaction.canceledTransactions)
      .subscribe(
        (result: ApiResponse) => {
          if (result.status === 200) {
            let transactionResponse: Transaction = result.result;

            this.transaction.CAE = transactionResponse.CAE;
            this.transaction.CAEExpirationDate = transactionResponse.CAEExpirationDate;
            this.transaction.number = transactionResponse.number;
            this.transaction.state = transactionResponse.state;
            this.finish();
          } else this._toastService.showToast(result);
        },
        (error) => {
          this._toastService.showToast(error);
        }
      );
  }

  validateElectronicTransactionMX(): void {
    this.showMessage('Validando comprobante con SAT...', 'info', false);

    this._transactionService
      .validateElectronicTransactionMX(this.transaction, this.movementsOfArticles, this.movementsOfCashes)
      .subscribe(
        (result) => {
          if (result.status === 'err') {
            let msn = '';

            if (result.code && result.code !== '') {
              msn += 'ERROR ' + result.code + ': ';
            }
            if (result.message && result.message !== '') {
              msn += result.message + '. ';
            }
            if (msn === '') {
              msn = 'Ha ocurrido un error al intentar validar la factura. Comuníquese con Soporte Técnico.';
            }
            this.showMessage(msn, 'info', true);

            let body = {
              transaction: {
                origin: this.transaction.origin,
                letter: this.transaction.letter,
                number: this.transaction.number,
                startDate: this.transaction.startDate,
                endDate: this.transaction.endDate,
                expirationDate: this.transaction.expirationDate,
                VATPeriod: this.transaction.VATPeriod,
                state: this.transaction.state,
                basePrice: this.transaction.basePrice,
                exempt: this.transaction.exempt,
                discountAmount: this.transaction.discountAmount,
                discountPercent: this.transaction.discountPercent,
                totalPrice: this.transaction.totalPrice,
                roundingAmount: this.transaction.roundingAmount,
                CAE: this.transaction.CAE,
                CAEExpirationDate: this.transaction.CAEExpirationDate,
                type: this.transaction.type,
                company: this.transaction.company,
                priceList: this.transaction.priceList,
              },
              config: {
                companyIdentificationValue: this.config['companyIdentificationValue'],
                vatCondition: this.config['companyVatCondition'].code,
                database: this.config['database'],
              },
            };
          } else {
            if (this.transaction.type.finishState) {
              this.transaction.state = this.transaction.type.finishState as any;
            } else {
              this.transaction.state = TransactionState.Closed;
            }
            this.transaction.stringSAT = result.stringSAT;
            this.transaction.CFDStamp = result.CFDStamp;
            this.transaction.SATStamp = result.SATStamp;
            this.transaction.endDate = result.endDate;
            this.transaction.UUID = result.UUID;
            this.finish();
          }
          this.loading = false;
        },
        (error) => {
          this.showMessage('Ha ocurrido un error en el servidor. Comuníquese con Soporte.', 'danger', false);
          this.loading = false;
        }
      );
  }

  async openModal(op: string, movementOfArticle?: MovementOfArticle, fastPayment?: PaymentMethod) {
    this.fastPayment = fastPayment;

    let modalRef;

    switch (op) {
      case 'current-account':
        if (this.transaction.company && this.transaction.company._id) {
          window.open(
            `/#/admin/cuentas-corrientes?companyId=${this.transaction.company._id}&companyType=${this.transaction.company.type}`,
            '_blank'
          );
        }
        break;
      case 'add-article':
        modalRef = this._modalService.open(ArticleComponent, {
          size: 'lg',
          backdrop: 'static',
        });
        modalRef.componentInstance.property = {
          articleId: null,
          operation: 'add',
        };
        modalRef.result.then((article) => {
          if (!article) return;
          this.listArticlesComponent?.appendArticle(article);
        });
        break;
      case 'list-cancellations':
        modalRef = this._modalService.open(MovementOfCancellationComponent, {
          size: 'lg',
          backdrop: 'static',
        });
        modalRef.componentInstance.transactionDestinationId = this.transaction._id;
        modalRef.componentInstance.selectionView = true;
        // El modal guarda la cancelación al aceptar; acá solo se reflejan las nuevas.
        modalRef.result.then((result) => {
          if (!result) return;
          this.movementsOfCancellations = result.movementsOfCancellations ?? [];

          if (this.movementsOfCancellations && this.movementsOfCancellations.length > 0) {
            this.showButtonCancelation = false;
            const validDatabases = ['insumosmaxs', 'arterama', 'globalstore', 'syp', 'polirrubrojb', 'laraherzig'];
            for (const mov of this.movementsOfCancellations) {
              if (mov.transactionOrigin?.discountAmount > 0 && validDatabases.includes(this.database)) {
                this.discountApply =
                  (mov.transactionOrigin.discountAmount /
                    (mov.transactionOrigin.totalPrice + mov.transactionOrigin.discountAmount)) *
                  100;
              }
            }
            this.focusEvent.emit(true);
            this.getMovementsOfTransaction();
          }
        });
        break;
      case 'movement_of_article':
        const movementOfArticleCollection = this.user?.permission?.collections?.movementsOfArticles;

        if (
          movementOfArticleCollection &&
          movementOfArticleCollection.edit === false &&
          !movementOfArticle.article.containsVariants
        ) {
          this._toastService.showToast({
            message: 'No tiene permisos para editar movimientos de artículos.',
            type: 'danger',
          });
          return;
        }

        movementOfArticle.transaction = this.transaction;
        movementOfArticle.modifyStock = this.transaction.type.modifyStock;
        movementOfArticle.stockMovement = this.transaction.type.stockMovement;
        modalRef = this._modalService.open(AddMovementOfArticleComponent, {
          size: 'lg',
          backdrop: 'static',
        });
        modalRef.componentInstance.movementOfArticle = movementOfArticle;
        modalRef.componentInstance.transaction = this.transaction;
        modalRef.result.then(
          (result) => {
            this.focusEvent.emit(true);
            this.getMovementsOfTransaction();
          },
          (reason) => {
            this.focusEvent.emit(true);
            this.getMovementsOfTransaction();
          }
        );
        break;
      case 'apply_discount':
        const user: User = await this.getUser();

        if (user.permission.allowDiscount === false) {
          this._toastService.showToast({
            type: 'danger',
            message: 'No tiene permisos para aplicar descuento.',
          });
          return;
        }

        if (this.movementsOfArticles && this.movementsOfArticles.length > 0) {
          modalRef = this._modalService.open(ApplyDiscountComponent, {
            size: 'lg',
            backdrop: 'static',
          });
          modalRef.componentInstance.totalPrice = this.transaction.totalPrice;
          modalRef.componentInstance.amountToApply = this.transaction.discountAmount;
          modalRef.componentInstance.percentageToApply = this.transaction.discountPercent;
          modalRef.componentInstance.percentageToApplyCompany =
            this.transaction.company &&
            this.transaction.company.discount > 0 &&
            this.transaction.type.allowCompanyDiscount
              ? this.transaction.company.discount
              : 0;
          modalRef.componentInstance.percentageToApplyCompanyGroup =
            this.transaction.company &&
            this.transaction.company.group &&
            this.transaction.company.group.discount > 0 &&
            this.transaction.type.allowCompanyDiscount
              ? this.transaction.company.group.discount
              : 0;
          modalRef.result.then((result) => {
            if (result.discount) {
              this.updatePrices(result.discount.percentageToApply);
            }
          });
        } else {
          this.showMessage('No se ingresaron productos a la transacción.', 'info', true);
        }
        break;
      case 'cancel':
        modalRef = this._modalService.open(DeleteTransactionComponent, {
          size: 'lg',
          backdrop: 'static',
        });
        modalRef.componentInstance.transactionId = this.transaction._id;
        modalRef.result.then(async (result) => {
          if (result === 'delete_close') {
            if (this.posType === 'resto' && this.transaction.table) {
              this.transaction.table.employee = null;
              this.transaction.table.state = TableState.Available;
              await this.updateTable(this.transaction.table).then((table) => {
                if (table) {
                  this.transaction.table = table;
                  this.backFinal();
                }
              });
            } else {
              this.backFinal();
            }
          }
        });

        break;
      case 'add_client':
        modalRef = this._modalService.open(SelectCompanyComponent, {
          size: 'lg',
          backdrop: 'static',
        });
        if (this.transaction.type.transactionMovement === TransactionMovement.Purchase) {
          modalRef.componentInstance.type = CompanyType.Provider;
        } else if (this.transaction.type.transactionMovement === TransactionMovement.Sale) {
          modalRef.componentInstance.type = CompanyType.Client;
        }
        modalRef.result.then(async (result) => {
          if (result.company) {
            if (this.transaction.type.requestTransport && result.company['transport']) {
              this.transaction.transport = result.company['transport'];
            }

            if (!this.transaction.company && result.company.priceList) {
              this.priceList = undefined;
              this.newPriceList = await this.getPriceList(result.company.priceList._id);
            }

            if (this.transaction.company && this.transaction.company.priceList && result.company.priceList) {
              this.priceList = await this.getPriceList(this.transaction.company.priceList._id);
              this.newPriceList = await this.getPriceList(result.company.priceList._id);
            }

            if (this.transaction.company && !this.transaction.company.priceList && result.company.priceList) {
              this.priceList = undefined;
              this.newPriceList = await this.getPriceList(result.company.priceList._id);
            }

            if (result.company.priceList == null && this.transaction.company && this.transaction.company.priceList) {
              this.priceList = await this.getPriceList(this.transaction.company.priceList._id);
              this.newPriceList = undefined;
            }

            this.transaction.company = result.company;

            if (this.transaction.company.transport) {
              this.transaction.transport = this.transaction.company.transport;
            } else {
              this.transaction.transport = null;
            }

            this.updatePrices();
            this.focusEvent.emit(true);
          }
        });
        break;
      case 'charge':
        await this.flushTotalSync();
        this.typeOfOperationToPrint = 'charge';

        const users: User = await this.getUser();
        if (users.permission.allowPayment === false) {
          this._toastService.showToast({
            type: 'danger',
            message: 'No tiene permisos para hacer esta operación.',
          });
          return;
        }
        if (this.transaction.type.transactionMovement === TransactionMovement.Sale) {
          this.transaction = await this.assignLetter();
        }

        if ((await this.isValidCharge()) && (await this.areValidMovementOfArticle())) {
          if (this.transaction.type.requestPaymentMethods || fastPayment) {
            modalRef = this._modalService.open(AddMovementOfCashComponent, {
              size: 'lg',
              backdrop: 'static',
            });
            modalRef.componentInstance.transaction = this.transaction;
            if (fastPayment) {
              modalRef.componentInstance.fastPayment = fastPayment;
            }
            modalRef.result.then((result) => {
              if (result != 'cancel') {
                this.movementsOfCashes = result.movementsOfCashes;

                if (this.movementsOfCashes) {
                  this.transaction = result.transaction;

                  if (result.movementOfArticle) {
                    this.movementsOfArticles.push(result.movementOfArticle);
                  }

                  if (this.transaction.type.transactionMovement === TransactionMovement.Sale) {
                    if (this.transaction.type.fixedOrigin && this.transaction.type.fixedOrigin !== 0) {
                      this.transaction.origin = this.transaction.type.fixedOrigin;
                    }

                    if (this.transaction.type.electronics) {
                      if (this.config['country'] === 'MX') {
                        if (!this.transaction.CFDStamp && !this.transaction.SATStamp && !this.transaction.stringSAT) {
                          this.validateElectronicTransactionMX();
                        } else {
                          this.close('charge'); //SE FINALIZA POR ERROR EN LA FE
                        }
                      } else if (this.config['country'] === 'AR') {
                        if (!this.transaction.CAE) {
                          this.validateElectronicTransactionAR();
                        } else {
                          this.close('charge'); //SE FINALIZA POR ERROR EN LA FE
                        }
                      } else {
                        this.showMessage('Facturación electrónica no esta habilitada para tu país.', 'info', true);
                      }
                    } else if (this.transaction.type.electronics && this.transaction.CAE) {
                      this.close('charge'); //SE FINALIZA POR ERROR EN LA FE
                    } else {
                      if (this.transaction.type.fixedLetter !== this.transaction.letter) {
                        this.assignTransactionNumber();
                      } else {
                        this.close('charge');
                      }
                    }
                  } else {
                    this.close('charge');
                  }
                }
              }
            });
          } else {
            if (this.transaction.type.transactionMovement === TransactionMovement.Sale) {
              this.transaction = await this.assignLetter();
              if (this.transaction.type.electronics && !this.transaction.CAE) {
                this.validateElectronicTransactionAR();
              } else if (this.transaction.type.electronics && this.transaction.CAE) {
                this.close('charge'); //SE FINALIZA POR ERROR EN LA FE
              } else {
                if (this.transaction.type.fixedLetter !== this.transaction.letter) {
                  this.assignTransactionNumber();
                } else {
                  this.close('charge');
                }
              }
            } else {
              this.close('charge');
            }
          }
        }
        break;
      case 'cancelation-type-automatic':
        modalRef = this._modalService.open(CancellationTypeAutomaticComponent, {
          size: 'lg',
          backdrop: 'static',
        });
        modalRef.componentInstance.transactionId = this.transaction._id;
        modalRef.result.then(
          (result) => {
            if (result && result.transaction) {
              this.isCancellationAutomatic = true;
              this.initVariables();
              this.transactionId = result.transaction._id;
              this.initComponent();
            } else {
              if (this.transaction && this.transaction.type.printable) {
                this.print();
              } else {
                this.backFinal();
              }
            }
          },
          (reason) => {
            if (this.transaction && this.transaction.type.printable) {
              this.print();
              if (this.transaction && this.transaction.type.requestEmailTemplate) this.openModal('send-email');
            } else {
              this.backFinal();
            }
          }
        );
        break;
      case 'printers':
        await this.getPrinters().then((printers) => {
          if (printers) {
            this.printers = printers;
          }
        });

        if (this.countPrinters() > 1) {
          modalRef = this._modalService
            .open(this.contentPrinters, {
              size: 'lg',
              backdrop: 'static',
            })
            .result.then((result) => {
              if (result !== 'cancel' && result !== '') {
                this.distributeImpressions(result);
              }
            });
        } else if (this.countPrinters() === 1) {
          this.distributeImpressions(this.printersAux[0]);
        } else {
          this.backFinal();
        }
        break;
      case 'change-optional-afip':
        modalRef = this._modalService.open(this.contentChangeOptionalAFIP).result.then(async (result) => {
          if (result !== 'cancel' && result !== '') {
            this.transaction.optionalAFIP = {
              id: this.transaction.type.optionalAFIP.id,
              value: result ? result : this.transaction.type.optionalAFIP.value,
            };

            await this.updateTransaction().then(async (transaction) => {
              if (transaction) {
                this.transaction = transaction;
                this.lastQuotation = this.transaction.quotation;
              }
            });
          }
        });
        break;
      case 'change-quotation':
        modalRef = this._modalService.open(this.contentChangeQuotation).result.then(
          async (result) => {
            if (result !== 'cancel' && result !== '') {
              this.updatePrices();
            } else {
              this.transaction.quotation = this.lastQuotation;
            }
          },
          (reason) => {
            this.transaction.quotation = this.lastQuotation;
          }
        );
        break;
      case 'change-taxes':
        modalRef = this._modalService.open(this.containerTaxes, {
          size: 'lg',
          backdrop: 'static',
        });
        break;
      case 'change-employee':
        modalRef = this._modalService.open(SelectEmployeeComponent);
        modalRef.componentInstance.requireLogin = false;
        modalRef.componentInstance.typeEmployee = this.transaction.type.requestEmployee;
        modalRef.componentInstance.op = 'change-employee';
        modalRef.result.then(async (result) => {
          if (result) {
            if (result.employee) {
              this.transaction.employeeClosing = result.employee;
            }
            await this.updateTransaction().then(async (transaction) => {
              if (transaction) {
                this.transaction = transaction;
                if (this.transaction.table) {
                  this.transaction.table.employee = result.employee;
                  await this.updateTable(this.transaction.table).then((table) => {
                    if (table) {
                      this.transaction.table = table;
                    }
                  });
                }
              }
            });
          }
        });
        break;
      case 'print':
        const datalabeTransaction = {
          transactionId: this.transaction._id,
        };
        this.toPrint(PrintType.Transaction, datalabeTransaction, true);
        break;
      case 'printKitchen':
        const datalabel = {
          transactionId: this.transaction._id,
        };
        this.toPrint(PrintType.Kitchen, datalabel).then(() => {
          this.updateMovementOfArticlePrintedKitchen();
        });
        break;
      case 'printBar':
        const datalabelBar = {
          transactionId: this.transaction._id,
        };
        this.toPrint(PrintType.Bar, datalabelBar).then(() => {
          this.updateMovementOfArticlePrintedBar();
        });
        break;
      case 'change-shipment-method':
        if (this.transaction.company) {
          modalRef = this._modalService.open(SelectShipmentMethodComponentNew, {
            size: 'lg',
            backdrop: 'static',
          });
          modalRef.componentInstance.company = this.transaction.company;
          modalRef.result.then(async (result) => {
            if (result && result.shipmentMethod) {
              this.transaction.shipmentMethod = result.shipmentMethod;
              this.transaction.deliveryAddress = result.address;
              await this.updateTransaction().then(async (transaction) => {
                if (transaction) {
                  this.transaction = transaction;
                  this.lastQuotation = this.transaction.quotation;
                }
              });
            }
          });
        } else {
          this._toastService.showToast(null, 'info', 'Debe seleccionar una empresa.');
        }
        break;
      case 'change-table':
        modalRef = this._modalService.open(SelectTableComponent);
        modalRef.componentInstance.roomId = this.transaction.table.room;
        modalRef.result.then(async (result) => {
          if (result && result.table) {
            result.table.employee = this.transaction.table.employee;
            result.table.lastTransaction = this.transaction._id;
            this.transaction.table.state = TableState.Available;
            this.transaction.table.employee = null;
            this.transaction.table.lastTransaction = null;
            await this.updateTable(this.transaction.table);
            this.transaction.table = result.table;
            this.transaction.table.state = TableState.Busy;
            await this.updateTable(this.transaction.table);
            await this.updateTransaction().then(async (transaction) => {
              if (transaction) {
                this.transaction = transaction;
                this.lastQuotation = this.transaction.quotation;
                this.transaction.table.state = TableState.Busy;
              }
            });
          }
        });
        break;
      case 'uploadFile':
        modalRef = this._modalService.open(ImportComponent, {
          size: 'lg',
          backdrop: 'static',
        });

        modalRef.componentInstance.model = 'movements-of-articles';
        modalRef.componentInstance.title = 'Importar movimentos de artículos';
        modalRef.componentInstance.transactionId = this.transactionId;
        modalRef.result.then(
          async (result) => {
            this.getMovementsOfTransaction();
          },
          (reason) => {}
        );
        break;

      default:
    }
  }

  async isValidCharge(): Promise<boolean> {
    return new Promise(async (resolve) => {
      try {
        if (this.movementsOfArticles && this.movementsOfArticles.length <= 0)
          throw new Error('No existen productos en la transacción');

        await this.areValidMovementOfArticle();

        if (this.transaction.type.transactionMovement === TransactionMovement.Purchase && !this.transaction.company)
          throw new Error(`Debe seleccionar un proveedor para la transacción`);

        if (
          this.transaction.type.transactionMovement === TransactionMovement.Sale &&
          !this.transaction.company &&
          this.transaction.type.requestCompany
        )
          throw new Error(`Debe seleccionar un cliente para la transacción`);

        if (
          this.transaction.type.electronics &&
          this.transaction.totalPrice >= 26228 &&
          !this.transaction.company &&
          this.config['country'] === 'AR'
        )
          throw new Error(`Debe indentificar al cliente para transacciones electrónicos con monto mayor a $5.000,00`);

        if (
          this.transaction.type.electronics &&
          this.transaction.company &&
          (!this.transaction.company.identificationType ||
            !this.transaction.company.identificationValue ||
            this.transaction.company.identificationValue === '')
        )
          throw new Error(`El cliente ingresado no tiene número de identificación`);

        if (
          this.transaction.type.fixedOrigin &&
          this.transaction.type.fixedOrigin === 0 &&
          this.transaction.type.electronics &&
          this.config['country'] === 'MX'
        )
          throw new Error(
            `Debe configurar un punto de venta para transacciones electrónicos. Lo puede hacer en /Configuración/Tipos de Transacción`
          );

        resolve(true);
      } catch (error) {
        this._toastService.showToast(error);
        resolve(false);
      }
    });
  }

  getPrinters(): Promise<Printer[]> {
    return new Promise<Printer[]>((resolve) => {
      this.loading = true;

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
            this.loading = false;
            if (!result.result || result.result.length === 0) {
              if (result.message && result.message !== '') this.showMessage(result.message, 'info', true);
              resolve(null);
            } else {
              resolve(result.result);
            }
          },
          (error) => {
            this.loading = false;
            this.showMessage(error._body, 'danger', false);
            resolve(null);
          }
        );
    });
  }

  async areValidMovementOfArticle(): Promise<boolean> {
    return new Promise<boolean>(async (resolve) => {
      try {
        let isValid: boolean = true;

        for (let movementOfArticle of this.movementsOfArticles) {
          if (isValid) isValid = await this.isValidMovementOfArticle(movementOfArticle);
        }
        resolve(isValid);
      } catch (error) {
        resolve(false);
      }
    });
  }

  async finish() {
    try {
      this.loading = true;
      await this.flushTotalSync();

      if (!this.movementsOfArticles || this.movementsOfArticles.length === 0)
        throw new Error('No se encontraron productos en la transacción');

      // ACTUALIZACIÓN DE A PREPARAR SI APARECE EN COCINA LOS ARTICULOS
      if (this.transaction.type.posKitchen) {
        await this.changeArticlesStatusToPending();
      }
      // ACTUALIZACIÓN DE STOCK (usa modifyStock del tipo; no depende de la licencia/modules.stock)
      if (this.transaction.type.modifyStock) {
        if (!(await this.areValidMovementOfArticle())) {
          this.loading = false;
          return;
        }
        const stockUpdated = await this.updateStockByTransaction();
        if (!stockUpdated) {
          throw new Error('No se pudo actualizar el stock. La transacción no se cerró.');
        }
      }

      let result: ApiResponse = await this._transactionService.updateBalance(this.transaction).toPromise();
      if (result.status !== 200) throw result;
      this.transaction.balance = result.result.balance;

      if (!this.transaction.endDate) {
        this.transaction.endDate = moment().format('YYYY-MM-DDTHH:mm:ssZ');
      }
      if (this.transaction.type.transactionMovement !== TransactionMovement.Purchase || !this.transaction.VATPeriod) {
        this.transaction.VATPeriod = moment(this.transaction.endDate, 'YYYY-MM-DDTHH:mm:ssZ').format('YYYYMM');
      }
      this.transaction.expirationDate = this.transaction.endDate;
      if (this.transaction.type.finishState) {
        this.transaction.state = this.transaction.type.finishState as any;
      } else {
        this.transaction.state = TransactionState.Closed;
      }
      this.transaction = await this.updateTransaction();

      // GUARDAMOS LA FECHA DE TRANSACCION EN LOS MOV DE ARTICULOS.

      if (this.transaction.table) {
        let table: Table = await this.getTable(
          this.transaction.table._id ? this.transaction.table._id : this.transaction.table.toString()
        );

        if (this.transaction.type.finishCharge) {
          table.employee = null;
          table.state = TableState.Available;
        } else {
          table.state = TableState.Pending;
        }
        this.transaction.table = await this.updateTable(table);
      }
      let cancellationTypesAutomatic = await this.getCancellationTypesAutomatic();

      if (!cancellationTypesAutomatic || cancellationTypesAutomatic.length == 0) {
        if (this.transaction && this.transaction.type.printable) {
          this.print();
        } else {
          this.backFinal();
        }
      } else {
        this.openModal('cancelation-type-automatic');
      }

      this.loading = false;
    } catch (error) {
      this.loading = false;
      this._toastService.showToast(error);
    }
  }

  async changeArticlesStatusToPending(): Promise<boolean> {
    return new Promise<boolean>(async (resolve, reject) => {
      try {
        for (let mov of this.movementsOfArticles)
          if (mov.article.posKitchen) {
            mov.status = MovementOfArticleStatus.Pending;
            await this.updateMovementOfArticle(mov);
          }
        resolve(true);
      } catch (error) {
        reject(error);
      }
    });
  }

  async print() {
    // if (environment.production) {
    //   // old code
    //   await this.getPrinters().then((printers) => {
    //     if (printers) {
    //       this.printers = printers;
    //     }
    //   });

    //   if (this.transaction.type.defectPrinter) {
    //     this.printerSelected = this.transaction.type.defectPrinter;
    //     this.typeOfOperationToPrint = 'charge';
    //     this.distributeImpressions(this.transaction.type.defectPrinter);
    //   } else {
    //     this.openModal('printers');
    //   }
    // } else {
    const modalRef = this._modalService.open(FinishTransactionDialogComponent, {
      size: 'md',
      backdrop: 'static',
    });
    modalRef.componentInstance.transaction = this.transaction;

    try {
      await modalRef.result;
    } catch (e) {
      // Si se cierra el modal sin seleccionar opción, también continuar
    }
    this.backFinal();
    // }
  }

  updateStockByTransaction(): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      this.loading = true;
      this._articleStockService.updateStockByTransaction(this.transaction).subscribe(
        (result) => {
          this.loading = false;
          if (result.status === 200) {
            resolve(true);
            this._toastService.showToast(result);
          } else {
            this._toastService.showToast(result);
            resolve(false);
          }
        },
        (error) => {
          this.loading = false;
          this._toastService.showToast(error);
          resolve(false);
        }
      );
    });
  }

  getCancellationTypesAutomatic(): Promise<CancellationType[]> {
    return new Promise<CancellationType[]>((resolve) => {
      this.loading = true;

      this._cancellationTypeService
        .getAll({
          project: {
            'origin._id': 1,
            'origin.operationType': 1,
            'destination._id': 1,
            'destination.name': 1,
            'destination.operationType': 1,
            operationType: 1,
            requestAutomatic: 1,
          },
          match: {
            'origin._id': { $oid: this.transaction.type._id },
            requestAutomatic: true,
            operationType: { $ne: 'D' },
            'destination.operationType': { $ne: 'D' },
            'origin.operationType': { $ne: 'D' },
          },
          sort: {},
          group: {},
          limit: 0,
          skip: 0,
        })
        .subscribe(
          (result) => {
            this.loading = false;
            if (result?.status === 200 && Array.isArray(result.result) && result.result.length > 0) {
              resolve(result.result);
            } else {
              resolve(null);
            }
          },
          (error) => {
            this.loading = false;
            this.showMessage(error._body, 'danger', false);
            resolve(null);
          }
        );
    });
  }

  async close(op?: string) {
    if (op === 'charge') {
      this.isCharge = true;
    } else {
      this.isCharge = false;
    }

    if (this.transaction.type.posKitchen) {
      this.typeOfOperationToPrint = 'item';
      if (this.movementsOfArticles && this.movementsOfArticles.length > 0) {
        for (let movementOfArticle of this.movementsOfArticles) {
          const pending = (movementOfArticle.amount || 0) - (movementOfArticle.printed || 0);
          if (!movementOfArticle.article || pending === 0) continue;
          if (movementOfArticle.article.printIn === ArticlePrintIn.Bar) {
            this.barArticlesToPrint.push(movementOfArticle);
          }
          if (movementOfArticle.article.printIn === ArticlePrintIn.Kitchen) {
            this.kitchenArticlesToPrint.push(movementOfArticle);
          }
        }
      }
    }

    if (this.barArticlesToPrint && this.barArticlesToPrint.length !== 0) {
      this.typeOfOperationToPrint = 'bar';
      this.distributeImpressions();
    } else if (this.kitchenArticlesToPrint && this.kitchenArticlesToPrint.length !== 0) {
      this.typeOfOperationToPrint = 'kitchen';
      this.distributeImpressions();
    } else {
      if (this.isCharge) {
        this.finish();
      } else {
        this.backFinal();
      }
    }
  }

  onChangeStateClick(state: string): void {
    if (this.transaction?.state?.toString() === state) {
      this.close();
      return;
    }

    this.changeTransactionState(state);
  }

  async changeTransactionState(state: string): Promise<void> {
    try {
      this.loading = true;
      this.transaction.state = state as unknown as TransactionState;
      await this.updateTransaction();
      this.backFinal();
    } catch (error) {
      this.loading = false;
    }
  }

  backFinal(): void {
    this._route.queryParams.subscribe((params) => {
      if (params['returnURL']) {
        if (params['automaticCreation']) {
          if (this.transaction.state === TransactionState.Closed) {
            let route = params['returnURL'].split('?')[0];
            let paramsFromRoute = params['returnURL'].split('?')[1];

            if (paramsFromRoute && paramsFromRoute !== '') {
              paramsFromRoute = this.removeParam(paramsFromRoute, 'automaticCreation');
              route += '?' + paramsFromRoute + '&automaticCreation=' + params['automaticCreation'];
            } else {
              route += '?' + 'automaticCreation=' + params['automaticCreation'];
            }
            this._router.navigateByUrl(route);
          } else {
            this._router.navigateByUrl(this.removeParam(params['returnURL'], 'automaticCreation'));
          }
        } else {
          this._router.navigateByUrl(params['returnURL']);
        }
      }
    });
  }

  private removeParam(sourceURL: string, key: string) {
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

  getTable(tableId: string): Promise<Table> {
    return new Promise<Table>((resolve) => {
      this.loading = true;
      this._tableService.getTableObjById(tableId).subscribe(
        (result) => {
          this.loading = false;
          if (!result.result) {
            resolve(null);
          } else {
            this.hideMessage();
            resolve(result.result);
          }
        },
        (error) => {
          this.showMessage(error._body, 'danger', false);
          this.loading = false;
          resolve(null);
        }
      );
    });
  }

  updateMovementOfArticlePrintedBar(): void {
    this.loading = true;

    this.barArticlesToPrint[this.barArticlesPrinted].printed = this.barArticlesToPrint[this.barArticlesPrinted].amount;
    this._movementOfArticleService.update(this.barArticlesToPrint[this.barArticlesPrinted]).subscribe(
      async (result) => {
        this.loading = false;
        if (result?.status !== 200 || !result.result) {
          if (result.message && result.message !== '') this.showMessage(result.message, 'info', true);
        } else {
          this.barArticlesPrinted++;
          if (this.barArticlesPrinted < this.barArticlesToPrint.length) {
            this.updateMovementOfArticlePrintedBar();
          } else {
            if (this.kitchenArticlesToPrint.length > 0) {
              this.typeOfOperationToPrint = 'kitchen';
              this.distributeImpressions(null);
            } else {
              if (this.isCharge) {
                this.finish();
              } else {
                this.backFinal();
              }
            }
          }
        }
      },
      (error) => {
        this.loading = false;
        this.showMessage(error._body, 'danger', false);
      }
    );
  }

  updateMovementOfArticlePrintedKitchen(): void {
    this.loading = true;

    this.kitchenArticlesToPrint[this.kitchenArticlesPrinted].printed =
      this.kitchenArticlesToPrint[this.kitchenArticlesPrinted].amount;
    this._movementOfArticleService.update(this.kitchenArticlesToPrint[this.kitchenArticlesPrinted]).subscribe(
      async (result) => {
        if (result?.status !== 200 || !result.result) {
          if (result.message && result.message !== '') this.showMessage(result.message, 'info', true);
        } else {
          this.kitchenArticlesPrinted++;
          if (this.kitchenArticlesPrinted < this.kitchenArticlesToPrint.length) {
            this.updateMovementOfArticlePrintedKitchen();
          } else {
            if (this.isCharge) {
              this.finish();
            } else {
              this.backFinal();
            }
          }
        }
        this.loading = false;
      },
      (error) => {
        this.showMessage(error._body, 'danger', false);
        this.loading = false;
      }
    );
  }

  countPrinters(): number {
    let numberOfPrinters: number = 0;

    this.printersAux = new Array();

    if (this.printers != undefined) {
      for (let printer of this.printers) {
        if (this.typeOfOperationToPrint === 'charge' && printer.printIn === PrinterPrintIn.Counter) {
          this.printersAux.push(printer);
          numberOfPrinters++;
        } else if (this.typeOfOperationToPrint === 'bill' && printer.printIn === PrinterPrintIn.Counter) {
          this.printersAux.push(printer);
          numberOfPrinters++;
        } else if (this.typeOfOperationToPrint === 'bar' && printer.printIn === PrinterPrintIn.Bar) {
          this.printersAux.push(printer);
          numberOfPrinters++;
        } else if (this.typeOfOperationToPrint === 'kitchen' && printer.printIn === PrinterPrintIn.Kitchen) {
          this.printersAux.push(printer);
          numberOfPrinters++;
        }
      }
    } else {
      numberOfPrinters = 0;
    }

    return numberOfPrinters;
  }

  async distributeImpressions(printer?: Printer) {
    this.printerSelected = printer;

    await this.getUser().then(async (user) => {
      if (user) {
        if (user.printers && user.printers.length > 0) {
          for (const element of user.printers) {
            if (
              element &&
              element.printer &&
              element.printer.printIn === PrinterPrintIn.Bar &&
              this.typeOfOperationToPrint === 'bar'
            ) {
              this.printerSelected = element.printer;
            }
            if (
              element &&
              element.printer &&
              element.printer.printIn === PrinterPrintIn.Counter &&
              (this.typeOfOperationToPrint === 'charge' || this.typeOfOperationToPrint === 'bill')
            ) {
              this.printerSelected = element.printer;
            }
            if (
              element &&
              element.printer &&
              element.printer.printIn === PrinterPrintIn.Kitchen &&
              this.typeOfOperationToPrint === 'kitchen'
            ) {
              this.printerSelected = element.printer;
            }
          }
        } else {
          if (!this.printerSelected) {
            await this.getPrinters().then((printers) => {
              if (printers) {
                this.printers = printers;
                for (const element of this.printers) {
                  if (element && element.printIn === PrinterPrintIn.Bar && this.typeOfOperationToPrint === 'bar') {
                    this.printerSelected = element;
                  }
                  if (
                    element &&
                    element.printIn === PrinterPrintIn.Kitchen &&
                    this.typeOfOperationToPrint === 'kitchen'
                  ) {
                    this.printerSelected = element;
                  }

                  if (
                    element &&
                    element.printIn === PrinterPrintIn.Counter &&
                    (this.typeOfOperationToPrint === 'charge' || this.typeOfOperationToPrint === 'bill')
                  ) {
                    this.printerSelected = element;
                  }
                }
              }
            });
          }
        }
      } else {
        this._toastService.showToast({
          type: 'info',
          message: 'Debe iniciar sesión',
        });
      }

      switch (this.typeOfOperationToPrint) {
        case 'charge':
          this.openModal('print');
          break;
        case 'kitchen':
          this.openModal('printKitchen');
          break;
        case 'bar':
          this.openModal('printBar');
          break;
        default:
          this.showMessage('No se reconoce la operación de impresión.', 'danger', false);
          break;
      }
    });
  }

  getUser(): Promise<User> {
    return new Promise<User>((resolve) => {
      let identity: User = JSON.parse(sessionStorage.getItem('user'));

      if (identity) {
        this._userService.getUserObjById(identity._id).subscribe(
          (result) => {
            const user = result?.status === 200 && result?.result?._id ? result.result : null;

            if (user) {
              resolve(user);
            } else {
              this.showMessage('Debe volver a iniciar sesión', 'danger', false);
            }
          },
          (error) => {
            this.showMessage(error._body, 'danger', false);
          }
        );
      }
    });
  }

  async assignLetter(): Promise<Transaction> {
    if (this.transaction.type.fixedLetter && this.transaction.type.fixedLetter !== '') {
      this.transaction.letter = this.transaction.type.fixedLetter.toUpperCase();
    } else {
      if (this.config['country'] === 'AR') {
        if (
          this.config['companyVatCondition'] &&
          (this.config['companyVatCondition'].description === 'Responsable Inscripto' ||
            this.config['companyVatCondition'].description === 'Resp.Insc.')
        ) {
          if (this.transaction.company && this.transaction.company.vatCondition) {
            this.transaction.letter = this.transaction.company.vatCondition.transactionLetter;
          } else {
            this.transaction.letter = 'B';
          }
        } else if (
          this.config['companyVatCondition'] &&
          (this.config['companyVatCondition'].description === 'Monotributista' ||
            this.config['companyVatCondition'].description === 'Monotributo')
        ) {
          this.transaction.letter = 'C';
        } else {
          this.transaction.letter = 'X';
        }
      }
    }

    return this.updateTransaction();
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
            this.transaction = await this.updateTransaction();
            this.close('charge');
          },
          (error) => {
            throw error;
          }
        );
    } catch (error) {
      this._toastService.showToast(error);
    }
  }

  async filterArticles() {
    this.listArticlesComponent.filterArticle = this.filterArticle;

    if (this.filterArticle && this.filterArticle !== '' && this.filterArticle.slice(0, 1) === '*') {
      this.listArticlesComponent.filterItem(this.lastMovementOfArticle.article, this.categorySelected);
    } else {
      this.listArticlesComponent.filterItem(null, this.categorySelected);
    }
    if (!this.filterArticle || this.filterArticle === '') {
      if (this.browseViewMode === 'list') {
        this.showArticles();
        this.listArticlesComponent.filterItem(null, this.categorySelected);
      } else {
        this.showCategories();
      }
    }
  }

  showCategories(): void {
    this.categorySelected = null;
    if (!(this.filterArticle && this.filterArticle !== '' && this.filterArticle.slice(0, 1) === '*')) {
      this.filterArticle = '';
    }
    this.listCategoriesComponent.areCategoriesVisible = true;
    this.listArticlesComponent.areArticlesVisible = false;
    this.listArticlesComponent.filterArticle = this.filterArticle;
    if (!/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)) {
      this.listCategoriesComponent.ngOnInit();
      this.focusEvent.emit(true);
    }
  }

  showArticles(category?: Category): void {
    if (category) {
      this.categorySelected = category;
      this.listArticlesComponent.filterItem(null, this.categorySelected);
      this.listArticlesComponent.hideMessage();
    }
    this.listCategoriesComponent.areCategoriesVisible = false;
    this.listArticlesComponent.areArticlesVisible = true;
    if (!/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)) {
      this.focusEvent.emit(true);
    }
  }

  showMessage(message: string, type: string, dismissible: boolean): void {
    this.alertMessage = message;
    this.alertConfig.type = type;
    this.alertConfig.dismissible = dismissible;
    this.loading = false;
  }

  hideMessage(): void {
    this.alertMessage = '';
    this.loading = false;
  }

  padNumber(n, length): string {
    n = n.toString();
    while (n.length < length) n = '0' + n;

    return n;
  }

  private getIncreasePercentage(priceList: PriceList, movementOfArticle: MovementOfArticle): number {
    // 1. Verificar si hay excepción para el artículo
    if (priceList.exceptions?.length) {
      const exception = priceList.exceptions.find((e) => e?.article?.toString() === movementOfArticle.article?._id);
      if (exception) {
        return this.roundNumber.transform(exception.percentage);
      }
    }

    // 2. Verificar si hay reglas especiales
    if (priceList?.rules?.length && priceList?.rules?.length > 0) {
      for (const rule of priceList.rules) {
        if (!rule) continue;

        const matchCategory = rule.category.toString() === movementOfArticle.category?._id;
        const matchMake = rule.make?.toString() === movementOfArticle.make?._id;

        if (rule.category && rule.make && matchCategory && matchMake) {
          return this.roundNumber.transform(rule.percentage + priceList.percentage);
        }

        if (!rule.category && rule.make && matchMake) {
          return this.roundNumber.transform(rule.percentage + priceList.percentage);
        }

        if (rule.category && !rule.make && matchCategory) {
          return this.roundNumber.transform(rule.percentage + priceList.percentage);
        }
      }
    }

    // 3. Si no se aplicó ninguna regla ni excepción, usar porcentaje base
    return this.roundNumber.transform(priceList.percentage);
  }

  editObservation() {
    const modalRef = this._modalService.open(ChangeObservationComponent, {
      size: 'lg',
      backdrop: 'static',
    });
    modalRef.componentInstance.observation = this.transaction.observation || '';
    modalRef.result.then(
      (result) => {
        if (result !== 'cancel' && result !== '') {
          this.transaction.observation = result;
          this.updateTransaction();
        }
      },
      (reason) => {}
    );
  }

  changeTransport() {
    let modalRef = this._modalService.open(SelectTransportComponent);
    modalRef.result.then(async (result) => {
      if (result && result.transport) {
        this.transaction.transport = result.transport;
        this.transaction.declaredValue = result.declaredValue;
        this.transaction.package = result.package;
        await this.updateTransaction().then(async (transaction) => {
          if (transaction) {
            this.transaction = transaction;
            this.lastQuotation = this.transaction.quotation;
          }
        });
      }
    });
  }

  changeDate() {
    const modalRef = this._modalService.open(ChangeDateComponent, {
      size: 'md',
      backdrop: 'static',
    });
    modalRef.componentInstance.currentDate = this.transaction.endDate;
    modalRef.result
      .then(async (result) => {
        if (result && result.success && result.endDate) {
          const selectedDate = new Date(result.endDate);
          if (!isNaN(selectedDate.getTime())) {
            this.transaction.endDate = result.endDate; // Ya viene en formato ISO del datetime picker
            this.transaction.VATPeriod = this.formatDateToYYYYMM(selectedDate);
            this.transaction.expirationDate = this.transaction.endDate;
            await this.updateTransaction().then(async (transaction) => {
              if (transaction) {
                this.transaction = transaction;
                this.lastQuotation = this.transaction.quotation;
              }
            });
            this.focusEvent.emit(true);
          }
        }
      })
      .catch(() => {
        // Modal cerrado sin cambios
        this.focusEvent.emit(true);
      });
  }

  changePriceList() {
    const modalRef = this._modalService.open(SelectPriceListComponent);
    modalRef.componentInstance.currentPriceList = this.explicitNoPriceList ? null : this.transaction?.priceList || null;
    modalRef.result
      .then(async (result) => {
        if (result && typeof result === 'object' && 'priceList' in result) {
          if (this.transaction) {
            if (!result.priceList) {
              this.explicitNoPriceList = true;
              this.transaction.priceList = null;
              this.newPriceList = null;
            } else {
              this.explicitNoPriceList = false;
              const fullPriceList = await this.getPriceList(result.priceList._id);
              const selectedPriceList = fullPriceList ?? result.priceList;
              if (!this.transaction.priceList) {
                this.transaction.priceList = selectedPriceList;
                this.newPriceList = selectedPriceList;
              } else {
                if (!this.priceList) {
                  this.priceList = this.transaction.priceList;
                }
                this.transaction.priceList = selectedPriceList;
                this.newPriceList = selectedPriceList;
              }
            }
            await this.updateTransaction().then(async (transaction) => {
              if (transaction) {
                this.transaction = transaction;
                this.updatePrices();
              }
            });
          }
        }
      })
      .catch(() => {
        // Modal cerrado sin cambios
      });
  }

  /**
   * Formatea una fecha al formato YYYYMM para VATPeriod
   * @param date - La fecha a formatear
   * @returns String en formato YYYYMM
   */
  private formatDateToYYYYMM(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${year}${month}`;
  }

  applyBusinessRule() {
    const modalRef = this._modalService.open(ApplyBusinessRuleComponent, {
      size: 'md',
      backdrop: 'static',
    });
    modalRef.componentInstance.transactionId = this.transactionId;
    modalRef.result.then(
      (result) => {
        if (result && result.success) {
          this.getMovementsOfTransaction();
        }
      },
      (reason) => {
        // Modal cerrado sin cambios
      }
    );
  }

  cancelledTransactions() {
    const modalRef = this._modalService.open(CancelledTransactionsComponent, {
      size: 'lg',
      backdrop: 'static',
    });
    modalRef.componentInstance.cancellationTypes = this.cancellationTypes;
    modalRef.componentInstance.transaction = this.transaction;
    modalRef.result.then(
      async (result) => {
        if (result.data) {
          this.transaction.canceledTransactions = result.data;
          await this.updateTransaction().then(async (transaction) => {
            if (transaction) {
              this.transaction = transaction;
            }
          });
        }
      },
      (reason) => {}
    );
  }

  @HostListener('window:keydown', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent) {
    // No ejecutar si hay modales abiertos (evitar conflictos con modales hijos)
    const modalsOpen = document.querySelectorAll('.modal.show');
    if (modalsOpen.length > 0) {
      return;
    }

    switch (event.code) {
      case 'F1':
        event.preventDefault();
        this.handleF1Shortcut();
        break;
      case 'F2':
        event.preventDefault();
        this.handleF2Shortcut();
        break;
    }
  }

  handleF1Shortcut() {
    if (this.loading) return;

    if (
      this.transaction?.type?.fastPayment &&
      this.transactionMovement &&
      this.transactionMovement !== 'Stock' &&
      this.transactionMovement !== 'Producción'
    ) {
      this.openModal('charge', null, this.transaction.type.fastPayment as any);
    }
  }

  handleF2Shortcut() {
    if (this.loading) return;

    if (this.transactionMovement && this.transactionMovement !== 'Stock' && this.transactionMovement !== 'Producción') {
      this.openModal('charge');
    }
  }

  public toPrint(type: PrintType, data: {}, closeAfter = false): Promise<boolean> {
    this.loading = true;

    return new Promise((resolve) => {
      this._printService
        .toPrint(type, data)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (result: Blob | ApiResponse) => {
            if (!result) {
              this._toastService.showToast({ message: 'Error al generar el PDF' });
              this.finishPrint(closeAfter);
              resolve(false);
              return;
            }
            if (result instanceof Blob) {
              const blobUrl = URL.createObjectURL(result);
              this.printBlobUrl(blobUrl)
                .then(() => {
                  this.finishPrint(closeAfter);
                  resolve(true);
                })
                .catch(() => {
                  this._toastService.showToast({ message: 'Error al generar el PDF' });
                  this.finishPrint(closeAfter);
                  resolve(false);
                });
            } else {
              this._toastService.showToast(result);
              this.finishPrint(closeAfter);
              resolve(false);
            }
          },
          error: () => {
            this._toastService.showToast({ message: 'Error al generar el PDF' });
            this.finishPrint(closeAfter);
            resolve(false);
          },
        });
    });
  }

  private printBlobUrl(blobUrl: string): Promise<void> {
    this.printChain = this.printChain
      .then(() => {
        const dialogClosed = new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            resolve();
          };

          try {
            printJS({
              printable: blobUrl,
              type: 'pdf',
              onPrintDialogClose: finish,
              onError: () => finish(),
            });
          } catch {
            finish();
          }

          window.setTimeout(finish, 45000);
        });

        const minDelay = new Promise<void>((resolve) => {
          window.setTimeout(resolve, 1500);
        });

        return Promise.all([dialogClosed, minDelay]).then(() => {
          URL.revokeObjectURL(blobUrl);
        });
      })
      .catch(() => undefined);

    return this.printChain;
  }

  private finishPrint(closeAfter: boolean): void {
    this.loading = false;
    if (closeAfter) {
      this.backFinal();
    }
  }
}
