import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { text } from '../../../shared/testing/dom';
import { ProductLandingPage } from './product-landing-page';

/**
 * The product's own site: what a clinic owner reads before buying. It is neutral by
 * design —no clinic name, no clinic colour, no clinic contact— because it speaks for
 * the SaaS, not for one tenant.
 */
describe('product landing page', () => {
  beforeEach(() => {
    document.documentElement.classList.remove('dark');
    localStorage.clear();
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
    expect(el.querySelector('h1')?.textContent?.trim()).toBe(
      'Gestiona tu clínica sin llamadas ni cruces.',
    );
    expect(el.querySelector('#inicio h1 + p')?.textContent?.trim()).toBe(
      'Administra tus citas, organiza tus horarios y facilita las reservas de tus clientes desde ' +
        'un solo lugar. Optimiza tu tiempo, simplifica tus tareas y mantén tu negocio siempre ' +
        'organizado.',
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

  it('sets a small brand icon beside each figure, not a card of icons', () => {
    const el = render();
    expect(el.querySelectorAll('#inicio [data-stat-icon]')).toHaveLength(3);
    expect(el.querySelectorAll('#que-es [data-step-icon]')).toHaveLength(3);
    expect(el.querySelectorAll('#funciones [data-feature-icon]')).toHaveLength(5);
    const icons = Array.from(
      el.querySelectorAll('[data-stat-icon], [data-step-icon], [data-feature-icon]'),
    );
    expect(icons.length).toBe(11);
    for (const icon of icons) {
      expect(icon.getAttribute('aria-hidden')).toBe('true');
      expect(icon.getAttribute('class')).toContain('text-brand');
    }
  });

  it('tints the fit comparison without turning it into a row of cards', () => {
    const el = render();
    const yes = el.querySelector<HTMLElement>('[data-fit-panel="yes"]');
    const no = el.querySelector<HTMLElement>('[data-fit-panel="no"]');
    expect(yes?.className).toContain('bg-brand/10');
    expect(no?.className).toContain('bg-card');
    expect(yes?.querySelector('h3')?.className).toContain('text-brand');
    expect(yes?.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(3);
  });

  it('navigates to its own sections and offers the demonstration', () => {
    const el = render();
    const hrefs = Array.from(el.querySelectorAll('header nav a')).map((a) =>
      a.getAttribute('href'),
    );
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

  it('marks the middle plan with the brand field and inverts its action, with no badge', () => {
    const plans = Array.from(render().querySelectorAll<HTMLElement>('#planes ul > li'));
    expect(plans[1].className).toContain('bg-brand');
    expect(plans[1].className).toContain('text-background');
    expect(plans[0].className).not.toContain('bg-brand');
    expect(plans[2].className).not.toContain('bg-brand');
    expect(plans[1].textContent).toContain('Para la mayoría de las clínicas');
    const featuredLink = plans[1].querySelector('a');
    expect(featuredLink?.className).toContain('bg-background');
    expect(featuredLink?.className).not.toContain('bg-secondary');
    expect(plans[0].querySelector('a')?.className).toContain('bg-secondary');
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

  it('shows the four product screenshots at once, without tabs', () => {
    const el = render();
    const figures = Array.from(el.querySelectorAll<HTMLElement>('#funciones [data-screenshot]'));
    expect(figures).toHaveLength(4);
    for (const figure of figures) expect(figure.hidden).toBe(false);
    expect(el.querySelectorAll('#funciones [data-screenshot-choice]')).toHaveLength(0);
    expect(figures.map((figure) => figure.querySelector('img')?.getAttribute('src'))).toEqual([
      '/marketing/booking-site.webp',
      '/marketing/appointment-slots.webp',
      '/marketing/staff-agenda.webp',
      '/marketing/booking-detail.webp',
    ]);
  });

  it('opens the chosen screenshot at full size', () => {
    const el = render();
    const opens = el.querySelectorAll<HTMLButtonElement>('#funciones [data-screenshot-open]');
    expect(opens).toHaveLength(4);

    opens[1].click();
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

  it('keeps an empty place for one dot figure per block, the logo first and last', () => {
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
      'logo',
    ]);
    for (const slot of slots) {
      expect(slot.getAttribute('aria-hidden')).toBe('true');
      expect(slot.textContent?.trim()).toBe('');
    }
    expect(el.querySelector('#inicio [data-dot-figure="logo"]')).not.toBeNull();
    expect(el.querySelector('footer [data-dot-figure="logo"]')).not.toBeNull();
  });

  it('paints the product actions with one flat brand colour, not a gradient', () => {
    const demos = Array.from(
      render().querySelectorAll<HTMLAnchorElement>('a[href^="mailto:"]'),
    ).filter((a) => a.textContent?.includes('Pedir una demostración'));
    expect(demos.length).toBeGreaterThanOrEqual(3);
    for (const demo of demos) {
      expect(demo.className).toContain('bg-brand-to');
      expect(demo.className).not.toContain('bg-brand-from');
    }
  });

  it('drops the taste-banned ornaments: no eyebrows, gradients or 13px labels', () => {
    const el = render();
    const classNames = Array.from(el.querySelectorAll('*'))
      .map((node) => node.getAttribute('class') ?? '')
      .join(' ');
    expect(classNames).not.toMatch(/\buppercase\b/);
    expect(classNames).not.toMatch(/\bbg-linear-/);
    expect(classNames).not.toMatch(/\bfrom-brand-from\b/);
    expect(classNames).not.toMatch(/\btext-xs\b/);
  });

  it('keeps every headline short enough to fit in two lines', () => {
    const el = render();
    for (const heading of Array.from(el.querySelectorAll('h1, h2'))) {
      expect((heading.textContent ?? '').trim().length).toBeLessThanOrEqual(44);
    }
  });

  it('starts on the light surface and switches to dark from the header, remembering it', () => {
    const el = render();
    const host = el as HTMLElement;
    expect(host.classList).toContain('brand-surface');
    expect(host.getAttribute('data-theme')).toBe('light');
    // The page paints its own surface: it never toggles the class of the rest of the app.
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    const toggle = el.querySelector<HTMLButtonElement>('header [data-theme-toggle]');
    expect(toggle).not.toBeNull();
    expect(toggle?.getAttribute('aria-label')).toBe('Activar tema oscuro');
    expect(toggle?.getAttribute('aria-pressed')).toBe('false');

    toggle?.click();
    TestBed.tick();

    expect(host.getAttribute('data-theme')).toBe('dark');
    expect(toggle?.getAttribute('aria-label')).toBe('Activar tema claro');
    expect(toggle?.getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem('agendapro.product.theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('reopens on the theme the reader chose last time', () => {
    localStorage.setItem('agendapro.product.theme', 'dark');
    expect(render().getAttribute('data-theme')).toBe('dark');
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
    expect(el.querySelector('header nav')?.getAttribute('aria-label')).toBe(
      'Navegación principal',
    );
  });

  it('closes with the brand, contact and social links', () => {
    const footer = render().querySelector('footer');
    expect(footer).not.toBeNull();
    expect(footer?.querySelector('a[href="mailto:hola@agendapro.co"]')).not.toBeNull();

    const social = Array.from(
      footer?.querySelectorAll<HTMLAnchorElement>('a[target="_blank"]') ?? [],
    );
    expect(social.map((link) => link.getAttribute('aria-label'))).toEqual([
      'AgendaPro en Instagram',
      'AgendaPro en Facebook',
      'AgendaPro en LinkedIn',
    ]);
    for (const link of social) {
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
      expect(link.getAttribute('href')).toMatch(/^https:\/\//);
    }

    expect(footer?.querySelector('[data-dot-slot]')?.getAttribute('data-dot-figure')).toBe('logo');
    expect(footer?.textContent).toContain('Datos de ejemplo ficticios');
  });
});
