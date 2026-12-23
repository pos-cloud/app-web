import { Component, EventEmitter, Input, OnDestroy, OnInit, ViewChild } from '@angular/core';
import {
  FormArray,
  FormControl,
  FormsModule,
  ReactiveFormsModule,
  UntypedFormBuilder,
  UntypedFormGroup,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';

import {
  Account,
  ApiResponse,
  Article,
  Category,
  Classification,
  Company,
  Config,
  Currency,
  Make,
  PriceList,
  Tax,
  TaxBase,
  Taxes,
  Type,
  UnitOfMeasurement,
  VariantType,
  VariantValue,
} from '@types';

import { CommonModule, DecimalPipe } from '@angular/common';
import { extractApiResult } from '@core/http';
import { ArticleService } from '@core/services/article.service';
import { CategoryService } from '@core/services/category.service';
import { MakeService } from '@core/services/make.service';
import { PriceListArticleService } from '@core/services/price-list-article.service';
import { PriceListService } from '@core/services/price-list.service';
import { UnitOfMeasurementService } from '@core/services/unit-of-measurement.service';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslateModule } from '@ngx-translate/core';
import { UploadFileComponent } from '@shared/components/upload-file/upload-file.component';
import { mergeTinymceInit } from '@shared/rich-text/tinymce-wysiwyg.config';
import { EditorModule } from '@tinymce/tinymce-angular';
import { Config as AppConfig } from 'app/app.config';
import { ArticlePrintIn } from 'app/components/article/article';
import { SearchableDropdownComponent } from 'app/shared/components/searchable-dropdown/searchable-dropdown.component';
import { ToastService } from 'app/shared/components/toast/toast.service';
import { TypeaheadDropdownComponent } from 'app/shared/components/typehead-dropdown/typeahead-dropdown.component';
import { FocusDirective } from 'app/shared/directives/focus.directive';
import { PipesModule } from 'app/shared/pipes/pipes.module';
import { combineLatest, forkJoin, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { AccountService } from '@core/services/account.service';
import { ClassificationService } from '@core/services/classification.service';
import { CompanyService } from '@core/services/company.service';
import { ConfigService } from '@core/services/config.service';
import { CurrencyService } from '@core/services/currency.service';
import { FileService } from '@core/services/file.service';
import { TaxService } from '@core/services/tax.service';
import { VariantTypeService } from '@core/services/variant-type.service';
import { VariantValueService } from '@core/services/variant-value.service';
import {
  HierarchicalItem,
  HierarchicalMultiSelectComponent,
} from '@shared/components/hierarchical-multi-select/hierarchical-multi-select.component';
import { ProgressbarModule } from '@shared/components/progressbar/progressbar.module';
import { RoundNumberPipe } from '@shared/pipes/round-number.pipe';

@Component({
  selector: 'app-article',
  templateUrl: './article.component.html',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FocusDirective,
    PipesModule,
    TranslateModule,
    TypeaheadDropdownComponent,
    SearchableDropdownComponent,
    HierarchicalMultiSelectComponent,
    UploadFileComponent,
    EditorModule,
    ProgressbarModule,
    FormsModule,
  ],
  providers: [DecimalPipe],
})
export class ArticleComponent implements OnInit, OnDestroy {
  @ViewChild(UploadFileComponent) uploadFileComponent: UploadFileComponent;
  @Input() property: {
    articleId: string;
    operation: string;
  };

  public operation: string;
  public readonly: boolean = false;
  public articleType: string = 'Producto';
  public article: Article;
  public loading: boolean = false;
  public focusEvent = new EventEmitter<boolean>();
  public focusNoteEvent = new EventEmitter<boolean>();

  public articleForm: UntypedFormGroup;
  public config: Config;
  private destroy$ = new Subject<void>();
  public filesToUpload: Array<File>;
  public filesToArray: Array<File>;
  public imageURL: string;
  public fileNamePrincipal: string;
  public fileNameArray: string;
  public articleTax: Taxes;
  public notes: string[];
  public tags: string[];
  public variantsByTypes: any[];
  public variantTypes: VariantType[];
  public variantTypeControl = new FormControl(null);
  public variantValueControl = new FormControl(null);
  public variantValues: VariantValue[];
  public allVariantValues: VariantValue[];
  public code: string;
  public accounts: Account[];

  public categories: (Category & { path: string })[] = [];
  public categoriesTN: Category[] = [];
  public classifications: Classification[] = [];
  public makes: Make[] = [];
  public currencies: Currency[] = [];
  public unitOfMeasurements: UnitOfMeasurement[] = [];
  public companies: Company[] = [];
  public printIns: ArticlePrintIn[] = [
    ArticlePrintIn.Counter,
    ArticlePrintIn.Kitchen,
    ArticlePrintIn.Bar,
    ArticlePrintIn.Voucher,
  ];
  /** TinyMCE: observaciones (HTML en el mismo campo que antes con Quill). */
  public readonly tinymceObservationInit = mergeTinymceInit({
    placeholder: 'Escribe aqui...',
    height: 360,
  });
  public taxes: Tax[] = [];
  public taxForm: UntypedFormGroup;
  public totalTaxes: number = 0;
  public roundNumber: RoundNumberPipe = new RoundNumberPipe();

  // Precios manuales por lista (solo listas con pricingMode === 'manual')
  public priceLists: PriceList[] = [];
  public manualPriceRows: { priceListId: string; name: string; price: number | null }[] = [];

  public hierarchicalCategories;
  public categoriesDisplayText;
  public providerMatch: Record<string, unknown> = { type: 'Proveedor', operationType: { $ne: 'D' } };

