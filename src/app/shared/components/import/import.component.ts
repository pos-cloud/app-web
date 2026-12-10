import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnInit } from '@angular/core';
import { FormsModule, ReactiveFormsModule, UntypedFormBuilder, UntypedFormGroup, Validators } from '@angular/forms';
import { normalizeApiResponse } from '@core/http';
import { ArticleService } from '@core/services/article.service';
import { BranchService } from '@core/services/branch.service';
import { DepositService } from '@core/services/deposit.service';
import { NgbActiveModal, NgbAlertConfig } from '@ng-bootstrap/ng-bootstrap';
import { TranslateModule } from '@ngx-translate/core';
import { Branch, Deposit, PriceList, TransactionMovement, TransactionType } from '@types';
import { TransactionState } from 'app/components/transaction/transaction';
import { PriceListService } from 'app/core/services/price-list.service';
import { TransactionTypeService } from 'app/core/services/transaction-type.service';
import { PipesModule } from 'app/shared/pipes/pipes.module';
import { TranslateMePipe } from 'app/shared/pipes/translate-me';
import { NgMultiSelectDropDownModule } from 'ng-multiselect-dropdown';
import { ToastService } from '../toast/toast.service';
import { ARTICLE_IMPORT_EXCEL_PROJECT, downloadArticlesImportExcel } from './article-import-excel';
import { ImportService } from './import.service';

@Component({
  selector: 'add-import',
  templateUrl: './import.component.html',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, TranslateModule, PipesModule, NgMultiSelectDropDownModule],
  providers: [NgbAlertConfig, TranslateMePipe, ImportService],
  styles: [
    `
      .import-file-row {
        display: flex;
        align-items: center;
        gap: 12px;
      }

      .import-file-row .form-control {
        flex: 1;
        min-width: 0;
        height: auto;
      }

      .import-downloads {
        display: flex;
        flex-direction: column;
        gap: 8px;
        flex: 0 0 auto;
      }

      .import-downloads .btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        white-space: nowrap;
      }

      .import-downloads .btn .fa {
        position: static;
        width: auto;
        margin: 0;
        line-height: 1;
      }
    `,
  ],
})
export class ImportComponent implements OnInit {
  @Input() model: string;
  @Input() title: string;
  @Input() transactionId: string;
  @Input() priceListId: string;
  @Input() defaultTransactionTypeId: string;
  @Input() defaultTransactionState: TransactionState;
  branches: Branch[];
  deposits: Deposit[];
  branchesSelected: Branch[] = new Array();
  depositsSelected: Deposit[] = new Array();
  selectedValuePrice: boolean = false;
  depositsData: Deposit[] = new Array();
  alertMessage: string = '';
  countNotUpdate: number;
  countUpdate: number;
  messageImport: string;
  notUpdate: string[];
  update: string[];
  errorMessage: string;
  transactionTypes: TransactionType[];
  transactionTypesSelect;
  transactionStates: TransactionState[] = [TransactionState.Open, TransactionState.Closed];
  selectedTransactionState: TransactionState = TransactionState.Open;
  priceLists: PriceList[] = [];
  selectedPriceListId: string | null = null;
  selectedIncludeIva: boolean = false;
  public importForm: UntypedFormGroup;
  public loading: boolean = false;
  public excelLoading: boolean = false;
  public focusEvent = new EventEmitter<boolean>();

  dropdownSettings = {
    singleSelection: true,
    defaultOpen: false,
    idField: '_id',
    textField: 'name',
    selectAllText: 'Select All',
    unSelectAllText: 'UnSelect All',
    enableCheckAll: true,
    itemsShowLimit: 3,
    allowSearchFilter: true,
  };

  constructor(
    public _excelUpdateService: ImportService,
    public _transactionTypeService: TransactionTypeService,
    public _fb: UntypedFormBuilder,
    public alertConfig: NgbAlertConfig,
    public activeModal: NgbActiveModal,
    public translatePipe: TranslateMePipe,
    private _toastService: ToastService,
    private _branchService: BranchService,
    private _depositService: DepositService,
    private _priceListService: PriceListService,
    private _articleService: ArticleService
  ) {}

