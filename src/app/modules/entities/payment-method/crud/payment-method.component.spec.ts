import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AccountService } from '@core/services/account.service';
import { ToastService } from 'app/shared/components/toast/toast.service';
import { of, throwError } from 'rxjs';

import { ArticleService } from '../../../../core/services/article.service';
import { PaymentMethodService } from '../../../../core/services/payment-method.service';
import { PaymentMethodComponent } from './payment-method.component';

const STORED = {
  _id: 'pm-1',
  order: 2,
  code: 5,
  name: 'Tarjeta Visa',
  discount: 0,
  surcharge: 10,
  surchargeArticle: { _id: 'art-1', description: 'Recargo tarjeta' },
  isCurrentAccount: false,
  expirationDays: 30,
  printSign: true,
};

type Setup = {
  url: string;
  getById?: jest.Mock;
  save?: jest.Mock;
  update?: jest.Mock;
  remove?: jest.Mock;
};

async function createComponent({ url, getById, save, update, remove }: Setup) {
  const router = { url, navigate: jest.fn() };
  const toast = { showToast: jest.fn() };
  const service = {
    getById: getById ?? jest.fn().mockReturnValue(of({ status: 200, result: STORED })),
    save: save ?? jest.fn().mockReturnValue(of({ status: 200, result: { _id: 'nuevo' } })),
    update: update ?? jest.fn().mockReturnValue(of({ status: 200, result: STORED })),
    delete: remove ?? jest.fn().mockReturnValue(of({ status: 200 })),
  };

  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [PaymentMethodComponent],
    providers: [
      { provide: Router, useValue: router },
      { provide: ToastService, useValue: toast },
      { provide: PaymentMethodService, useValue: service },
      { provide: ArticleService, useValue: {} },
      { provide: AccountService, useValue: {} },
    ],
  })
    .overrideComponent(PaymentMethodComponent, {
      set: { imports: [ReactiveFormsModule], template: '' },
    })
    .compileComponents();

  const fixture = TestBed.createComponent(PaymentMethodComponent);
  fixture.detectChanges();
  return {
    component: fixture.componentInstance,
    form: fixture.componentInstance.paymentMethodForm,
    router,
    toast,
    service,
  };
}

describe('PaymentMethodComponent alta', () => {
  it('arranca con los valores por defecto', async () => {
    const { component, form, service } = await createComponent({ url: '/entities/payment-methods/add' });

    expect(component.operation).toBe('add');
    expect(service.getById).not.toHaveBeenCalled();
    expect(form.enabled).toBe(true);
    expect(form.value).toEqual(
      expect.objectContaining({
        name: '',
        code: 0,
        order: 0,
        discount: 0,
        surcharge: 0,
        expirationDays: 30,
        isCurrentAccount: false,
        payFirstQuota: false,
        printSign: false,
      })
    );
  });

  it('no guarda sin nombre y marca el campo como tocado', async () => {
    const { component, form, service } = await createComponent({ url: '/entities/payment-methods/add' });

    component.handlePaymentMethodOperation();

    expect(service.save).not.toHaveBeenCalled();
    expect(form.get('name')?.hasError('required')).toBe(true);
    expect(form.get('name')?.touched).toBe(true);
    expect(component.loading).toBe(false);
  });

  it('guarda el método de pago, avisa y vuelve al listado', async () => {
    const { component, form, service, router, toast } = await createComponent({
      url: '/entities/payment-methods/add',
    });

    form.patchValue({ name: 'Efectivo', code: 1, order: 1, cashBoxImpact: true });
    component.handlePaymentMethodOperation();

    expect(service.save).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Efectivo', code: 1, order: 1, cashBoxImpact: true })
    );
    expect(toast.showToast).toHaveBeenCalledWith(expect.objectContaining({ status: 200 }));
    expect(router.navigate).toHaveBeenCalledWith(['/entities/payment-methods']);
    expect(component.loading).toBe(false);
  });

  it('manda comisión, gastos administrativos y otros gastos en cero', async () => {
    const { component, form, service } = await createComponent({ url: '/entities/payment-methods/add' });

    form.patchValue({
      name: 'Efectivo',
      commission: 5,
      commissionArticle: { _id: 'art-1' },
      administrativeExpense: 3,
      administrativeExpenseArticle: { _id: 'art-2' },
      otherExpense: 2,
      otherExpenseArticle: { _id: 'art-3' },
    });
    component.handlePaymentMethodOperation();

    expect(service.save).toHaveBeenCalledWith(
      expect.objectContaining({
        commission: 0,
        commissionArticle: null,
        administrativeExpense: 0,
        administrativeExpenseArticle: null,
        otherExpense: 0,
        otherExpenseArticle: null,
      })
    );
  });

  it('muestra el error del back (por ejemplo nombre repetido) y no vuelve al listado', async () => {
    const save = jest.fn().mockReturnValue(of({ status: 404, message: 'El nombre Efectivo ya está en uso.' }));
    const { component, form, router, toast } = await createComponent({ url: '/entities/payment-methods/add', save });

    form.patchValue({ name: 'Efectivo' });
    component.handlePaymentMethodOperation();

    expect(toast.showToast).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'El nombre Efectivo ya está en uso.' })
    );
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('muestra el error si la API falla y no vuelve al listado', async () => {
    const failure = { status: 400, message: 'name should not be null or undefined' };
    const save = jest.fn().mockReturnValue(throwError(() => failure));
    const { component, form, router, toast } = await createComponent({ url: '/entities/payment-methods/add', save });

    form.patchValue({ name: 'Efectivo' });
    component.handlePaymentMethodOperation();

    expect(toast.showToast).toHaveBeenCalledWith(failure);
    expect(router.navigate).not.toHaveBeenCalled();
  });
});

