import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ClinicConfig } from '../../core/clinic/clinic-config.service';
import { DEFAULT_SITE } from '../../core/clinic/site-content';
import { provideFakeClinicConfig, VILLADENT } from '../testing/clinic-config.fixture';
import { settle, text } from '../testing/dom';
import { PublicFooter, PublicHeader } from './public-header';

/** Another clinic of the platform: same frontend, its own identity. */
const DENTAL_B: ClinicConfig = {
  ...VILLADENT,
  slug: 'dental-b',
  name: 'Clínica Dental B',
  shortName: 'Dental B',
  address: 'Calle 5 #1-2, Cúcuta, Norte de Santander, Colombia',
  // A landline of its own, so its phone is not the WhatsApp number.
  phone: '+57 607 5550000',
  whatsapp: '+57 300 1112233',
  // Its own opening hours: Monday to Saturday, one continuous morning.
  schedule: [1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    shifts: [{ name: 'Mañana', start: '07:00', end: '13:00' }],
  })),
};

describe('PublicHeader', () => {
  function render(clinic: ClinicConfig | null = VILLADENT): {
    header: HTMLElement;
    fixture: ComponentFixture<PublicHeader>;
  } {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideFakeClinicConfig(clinic)],
    });
    const fixture = TestBed.createComponent(PublicHeader);
    fixture.detectChanges();
    return { header: fixture.nativeElement as HTMLElement, fixture };
  }

  it('sticks to the top of the page over a blurred band', () => {
    const { header } = render();
    for (const token of [
      'sticky',
      'top-0',
      'z-40',
      'border-b',
      'border-border',
      'bg-background/90',
      'backdrop-blur',
    ]) {
      expect(header.className).toContain(token);
    }
  });

  it('prints the loaded clinic name, its tagline and its mark', () => {
    const { header } = render();
    expect(text(header)).toContain('Villadent');
    expect(text(header)).toContain('Odontología familiar en Villa del Rosario.');
    expect(header.querySelector('img')?.getAttribute('src')).toBe(VILLADENT.branding.logoUrl);
  });

  it('links every landing section and the booking call to action', () => {
    const { header } = render();
    const nav = header.querySelector('nav[aria-label="Principal"]') as HTMLElement;
    const links = Array.from(nav.querySelectorAll('a')).map((link) => ({
      href: link.getAttribute('href'),
      label: text(link),
    }));
    expect(links).toEqual([
      { href: '/#servicios', label: 'Servicios' },
      { href: '/#equipo', label: 'Equipo' },
      { href: '/#horarios', label: 'Horarios' },
      { href: '/#horarios', label: 'Ubicación' },
      { href: '/#contacto', label: 'Contacto' },
    ]);

    const booking = header.querySelector('a[href="/#agendar"]') as HTMLAnchorElement;
    expect(text(booking)).toBe('Agendar cita');
  });

  it('CP-RF20-05: renders the navigation and call to action of the saved document', () => {
    const site = structuredClone(DEFAULT_SITE);
    site.header.navItems = [
      { label: 'Precios', target: { kind: 'block', blockId: 'b-services' } },
      { label: 'Reservar', target: { kind: 'block', blockId: 'b-booking' } },
    ];
    site.header.ctaLabel = 'Reserva ahora';
    site.header.ctaTarget = { kind: 'block', blockId: 'b-booking' };
    const { header } = render({ ...VILLADENT, site });

    const nav = header.querySelector('nav[aria-label="Principal"]') as HTMLElement;
    const links = Array.from(nav.querySelectorAll('a')).map((link) => ({
      href: link.getAttribute('href'),
      label: text(link),
    }));
    expect(links).toEqual([
      { href: '/#servicios', label: 'Precios' },
      { href: '/#agendar', label: 'Reservar' },
    ]);
    const cta = header.querySelector('div.shrink-0 a[href="/#agendar"]') as HTMLAnchorElement;
    expect(text(cta)).toBe('Reserva ahora');
  });

  it('CP-RF20-05: does not offer a navigation entry whose block is hidden or missing', () => {
    const site = structuredClone(DEFAULT_SITE);
    site.header.navItems = [
      { label: 'Servicios', target: { kind: 'block', blockId: 'b-services' } },
      { label: 'Fantasma', target: { kind: 'block', blockId: 'b-missing' } },
    ];
    const services = site.blocks.find((block) => block.id === 'b-services');
    if (services) services.hidden = true;
    const { header } = render({ ...VILLADENT, site });

    const nav = header.querySelector('nav[aria-label="Principal"]') as HTMLElement;
    expect(nav.querySelectorAll('a')).toHaveLength(0);
    expect(text(header)).not.toContain('Fantasma');
  });

  it('offers the staff login with a lock icon', () => {
    const { header } = render();
    const staff = header.querySelector('a[href="/ingreso"]') as HTMLAnchorElement;
    expect(staff).not.toBeNull();
    expect(text(staff)).toContain('Personal');
    expect(staff.querySelector('svg')).not.toBeNull();
  });

  it('opens a mobile menu with aria-expanded and aria-controls, and closes it on a link', async () => {
    const { header, fixture } = render();
    const button = header.querySelector(
      'button[aria-controls="public-mobile-nav"]',
    ) as HTMLButtonElement;
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(header.querySelector('#public-mobile-nav')).toBeNull();

    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const panel = header.querySelector('#public-mobile-nav') as HTMLElement;
    expect(panel).not.toBeNull();
    expect(text(panel)).toContain('Ingreso del personal');

    // The section is on this page in the app; the test supplies it so the link leaves no
    // jsdom navigation attempt behind.
    document.body.insertAdjacentHTML('beforeend', '<div id="servicios"></div>');
    const section = panel.querySelector('a[href="/#servicios"]') as HTMLAnchorElement;
    section.click();
    fixture.detectChanges();
    expect(header.querySelector('#public-mobile-nav')).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    document.getElementById('servicios')?.remove();
  });

  it('moves focus into the panel when it opens and back to the button on Escape', async () => {
    const { header, fixture } = render();
    const button = header.querySelector(
      'button[aria-controls="public-mobile-nav"]',
    ) as HTMLButtonElement;

    button.click();
    fixture.detectChanges();
    await settle();
    const panel = header.querySelector('#public-mobile-nav') as HTMLElement;
    expect(document.activeElement).toBe(panel.querySelector('a'));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    await settle();
    expect(header.querySelector('#public-mobile-nav')).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });
});

