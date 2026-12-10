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
import {
  ASSISTANT_SESSION,
  AUDIT_ADMIN_SESSION,
  BOTH_SESSION,
  DENTIST_SESSION,
  memoryStorage,
  SESSION_KEY,
} from '../../../shared/testing/session';

import './staff-shell';
import '../pages/agenda-page';
import '../pages/my-agenda-page';
import '../pages/reports-page';
import '../pages/audit-log-page';
import '../pages/login-page';
import '../pages/clinic-settings-page';

const NOW = new Date(2026, 9, 14, 9, 10);

describe('StaffShell', () => {
  let storage: ReturnType<typeof memoryStorage>;
  let harness: RouterTestingHarness;

  afterEach(() => {
    window.localStorage.clear();
  });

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

  function sidebar(el: HTMLElement): HTMLElement {
    return el.querySelector('nav[aria-label="Panel"]') as HTMLElement;
  }

  function sidebarLabels(el: HTMLElement): string[] {
    return Array.from(sidebar(el).querySelectorAll('a')).map((a) => text(a));
  }

  function sidebarGroups(el: HTMLElement): string[] {
    return Array.from(sidebar(el).querySelectorAll('h2')).map((heading) => text(heading));
  }

  /**
   * Opens the account menu where the profile lives: the bottom of the sidebar on a
   * desktop, the header on a phone (which keeps the avatar chip it always had).
   */
  function openAccountMenu(el: HTMLElement): void {
    const trigger = (el.querySelector('aside app-staff-user-menu button[aria-haspopup="menu"]') ??
      el.querySelector('header app-staff-user-menu button[aria-haspopup="menu"]')) as HTMLButtonElement;
    trigger.click();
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

  it('renders the sidebar brand linking to the first staff section', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/reportes');
    const mark = el.querySelector('aside [data-testid="sidebar-clinic-mark"]') as HTMLElement;
    expect(mark.closest('a')?.getAttribute('href')).toBe('/panel/agenda');
  });

  // A10: «Procedimientos» and «Personal» used to fall through the icon switch with no
  // mark at all, so two of the five sections of the assistant were text only.
  it('A10: draws a distinct icon for every section of the desktop sidebar', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const icons = sectionIcons(el, 'Panel');
    expect(Array.from(icons.keys())).toEqual([
      'Agenda',
      'Procedimientos',
      'Personal',
      'Reportes',
      'Configuración de la clínica',
      'Sitio web',
    ]);
    // Every section carries one, and no two sections share it: the sidebar stays legible.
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
    const desktop = sectionIcons(el, 'Panel');
    for (const [label, icon] of icons) expect(desktop.get(label)).toBe(icon);
  });

  it('lays the mobile sections in one row of equal tabs, the icon over its label', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const nav = el.querySelector('nav[aria-label="Secciones del panel (móvil)"]') as HTMLElement;
    expect(nav.className).toContain('flex');
    for (const link of Array.from(nav.querySelectorAll('a'))) {
      expect(link.className).toContain('flex-1');
      expect(link.className).toContain('flex-col');
      expect(link.className).toContain('min-w-0');
      // The mark sits above the label instead of beside it, so the row stays narrow.
      const [icon, label] = Array.from(link.children) as HTMLElement[];
      expect(icon.tagName.toLowerCase()).toBe('svg');
      expect(text(label)).toBe(text(link));
    }
  });

  it('carries the current mobile section in the brand ink over an underline', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const nav = el.querySelector('nav[aria-label="Secciones del panel (móvil)"]') as HTMLElement;

    // RouterLinkActive settles on a navigation event, so walk to another section the
    // way a thumb would and read the bar then.
    (Array.from(nav.querySelectorAll('a')).find((a) => text(a) === 'Reportes') as HTMLElement).click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    const active = nav.querySelector('a[aria-current="page"]') as HTMLElement;
    expect(text(active)).toBe('Reportes');
    expect(active.className).toContain('text-primary');
    const bar = active.querySelector('span[aria-hidden="true"]') as HTMLElement;
    expect(bar.className).toContain('bg-primary');
    expect(bar.className).toContain('bottom-0');
    // The phone bar never paints a fill behind the current label.
    expect(active.className).not.toContain('bg-primary');

    const quiet = Array.from(nav.querySelectorAll('a')).find(
      (link) => text(link) === 'Agenda',
    ) as HTMLElement;
    expect(quiet.className).not.toContain('text-primary');
    expect(quiet.querySelector('span[aria-hidden="true"]')).toBeNull();
  });

  it('shows the sidebar sections and her account at the bottom of the sidebar', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const header = el.querySelector('header') as HTMLElement;
    const profile = el.querySelector('aside app-staff-user-menu') as HTMLElement;
    // The profile moved from the header to the bottom of the sidebar: the name and the
    // role are painted inside the expanded trigger and repeated in its accessible name.
    expect(profile).not.toBeNull();
    expect(text(profile)).toContain('Ana María Rueda');
    expect(text(profile)).toContain('Auxiliar administrativa');
    // The header keeps the page context; the sections live in the sidebar.
    expect(text(header.querySelector('[data-testid="page-context"]') as HTMLElement)).toBe('Agenda');
    expect(el.querySelectorAll('app-toast-host')).toHaveLength(1);
    expect(sidebarLabels(el)).toEqual([
      'Agenda',
      'Procedimientos',
      'Personal',
      'Reportes',
      'Configuración de la clínica',
      'Sitio web',
    ]);
    const active = sidebar(el).querySelector('a[aria-current="page"]');
    expect(active?.getAttribute('href')).toBe('/panel/agenda');
    // No clinic loaded here: the link and the mark are the neutral brand of the app.
    const brand = el.querySelector('aside [data-testid="sidebar-brand-link"]') as HTMLAnchorElement;
    expect(brand.getAttribute('href')).toBe('/panel/agenda');
    expect(text(brand.querySelector('[data-testid="sidebar-clinic-mark"]') as HTMLElement)).toBe('A');
  });

  // S8: the auxiliary reaches her own screen from the sidebar, not only by URL.
  it('S8: opens «Configuración de la clínica» from the sidebar', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const link = Array.from(sidebar(el).querySelectorAll('a')).find(
      (a) => text(a) === 'Configuración de la clínica',
    ) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/panel/configuracion');

    link.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/panel/configuracion');
    expect(el.querySelector('app-clinic-settings-page')).not.toBeNull();
  });

  it('shows "Mi agenda" to the dentist, with her initials in the avatar', async () => {
    const el = await open(DENTIST_SESSION, '/panel/mi-agenda');
    expect(sidebarLabels(el)).toEqual(['Mi agenda']);
    const profile = el.querySelector('aside app-staff-user-menu') as HTMLElement;
    expect(text(profile)).toContain('Dra. Laura Villamizar');
    expect(text(profile.querySelector('button[aria-haspopup="menu"] [data-avatar]') as HTMLElement)).toBe('LV');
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

  // CP-RF17-04: the audit trail is an administrator tool; the section joins the
  // navigation only for a session that carries the new permission.
  it('CP-RF17-04: shows «Auditoría» and its own icon to an administrator', async () => {
    const el = await open(AUDIT_ADMIN_SESSION, '/panel/auditoria');
    expect(sidebarLabels(el)).toEqual([
      'Agenda',
      'Procedimientos',
      'Personal',
      'Reportes',
      'Auditoría',
      'Configuración de la clínica',
      'Sitio web',
    ]);
    expect(el.querySelector('app-audit-log-page')).not.toBeNull();
    const icons = sectionIcons(el, 'Panel');
    expect(new Set(icons.values()).size).toBe(icons.size);
  });

  it('CP-RF17-04: hides «Auditoría» from a session without the permission', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    expect(sidebarLabels(el)).not.toContain('Auditoría');
  });

  it('CP-RF17-04: sends a non-administrator away from the audit route', async () => {
    await open(ASSISTANT_SESSION, '/panel/auditoria');
    const router = TestBed.inject(Router);
    expect(router.url).toBe('/acceso-denegado?ruta=%2Fpanel%2Fauditoria');
  });

  // E5/#10: the two administrative sections were the only ones without a mark, so the
  // menu read as if they belonged to another group.
  it('#10: every section of the sidebar carries its own icon, «Procedimientos» and «Personal» included', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    for (const label of ['Panel', 'Secciones del panel (móvil)']) {
      const nav = el.querySelector(`nav[aria-label="${label}"]`) as HTMLElement;
      const links = Array.from(nav.querySelectorAll('a'));
      // Exactly one decorative mark per entry: the icon never becomes part of the label.
      expect(
        links.map((link) => link.querySelectorAll('svg[aria-hidden="true"]').length),
      ).toEqual(links.map(() => 1));
      const procedures = links.find((link) => text(link) === 'Procedimientos') as HTMLElement;
      const staff = links.find((link) => text(link) === 'Personal') as HTMLElement;
      expect(procedures.querySelector('svg')).not.toBeNull();
      expect(staff.querySelector('svg')).not.toBeNull();
    }
  });

  it('labels the sidebar and the phone navigation differently', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const labels = Array.from(el.querySelectorAll('nav')).map((nav) =>
      nav.getAttribute('aria-label'),
    );
    expect(labels).toContain('Panel');
    expect(labels).toContain('Secciones del panel (móvil)');
    expect(labels).not.toContain('Secciones del panel');
  });

  it('offers a skip link into the main content', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const skip = el.querySelector('a[href="#contenido"]') as HTMLAnchorElement;
    expect(skip).not.toBeNull();
    expect(text(skip)).toBe('Saltar al contenido');
    expect(el.querySelector('main#contenido')).not.toBeNull();
  });

  // The desktop sidebar groups the sections the role may open and drops empty groups.
  it('groups the sidebar sections and omits the groups an administrator cannot use', async () => {
    const el = await open(AUDIT_ADMIN_SESSION, '/panel/auditoria');
    expect(sidebarGroups(el)).toEqual(['Operación', 'Análisis', 'Clínica']);
    expect(sidebar(el).tagName).toBe('NAV');
    expect(sidebar(el).getAttribute('aria-label')).toBe('Panel');
  });

  it('shows fewer sections and no empty group to a role without administrative permissions', async () => {
    const restricted: Session = {
      ...ASSISTANT_SESSION,
      permissions: ['agenda:ver_todas'],
    };
    const el = await open(restricted, '/panel/agenda');
    expect(sidebarLabels(el)).toEqual(['Agenda']);
    expect(sidebarGroups(el)).toEqual(['Operación']);
  });

  it('marks the current section in the sidebar with aria-current', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const reportes = Array.from(sidebar(el).querySelectorAll('a')).find(
      (a) => text(a) === 'Reportes',
    ) as HTMLElement;
    reportes.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    const active = sidebar(el).querySelector('a[aria-current="page"]') as HTMLElement;
    expect(text(active)).toBe('Reportes');
    expect(active.getAttribute('href')).toBe('/panel/reportes');
    expect(active.className).toContain('text-primary');
  });

  it('collapses the sidebar to icons, persists the choice and expands it back', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const nav = sidebar(el);
    let toggle = nav.querySelector('button') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-label')).toBe('Contraer menú');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    const agendaLabel = () =>
      (Array.from(nav.querySelectorAll('a')).find((a) => text(a) === 'Agenda') as HTMLElement)
        .querySelector('span') as HTMLElement;
    expect(agendaLabel().className).not.toContain('sr-only');
    expect(nav.querySelector('h2')).not.toBeNull();

    toggle.click();
    harness.detectChanges();

    toggle = nav.querySelector('button') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-label')).toBe('Expandir menú');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(agendaLabel().className).toContain('sr-only');
    // The group headings go with the labels; the icons and their accessible names stay.
    expect(nav.querySelector('h2')).toBeNull();
    expect(window.localStorage.getItem('staff.sidebar.collapsed')).toBe('true');

    toggle.click();
    harness.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(window.localStorage.getItem('staff.sidebar.collapsed')).toBe('false');
  });

  it('restores a collapsed sidebar from localStorage', async () => {
    window.localStorage.setItem('staff.sidebar.collapsed', 'true');
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const toggle = sidebar(el).querySelector('button') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    const agendaLabel = (Array.from(sidebar(el).querySelectorAll('a')).find(
      (a) => text(a) === 'Agenda',
    ) as HTMLElement).querySelector('span') as HTMLElement;
    expect(agendaLabel.className).toContain('sr-only');
  });

  it('hides the sidebar below lg and leaves the phone bar in charge', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    try {
      const el = await open(ASSISTANT_SESSION, '/panel/agenda');
      expect(el.querySelector('nav[aria-label="Panel"]')).toBeNull();
      expect(
        el.querySelector('nav[aria-label="Secciones del panel (móvil)"]'),
      ).not.toBeNull();
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
    }
  });

  it('keeps only the notifications bell in the desktop header', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const header = el.querySelector('header') as HTMLElement;
    expect(header.querySelector('app-onboarding-indicator')).not.toBeNull();
    // The clinic open/closed pill left the header, and so did the avatar chip.
    expect(header.querySelector('[data-testid="clinic-status"]')).toBeNull();
    expect(header.querySelector('app-staff-user-menu')).toBeNull();
    // The profile lives at the bottom of the sidebar now.
    expect(el.querySelector('aside app-staff-user-menu')).not.toBeNull();
  });

  it('shows the clinic mark at the top of the collapsed sidebar', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    (sidebar(el).querySelector('button') as HTMLButtonElement).click();
    harness.detectChanges();

    const mark = el.querySelector('aside [data-testid="sidebar-clinic-mark"]') as HTMLElement;
    expect(mark).not.toBeNull();
    // No clinic is configured here, so the mark falls back to the initials in the
    // brand-coloured circle instead of a logo image.
    expect(text(mark)).toBe('A');
    expect(mark.className).toContain('bg-primary');
    expect(mark.querySelector('img')).toBeNull();
  });

  it('animates the sidebar width while honouring the reduced-motion preference', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const aside = el.querySelector('aside') as HTMLElement;
    expect(aside.className).toContain('transition-[width]');
    expect(aside.className).toContain('duration-200');
    expect(aside.className).toContain('motion-reduce:transition-none');
  });

  it('no longer paints the desktop section links in the header', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    expect(el.querySelector('header nav[aria-label="Secciones del panel"]')).toBeNull();
    expect(sidebarLabels(el).length).toBeGreaterThan(0);
  });

  // CP-RNF01-02: measured in Chromium 360×640 the old inline mobile bar was 471px wide
  // (474px in Firefox) and pushed the whole page sideways. jsdom has no layout, so this
  // pins the structural contract that keeps it inside the viewport: one equal-width row,
  // the icon stacked over a 13px label that fills its cell.
  it('CP-RNF01-02: el menú móvil reparte las cuatro secciones sin desbordar a 360 px', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const nav = el.querySelector('nav[aria-label="Secciones del panel (móvil)"]') as HTMLElement;
    expect(nav).not.toBeNull();
    expect(nav.className).toContain('flex');

    const links = Array.from(nav.querySelectorAll('a')) as HTMLAnchorElement[];
    expect(links.map((a) => text(a))).toEqual([
      'Agenda',
      'Reportes',
      'Procedimientos',
      'Personal',
    ]);
    for (const link of links) {
      // Every item fills its cell instead of sizing the row from its label.
      expect(link.className).toContain('flex-1');
      expect(link.className).toContain('min-w-0');
      expect(link.className).toContain('min-h-16');
      // Tab labels are the one place the 13px floor gives way: four equal cells at
      // 360px leave 82px, and «Procedimientos» needs 98px at 13px.
      const label = link.querySelector('span') as HTMLElement;
      expect(label.className).toContain('text-[0.6875rem]');
      expect(label.className).toContain('tracking-tight');
      expect(label.className).toContain('w-full');
    }
  });

  it('wraps the phone bar in pairs when a fifth section does not fit', async () => {
    // Owner who also attends patients and reads the reports: five working sections.
    const fiveSections: Session = {
      ...BOTH_SESSION,
      permissions: [...BOTH_SESSION.permissions, 'reportes:ver'],
    };
    const el = await open(fiveSections, '/panel/agenda');
    const nav = el.querySelector('nav[aria-label="Secciones del panel (móvil)"]') as HTMLElement;

    // Five labels never fit one 360px row, so the bar falls back to two paired rows
    // instead of cutting «Procedimientos» with an ellipsis.
    expect(nav.className).toContain('grid');
    expect(nav.className).toContain('grid-cols-2');
    expect(nav.className).toContain('last-child:nth-child(odd)');
    expect(Array.from(nav.querySelectorAll('a')).map((a) => text(a))).toEqual([
      'Agenda',
      'Mi agenda',
      'Reportes',
      'Procedimientos',
      'Personal',
    ]);
  });

  // CP-RNF01-02: the footer prints the clinic name and address returned by the API. Without
  // min-w-0 the flex item cannot shrink below its content, so a long unbreakable address
  // widened the page at 360px.
  it('CP-RNF01-02: el pie parte el nombre y la dirección de la clínica', async () => {
    const el = await open(ASSISTANT_SESSION, '/panel/agenda');
    const footer = el.querySelector('footer') as HTMLElement;
    const line = footer.querySelector('span') as HTMLElement;
    expect(line.className).toContain('min-w-0');
    expect(line.className).toContain('break-words');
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
    // The logo mark keeps its size; the product name is what truncates.
    const logoMarks = Array.from(brand.querySelectorAll('app-logo img'));
    expect(logoMarks.map((img) => img.className.includes('shrink-0'))).toEqual([true]);
    const wordmark = Array.from(brand.querySelectorAll('app-logo span.truncate')).map((span) =>
      text(span),
    );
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

  // The list of a phone wants the 71px of the bar back while it is being read; the
  // switcher returns as soon as the thumb pulls up, so it is never out of reach.
  describe('phone bar and scroll', () => {
    function setViewport(width: number): void {
      Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
    }

    function scrollTo(y: number): void {
      Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
      window.dispatchEvent(new Event('scroll'));
      harness.detectChanges();
    }

    const nav = (el: HTMLElement) =>
      el.querySelector('nav[aria-label="Secciones del panel (móvil)"]') as HTMLElement;

    afterEach(() => {
      setViewport(1024);
      Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    });

    // «Auditoría» belongs to the account menu on a phone: the bar keeps the four sections
    // the day is worked from, and the log is one tap away behind the avatar.
    it('leaves «Auditoría» out of the phone bar and inside the account menu', async () => {
      setViewport(390);
      const el = await open(AUDIT_ADMIN_SESSION, '/panel/agenda');

      expect(Array.from(nav(el).querySelectorAll('a')).map((a) => text(a))).toEqual([
        'Agenda',
        'Reportes',
        'Procedimientos',
        'Personal',
      ]);

      openAccountMenu(el);
      expect(
        Array.from(el.querySelectorAll('[role="menuitem"]')).map((item) => text(item as HTMLElement)),
      ).toEqual(['Mi perfil', 'Auditoría', 'Configuración de la clínica', 'Cerrar sesión']);
    });

    it('tucks the phone bar away on the way down and brings it back on the way up', async () => {
      setViewport(390);
      const el = await open(ASSISTANT_SESSION, '/panel/agenda');
      const bar = nav(el);
      expect(bar.className).toContain('max-h-20');

      scrollTo(400);
      expect(bar.className).toContain('max-h-0');
      expect(bar.getAttribute('inert')).toBe('');
      // The bar keeps its own height, so the collapse is animated instead of jumping.
      expect(bar.className).toContain('transition-[max-height]');

      scrollTo(600);
      expect(bar.className).toContain('max-h-0');

      scrollTo(500);
      expect(bar.className).toContain('max-h-20');
      expect(bar.getAttribute('inert')).toBeNull();

      // A shaky finger is not a scroll.
      scrollTo(504);
      expect(bar.className).toContain('max-h-20');

      scrollTo(900);
      expect(bar.className).toContain('max-h-0');
      // Near the top the bar is always there.
      scrollTo(8);
      expect(bar.className).toContain('max-h-20');
    });

    it('never moves the header bar of a wide window', async () => {
      setViewport(1440);
      const el = await open(ASSISTANT_SESSION, '/panel/agenda');
      const bar = nav(el);

      scrollTo(400);
      expect(bar.className).toContain('max-h-20');
      expect(bar.getAttribute('inert')).toBeNull();
    });

    // Collapsing the bar shortens the document, and a browser sitting near the bottom
    // pulls `scrollY` back: read as a scroll, that pull would reopen the bar forever.
    it('ignores the scroll its own collapse causes', async () => {
      let resized: (() => void) | null = null;
      class FakeResizeObserver {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe(): void {}
        disconnect(): void {}
      }
      const original = (window as unknown as { ResizeObserver?: unknown }).ResizeObserver;
      (window as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeResizeObserver;
      try {
        setViewport(390);
        const el = await open(ASSISTANT_SESSION, '/panel/agenda');
        const bar = nav(el);

        scrollTo(400);
        expect(bar.className).toContain('max-h-0');

        // The bar is collapsing: the pull the browser adds is not a thumb.
        (resized as unknown as () => void)();
        scrollTo(260);
        expect(bar.className).toContain('max-h-0');

        // Once the bar has settled, the next scroll is read again.
        await new Promise((resolve) => setTimeout(resolve, 200));
        scrollTo(80);
        expect(bar.className).toContain('max-h-20');
      } finally {
        (window as unknown as { ResizeObserver?: unknown }).ResizeObserver = original;
      }
    });
  });
});
