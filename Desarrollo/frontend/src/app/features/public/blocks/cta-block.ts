import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  CtaData,
  SiteBlock,
  SiteContent,
  fillClinic,
  paragraphs,
  targetHref,
} from '../../../core/clinic/site-content';
import { HighlightedText } from './highlighted-text';

/** Call to action block (S3): a closing invitation with one button. */
@Component({
  selector: 'app-cta-block',
  imports: [HighlightedText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section [id]="block().anchor" class="public-container py-16 @min-[40rem]:py-20">
      <div class="flex flex-col items-center gap-4 rounded-xl bg-brand-deep p-8 text-center text-white @min-[40rem]:p-12">
        <h2 class="text-3xl font-semibold tracking-tight text-balance @min-[40rem]:text-4xl">
          <app-highlighted-text [text]="text(data().title)" />
        </h2>
        @for (line of body(); track $index) {
          <p class="max-w-2xl leading-relaxed text-white/70">{{ line }}</p>
        }
        <a
          [href]="buttonHref()"
          class="mt-2 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground outline-none transition-colors hover:bg-brand-deep focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {{ text(data().button.label) }}
        </a>
      </div>
    </section>
  `,
})
export class CtaBlock {
  readonly block = input.required<SiteBlock>();
  readonly site = input.required<SiteContent>();
  readonly clinicName = input.required<string>();

  readonly data = computed(() => this.block().data as CtaData);
  readonly body = computed(() => paragraphs(this.data().body ?? '', this.clinicName()));
  readonly buttonHref = computed(() => targetHref(this.data().button.target, this.site()));

  protected text(value: string): string {
    return fillClinic(value, this.clinicName());
  }
}
