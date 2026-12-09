import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { provideRouter, Router, Routes, TitleStrategy } from '@angular/router';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { appConfig } from './app.config';
import { ClinicTitleStrategy } from './core/clinic/clinic-title-strategy';
import {
  CLINIC_ACCENT_FOREGROUND_PROPERTY,
  CLINIC_ACCENT_PROPERTY,
  CLINIC_PRIMARY_PROPERTY,
  NEUTRAL_DESCRIPTION,
  NEUTRAL_TITLE,
} from './core/clinic/clinic-branding';
import { ClinicConfig, ClinicStatus } from './core/clinic/clinic-config.service';
import { PUBLIC_ROUTES } from './features/public/public.routes';
import { PLATFORM_ROUTES } from './features/platform/platform.routes';
import { STAFF_ROUTES } from './features/staff/staff.routes';
import { provideFakeClinicConfig, VILLADENT } from './shared/testing/clinic-config.fixture';
import { App } from './app';
import { settle } from './shared/testing/dom';

/** A clinic whose colour is a bright yellow: 1.35:1 against white, far under AA. */
const LOW_CONTRAST: ClinicConfig = {
  ...VILLADENT,
  branding: { ...VILLADENT.branding, primaryColor: '#facc15' },
};

/**
 * Two of the titles the app ships, so the tab is exercised through the router: the shell
 * no longer writes it alone, and a navigation must not lose the clinic of the host.
 */
@Component({ selector: 'app-title-probe', template: '' })
class TitleProbe {}

