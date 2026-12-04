import { Component, EventEmitter, HostListener, Input, OnInit } from '@angular/core';
import { Router } from '@angular/router';

import { CancellationTypeService } from '../../../core/services/cancellation-type.service';

import { CancellationType } from '@types';

import { NgbActiveModal, NgbAlertConfig } from '@ng-bootstrap/ng-bootstrap';
import { ApiResponse, TaxBase, TransactionMovement, TransactionType } from '@types';
import { Config } from 'app/app.config';
import { MovementOfArticle, MovementOfArticleStatus } from 'app/components/movement-of-article/movement-of-article';
import { MovementOfCancellation } from 'app/components/movement-of-cancellation/movement-of-cancellation';
import { MovementOfCash } from 'app/components/movement-of-cash/movement-of-cash';
import { Taxes } from 'app/components/tax/taxes';
import { Transaction, TransactionState } from 'app/components/transaction/transaction';
import { BranchService } from 'app/core/services/branch.service';
import { MovementOfArticleService } from 'app/core/services/movement-of-article.service';
import { MovementOfCancellationService } from 'app/core/services/movement-of-cancellation.service';
import { MovementOfCashService } from 'app/core/services/movement-of-cash.service';
import { TransactionTypeService } from 'app/core/services/transaction-type.service';
import { TransactionService } from 'app/core/services/transaction.service';
import { ToastService } from 'app/shared/components/toast/toast.service';
import { RoundNumberPipe } from 'app/shared/pipes/round-number.pipe';
import { TranslateMePipe } from 'app/shared/pipes/translate-me';

@Component({
  selector: 'app-cancellation-types-automatic',
  templateUrl: './cancellation-types-automatic.component.html',
  providers: [NgbAlertConfig, TranslateMePipe],
})
export class CancellationTypeAutomaticComponent implements OnInit {
  @Input() transactionId: string;
  public transaction: Transaction;
  public alertMessage: string = '';
  public userType: string;
  public cancellationTypes: CancellationType[];
  public movementsOfArticles: MovementOfArticle[];
  public movementsOfCashes: MovementOfCash[];
  public orderTerm: string[] = ['-origin'];
  public propertyTerm: string;
  public areFiltersVisible: boolean = false;
  public loading: boolean = false;
  public focusEvent = new EventEmitter<boolean>();
  public roundNumber: RoundNumberPipe = new RoundNumberPipe();
  public cancellationTypeSelected: CancellationType;

  constructor(
    public alertConfig: NgbAlertConfig,
    private _cancellationTypeService: CancellationTypeService,
    public _transactionService: TransactionService,
    public _movementOfArticleService: MovementOfArticleService,
    public _movementOfCashService: MovementOfCashService,
    private _router: Router,
    public activeModal: NgbActiveModal,
    private _transactionTypeService: TransactionTypeService,
    private _branchService: BranchService,
    private _movementOfCancellationService: MovementOfCancellationService,
    private _toastService: ToastService,
    public translatePipe: TranslateMePipe
  ) {
    this.cancellationTypes = new Array();
  }

  ngOnInit() {
    let pathLocation: string[] = this._router.url.split('/');
    this.userType = pathLocation[1];
    if (this.transactionId) {
      this.getTransaction(this.transactionId);
    }
  }

  public async getTransaction(transactionId) {
    this.loading = true;

    this._transactionService.getTransaction(transactionId).subscribe(
      async (result) => {
        if (!result.transaction) {
          this.showMessage(result.message, 'danger', false);
          this.loading = false;
        } else {
          this.hideMessage();
          this.transaction = result.transaction;
          this.transaction.totalPrice = this.roundNumber.transform(this.transaction.totalPrice);
          this.movementsOfArticles = await this.getMovementsOfArticles();
          this.movementsOfCashes = await this.getMovementsOfCashes(this.transaction._id);
          this.getCancellationTypes();
        }
        this.loading = false;
      },
      (error) => {
        this.showMessage(error._body, 'danger', false);
        this.loading = false;
      }
    );
  }

