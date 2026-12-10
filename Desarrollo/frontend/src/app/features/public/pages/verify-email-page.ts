import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideCircleCheck, LucideCircleX } from '@lucide/angular';
import { toApiError } from '../../../core/api/api-error';
import { ClinicApi } from '../../../core/api/clinic-api';
import { BigButton } from '../../../shared/ui/big-button';
import { PublicFooter, PublicHeader } from '../../../shared/ui/public-header';
import { ResultPanel } from '../components/result-panel';

type View = 'loading' | 'success' | 'error';

/** Shown when the URL carries no token: the link was cut before reaching the page. */
const MISSING_TOKEN =
  'El enlace no trae el token de verificación. Abre el enlace completo del correo.';

/**
 * `/verificar-correo?token=...` — target of the confirmation link of the staff mail (S5).
 *
 * The page is public: the token of the mail is the whole proof, so the visitor needs no
 * session. It asks `POST /api/v1/auth/verify-email` once and renders the three states of
 * the exchange: waiting, verified, and the message the backend gives for an expired or
 * already used link. With no token in the URL it renders the error without calling the
 * API, because the answer would be the same validation error.
 */
@Component({
  selector: 'app-verify-email-page',
  imports: [RouterLink, BigButton, PublicHeader, PublicFooter, ResultPanel, LucideCircleCheck, LucideCircleX],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col @container' },
  template: `
    <header appPublicHeader></header>
    <main class="canvas flex-1 pb-12 sm:pb-16">
      <div class="page-header mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
        @switch (view()) {
          @case ('loading') {
            <p role="status" class="card text-center text-sm text-muted-foreground">
              Verificando tu correo…
            </p>
          }
          @case ('success') {
            <app-result-panel
              tone="success"
              heading="¡Correo verificado!"
              text="Tu correo quedó verificado. Ya puedes ingresar."
            >
              <svg icon lucideCircleCheck class="size-8" aria-hidden="true"></svg>
              <a appBigButton size="lg" [full]="true" routerLink="/ingreso">Ingresar</a>
            </app-result-panel>
          }
          @default {
            <app-result-panel tone="muted" heading="No pudimos verificar tu correo" [text]="message()">
              <svg icon lucideCircleX class="size-8" aria-hidden="true"></svg>
              <a appBigButton variant="secondary" size="lg" [full]="true" routerLink="/ingreso">
                Ir a ingreso
              </a>
            </app-result-panel>
          }
        }
      </div>
    </main>
    <footer appPublicFooter></footer>
  `,
})
export class VerifyEmailPage implements OnInit {
  private readonly api = inject(ClinicApi);

  /** Query param `token` of the link (route/query inputs are bound by name). */
  readonly token = input<string>();

  protected readonly view = signal<View>('loading');
  protected readonly message = signal(MISSING_TOKEN);

  async ngOnInit(): Promise<void> {
    const token = this.token()?.trim();
    if (!token) {
      this.message.set(MISSING_TOKEN);
      this.view.set('error');
      return;
    }
    try {
      await this.api.verifyEmail(token);
      this.view.set('success');
    } catch (error) {
      this.message.set(toApiError(error).message);
      this.view.set('error');
    }
  }
}