  constructor(
    private _articleService: ArticleService,
    private _categoryService: CategoryService,
    private _makeService: MakeService,
    private _priceListService: PriceListService,
    private _priceListArticleService: PriceListArticleService,
    public _unitOfMeasurementService: UnitOfMeasurementService,
    private _configService: ConfigService,
    private _taxesService: TaxService,
    private _router: Router,
    private _fb: UntypedFormBuilder,
    private _toastService: ToastService,
    public _fileService: FileService,
    public _classificationService: ClassificationService,
    public _companyService: CompanyService,
    public _variantTypeService: VariantTypeService,
    public _variantValueService: VariantValueService,
    public _accountService: AccountService,
    public _currencyService: CurrencyService,
    public activeModal: NgbActiveModal
  ) {
    this.articleForm = this._fb.group({
      _id: ['', []],
      order: [99, []],
      type: [Type.Final, []],
      code: ['', [Validators.required]],
      make: [null, []],
      category: [null, [Validators.required]],
      picture: ['', []],
      picturePOS: ['', []],
      description: ['', [Validators.required]],
      posDescription: ['', [Validators.required, Validators.maxLength(20)]],
      unitOfMeasurement: [null, []],
      printIn: [ArticlePrintIn.Counter, []],
      favourite: [false, []],
      basePrice: [0, [Validators.required]],
      taxes: this._fb.array([]),
      codeProvider: ['', []],
      codeSAT: ['', []],
      currency: [null, []],
      costPrice: ['', [Validators.required]],
      costPrice2: [''],
      markupPercentage: ['', [Validators.required]],
      markupPriceWithoutVAT: [''],
      markupPrice: ['', [Validators.required]],
      salePrice: ['', [Validators.required]],
      salePriceWithoutVAT: [''],
      quantityPerMeasure: [1, []],
      children: this._fb.array([]),
      observation: ['', []],
      barcode: ['', []],
      allowPurchase: [true, []],
      allowSale: [true, []],
      allowStock: [true, []],
      allowSaleWithoutStock: [true, []],
      allowMeasure: [false, []],
      appointmentsEnabled: [false, []],
      time: ['', []],
      subscriptionMonths: [1, [Validators.min(1), Validators.pattern('^[0-9]+$')]],
      posKitchen: [false, []],
      isWeigth: [false, []],
      providers: ['', []],
      provider: ['', []],
      lastPricePurchase: [0.0, []],
      lastDatePurchase: [0.0, []],
      classification: ['', []],
      url: ['', []],
      forShipping: [false, []],
      salesAccount: [null, []],
      purchaseAccount: [null, []],
      minStock: ['', []],
      maxStock: ['', []],
      pointOfOrder: ['', []],
      meliId: ['', []],
      wooId: ['', []],
      purchasePrice: [0, []],
      m3: ['', []],
      weight: ['', [Validators.min(0)]],
      width: ['', [Validators.min(0)]],
      height: ['', [Validators.min(0)]],
      depth: ['', [Validators.min(0)]],
      showMenu: [false, []],
      tiendaNubeId: ['', []],
      updateVariants: [true, []],
      variants: this._fb.array([]),
      salePriceTN: [0, []],
      publishTiendaNube: [false, []],
      publishWooCommerce: [false, []],
      publishCatalog: [false, []],
      pictures: this._fb.array([]),
      season: ['', []],
      typeTN: [true, []],
      categoryTN: [[], []],
      seoTitleTN: ['', []],
      seoDescriptionTN: ['', []],
      videoUrlTN: ['', []],
      visibleTN: [true, []],
      brandTN: ['', []],
      promotionalPriceTN: [0, []],
      descriptionTN: ['', []],
    });

    this.taxForm = this._fb.group({
      tax: [null, [Validators.required]],
      percentage: [0, []],
      taxAmount: [0, []],
    });
  }

  ngOnInit() {
    let articleId: string;

    if (this.property) {
      this.articleType = 'Producto';
      this.operation = this.property.operation;
      articleId = this.property.articleId;
      this.readonly = this.operation === 'view' || this.operation === 'delete';
    } else {
      const pathUrl = this._router.url.split('?')[0].split('/').filter(Boolean);
      const articlesIndex = pathUrl.indexOf('articles');
      const isVariant = pathUrl[articlesIndex + 1] === 'variants';

      if (isVariant) {
        this.articleType = 'Variante';
        this.readonly = true;
        this.operation = pathUrl[articlesIndex + 2];
        articleId = pathUrl[articlesIndex + 3];
      } else {
        this.articleType = 'Producto';
        this.operation = pathUrl[articlesIndex + 1];
        articleId = pathUrl[articlesIndex + 2];
        this.readonly = this.operation === 'view' || this.operation === 'delete';
      }
    }

    if (this.operation === 'view' || this.operation === 'delete') this.articleForm.disable();

    this.variantTypeControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((type: VariantType) => {
      this.variantValueControl.setValue(null, { emitEvent: false });
      if (type?._id) {
        this.getVariantValuesByType(type);
      } else {
        this.variantValues = [];
      }
    });

    this.loading = true;

    combineLatest({
      categories: this._categoryService.find({ query: { operationType: { $ne: 'D' } } }),
      makes: this._makeService.find({ query: { operationType: { $ne: 'D' } } }),
      priceLists: this._priceListService.find({ query: { operationType: { $ne: 'D' } } }),
      unitOfMeasurements: this._unitOfMeasurementService.find({ query: { operationType: { $ne: 'D' } } }),
      taxes: this._taxesService.find({ query: { operationType: { $ne: 'D' } } }),
      classifications: this._classificationService.find({ query: { operationType: { $ne: 'D' } } }),
      companies: this._companyService.find({ query: { type: 'Proveedor', operationType: { $ne: 'D' } } }),
      variantTypes: this._variantTypeService.find({ query: { operationType: { $ne: 'D' } } }),
      variantValues: this._variantValueService.find({ query: { operationType: { $ne: 'D' } } }),
      config: this._configService.find({ query: { operationType: { $ne: 'D' } } }),
      currencies: this._currencyService.find({ query: { operationType: { $ne: 'D' } } }),
      code: this._articleService.getLasCode(),
      accounts: this._accountService.find({ query: { operationType: { $ne: 'D' } } }),
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ({
          categories,
          makes,
          priceLists,
          unitOfMeasurements,
          taxes,
          classifications,
          companies,
          variantTypes,
          config,
          currencies,
          variantValues,
          code,
          accounts,
        }) => {
          this.categories = this.withCategoryPaths(categories);

          this.makes = makes || [];
          this.priceLists = priceLists || [];
          this.refreshManualPriceRows();
          this.unitOfMeasurements = unitOfMeasurements || [];
          this.taxes = taxes || [];
          this.classifications = classifications || [];
          this.companies = companies || [];
          this.variantTypes = variantTypes || [];
          this.config = Array.isArray(config) ? config[0] : config;
          this.currencies = currencies || [];
          const values = Array.isArray(variantValues)
            ? variantValues
            : ((extractApiResult(variantValues) as VariantValue[]) ?? []);
          this.variantValues = values;
          this.allVariantValues = values;
          this.code = code.code;
          this.accounts = accounts;

          if (articleId) {
            this.getArticle(articleId);
          } else {
            this.setValueForm();
            this.setValueFormTax();
          }
        },
        error: (error) => {
          this._toastService.showToast(error);
        },
        complete: () => {
          this.processHierarchicalCategories();
          this.loading = false;
        },
      });
  }

