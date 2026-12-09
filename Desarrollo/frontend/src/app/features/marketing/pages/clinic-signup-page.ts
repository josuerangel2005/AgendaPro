import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnDestroy,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideCalendarPlus, LucideTriangleAlert } from '@lucide/angular';
import { ApiError, toApiError } from '../../../core/api/api-error';
import { ClinicApi } from '../../../core/api/clinic-api';
import { newPasswordError } from '../../staff/components/password-fields';
import { BigButton } from '../../../shared/ui/big-button';
import { TextField } from '../../../shared/ui/field';
import { ProductTopbar } from '../components/product-topbar';

/** S4: the public URL is built from the slug on the product domain. */
const PRODUCT_DOMAIN = 'agendapro.co';
const SLUG_PATTERN = /^[a-z0-9-]{3,40}$/;
const SLUG_MESSAGE =
  'El enlace solo puede tener letras minúsculas, números y guiones (3 a 40 caracteres).';
const SLUG_TAKEN_MESSAGE = 'Ese enlace ya está en uso.';
const EMAIL_MESSAGE = 'El correo no es válido.';
const EMAIL_TAKEN_MESSAGE = 'Ese correo ya tiene una cuenta.';
const PASSWORD_MESSAGE = 'La contraseña debe tener al menos 8 caracteres.';
const RATE_MESSAGE = 'Demasiados intentos. Intenta de nuevo más tarde.';
const SLUG_DEBOUNCE_MS = 400;

/** Maps a server `detail` to the field it belongs to; the backend answers one message. */
const FIELD_BY_MESSAGE: Record<string, string> = {
  [SLUG_TAKEN_MESSAGE]: 'slug',
  [SLUG_MESSAGE]: 'slug',
  [EMAIL_MESSAGE]: 'email',
  [EMAIL_TAKEN_MESSAGE]: 'email',
  [PASSWORD_MESSAGE]: 'password',
};

/** Accepts the backend's field keys and the camelCase of our form. */
function normalizeFieldKey(key: string): string {
  const snake = key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
  return snake === 'name' ? 'clinicName' : snake;
}

/**
 * Public clinic signup (CP-RF18-01..04): creates the clinic and its first administrator,
 * checks the slug live and shows the pending-confirmation state. Fields reuse the staff
 * password rules and are announced through `app-text-field` (hint/error via aria-describedby).
 */
