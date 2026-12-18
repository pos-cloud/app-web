import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { ArticleService } from '@core/services/article.service';
import { BranchService } from '@core/services/branch.service';
import { DepositService } from '@core/services/deposit.service';
import { NgbActiveModal, NgbAlertConfig } from '@ng-bootstrap/ng-bootstrap';
import { PriceListArticleService } from 'app/core/services/price-list-article.service';
import { PriceListService } from 'app/core/services/price-list.service';
import { TransactionTypeService } from 'app/core/services/transaction-type.service';
import * as FileSaver from 'file-saver';
import { of } from 'rxjs';

import { TranslateMePipe } from 'app/shared/pipes/translate-me';
import { ToastService } from '../toast/toast.service';
import { ImportComponent } from './import.component';
import { ImportService } from './import.service';

jest.mock('file-saver', () => ({
  saveAs: jest.fn(),
}));

describe('ImportComponent descarga de artículos', () => {
  const article = { code: '00021', description: 'Remera' };

  async function createComponent() {
    const articleService = {
      getAll: jest.fn().mockReturnValue(of({ status: 200, result: [article] })),
    };
    const priceListArticleService = {
      getByPriceList: jest.fn().mockReturnValue(of({ result: [] })),
    };
    const toast = { showToast: jest.fn() };

    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ImportComponent],
      providers: [
        { provide: ArticleService, useValue: articleService },
        { provide: ToastService, useValue: toast },
        { provide: NgbActiveModal, useValue: { close: jest.fn() } },
        { provide: BranchService, useValue: {} },
        { provide: DepositService, useValue: {} },
        { provide: PriceListService, useValue: {} },
        { provide: PriceListArticleService, useValue: priceListArticleService },
        { provide: TransactionTypeService, useValue: {} },
      ],
    })
      .overrideComponent(ImportComponent, {
        set: {
          imports: [CommonModule],
          template: `
            <div *ngIf="model !== 'purchase'">
              <button type="button" (click)="downloadModel()">Descargar Modelo</button>
              <button type="button" *ngIf="model === 'articles'" (click)="downloadArticlesExcel()">Descargar Modelo con datos</button>
            </div>
          `,
          providers: [
            { provide: ImportService, useValue: {} },
            { provide: NgbAlertConfig, useValue: {} },
            {
              provide: TranslateMePipe,
              useValue: { transform: (value: string) => value, translateMe: (value: string) => value },
            },
          ],
        },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(ImportComponent);
    fixture.componentInstance.model = 'articles';
    fixture.detectChanges();
    return { fixture, articleService, priceListArticleService, toast };
  }

  function labels(fixture: { nativeElement: HTMLElement }): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('button')).map((button) =>
      button.textContent.replace(/\s+/g, ' ').trim()
    );
  }

  it('muestra Descargar Modelo con datos debajo de Descargar Modelo solo al importar artículos', async () => {
    const { fixture } = await createComponent();

    expect(labels(fixture)).toEqual(['Descargar Modelo', 'Descargar Modelo con datos']);

    fixture.componentInstance.model = 'company';
    fixture.detectChanges();

    expect(labels(fixture)).toEqual(['Descargar Modelo']);
  });

  it('pide los artículos vigentes y baja articulos.xlsx', async () => {
    const { fixture, articleService } = await createComponent();
    (FileSaver.saveAs as unknown as jest.Mock).mockClear();

    fixture.nativeElement.querySelectorAll('button')[1].click();
    fixture.detectChanges();

    expect(articleService.getAll).toHaveBeenCalledWith(
      expect.objectContaining({
        match: { operationType: { $ne: 'D' } },
        sort: { code: 1 },
        limit: 0,
      })
    );
    expect(FileSaver.saveAs).toHaveBeenCalledWith(expect.any(Blob), 'articulos.xlsx');
    expect(fixture.componentInstance.excelLoading).toBe(false);
  });

  it('avisa cuando no hay artículos para el Excel', async () => {
    const { fixture, articleService, toast } = await createComponent();
    articleService.getAll.mockReturnValue(of({ status: 200, result: [] }));
    (FileSaver.saveAs as unknown as jest.Mock).mockClear();

    fixture.componentInstance.downloadArticlesExcel();

    expect(FileSaver.saveAs).not.toHaveBeenCalled();
    expect(toast.showToast).toHaveBeenCalledWith({ message: 'No hay artículos para descargar.' });
    expect(fixture.componentInstance.excelLoading).toBe(false);
  });
});

