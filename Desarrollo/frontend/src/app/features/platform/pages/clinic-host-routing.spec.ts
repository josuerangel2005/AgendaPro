/**
 * @vitest-environment-options {"url": "http://villadent.localhost/"}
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
import { CLINIC_NOT_FOUND_PATH } from '../../../core/clinic/clinic-availability.guard';
import { ClinicConfig, ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { Session } from '../../../core/models';
import { createFakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { ASSISTANT_SESSION } from '../../../shared/testing/session';
import { settle, text } from '../../../shared/testing/dom';

// The lazy components of the routes opened here, loaded up front so a navigation resolves
// within the harness instead of waiting on a dynamic import (same style as `staff-pages.spec`).
import '../../public/pages/clinic-not-found-page';
import '../../staff/pages/login-page';
import './platform-clinics-page';

const PLATFORM_SESSION: Session = {
  email: 'plataforma@agendapro.co',
  name: 'Administración de la plataforma',
  role: 'Plataforma',
  roles: ['Plataforma'],
  permissions: [],
  userId: '1',
  token: 'test-token-platform',
};

const VILLADENT_CONFIG: ClinicConfig = {
  slug: 'villadent',
  name: 'Centro Odontológico Villadent',
  shortName: 'Villadent',
  address: 'Cra. 10 #21-14, Villa del Rosario',
  phone: '+57 314 4223133',
  whatsapp: '+57 314 4223133',
  timeZone: 'America/Bogota',
  countryCode: 'CO',
  schedule: [{ dayOfWeek: 1, shifts: [{ name: 'Mañana', start: '08:00', end: '12:00' }] }],
  branding: {
    logoUrl: null,
    primaryColor: '#0f766e',
    accentColor: '#0f766e',
    siteDescription: 'Odontología familiar.',
  },
  gallery: [],
  privacyPolicy: 'Tus datos se usan solo para gestionar la cita.',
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

const CLINIC_API = { platformClinics: vi.fn(async () => [VILLADENT_ROW]) };

/**
 * The clinic side of T7: a clinic host keeps loading its clinic, an unknown one keeps
 * showing «Clínica no encontrada.», and the platform screens stay behind the platform role.
 * This file runs on `villadent.localhost`, a clinic host, with the real service and routes.
 */
describe('clinic host routing', () => {
  let http: HttpTestingController;

  function boot(session: Session | null): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeStore(createFakeStore({ session })),
        { provide: ClinicApi, useValue: CLINIC_API },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }

  /** Runs the load the app initializer performs and answers it like the API would. */
  async function loadClinic(config: ClinicConfig | null): Promise<void> {
    const pending = TestBed.inject(ClinicConfigService).load();
    const request = http.expectOne('/api/v1/public/clinic');
    if (config) {
      request.flush(config);
    } else {
      request.flush({ code: 'clinic_not_found' }, { status: 404, statusText: 'Not Found' });
    }
    await pending;
  }

  async function open(url: string): Promise<HTMLElement> {
    // Straight to the target route: the landing page of a clinic host renders charts and
    // is not what this file is about.
    const harness = await RouterTestingHarness.create(url);
    await settle();
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    return harness.routeNativeElement as HTMLElement;
  }

  it('keeps loading the clinic of a clinic host', async () => {
    boot(ASSISTANT_SESSION);
    await loadClinic(VILLADENT_CONFIG);

    const el = await open('/ingreso');
    expect(TestBed.inject(ClinicConfigService).status()).toBe('ready');
    expect(TestBed.inject(ClinicConfigService).clinic()?.name).toBe(
      'Centro Odontológico Villadent',
    );
    expect(TestBed.inject(Router).url).toBe('/ingreso');
    expect(text(el)).toContain('Ingreso del personal');
  });

  it('keeps the platform screens behind the platform role on a clinic host', async () => {
    boot(ASSISTANT_SESSION);
    await loadClinic(VILLADENT_CONFIG);

    const el = await open('/plataforma');
    expect(TestBed.inject(Router).url).toContain('/acceso-denegado');
    expect(text(el)).toContain('Acceso denegado');
    expect(text(el)).toContain('(/plataforma)');
  });

  it('still shows «Clínica no encontrada.» for an unknown clinic on a clinic host', async () => {
    boot(PLATFORM_SESSION);
    await loadClinic(null);

    const el = await open('/plataforma');
    expect(TestBed.inject(Router).url).toBe(`/${CLINIC_NOT_FOUND_PATH}`);
    expect(text(el)).toContain('Clínica no encontrada.');
    expect(text(el)).not.toContain('Clínicas de la plataforma');
  });
});