describe('PublicFooter', () => {
  function render(clinic: ClinicConfig | null = VILLADENT): HTMLElement {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideFakeClinicConfig(clinic)],
    });
    const fixture = TestBed.createComponent(PublicFooter);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** Lines of the contact group: the first list of the footer, before the opening hours. */
  function contactLines(footer: HTMLElement): string[] {
    const contact = footer.querySelector('ul') as HTMLElement;
    return Array.from(contact.querySelectorAll('li')).map((line) => text(line));
  }

  /** How many times `value` appears in the whole footer. */
  function occurrences(footer: HTMLElement, value: string): number {
    return text(footer).split(value).length - 1;
  }

  // E6/#8: the footer presented the clinic as text only, while the header already
  // painted its mark. The clinic mark is the one it uploaded, never a hardcoded
  // brand: the packaged mark only fills the gap a clinic with no logo leaves.
  it('#8: paints the clinic logo in the public footer', () => {
    const logo = render().querySelector('img') as HTMLImageElement;
    expect(logo.getAttribute('src')).toBe('https://res.cloudinary.com/agendapro/villadent.png');
    // Decorative: the clinic name is printed right below, so it is not read twice.
    expect(logo.getAttribute('alt')).toBe('');
  });

  it('#8: paints the neutral mark when the clinic uploaded no logo', () => {
    const footer = render({ ...VILLADENT, branding: { ...VILLADENT.branding, logoUrl: null } });
    expect(footer.querySelector('img')?.getAttribute('src')).toBe('brand/agendapro-logo.svg');
  });

  // The clinic speaks for itself in the body; the product closes the page with its own
  // credit strip, as the reference site does under the clinic footer.
  it('credits AgendaPro in a strip under the clinic footer', () => {
    const footer = render();
    const lines = Array.from(footer.querySelectorAll('p')).map((line) => text(line));
    expect(lines).toContain('Desarrollado por AgendaPro');
    expect(lines).toContain('© 2026 AgendaPro. Todos los derechos reservados.');

    const mark = footer.querySelector(
      'img[src="brand/agendapro-mark.png"]',
    ) as HTMLImageElement | null;
    expect(mark).not.toBeNull();
    // Decorative: the credit text next to it already names the product.
    expect(mark?.getAttribute('alt')).toBe('');
  });

  it('shows the contact data of the loaded clinic', () => {
    const footer = render();
    expect(text(footer)).toContain('Centro Odontológico Villadent');
    expect(text(footer)).toContain('Cra. 10 #21-14, Villa Del Rosario, Norte de Santander, Colombia');
    expect(text(footer)).toContain('WhatsApp +57 314 4223133');
  });

  it('links to the wa.me URL of the clinic number, digits only', () => {
    const link = render().querySelector('a[target="_blank"]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('https://wa.me/573144223133');
    expect(link.getAttribute('rel')).toBe('noopener');
  });

  it('renders the identity of whichever clinic the host loaded, not a fixed one', () => {
    const footer = render(DENTAL_B);
    expect(text(footer)).toContain('Clínica Dental B');
    expect(text(footer)).toContain('Calle 5 #1-2, Cúcuta, Norte de Santander, Colombia');
    expect(text(footer)).toContain('WhatsApp +57 300 1112233');
    expect(footer.querySelector('a[target="_blank"]')?.getAttribute('href')).toBe('https://wa.me/573001112233');
    expect(text(footer)).not.toContain('Villadent');
    expect(text(footer)).not.toContain('573144223133');
  });

  /**
   * The clinic settings screen promises «La dirección y los teléfonos que publicamos en el
   * sitio», so a phone that is not the WhatsApp number has to reach the public site. It
   * used to publish no phone at all.
   */
  it('publishes the clinic phone next to the contact data when it differs from WhatsApp', () => {
    const footer = render(DENTAL_B);
    expect(contactLines(footer)).toEqual([
      'WhatsApp +57 300 1112233',
      'Teléfono +57 607 5550000',
      'Calle 5 #1-2, Cúcuta, Norte de Santander, Colombia',
    ]);
  });

  it('prints the phone once when it is the WhatsApp number already printed', () => {
    // VILLADENT publishes the same number as phone and as WhatsApp.
    const footer = render();
    expect(occurrences(footer, '+57 314 4223133')).toBe(1);
    expect(text(footer)).not.toContain('Teléfono');
    expect(contactLines(footer)).toEqual([
      'WhatsApp +57 314 4223133',
      'Cra. 10 #21-14, Villa Del Rosario, Norte de Santander, Colombia',
    ]);
  });

  it('compares the two numbers by their digits, not by their punctuation', () => {
    // The same number written without spaces or dashes is still the same number.
    const footer = render({ ...VILLADENT, phone: '+573144223133' });
    expect(text(footer)).not.toContain('Teléfono');
    expect(occurrences(footer, '314')).toBe(1);
  });

  it('prints no phone line when the clinic has no phone', () => {
    const footer = render({ ...VILLADENT, phone: '' });
    expect(text(footer)).not.toContain('Teléfono');
    expect(text(footer)).toContain('WhatsApp +57 314 4223133');
  });

  // A published phone that is not a link is only a number to copy by hand.
  it('links the published phone with a tel: link that dials it', () => {
    const footer = render(DENTAL_B);
    const tel = footer.querySelector('a[href^="tel:"]') as HTMLAnchorElement | null;
    expect(tel?.getAttribute('href')).toBe('tel:+576075550000');
    expect(text(tel as HTMLElement)).toBe('Teléfono +57 607 5550000');
  });

  // A clinic with no WhatsApp still needs a contact action on the public site.
  it('offers the tel: link when the clinic has no WhatsApp number', () => {
    const footer = render({ ...VILLADENT, phone: '+57 607 5550000', whatsapp: '' });
    expect(text(footer)).not.toContain('WhatsApp');
    // No empty `wa.me` anchor: the number it would point at does not exist.
    expect(footer.querySelector('a[target="_blank"]')).toBeNull();
    const tel = footer.querySelector('a[href^="tel:"]') as HTMLAnchorElement | null;
    expect(tel?.getAttribute('href')).toBe('tel:+576075550000');
    expect(text(tel as HTMLElement)).toBe('Teléfono +57 607 5550000');
  });

  it('renders the opening hours of whichever clinic the host loaded, not a fixed list', () => {
    const footer = render(DENTAL_B);
    expect(text(footer)).toContain('Lunes a sábado: 7:00 AM - 1:00 PM');
    // Nothing of Villadent's schedule survives: no weekday split, no Sunday.
    expect(text(footer)).not.toContain('Lunes a viernes');
    expect(text(footer)).not.toContain('8:00 AM - 12:00 PM');
    expect(text(footer)).not.toContain('Domingo: 8:00 AM - 1:00 PM');
  });

  it('keeps the WhatsApp link computed from the loaded clinic instead of an exported constant', () => {
    const source = readFileSync(join(resolve(process.cwd()), 'src/app/shared/ui/public-header.ts'), 'utf8');
    expect(source).not.toMatch(/PUBLIC_WHATSAPP/);
    // The single-clinic constant is gone: the footer reads the service instead.
    expect(source).not.toMatch(/\bCLINIC\b/);
  });
});