describe('PaymentMethodComponent artículo de descuento y recargo', () => {
  for (const [amount, article] of [
    ['discount', 'discountArticle'],
    ['surcharge', 'surchargeArticle'],
  ]) {
    it(`exige ${article} cuando ${amount} es mayor a cero`, async () => {
      const { component, form, service } = await createComponent({ url: '/entities/payment-methods/add' });

      form.patchValue({ name: 'Tarjeta', [amount]: 10 });
      component.handlePaymentMethodOperation();

      expect(form.get(article)?.hasError('required')).toBe(true);
      expect(service.save).not.toHaveBeenCalled();
    });

    it(`guarda con ${amount} mayor a cero si tiene ${article}`, async () => {
      const { component, form, service } = await createComponent({ url: '/entities/payment-methods/add' });

      form.patchValue({ name: 'Tarjeta', [amount]: 10, [article]: { _id: 'art-1' } });
      component.handlePaymentMethodOperation();

      expect(service.save).toHaveBeenCalledWith(expect.objectContaining({ [amount]: 10, [article]: { _id: 'art-1' } }));
    });

    it(`deja de exigir ${article} cuando ${amount} vuelve a cero`, async () => {
      const { form } = await createComponent({ url: '/entities/payment-methods/add' });

      form.patchValue({ [amount]: 10 });
      expect(form.get(article)?.hasError('required')).toBe(true);

      form.patchValue({ [amount]: 0 });
      expect(form.get(article)?.valid).toBe(true);
    });

    it(`no exige ${article} con ${amount} negativo o vacío`, async () => {
      const { form } = await createComponent({ url: '/entities/payment-methods/add' });

      form.patchValue({ [amount]: -5 });
      expect(form.get(article)?.valid).toBe(true);

      form.patchValue({ [amount]: '' });
      expect(form.get(article)?.valid).toBe(true);
    });
  }
});

describe('PaymentMethodComponent consulta', () => {
  it('carga el método de pago y deja el formulario de solo lectura', async () => {
    const { component, form, service } = await createComponent({ url: '/entities/payment-methods/view/pm-1' });

    expect(component.operation).toBe('view');
    expect(service.getById).toHaveBeenCalledWith('pm-1');
    expect(form.disabled).toBe(true);
    expect(form.getRawValue()).toEqual(expect.objectContaining({ _id: 'pm-1', name: 'Tarjeta Visa', surcharge: 10 }));
    expect(component.loading).toBe(false);
  });

  it('muestra el error si el método de pago no existe', async () => {
    const failure = { status: 404, message: 'Objeto no encontrado' };
    const getById = jest.fn().mockReturnValue(throwError(() => failure));
    const { toast, form } = await createComponent({ url: '/entities/payment-methods/view/no-existe', getById });

    expect(toast.showToast).toHaveBeenCalledWith(failure);
    expect(form.getRawValue().name).toBe('');
  });
});

