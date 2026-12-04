import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ClinicGallery, galleryImageUrl } from './clinic-gallery';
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

  it('S1: shows one photo at a time with its description', () => {
    create(PHOTOS);
    const image = el.querySelector('img');
    expect(image?.getAttribute('src')).toContain('f_auto,q_auto,w_1600');
    expect(image?.getAttribute('alt')).toBe('Fachada');
    expect(el.textContent).toContain('1 / 2');
  });

  it('S10/S11: paints one small circular arrow on each side, centred and in the clinic colour', () => {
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
      // The button keeps a 44px touch target; the painted circle is the smaller inner span.
      expect(button.className).toContain('size-11');
      const circle = button.querySelector('span') as HTMLSpanElement;
      expect(circle.className).toContain('size-8');
      expect(circle.className).toContain('rounded-full');
      expect(circle.className).toContain('bg-primary');
      expect(circle.className).toContain('text-primary-foreground');
    }
  });

  it('S1: next and previous move through the photos and wrap around', () => {
    create(PHOTOS);
    const next = el.querySelector('button[aria-label="Foto siguiente"]') as HTMLButtonElement;
    const previous = el.querySelector('button[aria-label="Foto anterior"]') as HTMLButtonElement;

    next.click();
    fixture.detectChanges();
    expect(el.querySelector('img')?.getAttribute('alt')).toBe('Sala');

    next.click();
    fixture.detectChanges();
    expect(el.querySelector('img')?.getAttribute('alt')).toBe('Fachada');

    previous.click();
    fixture.detectChanges();
    expect(el.querySelector('img')?.getAttribute('alt')).toBe('Sala');
  });

  it('S2: the arrow keys move the carousel', () => {
    create(PHOTOS);
    const frame = el.querySelector('[aria-roledescription="carrusel"]') as HTMLElement;
    frame.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    fixture.detectChanges();
    expect(el.querySelector('img')?.getAttribute('alt')).toBe('Sala');
    frame.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    fixture.detectChanges();
    expect(el.querySelector('img')?.getAttribute('alt')).toBe('Fachada');
  });

  it('S1: a single photo needs no controls', () => {
    create([PHOTOS[0]]);
    expect(el.querySelector('button')).toBeNull();
    expect(el.querySelector('img')).not.toBeNull();
  });

  it('S1: uses a neutral description when the auxiliary wrote none', () => {
    create([{ ...PHOTOS[0], alt: null }]);
    expect(el.querySelector('img')?.getAttribute('alt')).toBe('Instalaciones de Villadent');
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