  ngOnInit(): void {
    this.buildForm();

    if (this.model === 'articles-stock') {
      this.getTransactionTypes(TransactionMovement.Stock);
      this.getBranches();
      this.getDeposits();
    }

    if (this.model === 'price-list-articles') {
      this.getPriceLists();
    }
    if (this.model === 'purchase') {
      this.getBranches();
      this.getTransactionTypes(TransactionMovement.Purchase);
    }
  }

  private getPriceLists(): void {
    this._priceListService.find({ query: { operationType: { $ne: 'D' } } }).subscribe((lists: PriceList[]) => {
      // Import de precios manuales: solo listas pricingMode === 'manual'
      this.priceLists = (lists || []).filter((pl) => (pl as any).pricingMode === 'manual');
      if (!this.selectedPriceListId && this.priceListId) {
        this.selectedPriceListId = this.priceListId;
      }
      if (!this.selectedPriceListId && this.priceLists.length) {
        this.selectedPriceListId = this.priceLists[0]._id;
      }
    });
  }

  public buildForm(): void {
    this.importForm = this._fb.group({
      file: [null, [Validators.required]],
    });

    this.importForm.valueChanges.subscribe(() => this.onValueChanged());
    this.onValueChanged();
  }

  onBranchSelect(branch: Branch) {
    const branchId = branch._id;
    const filteredDeposits = this.deposits.filter((deposit) => deposit.branch.toString() === branchId);

    const uniqueDepositIds = new Set<string>();

    const uniqueDeposits = filteredDeposits.filter((deposit) => {
      if (!uniqueDepositIds.has(deposit._id)) {
        uniqueDepositIds.add(deposit._id);
        return true;
      }
      return false;
    });

    this.depositsData = uniqueDeposits;
  }

  public onValueChanged(): void {
    // Aquí puedes implementar validaciones adicionales si las necesitas
  }

  get canImport(): boolean {
    if (!this.importForm?.valid || this.loading) {
      return false;
    }
    if (this.model === 'articles-stock') {
      return !!(this.branchesSelected?.length && this.depositsSelected?.length && this.transactionTypesSelect?.length);
    }
    if (this.model === 'purchase') {
      return !!this.branchesSelected?.length;
    }
    if (this.model === 'price-list-articles') {
      return !!(this.selectedPriceListId || this.priceListId);
    }
    return true;
  }

