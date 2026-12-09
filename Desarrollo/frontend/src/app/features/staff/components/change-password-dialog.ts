import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { toApiError } from '../../../core/api/api-error';
import { ClinicApi } from '../../../core/api/clinic-api';
import { AlertMessage } from '../../../shared/ui/alert-message';
import { BigButton } from '../../../shared/ui/big-button';
import { TextField } from '../../../shared/ui/field';
import { Modal } from '../../../shared/ui/modal';
import { newPasswordError, PasswordFields } from './password-fields';

type Step = 'current' | 'code' | 'done';

const CODE_SENT = 'Te enviamos un código a tu correo.';

/**
 * Email-code password change behind «Seguridad» in «Mi perfil». Step 1 verifies the
 * current password and asks the backend to mail a six-digit code; step 2 confirms the
 * code with the new password. The session token is replaced by the API, so no reload
 * and no new window are needed. The forced temporary-password page keeps its own form.
 */
@Component({
  selector: 'app-change-password-dialog',
  imports: [AlertMessage, BigButton, Modal, TextField, PasswordFields],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal
      [open]="true"
      (closed)="close()"
      title="Cambiar contraseña"
      [description]="description()"
      size="sm"
    >
      @switch (step()) {
        @case ('current') {
          <form class="flex flex-col gap-4" [attr.aria-busy]="pending()" (submit)="requestCode($event)">
            @if (error(); as message) { <p appAlertMessage>{{ message }}</p> }
            <app-text-field
              fieldId="password-change-current"
              label="Contraseña actual"
              type="password"
              autocomplete="current-password"
              [required]="true"
              [(value)]="current"
            />
            <button appBigButton type="submit" [disabled]="pending()">Enviar código</button>
          </form>
        }
        @case ('code') {
          <form class="flex flex-col gap-4" [attr.aria-busy]="pending()" (submit)="confirm($event)">
            @if (error(); as message) { <p appAlertMessage>{{ message }}</p> }
            @if (notice()) { <p role="status" class="text-sm text-muted-foreground">{{ notice() }}</p> }
            <app-text-field
              fieldId="password-change-code"
              label="Código de verificación"
              inputMode="numeric"
              [maxLength]="6"
              hint="6 dígitos. Vence en 10 minutos."
              [required]="true"
              [sanitize]="digitsOnly"
              [(value)]="code"
            />
            <app-password-fields [(password)]="password" [(confirmation)]="confirmation" />
            <button appBigButton type="submit" [disabled]="pending()">Cambiar contraseña</button>
            <button
              appBigButton
              type="button"
              variant="link"
              [disabled]="pending()"
              (click)="resend()"
            >
              Reenviar código
            </button>
          </form>
        }
        @case ('done') {
          <div class="flex flex-col gap-4">
            <p role="status">Actualizamos tu contraseña.</p>
            <button appBigButton type="button" (click)="close()">Cerrar</button>
          </div>
        }
      }
    </app-modal>
  `,
})
export class ChangePasswordDialog {
  private readonly api = inject(ClinicApi);
  readonly changed = output<void>();
  readonly closed = output<void>();

  protected readonly step = signal<Step>('current');
  protected readonly current = signal('');
  protected readonly code = signal('');
  protected readonly password = signal('');
  protected readonly confirmation = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly pending = signal(false);

  protected readonly description = computed(() => {
    switch (this.step()) {
      case 'current':
        return 'Confirma tu contraseña actual para recibir un código por correo.';
      case 'code':
        return 'Ingresa el código que enviamos a tu correo.';
      default:
        return undefined;
    }
  });

  protected readonly digitsOnly = (value: string): string => value.replace(/\D/g, '');

  protected async requestCode(event: Event): Promise<void> {
    event.preventDefault();
    if (this.pending()) return;
    this.error.set(null);
    this.notice.set(null);
    this.pending.set(true);
    try {
      await this.api.requestPasswordChangeCode(this.current());
      this.notice.set(CODE_SENT);
      this.step.set('code');
    } catch (error) {
      this.error.set(toApiError(error).message);
    } finally {
      this.pending.set(false);
    }
  }

  /** Resends the code on step 2, reusing the current password the user already typed. */
  protected async resend(): Promise<void> {
    if (this.pending()) return;
    this.error.set(null);
    this.notice.set(null);
    this.pending.set(true);
    try {
      await this.api.requestPasswordChangeCode(this.current());
      this.notice.set(CODE_SENT);
    } catch (error) {
      this.error.set(toApiError(error).message);
    } finally {
      this.pending.set(false);
    }
  }

  protected async confirm(event: Event): Promise<void> {
    event.preventDefault();
    if (this.pending()) return;
    const invalid = newPasswordError(this.password(), this.confirmation());
    this.error.set(invalid);
    if (invalid) return;
    this.pending.set(true);
    try {
      await this.api.confirmPasswordChangeCode(this.code(), this.password());
      this.current.set('');
      this.code.set('');
      this.password.set('');
      this.confirmation.set('');
      this.notice.set(null);
      this.step.set('done');
      this.changed.emit();
    } catch (error) {
      this.error.set(toApiError(error).message);
    } finally {
      this.pending.set(false);
    }
  }

  protected close(): void {
    this.reset();
    this.closed.emit();
  }

  private reset(): void {
    this.step.set('current');
    this.current.set('');
    this.code.set('');
    this.password.set('');
    this.confirmation.set('');
    this.error.set(null);
    this.notice.set(null);
    this.pending.set(false);
  }
}