@Component({
  selector: 'app-clinic-signup-page',
  imports: [RouterLink, TextField, BigButton, ProductTopbar, LucideCalendarPlus, LucideTriangleAlert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'brand-surface isolate flex flex-1 flex-col bg-background text-foreground',
  },
  template: `
    <app-product-topbar />

    <main class="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-5 py-10 sm:px-6 sm:py-14">
      @if (sentEmail(); as email) {
        <section class="card flex flex-col items-center gap-4 text-center" aria-labelledby="signup-sent-title">
          <span
            class="flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground"
            aria-hidden="true"
          >
            <svg lucideCalendarPlus class="size-5"></svg>
          </span>
          <h1 id="signup-sent-title" class="page-title">Revisa tu correo</h1>
          <p role="status" class="text-sm text-foreground text-pretty">
            Te enviamos un correo a {{ email }} para confirmar la cuenta.
          </p>
          <p class="text-sm text-muted-foreground text-pretty">
            El enlace vence en 24 horas. Si no llega, puedes pedir otro.
          </p>
          @if (resendNotice(); as notice) {
            <p role="status" class="text-sm font-medium text-foreground">{{ notice }}</p>
          }
          @if (resendError(); as message) {
            <p role="alert" class="text-sm font-medium text-destructive">{{ message }}</p>
          }
          <button
            type="button"
            appBigButton
            variant="secondary"
            size="md"
            [full]="true"
            [disabled]="resending()"
            (click)="resend()"
          >
            {{ resending() ? 'Reenviando…' : 'Reenviar correo' }}
          </button>
        </section>
      } @else {
        <header class="flex flex-col gap-2">
          <h1 class="page-title">Registra tu clínica</h1>
          <p class="page-subtitle">
            Crea la cuenta de tu clínica y empieza a organizar tu agenda.
          </p>
        </header>

        <form
          class="card flex flex-col gap-4"
          novalidate
          [attr.aria-busy]="pending() ? 'true' : null"
          (submit)="submit($event)"
        >
          @if (formError(); as message) {
            <p
              role="alert"
              class="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
            >
              <svg lucideTriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true"></svg>
              {{ message }}
            </p>
          }

          <app-text-field
            fieldId="signup-clinic"
            label="Nombre de la clínica"
            autocomplete="organization"
            placeholder="Clínica Dental Sonrisa"
            [required]="true"
            [value]="clinicName()"
            [error]="errors()['clinicName'] ?? undefined"
            (valueChange)="clinicName.set($event)"
          />

          <div class="flex flex-col gap-2">
            <app-text-field
              fieldId="signup-slug"
              label="Enlace de tu clínica"
              hint="Solo minúsculas, números y guiones."
              placeholder="clinica-sonrisa"
              autocomplete="off"
              [required]="true"
              [value]="slug()"
              [error]="errors()['slug'] ?? undefined"
              (valueChange)="onSlug($event)"
            />
            <p class="text-sm text-muted-foreground">
              Tu sitio será
              <span class="font-medium text-foreground">https://{{ slug() || 'tu-clinica' }}.{{ domain }}</span>
            </p>
            @if (slugState() === 'checking') {
              <p role="status" class="text-sm text-muted-foreground">Comprobando el enlace…</p>
            } @else if (slugState() === 'available') {
              <p role="status" class="text-sm font-medium text-foreground">Enlace disponible.</p>
            }
          </div>

          <app-text-field
            fieldId="signup-admin"
            label="Tu nombre"
            autocomplete="name"
            [required]="true"
            [value]="adminName()"
            [error]="errors()['adminName'] ?? undefined"
            (valueChange)="adminName.set($event)"
          />

          <app-text-field
            fieldId="signup-email"
            label="Correo electrónico"
            type="email"
            autocomplete="email"
            placeholder="nombre@correo.com"
            [required]="true"
            [value]="email()"
            [error]="errors()['email'] ?? undefined"
            (valueChange)="email.set($event)"
          />

          <app-text-field
            fieldId="signup-password"
            label="Contraseña"
            type="password"
            autocomplete="new-password"
            hint="Mínimo 8 caracteres."
            [required]="true"
            [value]="password()"
            [error]="errors()['password'] ?? undefined"
            (valueChange)="password.set($event)"
          />

          <!-- Honeypot (S5): hidden from sight and assistive tech, never reachable by keyboard. -->
          <div class="sr-only" aria-hidden="true">
            <label for="signup-website">Sitio web</label>
            <input
              id="signup-website"
              name="website"
              type="text"
              tabindex="-1"
              autocomplete="off"
              [value]="website()"
              (input)="website.set($any($event.target).value)"
            />
          </div>

          <button type="submit" appBigButton size="md" [full]="true" [disabled]="pending()">
            {{ pending() ? 'Creando tu clínica…' : 'Crear cuenta' }}
          </button>
        </form>

        <p class="text-center text-sm text-muted-foreground">
          ¿Ya tienes cuenta?
          <a routerLink="/ingreso" class="font-medium text-foreground underline-offset-4 hover:underline">
            Ingresa
          </a>
        </p>
      }
    </main>
  `,
})
export class ClinicSignupPage implements OnDestroy {
  private readonly api = inject(ClinicApi);

  protected readonly domain = PRODUCT_DOMAIN;

  protected readonly clinicName = signal('');
  protected readonly slug = signal('');
  protected readonly adminName = signal('');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly website = signal('');

