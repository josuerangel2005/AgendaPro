import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';
import { Session } from '../../../core/models';
import { AppStore } from '../../../core/services/app-store.service';
import { CLOCK, SESSION_STORAGE } from '../../../core/services/tokens';
import { clickButton, text } from '../../../shared/testing/dom';
import { ASSISTANT_SESSION, DENTIST_SESSION, memoryStorage, SESSION_KEY } from '../../../shared/testing/session';

import './staff-shell';
import '../pages/agenda-page';
import '../pages/my-agenda-page';
import '../pages/reports-page';
import '../pages/login-page';
import '../pages/clinic-settings-page';

const NOW = new Date(2026, 9, 14, 9, 10);

describe('StaffShell', () => {
  let storage: ReturnType<typeof memoryStorage>;
  let harness: RouterTestingHarness;

  async function open(session: Session, url: string): Promise<HTMLElement> {
    storage = memoryStorage(session);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: CLOCK, useValue: () => new Date(NOW) },
        { provide: SESSION_STORAGE, useValue: storage },
        // The real AppStore talks to the API: keep every request inside the test.
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    harness = await RouterTestingHarness.create(url);
    return harness.fixture.nativeElement as HTMLElement;
  }

  function navLabels(el: HTMLElement): string[] {
    const nav = el.querySelector('nav[aria-label="Secciones del panel"]') as HTMLElement;
    return Array.from(nav.querySelectorAll('a')).map((a) => text(a));
  }

  /** Opens the account menu of the header, where the section-independent actions live. */
  function openAccountMenu(el: HTMLElement): void {
    (el.querySelector('header button[aria-haspopup="menu"]') as HTMLButtonElement).click();
    harness.detectChanges();
  }

  /**
   * Icon a section link paints, as the markup of its decorative `svg`, or `''` when it
   * paints none. Two sections share an icon exactly when their markup is equal.
   */
  function sectionIcon(link: Element): string {
    const icons = link.querySelectorAll('svg[aria-hidden="true"]');
    expect(icons.length, `${text(link as HTMLElement)} has ${icons.length} icons`).toBe(1);
    return icons[0].innerHTML;
  }

  /** Every section link of one nav, with the label each one shows. */
  function sectionIcons(el: HTMLElement, navLabel: string): Map<string, string> {
    const nav = el.querySelector(`nav[aria-label="${navLabel}"]`) as HTMLElement;
    return new Map(Array.from(nav.querySelectorAll('a')).map((a) => [text(a), sectionIcon(a)]));
  }

  // A10: «Procedimientos» and «Personal» used to fall through the icon switch with no
  // mark at all, so two of the five sections of the assistant were text only.
  it('A10: draws a distinct icon for every section of the desktop navigation', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const icons = sectionIcons(el, 'Secciones del panel');
    expect(Array.from(icons.keys())).toEqual([
      'Agenda',
      'Reportes',
      'Procedimientos',
      'Personal',
    ]);
    // Every section carries one, and no two sections share it: the nav stays legible.
    expect(new Set(icons.values()).size).toBe(icons.size);
  });

  it('A10: draws a distinct icon for every section of the mobile navigation', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const icons = sectionIcons(el, 'Secciones del panel (móvil)');
    expect(Array.from(icons.keys())).toEqual([
      'Agenda',
      'Reportes',
      'Procedimientos',
      'Personal',
    ]);
    expect(new Set(icons.values()).size).toBe(icons.size);
    // The same section shows the same mark at both widths.
    expect(icons).toEqual(sectionIcons(el, 'Secciones del panel'));
  });

  it('lays the mobile sections in a symmetric two-column grid', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const nav = el.querySelector('nav[aria-label="Secciones del panel (móvil)"]') as HTMLElement;
    // Two equal columns on a phone (a lone odd section spans both); one equal row from md.
    expect(nav.className).toContain('grid-cols-2');
    expect(nav.className).toContain('md:grid-flow-col');
    for (const link of Array.from(nav.querySelectorAll('a'))) {
      expect(link.className).toContain('min-w-0');
      expect(link.className).not.toContain('grow');
    }
  });

  it('shows the assistant sections and her account in the header', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const header = el.querySelector('header') as HTMLElement;
    // The name and the role moved from a static block into the account menu, so they
    // reach the screen through the avatar tooltip and the trigger's name.
    expect(text(header)).toContain('Ana María Rueda');
    expect(text(header)).toContain('Auxiliar administrativa');
    expect(header.querySelector('app-staff-user-menu')).not.toBeNull();
    expect(navLabels(el)).toEqual([
      'Agenda',
      'Reportes',
      'Procedimientos',
      'Personal',
    ]);
    const active = el.querySelector('nav a[aria-current="page"]');
    expect(active?.getAttribute('href')).toBe('/panel/agenda');
    // No clinic loaded here: the link and the mark are the neutral brand of the app.
    expect(el.querySelector('header a[aria-label="AgendaPro, ir al inicio"]')?.getAttribute('href')).toBe(
      '/panel/agenda',
    );
  });

  // S8: the auxiliary reaches her own screen from the account menu, not only by URL.
  it('S8: opens «Configuración de la clínica» from the account menu', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    openAccountMenu(el);
    const link = Array.from(
      el.querySelectorAll('header [role="menuitem"]'),
    ).find((a) => text(a) === 'Configuración de la clínica') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/panel/configuracion');

    link.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/panel/configuracion');
    expect(el.querySelector('app-clinic-settings-page')).not.toBeNull();
  });

  it('shows "Mi agenda" to the dentist, with her initials in the avatar', async () => {
    const el = await open(DENTIST_SESSION, '/panel/mi-agenda');
    expect(navLabels(el)).toEqual(['Mi agenda']);
    expect(text(el.querySelector('header') as HTMLElement)).toContain('Dra. Laura Villamizar');
    expect(text(el.querySelector('header button[aria-haspopup="menu"]') as HTMLElement)).toBe('LV');
    expect(el.querySelectorAll('nav')).toHaveLength(2);
  });

  it('keeps the admin procedures and staff screens away from a dentist', async () => {
    await open(DENTIST_SESSION, '/panel/procedimientos');
    const router = TestBed.inject(Router);
    expect(router.url).toBe('/acceso-denegado?ruta=%2Fpanel%2Fprocedimientos');
  });

  it('keeps the staff screen away from a dentist', async () => {
    await open(DENTIST_SESSION, '/panel/personal');
    const router = TestBed.inject(Router);
    expect(router.url).toBe('/acceso-denegado?ruta=%2Fpanel%2Fpersonal');
  });

  // E5/#10: the two administrative sections were the only ones without a mark, so the
  // menu read as if they belonged to another group.
  it('#10: every section of the menu carries its own icon, «Procedimientos» and «Personal» included', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    for (const label of ['Secciones del panel', 'Secciones del panel (móvil)']) {
      const nav = el.querySelector(`nav[aria-label="${label}"]`) as HTMLElement;
      const links = Array.from(nav.querySelectorAll('a'));
      expect(links).toHaveLength(4);
      // Exactly one decorative mark per entry: the icon never becomes part of the label.
      expect(links.map((link) => link.querySelectorAll('svg[aria-hidden="true"]').length)).toEqual([
        1, 1, 1, 1,
      ]);
      const procedures = links.find((link) => text(link) === 'Procedimientos') as HTMLElement;
      const staff = links.find((link) => text(link) === 'Personal') as HTMLElement;
      expect(procedures.querySelector('svg')).not.toBeNull();
      expect(staff.querySelector('svg')).not.toBeNull();
    }
  });

  it('labels the desktop and mobile navigation differently', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const labels = Array.from(el.querySelectorAll('nav')).map((nav) => nav.getAttribute('aria-label'));
    expect(labels).toHaveLength(2);
    expect(labels.every((label) => !!label)).toBe(true);
    expect(new Set(labels).size).toBe(2);
  });

  it('offers a skip link into the main content', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const skip = el.querySelector('a[href="#contenido"]') as HTMLAnchorElement;
    expect(skip).not.toBeNull();
    expect(text(skip)).toBe('Saltar al contenido');
    expect(el.querySelector('main#contenido')).not.toBeNull();
  });

  // CP-RNF01-02: measured in Chromium 360×640 the five-section mobile bar was 471px wide
  // (474px in Firefox) and pushed the whole page sideways. jsdom has no layout, so this
  // pins the structural contract that keeps it inside the viewport: two equal columns
  // below md (a lone odd section spans both) and one equal-width row from md, with no
  // label truncated.
  it('CP-RNF01-02: el menú móvil reparte las cuatro secciones sin desbordar a 360 px', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const nav = el.querySelector('nav[aria-label="Secciones del panel (móvil)"]') as HTMLElement;
    expect(nav).not.toBeNull();
    expect(nav.className).toContain('grid');
    expect(nav.className).toContain('grid-cols-2');
    expect(nav.className).toContain('md:grid-flow-col');
    expect(nav.className).toContain('md:auto-cols-fr');
    // The odd last section spans both columns instead of sitting alone in half a row.
    expect(nav.className).toContain('last-child:nth-child(odd)');

    const links = Array.from(nav.querySelectorAll('a')) as HTMLAnchorElement[];
    expect(links.map((a) => text(a))).toEqual([
      'Agenda',
      'Reportes',
      'Procedimientos',
      'Personal',
    ]);
    for (const link of links) {
      // Every item fills its cell instead of sizing the row from its label.
      expect(link.className).toContain('min-w-0');
      expect(link.className).not.toContain('grow');
      // The fix may never shrink a touch target of the entries the bar keeps.
      expect(link.className).not.toContain('truncate');
      expect(link.className).toContain('min-h-12');
    }
  });

  it('keeps the header shrinkable on narrow phones: the brand yields, the controls never do', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const row = el.querySelector('header > div') as HTMLElement;
    const [brand, actions] = Array.from(row.children) as HTMLElement[];

    // jsdom has no layout, so this pins the structural contract that prevents a
    // horizontal page scroll at 360px: the brand block may shrink and truncate,
    // while the action block (the account avatar) keeps its size. Removing
    // `min-w-0` or `shrink-0` brings the overflow back.
    expect(brand.className).toContain('min-w-0');
    expect(actions.className).toContain('shrink-0');
    // The logo keeps its size; the product name is what truncates.
    const logos = Array.from(brand.querySelectorAll('img[src^="brand/agendapro-logo"]'));
    expect(logos.map((logo) => logo.className.includes('shrink-0'))).toEqual([true]);
    const wordmark = Array.from(brand.querySelectorAll('span.truncate')).map((span) => text(span));
    expect(wordmark).toEqual(['AgendaPro']);
  });

  it('logs out from the account menu and goes to /ingreso', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    openAccountMenu(el);
    clickButton(el, 'Cerrar sesión');
    await harness.fixture.whenStable();
    expect(TestBed.inject(AppStore).session()).toBeNull();
    expect(storage.data.has(SESSION_KEY)).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/ingreso');
  });
});
