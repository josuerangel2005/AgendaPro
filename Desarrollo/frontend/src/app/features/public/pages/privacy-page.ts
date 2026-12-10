import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';

/** Public, sign-in-free privacy policy of the clinic (S4 / CP-RF16-03). */
@Component({
  selector: 'app-privacy-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col @container' },
  template: `
    <main class="flex flex-1 items-center">
      <div class="public-container py-16 sm:py-20">
        <article class="mx-auto flex w-full max-w-2xl flex-col gap-6">
          <h1 class="page-title">Política de privacidad</h1>
          @if (paragraphs().length > 0) {
            @for (paragraph of paragraphs(); track $index) {
              <p class="whitespace-pre-line text-base leading-relaxed text-muted-foreground text-pretty">
                {{ paragraph }}
              </p>
            }
          } @else {
            <p class="text-base leading-relaxed text-muted-foreground text-pretty">
              {{ emptyMessage }}
            </p>
          }
        </article>
      </div>
    </main>
  `,
})
export class PrivacyPage {
  private readonly clinicConfig = inject(ClinicConfigService);

  protected readonly paragraphs = computed(() =>
    (this.clinicConfig.clinic()?.privacyPolicy ?? '')
      .split(/\n\s*\n/)
      .map((paragraph) => paragraph.trim())
      .filter((paragraph) => paragraph.length > 0),
  );

  protected readonly emptyMessage = 'Esta clínica aún no ha publicado su política de privacidad.';
}
