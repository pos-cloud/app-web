import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { ApplicationService } from '@core/services/application.service';
import { AuthService } from '@core/services/auth.service';
import { ConfigService } from '@core/services/config.service';
import { FeArService } from '@core/services/fe-ar.service';
import { PrintService } from '@core/services/print.service';
import { TiendaNubeService } from '@core/services/tienda-nube.service';
import { ToastService } from 'app/shared/components/toast/toast.service';
import { CompanyService } from 'app/core/services/company.service';

import { ArticleService } from '../../../core/services/article.service';
import { DepositService } from '../../../core/services/deposit.service';
import { PaymentMethodService } from '../../../core/services/payment-method.service';
import { PriceListService } from '../../../core/services/price-list.service';
import { ShipmentMethodService } from '../../../core/services/shipment-method.service';
import { TransactionTypeService } from '../../../core/services/transaction-type.service';
import { ListApplicationsComponent } from './applications.component';

declare const __dirname: string;
declare function require(moduleName: string): {
  readFileSync: (path: string, encoding: string) => string;
  join: (...parts: string[]) => string;
};

const fs = require('fs');
const path = require('path');

const TEMPLATE = fs.readFileSync(path.join(__dirname, 'applications.component.html'), 'utf8');

const PANEL_NAMES = [
  'Tienda Nube',
  'Carta Digital',
  'WooCommerce',
  'Balanza',
  'Control de acceso',
  'Catálogo',
  'Turnos online',
  'Arca',
  'Claude',
];

const PANEL_IDS = [
  'Tienda Nube',
  'Carta Digital',
  'WooCommerce',
  'Balanza',
  'ControlAcceso',
  'Catalogo',
  'Turnos',
  'FeAr',
  'Claude',
];

function panelBlocks(html: string): string[] {
  return html
    .split(/<ngb-panel\b/)
    .slice(1)
    .map((block) => `<ngb-panel${block.split(/<\/ngb-panel>/)[0]}</ngb-panel>`);
}

function panelTitle(block: string): string {
  const titleBlock = block.match(/<ng-template ngbPanelTitle>[\s\S]*?<\/ng-template>/)?.[0] ?? '';
  return titleBlock.match(/<p class="app-panel-name">([^<]+)<\/p>/)?.[1]?.trim() ?? '';
}

async function createComponent(findResult: unknown = []) {
  const applicationService = {
    find: jest.fn().mockReturnValue(of(findResult)),
    getById: jest.fn().mockReturnValue(of({ status: 200, result: { _id: 'app-1' } })),
    save: jest.fn().mockReturnValue(of({ status: 200, result: { _id: 'app-1' } })),
    update: jest.fn().mockReturnValue(of({ status: 200 })),
    getAccessControlLevels: jest.fn().mockReturnValue(of({ status: 200, result: [] })),
    connectAccessControl: jest.fn().mockReturnValue(of({ status: 200, result: {} })),
    syncAccessControlMembers: jest.fn().mockReturnValue(of({ status: 200, result: { synced: 0, skipped: 0, failed: [] } })),
  };

  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [ListApplicationsComponent],
    providers: [
      { provide: TranslateService, useValue: { instant: (key: string) => key, get: (key: string) => of(key) } },
      { provide: ApplicationService, useValue: applicationService },
      { provide: TiendaNubeService, useValue: {} },
      { provide: ToastService, useValue: { showToast: jest.fn() } },
      { provide: TransactionTypeService, useValue: {} },
      { provide: ShipmentMethodService, useValue: {} },
      { provide: PaymentMethodService, useValue: {} },
      { provide: CompanyService, useValue: {} },
      { provide: ArticleService, useValue: {} },
      { provide: ConfigService, useValue: {} },
      { provide: PrintService, useValue: {} },
      { provide: AuthService, useValue: {} },
      { provide: DepositService, useValue: {} },
      { provide: PriceListService, useValue: {} },
      { provide: FeArService, useValue: {} },
    ],
  })
    .overrideComponent(ListApplicationsComponent, {
      set: { imports: [ReactiveFormsModule], template: '' },
    })
    .compileComponents();

  const fixture = TestBed.createComponent(ListApplicationsComponent);
  fixture.detectChanges();
  return { component: fixture.componentInstance, applicationService };
}

