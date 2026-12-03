import { Component, EventEmitter, OnInit } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder, UntypedFormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';

import { CommonModule } from '@angular/common';
import { AccountService } from '@core/services/account.service';
import { TranslateModule } from '@ngx-translate/core';
import { ProgressbarModule } from '@shared/components/progressbar/progressbar.module';
import { ApiResponse } from '@types';
import { ToastService } from 'app/shared/components/toast/toast.service';
import { TypeaheadDropdownComponent } from 'app/shared/components/typehead-dropdown/typeahead-dropdown.component';
import { FocusDirective } from 'app/shared/directives/focus.directive';
import { PipesModule } from 'app/shared/pipes/pipes.module';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { PaymentMethod } from '../../../../components/payment-method/payment-method';
import { ArticleService } from '../../../../core/services/article.service';
import { PaymentMethodService } from '../../../../core/services/payment-method.service';

@Component({
  selector: 'app-payment-method',
  templateUrl: './payment-method.component.html',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FocusDirective,
    PipesModule,
    TranslateModule,
    TypeaheadDropdownComponent,
    ProgressbarModule,
  ],
})
export class PaymentMethodComponent implements OnInit {
  public operation: string;

  public paymentMethod: PaymentMethod;
  public loading: boolean = false;
  public focusEvent = new EventEmitter<boolean>();
  public paymentMethodForm: UntypedFormGroup;
  private destroy$ = new Subject<void>();

  constructor(
    public _paymentMethodService: PaymentMethodService,
    public _articleService: ArticleService,
    public _accountService: AccountService,
    public _fb: UntypedFormBuilder,
    public _router: Router,
    private _toastService: ToastService
  ) {
    this.paymentMethodForm = this._fb.group({
      _id: ['', []],
      order: [0, []],
      code: [0, []],
      name: ['', [Validators.required]],
      discount: ['', []],
      discountArticle: ['', []],
      surcharge: ['', []],
      surchargeArticle: ['', []],
      commission: ['', []],
      commissionArticle: ['', []],
      administrativeExpense: ['', []],
      administrativeExpenseArticle: ['', []],
      otherExpense: ['', []],
      otherExpenseArticle: ['', []],
      isCurrentAccount: ['', []],
      acceptReturned: ['', []],
      inputAndOuput: ['', []],
      checkDetail: ['', []],
      checkPerson: ['', []],
      cardDetail: ['', []],
      allowToFinance: ['', []],
      payFirstQuota: ['', []],
      cashBoxImpact: ['', []],
      allowCurrencyValue: ['', []],
      allowBank: ['', []],
      publishCatalog: [false, []],
      printSign: [false, []],
      account: ['', []],
      expirationDays: ['', []],
    });
  }

  ngOnInit() {
    const pathUrl = this._router.url.split('/');
    const paymentMethodId = pathUrl[4];
    this.operation = pathUrl[3];

    if (this.operation === 'view' || this.operation === 'delete') this.paymentMethodForm.disable();
    this.setupConditionalArticleValidators();

    if (paymentMethodId) {
      this.getPaymentMethod(paymentMethodId);
    } else {
      this.setValueForm();
    }
  }

  private setupConditionalArticleValidators(): void {
    this.paymentMethodForm
      .get('discount')
      ?.valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe((value) => this.toggleArticleRequired('discountArticle', value));

    this.paymentMethodForm
      .get('surcharge')
      ?.valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe((value) => this.toggleArticleRequired('surchargeArticle', value));
  }

  private toggleArticleRequired(articleControlName: string, value: unknown): void {
    const articleControl = this.paymentMethodForm.get(articleControlName);
    if (!articleControl) return;

    const hasValue = value !== null && value !== undefined && value !== '' && Number(value) > 0;
    if (hasValue) {
      articleControl.setValidators([Validators.required]);
    } else {
      articleControl.clearValidators();
    }
    articleControl.updateValueAndValidity({ emitEvent: false });
  }

  ngAfterViewInit() {
    this.focusEvent.emit(true);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.focusEvent.complete();
  }

