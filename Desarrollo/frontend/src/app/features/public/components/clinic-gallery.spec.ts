import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ClinicGallery,
  GALLERY_AUTOPLAY_MS,
  GALLERY_SLIDE_MS,
  GALLERY_SNAP_SETTLE_MS,
  galleryImageUrl,
} from './clinic-gallery';
import type { ClinicGalleryImage } from '../../../core/clinic/clinic-config.service';

const PHOTOS: ClinicGalleryImage[] = [
  { id: 1, url: 'https://res.cloudinary.com/demo/image/upload/fachada.png', alt: 'Fachada', position: 0 },
  { id: 2, url: 'https://res.cloudinary.com/demo/image/upload/sala.png', alt: 'Sala', position: 1 },
];

describe('ClinicGallery', () => {
  let fixture: ComponentFixture<ClinicGallery>;
  let el: HTMLElement;

  function create(images: ClinicGalleryImage[], clinicName = 'Villadent'): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(ClinicGallery);
    fixture.componentRef.setInput('images', images);
    fixture.componentRef.setInput('clinicName', clinicName);
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  }

  /** The row that moves sideways; its transform is the visible state of the carousel. */
  function track(): HTMLElement {
    return el.querySelector('[data-gallery-track]') as HTMLElement;
  }

  /** The photo the visitor is looking at: the only one not hidden from assistive tech. */
  function visibleAlt(): string | null {
    const images = Array.from(el.querySelectorAll('img'));
    return (
      images
        .find((image) => image.getAttribute('aria-hidden') !== 'true')
        ?.getAttribute('alt') ?? null
    );
  }

  it('S1: shows one photo at a time with its description', () => {
    create(PHOTOS);
    expect(visibleAlt()).toBe('Fachada');
    expect(track().style.transform).toBe('translateX(-100%)');
    // S13: the counter of photos left the carousel.
    expect(el.textContent).not.toMatch(/\d\s*\/\s*\d/);
  });

  it('S10/S15: paints one small circular arrow on each side, hidden until the cursor is over', () => {
    create(PHOTOS);
    const previous = el.querySelector('button[aria-label="Foto anterior"]') as HTMLButtonElement;
    const next = el.querySelector('button[aria-label="Foto siguiente"]') as HTMLButtonElement;

    for (const [button, side] of [
      [previous, 'left-3'],
      [next, 'right-3'],
    ] as const) {
      expect(button.className).toContain('absolute');
      expect(button.className).toContain(side);
      expect(button.className).toContain('top-1/2');
      expect(button.className).toContain('-translate-y-1/2');
      // S15: only with a pointer: hidden on a phone, and transparent until the carousel is
      // hovered or the keyboard reaches the control.
      expect(button.className).toContain('hidden');
      expect(button.className).toContain('lg:flex');
      expect(button.className).toContain('opacity-0');
      expect(button.className).toContain('group-hover:opacity-100');
      expect(button.className).toContain('focus-visible:opacity-100');
      expect(button.className).toContain('focus-visible:ring-2');
      // The button keeps a 44px touch target; the painted circle is the smaller inner span.
      expect(button.className).toContain('size-11');
      const circle = button.querySelector('span') as HTMLSpanElement;
      expect(circle.className).toContain('size-8');
      expect(circle.className).toContain('rounded-full');
      expect(circle.className).toContain('bg-primary');
      expect(circle.className).toContain('text-primary-foreground');
    }

    // The frame is the hover target that reveals them.
    const frame = el.querySelector('[aria-roledescription="carrusel"]') as HTMLElement;
    expect(frame.className).toContain('group');
  });

  it('S1/S16: keeps moving forward at the last photo and swaps the copy without a jump', () => {
    vi.useFakeTimers();
    try {
      create(PHOTOS);
      const next = el.querySelector('button[aria-label="Foto siguiente"]') as HTMLButtonElement;
      const previous = el.querySelector('button[aria-label="Foto anterior"]') as HTMLButtonElement;

      next.click();
      fixture.detectChanges();
      expect(visibleAlt()).toBe('Sala');
      expect(track().style.transform).toContain('-200%');

      next.click();
      fixture.detectChanges();
      // The copy of the first photo enters from the right: the row never moves backwards.
      expect(visibleAlt()).toBe('Fachada');
      expect(track().style.transform).toContain('-300%');

      vi.advanceTimersByTime(GALLERY_SLIDE_MS);
      fixture.detectChanges();
      // The copy is swapped for the real first photo with the transition off.
      expect(visibleAlt()).toBe('Fachada');
      expect(track().style.transform).toContain('-100%');
      expect(track().style.transition).toBe('none');

      vi.advanceTimersByTime(GALLERY_SNAP_SETTLE_MS);
      fixture.detectChanges();
      expect(track().style.transition).toBe('');

      previous.click();
      fixture.detectChanges();
      // Going back is symmetric: the copy of the last photo enters from the left.
      expect(visibleAlt()).toBe('Sala');
      expect(track().style.transform).toContain('-0%');

      vi.advanceTimersByTime(GALLERY_SLIDE_MS);
      fixture.detectChanges();
      expect(visibleAlt()).toBe('Sala');
      expect(track().style.transform).toContain('-200%');
    } finally {
      vi.useRealTimers();
    }
  });

  it('S18: never gets stuck when the visitor clicks past the copy', () => {
    vi.useFakeTimers();
    try {
      create(PHOTOS);
      const next = el.querySelector('button[aria-label="Foto siguiente"]') as HTMLButtonElement;

      next.click(); // first real photo → second real photo
      next.click(); // second real photo → copy of the first, and the snap is scheduled
      next.click(); // past the copy: it must wait for the snap, never cancel it
      next.click();

      vi.advanceTimersByTime(GALLERY_SLIDE_MS);
      fixture.detectChanges();
      expect(visibleAlt()).toBe('Fachada');
      expect(track().style.transform).toContain('-100%');

      vi.advanceTimersByTime(GALLERY_SNAP_SETTLE_MS);
      fixture.detectChanges();
      next.click();
      fixture.detectChanges();
      // The same direction keeps working after the invisible jump.
      expect(visibleAlt()).toBe('Sala');
      expect(track().style.transform).toContain('-200%');
    } finally {
      vi.useRealTimers();
    }
  });

  it('S2: the arrow keys move the carousel', () => {
    create(PHOTOS);
    const frame = el.querySelector('[aria-roledescription="carrusel"]') as HTMLElement;
    frame.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    fixture.detectChanges();
    expect(visibleAlt()).toBe('Sala');
    frame.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    fixture.detectChanges();
    expect(visibleAlt()).toBe('Fachada');
  });

  it('S1: a single photo needs no controls', () => {
    create([PHOTOS[0]]);
    expect(el.querySelector('button')).toBeNull();
    expect(el.querySelector('img')).not.toBeNull();
    expect(track().style.transform).toContain('-0%');
  });

  it('S14: advances every six seconds and the photos slide to give way to the new one', () => {
    vi.useFakeTimers();
    try {
      create(PHOTOS);
      expect(track().className).toContain('transition-transform');
      expect(track().className).toContain('duration-700');
      expect(track().className).toContain('motion-reduce:transition-none');
      expect(visibleAlt()).toBe('Fachada');

      vi.advanceTimersByTime(GALLERY_AUTOPLAY_MS - 1);
      fixture.detectChanges();
      expect(visibleAlt()).toBe('Fachada');

      vi.advanceTimersByTime(1);
      fixture.detectChanges();
      expect(visibleAlt()).toBe('Sala');
      expect(track().style.transform).toContain('-200%');
    } finally {
      vi.useRealTimers();
    }
  });

  it('S19: stopping the carousel keeps the photo until the visitor resumes it', () => {
    vi.useFakeTimers();
    try {
      create(PHOTOS);
      (el.querySelector('button[aria-label="Pausar el carrusel"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(el.querySelector('button[aria-label="Reanudar el carrusel"]')).not.toBeNull();

      vi.advanceTimersByTime(GALLERY_AUTOPLAY_MS * 3);
      fixture.detectChanges();
      expect(visibleAlt()).toBe('Fachada');

      (el.querySelector('button[aria-label="Reanudar el carrusel"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(el.querySelector('button[aria-label="Pausar el carrusel"]')).not.toBeNull();

      vi.advanceTimersByTime(GALLERY_AUTOPLAY_MS);
      fixture.detectChanges();
      expect(visibleAlt()).toBe('Sala');
    } finally {
      vi.useRealTimers();
    }
  });

  it('S20: hovering or focusing the carousel holds the photo', () => {
    vi.useFakeTimers();
    try {
      create(PHOTOS);
      const frame = el.querySelector('[aria-roledescription="carrusel"]') as HTMLElement;

      frame.dispatchEvent(new Event('pointerenter'));
      fixture.detectChanges();
      vi.advanceTimersByTime(GALLERY_AUTOPLAY_MS * 2);
      fixture.detectChanges();
      expect(visibleAlt()).toBe('Fachada');

      frame.dispatchEvent(new Event('pointerleave'));
      fixture.detectChanges();
      vi.advanceTimersByTime(GALLERY_AUTOPLAY_MS);
      fixture.detectChanges();
      expect(visibleAlt()).toBe('Sala');

      frame.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      fixture.detectChanges();
      vi.advanceTimersByTime(GALLERY_AUTOPLAY_MS * 2);
      fixture.detectChanges();
      expect(visibleAlt()).toBe('Sala');
    } finally {
      vi.useRealTimers();
    }
  });

  it('S21: announces the position only while the carousel is not moving on its own', () => {
    create(PHOTOS);
    const status = el.querySelector('[role="status"]') as HTMLElement;
    expect(status.textContent?.trim()).toBe('Foto 1 de 2.');
    expect(status.getAttribute('aria-live')).toBe('off');

    (el.querySelector('button[aria-label="Pausar el carrusel"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(status.getAttribute('aria-live')).toBe('polite');
  });

  it('S22: marks the position with dots and adds no tab stops', () => {
    create(PHOTOS);
    const dots = el.querySelector('div[aria-hidden="true"]') as HTMLElement;
    expect((dots.firstElementChild as HTMLElement).children).toHaveLength(2);
    expect(dots.querySelector('button')).toBeNull();
    expect(el.textContent).not.toMatch(/\d\s*\/\s*\d/);
  });

  it('S23: reduced motion has no automatic advance and no pause control to offer', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    try {
      create(PHOTOS);
      expect(el.querySelector('button[aria-label="Pausar el carrusel"]')).toBeNull();
      expect(el.querySelector('[role="status"]')?.getAttribute('aria-live')).toBe('polite');

      vi.advanceTimersByTime(GALLERY_AUTOPLAY_MS * 3);
      fixture.detectChanges();
      expect(visibleAlt()).toBe('Fachada');
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('S1: uses a neutral description when the auxiliary wrote none', () => {
    create([{ ...PHOTOS[0], alt: null }]);
    expect(visibleAlt()).toBe('Instalaciones de Villadent');
  });

  it('leaves a URL that is not from Cloudinary untouched', () => {
    expect(galleryImageUrl('https://example.test/foto.png')).toBe('https://example.test/foto.png');
    expect(galleryImageUrl(PHOTOS[0].url)).toContain('/upload/f_auto,q_auto,w_1600/');
    // A URL that already carries a transformation is never transformed twice.
    expect(galleryImageUrl('https://res.cloudinary.com/demo/image/upload/w_800/foto.png')).toBe(
      'https://res.cloudinary.com/demo/image/upload/w_800/foto.png',
    );
  });
});
