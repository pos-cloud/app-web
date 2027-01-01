import { CommonModule } from '@angular/common';
import { Component, EventEmitter, OnDestroy, OnInit, QueryList, ViewChildren, ViewEncapsulation } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ApplicationService } from '@core/services/application.service';
import { AuthService } from '@core/services/auth.service';
import { ConfigService } from '@core/services/config.service';
import { FeArService } from '@core/services/fe-ar.service';
import { PrintService } from '@core/services/print.service';
import { TiendaNubeService } from '@core/services/tienda-nube.service';
import { NgbAccordionModule, NgbDropdownModule, NgbModule } from '@ng-bootstrap/ng-bootstrap';
import { TranslateModule } from '@ngx-translate/core';
import { ColorPaletteComponent } from '@shared/components/color-palette/color-palette.component';
import { ProgressbarModule } from '@shared/components/progressbar/progressbar.module';
import { TypeaheadDropdownComponent } from '@shared/components/typehead-dropdown/typeahead-dropdown.component';
import { UploadFileComponent } from '@shared/components/upload-file/upload-file.component';
import { FocusDirective } from '@shared/directives/focus.directive';
import { PipesModule } from '@shared/pipes/pipes.module';
import { ApiResponse, Application, Article, FeArIntegrationEntry, PrintType } from '@types';
import { CompanyService } from 'app/core/services/company.service';
import { ToastService } from 'app/shared/components/toast/toast.service';
import * as printJS from 'print-js';
import { of, Subject } from 'rxjs';
import { switchMap, takeUntil } from 'rxjs/operators';
import { ArticleService } from '../../../core/services/article.service';
import { DepositService } from '../../../core/services/deposit.service';
import { PaymentMethodService } from '../../../core/services/payment-method.service';
import { PriceListService } from '../../../core/services/price-list.service';
import { ShipmentMethodService } from '../../../core/services/shipment-method.service';
import { TransactionTypeService } from '../../../core/services/transaction-type.service';
import { TranslateMePipe } from '../../../shared/pipes/translate-me';

/** Franjas que ofrece la reserva online, con sus horarios por defecto. */
const BOOKING_PERIODS = [
  { id: 'morning', label: 'Mañana', from: '08:00', to: '12:00' },
  { id: 'afternoon', label: 'Tarde', from: '13:00', to: '18:00' },
  { id: 'night', label: 'Noche', from: '18:00', to: '22:00' },
] as const;

const DEFAULT_BOOKING_DAYS = [1, 2, 3, 4, 5, 6];

@Component({
  selector: 'app-applications',
  templateUrl: './applications.component.html',
  styleUrls: ['./applications.component.scss'],
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  imports: [
    FormsModule,
    ReactiveFormsModule,
    FocusDirective,
    ProgressbarModule,
    PipesModule,
    NgbAccordionModule,
    TranslateModule,
    NgbModule,
    CommonModule,
    NgbDropdownModule,
    TypeaheadDropdownComponent,
    ColorPaletteComponent,
    UploadFileComponent,
  ],
  providers: [TranslateMePipe],
})
export class ListApplicationsComponent implements OnInit, OnDestroy {
  @ViewChildren(UploadFileComponent) catalogImages: QueryList<UploadFileComponent>;
  public title: string = 'Listado de Aplicaciones';
  public application: Application;
  public integracionesForm: FormGroup;
  public loading: boolean = false;
  public feArCsrLoadingIndex: number | null = null;
  public feArCrtLoadingIndex: number | null = null;
  public feArSaveLoadingIndex: number | null = null;
  public scaleCsvLoading: boolean = false;
  public accessControlLoading: boolean = false;
  public accessControlConnectLoading: boolean = false;
  public accessControlSyncLoading: boolean = false;
  public accessControlLevels: { id: string; name: string }[] = [];
  public focusEvent = new EventEmitter<boolean>();
  public feArPendingCrtFiles: File[][] = [];

  private destroy$ = new Subject<void>();