  public setValueForm(): void {
    const values = {
      _id: this.paymentMethod?._id ?? '',
      name: this.paymentMethod?.name ?? '',
      code: this.paymentMethod?.code ?? 0,
      order: this.paymentMethod?.order ?? 0,
      commissionArticle: this.paymentMethod?.commissionArticle ?? null,
      administrativeExpenseArticle: this.paymentMethod?.administrativeExpenseArticle ?? null,
      discountArticle: this.paymentMethod?.discountArticle ?? null,
      surchargeArticle: this.paymentMethod?.surchargeArticle ?? null,
      otherExpenseArticle: this.paymentMethod?.otherExpenseArticle ?? null,
      discount: this.paymentMethod?.discount ?? 0.0,
      surcharge: this.paymentMethod?.surcharge ?? 0.0,
      commission: this.paymentMethod?.commission ?? 0.0,
      administrativeExpense: this.paymentMethod?.administrativeExpense ?? 0.0,
      otherExpense: this.paymentMethod?.otherExpense ?? 0.0,
      isCurrentAccount: this.paymentMethod?.isCurrentAccount ?? false,
      expirationDays: this.paymentMethod?.expirationDays ?? 30,
      acceptReturned: this.paymentMethod?.acceptReturned ?? false,
      inputAndOuput: this.paymentMethod?.inputAndOuput ?? false,
      checkDetail: this.paymentMethod?.checkDetail ?? false,
      checkPerson: this.paymentMethod?.checkPerson ?? false,
      cardDetail: this.paymentMethod?.cardDetail ?? false,
      allowToFinance: this.paymentMethod?.allowToFinance ?? false,
      payFirstQuota: this.paymentMethod?.payFirstQuota ?? false,
      cashBoxImpact: this.paymentMethod?.cashBoxImpact ?? false,
      account: this.paymentMethod?.account ?? null,

      allowCurrencyValue: this.paymentMethod?.allowCurrencyValue ?? false,
      allowBank: this.paymentMethod?.allowBank ?? false,
      publishCatalog: this.paymentMethod?.publishCatalog ?? false,
      printSign: this.paymentMethod?.printSign ?? false,
    };
    this.paymentMethodForm.setValue(values);
    this.toggleArticleRequired('discountArticle', values.discount);
    this.toggleArticleRequired('surchargeArticle', values.surcharge);
  }

  returnTo() {
    this._router.navigate(['/entities/payment-methods']);
  }

  public getPaymentMethod(id: string) {
    this.loading = true;

    this._paymentMethodService
      .getById(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result: ApiResponse) => {
          this.paymentMethod = result.result;
          if (result.status == 200) this.setValueForm();
        },
        error: (error) => {
          this._toastService.showToast(error);
        },
        complete: () => {
          this.loading = false;
        },
      });
  }

  public handlePaymentMethodOperation() {
    this.loading = true;
    this.paymentMethodForm.markAllAsTouched();
    if (this.paymentMethodForm.invalid) {
      this.loading = false;
      return;
    }
    this.paymentMethod = {
      ...this.paymentMethodForm.value,
      commission: 0,
      commissionArticle: null,
      administrativeExpense: 0,
      administrativeExpenseArticle: null,
      otherExpense: 0,
      otherExpenseArticle: null,
    };
    switch (this.operation) {
      case 'add':
        this.savePaymentMethod();
        break;
      case 'update':
        this.updatePaymentMethod();
        break;
      case 'delete':
        this.deletePaymentMethod();
      default:
        break;
    }
  }

  public updatePaymentMethod() {
    this._paymentMethodService
      .update(this.paymentMethod)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result: ApiResponse) => {
          this._toastService.showToast(result);
          if (result.status == 200) {
            this.paymentMethod = result.result;
            this.returnTo();
          }
        },
        error: (error) => {
          this._toastService.showToast(error);
        },
        complete: () => {
          this.loading = false;
        },
      });
  }

  public savePaymentMethod() {
    this._paymentMethodService
      .save(this.paymentMethod)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result: ApiResponse) => {
          this._toastService.showToast(result);
          if (result.status == 200) {
            this.paymentMethod = result.result;
            this.returnTo();
          }
        },
        error: (error) => {
          this._toastService.showToast(error);
        },
        complete: () => {
          this.loading = false;
        },
      });
  }

  public deletePaymentMethod() {
    this._paymentMethodService
      .delete(this.paymentMethod._id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result: ApiResponse) => {
          this._toastService.showToast(result);
          if (result.status == 200) this.returnTo();
        },
        error: (error) => {
          this._toastService.showToast(error);
        },
        complete: () => {
          this.loading = false;
        },
      });
  }
}
