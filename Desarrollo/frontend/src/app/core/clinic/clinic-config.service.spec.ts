import { DOCUMENT } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  CLINIC_NOT_FOUND_MESSAGE,
  ClinicConfig,
  ClinicConfigService,
} from './clinic-config.service';
import { clinicSlugInterceptor } from './clinic-slug.interceptor';

/** GET /api/v1/public/clinic exactly as the backend answers it (S4). */
const CONFIG: ClinicConfig = {
  slug: 'villadent',
  name: 'Centro Odontológico Villadent',
  shortName: 'Villadent',
  address: 'Cra. 10 #21-14, Villa del Rosario, Norte de Santander, Colombia',
  phone: '+57 314 4223133',
  whatsapp: '+57 314 4223133',
  timeZone: 'America/Bogota',
  countryCode: 'CO',
  schedule: [
    { dayOfWeek: 1, shifts: [{ name: 'Mañana', start: '08:00', end: '12:00' }] },
    { dayOfWeek: 7, shifts: [] },
  ],
  branding: {
    logoUrl: 'https://res.cloudinary.com/agendapro/villadent.png',
    primaryColor: '#0f766e',
    accentColor: '#0f766e',
    siteDescription: 'Odontología familiar en Villa del Rosario.',
  },
  gallery: [],
  privacyPolicy: 'Tus datos se usan solo para gestionar la cita.',
};

function setup(hostname = 'villadent.localhost') {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([clinicSlugInterceptor])),
      provideHttpClientTesting(),
      { provide: DOCUMENT, useValue: { location: { hostname } } },
    ],
  });
  return {
    clinic: TestBed.inject(ClinicConfigService),
    http: TestBed.inject(HttpTestingController),
  };
}

describe('ClinicConfigService', () => {
  it('CP-RF14-21: the custom-domain landing page loads the clinic from the API', async () => {
    const { clinic, http } = setup('citas.villadent.com');
    const pending = clinic.load('/');
    const request = http.expectOne('/api/v1/public/clinic');
    expect(request.request.headers.get('X-Clinic-Host')).toBe('citas.villadent.com');
    request.flush(CONFIG);
    await expect(pending).resolves.toEqual(CONFIG);
    expect(clinic.status()).toBe('ready');
  });

  it('is loading until the clinic configuration arrives', () => {
    const { clinic } = setup();
    expect(clinic.status()).toBe('loading');
    expect(clinic.clinic()).toBeNull();
  });

  it('loads GET /api/v1/public/clinic and exposes the whole contract', async () => {
    const { clinic, http } = setup();
    const pending = clinic.load();
    const request = http.expectOne('/api/v1/public/clinic');
    expect(request.request.method).toBe('GET');
    request.flush(CONFIG);

    await expect(pending).resolves.toEqual(CONFIG);
    expect(clinic.status()).toBe('ready');
    expect(clinic.clinic()?.name).toBe('Centro Odontológico Villadent');
    expect(clinic.clinic()?.schedule[0]).toEqual({
      dayOfWeek: 1,
      shifts: [{ name: 'Mañana', start: '08:00', end: '12:00' }],
    });
    expect(clinic.clinic()?.branding.primaryColor).toBe('#0f766e');
    expect(clinic.clinic()?.privacyPolicy).toBe(CONFIG.privacyPolicy);
    http.verify();
  });

  // #2: the settings screen changes the brand in place, so the whole site follows without a reload.
  it('patches the loaded clinic and keeps the fields it was not given', async () => {
    const { clinic, http } = setup();
    const pending = clinic.load();
    http.expectOne('/api/v1/public/clinic').flush(CONFIG);
    await pending;

    clinic.patch({ shortName: 'Clínica Nueva', branding: { logoUrl: null } });

    expect(clinic.clinic()?.shortName).toBe('Clínica Nueva');
    expect(clinic.clinic()?.branding.logoUrl).toBeNull();
    expect(clinic.clinic()?.name).toBe('Centro Odontológico Villadent');
    expect(clinic.clinic()?.branding.primaryColor).toBe('#0f766e');

    clinic.patch({ branding: { primaryColor: '#123456' } });

    expect(clinic.clinic()?.branding.primaryColor).toBe('#123456');
    expect(clinic.clinic()?.branding.logoUrl).toBeNull();
    http.verify();
  });

  it('ignores a patch before the clinic configuration is loaded', () => {
    const { clinic } = setup();

    clinic.patch({ shortName: 'Clínica Nueva' });

    expect(clinic.clinic()).toBeNull();
    expect(clinic.status()).toBe('loading');
  });

  it('requests the clinic once and shares the result between callers', async () => {
    const { clinic, http } = setup();
    const first = clinic.load();
    const second = clinic.load();
    const request = http.expectOne('/api/v1/public/clinic');
    request.flush(CONFIG);

    await expect(first).resolves.toEqual(CONFIG);
    await expect(second).resolves.toEqual(CONFIG);
    http.verify();
  });

  it('reports notFound on 404 and shows «Clínica no encontrada.»', async () => {
    const { clinic, http } = setup();
    const pending = clinic.load();
    http
      .expectOne('/api/v1/public/clinic')
      .flush({ code: 'clinic_not_found' }, { status: 404, statusText: 'Not Found' });

    await expect(pending).resolves.toBeNull();
    expect(clinic.status()).toBe('notFound');
    expect(clinic.clinic()).toBeNull();
    expect(CLINIC_NOT_FOUND_MESSAGE).toBe('Clínica no encontrada.');
  });

  // S8: a platform host has no clinic by design, so its 404 means «platform», never
  // «Clínica no encontrada.», and the site does not even ask for a clinic there.
  it('S8: on the platform host there is no clinic to load and the 404 is not «no encontrada»', async () => {
    const { clinic, http } = setup('admin.localhost');
    await expect(clinic.load()).resolves.toBeNull();
    http.expectNone('/api/v1/public/clinic');
    expect(clinic.status()).toBe('platform');
    expect(clinic.clinic()).toBeNull();
    http.verify();
  });

  it.each(['agendapro.co', 'www.agendapro.co'])(
    'CP-RF14-38: %s shows the product site without asking for a clinic',
    async (host) => {
      const { clinic, http } = setup(host);
      await expect(clinic.load('/')).resolves.toBeNull();
      http.expectNone('/api/v1/public/clinic');
      expect(clinic.status()).toBe('product');
      http.verify();
    },
  );

  it('keeps asking the API for the clinic on a clinic host', async () => {
    const { clinic, http } = setup('villadent.localhost');
    const pending = clinic.load();
    http.expectOne('/api/v1/public/clinic').flush(CONFIG);
    await expect(pending).resolves.toEqual(CONFIG);
    expect(clinic.status()).toBe('ready');
  });

  it('reports error, and never rejects, when the request fails with something else', async () => {
    const { clinic, http } = setup();
    const pending = clinic.load();
    http
      .expectOne('/api/v1/public/clinic')
      .flush('boom', { status: 500, statusText: 'Internal Server Error' });

    await expect(pending).resolves.toBeNull();
    expect(clinic.status()).toBe('error');
    expect(clinic.clinic()).toBeNull();
  });

  it('derives the slug from the hostname', () => {
    expect(setup('villadent.localhost').clinic.slug()).toBe('villadent');
    expect(setup('odontologia-sonrisas.agendapro.co').clinic.slug()).toBe(
      'odontologia-sonrisas',
    );
  });

  it('has no slug, and does not crash, on a bare localhost or an IP host', () => {
    expect(setup('localhost').clinic.slug()).toBeNull();
    expect(setup('127.0.0.1').clinic.slug()).toBeNull();
  });
});
