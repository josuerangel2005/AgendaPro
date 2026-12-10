import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  GalleryData,
  SiteBlock,
  fillClinic,
  resolveImageUrl,
} from '../../../core/clinic/site-content';
import { HighlightedText } from './highlighted-text';

/** Gallery block (S3): up to twelve photos of the clinic. */
@Component({
  selector: 'app-gallery-block',
  imports: [HighlightedText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section [id]="block().anchor" class="public-container py-16 @min-[40rem]:py-20">
      @if (data().title) {
        <h2 class="mb-8 text-3xl font-semibold tracking-tight text-balance text-foreground @min-[40rem]:text-4xl">
          <app-highlighted-text [text]="text(data().title ?? '')" />
        </h2>
      }
      <ul class="grid gap-4 @min-[40rem]:grid-cols-2 @min-[64rem]:grid-cols-3">
        @for (image of data().images; track $index) {
          <li>
            <img
              [src]="imageUrl(image.url)"
              [alt]="image.alt"
              class="aspect-[4/3] w-full rounded-xl object-cover"
            />
          </li>
        }
      </ul>
    </section>
  `,
})
export class GalleryBlock {
  readonly block = input.required<SiteBlock>();
  readonly clinicName = input.required<string>();

  readonly data = computed(() => this.block().data as GalleryData);

  protected text(value: string): string {
    return fillClinic(value, this.clinicName());
  }

  protected imageUrl(url: string): string {
    return resolveImageUrl(url);
  }
}
