import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  effect,
  inject,
  input,
  OnDestroy,
  signal,
} from '@angular/core';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import type { ClinicGalleryImage } from '../../../core/clinic/clinic-config.service';

/** Time each photo stays on screen before the carousel moves on its own. */
export const GALLERY_AUTOPLAY_MS = 4000;
/** Time the row takes to slide from one photo to the next; the snap waits for it. */
export const GALLERY_SLIDE_MS = 1000;
/** Frames the browser needs to paint the swapped copy before the transition comes back. */
export const GALLERY_SNAP_SETTLE_MS = 50;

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
 * S1/S10/S14/S16: photos of the clinic. The row keeps moving in the same direction when it
 * reaches either end: a clone of the first photo waits after the last (and one of the last
 * before the first), so the last step always slides forward and the jump back is invisible.
 * A visitor with reduced motion gets no automatic change and no sliding.
 */
@Component({
  selector: 'app-clinic-gallery',
  imports: [LucideChevronLeft, LucideChevronRight],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block size-full' },
  template: `
    <div
      class="group relative size-full touch-pan-y overflow-hidden bg-muted"
      role="group"
      aria-roledescription="carrusel"
      [attr.aria-label]="'Fotos de ' + clinicName()"
      tabindex="0"
      (keydown)="onKey($event)"
      (pointerdown)="onPointerDown($event)"
      (pointerup)="onPointerUp($event)"
      (pointercancel)="startX = null"
    >
      <!-- S16: the row carries a copy of the last photo before the first and a copy of the
           first after the last. Next always moves right, and the copy is swapped for the real
           photo with the transition off, so the eye never sees a jump back. -->
      <div
        data-gallery-track
        class="flex h-full w-full transition-transform duration-1000 ease-out motion-reduce:transition-none"
        [style.transform]="transform()"
        [style.transition]="transitioning() ? null : 'none'"
      >
        @for (image of slides(); track $index; let i = $index) {
          <img
            [src]="srcOf(image)"
            [alt]="altOf(image)"
            class="h-full w-full shrink-0 object-cover"
            decoding="async"
            [attr.fetchpriority]="i === 1 ? 'high' : null"
            [attr.aria-hidden]="i === activePosition() ? null : 'true'"
          />
        }
      </div>

      @if (images().length > 1) {
        <!-- S14: the arrows live only where there is a cursor: hidden while it is away, shown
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
export class ClinicGallery implements OnDestroy {
  readonly images = input<ClinicGalleryImage[]>([]);
  readonly clinicName = input('la clínica');

  /** Position in `slides()`: 0 is the copy of the last photo, 1..n the real ones. */
  protected readonly position = signal(1);
  /** While false the track jumps without sliding, which is how the clone swap stays unseen. */
  protected readonly transitioning = signal(true);
  /** Where the finger or the pointer went down, to tell a swipe from a click. */
  protected startX: number | null = null;
  /** S16: reduced motion turns the automatic advance and the slide off. */
  protected readonly reducedMotion = prefersReducedMotion();

  private readonly cdr = inject(ChangeDetectorRef);
  private snapTimer: ReturnType<typeof setTimeout> | null = null;
  private reenableTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect((onCleanup) => {
      // One interval per render at most; it restarts when the photo set changes.
      if (this.reducedMotion || this.images().length < 2) return;
      const timer = setInterval(() => this.next(), GALLERY_AUTOPLAY_MS);
      onCleanup(() => clearInterval(timer));
    });
  }

  ngOnDestroy(): void {
    this.clearSnap();
    if (this.reenableTimer !== null) clearTimeout(this.reenableTimer);
  }

  /** The row: last copy, the real photos, first copy. A single photo needs no copies. */
  protected readonly slides = computed<ClinicGalleryImage[]>(() => {
    const images = this.images();
    if (images.length < 2) return images;
    return [images[images.length - 1], ...images, images[0]];
  });

  /** Position inside the real photos; a single photo ignores the clones and stays at 0. */
  protected readonly activePosition = computed(() =>
    this.images().length < 2 ? 0 : this.position(),
  );

  protected readonly transform = computed(
    () => 'translateX(-' + this.activePosition() * 100 + '%)',
  );

  protected readonly announcement = computed(() => {
    const count = this.images().length;
    if (count < 2) return '';
    const number = this.position() === 0 ? count : Math.min(this.position(), count);
    return `Foto ${number} de ${count}.`;
  });

  protected srcOf(image: ClinicGalleryImage): string {
    return galleryImageUrl(image.url);
  }

  /** The description the auxiliary wrote, or a neutral one when she left it empty. */
  protected altOf(image: ClinicGalleryImage): string {
    const alt = image.alt?.trim();
    return alt && alt.length > 0 ? alt : `Instalaciones de ${this.clinicName()}`;
  }

  protected next(): void {
    this.move(1);
  }

  protected previous(): void {
    this.move(-1);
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

  private move(delta: number): void {
    const count = this.images().length;
    if (count < 2) return;
    if (this.reducedMotion) {
      // No sliding: the real photo changes in place, with no copy and no snap in between.
      const current = this.activePosition();
      this.position.set(((current - 1 + delta + count) % count) + 1);
      return;
    }
    const target = this.position() + delta;
    // The copies are the ends of the row. A click past the copy waits for the pending snap
    // instead of cancelling it: cancelling it here was what left the carousel stuck there.
    if (target < 0 || target > count + 1) return;
    this.clearSnap();
    this.position.set(target);
    if (target === 0 || target === count + 1) this.scheduleSnap(count);
  }

  /** After the slide ends, swap the copy for the real photo without showing the jump. */
  private scheduleSnap(count: number): void {
    this.snapTimer = setTimeout(() => {
      this.snapTimer = null;
      if (this.images().length !== count) return;
      const position = this.position();
      if (position === count + 1) this.jumpTo(1);
      else if (position === 0) this.jumpTo(count);
    }, GALLERY_SLIDE_MS);
  }

  private jumpTo(position: number): void {
    this.transitioning.set(false);
    this.position.set(position);
    // Paint the swapped copy now, while the transition is off. Re-enabling it in the same
    // frame let the browser animate the jump backwards, which is the abrupt return the
    // manual moves showed; a short settle window keeps the two states on different frames.
    this.cdr.detectChanges();
    if (this.reenableTimer !== null) clearTimeout(this.reenableTimer);
    this.reenableTimer = setTimeout(() => {
      this.reenableTimer = null;
      this.transitioning.set(true);
    }, GALLERY_SNAP_SETTLE_MS);
  }

  private clearSnap(): void {
    if (this.snapTimer !== null) {
      clearTimeout(this.snapTimer);
      this.snapTimer = null;
    }
  }
}
