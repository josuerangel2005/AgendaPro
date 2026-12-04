import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import type { ClinicGalleryImage } from '../../../core/clinic/clinic-config.service';

/** Cloudinary delivers the size and format that fit; any other URL is left untouched. */
export function galleryImageUrl(url: string, width = 1600): string {
  const marker = '/upload/';
  if (!url.includes('res.cloudinary.com') || !url.includes(marker)) return url;
  if (/\/upload\/[^/]*(f_auto|q_auto|w_\d+)/.test(url)) return url;
  return url.replace(marker, `${marker}f_auto,q_auto,w_${width}/`);
}

/**
 * S1/S2: photos of the clinic, one at a time, with manual controls only. There is no
 * autoplay: a carousel that moves on its own gives the visitor no time to read and cannot
 * be paused (WCAG 2.2.2). Swipe, arrow keys and the two buttons cover every pointer.
 */
@Component({
  selector: 'app-clinic-gallery',
  imports: [LucideChevronLeft, LucideChevronRight],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block size-full' },
  template: `
    <div
      class="relative size-full touch-pan-y overflow-hidden rounded-xl border border-border bg-muted"
      role="group"
      aria-roledescription="carrusel"
      [attr.aria-label]="'Fotos de ' + clinicName()"
      tabindex="0"
      (keydown)="onKey($event)"
      (pointerdown)="onPointerDown($event)"
      (pointerup)="onPointerUp($event)"
      (pointercancel)="startX = null"
    >
      @if (current(); as image) {
        <img
          [src]="srcOf(image)"
          [alt]="altOf(image)"
          class="size-full object-cover"
          decoding="async"
          [attr.fetchpriority]="index() === 0 ? 'high' : null"
        />
      }

      @if (images().length > 1) {
        <div class="absolute bottom-3 right-3 flex items-center gap-2">
          <button
            type="button"
            class="flex size-11 items-center justify-center rounded-md border border-border bg-card text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            aria-label="Foto anterior"
            (click)="previous()"
          >
            <svg lucideChevronLeft class="size-5" aria-hidden="true"></svg>
          </button>
          <span
            class="rounded-md border border-border bg-card px-2 py-1 text-xs font-medium tabular-nums text-foreground"
            aria-hidden="true"
          >
            {{ index() + 1 }} / {{ images().length }}
          </span>
          <button
            type="button"
            class="flex size-11 items-center justify-center rounded-md border border-border bg-card text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            aria-label="Foto siguiente"
            (click)="next()"
          >
            <svg lucideChevronRight class="size-5" aria-hidden="true"></svg>
          </button>
        </div>
      }

      <p class="sr-only" role="status" aria-live="polite">{{ announcement() }}</p>
    </div>
  `,
})
export class ClinicGallery {
  readonly images = input<ClinicGalleryImage[]>([]);
  readonly clinicName = input('la clínica');

  protected readonly index = signal(0);
  /** Where the finger or the pointer went down, to tell a swipe from a click. */
  protected startX: number | null = null;

  protected readonly current = computed(() => {
    const images = this.images();
    return images[this.index()] ?? images[0] ?? null;
  });

  protected readonly announcement = computed(() =>
    this.images().length > 1
      ? `Foto ${this.index() + 1} de ${this.images().length}.`
      : '',
  );

  protected srcOf(image: ClinicGalleryImage): string {
    return galleryImageUrl(image.url);
  }

  /** The description the auxiliary wrote, or a neutral one when she left it empty. */
  protected altOf(image: ClinicGalleryImage): string {
    const alt = image.alt?.trim();
    return alt && alt.length > 0 ? alt : `Instalaciones de ${this.clinicName()}`;
  }

  protected next(): void {
    const count = this.images().length;
    if (count < 2) return;
    this.index.update((index) => (index + 1) % count);
  }

  protected previous(): void {
    const count = this.images().length;
    if (count < 2) return;
    this.index.update((index) => (index - 1 + count) % count);
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.next();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.previous();
    }
  }

  protected onPointerDown(event: PointerEvent): void {
    if ((event.target as HTMLElement).closest('button')) return;
    this.startX = event.clientX;
  }

  protected onPointerUp(event: PointerEvent): void {
    const start = this.startX;
    this.startX = null;
    if (start === null || (event.target as HTMLElement).closest('button')) return;
    const distance = event.clientX - start;
    if (Math.abs(distance) < 40) return;
    if (distance < 0) this.next();
    else this.previous();
  }
}
