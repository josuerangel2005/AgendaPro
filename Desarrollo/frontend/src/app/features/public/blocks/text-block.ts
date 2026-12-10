import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SiteBlock, TextData, fillClinic, paragraphs } from '../../../core/clinic/site-content';
import { HighlightedText } from './highlighted-text';

/** Free text block (S3): an optional title and paragraphs, always plain text. */
@Component({
  selector: 'app-text-block',
  imports: [HighlightedText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section [id]="block().anchor" class="public-container py-16 @min-[40rem]:py-20">
      <div class="max-w-3xl">
        @if (data().title) {
          <h2 class="mb-4 text-3xl font-semibold tracking-tight text-balance text-foreground @min-[40rem]:text-4xl">
            <app-highlighted-text [text]="text(data().title ?? '')" />
          </h2>
        }
        @for (line of body(); track $index) {
          <p class="mb-4 leading-relaxed text-muted-foreground">{{ line }}</p>
        }
      </div>
    </section>
  `,
})
export class TextBlock {
  readonly block = input.required<SiteBlock>();
  readonly clinicName = input.required<string>();

  readonly data = computed(() => this.block().data as TextData);
  readonly body = computed(() => paragraphs(this.data().body, this.clinicName()));

  protected text(value: string): string {
    return fillClinic(value, this.clinicName());
  }
}
