import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideLockKeyhole, LucideTriangleAlert } from '@lucide/angular';
import { toApiError } from '../../../core/api/api-error';
import { landingPathFor } from '../../../core/guards/staff-access';
import { AppStore } from '../../../core/services/app-store.service';
import { BigButton } from '../../../shared/ui/big-button';
import { TextField } from '../../../shared/ui/field';

/** S2: a pending account cannot enter; the way out is a new link from an administrator. */
const PENDING_EMAIL_HINT =
  'Pide a la administradora de tu clínica que reenvíe la invitación.';

/** S3/RF18: the exact server message shown when a self-registered account is not confirmed. */
const SIGNUP_CONFIRMATION_MESSAGE = 'Confirma tu correo para activar la cuenta';

/** Staff login (container): validates, logs in through the store and goes to the role screen. */
@Component({
  selector: 'app-login-form',
  imports: [RouterLink, TextField, BigButton, LucideLockKeyhole, LucideTriangleAlert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'card flex flex-col gap-6' },
  template: `
    <header class="flex flex-col items-center gap-2.5 text-center">
      <span
        class="flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground"
        aria-hidden="true"
      >
        <svg lucideLockKeyhole class="size-5"></svg>
      </span>
      <h1 class="page-title">Ingreso del personal</h1>
      <p class="text-sm text-muted-foreground text-pretty">Acceso exclusivo para el equipo de la clínica.</p>
    </header>

    <form class="flex flex-col gap-4" novalidate [attr.aria-busy]="loading() ? 'true' : null" (submit)="submit($event)">
      @if (error(); as message) {
        <p
          role="alert"
          class="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
        >
          <svg lucideTriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true"></svg>
          {{ message }}
        </p>
      }
      <app-text-field
        fieldId="login-email"
        label="Correo electrónico"
        type="email"
        autocomplete="username"
        placeholder="nombre@correo.com"
        [required]="true"
        [value]="email()"
        (valueChange)="email.set($event)"
      />
      <app-text-field
        fieldId="login-password"
        label="Contraseña"
        type="password"
        autocomplete="current-password"
        [required]="true"
        [value]="password()"
        (valueChange)="password.set($event)"
      />
      <button
        type="submit"
        appBigButton
        size="md"
        [full]="true"
        [attr.aria-disabled]="loading() ? 'true' : null"
        class="aria-disabled:not-focus-visible:opacity-50 aria-disabled:hover:bg-primary"
      >
        {{ loading() ? 'Ingresando…' : 'Ingresar' }}
      </button>
    </form>
    @if (showRecovery()) {
      <a routerLink="/olvide-mi-contrasena" class="btn-quiet min-h-11 self-center">
        ¿Olvidaste tu contraseña?
      </a>
    }
  `,
})
export class LoginForm {
  private readonly store = inject(AppStore);
  private readonly router = inject(Router);

  readonly showRecovery = input(true);

  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly loading = signal(false);

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.loading()) return;
    this.error.set(null);
    if (!this.email().trim() || !this.password()) {
      this.error.set('Escribe tu correo y tu contraseña.');
      return;
    }
    this.loading.set(true);
    try {
      const session = await this.store.login(this.email(), this.password());
      if (!session) {
        this.error.set('Correo o contraseña incorrectos. Verifica tus datos e intenta de nuevo.');
        return;
      }
      await this.router.navigateByUrl(landingPathFor(session));
    } catch (error) {
      const failure = toApiError(error);
      if (failure.status === 403 && failure.code === 'EMAIL_NOT_VERIFIED') {
        const detail = failure.message.trim().replace(/\.$/, '');
        if (detail === SIGNUP_CONFIRMATION_MESSAGE) {
          this.error.set(`${detail}.`);
          return;
        }
        this.error.set(detail ? `${detail}. ${PENDING_EMAIL_HINT}` : PENDING_EMAIL_HINT);
        return;
      }
      this.error.set('No pudimos conectar con el servidor. Intenta de nuevo.');
    } finally {
      this.loading.set(false);
    }
  }
}
