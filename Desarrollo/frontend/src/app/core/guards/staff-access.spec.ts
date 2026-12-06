import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { ApiError } from '../api/api-error';
import { Session } from '../models';
import { AppStore } from '../services/app-store.service';
import { CLOCK, SESSION_STORAGE } from '../services/tokens';
import { settle } from '../../shared/testing/dom';
import { ASSISTANT_SESSION, DENTIST_SESSION, memoryStorage, SESSION_KEY } from '../../shared/testing/session';
import { landingPathFor } from './staff-access';

// Eager imports so the lazy routes resolve quickly.
import '../../features/platform/pages/platform-clinics-page';
import '../../features/staff/layout/staff-shell';
import '../../features/staff/pages/agenda-page';
import '../../features/staff/pages/my-agenda-page';
import '../../features/staff/pages/reports-page';
import '../../features/staff/pages/login-page';
import '../../features/staff/pages/access-denied-page';

const NOW = new Date(2026, 9, 14, 9, 10);

/** Platform administrator (S8): the backend role `PLATAFORMA`, who belongs to no clinic. */
const PLATFORM_SESSION: Session = {
  email: 'plataforma@agendapro.co',
  name: 'Administrador de plataforma',
  role: 'Plataforma',
  roles: ['Plataforma'],
  permissions: [],
  userId: '9',
  token: 'test-token-platform',
};

describe('staff access guards', () => {
  function setup(session?: Session): ReturnType<typeof memoryStorage> {
    const storage = memoryStorage(session);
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
    return storage;
  }

  async function navigate(url: string): Promise<string> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return TestBed.inject(Router).url;
  }

  it('lands each role on its own screen', () => {
    expect(landingPathFor(null)).toBe('/ingreso');
    expect(landingPathFor(ASSISTANT_SESSION)).toBe('/panel/agenda');
    expect(landingPathFor(DENTIST_SESSION)).toBe('/panel/mi-agenda');
    expect(landingPathFor(PLATFORM_SESSION)).toBe('/plataforma');
  });

  it.each(['/panel/agenda', '/panel/mi-agenda', '/panel/reportes', '/panel', '/plataforma'])(
    'sends unauthenticated users from %s to /ingreso',
    async (url) => {
      setup();
      expect(await navigate(url)).toBe('/ingreso');
    },
  );

  // S8: the platform screens belong to the PLATAFORMA role, and the guard says so, so
  // hiding a menu entry is not what keeps the clinic staff out.
  it('opens the platform screen to the platform role', async () => {
    setup(PLATFORM_SESSION);
    expect(await navigate('/plataforma')).toBe('/plataforma');
  });

  it('sends the platform role to /acceso-denegado when opening a clinic screen', async () => {
    setup(PLATFORM_SESSION);
    expect(await navigate('/panel/agenda')).toBe('/acceso-denegado?ruta=%2Fpanel%2Fagenda');
  });

  it.each([
    ["la auxiliar", ASSISTANT_SESSION],
    ["la odontóloga", DENTIST_SESSION],
  ])('sends %s to /acceso-denegado when opening the platform screen', async (_who, session) => {
    setup(session);
    expect(await navigate('/plataforma')).toBe('/acceso-denegado?ruta=%2Fplataforma');
  });

  it.each(['/panel/agenda', '/panel/mi-agenda', '/panel/reportes', '/panel'])(
    'sends unauthenticated users from %s to /ingreso',
    async (url) => {
      setup();
      expect(await navigate(url)).toBe('/ingreso');
    },
  );

  it('sends the dentist to /acceso-denegado when opening reports', async () => {
    setup(DENTIST_SESSION);
    expect(await navigate('/panel/reportes')).toBe('/acceso-denegado?ruta=%2Fpanel%2Freportes');
  });

  it('sends the dentist to /acceso-denegado when opening the full agenda', async () => {
    setup(DENTIST_SESSION);
    expect(await navigate('/panel/agenda')).toBe('/acceso-denegado?ruta=%2Fpanel%2Fagenda');
  });

  it('sends the assistant to /acceso-denegado when opening mi-agenda', async () => {
    setup(ASSISTANT_SESSION);
    expect(await navigate('/panel/mi-agenda')).toBe('/acceso-denegado?ruta=%2Fpanel%2Fmi-agenda');
  });

  it.each([
    [ASSISTANT_SESSION, '/panel/agenda'],
    [ASSISTANT_SESSION, '/panel/reportes'],
    [DENTIST_SESSION, '/panel/mi-agenda'],
  ])('lets an allowed role open its screen (%#)', async (session, url) => {
    setup(session);
    expect(await navigate(url)).toBe(url);
  });

  it('redirects /panel to the role landing screen', async () => {
    setup(DENTIST_SESSION);
    expect(await navigate('/panel')).toBe('/panel/mi-agenda');
  });

  // S10: a token of another clinic is a 403 `forbidden` from the tenancy filter.
  it('S10: closes the session and returns to the login when the API rejects the clinic', async () => {
    const storage = setup(ASSISTANT_SESSION);
    const http = TestBed.inject(HttpTestingController);
    await navigate('/ingreso');

    const store = TestBed.inject(AppStore);
    const pending = store.loadAgenda('2026-10-14');
    http.expectOne((r) => r.url === '/api/v1/appointments').flush(
      {
        type: 'about:blank',
        title: 'FORBIDDEN',
        status: 403,
        detail: 'No puedes acceder a otra clínica.',
        code: 'forbidden',
      },
      { status: 403, statusText: 'Forbidden' },
    );
    await expect(pending).rejects.toBeInstanceOf(ApiError);
    await settle();

    expect(store.session()).toBeNull();
    expect(storage.getItem(SESSION_KEY)).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/ingreso?motivo=clinica');
  });
});
