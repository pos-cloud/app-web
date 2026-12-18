import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnInit } from '@angular/core';
import { FormsModule, ReactiveFormsModule, UntypedFormBuilder, UntypedFormGroup, Validators } from '@angular/forms';
import { extractApiResult, normalizeApiResponse } from '@core/http';
import { ArticleService } from '@core/services/article.service';
import { BranchService } from '@core/services/branch.service';
import { DepositService } from '@core/services/deposit.service';
import { NgbActiveModal, NgbAlertConfig } from '@ng-bootstrap/ng-bootstrap';
import { TranslateModule } from '@ngx-translate/core';
import { Branch, Deposit, PriceList, TransactionMovement, TransactionType } from '@types';
import { TransactionState } from 'app/components/transaction/transaction';
import { PriceListArticleService } from 'app/core/services/price-list-article.service';
import { PriceListService } from 'app/core/services/price-list.service';
import { TransactionTypeService } from 'app/core/services/transaction-type.service';
import { PipesModule } from 'app/shared/pipes/pipes.module';
import { TranslateMePipe } from 'app/shared/pipes/translate-me';
import { NgMultiSelectDropDownModule } from 'ng-multiselect-dropdown';
import { forkJoin } from 'rxjs';
import { map } from 'rxjs/operators';
import { ToastService } from '../toast/toast.service';
import { ARTICLE_IMPORT_EXCEL_PROJECT, downloadArticlesImportExcel } from './article-import-excel';
import { ImportService } from './import.service';
import {
  PRICE_LIST_ARTICLE_PROJECT,
  downloadPriceListImportExcel,
  downloadPriceListModelExcel,
  priceListExcelColumns,
  pricesByArticleAndList,
} from './price-list-import-excel';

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
  private priceListsLoaded = false;
  selectedIncludeIva: boolean = false;
  public importForm: UntypedFormGroup;
  public loading: boolean = false;
  public excelLoading: boolean = false;
  public priceListDownload: 'model' | 'data' | null = null;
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
    private _priceListArticleService: PriceListArticleService,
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
      this.setManualPriceLists(lists);
    });
  }

  private setManualPriceLists(lists: PriceList[]): void {
    const received = Array.isArray(lists) ? lists : [];
    this.priceLists = received.filter((pl) => (pl as any).pricingMode === 'manual');
    this.priceListsLoaded = true;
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
        this.importPriceListArticlesFile(file);
      }
    }
  }

  private importPriceListArticlesFile(file: File): void {
    this._excelUpdateService.importPriceListArticlesByLists(file).subscribe({
      next: (response) => this.finishPriceListImports([response]),
      error: (error) => this.showPriceListImportError(error),
    });
  }

  private finishPriceListImports(responses: unknown[]): void {
    const merged = {
      countUpdate: 0,
      countNotFound: 0,
      countInvalidPrice: 0,
      update: [] as string[],
      notFound: [] as string[],
      invalidPrice: [] as string[],
    };
    const failures: string[] = [];

    responses.forEach((response) => {
      const normalized = normalizeApiResponse(response);
      if (!normalized?.ok) {
        failures.push(normalized?.body.message ?? 'Algo salió mal.');
        return;
      }
      const data = (normalized.body.result as any) || {};
      merged.countUpdate += data.countUpdate || 0;
      merged.countNotFound += data.countNotFound || 0;
      merged.countInvalidPrice += data.countInvalidPrice || 0;
      merged.update.push(...(data.update || []));
      merged.notFound.push(...(data.notFound || []));
      merged.invalidPrice.push(...(data.invalidPrice || []));
    });

    this.countUpdate = merged.countUpdate;
    this.countNotUpdate = merged.countNotFound + merged.countInvalidPrice;
    this.update = merged.update;
    this.notUpdate = [...merged.notFound, ...merged.invalidPrice];
    this.loading = false;

    if (failures.length) {
      this._toastService.showToast(null, 'danger', '', failures[0]);
      return;
    }
    const message =
      responses.length === 1
        ? normalizeApiResponse(responses[0])?.body.message || 'Precios importados.'
        : 'Precios importados.';
    this._toastService.showToast(null, 'success', '', message);
  }

  private showPriceListImportError(error: unknown): void {
    const normalized = normalizeApiResponse(error);
    this._toastService.showToast(null, 'danger', '', normalized?.body.message ?? 'Algo salió mal.');
    this.loading = false;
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

  public downloadPriceListModel(): void {
    this.withManualPriceLists('model', (lists) => {
      downloadPriceListModelExcel(priceListExcelColumns(lists));
      this.priceListDownload = null;
    });
  }

  public downloadPriceListExcel(): void {
    this.withManualPriceLists('data', (lists) => this.loadPriceListExcel(lists));
  }

  private withManualPriceLists(kind: 'model' | 'data', next: (lists: PriceList[]) => void): void {
    if (this.model !== 'price-list-articles' || this.excelLoading) {
      return;
    }

    this.priceListDownload = kind;
    if (!this.priceListsLoaded) {
      this.excelLoading = true;
      this._priceListService.find({ query: { operationType: { $ne: 'D' } } }).subscribe((lists: PriceList[]) => {
        this.excelLoading = false;
        this.setManualPriceLists(lists);
        this.withManualPriceLists(kind, next);
      });
      return;
    }

    const lists = (this.priceLists || []).filter((list) => list?._id && list?.name);
    if (!lists.length) {
      this.priceListDownload = null;
      this._toastService.showToast({ message: 'No hay listas de precios manuales para descargar.' });
      return;
    }

    next(lists);
  }

  private loadPriceListExcel(lists: PriceList[]): void {
    this.excelLoading = true;
    forkJoin({
      articles: this._articleService.getAll({
        project: PRICE_LIST_ARTICLE_PROJECT,
        match: { operationType: { $ne: 'D' }, containsVariants: { $ne: true } },
        sort: { code: 1 },
        group: {},
        limit: 0,
        skip: 0,
      }),
      prices: forkJoin(
        lists.map((list) =>
          this._priceListArticleService.getByPriceList(list._id).pipe(
            map((response) => ({
              priceListId: list._id,
              items: extractApiResult<any[]>(response) || [],
            }))
          )
        )
      ),
    }).subscribe({
      next: ({ articles, prices }) => {
        this.excelLoading = false;
        this.priceListDownload = null;
        const rows = Array.isArray(articles?.result) ? articles.result : [];
        if (articles?.status !== 200) {
          this._toastService.showToast(
            articles?.status ? articles : { message: 'No se pudieron obtener los artículos.' }
          );
          return;
        }
        if (!rows.some((article) => String(article?.code ?? '').trim())) {
          this._toastService.showToast({ message: 'No hay artículos para descargar.' });
          return;
        }
        downloadPriceListImportExcel(rows, priceListExcelColumns(lists), pricesByArticleAndList(prices));
      },
      error: () => {
        this.excelLoading = false;
        this.priceListDownload = null;
        this._toastService.showToast({ message: 'No se pudo generar el Excel de listas de precios.' });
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
