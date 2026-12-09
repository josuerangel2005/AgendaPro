/**
 * @vitest-environment-options {"url": "http://admin.localhost/"}
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { routes } from '../../../app.routes';
import { ClinicApi } from '../../../core/api/clinic-api';
import { PlatformClinicDto } from '../../../core/api/api.types';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { CLOCK } from '../../../core/services/tokens';
import { Session } from '../../../core/models';
import { createFakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { settle, text } from '../../../shared/testing/dom';

// The lazy components of the two routes opened here, loaded up front so the navigation
// resolves within the harness instead of waiting on a dynamic import.
import '../../public/pages/booking-page';
import '../../public/pages/landing-page';
import '../../staff/pages/login-page';
import './platform-clinics-page';

/** The platform administrator: the only role the platform screens accept (S8). */
const PLATFORM_SESSION: Session = {
  email: 'plataforma@agendapro.co',
  name: 'Administración de la plataforma',
  role: 'Plataforma',
  roles: ['Plataforma'],
  permissions: [],
  userId: '1',
  token: 'test-token-platform',
};

const VILLADENT_ROW: PlatformClinicDto = {
  id: 1,
  slug: 'villadent',
  name: 'Centro Odontológico Villadent',
  shortName: 'Villadent',
  timeZone: 'America/Bogota',
  countryCode: '57',
  active: true,
  customDomain: null,
  invitationDelivered: true,
  deletedAt: null,
  plan: 'PRO',
  planExpiresOn: null,
};

/** Only the list is reached here; the other platform endpoints have their own spec. */
const CLINIC_API = { platformClinics: vi.fn(async () => [VILLADENT_ROW]) };

/**
 * The platform host in a browser (S8, T7). This file runs on `admin.localhost`, the host
 * the API reserves for the platform panel, and every provider is the real one, so the path
 * from `location.hostname` to the screen is the one the browser takes. The defect pinned
 * here: the app asked the API for a clinic, the API answered 404 on purpose, and the
 * availability guard sent every screen — `/plataforma` and `/ingreso` included — to
 * «Clínica no encontrada.».
 */
describe('platform host routing', () => {
  function boot(session: Session | null): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CLOCK, useValue: () => new Date(2026, 9, 14, 9, 10) },
        provideFakeStore(createFakeStore({ session })),
        // `ClinicApi` is the interface of the platform list; `ClinicConfigService` keeps
        // its own real HTTP client, so a clinic call would reach the test backend.
        { provide: ClinicApi, useValue: CLINIC_API },
      ],
    });
  }

  async function open(url: string): Promise<HTMLElement> {
    const harness = await RouterTestingHarness.create(url);
    await settle();
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    return harness.routeNativeElement as HTMLElement;
  }

  it('S8: asks for no clinic on the platform host', async () => {
    boot(PLATFORM_SESSION);
    await expect(TestBed.inject(ClinicConfigService).load()).resolves.toBeNull();
    // The API answers 404 for a clinic on this host by design, so the app must not ask.
    TestBed.inject(HttpTestingController).expectNone('/api/v1/public/clinic');
    expect(TestBed.inject(ClinicConfigService).status()).toBe('platform');
    expect(TestBed.inject(ClinicConfigService).clinic()).toBeNull();
    TestBed.inject(HttpTestingController).verify();
  });

  it('S8: opens the platform screens on the platform host, where no clinic exists', async () => {
    boot(PLATFORM_SESSION);
    await TestBed.inject(ClinicConfigService).load();

    const el = await open('/plataforma');
    expect(TestBed.inject(Router).url).toBe('/plataforma');
    expect(text(el)).toContain('Clínicas de la plataforma');
    expect(text(el)).toContain('Centro Odontológico Villadent');
  });

  it('S8: opens the login on the platform host, where the platform user signs in', async () => {
    boot(null);
    await TestBed.inject(ClinicConfigService).load();

    const el = await open('/ingreso');
    expect(TestBed.inject(Router).url).toBe('/ingreso');
    expect(text(el)).toContain('Ingreso del personal');
    expect(el.querySelector('#login-email')).not.toBeNull();
  });

  // The platform host is the operator's, not a clinic's: the patient site must never
  // render there, because «Agenda tu cita en 2 minutos» sells nothing to an operator and
  // a booking flow has no business running on the host that holds the panel.
  it('S8: the root of the platform host opens the panel, never the patient site', async () => {
    boot(PLATFORM_SESSION);
    await TestBed.inject(ClinicConfigService).load();

    const el = await open('/');
    expect(TestBed.inject(Router).url).toBe('/plataforma');
    expect(text(el)).toContain('Clínicas de la plataforma');
    expect(text(el)).not.toContain('Agenda tu cita en 2 minutos');
  });

  it('S8: the root of the platform host without a session lands on the sign-in', async () => {
    boot(null);
    await TestBed.inject(ClinicConfigService).load();

    const el = await open('/');
    expect(TestBed.inject(Router).url).toBe('/ingreso');
    expect(text(el)).toContain('Ingreso del personal');
  });

  it('S8: the public booking routes do not render on the platform host', async () => {
    boot(null);
    await TestBed.inject(ClinicConfigService).load();

    const el = await open('/agendar');
    expect(TestBed.inject(Router).url).not.toBe('/agendar');
    expect(text(el)).not.toContain('Elige tu horario');
  });
});