  ngAfterViewInit() {
    this.focusEvent.emit(true);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.focusEvent.complete();
  }

  private refreshManualPriceRows(): void {
    const manualLists = (this.priceLists || []).filter((pl) => (pl as any).pricingMode === 'manual');
    this.manualPriceRows = manualLists.map((pl) => ({
      priceListId: pl._id,
      name: pl.name,
      price: null,
    }));
  }

  private loadManualPricesForArticle(articleId: string): void {
    this._priceListArticleService.getByArticle(articleId).subscribe((res: any) => {
      const extracted = extractApiResult(res);
      const items = Array.isArray(extracted) ? extracted : [];
      const byPriceListId: Record<string, number> = {};
      for (const it of items) {
        const plId = typeof it.priceList === 'string' ? it.priceList : it.priceList?._id;
        if (plId) byPriceListId[plId] = it.price;
      }
      this.manualPriceRows = this.manualPriceRows.map((row) => ({
        ...row,
        price: byPriceListId[row.priceListId] ?? row.price,
      }));
    });
  }

  private saveManualPricesForArticle(articleId: string): void {
    if (!this.manualPriceRows?.length) return;
    if (this.operation === 'view' || this.operation === 'delete') return;

    const requests = this.manualPriceRows
      .filter((r) => r.price != null && !isNaN(Number(r.price)))
      .map((r) =>
        this._priceListArticleService.upsert({
          priceList: r.priceListId,
          article: articleId,
          price: Number(r.price),
        })
      );

    if (!requests.length) return;

    forkJoin(requests).subscribe({
      next: () => {},
      error: (err) => this._toastService.showToast(err),
    });
  }

