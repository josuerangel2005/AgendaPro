import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ApiError } from '../../../core/api/api-error';
import { clickButton, settle, text, typeInto } from '../../../shared/testing/dom';
import { createFakeStore, FakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { ASSISTANT_SESSION, DENTIST_SESSION } from '../../../shared/testing/session';
import { LoginForm } from './login-form';

describe('LoginForm', () => {
  let fixture: ComponentFixture<LoginForm>;
  let el: HTMLElement;
  let store: FakeStore;
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    store = createFakeStore({ session: null });
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideFakeStore(store)],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(LoginForm);
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => vi.restoreAllMocks());

  async function submit(email: string, password: string): Promise<void> {
    typeInto(el.querySelector('#login-email') as HTMLInputElement, email);
    typeInto(el.querySelector('#login-password') as HTMLInputElement, password);
    fixture.detectChanges();
    clickButton(el, 'Ingresar');
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
  }

  function alertText(): string {
    const alert = el.querySelector('form [role="alert"]');
    return alert ? text(alert) : '';
  }

  it('renders the sign-in form without demo credentials', () => {
    expect(text(el)).toContain('Ingreso del personal');
    expect(text(el)).toContain('Acceso exclusivo para el equipo de la clínica.');
    expect(el.querySelector('#login-email')?.getAttribute('placeholder')).toBe('nombre@correo.com');
    expect(el.querySelector('details')).toBeNull();
    expect(text(el)).not.toContain('villadent2024');
  });

  // S10: the login belongs to the host clinic, so its copy names no clinic.
  it('CP-RF15-12: links to recovery without changing the sign-in fields', () => {
    expect(el.querySelector('a[href="/olvide-mi-contrasena"]')?.textContent?.trim()).toBe('¿Olvidaste tu contraseña?');
    expect(el.querySelector('#login-password')?.getAttribute('autocomplete')).toBe('current-password');
  });

  it('S10: names no clinic in the copy', () => {
    expect(text(el)).not.toMatch(/villadent/i);
    expect(el.querySelector('#login-email')?.getAttribute('placeholder')).not.toMatch(/villadent/i);
  });

  it('asks for both fields when empty', async () => {
    await submit('', '');
    expect(alertText()).toBe('Escribe tu correo y tu contraseña.');
    expect(store.login).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows the error for wrong credentials', async () => {
    store.login.mockResolvedValue(null);
    await submit('ana@villadent.co', 'mala');
    expect(store.login).toHaveBeenCalledWith('ana@villadent.co', 'mala');
    expect(alertText()).toBe('Correo o contraseña incorrectos. Verifica tus datos e intenta de nuevo.');
    expect(navigate).not.toHaveBeenCalled();
  });

  // S2: the pending account is told why it cannot enter and how to fix it.
  it('CP-RF13-09: explains that the email is not verified yet', async () => {
    store.login.mockRejectedValue(
      new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Debes verificar tu correo antes de ingresar.'),
    );
    await submit('ana@villadent.co', 'secret');
    expect(alertText()).toBe(
      'Debes verificar tu correo antes de ingresar. ' +
        'Pide a la administradora de tu clínica que reenvíe la invitación.',
    );
    expect(navigate).not.toHaveBeenCalled();
  });

  // S3/RF18: a self-registered clinic is told, in the server's exact words, what to do.
  it('CP-RF18-02: shows the confirmation message for a self-registered account', async () => {
    store.login.mockRejectedValue(
      new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Confirma tu correo para activar la cuenta.'),
    );
    await submit('nueva@clinica.co', 'secret123');
    expect(alertText()).toBe('Confirma tu correo para activar la cuenta.');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('logs the assistant in and goes to the agenda', async () => {
    store.login.mockResolvedValue(ASSISTANT_SESSION);
    await submit('ana@villadent.co', 'villadent2024');
    expect(store.login).toHaveBeenCalledWith('ana@villadent.co', 'villadent2024');
    expect(navigate).toHaveBeenCalledWith('/panel/agenda');
  });

  // Email normalization (trim + lowercase) belongs to AppStore.login and is covered in app-store.service.spec.ts.
  it('sends dentists to their agenda', async () => {
    store.login.mockResolvedValue(DENTIST_SESSION);
    await submit('laura@villadent.co', 'villadent2024');
    expect(store.login).toHaveBeenCalledWith('laura@villadent.co', 'villadent2024');
    expect(navigate).toHaveBeenCalledWith('/panel/mi-agenda');
  });

  it('reports a network failure instead of staying silent', async () => {
    store.login.mockRejectedValue(new Error('offline'));
    await submit('ana@villadent.co', 'villadent2024');
    expect(alertText()).toContain('No pudimos conectar con el servidor.');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('toggles the password visibility', () => {
    const password = el.querySelector('#login-password') as HTMLInputElement;
    expect(password.type).toBe('password');
    (el.querySelector('[aria-label="Mostrar contraseña"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((el.querySelector('#login-password') as HTMLInputElement).type).toBe('text');
    expect(el.querySelector('[aria-label="Ocultar contraseña"]')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('marks both fields required', () => {
    for (const id of ['#login-email', '#login-password']) {
      expect((el.querySelector(id) as HTMLInputElement).required).toBe(true);
      expect(el.querySelector(id)?.getAttribute('aria-required')).toBe('true');
    }
  });

  function preparePendingLogin(): () => void {
    let rejectCredentials!: () => void;
    store.login.mockReturnValue(new Promise((resolve) => {
      rejectCredentials = () => resolve(null);
    }));
    typeInto(el.querySelector('#login-email') as HTMLInputElement, 'ana@villadent.co');
    typeInto(el.querySelector('#login-password') as HTMLInputElement, 'mala');
    fixture.detectChanges();
    return rejectCredentials;
  }

  it('CP-RNF02-02 / CP-RF09-02: keeps submit focus through pending and rejected login', async () => {
    const rejectCredentials = preparePendingLogin();
    const form = el.querySelector('form') as HTMLFormElement;
    const button = form.querySelector('button[type="submit"]') as HTMLButtonElement;
    button.focus();
    button.click();
    fixture.detectChanges();

    expect(text(button)).toBe('Ingresando…');
    expect(form.getAttribute('aria-busy')).toBe('true');
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(button);

    rejectCredentials();
    await settle();
    fixture.detectChanges();

    expect(text(button)).toBe('Ingresar');
    expect(form.getAttribute('aria-busy')).toBeNull();
    expect(button.getAttribute('aria-disabled')).toBeNull();
    expect(document.activeElement).toBe(button);
    expect(alertText()).toBe('Correo o contraseña incorrectos. Verifica tus datos e intenta de nuevo.');
    expect(store.session()).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('ignores repeated button activations and form submissions while login is pending', async () => {
    const rejectCredentials = preparePendingLogin();
    const form = el.querySelector('form') as HTMLFormElement;
    const button = form.querySelector('button[type="submit"]') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();
    button.click();
    // Exercise the form submit path used by Enter in a field without relying on jsdom keyboard defaults.
    form.requestSubmit();
    typeInto(el.querySelector('#login-password') as HTMLInputElement, '');
    form.requestSubmit();
    fixture.detectChanges();

    expect(store.login).toHaveBeenCalledExactlyOnceWith('ana@villadent.co', 'mala');
    expect(alertText()).toBe('');
    expect(form.getAttribute('aria-busy')).toBe('true');

    rejectCredentials();
    await settle();
    fixture.detectChanges();
    expect(alertText()).toBe('Correo o contraseña incorrectos. Verifica tus datos e intenta de nuevo.');
  });
});
