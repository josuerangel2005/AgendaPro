import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  signal,
} from '@angular/core';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import type { ClinicGalleryImage } from '../../../core/clinic/clinic-config.service';

/** Time each photo stays on screen before the carousel moves on its own. */
export const GALLERY_AUTOPLAY_MS = 4000;

/** Cloudinary delivers the size and format that fit; any other URL is left untouched. */
export function galleryImageUrl(url: string, width = 1600): string {
  const marker = '/upload/';
  if (!url.includes('res.cloudinary.com') || !url.includes(marker)) return url;
  if (/\/upload\/[^/]*(f_auto|q_auto|w_\d+)/.test(url)) return url;
  return url.replace(marker, `${marker}f_auto,q_auto,w_${width}/`);
}

/** A visitor who asked the system for less motion never gets an automatic carousel. */
function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * S1/S10/S13/S14: photos of the clinic. The carousel advances every four seconds and slides
 * horizontally towards the side of the change, so the visitor sees one photo give way to the
 * next; a visitor with reduced motion gets no automatic change and no sliding.
 */
@Component({
  selector: 'app-clinic-gallery',
  imports: [LucideChevronLeft, LucideChevronRight],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block size-full' },
  template: `
    <div
      class="group relative size-full touch-pan-y overflow-hidden rounded-xl border border-border bg-muted"
      role="group"
      aria-roledescription="carrusel"
      [attr.aria-label]="'Fotos de ' + clinicName()"
      tabindex="0"
      (keydown)="onKey($event)"
      (pointerdown)="onPointerDown($event)"
      (pointerup)="onPointerUp($event)"
      (pointercancel)="startX = null"
    >
      <!-- S14: one track with every photo in a row; moving the track shows the previous one
           leaving towards the side the carousel is heading. Reduced motion turns the slide off. -->
      <div
        data-gallery-track
        class="flex h-full w-full transition-transform duration-1000 ease-out motion-reduce:transition-none"
        [style.transform]="'translateX(-' + index() * 100 + '%)'"
      >
        @for (image of images(); track image.id; let i = $index) {
          <img
            [src]="srcOf(image)"
            [alt]="altOf(image)"
            class="h-full w-full shrink-0 object-cover"
            decoding="async"
            [attr.fetchpriority]="i === 0 ? 'high' : null"
            [attr.aria-hidden]="i === index() ? null : 'true'"
          />
        }
      </div>

      @if (images().length > 1) {
        <!-- S10/S11: one circular arrow on each side, vertically centred and in the clinic's
             primary colour, about 30% smaller than the first version. The button keeps a 44px
             touch target; only the painted circle shrinks. -->
        <!-- S15: the arrows live only where there is a cursor: hidden while it is away, shown
             when it enters the carousel (or when the keyboard reaches them), and gone on a
             phone, where the swipe does the job. -->
        <button
          type="button"
          class="absolute left-3 top-1/2 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full opacity-0 outline-none transition-opacity duration-200 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card motion-reduce:transition-none lg:flex"
          aria-label="Foto anterior"
          (click)="previous()"
        >
          <span
            class="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-colors group-hover:bg-primary/90 sm:size-9"
          >
            <svg lucideChevronLeft class="size-4" aria-hidden="true"></svg>
          </span>
        </button>
        <button
          type="button"
          class="absolute right-3 top-1/2 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full opacity-0 outline-none transition-opacity duration-200 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card motion-reduce:transition-none lg:flex"
          aria-label="Foto siguiente"
          (click)="next()"
        >
          <span
            class="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-colors group-hover:bg-primary/90 sm:size-9"
          >
            <svg lucideChevronRight class="size-4" aria-hidden="true"></svg>
          </span>
        </button>
      }

      @if (reducedMotion && images().length > 1) {
        <p class="sr-only" role="status" aria-live="polite">{{ announcement() }}</p>
      }
    </div>
  `,
})
export class ClinicGallery {
  readonly images = input<ClinicGalleryImage[]>([]);
  readonly clinicName = input('la clínica');

  protected readonly index = signal(0);
  /** Where the finger or the pointer went down, to tell a swipe from a click. */
  protected startX: number | null = null;
  /** S14: a visitor who asked for less motion gets no automatic advance and no animation. */
  protected readonly reducedMotion = prefersReducedMotion();

  constructor() {
    effect((onCleanup) => {
      // Restart the timer whenever the photo set changes, and clear it when the component
      // leaves the page: one interval per render at most.
      if (this.reducedMotion || this.images().length < 2) return;
      const timer = setInterval(() => this.next(), GALLERY_AUTOPLAY_MS);
      onCleanup(() => clearInterval(timer));
    });
  }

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