  constructor(
    private fb: FormBuilder,
    public _tiendaNubeService: TiendaNubeService,
    public _applicationService: ApplicationService,
    private _toastService: ToastService,
    public translatePipe: TranslateMePipe,
    public _transactionTypeService: TransactionTypeService,
    public _shipmentMethodService: ShipmentMethodService,
    public _paymentMethodService: PaymentMethodService,
    public _companyService: CompanyService,
    public _articleService: ArticleService,
    public _configService: ConfigService,
    public _printService: PrintService,
    public _authService: AuthService,
    public _depositService: DepositService,
    public _priceListService: PriceListService,
    public _feArService: FeArService
  ) {
    this.integracionesForm = this.fb.group({
      _id: ['', []],
      tiendaNube: this.fb.group({
        userId: [0],
        token: [''],
        transactionType: [null],
        shipmentMethod: [null],
        paymentMethod: [null],
        company: [null],
        article: [null],
        deposit: [null],
      }),
      wooCommerce: this.fb.group({
        key: [''],
        secret: [''],
        url: [''],
        transactionType: [null],
        shipmentMethod: [null],
        paymentMethod: [null],
        company: [null],
        article: [null],
      }),
      catalog: this.fb.group({
        primaryColor: ['#8F3F22'],
        backgroundColor: ['#E9EFE3'],
        transactionType: [null],
        priceList: [null],
        logo: [''],
        cover: [''],
        name: [''],
        title: [''],
        description: [''],
        whatsapp: [''],
        instagram: [''],
        facebook: [''],
      }),
      appointments: this.fb.group({
        enabled: [false],
        name: [''],
        address: [''],
        logo: [''],
        primaryColor: ['#0275d8'],
        whatsapp: [''],
        mode: ['period'],
        slotStep: [30],
        defaultDuration: [30],
        reminderEmail: [true],
        days: [[...DEFAULT_BOOKING_DAYS]],
        maxDaysAhead: [60],
        periods: this.fb.array(
          BOOKING_PERIODS.map((p) => this.fb.group({ id: [p.id], from: [p.from], to: [p.to], enabled: [true] }))
        ),
      }),
      accessControl: this.fb.group({
        appKey: [''],
        secretKey: [''],
        accessLevelId: [''],
      }),
      menu: this.fb.group({
        portain: [''],
        background: [''],
        article: this.fb.group({
          font: [''],
          size: [0],
          color: [''],
          style: [''],
          weight: [''],
        }),

        category: this.fb.group({
          font: [''],
          size: [0],
          color: [''],
          style: [''],
          weight: [''],
        }),

        price: this.fb.group({
          font: [''],
          size: [0],
          color: [''],
          style: [''],
          weight: [''],
        }),

        observation: this.fb.group({
          font: [''],
          size: [0],
          color: [''],
          style: [''],
          weight: [''],
        }),
      }),
      feAr: this.fb.array([
        this.fb.group({
          companyName: [''],
          identificationValue: [''],
          file: [''],
        }),
      ]),
    });
  }

  /** Días para la reserva online, de lunes a domingo (0 = domingo). */
  protected readonly bookingDays = [
    { value: 1, label: 'Lun' },
    { value: 2, label: 'Mar' },
    { value: 3, label: 'Mié' },
    { value: 4, label: 'Jue' },
    { value: 5, label: 'Vie' },
    { value: 6, label: 'Sáb' },
    { value: 0, label: 'Dom' },
  ];
  protected readonly bookingPeriods = BOOKING_PERIODS;
  protected readonly bookingLink = `https://appointments.poscloud.ar/${localStorage.getItem('company') || ''}`;

  protected get bookingPeriodsArray(): FormArray {
    return this.integracionesForm.get('appointments.periods') as FormArray;
  }

  protected isBookingDay(day: number): boolean {
    const days: number[] = this.integracionesForm.get('appointments.days')?.value ?? [];
    return days.includes(day);
  }