  public import(): void {
    if (!this.canImport) {
      if (this.model === 'articles-stock') {
        this._toastService.showToast({
          message: 'Debe seleccionar sucursal, depósito y tipo de transacción.',
        });
      }
      return;
    }

    if (this.importForm.valid) {
      const inputElement: HTMLInputElement = document.getElementById('fileInput') as HTMLInputElement;
      const file: File = inputElement.files[0]; // Obtener el primer archivo seleccionado

      this.loading = true;

      if (this.model === 'articles-stock') {
        this._excelUpdateService
          .importStock(
            file,
            this.depositsSelected[0]._id,
            this.branchesSelected[0]._id,
            this.transactionTypesSelect[0]._id
          )
          .subscribe((response) => {
            if (response.status == 200) {
              this.countNotUpdate = response.result.countNotUpdate;
              this.countUpdate = response.result.countUpdate;
              this.notUpdate = response.result.notUpdateArticle;
              this.messageImport = response.result.message;
              this.update = response.result.updateArticle;
              this.loading = false;
              this._toastService.showToast(response);
            } else {
              this._toastService.showToast({ message: response.error.message });
              this.loading = false;
            }
          });
      } else if (this.model === 'articles') {
        this._excelUpdateService.importArticle(file).subscribe((response) => {
          if (response.status == 200) {
            this.countNotUpdate = response.result.countNotUpdate;
            this.countUpdate = response.result.countUpdate;
            this.notUpdate = response.result.notUpdateArticle;
            this.update = response.result.updateArticle;
            this.loading = false;
          } else {
            this._toastService.showToast(response.error);
            this.loading = false;
          }
        });
      } else if (this.model === 'company') {
        this._excelUpdateService.importCompany(file).subscribe((response) => {
          if (response.status == 200) {
            this.countNotUpdate = response.result.countNotUpdate;
            this.countUpdate = response.result.countUpdate;
            this.notUpdate = response.result.notUpdateCompany;
            this.update = response.result.updateCompany;
            this.loading = false;
          } else {
            this._toastService.showToast(response.error);
            this.loading = false;
          }
        });
      } else if (this.model === 'account') {
        this._excelUpdateService.importAccount(file).subscribe((response) => {
          if (response?.status === 200) {
            this.countNotUpdate = response.result.countNotUpdate;
            this.countUpdate = response.result.countUpdate;
            this.notUpdate = response.result.notUpdateAccount;
            this.update = response.result.updateAccount;
            this.loading = false;
          } else {
            this._toastService.showToast(response);
            this.loading = false;
          }
        });
      } else if (this.model === 'movements-of-articles') {
        this._excelUpdateService
          .importMovementsOfArticles(file, this.transactionId, this.selectedIncludeIva)
          .subscribe((response) => {
            if (response.status == 200) {
              this.countNotUpdate = response.result.countNotUpdate;
              this.countUpdate = response.result.countUpdate;
              this.notUpdate = response.result.notUpdateArticle;
              this.update = response.result.updateArticle;
              this.loading = false;
            } else {
              this._toastService.showToast(response.error);
              this.loading = false;
            }
          });
      } else if (this.model === 'purchase') {
        this._excelUpdateService.importPurchase(file, this.branchesSelected[0]._id).subscribe((response) => {
          if (response.status == 200) {
            this.countNotUpdate = response.result.countNotUpdate;
            this.countUpdate = response.result.countUpdate;
            this.notUpdate = response.result.notUpdateTransaction;
            this.update = response.result.updateTransaction;
            this.messageImport = response.result.message;
            this.loading = false;
            this._toastService.showToast(response);
          } else {
            this._toastService.showToast(response.error?.message || response.message || response.error);
            this.loading = false;
          }
        });
      } else if (this.model === 'price-list-articles') {
        const priceListId = this.selectedPriceListId || this.priceListId;
        if (!priceListId) {
          this._toastService.showToast({ message: 'Debe seleccionar una lista de precios.' });
          this.loading = false;
          return;
        }
        this._excelUpdateService.importPriceListArticles(file, priceListId).subscribe({
          next: (response) => {
            const normalized = normalizeApiResponse(response);
            if (normalized?.ok) {
              const data = (normalized.body.result as any) || {};
              this.countUpdate = data.countUpdate;
              this.countNotUpdate = (data.countNotFound || 0) + (data.countInvalidPrice || 0);
              this.update = data.update;
              this.notUpdate = [...(data.notFound || []), ...(data.invalidPrice || [])];
              this.loading = false;
              this._toastService.showToast(null, 'success', '', normalized.body.message);
            } else {
              this._toastService.showToast(null, 'danger', '', normalized?.body.message ?? 'Algo salió mal.');
              this.loading = false;
            }
          },
          error: (error) => {
            const normalized = normalizeApiResponse(error);
            this._toastService.showToast(null, 'danger', '', normalized?.body.message ?? 'Algo salió mal.');
            this.loading = false;
          },
        });
      }
    }
  }

  public downloadArticlesExcel(): void {
    if (this.model !== 'articles' || this.excelLoading) {
      return;
    }

    this.excelLoading = true;
    this._articleService
      .getAll({
        project: ARTICLE_IMPORT_EXCEL_PROJECT,
        match: { operationType: { $ne: 'D' } },
        sort: { code: 1 },
        group: {},
        limit: 0,
        skip: 0,
      })
      .subscribe({
        next: (result) => {
          this.excelLoading = false;
          const articles = Array.isArray(result?.result) ? result.result : [];
          if (result?.status !== 200) {
            this._toastService.showToast(
              result?.status ? result : { message: 'No se pudieron obtener los artículos.' }
            );
            return;
          }
          if (!articles.length) {
            this._toastService.showToast({ message: 'No hay artículos para descargar.' });
            return;
          }
          downloadArticlesImportExcel(articles);
        },
        error: () => {
          this.excelLoading = false;
          this._toastService.showToast({ message: 'No se pudo generar el Excel de artículos.' });
        },
      });
  }

