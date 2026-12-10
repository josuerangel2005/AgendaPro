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
});