  protected readonly errors = signal<Record<string, string>>({});
  protected readonly formError = signal<string | null>(null);
  protected readonly slugState = signal<'idle' | 'checking' | 'available'>('idle');
  protected readonly pending = signal(false);
  protected readonly sentEmail = signal<string | null>(null);
  protected readonly resending = signal(false);
  protected readonly resendNotice = signal<string | null>(null);
  protected readonly resendError = signal<string | null>(null);

  private debounce: ReturnType<typeof setTimeout> | null = null;

  protected onSlug(value: string): void {
    this.slug.set(value);
    this.clearError('slug');
    this.slugState.set('idle');
    if (this.debounce) clearTimeout(this.debounce);
    if (!SLUG_PATTERN.test(value)) return;
    this.debounce = setTimeout(() => void this.checkSlug(value), SLUG_DEBOUNCE_MS);
  }

  private async checkSlug(slug: string): Promise<void> {
    this.slugState.set('checking');
    try {
      const answer = await this.api.slugAvailability(slug);
      if (this.slug() !== slug) return;
      if (answer.available) {
        this.slugState.set('available');
      } else {
        this.slugState.set('idle');
        this.errors.update((errors) => ({
          ...errors,
          slug: answer.reason || SLUG_TAKEN_MESSAGE,
        }));
      }
    } catch {
      // A failed live check must not block the form: the server validates on submit.
      if (this.slug() === slug) this.slugState.set('idle');
    }
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.pending()) return;
    this.formError.set(null);
    const errors = this.validate();
    this.errors.set(errors);
    if (Object.keys(errors).length > 0) return;

    this.pending.set(true);
    try {
      const email = this.email().trim();
      await this.api.signup({
        clinicName: this.clinicName().trim(),
        slug: this.slug(),
        adminName: this.adminName().trim(),
        email,
        password: this.password(),
        website: this.website(),
      });
      this.sentEmail.set(email);
    } catch (error) {
      this.applyFailure(toApiError(error));
    } finally {
      this.pending.set(false);
    }
  }

  protected async resend(): Promise<void> {
    const email = this.sentEmail();
    if (!email || this.resending()) return;
    this.resending.set(true);
    this.resendNotice.set(null);
    this.resendError.set(null);
    try {
      await this.api.resendSignup(email);
      this.resendNotice.set('Te enviamos otro correo.');
    } catch (error) {
      const failure = toApiError(error);
      this.resendError.set(
        failure.status === 429 ? RATE_MESSAGE : 'No pudimos reenviar el correo. Intenta de nuevo.',
      );
    } finally {
      this.resending.set(false);
    }
  }

  private validate(): Record<string, string> {
    const errors: Record<string, string> = {};
    if (!this.clinicName().trim()) errors['clinicName'] = 'Escribe el nombre de la clínica.';
    if (!SLUG_PATTERN.test(this.slug())) errors['slug'] = SLUG_MESSAGE;
    if (!this.adminName().trim()) errors['adminName'] = 'Escribe tu nombre.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email().trim())) errors['email'] = EMAIL_MESSAGE;
    const password = newPasswordError(this.password(), this.password());
    if (password) errors['password'] = password;
    return errors;
  }

  private applyFailure(failure: ApiError): void {
    if (failure.status === 429) {
      this.formError.set(RATE_MESSAGE);
      return;
    }
    if (failure.fields) {
      const errors: Record<string, string> = {};
      for (const [key, message] of Object.entries(failure.fields)) {
        errors[normalizeFieldKey(key)] = message;
      }
      if (Object.keys(errors).length > 0) {
        this.errors.set(errors);
        return;
      }
    }
    const field = FIELD_BY_MESSAGE[failure.message.trim()];
    if (field) {
      this.errors.update((errors) => ({ ...errors, [field]: failure.message.trim() }));
      return;
    }
    this.formError.set(failure.message || 'No pudimos crear la cuenta. Intenta de nuevo.');
  }

  private clearError(field: string): void {
    this.errors.update((errors) => {
      if (!(field in errors)) return errors;
      const next = { ...errors };
      delete next[field];
      return next;
    });
  }

  ngOnDestroy(): void {
    if (this.debounce) clearTimeout(this.debounce);
  }
}