  public setValueForm(): void {
    // Configurar propiedades del artículo
    this.notes = this.article?.notes || [];
    this.tags = this.article?.tags || [];

    let codeArticle;
    if (this.operation === 'add' || this.operation === 'copy') {
      codeArticle = !this.code ? this.padString(1, this.config.article.code.validators.maxLength) : this.code;
    } else {
      codeArticle = this.article.code;
    }

    // Filtrar tipos de variantes si el artículo tiene variantes
    if (this.article?.variants && this.article.variants.length > 0) {
      const variantTypeIds = this.article.variants.map((item) =>
        typeof item.type === 'string' ? item.type : item.type._id
      );
      const uniqueTypeIds = [...new Set(variantTypeIds)];
      this.variantTypes = this.variantTypes.filter((variantType: any) => uniqueTypeIds.includes(variantType._id));
    }

    // Buscar objetos relacionados
    const categoryId = this.categoryParentId(this.article?.category);
    const category = this.categories?.find((item) => String(item._id) === String(categoryId));
    const classification = this.classifications?.find((item) => item._id === this.article?.classification?.toString());
    const make = this.makes?.find((item) => item._id === this.article?.make?.toString());
    const unitOfMeasurement = this.unitOfMeasurements?.find(
      (item) => item._id === this.article?.unitOfMeasurement?.toString()
    );
    const provider = this.companies?.find((item) => item._id === this.article?.provider?.toString());
    const salesAccounts = this.accounts?.find((item) => item._id === this.article?.salesAccount?.toString());
    const purchaseAccounts = this.accounts?.find((item) => item._id === this.article?.purchaseAccount?.toString());
    const articleCurrencyId =
      typeof this.article?.currency === 'string' ? this.article.currency : this.article?.currency?._id;
    const defaultCurrencyId =
      typeof this.config?.currency === 'string'
        ? this.config.currency
        : (this.config?.currency?._id ?? AppConfig.currency?._id);
    const currency =
      this.currencies?.find((item) => item._id === articleCurrencyId?.toString()) ??
      this.currencies?.find((item) => item._id === defaultCurrencyId?.toString()) ??
      null;

    const values = {
      _id: this.article?._id ?? '',
      type: this.article?.type ?? Type.Final,
      order: this.article?.order ?? 99,
      code: codeArticle,
      barcode: this.article?.barcode ?? '',
      make: make ?? null,
      category: category ?? null,
      description: this.article?.description ?? '',
      posDescription: this.article?.posDescription ?? '',
      unitOfMeasurement: unitOfMeasurement ?? null,
      printIn: this.article?.printIn ?? ArticlePrintIn.Counter,
      favourite: this.article?.favourite ?? false,
      observation: this.article?.observation ?? '',
      basePrice: this.article?.basePrice ?? 0,
      purchasePrice: this.article?.purchasePrice ?? 0,
      costPrice2: this.article?.costPrice2 ?? 0,
      costPrice: this.article?.costPrice ?? 0,
      markupPercentage: this.article?.markupPercentage ?? 0,
      markupPrice: this.article?.markupPrice ?? 0,
      salePrice: this.article?.salePrice ?? 0,
      markupPriceWithoutVAT: 0, // Campo calculado
      salePriceWithoutVAT: 0, // Campo calculado
      currency: currency,
      classification: classification ?? null,
      provider: provider ?? null,
      taxes: [],
      publishTiendaNube: this.article?.publishTiendaNube ?? false,
      publishWooCommerce: this.article?.publishWooCommerce ?? false,
      publishCatalog: this.article?.publishCatalog ?? false,
      season: this.article?.season ?? '',
      allowPurchase: this.article?.allowPurchase ?? true,
      allowSale: this.article?.allowSale ?? true,
      allowStock: this.article?.allowStock ?? true,
      allowSaleWithoutStock: this.article?.allowSaleWithoutStock ?? true,
      isWeigth: this.article?.isWeigth ?? false,
      quantityPerMeasure: this.article?.quantityPerMeasure ?? 1,
      allowMeasure: this.article?.allowMeasure ?? false,
      appointmentsEnabled: this.article?.appointmentsEnabled ?? false,
      time: this.article?.time ?? '',
      subscriptionMonths: this.article?.subscriptionMonths ?? 1,
      posKitchen: this.article?.posKitchen ?? false,
      codeProvider: this.article?.codeProvider ?? '',
      updateVariants: this.article?.updateVariants ?? true,
      weight: this.article?.weight ?? '',
      width: this.article?.width ?? '',
      height: this.article?.height ?? '',
      depth: this.article?.depth ?? '',
      m3: this.article?.m3 ?? '',
      showMenu: this.article?.showMenu ?? false,
      tiendaNubeId: this.article?.tiendaNubeId ?? null,
      wooId: this.article?.wooId ?? null,
      salePriceTN: this.article?.salePriceTN ?? 0,
      picture: this.article?.picture ?? '',
      picturePOS: this.article?.picturePOS ?? '',
      typeTN: this.article?.typeTN ?? true,
      categoryTN: Array.isArray(this.article?.categoryTN)
        ? this.article.categoryTN.map((id: any) => id?.toString())
        : [],
      visibleTN: this.article?.visibleTN ?? true,
      seoTitleTN: this.article?.seoTitleTN ?? '',
      seoDescriptionTN: this.article?.seoDescriptionTN ?? '',
      videoUrlTN: this.article?.videoUrlTN ?? '',
      salesAccount: salesAccounts ?? null,
      purchaseAccount: purchaseAccounts ?? null,
      brandTN: this.article?.brandTN ?? '',
      promotionalPriceTN: this.article?.promotionalPriceTN ?? 0,
      descriptionTN: this.article?.descriptionTN ?? '',
    };

    this.articleForm.patchValue(values);

    const taxesArray = this.articleForm.get('taxes') as FormArray;
    this.article?.taxes?.forEach((tax) => {
      const taxObject = this.taxes?.find((t) => t._id === tax.tax.toString()) ?? null;
      taxesArray.push(
        this._fb.group({
          tax: [taxObject, Validators.required],
          percentage: [tax.percentage, Validators.required],
          taxBase: [tax.taxBase, Validators.required],
          taxAmount: [tax.taxAmount, Validators.required],
        })
      );
    });

    if (this.article?.pictures && this.article?.pictures?.length > 0) {
      let pictures = this.articleForm.get('pictures') as FormArray;

      this.article?.pictures?.forEach((x) => {
        pictures.push(
          this._fb.group({
            _id: null,
            picture: x?.picture,
          })
        );
      });
    }

    // Cargar variantes existentes
    if (this.article?.variants?.length > 0 && this.variantTypes.length > 0) {
      this.loadExistingVariants();
    }
  }

  public setValueFormTax(): void {
    // Si no existe, inicializamos el objeto completo
    if (!this.articleTax) {
      this.articleTax = {
        _id: '',
        tax: null,
        percentage: 0,
        taxAmount: 0,
        taxBase: 0,
      };
    }

    // Valores que se van a setear en el Form
    const values = {
      tax: this.articleTax.tax,
      percentage: this.articleTax.percentage,
      taxAmount: this.articleTax.taxAmount,
    };

    this.taxForm.setValue(values);
  }

  public get currencySign(): string {
    return this.articleForm?.get('currency')?.value?.sign || AppConfig.currency?.sign || '$';
  }

  public changeTax(op: string): void {
    if (this.taxForm.value.tax) {
      let taxedAmount = 0;

      if (this.article) {
        taxedAmount = this.article.basePrice;
      }

      switch (op) {
        case 'tax':
          this.articleTax.tax = this.taxForm.value.tax;
          this.articleTax.percentage = this.articleTax.tax.percentage;
          this.articleTax.taxAmount = this.articleTax.tax.amount;
          if (this.articleTax.percentage && this.articleTax.percentage !== 0) {
            if (this.articleTax.tax.taxBase === TaxBase.Neto) {
              this.articleTax.taxBase = Number(this.roundNumber.transform(taxedAmount));
              this.articleTax.taxAmount = Number(
                this.roundNumber.transform((this.articleTax.taxBase * this.articleTax.percentage) / 100)
              );
            }
          }
          break;
        case 'percentage':
          this.articleTax.tax = this.taxForm.value.tax;
          this.articleTax.percentage = this.taxForm.value.percentage;
          this.articleTax.taxAmount = this.articleTax.tax.amount;
          if (this.articleTax.percentage && this.articleTax.percentage !== 0) {
            if (this.articleTax.tax.taxBase === TaxBase.Neto) {
              this.articleTax.taxBase = parseFloat(this.roundNumber.transform(taxedAmount) as any);

              this.articleTax.taxAmount = parseFloat(
                this.roundNumber.transform((this.articleTax.taxBase * this.articleTax.percentage) / 100) as any
              );
            }
          }
          break;
        case 'taxAmount':
          this.articleTax.tax = this.taxForm.value.tax;
          this.articleTax.taxAmount = this.taxForm.value.taxAmount;
          if (this.articleTax.percentage && this.articleTax.percentage !== 0) {
            if (this.articleTax.tax.taxBase === TaxBase.Neto) {
              this.articleTax.taxBase = parseFloat(this.roundNumber.transform(taxedAmount) as any);

              this.taxForm.value.percentage = this.roundNumber.transform(
                (this.articleTax.taxAmount * 100) / this.articleTax.taxBase
              );
              this.articleTax.percentage = this.taxForm.value.percentage;
            }
          }
          break;
        default:
          break;
      }
      // No reseteamos el formulario del artículo ni los typeahead al cambiar impuestos
      // Solo reflejamos los valores calculados en el formulario de impuestos
      this.taxForm.patchValue(
        {
          tax: this.articleTax.tax,
          percentage: this.articleTax.percentage,
          taxAmount: this.articleTax.taxAmount,
        },
        { emitEvent: false }
      );
    }
  }

