import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideNavigation, LucidePhone } from '@lucide/angular';
import { DaySchedule } from '../../../core/config/clinic';
import {
  HoursLocationData,
  SiteBlock,
  fillClinic,
  resolveImageUrl,
} from '../../../core/clinic/site-content';
import { HighlightedText } from './highlighted-text';

/**
 * Hours and location block (S3): the week from the loaded schedule and the clinic
 * address with its map links. The location card keeps the `ubicacion` anchor the
 * quick info strip points to.
 */
@Component({
  selector: 'app-hours-location-block',
  imports: [HighlightedText, LucideNavigation, LucidePhone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section [id]="block().anchor" class="py-24" aria-label="Horarios y ubicación">
      <div class="public-container grid gap-6 @min-[64rem]:grid-cols-2">
        <div
          class="scroll-mt-24 flex flex-col gap-6 rounded-xl border border-border p-6 @min-[40rem]:p-8"
        >
          <div class="flex flex-col gap-2">
            <p class="text-xs font-semibold uppercase tracking-widest text-primary">Horarios</p>
            <h2 class="text-3xl font-semibold tracking-tight text-foreground">
              <app-highlighted-text [text]="text(data().title)" />
            </h2>
            <p class="flex items-center gap-2 text-sm font-medium text-foreground">
              <span
                class="size-2 rounded-full"
                [class]="open() ? 'bg-success' : 'bg-muted-foreground'"
                aria-hidden="true"
              ></span>
              {{ openLabel() }}
            </p>
          </div>

          <table class="w-full text-sm">
            <caption class="sr-only">
              Horario semanal de atención
            </caption>
            <tbody class="divide-y divide-border">
              @for (day of week(); track day.dayOfWeek) {
                <tr
                  [class.font-semibold]="isToday(day.dayOfWeek)"
                  [class.text-primary]="isToday(day.dayOfWeek)"
                >
                  <th scope="row" class="py-3 text-left font-[inherit]">
                    {{ day.label }}
                    @if (isToday(day.dayOfWeek)) {
                      <span class="ml-1 rounded-full bg-brand-soft px-2 py-0.5 text-xs">Hoy</span>
                    }
                  </th>
                  <td
                    class="py-3 text-right"
                    [class.text-muted-foreground]="day.windows === 'Cerrado'"
                  >
                    {{ day.windows }}
                  </td>
                </tr>
              }
            </tbody>
          </table>

          <p class="text-xs leading-relaxed text-muted-foreground">
            Festivos: consulta disponibilidad por WhatsApp. Urgencias en horario de atención sin
            cita previa.
          </p>
        </div>

        <div
          id="ubicacion"
          class="scroll-mt-24 flex flex-col overflow-hidden rounded-xl border border-border"
        >
          <img
            [src]="imageUrl()"
            [alt]="data().image.alt"
            class="aspect-[16/9] w-full object-cover"
          />
          <div class="flex flex-1 flex-col gap-5 p-6 @min-[40rem]:p-8">
            <div class="flex flex-col gap-2">
              <p class="text-xs font-semibold uppercase tracking-widest text-primary">Ubicación</p>
              <h2 class="text-3xl font-semibold tracking-tight text-foreground">Cómo llegar</h2>
            </div>
            <address class="flex flex-col gap-1 not-italic leading-relaxed">
              <span class="font-medium text-foreground">{{ address() }}</span>
            </address>
            <div class="mt-auto flex flex-wrap gap-3">
              @if (data().showMapsButtons ?? true) {
                <a
                  [href]="mapsUrl()"
                  target="_blank"
                  rel="noopener"
                  class="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground outline-none transition-colors hover:bg-brand-deep focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <svg lucideNavigation class="size-4" aria-hidden="true"></svg>
                  Abrir en Google Maps
                </a>
                <a
                  [href]="wazeUrl()"
                  target="_blank"
                  rel="noopener"
                  class="inline-flex items-center gap-2 rounded-full border border-input px-5 py-2.5 text-sm font-medium text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  Waze
                </a>
              }
              @if (data().showCallButton ?? true) {
                <a
                  [href]="telUrl()"
                  class="inline-flex items-center gap-2 rounded-full border border-input px-5 py-2.5 text-sm font-medium text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <svg lucidePhone class="size-4" aria-hidden="true"></svg>
                  Llamar a la clínica
                </a>
              }
            </div>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class HoursLocationBlock {
  readonly block = input.required<SiteBlock>();
  readonly clinicName = input.required<string>();
  readonly address = input.required<string>();
  readonly open = input.required<boolean>();
  readonly openLabel = input.required<string>();
  readonly week = input.required<readonly DaySchedule[]>();
  readonly today = input.required<number>();
  readonly mapsUrl = input.required<string>();
  readonly wazeUrl = input.required<string>();
  readonly telUrl = input.required<string>();

  readonly data = computed(() => this.block().data as HoursLocationData);
  readonly imageUrl = computed(() => resolveImageUrl(this.data().image.url));

  protected text(value: string): string {
    return fillClinic(value, this.clinicName());
  }

  protected isToday(dayOfWeek: number): boolean {
    const today = this.today();
    return (today === 0 ? 7 : today) === dayOfWeek;
  }
}
