import { ChangeDetectionStrategy, Component } from '@angular/core';
import { CLINIC_NOT_FOUND_MESSAGE } from '../../../core/clinic/clinic-config.service';

/**
 * Shown when the host names no clinic: `GET /api/v1/public/clinic` answers 404
 * (S1). No header or footer here: both would advertise a clinic this host does
 * not have, so the page stays neutral.
 */
@Component({
  selector: 'app-clinic-not-found-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col @container' },
  template: `
    <main class="flex flex-1 items-center">
      <div class="public-container py-16 sm:py-20">
        <div class="mx-auto flex w-full max-w-md flex-col items-center gap-4 text-center">
          <h1 class="page-title">{{ message }}</h1>
          <p class="text-base leading-relaxed text-muted-foreground text-pretty">
            La dirección que abriste no corresponde a ninguna clínica activa. Revisa el enlace o
            pide a tu clínica uno nuevo.
          </p>
        </div>
      </div>
    </main>
  `,
})
export class ClinicNotFoundPage {
  protected readonly message = CLINIC_NOT_FOUND_MESSAGE;
}
