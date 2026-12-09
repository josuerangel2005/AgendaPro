import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiError } from '../../../core/api/api-error';
import { ClinicApi } from '../../../core/api/clinic-api';
import type { SignupPayload, SlugAvailabilityDto } from '../../../core/api/api.types';
import { clickButton, settle, text, typeInto } from '../../../shared/testing/dom';
import { ClinicSignupPage } from './clinic-signup-page';

const SLUG_MESSAGE =
  'El enlace solo puede tener letras minúsculas, números y guiones (3 a 40 caracteres).';
const SLUG_TAKEN_MESSAGE = 'Ese enlace ya está en uso.';
const EMAIL_MESSAGE = 'El correo no es válido.';
const PASSWORD_MESSAGE = 'La contraseña debe tener al menos 8 caracteres.';
const RATE_MESSAGE = 'Demasiados intentos. Intenta de nuevo más tarde.';

class FakeClinicApi {
  readonly signup = vi.fn(async (payload: SignupPayload) => ({ email: payload.email }));
  readonly resendSignup = vi.fn(async (_email: string) => undefined);
  readonly slugAvailability = vi.fn(
    async (_slug: string): Promise<SlugAvailabilityDto> => ({ available: true, reason: null }),
  );
}

describe('ClinicSignupPage', () => {
  let fixture: ComponentFixture<ClinicSignupPage>;
  let el: HTMLElement;
  let api: FakeClinicApi;

  beforeEach(async () => {
    api = new FakeClinicApi();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ClinicApi, useValue: api }],
    });
    fixture = TestBed.createComponent(ClinicSignupPage);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => vi.restoreAllMocks());

  function input(id: string): HTMLInputElement {
    return el.querySelector(`#${id}`) as HTMLInputElement;
  }

  async function fill(values: {
    clinic?: string;
    slug?: string;
    admin?: string;
    email?: string;
    password?: string;
  }): Promise<void> {
    if (values.clinic !== undefined) typeInto(input('signup-clinic'), values.clinic);
    if (values.slug !== undefined) typeInto(input('signup-slug'), values.slug);
    if (values.admin !== undefined) typeInto(input('signup-admin'), values.admin);
    if (values.email !== undefined) typeInto(input('signup-email'), values.email);
    if (values.password !== undefined) typeInto(input('signup-password'), values.password);
    fixture.detectChanges();
  }

  async function submit(): Promise<void> {
    clickButton(el, 'Crear cuenta');
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
  }

  const VALID = {
    clinic: 'Clínica Dental Sonrisa',
    slug: 'clinica-sonrisa',
    admin: 'Ana Torres',
    email: 'ana@demo.co',
    password: 'secreto123',
  };

  it('CP-RF18-03: validates the slug, email and password with the required messages', async () => {
    await submit();
    const rendered = text(el);
    expect(rendered).toContain(SLUG_MESSAGE);
    expect(rendered).toContain(EMAIL_MESSAGE);
    expect(rendered).toContain(PASSWORD_MESSAGE);
    expect(api.signup).not.toHaveBeenCalled();
  });

  it('CP-RF18-03: maps a taken slug from the server to the slug field', async () => {
    api.signup.mockRejectedValueOnce(new ApiError(400, 'VALIDATION_ERROR', SLUG_TAKEN_MESSAGE));
    await fill(VALID);
    await submit();

    const slugError = el.querySelector('#signup-slug-error');
    expect(slugError?.textContent).toContain(SLUG_TAKEN_MESSAGE);
  });

  it('CP-RF18-03: shows the rate-limit message when the server answers 429', async () => {
    api.signup.mockRejectedValueOnce(new ApiError(429, 'RATE_LIMITED', 'Too many requests'));
    await fill(VALID);
    await submit();

    expect(text(el)).toContain(RATE_MESSAGE);
  });

  it('CP-RF18-04: keeps the honeypot present, hidden and out of the tab order', () => {
    const honeypot = el.querySelector('input[name="website"]') as HTMLInputElement | null;
    expect(honeypot).not.toBeNull();
    expect(honeypot?.tabIndex).toBe(-1);
    expect(honeypot?.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('CP-RF18-01: shows the confirmation state and resends the email', async () => {
    await fill(VALID);
    await submit();

    const status = el.querySelector('[role="status"]');
    expect(status?.textContent?.trim()).toBe(
      'Te enviamos un correo a ana@demo.co para confirmar la cuenta.',
    );
    expect(text(el)).toContain('Reenviar correo');

    clickButton(el, 'Reenviar correo');
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();

    expect(api.resendSignup).toHaveBeenCalledWith('ana@demo.co');
    expect(text(el)).toContain('Te enviamos otro correo.');
  });

  it('CP-RF18-03: checks slug availability live and previews the public URL', async () => {
    await fill({ slug: 'clinica-demo' });
    await new Promise((resolve) => setTimeout(resolve, 500));
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();

    expect(api.slugAvailability).toHaveBeenCalledWith('clinica-demo');
    expect(text(el)).toContain('https://clinica-demo.agendapro.co');
    expect(text(el)).toContain('Enlace disponible.');
  });
});