const TITLE_ROUTES: Routes = [
  { path: '', component: TitleProbe, title: 'AgendaPro' },
  { path: 'panel', component: TitleProbe, title: 'Panel del personal · AgendaPro' },
];

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(TITLE_ROUTES),
        // The strategy the app itself registers; it is the only writer of the tab.
        { provide: TitleStrategy, useClass: ClinicTitleStrategy },
        provideFakeClinicConfig(),
      ],
    }).compileComponents();
  });

  // The shell writes on the shared jsdom document: leave nothing behind for another file.
  afterEach(() => {
    document.documentElement.style.removeProperty(CLINIC_PRIMARY_PROPERTY);
    document.documentElement.style.removeProperty(CLINIC_ACCENT_PROPERTY);
    document.documentElement.style.removeProperty(CLINIC_ACCENT_FOREGROUND_PROPERTY);
    document.querySelector('meta[name="description"]')?.remove();
    document
      .head
      .querySelectorAll('link[data-test="seeded-favicon"]')
      .forEach((link) => link.remove());
  });

  /** Seeds the neutral icon links `index.html` ships, so the shell has something to replace. */
  function seedFaviconLinks(): void {
    for (const rel of ['icon', 'apple-touch-icon']) {
      const link = document.createElement('link');
      link.rel = rel;
      link.href = `brand/neutral-${rel}.png`;
      link.dataset['test'] = 'seeded-favicon';
      document.head.appendChild(link);
    }
  }

  function faviconHrefs(rel: string): (string | null)[] {
    return [...document.head.querySelectorAll<HTMLLinkElement>(`link[rel="${rel}"]`)]
      .filter((link) => link.dataset['test'] === 'seeded-favicon')
      .map((link) => link.getAttribute('href'));
  }

  function render(clinic: ClinicConfig | null = VILLADENT, status?: ClinicStatus): HTMLElement {
    TestBed.configureTestingModule({ providers: [provideFakeClinicConfig(clinic, status)] });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function description(): string | null {
    return document.querySelector('meta[name="description"]')?.getAttribute('content') ?? null;
  }

  /** Navigates and lets the router and the title strategy settle. */
  async function navigate(url: string): Promise<void> {
    await TestBed.inject(Router).navigateByUrl(url);
    TestBed.tick();
  }

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render a router outlet', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    await settle();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).not.toBeNull();
  });

  it('names the page and the description after the clinic that answered (S7)', async () => {
    render();
    await navigate('/');
    expect(document.title).toBe('Centro Odontológico Villadent · AgendaPro');
    expect(description()).toBe('Odontología familiar en Villa del Rosario.');
  });

  /**
   * The defect this test was born from: the clinic name was written once and the router
   * put the static route title back on every navigation, so every host ended as
   * «AgendaPro». The tab now names the clinic of the host and the route it is on.
   */
  it('keeps the clinic of the host in the tab across navigations (S7)', async () => {
    render();
    await navigate('/');
    expect(document.title).toBe('Centro Odontológico Villadent · AgendaPro');

    await navigate('/panel');
    expect(document.title).toBe(
      'Panel del personal · Centro Odontológico Villadent · AgendaPro',
    );
  });

  it('applies the clinic colour as a custom property on the root (S7)', () => {
    render();
    expect(document.documentElement.style.getPropertyValue(CLINIC_PRIMARY_PROPERTY)).toBe('#0f766e');
  });

  it('CP-RNF02-03: applies the accent pair on the root', () => {
    render();
    expect(document.documentElement.style.getPropertyValue(CLINIC_ACCENT_PROPERTY)).toBe('#0f766e');
    expect(document.documentElement.style.getPropertyValue(CLINIC_ACCENT_FOREGROUND_PROPERTY)).toBe(
      '#ffffff',
    );
  });

  it('CP-RNF02-03: removes the accent pair when it fails contrast', () => {
    render({
      ...VILLADENT,
      branding: { ...VILLADENT.branding, accentColor: '#7d7d7d' },
    });
    expect(document.documentElement.style.getPropertyValue(CLINIC_ACCENT_PROPERTY)).toBe('');
    expect(document.documentElement.style.getPropertyValue(CLINIC_ACCENT_FOREGROUND_PROPERTY)).toBe(
      '',
    );
  });

  it('keeps the default palette when the clinic colour misses WCAG AA against white (S7)', async () => {
    render(LOW_CONTRAST);
    await navigate('/');
    expect(document.documentElement.style.getPropertyValue(CLINIC_PRIMARY_PROPERTY)).toBe('');
    // The name still comes from the clinic: only the colour is refused.
    expect(document.title).toBe('Centro Odontológico Villadent · AgendaPro');
  });

  it('keeps the neutral brand when no clinic answered', async () => {
    render(null);
    await navigate('/');
    expect(document.title).toBe(NEUTRAL_TITLE);
    expect(description()).toBe(NEUTRAL_DESCRIPTION);
    expect(document.documentElement.style.getPropertyValue(CLINIC_PRIMARY_PROPERTY)).toBe('');
  });

  it('uses the product header mark as the favicon of the product page only (S7)', () => {
    seedFaviconLinks();
    render(null, 'product');
    expect(faviconHrefs('icon')).toEqual(['brand/agendapro-mark.png']);
    expect(faviconHrefs('apple-touch-icon')).toEqual(['brand/agendapro-mark.png']);
  });

  it('keeps a clinic favicon instead of the product mark on a clinic host (S7)', () => {
    seedFaviconLinks();
    const clinicIcon = 'https://res.cloudinary.com/agendapro/villadent.ico';
    render({
      ...VILLADENT,
      branding: { ...VILLADENT.branding, faviconUrl: clinicIcon },
    });
    expect(faviconHrefs('icon')).toEqual([clinicIcon]);
    expect(faviconHrefs('apple-touch-icon')).toEqual(['brand/neutral-apple-touch-icon.png']);
  });

  /**
   * A route `title` is written on every navigation, after this shell has named the page
   * after the clinic, so a clinic name baked into it would put Villadent back in the tab
   * of every other host. The titles stay descriptive and neutral: the clinic names the
   * page from here, once its configuration arrived.
   */
  it('keeps every route title neutral, naming only the product (S7)', () => {
    const titles = [...PUBLIC_ROUTES, ...STAFF_ROUTES, ...PLATFORM_ROUTES]
      .map((route) => route.title)
      .filter((title): title is string => typeof title === 'string');
    expect(titles).toEqual([
      'AgendaPro',
      'Agendar cita · AgendaPro',
    'Tu cita · AgendaPro',
    'Política de privacidad · AgendaPro',
    'Verificar correo',
      'Ingreso del personal · AgendaPro',
      'Recuperar contraseña · AgendaPro',
      'Restablecer contraseña · AgendaPro',
      'Cambiar contraseña temporal · AgendaPro',
      'Acceso denegado · AgendaPro',
      'Panel del personal · AgendaPro',
      'Plataforma · AgendaPro',
    ]);
  });

  it('ships the neutral title and description in index.html, naming no clinic (S7)', () => {
    const html = readFileSync(join(resolve(process.cwd()), 'src/index.html'), 'utf8');
    expect(html).toContain(`<title>${NEUTRAL_TITLE}</title>`);
    expect(html).toContain(`content="${NEUTRAL_DESCRIPTION}"`);
    // Crawlers that do not run JS see the neutral brand, never a clinic's neighbour.
    expect(html.match(/villadent/gi) ?? []).toHaveLength(0);
  });
});

describe('app configuration', () => {
  /** The wiring is the fix: a strategy that is not registered is never asked to name the tab. */
  it('gives the router the clinic title strategy as the writer of the tab (S7)', () => {
    TestBed.configureTestingModule({ providers: [appConfig.providers] });
    expect(TestBed.inject(TitleStrategy)).toBeInstanceOf(ClinicTitleStrategy);
  });
});
