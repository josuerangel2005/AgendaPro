import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { LucideCircleCheck, LucideCircleX } from '@lucide/angular';
import { toApiError } from '../../../core/api/api-error';
import { ClinicApi } from '../../../core/api/clinic-api';
import { clinicLoginUrl } from '../../../core/clinic/platform-host';
import { BigButton } from '../../../shared/ui/big-button';
import { TextField } from '../../../shared/ui/field';
import { ProductTopbar } from '../components/product-topbar';

const EXPIRED_MESSAGE = 'El enlace de confirmación venció o ya fue usado.';
const RATE_MESSAGE = 'Demasiados intentos. Intenta de nuevo más tarde.';

/**
 * Public confirmation page (CP-RF18-02): burns the single-use token from the email link.
 * Success sends the new administrator to the login of the clinic the token activated —
 * its own host, `{slug}.{platform domain}` — because this product site names no clinic and
 * would land the visitor on the fallback one. An expired or used link offers a resend, and
 * both stay inside the product surface.
 */
@Component({
  selector: 'app-signup-confirmation-page',
  imports: [
    TextField,
    BigButton,
    ProductTopbar,
    LucideCircleCheck,
    LucideCircleX,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'brand-surface isolate flex flex-1 flex-col bg-background text-foreground',
  },
  template: `
    <app-product-topbar />

    <main class="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-5 py-10 sm:px-6 sm:py-14">
      <section class="card flex flex-col items-center gap-4 text-center" aria-live="polite">
        @switch (view()) {
          @case ('loading') {
            <h1 class="page-title">Confirmando tu correo…</h1>
            <p role="status" class="text-sm text-muted-foreground">
              Estamos activando tu clínica.
            </p>
          }
          @case ('success') {
            <span
              class="flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground"
              aria-hidden="true"
            >
              <svg lucideCircleCheck class="size-5"></svg>
            </span>
            <h1 class="page-title">¡Cuenta confirmada!</h1>
            <p role="status" class="text-sm text-foreground text-pretty">
              Tu clínica ya está activa. Ingresa con tu correo y tu contraseña.
            </p>
            <a [href]="loginUrl()" appBigButton size="lg" [full]="true">Ingresar</a>
          }
          @case ('error') {
            <span
              class="flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground"
              aria-hidden="true"
            >
              <svg lucideCircleX class="size-5"></svg>
            </span>
            <h1 class="page-title">No pudimos confirmar tu correo</h1>
            <p role="alert" class="text-sm font-medium text-destructive text-pretty">
              {{ message() }}
            </p>
            <p class="text-sm text-muted-foreground text-pretty">
              Escribe el correo con el que te registraste y te enviamos un enlace nuevo.
            </p>

            <form class="flex w-full flex-col gap-4 text-left" novalidate (submit)="resend($event)">
              <app-text-field
                fieldId="confirm-resend-email"
                label="Correo electrónico"
                type="email"
                autocomplete="email"
                [required]="true"
                [value]="email()"
                [error]="emailError()"
                (valueChange)="email.set($event)"
              />
              @if (resendNotice(); as notice) {
                <p role="status" class="text-sm font-medium text-foreground">{{ notice }}</p>
              }
              @if (resendError(); as failure) {
                <p role="alert" class="text-sm font-medium text-destructive">{{ failure }}</p>
              }
              <button type="submit" appBigButton variant="secondary" [full]="true" [disabled]="resending()">
                {{ resending() ? 'Reenviando…' : 'Reenviar correo' }}
              </button>
            </form>
          }
        }
      </section>

      <p class="text-center text-sm text-muted-foreground">
        <a [href]="loginUrl()" class="font-medium text-foreground underline-offset-4 hover:underline">
          Volver al ingreso
        </a>
      </p>
    </main>
  `,
})
export class SignupConfirmationPage implements OnInit {
  private readonly api = inject(ClinicApi);
  private readonly browserLocation = inject(DOCUMENT).location;

  /** The email link is `{publicBaseUrl}/registro/confirmar?token=...` (S3). */
  readonly token = input<string>();

  protected readonly view = signal<'loading' | 'success' | 'error'>('loading');
  protected readonly message = signal(EXPIRED_MESSAGE);
  protected readonly email = signal('');
  protected readonly emailError = signal<string | undefined>(undefined);
  protected readonly resending = signal(false);
  protected readonly resendNotice = signal<string | null>(null);
  protected readonly resendError = signal<string | null>(null);

  /** Slug of the activated clinic; `null` until the token names it. */
  private readonly slug = signal<string | null>(null);

  /**
   * Login the page sends the new administrator to: the site of the clinic the token just
   * activated, never this product host, which names no clinic and falls back to another
   * one. Before the token answers, the product login stays as the reachable fallback.
   */
  protected readonly loginUrl = computed(() => {
    const slug = this.slug();
    return slug && this.browserLocation
      ? clinicLoginUrl(slug, this.browserLocation.origin)
      : '/ingreso';
  });

  ngOnInit(): void {
    void this.confirm();
  }

  private async confirm(): Promise<void> {
    const token = (this.token() ?? '').trim();
    if (!token) {
      this.message.set(EXPIRED_MESSAGE);
      this.view.set('error');
      return;
    }
    try {
      const { slug } = await this.api.confirmSignup(token);
      this.slug.set(slug);
      this.view.set('success');
    } catch (error) {
      const failure = toApiError(error);
      this.message.set(
        failure.status === 410 || !failure.message ? EXPIRED_MESSAGE : failure.message,
      );
      this.view.set('error');
    }
  }

  protected async resend(event: Event): Promise<void> {
    event.preventDefault();
    if (this.resending()) return;
    const email = this.email().trim();
    this.resendNotice.set(null);
    this.resendError.set(null);
    this.emailError.set(undefined);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.emailError.set('El correo no es válido.');
      return;
    }
    this.resending.set(true);
    try {
      await this.api.resendSignup(email);
      this.resendNotice.set('Si la cuenta existe, te enviamos un enlace nuevo.');
    } catch (error) {
      const failure = toApiError(error);
      this.resendError.set(
        failure.status === 429 ? RATE_MESSAGE : 'No pudimos reenviar el correo. Intenta de nuevo.',
      );
    } finally {
      this.resending.set(false);
    }
  }
}