  public downloadModel() {
    const urls = {
      'articles-stock':
        'https://docs.google.com/spreadsheets/d/1BRDIZE3jLOJCxS--OfLbbIB9MLqM1kg0/edit?gid=2096715443#gid=2096715443',
      articles:
        'https://docs.google.com/spreadsheets/d/1lbHhg1uPGDEybCbppTVaPAj5q_3yyeIV4fh-GOlmmkg/edit?gid=2144488028#gid=2144488028',
      company:
        'https://docs.google.com/spreadsheets/d/17ASWtOItH6FfFaQpgWS0MeAu1Pm6QPw8/edit?gid=1719187905#gid=1719187905',
      'movements-of-articles':
        'https://docs.google.com/spreadsheets/d/1vd4M5hfYuyar9OaZ4kcqdWryaVJH8voc1n-GENLcztQ/edit?gid=0#gid=0',
      'price-list-articles':
        'https://docs.google.com/spreadsheets/d/1hZPD54yW3_HaW9EBexGgqiEP0k-ujtO-AHxVqOzNu2w/edit?gid=0#gid=0',
      purchase: '',
      account:
        'https://docs.google.com/spreadsheets/d/1XgSHJ6PahJSyC-eocwbQpQK749GmtoeU/edit?gid=873631571#gid=873631571',
    };

    const url = urls[this.model];

    if (url) {
      window.open(url, '_blank');
    } else {
      console.warn('No URL found for the specified model');
    }
  }

  public getTransactionTypes(transactionMovement: TransactionMovement = TransactionMovement.Stock) {
    const match = {
      transactionMovement,
      operationType: { $ne: 'D' },
      currentAccount: { $ne: 'Cobra' },
    };

    this._transactionTypeService
      .getAll({
        project: {
          _id: 1,
          transactionMovement: 1,
          requestArticles: 1,
          operationType: 1,
          name: 1,
          branch: 1,
          currentAccount: 1,
        },
        match: match,
      })
      .subscribe(
        (result) => {
          if (result) {
            this.transactionTypes = result.result;
            this.preselectTransactionDefaults();
          } else {
          }
        },
        (error) => {}
      );
  }

  private preselectTransactionDefaults(): void {
    if (this.defaultTransactionTypeId && this.transactionTypes?.length) {
      const selectedType = this.transactionTypes.find((type) => type._id === this.defaultTransactionTypeId);
      if (selectedType) {
        this.transactionTypesSelect = [selectedType];
      }
    }
    if (this.defaultTransactionState) {
      this.selectedTransactionState = this.defaultTransactionState;
    }
  }

  getBranches(): void {
    this._branchService
      .getAll({
        project: { _id: 1, name: 1, operationType: 1 },
        match: { operationType: { $ne: 'D' } },
      })
      .subscribe({
        next: (result) => {
          this.branches = result?.status === 200 && Array.isArray(result.result) ? result.result : [];
          if (result?.status !== 200) this._toastService.showToast(result);
        },
        error: (error) => {
          this._toastService.showToast(error);
        },
      });
  }

  getDeposits(): void {
    this._depositService
      .getAll({
        project: {
          _id: 1,
          name: 1,
          branch: 1,
          operationType: 1,
        },
        match: { operationType: { $ne: 'D' } },
      })
      .subscribe({
        next: (result) => {
          this.deposits = result?.status === 200 && Array.isArray(result.result) ? result.result : [];
          if (result?.status !== 200) this._toastService.showToast(result);
        },
        error: (error) => {
          this._toastService.showToast(error);
        },
      });
  }
}