  protected toggleBookingDay(day: number): void {
    const control = this.integracionesForm.get('appointments.days');
    const days: number[] = control?.value ?? [];
    control?.setValue(days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort());
  }

  ngOnInit() {
    this.loading = true;
    this.getApplication();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.focusEvent.complete();
  }

  get feArEntries(): FormArray {
    return this.integracionesForm.get('feAr') as FormArray;
  }

  private createFeArEntryGroup(initial?: Partial<FeArIntegrationEntry>): FormGroup {
    return this.fb.group({
      companyName: [initial?.companyName ?? ''],
      identificationValue: [initial?.identificationValue ?? ''],
      file: [initial?.file ?? ''],
    });
  }

  private normalizeFeArFromApplication(): FeArIntegrationEntry[] {
    const raw = this.application?.feAr as unknown;
    if (!raw) {
      return [];
    }
    if (Array.isArray(raw)) {
      return (raw as FeArIntegrationEntry[]).map((e) => ({
        companyName: (e?.companyName ?? '').toString(),
        identificationValue: (e?.identificationValue ?? '').toString(),
        file: (e?.file ?? '').toString(),
      }));
    }
    const legacy = raw as { companyName?: string; identificationValue?: string };
    if (legacy.companyName || legacy.identificationValue) {
      return [
        {
          companyName: legacy.companyName ?? '',
          identificationValue: legacy.identificationValue ?? '',
          file: '',
        },
      ];
    }
    return [];
  }

  public addFeArEntry(): void {
    this.feArEntries.push(this.createFeArEntryGroup());
    this.feArPendingCrtFiles.push([]);
  }

  public removeFeArEntry(index: number): void {
    this.feArEntries.removeAt(index);
    this.feArPendingCrtFiles.splice(index, 1);
    this.clearFeArRowLoading(index);
    this.application.feAr = this.feArEntries.value;
    this.updateApplication();
  }

  public isFeArCsrLoading(index: number): boolean {
    return this.feArCsrLoadingIndex === index;
  }

  public isFeArCrtLoading(index: number): boolean {
    return this.feArCrtLoadingIndex === index;
  }

  public isFeArSaveLoading(index: number): boolean {
    return this.feArSaveLoadingIndex === index;
  }

  public isFeArRowBusy(index: number): boolean {
    return (
      this.feArCsrLoadingIndex === index || this.feArCrtLoadingIndex === index || this.feArSaveLoadingIndex === index
    );
  }

  private clearFeArRowLoading(index: number): void {
    if (this.feArCsrLoadingIndex === index) {
      this.feArCsrLoadingIndex = null;
    }
    if (this.feArCrtLoadingIndex === index) {
      this.feArCrtLoadingIndex = null;
    }
    if (this.feArSaveLoadingIndex === index) {
      this.feArSaveLoadingIndex = null;
    }
  }

  ngAfterViewInit() {
    this.focusEvent.emit(true);
  }

