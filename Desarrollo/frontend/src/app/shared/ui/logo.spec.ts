import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ClinicConfig } from '../../core/clinic/clinic-config.service';
import { provideFakeClinicConfig, VILLADENT } from '../testing/clinic-config.fixture';
import { text } from '../testing/dom';
import { Logo } from './logo';

/** The Villadent clinic with its logo uploaded, as a clinic with a full brand looks. */
const BRANDED: ClinicConfig = {
  ...VILLADENT,
  branding: {
    ...VILLADENT.branding,
    logoUrl: 'https://res.cloudinary.com/agendapro/villadent.png',
  },
};

describe('Logo', () => {
  /** `null` is a host whose clinic never answered: the neutral brand of the app must hold. */
  function render(
    clinic: ClinicConfig | null = null,
    compact = false,
    neutral = false,
  ): HTMLElement {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideFakeClinicConfig(clinic)],
    });
    const fixture = TestBed.createComponent(Logo);
    fixture.componentRef.setInput('href', '/panel');
    fixture.componentRef.setInput('compact', compact);
    fixture.componentRef.setInput('neutral', neutral);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows focus with a full-opacity 2px ring', () => {
    const link = render().querySelector('a') as HTMLAnchorElement;
    expect(link.className).toContain('focus-visible:ring-2');
    expect(link.className).toContain('focus-visible:ring-ring');
    expect(link.className).not.toContain('ring-3');
  });

  it('keeps the accessible name, the href and the product name', () => {
    const el = render();
    const link = el.querySelector('a') as HTMLAnchorElement;
    // No clinic loaded: the link names the product only, never a clinic of another host.
    expect(link.getAttribute('aria-label')).toBe('AgendaPro, ir al inicio');
    // The accessible name must contain the visible product name (axe label-content-name-mismatch).
    expect(link.getAttribute('aria-label')).toContain('AgendaPro');
    expect(link.getAttribute('href')).toBe('/panel');
    expect(text(el)).toContain('AgendaPro');
  });

  it('names the link after the clinic it serves, keeping the product name', () => {
    const link = render(BRANDED).querySelector('a') as HTMLAnchorElement;
    expect(link.getAttribute('aria-label')).toBe('Villadent AgendaPro, ir al inicio');
    expect(link.getAttribute('aria-label')).toContain('AgendaPro');
  });

  it('keeps the product brand on a host that resolves a clinic', () => {
    const el = render(BRANDED, false, true);
    const img = el.querySelector('a img') as HTMLImageElement;
    const link = el.querySelector('a') as HTMLAnchorElement;

    expect(img.getAttribute('src')).toBe('brand/agendapro-logo.svg');
    expect(link.getAttribute('aria-label')).toBe('AgendaPro, ir al inicio');
  });

  it('hides the product name on phones so the header controls fit', () => {
    const name = Array.from(render().querySelectorAll('a span')).find(
      (span) => text(span) === 'AgendaPro',
    ) as HTMLElement;
    expect(name.className).toContain('hidden');
    expect(name.className).toContain('sm:block');
  });

  it('shows the packaged logo as a decorative image named by the link', () => {
    const images = Array.from(render().querySelectorAll('a img'));
    // The link's aria-label already names it; an alt text would be read twice.
    expect(images.map((img) => img.getAttribute('alt'))).toEqual(['']);
    // The packaged mark is ours, so its box is known: 40x40.
    expect(images.map((img) => img.getAttribute('width'))).toEqual(['40']);
    expect(images.map((img) => img.getAttribute('height'))).toEqual(['40']);
    expect(images[0].getAttribute('src')).toBe('brand/agendapro-logo.svg');
  });

  it('uses the packaged app icon in the compact mode', () => {
    const img = render(null, true).querySelector('a img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('brand/agendapro-icon-192.png');
    expect(img.getAttribute('alt')).toBe('');
    expect(img.className).toContain('size-10');
  });

  it('renders the logo the clinic uploaded instead of the packaged one', () => {
    const img = render(BRANDED).querySelector('a img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('https://res.cloudinary.com/agendapro/villadent.png');
    // A Cloudinary upload has no known box, so the image keeps its own.
    expect(img.getAttribute('width')).toBeNull();
    expect(img.getAttribute('height')).toBeNull();
  });

  it('keeps no clinic asset in the component as the app default', () => {
    const source = readFileSync(join(resolve(process.cwd()), 'src/app/shared/ui/logo.ts'), 'utf8');
    expect(source).not.toMatch(/villadent/i);
  });
});
