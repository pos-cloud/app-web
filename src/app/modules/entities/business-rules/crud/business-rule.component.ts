import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, EventEmitter, OnInit } from '@angular/core';
import {
  ReactiveFormsModule,
  UntypedFormArray,
  UntypedFormBuilder,
  UntypedFormGroup,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslateModule } from '@ngx-translate/core';
import { ProgressbarModule } from '@shared/components/progressbar/progressbar.module';
import { TypeaheadDropdownComponent } from '@shared/components/typehead-dropdown/typeahead-dropdown.component';
import { ApiResponse, Article, BusinessRule, Make } from '@types';
import { ToastService } from 'app/shared/components/toast/toast.service';
import { PipesModule } from 'app/shared/pipes/pipes.module';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ArticleService } from '../../../../core/services/article.service';
import { BusinessRuleService } from '../../../../core/services/business-rule.service';
import { MakeService } from '../../../../core/services/make.service';

@Component({
  selector: 'app-business-rule',
  templateUrl: './business-rule.component.html',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    PipesModule,
    TranslateModule,
    TypeaheadDropdownComponent,
    ProgressbarModule,
  ],
})
export class BusinessRuleComponent implements OnInit {
  public businessRuleId: string;
  public operation: string;
  public businessRule: BusinessRule;
  public loading: boolean = false;
  public focusEvent = new EventEmitter<boolean>();
  public businessRuleForm: UntypedFormGroup;
  public formSubmitted = false;
  public articleMatch = { operationType: { $ne: 'D' }, containsVariants: { $ne: true } };
  public makeMatch = { operationType: { $ne: 'D' } };
  private destroy$ = new Subject<void>();
  public days: { name: string; _id: string }[] = [
    { name: 'Lunes', _id: 'Monday' },
    { name: 'Martes', _id: 'Tuesday' },
    { name: 'Miércoles', _id: 'Wednesday' },
    { name: 'Jueves', _id: 'Thursday' },
    { name: 'Viernes', _id: 'Friday' },
    { name: 'Sábado', _id: 'Saturday' },
    { name: 'Domingo', _id: 'Sunday' },
  ];

  constructor(
    public _businessRuleService: BusinessRuleService,
    public _articleService: ArticleService,
    public _makeService: MakeService,
    public _fb: UntypedFormBuilder,
    public activeModal: NgbActiveModal,
    public _router: Router,
    private _toastService: ToastService,
    private _cdr: ChangeDetectorRef
  ) {
    this.businessRuleForm = this._fb.group({
      _id: ['', []],
      code: ['', [Validators.required, Validators.pattern(/^[a-zA-Z0-9]+$/)]],
      name: ['', [Validators.required]],
      startDate: ['', []],
      endDate: ['', []],
      currentStock: [0, [Validators.required, Validators.min(0)]],
      active: [true, [Validators.required]],
      discountType: ['', [Validators.required]],
      discountValue: ['', [Validators.required]],
      articleDiscount: ['', [Validators.required]],
      days: ['', []],
      articles: this._fb.array([]),
      makes: this._fb.array([]),
      articleGroup: this._fb.group({
        articles: this._fb.array([]),
        quantity: [0],
      }),
      includeInApplyAll: [true, []],
    });
  }

  // Getter para acceder fácilmente al FormArray de articles
  get articlesArray(): UntypedFormArray {
    return this.businessRuleForm.get('articles') as UntypedFormArray;
  }

  get makesArray(): UntypedFormArray {
    return this.businessRuleForm.get('makes') as UntypedFormArray;
  }

  get articleGroupForm(): UntypedFormGroup {
    return this.businessRuleForm.get('articleGroup') as UntypedFormGroup;
  }

  get articleGroupArticlesArray(): UntypedFormArray {
    return this.articleGroupForm.get('articles') as UntypedFormArray;
  }

  // Método para crear un FormGroup para un article
  private createArticleFormGroup(): UntypedFormGroup {
    return this._fb.group({
      article: ['', [Validators.required]],
      quantity: ['', [Validators.required, Validators.min(1)]],
    });
  }

  // Método para agregar un nuevo article
  public addArticle(): void {
    this.articlesArray.push(this.createArticleFormGroup());
  }

  // Método para eliminar un article
  public removeArticle(index: number): void {
    this.articlesArray.removeAt(index);
  }

  private createMakeFormGroup(): UntypedFormGroup {
    return this._fb.group({
      make: ['', [Validators.required]],
      quantity: ['', [Validators.required, Validators.min(1)]],
    });
  }

  public addMake(): void {
    this.makesArray.push(this.createMakeFormGroup());
  }

  public removeMake(index: number): void {
    this.makesArray.removeAt(index);
  }

  public addArticleToGroup(): void {
    this.articleGroupArticlesArray.push(this._fb.control(null));
    this._cdr.detectChanges();
    setTimeout(() => this._cdr.detectChanges(), 0);
  }

  public removeArticleFromGroup(articleIndex: number): void {
    this.articleGroupArticlesArray.removeAt(articleIndex);
  }

  ngOnInit() {
    const URL = this._router.url.split('/');
    this.operation = URL[3];
    this.businessRuleId = URL[4];

    if (this.operation === 'view' || this.operation === 'delete') {
      this.businessRuleForm.disable();
    }

    if (this.businessRuleId) {
      this.getBusinessRule(this.businessRuleId);
    } else {
      this.setValueForm();
    }
  }

  ngAfterViewInit() {
    this.focusEvent.emit(true);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.focusEvent.complete();
  }

  private resolveArticle(article: any): Article | null {
    if (article == null || article === '') {
      return null;
    }

    if (typeof article === 'object' && article._id) {
      return article;
    }

    const id = String(article);
    if (!id) {
      return null;
    }

    return { _id: id, description: `(ID: ${id.substring(0, 8)}…)` } as Article;
  }