  public getApplication() {
    this._applicationService
      .find({
        project: { _id: 1 },
        query: { operationType: { $ne: 'D' } },
      })
      .pipe(
        takeUntil(this.destroy$),
        switchMap((result) => {
          const list = Array.isArray(result) ? result : (result?.result ?? []);
          const application = list[0];
          if (!application?._id) {
            return of(null);
          }
          return this._applicationService.getById(application._id);
        })
      )
      .subscribe({
        next: (result: ApiResponse | null) => {
          if (!result) {
            this.setValuesForm();
            return;
          }
          if (result.status === 200) {
            this.application = Array.isArray(result.result) ? result.result[0] : result.result;
            this.setValuesForm();
            this.loadAccessControlLevels();
          } else {
            this._toastService.showToast(result);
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

  setValuesForm() {
    const tiendaNube = this.application?.tiendaNube;
    const wooCommerce = this.application?.wooCommerce;
    const catalog = this.application?.catalog;
    let values = {
      _id: this.application?._id ?? '',
      tiendaNube: {
        userId: tiendaNube?.userId ?? 0,
        token: tiendaNube?.token ?? '',
        transactionType: tiendaNube?.transactionType ?? null,
        shipmentMethod: tiendaNube?.shipmentMethod ?? null,
        paymentMethod: tiendaNube?.paymentMethod ?? null,
        company: tiendaNube?.company ?? null,
        article: tiendaNube?.article ?? null,
        deposit: tiendaNube?.deposit ?? null,
      },

      wooCommerce: {
        key: wooCommerce?.key ?? '',
        secret: wooCommerce?.secret ?? '',
        url: wooCommerce?.url ?? '',
        transactionType: wooCommerce?.transactionType ?? null,
        shipmentMethod: wooCommerce?.shipmentMethod ?? null,
        paymentMethod: wooCommerce?.paymentMethod ?? null,
        company: wooCommerce?.company ?? null,
        article: wooCommerce?.article ?? null,
      },

      catalog: {
        primaryColor: catalog?.primaryColor || '#8F3F22',
        backgroundColor: catalog?.backgroundColor || '#E9EFE3',
        transactionType: catalog?.transactionType ?? null,
        priceList: catalog?.priceList ?? null,
        logo: catalog?.logo ?? '',
        cover: catalog?.cover ?? '',
        name: catalog?.name ?? '',
        title: catalog?.title ?? '',
        description: catalog?.description ?? '',
        whatsapp: catalog?.whatsapp ?? '',
        instagram: catalog?.instagram ?? '',
        facebook: catalog?.facebook ?? '',
      },

      accessControl: {
        appKey: this.application?.accessControl?.appKey ?? '',
        secretKey: '',
        accessLevelId: this.application?.accessControl?.accessLevelId ?? '',
      },

      appointments: {
        enabled: this.application?.appointments?.enabled ?? false,
        name: this.application?.appointments?.name ?? '',
        address: this.application?.appointments?.address ?? '',
        logo: this.application?.appointments?.logo ?? '',
        primaryColor: this.application?.appointments?.primaryColor || '#0275d8',
        whatsapp: this.application?.appointments?.whatsapp ?? '',
        mode: this.application?.appointments?.mode === 'exact' ? 'exact' : 'period',
        slotStep: this.application?.appointments?.slotStep || 30,
        defaultDuration: this.application?.appointments?.defaultDuration || 30,
        reminderEmail: this.application?.appointments?.reminderEmail !== false,
        days: this.application?.appointments?.days?.length
          ? this.application.appointments.days
          : [...DEFAULT_BOOKING_DAYS],
        maxDaysAhead: this.application?.appointments?.maxDaysAhead ?? 60,
        periods: BOOKING_PERIODS.map((p) => {
          const own = this.application?.appointments?.periods?.find((x) => x.id === p.id);
          return { id: p.id, from: own?.from || p.from, to: own?.to || p.to, enabled: own?.enabled ?? true };
        }),
      },

      menu: {
        portain: this.application?.menu?.portain ?? '',
        background: this.application?.menu?.background ?? '',

        article: {
          font: this.application?.menu?.article?.font ?? '',
          size: this.application?.menu?.article?.size ?? 0,
          color: this.application?.menu?.article?.color ?? '',
          style: this.application?.menu?.article?.style ?? '',
          weight: this.application?.menu?.article?.weight ?? '',
        },
        category: {
          font: this.application?.menu?.category?.font ?? '',
          size: this.application?.menu?.category?.size ?? 0,
          color: this.application?.menu?.category?.color ?? '',
          style: this.application?.menu?.category?.style ?? '',
          weight: this.application?.menu?.category?.weight ?? '',
        },
        price: {
          font: this.application?.menu?.price?.font ?? '',
          size: this.application?.menu?.price?.size ?? 0,
          color: this.application?.menu?.price?.color ?? '',
          style: this.application?.menu?.price?.style ?? '',
          weight: this.application?.menu?.price?.weight ?? '',
        },
        observation: {
          font: this.application?.menu?.observation?.font ?? '',
          size: this.application?.menu?.observation?.size ?? 0,
          color: this.application?.menu?.observation?.color ?? '',
          style: this.application?.menu?.observation?.style ?? '',
          weight: this.application?.menu?.observation?.weight ?? '',
        },
      },
    };

    this.integracionesForm.patchValue(values);

    const feArArray = this.feArEntries;
    feArArray.clear();
    const feArItems = this.normalizeFeArFromApplication();
    if (feArItems.length === 0) {
      feArArray.push(this.createFeArEntryGroup());
    } else {
      feArItems.forEach((item) => feArArray.push(this.createFeArEntryGroup(item)));
    }
    this.feArPendingCrtFiles = feArArray.controls.map(() => []);
  }

  public printQr() {
    this.loading = true;

    this._printService
      .toPrint(PrintType.Qr, {})
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result: Blob | ApiResponse) => {
          if (!result) {
            this._toastService.showToast({ message: 'Error al generar el PDF' });
            return;
          }
          if (result instanceof Blob) {
            try {
              const blobUrl = URL.createObjectURL(result);
              printJS(blobUrl);
            } catch (e) {
              this._toastService.showToast({ message: 'Error al generar el PDF' });
            }
          } else {
            this._toastService.showToast(result);
          }
        },
        error: (error) => {
          this._toastService.showToast({ message: 'Error al generar el PDF' });
        },
        complete: () => {
          this.loading = false;
        },
      });
  }

  public connectClaude(): void {
    window.open(
      'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=POS%20Cloud&connectorUrl=https%3A%2F%2Fmcp.poscloud.ar%2Fmcp',
      '_blank',
      'noopener'
    );
  }

  public generateWebhook() {
    this.loading = true;
    this._tiendaNubeService
      .createWebhookTn()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result: ApiResponse) => {
          this._toastService.showToast(result);
        },
        error: (error) => {
          this._toastService.showToast(error);
        },
        complete: () => {
          this.loading = false;
        },
      });
  }

  public downloadScaleModel(): void {
    this.scaleCsvLoading = true;

    // isWeigth: typo histórico en DB; proyectarlo es obligatorio porque $match va después de $project
    this._articleService
      .getAll({
        project: {
          code: 1,
          description: 1,
          salePrice: 1,
          isWeigth: 1,
          'category.description': 1,
          operationType: 1,
        },
        match: {
          isWeigth: true,
          operationType: { $ne: 'D' },
        },
        sort: { description: 1 },
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          const raw = response?.result ?? response?.articles ?? [];
          const articles: Article[] = (Array.isArray(raw) ? raw : []).filter((article) => !!article?.isWeigth);

          if (!articles.length) {
            this._toastService.showToast(
              null,
              'info',
              '',
              'No hay productos pesables para exportar. Marque “¿Es Pesable?” = Sí en los artículos.'
            );
            this.scaleCsvLoading = false;
            return;
          }

          const csv = this.buildSystelCuoraCsv(articles);
          const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'systel-cuora-max.csv';
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(url);
          document.body.removeChild(a);
          this.scaleCsvLoading = false;
        },
        error: (error) => {
          this._toastService.showToast(error);
          this.scaleCsvLoading = false;
        },
      });
  }

  public downloadAccessControlModel(): void {
    this.accessControlLoading = true;

    this._applicationService
      .downloadAccessControlExcel()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          const url = window.URL.createObjectURL(response.body);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'control-de-acceso.xlsx';
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(url);
          document.body.removeChild(a);

          if (this.application) {
            this.application.accessControl = { lastExportDate: new Date().toISOString() };
          }

          const exported = Number(response.headers.get('X-Exported-Count') ?? 0);
          const skipped = Number(response.headers.get('X-Skipped-Count') ?? 0);
          if (skipped > 0) {
            this._toastService.showToast(
              null,
              'warning',
              '',
              `Se exportaron ${exported} socios. Quedaron afuera ${skipped} por no tener un DNI válido o tenerlo repetido.`
            );
          }
          this.accessControlLoading = false;
        },
        error: () => {
          this._toastService.showToast(null, 'danger', '', 'No se pudo generar la planilla de control de acceso.');
          this.accessControlLoading = false;
        },
      });
  }

  private loadAccessControlLevels(): void {
    if (!this.application?.accessControl?.appKey) {
      return;
    }
    this._applicationService
      .getAccessControlLevels()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result) => {
          if (result?.status === 200) {
            this.accessControlLevels = result.result ?? [];
          }
        },
      });
  }

  public connectAccessControl(): void {
    const accessControl = this.integracionesForm.get('accessControl')?.value ?? {};
    this.accessControlConnectLoading = true;
    this._applicationService
      .connectAccessControl({
        appKey: accessControl.appKey,
        secretKey: accessControl.secretKey,
        accessLevelId: accessControl.accessLevelId,
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result) => {
          if (result?.status !== 200) {
            this._toastService.showToast(result);
            this.accessControlConnectLoading = false;
            return;
          }
          this.accessControlLevels = result.result?.accessLevels ?? [];
          if (this.application) {
            this.application.accessControl = {
              ...(this.application.accessControl ?? {}),
              appKey: result.result?.appKey,
              groupId: result.result?.groupId,
              accessLevelId: result.result?.accessLevelId,
            };
          }
          this.integracionesForm.get('accessControl.secretKey')?.setValue('');
          if (result.result?.accessLevelId) {
            this.integracionesForm.get('accessControl.accessLevelId')?.setValue(result.result.accessLevelId);
          } else if (this.accessControlLevels.length === 1) {
            this.integracionesForm.get('accessControl.accessLevelId')?.setValue(this.accessControlLevels[0].id);
          }
          this._toastService.showToast(null, 'success', '', 'Hik-Connect quedó conectado.');
          this.accessControlConnectLoading = false;
        },
        error: () => {
          this._toastService.showToast(null, 'danger', '', 'No se pudo conectar con Hik-Connect.');
          this.accessControlConnectLoading = false;
        },
      });
  }

  public syncAccessControlMembers(): void {
    const accessLevelId = this.integracionesForm.get('accessControl.accessLevelId')?.value;
    if (!accessLevelId) {
      this._toastService.showToast(null, 'warning', '', 'Elegí el nivel de acceso antes de sincronizar.');
      return;
    }

    this.accessControlSyncLoading = true;
    this._applicationService
      .connectAccessControl({ accessLevelId })
      .pipe(
        takeUntil(this.destroy$),
        switchMap((connectResult) => {
          if (connectResult?.status !== 200) {
            throw connectResult;
          }
          return this._applicationService.syncAccessControlMembers();
        })
      )
      .subscribe({
        next: (result) => {
          if (result?.status !== 200) {
            this._toastService.showToast(result);
            this.accessControlSyncLoading = false;
            return;
          }
          const synced = Number(result.result?.synced ?? 0);
          const skipped = Number(result.result?.skipped ?? 0);
          const failed = Array.isArray(result.result?.failed) ? result.result.failed.length : 0;
          if (this.application) {
            this.application.accessControl = {
              ...(this.application.accessControl ?? {}),
              lastSyncDate: new Date().toISOString(),
              lastSyncCount: synced,
              lastSyncSkipped: skipped,
              accessLevelId,
            };
          }
          if (failed > 0) {
            this._toastService.showToast(
              null,
              'warning',
              '',
              `Se sincronizaron ${synced} socios. Quedaron afuera ${skipped}. No se pudieron ${failed}.`
            );
          } else if (skipped > 0) {
            this._toastService.showToast(
              null,
              'warning',
              '',
              `Se sincronizaron ${synced} socios. Quedaron afuera ${skipped} por no tener un DNI válido o tenerlo repetido.`
            );
          } else {
            this._toastService.showToast(null, 'success', '', `Se sincronizaron ${synced} socios.`);
          }
          this.accessControlSyncLoading = false;
        },
        error: () => {
          this._toastService.showToast(null, 'danger', '', 'No se pudieron sincronizar los socios.');
          this.accessControlSyncLoading = false;
        },
      });
  }

  /** CSV Systel Cuora Max / Qendra: sin cabecera, columnas separadas por tabulador. */
  private buildSystelCuoraCsv(articles: Article[]): string {
    const escapeField = (value: string): string =>
      (value ?? '')
        .toString()
        .replace(/[\t\r\n]+/g, ' ')
        .trim();

    const rows = articles.map((article) => {
      const categoryName = escapeField(article.category?.description ?? (article as any)['category.description'] ?? '');
      const code = escapeField((article.code ?? '').toString());
      const description = escapeField((article.description ?? '').toString());
      const salePrice = Math.round(Number(article.salePrice) || 0).toString();

      // Nombre sección | Codigo PLU | Descripcion | Numero PLU | Precio Lista 1 | Precio Lista 2 | Tipo de Venta | Vencimiento
      return [categoryName, code, description, code, salePrice, salePrice, 'PESO', '0'].join('\t');
    });

    return rows.join('\r\n');
  }

  public generateCRS(index: number) {
    const group = this.feArEntries.at(index) as FormGroup;
    const companyName = (group.get('companyName')?.value ?? '').toString().trim();
    const identificationValue = (group.get('identificationValue')?.value ?? '').toString().trim();
    if (!companyName || !identificationValue) {
      this._toastService.showToast(null, 'warning', '', 'Ingrese el CN y el CUIT.');
      return;
    }

    this.feArCsrLoadingIndex = index;
    this._feArService
      .generateCRS(companyName, identificationValue)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result: Blob | unknown) => {
          if (result instanceof Blob) {
            const url = window.URL.createObjectURL(result);
            const a = document.createElement('a');
            a.href = url;
            const safeId = identificationValue.replace(/[^\dA-Za-z_-]/g, '') || 'solicitud';
            a.download = `${safeId}.csr`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
            this.clearFeArCrtAfterNewCsr(index);
          } else {
            this._toastService.showToast(null, 'danger', '', 'No se pudo generar el certificado.');
          }
        },
        error: () => {
          this._toastService.showToast(null, 'danger', '', 'Error al generar el certificado.');
          this.feArCsrLoadingIndex = null;
        },
        complete: () => {
          this.feArCsrLoadingIndex = null;
        },
      });
  }

  /** Un CSR nuevo invalida el CRT. Se limpia el nombre guardado para obligar a subir el certificado nuevo. */
  private clearFeArCrtAfterNewCsr(index: number): void {
    const group = this.feArEntries.at(index) as FormGroup;
    const hadCrt = !!(group.get('file')?.value ?? '').toString().trim();
    if (!hadCrt) {
      return;
    }

    group.patchValue({ file: '' });
    this.feArPendingCrtFiles[index] = [];
    this.application = this.integracionesForm.value;
    const request$ = this.application?._id
      ? this._applicationService.update(this.application)
      : this._applicationService.save(this.application);

    request$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (result) => {
        if (result?.status >= 400) {
          this._toastService.showToast(result);
          return;
        }
        const savedId = result?.result?._id;
        if (savedId) {
          this.application._id = savedId;
          this.integracionesForm.patchValue({ _id: savedId });
        }
        this._toastService.showToast(
          null,
          'warning',
          '',
          'Se generó un CSR nuevo. El CRT anterior quedó invalidado: subí el certificado nuevo.'
        );
      },
    });
  }

  public uploadFeArCrt(index: number) {
    const files = this.feArPendingCrtFiles[index];
    const group = this.feArEntries.at(index) as FormGroup;
    const companyCUIT = (group.get('identificationValue')?.value ?? '').toString().trim();
    if (!companyCUIT) {
      this._toastService.showToast(null, 'warning', '', 'Ingrese el CUIT para subir el certificado.');
      return;
    }
    if (!files?.length || !files[0].name.toLowerCase().endsWith('.crt')) {
      this._toastService.showToast(null, 'warning', '', 'Seleccione un archivo .crt.');
      return;
    }
    this.feArCrtLoadingIndex = index;
    this._feArService.uploadCRT(files, companyCUIT).then(
      (result) => {
        if (result) {
          this.application.feAr = this.feArEntries.value;
          this.updateApplication(index);
          this._toastService.showToast({
            message: result.message,
            type: 'success',
          });
        } else {
          this.feArCrtLoadingIndex = null;
        }
      },
      (error) => {
        this.feArCrtLoadingIndex = null;
        this._toastService.showToast({ message: error, type: 'warning' });
      }
    );
  }

  public onBookingLogoUploaded(urls: string[]): void {
    this.integracionesForm.get('appointments.logo')?.setValue(urls?.length ? urls[0] : '');
  }

  public onCatalogImageUploaded(field: 'logo' | 'cover', urls: string[]): void {
    this.integracionesForm.get(`catalog.${field}`)?.setValue(urls?.length ? urls[0] : '');
  }

  public feArCrtFileChange(event: Event, index: number) {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) {
      return;
    }
    const group = this.feArEntries.at(index) as FormGroup;
    const companyCUIT = (group.get('identificationValue')?.value ?? '').toString().trim();
    if (!companyCUIT) {
      this._toastService.showToast(null, 'warning', '', 'Ingrese el CUIT para subir el certificado.');
      input.value = '';
      return;
    }
    while (this.feArPendingCrtFiles.length <= index) {
      this.feArPendingCrtFiles.push([]);
    }
    const selected = input.files[0];
    if (!selected.name.toLowerCase().endsWith('.crt')) {
      this._toastService.showToast(null, 'warning', '', 'Seleccione un archivo .crt.');
      input.value = '';
      return;
    }
    this.feArPendingCrtFiles[index] = [selected];
    group.patchValue({ file: 'poscloud.crt' });
    this.uploadFeArCrt(index);
    input.value = '';
  }

  public async handleApplicationOperation(feArRowIndex?: number) {
    if (feArRowIndex != null) {
      this.feArSaveLoadingIndex = feArRowIndex;
    } else {
      this.loading = true;
    }

    const pending = (this.catalogImages?.toArray() ?? []).filter((upload) => upload.selectedFiles.length > 0);
    for (const upload of pending) {
      await upload.uploadImages();
    }

    const claude = this.application?.claude;
    this.application = this.integracionesForm.value;
    if (claude) {
      this.application.claude = claude;
    }

    if (!this.application._id) {
      return this.saveApplication(feArRowIndex);
    }
    this.updateApplication(feArRowIndex);
  }

  saveApplication(feArRowIndex?: number) {
    this._applicationService
      .save(this.application)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result: ApiResponse) => {
          this._toastService.showToast(result);
        },
        error: (error) => {
          this._toastService.showToast(error);
          this.clearApplicationLoading(feArRowIndex);
        },
        complete: () => {
          this.clearApplicationLoading(feArRowIndex);
        },
      });
  }

  updateApplication(feArRowIndex?: number) {
    const claude = this.application?.claude;
    this.application = this.integracionesForm.value;
    if (claude) {
      this.application.claude = claude;
    }

    this._applicationService
      .update(this.application)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result: ApiResponse) => {
          this._toastService.showToast(result);
        },
        error: (error) => {
          this._toastService.showToast(error);
          this.clearApplicationLoading(feArRowIndex);
        },
        complete: () => {
          this.clearApplicationLoading(feArRowIndex);
        },
      });
  }

  private clearApplicationLoading(feArRowIndex?: number): void {
    if (feArRowIndex != null) {
      if (this.feArSaveLoadingIndex === feArRowIndex) {
        this.feArSaveLoadingIndex = null;
      }
      if (this.feArCrtLoadingIndex === feArRowIndex) {
        this.feArCrtLoadingIndex = null;
      }
    } else {
      this.loading = false;
    }
  }
}