describe('ImportComponent descarga de listas de precios', () => {
  async function createComponent() {
    const articleService = {
      getAll: jest.fn().mockReturnValue(
        of({
          status: 200,
          result: [{ _id: 'art-1', code: '0001' }],
        })
      ),
    };
    const priceListArticleService = {
      getByPriceList: jest.fn((id: string) =>
        of({ result: [{ article: 'art-1', price: id === 'mayorista' ? 100 : 150 }] })
      ),
    };
    const toast = { showToast: jest.fn() };
    const priceListService = {
      find: jest.fn().mockReturnValue(
        of([
          { _id: 'minorista', name: 'Minorista', pricingMode: 'manual' },
          { _id: 'mayorista', name: 'Mayorista', pricingMode: 'manual' },
        ])
      ),
    };

    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ImportComponent],
      providers: [
        { provide: ArticleService, useValue: articleService },
        { provide: ToastService, useValue: toast },
        { provide: NgbActiveModal, useValue: { close: jest.fn() } },
        { provide: BranchService, useValue: {} },
        { provide: DepositService, useValue: {} },
        { provide: PriceListService, useValue: priceListService },
        { provide: PriceListArticleService, useValue: priceListArticleService },
        { provide: TransactionTypeService, useValue: {} },
      ],
    })
      .overrideComponent(ImportComponent, {
        set: {
          imports: [CommonModule],
          template: `
            <button type="button" (click)="downloadPriceListExcel()">Descargar Modelo con datos</button>
          `,
          providers: [
            { provide: ImportService, useValue: {} },
            { provide: NgbAlertConfig, useValue: {} },
            {
              provide: TranslateMePipe,
              useValue: { transform: (value: string) => value, translateMe: (value: string) => value },
            },
          ],
        },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(ImportComponent);
    fixture.componentInstance.model = 'price-list-articles';
    fixture.detectChanges();
    return { fixture, articleService, priceListArticleService, toast };
  }

  it('Descargar Modelo con datos baja listas-de-precios.xlsx con los precios', async () => {
    const { fixture, articleService, priceListArticleService } = await createComponent();
    (FileSaver.saveAs as unknown as jest.Mock).mockClear();

    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();

    expect(articleService.getAll).toHaveBeenCalledWith(
      expect.objectContaining({
        match: { operationType: { $ne: 'D' }, containsVariants: { $ne: true } },
        sort: { code: 1 },
        limit: 0,
      })
    );
    expect(priceListArticleService.getByPriceList).toHaveBeenCalledWith('mayorista');
    expect(priceListArticleService.getByPriceList).toHaveBeenCalledWith('minorista');
    expect(FileSaver.saveAs).toHaveBeenCalledWith(expect.any(Blob), 'listas-de-precios.xlsx');
    expect(fixture.componentInstance.excelLoading).toBe(false);
  });

  it('avisa cuando no hay listas manuales para el Excel', async () => {
    const { fixture, toast } = await createComponent();
    fixture.componentInstance.priceLists = [];
    (FileSaver.saveAs as unknown as jest.Mock).mockClear();

    fixture.componentInstance.downloadPriceListExcel();

    expect(FileSaver.saveAs).not.toHaveBeenCalled();
    expect(toast.showToast).toHaveBeenCalledWith({ message: 'No hay listas de precios manuales para descargar.' });
  });
});
