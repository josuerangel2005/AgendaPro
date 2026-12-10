import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideQuote } from '@lucide/angular';

import { BlockOf, fillClinic, TestimonialsData } from '../../../core/clinic/site-content';
import { HighlightedText } from './highlighted-text';

/** Testimonials block (S6): short patient quotes in cards, with the author below. */
@Component({
  selector: 'app-testimonials-block',
  imports: [HighlightedText, LucideQuote],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      [id]="block().anchor"
      class="public-container scroll-mt-24 py-20"
      [attr.aria-labelledby]="block().anchor + '-title'"
    >
      <div class="mb-10 flex flex-col gap-2">
        <p class="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Testimonios</p>
        <h2
          [id]="block().anchor + '-title'"
          class="text-3xl font-semibold tracking-tight text-balance text-foreground @min-[40rem]:text-4xl"
        >
          <app-highlighted-text [text]="text(data().title)" />
        </h2>
        @if (data().subtitle) {
          <p class="max-w-xl leading-relaxed text-muted-foreground">
            {{ text(data().subtitle ?? '') }}
          </p>
        }
      </div>

      <div class="grid gap-6 @min-[40rem]:grid-cols-2 @min-[64rem]:grid-cols-3">
        @for (item of data().items; track $index) {
          <figure class="flex flex-col rounded-xl border border-border bg-background p-6">
            <svg lucideQuote class="size-5 text-primary" aria-hidden="true"></svg>
            <blockquote class="mt-3 flex-1 leading-relaxed text-muted-foreground">
              {{ text(item.quote) }}
            </blockquote>
            <figcaption class="mt-4 text-sm font-medium text-foreground">
              {{ text(item.author) }}
            </figcaption>
          </figure>
        }
      </div>
    </section>
  `,
})
export class TestimonialsBlock {
  readonly block = input.required<BlockOf<'testimonials', TestimonialsData>>();
  readonly clinicName = input.required<string>();

  protected readonly data = computed(() => this.block().data);

  protected text(value: string): string {
    return fillClinic(value, this.clinicName());
  }
}