describe('PaymentMethodComponent edición', () => {
  it('carga los datos guardados en el formulario', async () => {
    const { component, form } = await createComponent({ url: '/entities/payment-methods/update/pm-1' });

    expect(component.operation).toBe('update');
    expect(form.enabled).toBe(true);
    expect(form.value).toEqual(
      expect.objectContaining({
        _id: 'pm-1',
        name: 'Tarjeta Visa',
        code: 5,
        order: 2,
        surcharge: 10,
        surchargeArticle: STORED.surchargeArticle,
        printSign: true,
      })
    );
  });

  it('aplica la regla de artículo a los datos cargados', async () => {
    const { form } = await createComponent({ url: '/entities/payment-methods/update/pm-1' });

    form.patchValue({ surchargeArticle: null });

    expect(form.get('surchargeArticle')?.hasError('required')).toBe(true);
  });

  it('actualiza con el id y los cambios, y vuelve al listado', async () => {
    const { component, form, service, router } = await createComponent({
      url: '/entities/payment-methods/update/pm-1',
    });

    form.patchValue({ name: 'Visa crédito', allowToFinance: true });
    component.handlePaymentMethodOperation();

    expect(service.update).toHaveBeenCalledWith(
      expect.objectContaining({ _id: 'pm-1', name: 'Visa crédito', allowToFinance: true })
    );
    expect(service.save).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/entities/payment-methods']);
  });

  it('no actualiza si se borra el nombre', async () => {
    const { component, form, service } = await createComponent({ url: '/entities/payment-methods/update/pm-1' });

    form.patchValue({ name: '' });
    component.handlePaymentMethodOperation();

    expect(service.update).not.toHaveBeenCalled();
  });

  it('muestra el error del back y se queda en la edición', async () => {
    const update = jest.fn().mockReturnValue(of({ status: 404, message: 'El nombre Efectivo ya está en uso.' }));
    const { component, form, router, toast } = await createComponent({
      url: '/entities/payment-methods/update/pm-1',
      update,
    });

    form.patchValue({ name: 'Efectivo' });
    component.handlePaymentMethodOperation();

    expect(toast.showToast).toHaveBeenCalledWith(expect.objectContaining({ status: 404 }));
    expect(router.navigate).not.toHaveBeenCalled();
  });
});

describe('PaymentMethodComponent baja', () => {
  it('muestra el método de pago de solo lectura', async () => {
    const { component, form } = await createComponent({ url: '/entities/payment-methods/delete/pm-1' });

    expect(component.operation).toBe('delete');
    expect(form.disabled).toBe(true);
    expect(form.getRawValue().name).toBe('Tarjeta Visa');
  });

  it('elimina por id y vuelve al listado', async () => {
    const { component, service, router, toast } = await createComponent({
      url: '/entities/payment-methods/delete/pm-1',
    });

    component.handlePaymentMethodOperation();

    expect(service.delete).toHaveBeenCalledWith('pm-1');
    expect(service.save).not.toHaveBeenCalled();
    expect(service.update).not.toHaveBeenCalled();
    expect(toast.showToast).toHaveBeenCalledWith(expect.objectContaining({ status: 200 }));
    expect(router.navigate).toHaveBeenCalledWith(['/entities/payment-methods']);
  });

  it('muestra el error si la baja falla y no vuelve al listado', async () => {
    const failure = { status: 500, message: 'Error inesperado.' };
    const remove = jest.fn().mockReturnValue(throwError(() => failure));
    const { component, router, toast } = await createComponent({
      url: '/entities/payment-methods/delete/pm-1',
      remove,
    });

    component.handlePaymentMethodOperation();

    expect(toast.showToast).toHaveBeenCalledWith(failure);
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
