import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { THEME_STORAGE_KEY } from '../../../shared/browser/theme';
import { text } from '../../../shared/testing/dom';
import { ProductLandingPage } from './product-landing-page';

/**
 * The product's own site: what a clinic owner reads before buying. It is neutral by
 * design —no clinic name, no clinic colour, no clinic contact— because it speaks for
 * the SaaS, not for one tenant.
 */
describe('product landing page', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  function render(): HTMLElement {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [ProductLandingPage] });
    const fixture = TestBed.createComponent(ProductLandingPage);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('opens with the product promise and its three figures', () => {
    const el = render();
    expect(el.querySelector('h1')?.textContent).toContain(
      'La agenda de tu clínica deja de depender de una libreta y un teléfono ocupado',
    );
    expect(text(el)).toContain('2 min');
    expect(text(el)).toContain('24/7');
  });

  it('walks the sections of the argument in order', () => {
    const el = render();
    const headings = Array.from(el.querySelectorAll('h2')).map((h) => h.textContent?.trim() ?? '');
    expect(headings).toHaveLength(6);
    expect(headings[0]).toContain('Una agenda en línea');
    expect(headings[1]).toContain('Para clínicas que coordinan citas');
    expect(headings[2]).toContain('Las funciones para organizar');
    expect(headings[3]).toContain('Menos coordinación por teléfono');
    expect(headings[4]).toBe('Planes');
    expect(headings[5]).toContain('Veámoslo con los horarios de tu clínica');
  });

  it('lists the five features with what each one solves', () => {
    const items = Array.from(render().querySelectorAll('#funciones li h3')).map((h) =>
      h.textContent?.trim(),
    );
    expect(items).toEqual([
      'Reserva pública',
      'Recordatorios por WhatsApp',
      'Agenda por odontólogo',
      'Reportes de ocupación',
      'Varias clínicas',
    ]);
  });

  it('navigates to its own sections and offers the demonstration', () => {
    const el = render();
    const hrefs = Array.from(el.querySelectorAll('nav a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['#que-es', '#para-quien', '#funciones', '#impacto', '#planes']);
    const demo = el.querySelector('a[href^="mailto:hola@agendapro.co"]');
    expect(demo?.textContent).toContain('Pedir una demostración');
  });

  it('CP-RF14-38: lists three plans with team sizes, inclusions and plan-specific demo links', () => {
    const plans = Array.from(render().querySelectorAll('#planes ul > li'));
    const expected = [
      ['Consultorio', '1 odontólogo'],
      ['Clínica', '2 a 5 odontólogos'],
      ['Clínica plus', '6 o más odontólogos'],
    ];
    expect(plans).toHaveLength(expected.length);
    for (const [index, [name, size]] of expected.entries()) {
      const plan = plans[index];
      expect(plan.querySelector('h3')?.textContent?.trim()).toBe(name);
      expect(plan.textContent).toContain(size);
      expect(plan.textContent).toContain('Sitio de reservas');
      const link = plan.querySelector('a');
      expect(link?.textContent?.trim()).toBe('Solicitar demostración');
      const mail = new URL(link!.href);
      expect(mail.protocol + mail.pathname).toBe('mailto:hola@agendapro.co');
      expect(mail.searchParams.get('subject')).toBe('Demostración AgendaPro — ' + name);
      expect(link!.href).toContain(encodeURIComponent(name));
    }
  });

  it('CP-RF14-38: shows plans without displaying prices', () => {
    const el = render();
    expect(el.querySelector('#planes')).not.toBeNull();
    expect(text(el)).not.toMatch(/\$|\bCOP\b|\/mes/i);
  });

  it('CP-RF14-38: shows product screenshots with descriptive, tenant-neutral alt text', () => {
    const screenshots = Array.from(
      render().querySelectorAll<HTMLImageElement>('img[src^="/marketing/"]'),
    );
    expect(screenshots.length).toBeGreaterThanOrEqual(3);
    for (const screenshot of screenshots) {
      expect(screenshot.alt.trim()).not.toBe('');
      expect(screenshot.alt).not.toMatch(/villadent|clínica demo|centro odontológico/i);
      expect(screenshot.getAttribute('loading')).toBe('lazy');
      expect(screenshot.width).toBeGreaterThan(0);
      expect(screenshot.height).toBeGreaterThan(0);
    }
  });

  it('shows one screenshot at a time, large, and switches with its buttons', () => {
    const el = render();
    const visible = () =>
      Array.from(el.querySelectorAll<HTMLElement>('#funciones [data-screenshot]')).filter(
        (panel) => !panel.hidden,
      );
    const buttons = Array.from(
      el.querySelectorAll<HTMLButtonElement>('#funciones [data-screenshot-choice]'),
    );
    expect(buttons.map((b) => b.textContent?.trim())).toEqual([
      'Sitio de reservas',
      'Elegir horario',
      'Agenda del equipo',
    ]);
    expect(visible()).toHaveLength(1);
    expect(visible()[0].querySelector('img')?.getAttribute('src')).toBe(
      '/marketing/booking-site.webp',
    );
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true');

    buttons[2].click();
    TestBed.tick();

    expect(visible()).toHaveLength(1);
    expect(visible()[0].querySelector('img')?.getAttribute('src')).toBe(
      '/marketing/staff-agenda.webp',
    );
    expect(buttons[2].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('false');
  });

  it('opens the shown screenshot at full size', () => {
    const el = render();
    el.querySelectorAll<HTMLButtonElement>('#funciones [data-screenshot-choice]')[1].click();
    TestBed.tick();
    const open = el.querySelector<HTMLButtonElement>('#funciones [data-screenshot-zoom]');
    expect(open?.textContent).toContain('Ver en grande');

    open?.click();
    TestBed.tick();

    const dialog = el.querySelector('dialog');
    expect(dialog?.hasAttribute('open')).toBe(true);
    expect(dialog?.querySelector('img')?.getAttribute('src')).toBe(
      '/marketing/appointment-slots.webp',
    );
    expect(dialog?.querySelector('button')?.getAttribute('aria-label')).toBe('Cerrar imagen');
  });

  it('CP-RF14-38: links to Planes from the main navigation', () => {
    expect(render().querySelector('nav a[href="#planes"]')?.textContent?.trim()).toBe('Planes');
  });

  it('keeps an empty place for one dot figure per block, the logo first', () => {
    const el = render();
    const slots = Array.from(el.querySelectorAll<HTMLElement>('[data-dot-slot]'));
    expect(slots.map((slot) => slot.dataset['dotFigure'])).toEqual([
      'logo',
      'calendar',
      'check',
      'panel',
      'growth',
      'plans',
      'chat',
    ]);
    for (const slot of slots) {
      expect(slot.getAttribute('aria-hidden')).toBe('true');
      expect(slot.textContent?.trim()).toBe('');
    }
    expect(el.querySelector('#inicio [data-dot-figure="logo"]')).not.toBeNull();
  });

  it('paints the demonstration buttons with the brand gradient of the logo', () => {
    const demos = Array.from(
      render().querySelectorAll<HTMLAnchorElement>('a[href^="mailto:"]'),
    ).filter((a) => a.textContent?.includes('Pedir una demostración'));
    expect(demos.length).toBeGreaterThanOrEqual(3);
    for (const demo of demos) {
      expect(demo.className).toContain('from-brand-from');
      expect(demo.className).toContain('to-brand-to');
    }
  });

  it('starts dark when the visitor has not chosen a theme', () => {
    render();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    // Nothing is stored: the dark start is the page's default, not the visitor's choice.
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('keeps the theme the visitor already chose', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    render();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('gives the rest of the app back its light default when the visitor leaves without choosing', () => {
    render();
    TestBed.resetTestingModule();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('offers the light/dark switch on the product surface too', () => {
    const el = render();
    const button = el.querySelector('button[aria-pressed]') as HTMLButtonElement | null;
    expect(button?.getAttribute('aria-label')).toBe('Cambiar a tema claro');

    button?.click();

    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('shows the new product mark, the A with the check, next to the name in the header', () => {
    const el = render();
    const header = el.querySelector('header');

    // One tile for both themes: the mark exactly as the brand drew it, on its own ground.
    const marks = header?.querySelectorAll('img') ?? [];
    expect(marks).toHaveLength(1);
    expect(marks[0].getAttribute('src')).toBe('brand/agendapro-mark.png');
    expect(marks[0].getAttribute('alt')).toBe('');
    const badge = Array.from(header?.querySelectorAll('span') ?? []).find(
      (span) => span.textContent?.trim() === 'AP',
    );
    expect(badge).toBeUndefined();
    expect(header?.querySelector('a')?.textContent).toContain('AgendaPro');
  });

  it('names no clinic: the page belongs to the product', () => {
    const el = render();
    const body = text(el);
    expect(body).not.toContain('Villadent');
    expect(body).not.toContain('Centro Odontológico');
    // One landmark of each kind, so a screen reader can jump through the page.
    expect(el.querySelectorAll('header')).toHaveLength(1);
    expect(el.querySelectorAll('main')).toHaveLength(1);
    expect(el.querySelectorAll('footer')).toHaveLength(1);
    expect(el.querySelector('nav')?.getAttribute('aria-label')).toBe('Navegación principal');
  });
});
