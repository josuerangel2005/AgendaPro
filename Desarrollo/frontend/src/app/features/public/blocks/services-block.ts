import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  LucideBadgeCheck,
  LucideCreditCard,
  LucideInfo,
  LucideSmile,
  LucideSparkles,
  LucideStethoscope,
} from '@lucide/angular';
import { Procedure } from '../../../core/models';
import { ServicesData, SiteBlock, fillClinic } from '../../../core/clinic/site-content';
import { HighlightedText } from './highlighted-text';

/** Prices are reference values: a whole number of Colombian pesos, never a hardcoded one. */
const COP = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

/** Services block (S3): the catalog with its reference prices and its two honest notes. */
@Component({
  selector: 'app-services-block',
  imports: [
    HighlightedText,
    LucideBadgeCheck,
    LucideCreditCard,
    LucideInfo,
    LucideSmile,
    LucideSparkles,
    LucideStethoscope,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      [id]="block().anchor"
      class="scroll-mt-24 py-24"
      [attr.aria-labelledby]="block().anchor + '-title'"
    >
      <div class="public-container">
        <div class="mb-10 flex flex-col gap-2">
          <p class="text-xs font-semibold uppercase tracking-widest text-primary">
            Servicios y precios
          </p>
          <h2
            [id]="block().anchor + '-title'"
            class="text-3xl font-semibold tracking-tight text-balance text-foreground @min-[40rem]:text-4xl"
          >
            <app-highlighted-text [text]="text(data().title)" />
          </h2>
          @if (data().subtitle) {
            <p class="max-w-xl leading-relaxed text-muted-foreground">{{ text(data().subtitle) }}</p>
          }
        </div>

        <ul class="divide-y divide-border border-y border-border">
          @for (procedure of procedures(); track procedure.id; let i = $index) {
            <li
              class="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 py-5 @min-[40rem]:grid-cols-[auto_1fr_auto_auto] @min-[40rem]:gap-x-6"
            >
              <span
                class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
                aria-hidden="true"
              >
                @switch (i % 4) {
                  @case (1) {
                    <svg lucideSmile class="size-5"></svg>
                  }
                  @case (2) {
                    <svg lucideStethoscope class="size-5"></svg>
                  }
                  @case (3) {
                    <svg lucideBadgeCheck class="size-5"></svg>
                  }
                  @default {
                    <svg lucideSparkles class="size-5"></svg>
                  }
                }
              </span>
              <div class="min-w-0">
                <p class="font-semibold text-foreground">{{ procedure.name }}</p>
                <p class="text-sm text-muted-foreground">{{ procedure.durationMinutes }} min</p>
              </div>
              <p
                class="w-fit rounded-xl bg-brand-soft px-3 py-1.5 text-base font-semibold tabular-nums text-primary"
              >
                {{ priceLabel(procedure.priceCop) }}
              </p>
              <button
                type="button"
                (click)="book.emit(procedure.id)"
                class="col-start-2 w-fit rounded-full border border-input px-4 py-2 text-sm font-medium text-foreground outline-none transition-colors hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-ring @min-[40rem]:col-start-auto"
              >
                Agendar
              </button>
            </li>
          }
        </ul>

        <div class="mt-6 grid gap-3 @min-[40rem]:grid-cols-2">
          <p
            class="flex items-start gap-3 rounded-xl bg-brand-soft/60 p-4 text-sm text-muted-foreground"
          >
            <svg lucideInfo class="size-4 shrink-0 text-primary" aria-hidden="true"></svg>
            Valores de referencia en pesos colombianos. El valor final se confirma en la valoración
            según tu caso.
          </p>
          <p
            class="flex items-start gap-3 rounded-xl bg-brand-soft/60 p-4 text-sm text-muted-foreground"
          >
            <svg lucideCreditCard class="size-4 shrink-0 text-primary" aria-hidden="true"></svg>
            Aceptamos efectivo, transferencia y tarjetas débito y crédito.
          </p>
        </div>
      </div>
    </section>
  `,
})
export class ServicesBlock {
  readonly block = input.required<SiteBlock>();
  readonly clinicName = input.required<string>();
  readonly procedures = input.required<Procedure[]>();

  readonly book = output<string>();

  readonly data = computed(() => this.block().data as ServicesData);

  protected text(value: string): string {
    return fillClinic(value, this.clinicName());
  }

  protected priceLabel(priceCop: number): string {
    return priceCop > 0 ? COP.format(priceCop) : 'Consultar';
  }
}
