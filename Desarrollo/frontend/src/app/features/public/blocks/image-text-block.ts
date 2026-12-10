import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  ImageTextData,
  SiteBlock,
  SiteContent,
  fillClinic,
  paragraphs,
  resolveImageUrl,
  targetHref,
} from '../../../core/clinic/site-content';
import { HighlightedText } from './highlighted-text';

/** Image plus text block (S3): one photo, its copy and an optional button. */
@Component({
  selector: 'app-image-text-block',
  imports: [HighlightedText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section [id]="block().anchor" class="public-container py-16 @min-[40rem]:py-20">
      <div class="grid items-center gap-8 @min-[64rem]:grid-cols-2 @min-[64rem]:gap-12">
        <div [class]="data().imageSide === 'left' ? '@min-[64rem]:order-2' : ''">
          <img
            [src]="imageUrl()"
            [alt]="data().image.alt"
            class="aspect-[4/3] w-full rounded-xl object-cover"
          />
        </div>
        <div class="flex flex-col gap-4">
          <h2 class="text-3xl font-semibold tracking-tight text-balance text-foreground @min-[40rem]:text-4xl">
            <app-highlighted-text [text]="text(data().title)" />
          </h2>
          @for (line of body(); track $index) {
            <p class="leading-relaxed text-muted-foreground">{{ line }}</p>
          }
          @if (data().button) {
            <a
              [href]="buttonHref()"
              class="mt-2 inline-flex w-fit items-center gap-2 rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground outline-none transition-colors hover:bg-brand-deep focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {{ text(data().button?.label ?? '') }}
            </a>
          }
        </div>
      </div>
    </section>
  `,
})
export class ImageTextBlock {
  readonly block = input.required<SiteBlock>();
  readonly site = input.required<SiteContent>();
  readonly clinicName = input.required<string>();

  readonly data = computed(() => this.block().data as ImageTextData);
  readonly imageUrl = computed(() => resolveImageUrl(this.data().image.url));
  readonly body = computed(() => paragraphs(this.data().body, this.clinicName()));
  readonly buttonHref = computed(() => {
    const button = this.data().button;
    return button ? targetHref(button.target, this.site()) : '';
  });

  protected text(value: string): string {
    return fillClinic(value, this.clinicName());
  }
}
