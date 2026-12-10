import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ClinicConfig, ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { CLOCK, SESSION_STORAGE } from '../../../core/services/tokens';
import { text } from '../../../shared/testing/dom';
import { createFakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { ASSISTANT_SESSION, memoryStorage } from '../../../shared/testing/session';
import { StaffSidebar } from './staff-sidebar';

const NOW = new Date(2026, 9, 14, 9, 10);

/** The public brand of the clinic the sidebar reads (S7). */
const PUBLIC_CLINIC: ClinicConfig = {
  slug: 'villadent',
  name: 'Centro Odontológico Villadent',
  shortName: 'Villadent',
  address: 'Cra. 10 #21-14, Villa del Rosario, Norte de Santander, Colombia',
  phone: '+57 314 4223133',
  whatsapp: '+57 314 4223133',
  timeZone: 'America/Bogota',
  countryCode: 'CO',
  schedule: [{ dayOfWeek: 1, shifts: [{ name: 'Mañana', start: '08:00', end: '12:00' }] }],
  branding: {
    logoUrl: 'https://res.cloudinary.com/agendapro/villadent.png',
    primaryColor: '#0f766e',
    accentColor: '#0f766e',
    siteDescription: 'Odontología familiar en Villa del Rosario.',
  },
  gallery: [],
  privacyPolicy: 'Tus datos se usan solo para gestionar la cita.',
};

/**
 * Approximates axe's `label-content-name-mismatch` check: an element's accessible name must
 * contain the text a sighted user reads. Text hidden with `aria-hidden` still paints, so it
 * counts as visible; only screen-reader-only text is excluded from both sides.
 */
function accessibleNameAndVisibleText(el: HTMLElement): { name: string; visible: string } {
  const ariaLabel = el.getAttribute('aria-label')?.trim();
  const full = el.cloneNode(true) as HTMLElement;
  const painted = el.cloneNode(true) as HTMLElement;
  painted.querySelectorAll('.sr-only').forEach((node) => node.remove());
  const visible = text(painted);
  return { name: ariaLabel ? ariaLabel : text(full), visible };
}

describe('StaffSidebar', () => {
  let config: WritableSignal<ClinicConfig | null>;

  /**
   * Mounts the sidebar against a writable copy of the shared brand, the same signal the
   * page patches: changing it here is what a real Configuración edit does without a reload.
   */
  function mount(collapsed = false) {
    window.localStorage.clear();
    if (collapsed) window.localStorage.setItem('staff.sidebar.collapsed', 'true');
    config = signal<ClinicConfig | null>(PUBLIC_CLINIC);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideFakeStore(createFakeStore({ session: ASSISTANT_SESSION })),
        { provide: CLOCK, useValue: () => new Date(NOW) },
        { provide: SESSION_STORAGE, useValue: memoryStorage(ASSISTANT_SESSION) },
        { provide: ClinicConfigService, useValue: { clinic: config.asReadonly() } },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(StaffSidebar);
    fixture.detectChanges();
    return fixture;
  }

  it('follows the shared logo in the collapsed mark and falls back to the initials', () => {
    const fixture = mount(true);
    const el = fixture.nativeElement as HTMLElement;
    const mark = () => el.querySelector('[data-testid="sidebar-clinic-mark"]') as HTMLElement;

    expect((mark().querySelector('img') as HTMLImageElement).src).toBe(
      PUBLIC_CLINIC.branding.logoUrl,
    );

    config.set({ ...PUBLIC_CLINIC, branding: { ...PUBLIC_CLINIC.branding, logoUrl: null } });
    fixture.detectChanges();

    expect(mark().querySelector('img')).toBeNull();
    expect(text(mark())).toBe('V');
  });

  it('follows the shared brand in the expanded header without a reload', () => {
    const fixture = mount();
    const el = fixture.nativeElement as HTMLElement;
    const mark = () => el.querySelector('[data-testid="sidebar-clinic-mark"]') as HTMLElement;

    expect((mark().querySelector('img') as HTMLImageElement).src).toBe(
      PUBLIC_CLINIC.branding.logoUrl,
    );
    expect(text(el)).toContain('Villadent');
    expect(text(el)).toContain('Panel del personal');

    config.set({
      ...PUBLIC_CLINIC,
      shortName: 'Clínica Nueva',
      branding: { ...PUBLIC_CLINIC.branding, logoUrl: null },
    });
    fixture.detectChanges();

    expect(text(el)).toContain('Clínica Nueva');
    expect(text(el)).toContain('Panel del personal');
    expect(mark().querySelector('img')).toBeNull();
    expect(text(mark()).length).toBeGreaterThan(0);
  });

  it('CP-RNF02-02: the expanded brand link names itself with the text it shows', () => {
    const fixture = mount();
    const el = fixture.nativeElement as HTMLElement;
    const brand = el.querySelector('[data-testid="sidebar-brand-link"]') as HTMLAnchorElement;

    expect(brand).not.toBeNull();
    const { name, visible } = accessibleNameAndVisibleText(brand);
    expect(visible).toContain('Villadent');
    expect(visible).toContain('Panel del personal');
    expect(name).toContain(visible);
  });

  it('CP-RNF02-02: the collapsed brand link names the initials it shows', () => {
    const fixture = mount(true);
    const el = fixture.nativeElement as HTMLElement;
    const brand = el.querySelector('[data-testid="sidebar-brand-link"]') as HTMLAnchorElement;
    const mark = () => el.querySelector('[data-testid="sidebar-clinic-mark"]') as HTMLElement;

    expect(brand).not.toBeNull();
    // With a logo the mark paints no text, so the plain name stands.
    expect(accessibleNameAndVisibleText(brand)).toEqual({
      name: 'Villadent, ir al inicio',
      visible: '',
    });

    // The initials fallback paints text, so the name must repeat it.
    config.set({ ...PUBLIC_CLINIC, branding: { ...PUBLIC_CLINIC.branding, logoUrl: null } });
    fixture.detectChanges();

    const { name, visible } = accessibleNameAndVisibleText(brand);
    expect(text(mark())).toBe('V');
    expect(visible).toBe('V');
    expect(name).toContain(visible);
  });
});
