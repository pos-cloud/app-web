import { Router } from '@angular/router';
import { User } from '@types';
import { AnalyticsService } from 'app/core/services/analytics.service';
import { AuthService } from 'app/core/services/auth.service';
import { EMPTY, of } from 'rxjs';

import { NavigationService } from './navigation.service';
import { NavNode } from './navigation.types';

const CATALOG_ITEM = { label: 'Catálogo', link: 'pos/catalog' };

function createService(): NavigationService {
  const authService = { getIdentity: of(null) };
  const router = { url: '/', events: EMPTY, navigate: jest.fn() };
  const analyticsService = { trackModule: jest.fn() };

  return new NavigationService(
    authService as unknown as AuthService,
    router as unknown as Router,
    analyticsService as unknown as AnalyticsService
  );
}

function userWithSales(sales: Record<string, boolean> | object): User {
  return {
    permission: {
      menu: {
        sales,
      },
    },
  } as User;
}

function salesGroup(menu: NavNode[]): NavNode | undefined {
  return menu.find((node) => node.label === 'Ventas');
}

describe('NavigationService buildMenu Catálogo', () => {
  let service: NavigationService;

  beforeEach(() => {
    service = createService();
  });

  it('incluye Catálogo dentro de Ventas cuando menu.sales.catalog es true', () => {
    const menu = service.buildMenu(userWithSales({ catalog: true }));
    const ventas = salesGroup(menu);

    expect(ventas).toBeDefined();
    expect(ventas?.children).toEqual(expect.arrayContaining([CATALOG_ITEM]));
  });

  it('no incluye Catálogo cuando menu.sales.catalog es false', () => {
    const menu = service.buildMenu(userWithSales({ catalog: false, app: true }));
    const ventas = salesGroup(menu);

    expect(ventas?.children).toEqual(expect.arrayContaining([{ label: 'App', link: 'pos/app' }]));
    expect(ventas?.children).not.toEqual(expect.arrayContaining([CATALOG_ITEM]));
  });

  it('no incluye Catálogo cuando el campo catalog está ausente', () => {
    const menu = service.buildMenu(userWithSales({ app: true }));
    const ventas = salesGroup(menu);

    expect(ventas?.children).toEqual(expect.arrayContaining([{ label: 'App', link: 'pos/app' }]));
    expect(ventas?.children).not.toEqual(expect.arrayContaining([CATALOG_ITEM]));
  });

  it('oculta el grupo Ventas si Catálogo era el único hijo posible y el flag es false', () => {
    const menu = service.buildMenu(
      userWithSales({
        counter: false,
        resto: false,
        delivery: false,
        voucherReader: false,
        tiendaNube: false,
        wooCommerce: false,
        app: false,
        catalog: false,
      })
    );

    expect(salesGroup(menu)).toBeUndefined();
  });

  it('oculta el grupo Ventas si Catálogo era el único hijo posible y el campo está ausente', () => {
    const menu = service.buildMenu(
      userWithSales({
        counter: false,
        resto: false,
        delivery: false,
        voucherReader: false,
        tiendaNube: false,
        wooCommerce: false,
        app: false,
      })
    );

    expect(salesGroup(menu)).toBeUndefined();
  });

  it('sigue mostrando App cuando app es true aunque catalog sea false', () => {
    const menu = service.buildMenu(userWithSales({ app: true, catalog: false }));
    const ventas = salesGroup(menu);

    expect(ventas).toBeDefined();
    expect(ventas?.children).toEqual([{ label: 'App', link: 'pos/app' }]);
  });
});
