import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiError } from '../../../core/api/api-error';
import { ClinicApi } from '../../../core/api/clinic-api';
import { setPlatformHosts } from '../../../core/clinic/platform-host';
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
    setPlatformHosts({ domain: 'agendapro.co', adminDomain: 'admin.agendapro.co' });
    api = new FakeClinicApi();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ClinicApi, useValue: api }],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setPlatformHosts(null);
  });

  async function open(token: string): Promise<void> {
    fixture = TestBed.createComponent(SignupConfirmationPage);
    fixture.componentRef.setInput('token', token);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  }

  it('CP-RF18-02: confirms the account and links to the login of the new clinic', async () => {
    await open('good-token');

    expect(api.confirmSignup).toHaveBeenCalledWith('good-token');
    expect(text(el)).toContain('¡Cuenta confirmada!');
    const login = Array.from(el.querySelectorAll<HTMLAnchorElement>('a[href]')).find(
      (link) => link.textContent?.includes('Ingresar') && new URL(link.href).pathname === '/ingreso',
    );
    expect(login).toBeDefined();
    const url = new URL(login!.href);
    expect(url.hostname).toBe('demo.agendapro.co');
    expect(url.pathname).toBe('/ingreso');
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
