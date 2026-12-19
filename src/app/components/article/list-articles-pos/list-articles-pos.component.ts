import {
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnInit,
  Output,
  SimpleChanges,
  ViewEncapsulation,
} from '@angular/core';
import { Router } from '@angular/router';

import { NgbActiveModal, NgbAlertConfig } from '@ng-bootstrap/ng-bootstrap';

import { Config } from '../../../app.config';
import { MovementOfArticle } from '../../movement-of-article/movement-of-article';
import { Taxes } from '../../tax/taxes';
import { Transaction } from '../../transaction/transaction';
import { Article, Type } from '../article';

import { ArticleService } from '../../../core/services/article.service';

import { extractApiResult } from '@core/http';
import {
  ApiResponse,
  Category,
  CompanyType,
  PriceList,
  StockMovement,
  Structure,
  Tax,
  TaxBase,
  TransactionMovement,
  User,
  Utilization,
} from '@types';
import { AuthService } from 'app/core/services/auth.service';
import { ConfigService } from 'app/core/services/config.service';
import { PriceListArticleService } from 'app/core/services/price-list-article.service';
import { PriceListService } from 'app/core/services/price-list.service';
import { StructureService } from 'app/core/services/structure.service';
import { TaxService } from 'app/core/services/tax.service';
import { TransactionService } from 'app/core/services/transaction.service';
import { FilterPipe } from 'app/shared/pipes/filter.pipe';
import { first } from 'rxjs/operators';
import { RoundNumberPipe } from '../../../shared/pipes/round-number.pipe';

import { ToastService } from 'app/shared/components/toast/toast.service';
import { TranslateMePipe } from 'app/shared/pipes/translate-me';
@Component({
  selector: 'app-list-articles-pos',
  templateUrl: './list-articles-pos.component.html',
  styleUrls: ['./list-articles-pos.component.scss'],
  providers: [NgbAlertConfig, RoundNumberPipe, TranslateMePipe],
  encapsulation: ViewEncapsulation.None,
})
export class ListArticlesPosComponent implements OnInit, OnChanges {
  @Output() eventAddItem = new EventEmitter<{
    parent: MovementOfArticle;
    child: MovementOfArticle[];
  }>();
  @Input() areArticlesVisible: boolean = false;
  @Input() filterArticle: string = '';
  @Input() movementOfArticleOrigin: MovementOfArticle;
  @Input() transactionId: string;
  @Input() transaction: Transaction;
  @Input() loading: boolean = false;
  @Input() viewMode: 'grid' | 'list' = 'grid';
  identity: User;
  articles: Article[];
  alertMessage: string = '';
  userType: string = '';
  orderTerm: string[] = ['description'];
  propertyTerm: string;
  areFiltersVisible: boolean = false;
  itemsPerPage = 10;
  roundNumber = new RoundNumberPipe();
  articleType: Type;
  currentPage: number = 0;
  priceList: PriceList;
  database: string;
  filterPipe: FilterPipe = new FilterPipe();
  filteredArticles: Article[];
  private lastCategory: Category = null;
  config: Config;
  discountCompany: number = 0;
  discountCompanyGroup: number = 0;
  /** Precios fijos por artículo para lista manual (clave: articleId). */
  private manualPricesByArticleMap: Record<string, number> = {};

  constructor(
    private _articleService: ArticleService,
    private _router: Router,
    public activeModal: NgbActiveModal,
    public alertConfig: NgbAlertConfig,
    private _authService: AuthService,
    private _taxService: TaxService,
    private _configService: ConfigService,
    private _priceListService: PriceListService,
    private _priceListArticleService: PriceListArticleService,
    private _transactionService: TransactionService,
    public _structureService: StructureService,
    private _toastService: ToastService,
    public translatePipe: TranslateMePipe,
    private _cdr: ChangeDetectorRef
  ) {
    this.articles = new Array();
    this.filteredArticles = new Array();
  }

