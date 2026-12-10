import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FaqData, SiteBlock, fillClinic } from '../../../core/clinic/site-content';
import { HighlightedText } from './highlighted-text';

/** FAQ block (S3): questions and answers, the answer always as plain text. */
@Component({
  selector: 'app-faq-block',
  imports: [HighlightedText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section [id]="block().anchor" class="public-container py-16 @min-[40rem]:py-20">
      @if (data().title) {
        <h2 class="mb-8 text-3xl font-semibold tracking-tight text-balance text-foreground @min-[40rem]:text-4xl">
          <app-highlighted-text [text]="text(data().title ?? '')" />
        </h2>
      }
      <div class="flex max-w-3xl flex-col divide-y divide-border border-y border-border">
        @for (item of data().items; track $index) {
          <div class="flex flex-col gap-2 py-5">
            <h3 class="font-semibold text-foreground">{{ text(item.question) }}</h3>
            <p class="leading-relaxed text-muted-foreground">{{ text(item.answer) }}</p>
          </div>
        }
      </div>
    </section>
  `,
})
export class FaqBlock {
  readonly block = input.required<SiteBlock>();
  readonly clinicName = input.required<string>();

  readonly data = computed(() => this.block().data as FaqData);

  protected text(value: string): string {
    return fillClinic(value, this.clinicName());
  }
}