  public deleteArticleTax(index: number): void {
    (this.articleForm.get('taxes') as FormArray).removeAt(index);
    this.updatePrices('taxes');
  }

  /**
   * Carga las variantes existentes del artículo en el FormArray
   */
  private loadExistingVariants(): void {
    const variantsArray = this.articleForm.get('variants') as FormArray;

    // Limpiar el array existente
    while (variantsArray.length !== 0) {
      variantsArray.removeAt(0);
    }

    this.article.variants.forEach((variant) => {
      const selectedType = this.variantTypes.find(
        (variantType) => variantType._id === (typeof variant.type === 'string' ? variant.type : variant.type._id)
      );

      const selectedValue = this.variantValues.find((variantValue) => {
        const valueId = typeof variant.value === 'string' ? variant.value : variant.value._id;
        return variantValue._id === valueId;
      });

      if (selectedType && selectedValue) {
        variantsArray.push(
          this._fb.group({
            type: [selectedType, Validators.required],
            value: [selectedValue, Validators.required],
          })
        );
      }
    });

    // Actualizar la vista agrupada por tipos
    this.setVariantByType(variantsArray.value);
  }

  returnTo(article?: Article) {
    if (this.property) {
      this.activeModal.close(article);
      return;
    }
    if (this.articleType === 'Variante') {
      return this._router.navigate(['/entities/articles/variants']);
    }
    return this._router.navigate(['/entities/articles']);
  }