  public getMovementsOfArticles(): Promise<MovementOfArticle[]> {
    return new Promise<MovementOfArticle[]>((resolve) => {
      this.loading = true;

      this._movementOfArticleService
        .getAll({
          project: {
            transaction: 1,
            operationType: 1,
            code: 1,
            codeSAT: 1,
            description: 1,
            observation: 1,
            basePrice: 1,
            costPrice: 1,
            unitPrice: 1,
            markupPercentage: 1,
            markupPrice: 1,
            discountRate: 1,
            discountAmount: 1,
            transactionDiscountAmount: 1,
            salePrice: 1,
            roundingAmount: 1,
            amount: 1,
            notes: 1,
            printIn: 1,
            printed: 1,
            status: 1,
            barcode: 1,
            measure: 1,
            quantityMeasure: 1,
            modifyStock: 1,
            stockMovement: 1,
            movementParent: 1,
            isOptional: 1,
            'make._id': 1,
            'category._id': 1,
            'article._id': 1,
            'article.basePrice': 1,
            'article.costPrice': 1,
            'article.currency._id': 1,
            'article.taxes': 1,
            taxes: 1,
          },
          match: {
            transaction: { $oid: this.transaction._id },
            operationType: { $ne: 'D' },
          },
        })
        .subscribe(
          (result) => {
            this.loading = false;
            resolve(result?.status === 200 && Array.isArray(result.result) ? result.result : []);
          },
          (error) => {
            this.loading = false;
            this.showMessage(error._body, 'danger', false);
            resolve([]);
          }
        );
    });
  }

  public getMovementsOfCashes(transactionId: string): Promise<MovementOfCash[]> {
    return new Promise<MovementOfCash[]>((resolve) => {
      this.loading = true;

      this._movementOfCashService
        .getAll({
          project: {
            _id: 1,
            date: 1,
            expirationDate: 1,
            statusCheck: 1,
            discount: 1,
            surcharge: 1,
            commissionAmount: 1,
            administrativeExpenseAmount: 1,
            otherExpenseAmount: 1,
            quota: 1,
            capital: 1,
            interestPercentage: 1,
            interestAmount: 1,
            taxPercentage: 1,
            taxAmount: 1,
            amountPaid: 1,
            amountDiscount: 1,
            balanceCanceled: 1,
            cancelingTransaction: 1,
            observation: 1,
            type: 1,
            transaction: 1,
            cashBox: 1,
            receiver: 1,
            number: 1,
            bank: 1,
            titular: 1,
            CUIT: 1,
            deliveredBy: 1,
            paymentChange: 1,
            currencyValues: 1,
            status: 1,
            transactionEndDate: 1,
            company: 1,
            movement: 1,
            transactionType: 1,
            operationType: 1,
          },
          match: {
            transaction: { $oid: transactionId },
            operationType: { $ne: 'D' },
          },
        })
        .subscribe(
          (result) => {
            this.loading = false;
            resolve(Array.isArray(result?.result) ? result.result : []);
          },
          () => {
            this.loading = false;
            resolve([]);
          }
        );
    });
  }

