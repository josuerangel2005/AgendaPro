import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiError } from '../../../core/api/api-error';
import { ClinicApi } from '../../../core/api/clinic-api';
import { clickButton, settle, text, typeInto } from '../../../shared/testing/dom';
import { SignupConfirmationPage } from './signup-confirmation-page';

const EXPIRED_MESSAGE = 'El enlace de confirmación venció o ya fue usado.';

class FakeClinicApi {
  readonly confirmSignup = vi.fn(async (_token: string) => ({ slug: 'demo' }));
  readonly resendSignup = vi.fn(async (_email: string) => undefined);
}

describe('SignupConfirmationPage', () => {
  let fixture: ComponentFixture<SignupConfirmationPage>;
  let el: HTMLElement;
  let api: FakeClinicApi;

  beforeEach(() => {
    api = new FakeClinicApi();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ClinicApi, useValue: api }],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  async function open(token: string): Promise<void> {
    fixture = TestBed.createComponent(SignupConfirmationPage);
    fixture.componentRef.setInput('token', token);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  }

  it('CP-RF18-02: confirms the account and links to the staff login', async () => {
    await open('good-token');

    expect(api.confirmSignup).toHaveBeenCalledWith('good-token');
    expect(text(el)).toContain('¡Cuenta confirmada!');
    const links = Array.from(el.querySelectorAll('a[href="/ingreso"]'));
    expect(links.some((link) => link.textContent?.includes('Ingresar'))).toBe(true);
  });

  it('CP-RF18-02: shows the expired-link message and offers a resend', async () => {
    api.confirmSignup.mockRejectedValueOnce(new ApiError(410, null, EXPIRED_MESSAGE));
    await open('used-token');

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(EXPIRED_MESSAGE);
    expect(el.querySelector('#confirm-resend-email')).not.toBeNull();

    typeInto(el.querySelector('#confirm-resend-email') as HTMLInputElement, 'ana@demo.co');
    fixture.detectChanges();
    clickButton(el, 'Reenviar correo');
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();

    expect(api.resendSignup).toHaveBeenCalledWith('ana@demo.co');
  });

  it('CP-RF18-02: treats a missing token as an expired link', async () => {
    await open('');

    expect(api.confirmSignup).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(EXPIRED_MESSAGE);
  });
});
