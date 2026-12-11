import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { ArticleService } from '@core/services/article.service';
import { BranchService } from '@core/services/branch.service';
import { DepositService } from '@core/services/deposit.service';
import { NgbActiveModal, NgbAlertConfig } from '@ng-bootstrap/ng-bootstrap';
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
    return { fixture, articleService, toast };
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