  public getCancellationTypes(): void {
    this.loading = true;

    this._cancellationTypeService
      .getAll({
        project: {
          _id: 1,
          'origin._id': 1,
          'origin.operationType': 1,
          'destination._id': 1,
          'destination.name': 1,
          'destination.operationType': 1,
          operationType: 1,
          requestAutomatic: 1,
          modifyBalance: 1,
          requestCompany: 1,
          requestStatusOrigin: 1,
          stateOrigin: 1,
          updatePrices: 1,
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
          if (result?.status === 200 && Array.isArray(result.result) && result.result.length > 0) {
            this.cancellationTypes = result.result;
          }
          this.loading = false;
        },
        (error) => {
          this.showMessage(error._body, 'danger', false);
          this.loading = false;
        }
      );
  }

  public async finishSelection() {
    try {
      this.loading = true;
      if (!this.cancellationTypeSelected) {
        this.activeModal.close();
      } else {
        // CAMBIAMOS EL TIPO
        let match = {
          _id: { $oid: this.cancellationTypeSelected.destination._id },
        };
        let transactionType: TransactionType = await this.getTransactionType(match);
        // CAMBIAMOS DATOS NECESARIO
        let transactionDestination: Transaction = new Transaction();
        transactionDestination = Object.assign(transactionDestination, this.transaction);
        transactionDestination._id = '';
        transactionDestination.type = transactionType;
        transactionDestination.branchOrigin = this.transaction.branchOrigin;
        transactionDestination.branchDestination = this.transaction.branchDestination;
        const branchId = this.transaction.branchOrigin?._id || this.transaction.branch?._id;
        transactionDestination.branch = (await this.hydrateBranch(branchId)) || this.transaction.branch;
        transactionDestination.state = TransactionState.Pending;
        transactionDestination.balance = 0;
        transactionDestination.transport = this.transaction.transport;
        transactionDestination.observation = this.transaction.observation;
        transactionDestination.declaredValue = this.transaction.declaredValue;
        transactionDestination.package = this.transaction.package;
        transactionDestination.discountAmount = this.transaction.discountAmount;
        transactionDestination.discountPercent = this.transaction.discountPercent;
        transactionDestination.orderNumber = this.transaction.orderNumber;
        if (this.transaction.table) {
          transactionDestination.table = this.transaction.table;
        }
        transactionDestination.CAE = null;
        transactionDestination.CAEExpirationDate = null;

        if (transactionDestination.type.fixedOrigin && transactionDestination.type.fixedOrigin !== 0) {
          transactionDestination.origin = transactionDestination.type.fixedOrigin;
        }

        if (transactionDestination.type.fixedLetter && transactionDestination.type.fixedLetter !== '') {
          transactionDestination.letter = transactionDestination.type.fixedLetter;
        }

        // CONSULTAR ULTIMA TRANSACCIÓN PARA ENUMARAR LA SIGUIENTE
        transactionDestination.number = await this.getNextTransactionNumber(
          transactionDestination.type._id,
          transactionDestination.origin,
          transactionDestination.letter
        );
        transactionDestination = await this.saveTransaction(transactionDestination);
        // SI REQUIERE ARTÍCULOS REASIGNAMOS ARTÍCULOS A LA TRANSACCIÓN DESTINO
        if (transactionDestination.type.requestArticles && this.transaction.type.requestArticles) {
          await this.copyMovementsOfArticles(transactionDestination);
        }

        if (transactionDestination.type.requestPaymentMethods && this.transaction.type.requestPaymentMethods) {
          await this.copyMovementsOfCashes(transactionDestination);
        }

        let movementOfCancellation: MovementOfCancellation = new MovementOfCancellation();
        movementOfCancellation.transactionOrigin = this.transaction;
        movementOfCancellation.transactionDestination = transactionDestination;
        movementOfCancellation.balance = transactionDestination.totalPrice;
        movementOfCancellation.type = this.cancellationTypeSelected;
        await this.saveMovementOfCancellation(movementOfCancellation);
        this.transaction.state = this.cancellationTypeSelected.stateOrigin;
        if (this.cancellationTypeSelected.modifyBalance) this.transaction.balance = 0;
        this.transaction = await this.updateTransaction(this.transaction);
        this.activeModal.close({ transaction: transactionDestination });
      }
    } catch (error) {
      this._toastService.showToast(error);
    }
  }

  public updateTransaction(transaction: Transaction): Promise<Transaction> {
    return new Promise<Transaction>((resolve, reject) => {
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

  public saveMovementOfCancellation(movementOfCancellation: MovementOfCancellation): Promise<MovementOfCancellation> {
    return new Promise<MovementOfCancellation>((resolve, reject) => {
      this._movementOfCancellationService.save([movementOfCancellation]).subscribe(
        async (result) => {
          if (result.result.length > 0) {
            resolve(result.result[0]);
          } else reject(result);
        },
        (error) => reject(error)
      );
    });
  }

  public async copyMovementsOfArticles(transaction: Transaction): Promise<boolean> {
    return new Promise<boolean>(async (resolve, reject) => {
      try {
        if (this.movementsOfArticles && this.movementsOfArticles.length > 0) {
          for (let movOfArt of this.movementsOfArticles) {
            let mov = new MovementOfArticle();
            mov = Object.assign(mov, movOfArt);
            mov.transaction = transaction;
            mov.quantityForStock = 0;
            mov.discountAmount = movOfArt.discountAmount;
            mov.discountRate = movOfArt.discountRate;
            mov.transactionDiscountAmount = movOfArt.transactionDiscountAmount;
            mov.status = MovementOfArticleStatus.Ready;
            mov.stockMovement = transaction.type.stockMovement;
            if (this.transaction.type.requestTaxes && !transaction.type.requestTaxes) {
              mov.costPrice = movOfArt.costPrice;
              mov.salePrice = movOfArt.salePrice;
              let taxes: Taxes[] = new Array();
              if (mov.article && mov.article.taxes && mov.article.taxes.length > 0) {
                for (let taxAux of mov.article.taxes) {
                  let tax: Taxes = new Taxes();
                  tax.percentage = this.roundNumber.transform(taxAux.percentage);
                  tax.tax = taxAux.tax;
                  if (tax.tax.taxBase == TaxBase.Neto) {
                    tax.taxBase = this.roundNumber.transform(mov.salePrice);
                  }
                  if (tax.percentage === 0) {
                    tax.taxAmount = this.roundNumber.transform(tax.taxAmount * mov.amount);
                  } else {
                    tax.taxAmount = this.roundNumber.transform((tax.taxBase * tax.percentage) / 100);
                  }
                  mov.salePrice += tax.taxAmount;
                  taxes.push(tax);
                }
              }
              mov.taxes = taxes;

              mov.unitPrice = mov.salePrice / mov.amount;
              mov.markupPrice = this.roundNumber.transform(mov.salePrice - mov.costPrice);
              mov.markupPercentage = this.roundNumber.transform((mov.markupPrice / mov.costPrice) * 100, 3);
              mov.roundingAmount = movOfArt.roundingAmount;
              mov.taxes = [];
            } else {
              if (this.transaction.type.requestTaxes && transaction.type.requestTaxes) {
                mov.taxes = movOfArt.taxes;
              } else {
                mov.taxes = [];
              }
              mov.costPrice = movOfArt.costPrice;
              mov.unitPrice = movOfArt.unitPrice;
              mov.markupPercentage = movOfArt.markupPercentage;
              mov.markupPrice = movOfArt.markupPrice;
              mov.salePrice = movOfArt.salePrice;
              mov.roundingAmount = movOfArt.roundingAmount;
            }
            if (transaction.type.transactionMovement === TransactionMovement.Sale) {
              mov = this.recalculateSalePrice(mov, transaction);
            } else {
              mov = this.recalculateCostPrice(mov, transaction);
            }
            if (!transaction.type.requestTaxes) {
              mov.taxes = [];
            }
            mov.transaction = new Transaction();
            mov.transaction._id = transaction._id;
            await this.updateMovementOfArticle(mov);
          }
        }
        resolve(true);
      } catch (error) {
        reject(error);
      }
    });
  }

  public updateMovementOfArticle(movementOfArticle: MovementOfArticle): Promise<MovementOfArticle> {
    return new Promise<MovementOfArticle>((resolve, reject) => {
      this._movementOfArticleService.updateMovementOfArticle(movementOfArticle).subscribe(
        (result) => {
          if (result?.movementOfArticle) {
            resolve(result.movementOfArticle);
          } else {
            reject(result);
          }
        },
        (error) => reject(error)
      );
    });
  }
  public async copyMovementsOfCashes(transaction: Transaction): Promise<boolean> {
    return new Promise<boolean>(async (resolve, reject) => {
      try {
        if (this.movementsOfCashes && this.movementsOfCashes.length > 0) {
          for (let movOfCash of this.movementsOfCashes) {
            let mov = new MovementOfCash();
            Object.assign(mov, movOfCash);
            mov.transaction = transaction;
            await this.updateMovementOfCash(mov);
          }
        }
        resolve(true);
      } catch (error) {
        reject(error);
      }
    });
  }

  public updateMovementOfCash(movementOfCash: MovementOfCash): Promise<MovementOfCash> {
    return new Promise<MovementOfCash>((resolve, reject) => {
      this._movementOfCashService.update(movementOfCash).subscribe(
        async (result: ApiResponse) => {
          if (result.status === 200) {
            resolve(result.result);
          } else reject(result);
        },
        (error) => reject(error)
      );
    });
  }

  public recalculateCostPrice(movementOfArticle: MovementOfArticle, transaction: Transaction): MovementOfArticle {
    // ADVERTENCIA, EL UNIT PRICE NO SE RECALCULA CON EL DESCUENTO DE LA transaction PARA QUE EL DESCUENTO DE LA transaction CANCELADA PASE A LA transaction CANCELATORIA
    movementOfArticle.basePrice = this.roundNumber.transform(movementOfArticle.unitPrice * movementOfArticle.amount);
    movementOfArticle.markupPrice = 0.0;
    movementOfArticle.markupPercentage = 0.0;

    let taxedAmount = movementOfArticle.basePrice;
    movementOfArticle.costPrice = 0;

    if (transaction.type.requestTaxes) {
      if (movementOfArticle.article && movementOfArticle.article.taxes && movementOfArticle.article.taxes.length > 0) {
        let taxes: Taxes[] = new Array();
        for (let articleTax of movementOfArticle.taxes) {
          if (articleTax.tax.taxBase === TaxBase.Neto) {
            articleTax.taxBase = taxedAmount;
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
          movementOfArticle.costPrice += articleTax.taxAmount;
        }
        movementOfArticle.taxes = taxes;
      }
    }
    movementOfArticle.costPrice += this.roundNumber.transform(taxedAmount);
    movementOfArticle.salePrice = movementOfArticle.costPrice + movementOfArticle.roundingAmount;

    return movementOfArticle;
  }

  // EL IMPUESTO VA SOBRE EL ARTICULO Y NO SOBRE EL MOVIMIENTO
  public recalculateSalePrice(movementOfArticle: MovementOfArticle, transaction: Transaction): MovementOfArticle {
    let quotation = 1;
    if (transaction.quotation) {
      quotation = transaction.quotation;
    }

    if (movementOfArticle.article) {
      movementOfArticle.basePrice = this.roundNumber.transform(
        movementOfArticle.article.basePrice * movementOfArticle.amount
      );

      if (
        movementOfArticle.article.currency &&
        Config.currency &&
        Config.currency._id !== movementOfArticle.article.currency._id
      ) {
        movementOfArticle.basePrice = this.roundNumber.transform(movementOfArticle.basePrice * quotation);
      }
    }

    if (movementOfArticle.article) {
      movementOfArticle.costPrice = this.roundNumber.transform(
        movementOfArticle.article.costPrice * movementOfArticle.amount
      );

      if (
        movementOfArticle.article.currency &&
        Config.currency &&
        Config.currency._id !== movementOfArticle.article.currency._id
      ) {
        movementOfArticle.costPrice = this.roundNumber.transform(movementOfArticle.costPrice * quotation);
      }
    }

    // ADVERTENCIA, EL UNIT PRICE NO SE RECALCULA CON EL DESCUENTO DE LA transaction PARA QUE EL DESCUENTO DE LA transaction CANCELADA PASE A LA transaction CANCELATORIA
    movementOfArticle.salePrice = this.roundNumber.transform(movementOfArticle.unitPrice * movementOfArticle.amount);
    movementOfArticle.markupPrice = this.roundNumber.transform(
      movementOfArticle.salePrice - movementOfArticle.costPrice
    );
    movementOfArticle.markupPercentage = this.roundNumber.transform(
      (movementOfArticle.markupPrice / movementOfArticle.costPrice) * 100,
      3
    );

    if (transaction.type.requestTaxes) {
      let taxes: Taxes[] = new Array();
      if (movementOfArticle.article && movementOfArticle.article.taxes && movementOfArticle.article.taxes.length > 0) {
        let impInt: number = 0;
        for (let taxAux of movementOfArticle.article.taxes) {
          if (taxAux.percentage === 0) {
            impInt = this.roundNumber.transform(taxAux.taxAmount * movementOfArticle.amount, 4);
          }
        }
        for (let taxAux of movementOfArticle.article.taxes) {
          let tax: Taxes = new Taxes();
          tax.percentage = this.roundNumber.transform(taxAux.percentage);
          tax.tax = taxAux.tax;
          if (tax.percentage === 0) {
            tax.taxAmount = impInt;
            tax.taxBase = 0;
          } else {
            tax.taxBase = this.roundNumber.transform(
              (movementOfArticle.salePrice - impInt) / (tax.percentage / 100 + 1),
              4
            );
            tax.taxAmount = this.roundNumber.transform((tax.taxBase * tax.percentage) / 100, 4);
          }
          taxes.push(tax);
        }
      }
      movementOfArticle.taxes = taxes;
    }

    return movementOfArticle;
  }

  public saveMovementsOfArticles(movemenstOfarticles: MovementOfArticle[]): Promise<MovementOfArticle[]> {
    return new Promise((resolve, reject) => {
      this._movementOfArticleService.saveMovementsOfArticles(movemenstOfarticles).subscribe(
        (result) => {
          if (result.status === 200) {
            resolve(result.result);
          } else reject(result);
        },
        (error) => reject(error)
      );
    });
  }

  public getNextTransactionNumber(typeId: string, origin: number, letter: string, excludeId?: string): Promise<number> {
    return new Promise<number>((resolve, reject) => {
      this._transactionService.getNextNumber(typeId, origin, letter, excludeId).subscribe(
        (result) => {
          if (result.status === 200 && result.result?.number != null) {
            resolve(result.result.number);
          } else {
            resolve(1);
          }
        },
        (error) => reject(error)
      );
    });
  }

  private hydrateBranch(branchId: string): Promise<any> {
    if (!branchId) {
      return Promise.resolve(null);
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
          (result) => resolve(result?.status === 200 ? result.result?.[0] : null),
          () => resolve(null)
        );
    });
  }

  public saveTransaction(transaction: Transaction): Promise<Transaction> {
    return new Promise<Transaction>((resolve, reject) => {
      this._transactionService.save(transaction).subscribe(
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

  public getTransactionType(match): Promise<TransactionType> {
    return new Promise<TransactionType>((resolve, reject) => {
      match['operationType'] = { $ne: 'D' };
      this._transactionTypeService
        .getAll({
          project: {
            _id: 1,
            fixedOrigin: 1,
            fixedLetter: 1,
            cashBoxImpact: 1,
            requestArticles: 1,
            requestPaymentMethods: 1,
            stockMovement: 1,
            requestTaxes: 1,
            transactionMovement: 1,
            electronics: 1,
            codes: 1,
            table: 1,
            operationType: 1,
          },
          match,
        })
        .subscribe(
          (result) => {
            if (result.status == 200 && result.result.length > 0) resolve(result.result[0]);
            else reject(result);
          },
          (error) => reject(error)
        );
    });
  }

  public showMessage(message: string, type: string, dismissible: boolean): void {
    this.alertMessage = message;
    this.alertConfig.type = type;
    this.alertConfig.dismissible = dismissible;
  }

  public hideMessage(): void {
    this.alertMessage = '';
  }

  @HostListener('window:keydown', ['$event'])
  public handleKeyboardShortcuts(event: KeyboardEvent): void {
    if (this.loading) return;

    const key = event.key;

    if (key === 'Enter') {
      event.preventDefault();
      this.finishSelection();
      return;
    }

    if (key === 'ArrowUp' || key === 'ArrowDown') {
      event.preventDefault();
      this.navigateOptions(key === 'ArrowUp' ? -1 : 1);
    }
  }

  private navigateOptions(direction: number): void {
    const allOptions = this.getAllOptionsForNavigation();
    if (allOptions.length === 0) return;

    const currentIndex = this.getCurrentSelectionIndex();
    let newIndex = currentIndex + direction;

    // Wrap around - si llega al final, va al principio y viceversa
    if (newIndex >= allOptions.length) {
      newIndex = 0;
    } else if (newIndex < 0) {
      newIndex = allOptions.length - 1;
    }

    this.selectOptionByIndex(newIndex);
  }

  private getAllOptionsForNavigation(): any[] {
    const options = [];

    // Agregar primera opción (transaction.type) si existe
    if (this.transaction && this.transaction.type) {
      options.push({ type: 'transaction', data: this.transaction.type });
    }

    // Agregar todas las opciones de cancellationTypes
    if (this.cancellationTypes) {
      this.cancellationTypes.forEach((cancellationType) => {
        options.push({ type: 'cancellation', data: cancellationType });
      });
    }

    return options;
  }

  private getCurrentSelectionIndex(): number {
    const allOptions = this.getAllOptionsForNavigation();

    if (!this.cancellationTypeSelected) {
      // Si no hay selección, está seleccionada la primera opción (transaction.type)
      return 0;
    }

    // Buscar en cancellationTypes
    for (let i = 0; i < allOptions.length; i++) {
      if (allOptions[i].type === 'cancellation' && allOptions[i].data._id === this.cancellationTypeSelected._id) {
        return i;
      }
    }

    return 0;
  }

  private selectOptionByIndex(index: number): void {
    const allOptions = this.getAllOptionsForNavigation();
    if (index < 0 || index >= allOptions.length) return;

    const selectedOption = allOptions[index];

    if (selectedOption.type === 'transaction') {
      this.cancellationTypeSelected = null;
    } else {
      this.cancellationTypeSelected = selectedOption.data;
    }
  }
}