  public getArticle(id: string) {
    this.loading = true;

    this._articleService
      .getById(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result: ApiResponse) => {
          this.article = result.result;
          if (this.operation === 'copy') {
            this.article._id = null;
            this.article.wooId = null;
            this.article.tiendaNubeId = null;
            this.article.creationDate = '';
            this.article.creationUser = null;
            this.article.updateDate = '';
            this.article.updateUser = null;
          }
          this.setValueForm();
          this.setValueFormTax();
          this.loadManualPricesForArticle(id);
        },
        error: (error) => {
          this._toastService.showToast(error);
        },
        complete: () => {
          this.loading = false;
        },
      });
  }

  async handleArticleOperation() {
    this.loading = true;
    this.articleForm.markAllAsTouched();
    if (this.articleForm.invalid) {
      this.loading = false;
      return;
    }

    if (this.uploadFileComponent) {
      await this.uploadFileComponent.uploadImages();
    }

    this.article = { ...this.article, ...this.articleForm.value };
    this.article.salePriceTN = Number(this.article.salePriceTN) || 0;
    this.article.promotionalPriceTN = Number(this.article.promotionalPriceTN) || 0;

    if (this.articleType === 'Variante') {
      this.article.type = Type.Variant;
    } else if (this.article.variants && this.article.variants.length > 0) {
      this.article.containsVariants = true;
    } else {
      this.article.containsVariants = false;
    }

    switch (this.operation) {
      case 'add':
      case 'copy':
        this.saveArticle();
        break;
      case 'update':
        this.updateArticle();
        break;
      case 'delete':
        this.deleteArticle();
        break;
      default:
        break;
    }
  }

  public addArticleTax(): void {
    if (this.taxForm.valid && this.taxForm.value.tax) {
      const selectedTax = this.taxForm.value.tax;
      const percentage = this.taxForm.value.percentage || 0;
      const taxAmount = this.taxForm.value.taxAmount || 0;

      // Verificar si el impuesto ya existe
      const taxesArray = this.articleForm.get('taxes') as FormArray;
      const taxExists = taxesArray.controls.some((control) => control.get('tax')?.value?._id === selectedTax._id);

      if (taxExists) {
        this._toastService.showToast({
          type: 'info',
          message: `El impuesto ${selectedTax.name} ya existe`,
        });
        return;
      }

      // Agregar el impuesto al FormArray
      taxesArray.push(
        this._fb.group({
          tax: [selectedTax, Validators.required],
          percentage: [percentage, Validators.required],
          taxBase: [this.articleForm.get('basePrice')?.value || 0, Validators.required],
          taxAmount: [taxAmount, Validators.required],
        })
      );

      // Limpiar el formulario
      this.taxForm.reset();
      this.taxForm.patchValue({
        percentage: 0,
        taxAmount: 0,
      });

      this._toastService.showToast({
        type: 'success',
        message: `Impuesto ${selectedTax.name} agregado correctamente`,
      });

      // Actualizar los precios después de agregar el impuesto
      this.updatePrices('taxes');
    } else {
      this._toastService.showToast({
        type: 'warning',
        message: 'Por favor seleccione un impuesto',
      });
    }
  }

  public saveArticle() {
    this._articleService
      .save(this.article)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result: ApiResponse) => {
          this._toastService.showToast(result);
          const savedArticle: Article = result.result?.result?._id
            ? result.result.result
            : result.result?._id
              ? result.result
              : null;
          if (result.status == 200 && savedArticle?._id) {
            this.loadManualPricesForArticle(savedArticle._id);
            this.saveManualPricesForArticle(savedArticle._id);
          }
          if (result.status == 200) this.returnTo(savedArticle);
        },
        error: (error) => {
          this._toastService.showToast(error);
        },
        complete: () => {
          this.loading = false;
        },
      });
  }

  public updateArticle() {
    this._articleService
      .update(this.article)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result: ApiResponse) => {
          this._toastService.showToast(result);
          if (result.status == 200 && (this.article?._id || result.result?._id)) {
            this.saveManualPricesForArticle((result.result?._id ?? this.article._id) as string);
          }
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

  public deleteArticle() {
    this._articleService
      .delete(this.article._id)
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

  onImagesUploaded(urls: string[]): void {
    // Solo actualizar si hay URLs nuevas, no si el array está vacío

    this.articleForm.get('picture')?.setValue(urls.length > 0 ? urls[0] : '');
    this.articleForm.get('picturePOS')?.setValue(urls.length > 0 ? urls[0] : '');
  }

  loadPosDescription(): void {
    if (this.articleForm?.value?.posDescription === '') {
      this.articleForm.patchValue({
        posDescription: this.articleForm.value.description.slice(0, 20),
      });
    }
  }

  updatePrices(op: string): void {
    let taxedAmount = 0;
    const taxesArray = this.articleForm.get('taxes') as FormArray;

    switch (op) {
      case 'basePrice':
        this.articleForm.patchValue({ costPrice: 0 });
        taxedAmount = this.articleForm.value.basePrice;

        if (taxesArray && taxesArray.length > 0) {
          this.totalTaxes = 0;
          taxesArray.controls.forEach((taxControl) => {
            const tax = taxControl.get('tax')?.value;
            const percentage = taxControl.get('percentage')?.value;
            if (tax && percentage && percentage !== 0) {
              taxControl.patchValue({ taxBase: taxedAmount });
              const taxAmount = this.roundNumber.transform((taxedAmount * percentage) / 100);
              taxControl.patchValue({ taxAmount: taxAmount });
              this.totalTaxes += parseFloat(taxAmount.toString());
            }
            this.articleForm.patchValue({
              costPrice: this.articleForm.value.costPrice + parseFloat(taxControl.get('taxAmount')?.value || 0),
            });
          });
        }
        this.articleForm.patchValue({
          costPrice: this.articleForm.value.costPrice + taxedAmount,
        });

        if (!(taxedAmount === 0 && this.articleForm.value.salePrice !== 0)) {
          const markupPrice = this.roundNumber.transform(
            (this.articleForm.value.costPrice * this.articleForm.value.markupPercentage) / 100
          );
          this.articleForm.patchValue({
            markupPrice: markupPrice,
            salePrice: this.articleForm.value.costPrice + parseFloat(markupPrice.toString()),
          });
        }
        break;

      case 'taxes':
        this.articleForm.patchValue({ costPrice: 0 });
        taxedAmount = this.articleForm.value.basePrice;

        if (taxesArray && taxesArray.length > 0) {
          this.totalTaxes = 0;
          taxesArray.controls.forEach((taxControl) => {
            this.articleForm.patchValue({
              costPrice: this.articleForm.value.costPrice + parseFloat(taxControl.get('taxAmount')?.value || 0),
            });
            this.totalTaxes += parseFloat(taxControl.get('taxAmount')?.value || 0);
          });
        }

        this.articleForm.patchValue({
          costPrice: this.articleForm.value.costPrice + taxedAmount,
        });

        if (!(taxedAmount === 0 && this.articleForm.value.salePrice !== 0)) {
          const markupPrice = this.roundNumber.transform(
            (this.articleForm.value.costPrice * this.articleForm.value.markupPercentage) / 100
          );
          this.articleForm.patchValue({
            markupPrice: markupPrice,
            salePrice: this.articleForm.value.costPrice + parseFloat(markupPrice.toString()),
          });
        }
        break;

      case 'markupPercentage':
        if (!(this.articleForm.value.basePrice === 0 && this.articleForm.value.salePrice !== 0)) {
          const markupPrice = this.roundNumber.transform(
            (this.articleForm.value.costPrice * this.articleForm.value.markupPercentage) / 100
          );
          this.articleForm.patchValue({
            markupPrice: markupPrice,
            salePrice: this.articleForm.value.costPrice + parseFloat(markupPrice.toString()),
          });
        }
        break;

      case 'markupPrice':
        if (!(this.articleForm.value.basePrice === 0 && this.articleForm.value.salePrice !== 0)) {
          const markupPercentage = this.roundNumber.transform(
            (this.articleForm.value.markupPrice / this.articleForm.value.costPrice) * 100
          );
          this.articleForm.patchValue({
            markupPercentage: markupPercentage,
            salePrice: this.articleForm.value.costPrice + this.articleForm.value.markupPrice,
          });
        }
        break;

      case 'salePrice':
        if (this.articleForm.value.basePrice === 0) {
          this.articleForm.patchValue({
            costPrice: 0,
            markupPercentage: 100,
            markupPrice: this.articleForm.value.salePrice,
          });
        } else {
          const markupPrice = this.articleForm.value.salePrice - this.articleForm.value.costPrice;
          const markupPercentage = this.roundNumber.transform((markupPrice / this.articleForm.value.costPrice) * 100);
          this.articleForm.patchValue({
            markupPrice: markupPrice,
            markupPercentage: markupPercentage,
          });
        }
        break;

      default:
        break;
    }

    // Redondear todos los valores
    this.articleForm.value.basePrice = this.roundNumber.transform(this.articleForm.value.basePrice);
    this.articleForm.value.costPrice = this.roundNumber.transform(this.articleForm.value.costPrice);
    this.articleForm.value.markupPercentage = this.roundNumber.transform(this.articleForm.value.markupPercentage);
    this.articleForm.value.markupPrice = this.roundNumber.transform(this.articleForm.value.markupPrice);
    this.articleForm.value.salePrice = this.roundNumber.transform(this.articleForm.value.salePrice);
    // Actualizar el artículo
    this.article = { ...this.article, ...this.articleForm.value };
  }

  addTag(tag: string): void {
    tag = tag.toUpperCase();
    if (!this.tags) this.tags = new Array();
    if (tag && tag !== '') {
      if (this.tags.indexOf(tag) == -1) {
        this.tags.push(tag);
      } else {
        this._toastService.showToast({ type: 'info', message: 'El tag ingresado ya existe.' });
      }
    } else {
      this._toastService.showToast({ type: 'warning', message: 'Debe ingresar un valor válido.' });
    }
  }

  deleteTag(tag: string): void {
    tag = tag.toUpperCase();
    if (tag) this.tags.splice(this.tags.indexOf(tag), 1);
  }

  addNote(note: string): void {
    note = note.toUpperCase();
    if (!this.notes) this.notes = new Array();
    if (note && note !== '') {
      if (this.notes.indexOf(note) == -1) {
        this.notes.push(note);
      } else {
        this._toastService.showToast({ type: 'info', message: 'La nota ingresada ya existe.' });
      }
    } else {
      this._toastService.showToast({ type: 'warning', message: 'Debe ingresar un valor válido.' });
    }
  }

  deleteNote(note: string): void {
    note = note.toUpperCase();
    if (note) this.notes.splice(this.notes.indexOf(note), 1);
  }

  fileChangeEvent(event: any, eCommerce: boolean): void {
    if (eCommerce) {
      this.filesToArray = <Array<File>>event.target.files;
      this.fileNameArray = this.filesToArray[0].name;
    } else {
      this.filesToUpload = <Array<File>>event.target.files;
      this.fileNamePrincipal = this.filesToUpload[0].name;

      if (event.target.files && event.target.files[0]) {
        const reader = new FileReader();
        reader.onload = (e: any) => {
          this.imageURL = e.target.result;
        };
        // Coloca la siguiente línea fuera del evento onload
        reader.readAsDataURL(event.target.files[0]);
      }
    }
  }

  async addPicture() {
    if (this.filesToArray && this.filesToArray.length > 0) {
      try {
        const result = await this._fileService.uploadImage('article', this.filesToArray);
        if (result) {
          let response;
          try {
            // Intentar parsear la respuesta como JSON
            response = JSON.parse(result as string);
          } catch (parseError) {
            response = { url: result };
          }

          // Verificar si tenemos una URL válida
          if (response && (response.url || typeof response === 'string')) {
            const imageUrl = response.url || response;

            // Agregar la imagen al array de pictures
            this.addPictureArray(imageUrl);
            this._toastService.showToast({
              type: 'success',
              message: 'Imagen agregada correctamente',
            });
            // Limpiar el input de archivo
            this.fileNameArray = '';
            this.filesToArray = [];
          } else {
            this._toastService.showToast({
              type: 'error',
              message: 'Respuesta del servidor no válida',
            });
          }
        } else {
          this._toastService.showToast({
            type: 'error',
            message: 'No se recibió respuesta del servidor',
          });
        }
      } catch (error) {
        this._toastService.showToast({
          type: 'error',
          message: 'Error al subir la imagen: ' + (error.message || error),
        });
      }
    } else {
      this._toastService.showToast({
        type: 'warning',
        message: 'Por favor seleccione una imagen',
      });
    }
  }

  async addPictureArray(picture: string) {
    const pictures = this.articleForm.get('pictures') as FormArray;

    pictures.push(
      this._fb.group({
        _id: null,
        picture: picture,
      })
    );
  }

  async deletePicture(index: number, picture: string) {
    if (index !== null) {
      let control = <FormArray>this.articleForm.get('pictures');
      control.removeAt(index);
    } else {
      this.article.picture = './../../../assets/img/default.jpg';
    }

    await this.deleteFile(picture);
  }

  async deleteFile(pictureDelete: string): Promise<boolean> {
    return new Promise<boolean>(async (resolve, reject) => {
      this._fileService.deleteImage(pictureDelete).subscribe(
        (result) => {
          resolve(true);
        },
        (error) => {
          this._toastService.showToast(error.messge);
          resolve(true);
        }
      );
    });
  }

  public addVariant(): void {
    const type: VariantType = this.variantTypeControl.value;
    const value: VariantValue = this.variantValueControl.value;

    if (!type?._id || !value?._id) {
      this._toastService.showToast({
        type: 'warning',
        message: 'Por favor seleccione un tipo y valor de variante',
      });
      return;
    }

    const newVariant = { type, value };

    // Verificar si la variante ya existe
    if (this.variantExists(newVariant)) {
      this._toastService.showToast({
        type: 'info',
        message: `La variante ${newVariant.type.name} - ${newVariant.value.description} ya existe`,
      });
      return;
    }

    // Verificar límite de tipos de variantes (máximo 2 tipos diferentes)
    const variantsArray = this.articleForm.get('variants') as FormArray;
    const existingTypes = new Set(variantsArray.value.map((v) => v.type._id));

    if (!existingTypes.has(newVariant.type._id) && existingTypes.size >= 2) {
      this._toastService.showToast({
        type: 'info',
        message: 'No puedes agregar más de dos tipos de variantes diferentes',
      });
      return;
    }

    // Agregar la nueva variante al FormArray
    variantsArray.push(
      this._fb.group({
        _id: [null],
        type: [newVariant.type, Validators.required],
        value: [newVariant.value, Validators.required],
      })
    );

    // Actualizar la vista agrupada
    this.setVariantByType(variantsArray.value);

    this.variantValueControl.setValue(null, { emitEvent: false });

    this._toastService.showToast({
      type: 'success',
      message: `Variante ${newVariant.type.name} - ${newVariant.value.description} agregada correctamente`,
    });
  }

  public variantExists(variant: any): boolean {
    const variantsArray = this.articleForm.get('variants') as FormArray;

    return variantsArray.value.some(
      (existingVariant) =>
        existingVariant.type._id === variant.type._id && existingVariant.value._id === variant.value._id
    );
  }

  public deleteVariant(variant: any): void {
    const variantsArray = this.articleForm.get('variants') as FormArray;
    const variantIndex = variantsArray.value.findIndex((v: any) => v.value._id === variant._id);

    if (variantIndex === -1) {
      this._toastService.showToast({ type: 'error', message: 'No se encontró la variante a eliminar' });
      return;
    }

    const variantData = variantsArray.value[variantIndex];
    const sameTypeVariants = variantsArray.value.filter((v) => v.type._id === variantData.type._id);

    if (sameTypeVariants.length === 1) {
      this._toastService.showToast({ type: 'info', message: 'No se puede eliminar la única variante de este tipo' });
      return;
    }

    variantsArray.removeAt(variantIndex);
    this.setVariantByType(variantsArray.value);

    this._toastService.showToast({
      type: 'success',
      message: `Variante ${variantData.type.name} - ${variantData.value.description} eliminada correctamente`,
    });
  }

  private setVariantByType(variants: any[]): void {
    // Crear un mapa para almacenar los valores únicos por tipo
    const typeMap = new Map<string, { type: any; value: any[] }>();

    // Procesar cada variante
    for (let variant of variants) {
      const typeId = variant.type._id;

      if (typeMap.has(typeId)) {
        // Si el tipo ya existe, agregar el valor si no está ya presente
        let existing = typeMap.get(typeId);
        const existingValues = existing.value;
        const valueExists = existingValues.some((val) => val._id === variant.value._id);

        if (!valueExists) {
          existingValues.push(variant.value);
        }
      } else {
        // Si el tipo no existe, agregar un nuevo tipo con su valor
        typeMap.set(typeId, {
          type: variant.type,
          value: [variant.value],
        });
      }
    }

    // Convertir el mapa a un array
    this.variantsByTypes = Array.from(typeMap.values());
  }

  public getVariantValuesByType(variantType: VariantType): void {
    if (!variantType) {
      this.variantValues = [];
      return;
    }

    const allValues = Array.isArray(this.allVariantValues) ? this.allVariantValues : [];

    // Filtrar los valores de variantes que pertenecen al tipo seleccionado
    // desde todos los valores disponibles
    this.variantValues = allValues.filter((value) => {
      let typeId = null;

      if (value.type) {
        // Si type es un objeto
        if (typeof value.type === 'object' && value.type._id) {
          typeId = value.type._id;
        }
        // Si type es un string (ID)
        else if (typeof value.type === 'string') {
          typeId = value.type;
        }
      }

      return typeId === variantType._id;
    });
  }

  padString(n, length) {
    n = n.toString();
    while (n.length < length) {
      n = '0' + n;
    }

    return n;
  }

  private categoryParentId(parent: unknown): string | null {
    if (parent == null || parent === '') {
      return null;
    }
    if (typeof parent === 'string') {
      return parent;
    }
    if (typeof parent === 'object' && '_id' in parent && (parent as { _id?: unknown })._id != null) {
      return String((parent as { _id: unknown })._id);
    }
    return String(parent);
  }

  private withCategoryPaths(categories: Category[] | null | undefined): (Category & { path: string })[] {
    const list = Array.isArray(categories) ? categories : [];
    const byId = new Map(list.map((category) => [String(category._id), category]));

    return list
      .map((category) => ({
        ...category,
        path: this.buildCategoryPath(category, byId),
      }))
      .sort((a, b) => a.path.localeCompare(b.path, 'es', { sensitivity: 'base' }));
  }

  private buildCategoryPath(category: Category, byId: Map<string, Category>): string {
    const names: string[] = [];
    const seen = new Set<string>();
    let current: Category | undefined = category;

    while (current && !seen.has(String(current._id))) {
      seen.add(String(current._id));
      if (current.description) {
        names.unshift(current.description);
      }
      const parentId = this.categoryParentId(current.parent);
      current = parentId ? byId.get(parentId) : undefined;
    }

    return names.join(' -> ') || category.description || '';
  }

  public processHierarchicalCategories(): void {
    const hierarchicalItems: HierarchicalItem[] = [];
    const categoriesTN = (this.categories || []).filter((category) => category.tiendaNubeId);
    const byId = new Map(categoriesTN.map((category) => [String(category._id), category]));
    const childrenByParentId = new Map<string, typeof categoriesTN>();

    for (const category of categoriesTN) {
      const parentId = this.categoryParentId(category.parent);
      if (!parentId || !byId.has(parentId)) {
        continue;
      }
      const children = childrenByParentId.get(parentId) ?? [];
      children.push(category);
      childrenByParentId.set(parentId, children);
    }

    const byOrder = (a: { order?: number; description?: string }, b: { order?: number; description?: string }) =>
      (a.order || 0) - (b.order || 0) || (a.description || '').localeCompare(b.description || '', 'es');

    const roots = categoriesTN.filter((category) => {
      const parentId = this.categoryParentId(category.parent);
      return !parentId || !byId.has(parentId);
    });

    const seen = new Set<string>();
    const appendBranch = (category: (typeof categoriesTN)[number], level: number) => {
      const id = String(category._id);
      if (seen.has(id)) {
        return;
      }
      seen.add(id);

      hierarchicalItems.push({
        _id: category.tiendaNubeId.toString(),
        name: category.description,
        level,
      });

      const children = [...(childrenByParentId.get(id) ?? [])].sort(byOrder);
      for (const child of children) {
        appendBranch(child, level + 1);
      }
    };

    [...roots].sort(byOrder).forEach((category) => appendBranch(category, 0));
    categoriesTN
      .filter((category) => !seen.has(String(category._id)))
      .sort(byOrder)
      .forEach((category) => appendBranch(category, 0));

    this.hierarchicalCategories = hierarchicalItems;
    this.updateCategoriesDisplayText();
  }

  public updateCategoriesDisplayText(): void {
    const selectedCount = this.articleForm.get('categoryTN')?.value?.length || 0;
    if (selectedCount === 0) {
      this.categoriesDisplayText = '';
    } else {
      this.categoriesDisplayText = `Items + ${selectedCount} seleccionados`;
    }
  }

  public onEnter(event: KeyboardEvent): void {
    const el = event.target as HTMLElement | null;
    if (el?.closest?.('.tox-tinymce')) {
      event.preventDefault();
      return;
    }

    if (this.articleForm.valid) {
      this.handleArticleOperation();
    }
  }
}