describe('ListApplicationsComponent pantalla Aplicaciones', () => {
  const panels = panelBlocks(TEMPLATE);

  it('usa la card de página applications-card', () => {
    expect(TEMPLATE).toMatch(/class="card applications-card"/);
  });

  it('muestra el título y el botón Guardar que llama handleApplicationOperation', () => {
    const header = TEMPLATE.match(/<div class="card-header">[\s\S]*?<\/div>\s*<\/div>/)?.[0] ?? '';

    expect(header).toContain('{{ title }}');
    expect(header).toMatch(/<button\b[^>]*\(click\)="handleApplicationOperation\(\)"/);
    expect(header).toContain("'save' | translate");
  });

  it('cierra los demás paneles del accordion', () => {
    expect(TEMPLATE).toMatch(/<ngb-accordion\b[^>]*\[closeOthers\]="true"/);
  });

  it('tiene los paneles en el orden de la pantalla', () => {
    expect(panels).toHaveLength(PANEL_NAMES.length);
    expect(panels.map(panelTitle)).toEqual(PANEL_NAMES);
    expect(panels.map((block) => block.match(/<ngb-panel id="([^"]+)"/)?.[1])).toEqual(PANEL_IDS);
  });

  it('arma cada cabecera con las clases de panel y sin estilos inline viejos', () => {
    for (const block of panels) {
      const titleBlock = block.match(/<ng-template ngbPanelTitle>[\s\S]*?<\/ng-template>/)?.[0] ?? '';

      expect(titleBlock).toContain('class="app-panel-title"');
      expect(titleBlock).toContain('class="app-panel-name"');
      expect(titleBlock.includes('app-panel-logo') || titleBlock.includes('app-panel-icon')).toBe(true);
    }

    expect(TEMPLATE).not.toMatch(/style\s*=\s*"[^"]*max-height:\s*30px/);
    expect(TEMPLATE).not.toMatch(/style\s*=\s*"[^"]*font-size:\s*1\.5rem/);
    expect(TEMPLATE).not.toMatch(/style\s*=\s*'[^']*max-height:\s*30px/);
    expect(TEMPLATE).not.toMatch(/style\s*=\s*'[^']*font-size:\s*1\.5rem/);
  });

  it('conserva las acciones de cada integración en el template', () => {
    expect(TEMPLATE).toContain('Generar QR');
    expect(TEMPLATE).toContain('(click)="printQr()"');
    expect(TEMPLATE).toContain('Generar webhook');
    expect(TEMPLATE).toContain('(click)="generateWebhook()"');
    expect(TEMPLATE).toContain('Agregar Certificado');
    expect(TEMPLATE).toContain('(click)="addFeArEntry()"');
    expect(TEMPLATE).toContain('Conectar con Claude');
    expect(TEMPLATE).toContain('(click)="connectClaude()"');

    const balanza = panels.find((block) => panelTitle(block) === 'Balanza') ?? '';
    const controlAcceso = panels.find((block) => panelTitle(block) === 'Control de acceso') ?? '';

    expect(balanza).toContain('Descargar modelo');
    expect(balanza).toContain('(click)="downloadScaleModel()"');
    expect(controlAcceso).toContain('Descargar modelo');
    expect(controlAcceso).toContain('(click)="downloadAccessControlModel()"');
    expect(controlAcceso).toContain('(click)="connectAccessControl()"');
    expect(controlAcceso).toContain('(click)="syncAccessControlMembers()"');
  });

  it('el catálogo conserva popupClass catalog-typeahead-menu', () => {
    const catalogo = panels.find((block) => panelTitle(block) === 'Catálogo') ?? '';
    const popupMatches = catalogo.match(/popupClass="catalog-typeahead-menu"/g) ?? [];

    expect(popupMatches).toHaveLength(2);
    expect(catalogo).toContain("integracionesForm.get('catalog.transactionType')");
    expect(catalogo).toContain("integracionesForm.get('catalog.priceList')");
  });

  it('arranca con el título del listado y puede guardar', async () => {
    const { component, applicationService } = await createComponent();

    expect(component.title).toBe('Listado de Aplicaciones');
    expect(typeof component.handleApplicationOperation).toBe('function');
    expect(applicationService.find).toHaveBeenCalledWith({
      project: { _id: 1 },
      query: { operationType: { $ne: 'D' } },
    });
  });

  it('cuando find devuelve un _id, pide la aplicación con getById', async () => {
    const { applicationService } = await createComponent([{ _id: 'app-1' }]);

    expect(applicationService.find).toHaveBeenCalledWith({
      project: { _id: 1 },
      query: { operationType: { $ne: 'D' } },
    });
    expect(applicationService.getById).toHaveBeenCalledWith('app-1');
  });
});