  private resolveMake(make: any): Make | null {
    if (make == null || make === '') {
      return null;
    }

    if (typeof make === 'object' && make._id) {
      return make;
    }

    const id = String(make);
    if (!id) {
      return null;
    }

    return { _id: id, description: `(ID: ${id.substring(0, 8)}…)` } as Make;
  }

  public setValueForm(): void {
    const articleDiscount = this.resolveArticle(this.businessRule?.articleDiscount);

    const formatDate = (date: string | Date) => {
      if (!date) return '';
      if (typeof date === 'string') return date.substring(0, 10);
      // Si es Date, formatea a 'YYYY-MM-DD'
      return date.toISOString().substring(0, 10);
    };

    const values = {
      _id: this.businessRule?._id ?? '',
      code: this.businessRule?.code ?? '',
      name: this.businessRule?.name ?? '',
      startDate: formatDate(this.businessRule?.startDate),
      endDate: formatDate(this.businessRule?.endDate),
      currentStock: this.businessRule?.currentStock ?? 0,
      active: this.businessRule?.active ?? true,
      discountType: this.businessRule?.discountType ?? '',
      discountValue: this.businessRule?.discountValue ?? '',
      articleDiscount: articleDiscount ?? null,
      days: this.businessRule?.days ?? [],
      includeInApplyAll: this.businessRule?.includeInApplyAll ?? true,
    };
    this.businessRuleForm.patchValue(values);

    // Manejar los articles
    if (this.businessRule?.articles && this.businessRule.articles.length > 0) {
      // Limpiar el FormArray existente
      while (this.articlesArray.length !== 0) {
        this.articlesArray.removeAt(0);
      }

      // Agregar cada article al FormArray
      this.businessRule.articles.forEach((articleItem) => {
        const article = this.resolveArticle(articleItem.article);
        this.articlesArray.push(
          this._fb.group({
            article: [article ?? null, [Validators.required]],
            quantity: [articleItem.quantity ?? 1, [Validators.required, Validators.min(1)]],
          })
        );
      });
    }

    if (this.businessRule?.makes && this.businessRule.makes.length > 0) {
      while (this.makesArray.length !== 0) {
        this.makesArray.removeAt(0);
      }

      this.businessRule.makes.forEach((makeItem) => {
        const make = this.resolveMake(makeItem.make);
        this.makesArray.push(
          this._fb.group({
            make: [make ?? null, [Validators.required]],
            quantity: [makeItem.quantity ?? 1, [Validators.required, Validators.min(1)]],
          })
        );
      });
    }

    // Cargar articleGroup (objeto único)
    const ag = this.businessRule?.articleGroup;
    if (ag) {
      if (Array.isArray(ag.articles) && ag.articles.length > 0) {
        while (this.articleGroupArticlesArray.length > 0) {
          this.articleGroupArticlesArray.removeAt(0);
        }
        ag.articles.forEach((a: any) => {
          this.articleGroupArticlesArray.push(this._fb.control(this.resolveArticle(a)));
        });
      }
      if (ag.quantity != null) {
        this.articleGroupForm.patchValue({ quantity: ag.quantity });
      }
      const articleValues = (ag.articles || []).map((a: any) => this.resolveArticle(a));
      setTimeout(() => {
        articleValues.forEach((val, i) => {
          if (this.articleGroupArticlesArray.at(i)) {
            this.articleGroupArticlesArray.at(i).setValue(val, { emitEvent: false });
          }
        });
        this._cdr.detectChanges();
      }, 0);
    }
  }

  public returnTo() {
    this._router.navigateByUrl('entities/business-rules');
  }

  public getBusinessRule(id: string) {
    this.loading = true;

    this._businessRuleService
      .getBusinessRuleObjById(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (result: ApiResponse) => {
          this.businessRule = result.result?.[0];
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

  public handleBusinessRuleOperation() {
    this.formSubmitted = true;
    this.loading = true;

    this.businessRuleForm.markAllAsTouched();
    if (this.businessRuleForm.invalid) {
      this.loading = false;
      return;
    }
    const formValue = this.businessRuleForm.value;
    const ag = formValue.articleGroup || {};
    const articleGroupPayload = {
      articles: (ag.articles || []).map((a: any) => (a && typeof a === 'object' && a._id ? a._id : a)).filter(Boolean),
      quantity: ag.quantity ?? 0,
    };
    this.businessRule = {
      ...this.businessRule,
      ...formValue,
      articleGroup: articleGroupPayload,
    };

    switch (this.operation) {
      case 'add':
        this.saveBusinessRule();
        break;
      case 'update':
        this.updateBusinessRule();
        break;
      case 'delete':
        this.deleteBusinessRule();
        break;
      default:
        break;
    }
  }

  public updateBusinessRule() {
    this._businessRuleService
      .update(this.businessRule)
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

  public saveBusinessRule() {
    this._businessRuleService
      .save(this.businessRule)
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

  public deleteBusinessRule() {
    this._businessRuleService
      .delete(this.businessRule._id)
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

  // Métodos para selección múltiple de días con checkboxes
  toggleDay(dayId: string, checked: boolean) {
    const daysControl = this.businessRuleForm.get('days');
    let value = daysControl.value as string[];
    if (checked) {
      value = [...value, dayId];
    } else {
      value = value.filter((d) => d !== dayId);
    }
    daysControl.setValue(value);
    daysControl.markAsDirty();
  }

  mostrarDiasSeleccionados(): string {
    const seleccionados = this.businessRuleForm.get('days').value;
    return this.days
      .filter((d) => seleccionados.includes(d._id))
      .map((d) => d.name)
      .join(', ');
  }
}