  async ngOnInit() {
    this.database = localStorage.getItem('company');
    let pathLocation: string[] = this._router.url.split('/');
    this.userType = pathLocation[1];

    await this._authService.getIdentity.pipe(first()).subscribe((identity) => {
      this.identity = identity;
    });

    await this._configService.getConfig.pipe(first()).subscribe((config) => {
      this.config = config;
    });

    if ((!this.transaction || !this.transaction._id || this.transaction._id === '') && this.transactionId) {
      await this.getTransaction().then(async (transaction) => {
        if (transaction) {
          this.transaction = transaction;
          await this.updatePriceList();
        }
      });
    } else {
      await this.updatePriceList();
    }

    if (this.transaction.company && this.transaction.company.discount > 0 && this.transaction.type.allowCompanyDiscount)
      this.discountCompany = this.transaction.company.discount;
    if (
      this.transaction.company &&
      this.transaction.company.group &&
      this.transaction.company.group.discount > 0 &&
      this.transaction.type.allowCompanyDiscount
    )
      this.discountCompanyGroup = this.transaction.company.group.discount;

    this.getArticles();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['transaction'] && !changes['transaction'].firstChange) {
      this.updatePriceList();
    }
  }

  private async updatePriceList(): Promise<void> {
    this.manualPricesByArticleMap = {};
    let listId: string | null = null;

    if (
      this.transaction &&
      this.transaction.company &&
      this.transaction.company.priceList &&
      this.transaction.company.type === CompanyType.Client
    ) {
      listId = this.transaction.company.priceList._id;
    } else if (this.transaction?.priceList?._id) {
      listId = this.transaction.priceList._id;
    }

    if (!listId) {
      this.priceList = null;
      return;
    }

    this.priceList = (await this.getPriceList(listId)) ?? null;

    if (this.priceList && (this.priceList as any).pricingMode === 'manual') {
      await this.refreshManualPricesMap(this.priceList._id);
    }
  }

  /**
   * Una sola consulta por lista: arma mapa artículo → precio manual.
   */
  private refreshManualPricesMap(priceListId: string): Promise<void> {
    return new Promise((resolve) => {
      this._priceListArticleService.getByPriceList(priceListId).subscribe({
        next: (res: any) => {
          const itemsCandidate = (extractApiResult(res) as any[]) ?? [];

          const map: Record<string, number> = {};
          if (Array.isArray(itemsCandidate)) {
            for (const it of itemsCandidate) {
              const artId =
                (typeof it.article === 'string' ? it.article : it.article?._id) || it.articleId || it.article_id;
              if (artId != null && it?.price != null && !isNaN(Number(it.price))) {
                map[String(artId)] = Number(it.price);
              }
            }
          }
          this.manualPricesByArticleMap = map;
          this._cdr.markForCheck();
          resolve();
        },
        error: () => resolve(),
      });
    });
  }

  private mergeManualPriceFromArticleResponse(priceListId: string, res: any): void {
    const itemsCandidate = (extractApiResult(res) as any[]) ?? [];

    if (!Array.isArray(itemsCandidate)) return;

    for (const it of itemsCandidate) {
      const plId =
        (typeof it.priceList === 'string' ? it.priceList : it.priceList?._id) ||
        it.priceListId ||
        it.price_list ||
        it.price_list_id;
      if (String(plId || '') !== String(priceListId)) continue;

      const artId = (typeof it.article === 'string' ? it.article : it.article?._id) || it.articleId || it.article_id;
      if (artId != null && it?.price != null && !isNaN(Number(it.price))) {
        this.manualPricesByArticleMap[String(artId)] = Number(it.price);
      }
    }
  }

  /**
   * Si el mapa masivo aún no tiene el artículo (race o ítem nuevo), consulta by-article.
   */
  private ensureManualPriceForArticle(priceListId: string, articleId: string): Promise<void> {
    if (this.manualPricesByArticleMap[articleId] != null) return Promise.resolve();

    return new Promise((resolve) => {
      this._priceListArticleService.getByArticle(articleId).subscribe({
        next: (res: any) => {
          this.mergeManualPriceFromArticleResponse(priceListId, res);
          this._cdr.markForCheck();
          resolve();
        },
        error: () => resolve(),
      });
    });
  }

  public getTransaction(): Promise<Transaction> {
    return new Promise<Transaction>((resolve, reject) => {
      this._transactionService.getTransaction(this.transactionId).subscribe(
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

  public getArticles(): void {
    this.loading = true;

    let match = {};

    match['$or'] = new Array();
    match['$or'].push({ type: Type.Final });
    match['$or'].push({ type: Type.Variant });
    match['$or'].push({ type: Type.RawMaterial });
    match['operationType'] = { $ne: 'D' };

    // ARMAMOS EL PROJECT SEGÚN DISPLAYCOLUMNS
    let project = {
      order: 1,
      type: 1,
      code: 1,
      barcode: 1,
      description: 1,
      posDescription: 1,
      costPrice: 1,
      salePrice: 1,
      picture: 1,
      category: 1,
      operationType: 1,
      allowSale: 1,
      allowPurchase: 1,
      'make._id': 1,
      'make.description': 1,
      'make.visibleSale': 1,
      favourite: 1,
      quantityPerMeasure: 1,
      isWeigth: 1,
      codeProvider: 1,
      containsStructure: 1,
    };

    if (
      this.transaction &&
      this.transaction.type &&
      this.transaction.type.transactionMovement === TransactionMovement.Sale
    ) {
      match['allowSale'] = true;
    }

    if (
      this.transaction &&
      this.transaction.type &&
      this.transaction.type.transactionMovement === TransactionMovement.Purchase
    ) {
      match['allowPurchase'] = true;
      project['codeProvider'] = 1;
    }

    if (
      this.transaction &&
      this.transaction.type &&
      this.transaction.type.transactionMovement === TransactionMovement.Stock
    ) {
      project['codeProvider'] = 1;
    }

    const userMakeIds = ((this.identity?.makes ?? []) as any[])
      .map((m) => (typeof m === 'string' ? m : m?._id))
      .filter(Boolean);

    if (userMakeIds.length > 0) {
      match['make._id'] = { $in: userMakeIds.map((id) => ({ $oid: id })) };
    }

    const sort = { order: 1, posDescription: 1, description: 1, favourite: -1 };
    this._articleService.getAll({ project, match, sort }).subscribe(
      (result) => {
        this.loading = false;
        if (result && result.result && result.result.length > 0) {
          this.articles = result.result;
        } else {
          this.articles = new Array();
        }

        // Si ya estamos mostrando artículos, re-aplicar último contexto (categoría/filtro)
        if (this.areArticlesVisible) {
          this.filterItem(null, this.lastCategory);
        }
      },
      (error) => {
        this.showMessage(error._body, 'danger', false);
        this.loading = false;
      }
    );
  }

  public appendArticle(article: Article): void {
    if (!article?._id) return;
    this.articles.push(article);
    this.filteredArticles.push(article);
  }

  public getRealPrice(article: Article): number {
    const quotation = this.transaction?.quotation ?? 1;

    if (this.priceList && (this.priceList as any).pricingMode === 'manual') {
      let price =
        this.manualPricesByArticleMap[article._id] != null && !isNaN(Number(this.manualPricesByArticleMap[article._id]))
          ? Number(this.manualPricesByArticleMap[article._id])
          : (article.salePrice ?? 0);

      if (article.currency && Config.currency && Config.currency._id !== article.currency._id) {
        return this.roundNumber.transform(price * quotation);
      }
      return this.roundNumber.transform(price);
    }

    let increasePrice: number = 0;
    if (this.priceList) {
      if (this.priceList.rules?.length > 0) {
        this.priceList.rules.forEach((rule) => {
          if (rule) {
            if (
              rule.category &&
              article.category &&
              rule.make &&
              article.make &&
              rule.category === article.category.toString() &&
              rule.make === article.make._id
            ) {
              increasePrice = rule.percentage + this.priceList.percentage;
            }
            if (rule.make && article.make && rule.category == null && rule.make === article.make._id) {
              increasePrice = rule.percentage + this.priceList.percentage;
            }
            if (
              rule.category &&
              article.category &&
              rule.make == null &&
              rule.category === article.category.toString()
            ) {
              increasePrice = rule.percentage + this.priceList.percentage;
            }
          }
        });
        if (increasePrice === 0) {
          increasePrice = this.priceList.percentage;
        }
      } else {
        increasePrice = this.priceList.percentage;
      }

      if (this.priceList.exceptions && this.priceList.exceptions.length > 0) {
        this.priceList.exceptions.forEach((exception) => {
          if (exception) {
            if (article && exception.article && exception.article === article._id) {
              increasePrice = exception.percentage;
            }
          }
        });
      }
    }

    increasePrice -= this.discountCompany;
    increasePrice -= this.discountCompanyGroup;

    if (this.priceList?.percentageType === 'margin') {
      return this.roundNumber.transform(article.costPrice + (article.costPrice * increasePrice) / 100);
    }

    return this.roundNumber.transform(article.salePrice + (article.salePrice * increasePrice) / 100);
  }

  public getPriceList(id: string): Promise<PriceList> {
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

  async addItem(articleSelected: Article, amount?: number, salePrice?: number, stockMovement?: StockMovement) {
    let err: boolean = false;

    return new Promise<MovementOfArticle>(async (resolve, reject) => {
      await this.getArticle(articleSelected._id).then(async (article) => {
        if (article) {
          let increasePrice = 0;
          let priceList: PriceList;
          if (
            (this.transaction &&
              this.transaction.company &&
              this.transaction.company.priceList &&
              this.transaction.company.type === CompanyType.Client) ||
            this.transaction.priceList
          ) {
            if (this.transaction && this.transaction.priceList) {
              priceList = await this.getPriceList(this.transaction.priceList._id);
            } else {
              priceList = await this.getPriceList(this.transaction.company.priceList._id);
            }
            if (priceList) {
              if ((priceList as any).pricingMode === 'manual') {
                await this.ensureManualPriceForArticle(priceList._id, article._id);
              }

              if (priceList?.rules?.length > 0) {
                priceList.rules.forEach((rule) => {
                  if (rule) {
                    if (
                      rule.category &&
                      article.category &&
                      rule.make &&
                      article.make &&
                      rule.category === article.category._id &&
                      rule.make === article.make._id
                    ) {
                      increasePrice = rule.percentage + priceList.percentage;
                    }
                    if (rule.make && article.make && rule.category == null && rule.make === article.make._id) {
                      increasePrice = rule.percentage + priceList.percentage;
                    }
                    if (
                      rule.category &&
                      article.category &&
                      rule.make == null &&
                      rule.category === article.category._id
                    ) {
                      increasePrice = rule.percentage + priceList.percentage;
                    }
                  }
                });
                if (increasePrice === 0) {
                  increasePrice = priceList.percentage;
                }
              } else {
                increasePrice = priceList.percentage;
              }

              if (priceList.exceptions && priceList.exceptions.length > 0) {
                priceList.exceptions.forEach((exception) => {
                  if (exception) {
                    if (article && exception.article && exception.article === article._id) {
                      increasePrice = exception.percentage;
                    }
                  }
                });
              }
            }
          }

          let movementOfArticle = new MovementOfArticle();
          movementOfArticle.article = article;
          movementOfArticle.code = article.code;
          movementOfArticle.codeSAT = article.codeSAT;
          movementOfArticle.description = article.description;
          movementOfArticle.observation = article.observation;
          movementOfArticle.make = article.make;
          movementOfArticle.category = article.category;
          movementOfArticle.barcode = article.barcode;
          movementOfArticle.transaction = this.transaction;
          movementOfArticle.modifyStock = this.transaction.type.modifyStock;
          movementOfArticle.op = Date.now() + Math.floor(Math.random() * 100000);
          movementOfArticle.deposit =
            (stockMovement ? stockMovement : this.transaction.type.stockMovement) === StockMovement.Transfer
              ? this.transaction.depositOrigin
              : this.transaction.depositDestination;

          if (this.movementOfArticleOrigin) {
            movementOfArticle.movementOrigin = this.movementOfArticleOrigin;
          }

          if (amount && amount > 0) movementOfArticle.amount = amount;
          movementOfArticle.stockMovement = stockMovement ? stockMovement : this.transaction.type.stockMovement;

          let quotation = 1;
          if (this.transaction.quotation) {
            quotation = this.transaction.quotation;
          }

          movementOfArticle.basePrice = this.roundNumber.transform(article.basePrice);

          if (article.currency && Config.currency && Config.currency._id !== article.currency._id) {
            movementOfArticle.basePrice = this.roundNumber.transform(movementOfArticle.basePrice * quotation);
          }

          if (
            this.transaction &&
            this.transaction.type &&
            this.transaction.type.transactionMovement === TransactionMovement.Sale
          ) {
            movementOfArticle.costPrice = this.roundNumber.transform(article.costPrice);
            movementOfArticle.markupPercentage = article.markupPercentage;
            movementOfArticle.markupPrice = this.roundNumber.transform(article.markupPrice);

            let baseSalePrice = article.salePrice ?? 0;
            if (priceList && (priceList as any).pricingMode === 'manual') {
              const mp = this.manualPricesByArticleMap[article._id];
              if (mp != null && !isNaN(Number(mp))) {
                baseSalePrice = Number(mp);
              }
            }
            if (salePrice) {
              baseSalePrice = salePrice;
            }

            movementOfArticle.unitPrice = this.roundNumber.transform(baseSalePrice / movementOfArticle.amount);
            movementOfArticle.salePrice = this.roundNumber.transform(baseSalePrice);

            if (article.currency && Config.currency && Config.currency._id !== article.currency._id) {
              movementOfArticle.unitPrice = this.roundNumber.transform(movementOfArticle.salePrice * quotation);
              movementOfArticle.salePrice = this.roundNumber.transform(movementOfArticle.salePrice * quotation);
            }

            if (
              priceList &&
              increasePrice != 0 &&
              priceList.percentageType === 'final' &&
              (priceList as any)?.pricingMode !== 'manual'
            ) {
              movementOfArticle.markupPrice = this.roundNumber.transform(
                movementOfArticle.markupPrice + (movementOfArticle.markupPrice * increasePrice) / 100
              );
              movementOfArticle.unitPrice = this.roundNumber.transform(
                movementOfArticle.unitPrice + (movementOfArticle.unitPrice * increasePrice) / 100
              );
              movementOfArticle.salePrice = this.roundNumber.transform(
                movementOfArticle.salePrice + (movementOfArticle.salePrice * increasePrice) / 100
              );
            }

            if (
              priceList &&
              increasePrice != 0 &&
              priceList?.percentageType === 'margin' &&
              (priceList as any)?.pricingMode !== 'manual'
            ) {
              movementOfArticle.markupPrice = this.roundNumber.transform(increasePrice);
              let aux = (movementOfArticle.costPrice * increasePrice) / 100;
              movementOfArticle.salePrice = this.roundNumber.transform(movementOfArticle.costPrice + aux);
              movementOfArticle.unitPrice = this.roundNumber.transform(
                movementOfArticle.salePrice / movementOfArticle.amount
              );
            }

            if (this.transaction.type.requestTaxes) {
              let taxes: Taxes[] = new Array();
              if (article.taxes) {
                let impInt = 0;
                for (const taxAux of article.taxes) {
                  if (taxAux.percentage === 0) {
                    impInt = this.roundNumber.transform(taxAux.taxAmount * movementOfArticle.amount, 4);
                  }
                }
                for (let taxAux of article.taxes) {
                  let tax: Taxes = new Taxes();
                  if (taxAux.tax && taxAux.tax._id) {
                    tax.tax = taxAux.tax;
                  } else if (taxAux.tax && typeof taxAux.tax === 'string' && taxAux.tax != '') {
                    await this.getTaxes({
                      _id: { $oid: taxAux.tax },
                      operationType: { $ne: 'D' },
                    }).then((taxes) => {
                      if (taxes && taxes.length > 0) {
                        tax.tax = taxes[0];
                      } else {
                        err = true;
                        this.showMessage('Error interno de la aplicación, comunicarse con Soporte.', 'danger', false);
                      }
                    });
                  } else if (taxAux.tax === null) {
                    err = true;
                    this.showMessage('Error interno de la aplicación, comunicarse con Soporte.', 'danger', false);
                  }
                  tax.percentage = this.roundNumber.transform(taxAux.percentage);
                  if (tax.tax && tax.tax.taxBase === TaxBase.Neto) {
                    const lineTotal = this.roundNumber.transform(
                      movementOfArticle.unitPrice * movementOfArticle.amount
                    );
                    tax.taxBase = this.roundNumber.transform((lineTotal - impInt) / (tax.percentage / 100 + 1), 4);
                  } else {
                    tax.taxBase = this.roundNumber.transform(taxAux.taxBase * movementOfArticle.amount);
                  }
                  if (taxAux.percentage === 0) {
                    tax.taxAmount = this.roundNumber.transform(taxAux.taxAmount * movementOfArticle.amount, 4);
                  } else {
                    tax.taxAmount = this.roundNumber.transform((tax.taxBase * tax.percentage) / 100, 4);
                  }
                  taxes.push(tax);
                }
              }
              movementOfArticle.taxes = taxes;
            }
          } else {
            movementOfArticle.markupPercentage = 0;
            movementOfArticle.markupPrice = 0;

            let taxedAmount = movementOfArticle.basePrice;
            movementOfArticle.costPrice = 0;

            if (this.transaction.type.requestTaxes) {
              let taxes: Taxes[] = new Array();
              if (article.taxes) {
                for (let taxAux of article.taxes) {
                  if (taxAux.tax && taxAux.tax._id) {
                    taxAux.tax = taxAux.tax;
                  } else if (taxAux.tax && typeof taxAux.tax === 'string' && taxAux.tax != '') {
                    await this.getTaxes({
                      _id: { $oid: taxAux.tax },
                      operationType: { $ne: 'D' },
                    }).then((taxes) => {
                      if (taxes && taxes.length > 0) {
                        taxAux.tax = taxes[0];
                      } else {
                        err = true;
                        this.showMessage('Error interno de la aplicación, comunicarse con Soporte.', 'danger', false);
                      }
                    });
                  } else if (taxAux.tax === null) {
                    err = true;
                    this.showMessage('Error interno de la aplicación, comunicarse con Soporte.', 'danger', false);
                  }
                  taxAux.taxBase = this.roundNumber.transform(taxedAmount);
                  if (taxAux.percentage !== 0) {
                    taxAux.taxAmount = this.roundNumber.transform((taxAux.taxBase * taxAux.percentage) / 100);
                  }
                  taxes.push(taxAux);
                  movementOfArticle.costPrice += taxAux.taxAmount;
                }
                movementOfArticle.taxes = taxes;
              }
            }
            movementOfArticle.costPrice += this.roundNumber.transform(taxedAmount);
            movementOfArticle.unitPrice = movementOfArticle.basePrice;
            movementOfArticle.salePrice = movementOfArticle.costPrice;
          }
          this.areArticlesVisible = true;
          if (!err) {
            resolve(movementOfArticle);
          }
        }
      });
    });
  }

  async getStructureForStock(articleSelected: Article, amount?: number, salePrice?: number) {
    this.loading = true;
    if (articleSelected && articleSelected?.containsStructure) {
      // FILTRAMOS LA CONSULTA
      let match = {
        operationType: { $ne: 'D' },
        parent: { $oid: articleSelected._id },
        optional: false,
      };

      // ARMAMOS EL PROJECT SEGÚN DISPLAYCOLUMNS
      let project = {
        _id: 1,
        parent: 1,
        'child._id': 1,
        optional: 1,
        utilization: 1,
        quantity: 1,
        operationType: 1,
      };

      this._structureService.getAll({ project, match, sort: {} }).subscribe(
        async (result) => {
          this.loading = false;

          let parent: MovementOfArticle;
          let child: MovementOfArticle[] = new Array();
          if (result && result.result.length > 0) {
            let structures: Structure[] = result.result;
            parent = await this.addItem(articleSelected, amount, salePrice);
            if (structures.length > 0) {
              for (const struct of structures) {
                if (
                  struct.utilization == Utilization.Production &&
                  this.transaction?.type?.transactionMovement == TransactionMovement.Production
                ) {
                  child.push(await this.addItem(struct.child, struct.quantity, null, StockMovement.Outflows));
                }

                if (
                  struct.utilization == Utilization.Sale &&
                  this.transaction?.type?.transactionMovement == TransactionMovement.Sale
                ) {
                  child.push(await this.addItem(struct.child, struct.quantity));
                }
              }
            }

            this.eventAddItem.emit({ parent, child });
          }
        },
        (error) => {
          this.showMessage(error._body, 'danger', false);
          this.loading = false;
        }
      );
    } else {
      let parent: MovementOfArticle;
      let child: MovementOfArticle[] = new Array();
      parent = await this.addItem(articleSelected, amount, salePrice);
      this.eventAddItem.emit({ parent, child });
    }
  }

  public getTaxes(match: {} = {}): Promise<Tax[]> {
    return new Promise<Tax[]>((resolve) => {
      this._taxService
        .getAll({
          project: {
            _id: 1,
            operationType: 1,
            taxBase: 1,
            percentage: 1,
          },
          match,
        })
        .subscribe(
          (result) => {
            if (!result.result || result.result.length === 0) {
              if (result.message && result.message !== '') this.showMessage(result.message, 'info', true);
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

  public getArticle(articleId: string): Promise<Article> {
    return new Promise<Article>((resolve, reject) => {
      this._articleService.getArticleObjById(articleId).subscribe(
        (result) => {
          if (!result.result) {
            if (result && result.result && !result.result.length)
              this.showMessage(result.error.message, 'danger', false);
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

  /** Tipos de artículo visibles/seleccionables en el listado POS. */
  private isPosListableType(type: Type | string): boolean {
    return type === Type.Final || type === Type.RawMaterial;
  }

  private filterPosListableArticles(articles: Article[]): Article[] {
    return (articles || []).filter((art) => this.isPosListableType(art.type));
  }

  async filterItem(article?: Article, category?: Category) {
    this.lastCategory = category ?? null;
    let isCodePrefix: boolean = false;

    // GUARDAMOS LE CÓDIGO ORIGINAL PARA LOS PESABLES
    let originalFilter: string = this.filterArticle;

    // CORTAMOS EL CÓDIGO SI ES PESABLE
    if (
      this.transaction &&
      this.transaction.type.transactionMovement === TransactionMovement.Sale &&
      this.config.tradeBalance.codePrefix &&
      this.config.tradeBalance.codePrefix !== 0
    ) {
      if (
        this.filterArticle.slice(0, this.config.tradeBalance.codePrefix.toString().length) ===
        this.config.tradeBalance.codePrefix.toString()
      ) {
        this.filterArticle = this.padNumber(
          this.filterArticle.slice(
            this.config.tradeBalance.codePrefix.toString().length,
            originalFilter.length -
              this.config.tradeBalance.numberOfDecimals -
              this.config.tradeBalance.numberOfQuantity -
              this.config.tradeBalance.numberOfIntegers -
              1
          ),
          this.config.tradeBalance.numberOfCode
        );
        isCodePrefix = true;
      }
    }
    // FILTRA DENTRO DE LA CATEGORIA SI EXISTE
    if (article) {
      // CORTAMOS EL CÓDIGO SI MANDA CANTIDAD *
      let amount = 1;
      if (this.filterArticle && this.filterArticle !== '' && this.filterArticle.slice(0, 1) === '*') {
        amount = parseFloat(this.filterArticle.slice(1, this.filterArticle.length));
      }
      await this.getStructureForStock(article, amount);
    } else if (category) {
      this.filteredArticles = this.filterPipe.transform(this.articles, category._id, 'category');
      this.filteredArticles = this.filterPosListableArticles(this.filteredArticles);
      if (this.filterArticle && this.filterArticle !== '') {
        this.filteredArticles = this.filterPipe.transform(this.filteredArticles, this.filterArticle);
      }
    } else if (this.filterArticle && this.filterArticle !== '') {
      this.filteredArticles = this.filterPipe.transform(this.articles, this.filterArticle);

      if (this.filteredArticles && this.filteredArticles.length > 0 && this.articles && this.articles.length >= 1) {
        this.hideMessage();

        let count = 1;

        if (this.filteredArticles.length === 1) {
          article = this.filteredArticles[0];
        } else if (this.filteredArticles.length > 1) {
          count = 0;
          for (let art of this.filteredArticles) {
            if (this.isPosListableType(art.type)) {
              if (
                isCodePrefix &&
                this.padNumber(art.code, this.config.tradeBalance.numberOfCode) ===
                  this.padNumber(this.filterArticle, this.config.tradeBalance.numberOfCode)
              ) {
                count++;
                article = art;
              } else if (!isCodePrefix) {
                count++;
                article = art;
              }
            }
          }
        }
        if (
          count === 1 &&
          this.filterArticle &&
          ((article && article.barcode && article.barcode === this.filterArticle) ||
            (article.description && article.description.toUpperCase() === this.filterArticle.toUpperCase()) ||
            (article.posDescription && article.posDescription.toUpperCase() === this.filterArticle.toUpperCase()) ||
            (article.code && article.code === this.filterArticle))
        ) {
          this.filterArticle = '';
          if (
            this.transaction.type.transactionMovement === TransactionMovement.Sale &&
            isCodePrefix &&
            article.isWeigth
          ) {
            let wholePart = originalFilter.slice(
              originalFilter.length -
                this.config.tradeBalance.numberOfDecimals -
                this.config.tradeBalance.numberOfIntegers -
                1,
              originalFilter.length -
                this.config.tradeBalance.numberOfDecimals -
                this.config.tradeBalance.numberOfIntegers -
                1 +
                this.config.tradeBalance.numberOfIntegers
            );
            let decimalPart = originalFilter.slice(
              originalFilter.length - this.config.tradeBalance.numberOfDecimals - 1,
              originalFilter.length - 1
            );
            let salePrice = parseFloat(wholePart + '.' + decimalPart);
            if (!article.isWeigth) {
              salePrice = article.salePrice;
            }
            let amount = 1;
            if (this.config.tradeBalance.numberOfQuantity && this.config.tradeBalance.numberOfQuantity != 0) {
              // for ajonjoli
              wholePart = originalFilter.substring(
                this.config.tradeBalance.codePrefix.toString().length + this.config.tradeBalance.numberOfCode,
                this.config.tradeBalance.codePrefix.toString().length +
                  this.config.tradeBalance.numberOfCode +
                  this.config.tradeBalance.numberOfQuantity
              );

              amount = parseFloat(wholePart + '.' + decimalPart);

              if (article.quantityPerMeasure > 1) {
                amount = amount * article.quantityPerMeasure;
              }

              salePrice = article.salePrice * amount;

              /*
                amount = parseInt(originalFilter.slice(
                    this.config.tradeBalance.codePrefix.toString().length + article.code.length,
                    this.config.tradeBalance.codePrefix.toString().length + article.code.length + this.config.tradeBalance.numberOfQuantity)
                );
                amount = amount / article.quantityPerMeasure;
              */
            }
            await this.getStructureForStock(article, amount, salePrice);
          } else {
            await this.getStructureForStock(article);
          }
        } else {
          this.filteredArticles = this.filterPosListableArticles(this.filteredArticles);
          this.eventAddItem.emit(null);
        }
      } else {
        this.filteredArticles = this.filterPosListableArticles(this.filteredArticles);
        this._toastService.showToast({
          type: 'warning',
          message: 'No se encontro ningun producto.',
        });
        this.beep();
        this.eventAddItem.emit(null);
      }
    } else {
      // Sin filtro y sin categoría: mostrar artículos Final y Materia Prima
      this.filteredArticles = this.filterPosListableArticles(this.articles);
      this.eventAddItem.emit(null);
    }
  }

  public getListPrice(article: Article): number {
    if (!this.transaction?.type?.showPrices) return null;

    // Compra/Stock/etc: mostramos costPrice
    if (this.transaction?.type?.transactionMovement?.toString() !== 'Venta') {
      return article?.costPrice ?? null;
    }

    // Venta: precio con descuentos de compañía/grupo (mismo criterio que el grid actual)
    const salePrice = article?.salePrice ?? null;
    if (salePrice === null) return null;

    return salePrice - (salePrice * this.discountCompany) / 100 - (salePrice * this.discountCompanyGroup) / 100;
  }

  beep() {
    var snd = new Audio(
      'data:audio/wav;base64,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qJrx4KOQjahZxWbcZgztj2c49nKmkId44S71j0c8eV9yDK6uPRzx5X18eDvjvQ6yKo9ZSS6l//8elePK/Lf//IInrOF/FvDoADYAGBMGb7FtErm5MXMlmPAJQVgWta7Zx2go+8xJ0UiCb8LHHdftWyLJE0QIAIsI+UbXu67dZMjmgDGCGl1H+vpF4NSDckSIkk7Vd+sxEhBQMRU8j/12UIRhzSaUdQ+rQU5kGeFxm+hb1oh6pWWmv3uvmReDl0UnvtapVaIzo1jZbf/pD6ElLqSX+rUmOQNpJFa/r+sa4e/pBlAABoAAAAA3CUgShLdGIxsY7AUABPRrgCABdDuQ5GC7DqPQCgbbJUAoRSUj+NIEig0YfyWUho1VBBBA//uQZB4ABZx5zfMakeAAAAmwAAAAF5F3P0w9GtAAACfAAAAAwLhMDmAYWMgVEG1U0FIGCBgXBXAtfMH10000EEEEEECUBYln03TTTdNBDZopopYvrTTdNa325mImNg3TTPV9q3pmY0xoO6bv3r00y+IDGid/9aaaZTGMuj9mpu9Mpio1dXrr5HERTZSmqU36A3CumzN/9Robv/Xx4v9ijkSRSNLQhAWumap82WRSBUqXStV/YcS+XVLnSS+WLDroqArFkMEsAS+eWmrUzrO0oEmE40RlMZ5+ODIkAyKAGUwZ3mVKmcamcJnMW26MRPgUw6j+LkhyHGVGYjSUUKNpuJUQoOIAyDvEyG8S5yfK6dhZc0Tx1KI/gviKL6qvvFs1+bWtaz58uUNnryq6kt5RzOCkPWlVqVX2a/EEBUdU1KrXLf40GoiiFXK///qpoiDXrOgqDR38JB0bw7SoL+ZB9o1RCkQjQ2CBYZKd/+VJxZRRZlqSkKiws0WFxUyCwsKiMy7hUVFhIaCrNQsKkTIsLivwKKigsj8XYlwt/WKi2N4d//uQRCSAAjURNIHpMZBGYiaQPSYyAAABLAAAAAAAACWAAAAApUF/Mg+0aohSIRobBAsMlO//Kk4soosy1JSFRYWaLC4qZBYWFRGZdwqKiwkNBVmoWFSJkWFxX4FFRQWR+LsS4W/rFRb/////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////VEFHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAU291bmRib3kuZGUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMjAwNGh0dHA6Ly93d3cuc291bmRib3kuZGUAAAAAAAAAACU='
    );
    snd.play();
  }
  public padNumber(n, length) {
    n = n.toString();
    while (n.length < length) n = '0' + n;
    return n;
  }

  public showMessage(message: string, type: string, dismissible: boolean): void {
    this.alertMessage = message;
    this.alertConfig.type = type;
    this.alertConfig.dismissible = dismissible;
  }

  public hideMessage(): void {
    this.alertMessage = '';
  }

  public onImageError(event: any): void {
    // Cuando la imagen no se puede cargar, cambiar a la imagen por defecto
    event.target.src = './../../../assets/img/default.jpg';
  }

  /**
   * Limpia el filtro de artículos y muestra todos los artículos disponibles
   */
  public clearFilter(): void {
    this.filterArticle = '';
    this.filteredArticles = this.filterPosListableArticles(this.articles);
    this.hideMessage();
  }
}
