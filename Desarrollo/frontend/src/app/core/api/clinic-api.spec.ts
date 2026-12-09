import { firstValueFrom } from 'rxjs';
import { provideRouter, Router } from '@angular/router';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { passwordChangeInterceptor } from './password-change.interceptor';
import { ApiError } from './api-error';
import { ClinicApi } from './clinic-api';
import { AppStore, sessionStorageKey } from '../services/app-store.service';
import { SESSION_STORAGE } from '../services/tokens';
import { ClinicConfigService } from '../clinic/clinic-config.service';

const booking = { patientName: 'Ana Pérez', patientPhone: '3009998877', dentistId: 1, procedureId: 1, date: '2026-10-26', time: '10:00' };
const range = { from: '2026-10-26', to: '2026-10-31' };
const profile = {
  firstName: 'Laura',
  secondName: null,
  firstSurname: 'Villamizar',
  secondSurname: null,
  academicTitles: ['Ortodoncia'],
  description: 'Odontóloga especialista en ortodoncia.',
};

// RF11: the assistant profile has no academic titles and its own endpoints.
const assistantProfile = {
  firstName: 'Ana',
  secondName: null,
  firstSurname: 'Rueda',
  secondSurname: null,
  position: 'Recepcionista',
  description: 'Te recibe en recepción y agenda tu cita.',
};

// S8: the auxiliary's settings screen writes the whole editable profile at once.
const settings = {
  name: 'Centro Odontológico Villadent',
  shortName: 'Villadent',
  address: 'Cra. 10 #21-14, Villa Del Rosario',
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
  privacyPolicy: 'Tus datos se usan solo para gestionar la cita.',
  reminderTimes: { dayBefore: '18:00', sameDay: '08:00' },
};

describe('ClinicApi', () => {
  let api: ClinicApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([passwordChangeInterceptor])),
      provideHttpClientTesting(),
      { provide: ClinicConfigService, useValue: { slug: () => 'clinic-test' } },
      { provide: SESSION_STORAGE, useFactory: () => {
        const entries = new Map<string, string>();
        return {
          getItem: (key: string) => entries.get(key) ?? null,
          setItem: (key: string, value: string) => entries.set(key, value),
          removeItem: (key: string) => entries.delete(key),
        };
      } },
    ] });
    api = TestBed.inject(ClinicApi);
    http = TestBed.inject(HttpTestingController);
    api.setToken('jwt-staff');
  });

  afterEach(() => http.verify());

  it('CP-RF15-10: redirects to the forced change screen without dropping the bearer token', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const first = api.agenda('2026-10-26');
    const rejected = expect(first).rejects.toMatchObject({ code: 'PASSWORD_CHANGE_REQUIRED' });
    http.expectOne(r => r.url === '/api/v1/appointments').flush(
      { code: 'PASSWORD_CHANGE_REQUIRED', detail: 'Debes cambiar tu contraseña temporal.' },
      { status: 403, statusText: 'Forbidden' },
    );
    await rejected;
    expect(api.passwordChangeRequired()).toBe(true);
    expect(navigate).toHaveBeenCalledWith('/cambiar-contrasena-temporal', { replaceUrl: true });
    const change = api.changePassword('temporary-password', 'new-password');
    const request = http.expectOne('/api/v1/auth/password');
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
    request.flush({ token: 'jwt-after-temporary-password' });
    await change;
    expect(api.passwordChangeRequired()).toBe(false);
  });

  it('CP-RF15-13: uses the replacement bearer after changing the password', async () => {
    const change = api.changePassword('old-password', 'new-password');
    http.expectOne('/api/v1/auth/password').flush({ token: 'jwt-replacement' });
    await change;

    const next = api.agenda('2026-10-26');
    const request = http.expectOne(r => r.url === '/api/v1/appointments');
    request.flush([]);
    await next;
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-replacement');
  });

  it('CP-RF15-13: keeps the replacement when an in-flight request rejects the old bearer', async () => {
    const rejected = vi.fn();
    api.setSessionRejectedHandler(rejected);
    const change = api.changePassword('old-password', 'new-password');
    const concurrent = api.agenda('2026-10-26');
    const observed = expect(concurrent).rejects.toBeInstanceOf(ApiError);
    http.expectOne(r => r.url === '/api/v1/appointments').flush(null, {
      status: 401, statusText: 'Unauthorized',
    });
    await observed;
    http.expectOne('/api/v1/auth/password').flush({ token: 'jwt-replacement' });
    await change;

    expect(rejected).not.toHaveBeenCalled();
    const next = api.agenda('2026-10-26');
    const request = http.expectOne(r => r.url === '/api/v1/appointments');
    request.flush([]);
    await next;
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-replacement');
  });

  it('CP-RF15-13: persists the replacement token in the current clinic session', async () => {
    const storage = TestBed.inject(SESSION_STORAGE)!;
    const key = sessionStorageKey('clinic-test');
    storage.setItem(key, JSON.stringify({ token: 'jwt-staff', userId: '10', role: 'Auxiliar administrativa', roles: ['Auxiliar administrativa'], permissions: ['agenda:ver_todas'] }));
    const store = TestBed.inject(AppStore);

    const change = api.changePassword('old-password', 'new-password');
    http.expectOne('/api/v1/auth/password').flush({ token: 'jwt-replacement' });
    await change;

    expect(store.session()?.token).toBe('jwt-replacement');
    expect(JSON.parse(storage.getItem(key)!)).toMatchObject({ token: 'jwt-replacement', userId: '10' });
  });

  it('requests an email code for the signed-in staff member', async () => {
    const pending = api.requestPasswordChangeCode('current-password');
    const request = http.expectOne('/api/v1/auth/password/code');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ currentPassword: 'current-password' });
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await pending;
  });

  it('confirms the email code and uses the replacement bearer afterwards', async () => {
    const pending = api.confirmPasswordChangeCode('123456', 'new-password');
    const request = http.expectOne('/api/v1/auth/password/code/confirm');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ code: '123456', newPassword: 'new-password' });
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
    request.flush({ token: 'jwt-after-code' });
    await pending;

    const next = api.agenda('2026-10-26');
    const agenda = http.expectOne((r) => r.url === '/api/v1/appointments');
    agenda.flush([]);
    await next;
    expect(agenda.request.headers.get('Authorization')).toBe('Bearer jwt-after-code');
  });

  it('CP-RF15-10: covers 403 from the separate staff admin client', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const client = TestBed.inject(HttpClient);
    const result = firstValueFrom(client.get('/api/v1/staff', {
      headers: { Authorization: 'Bearer jwt-staff' },
    }));
    const rejected = expect(result).rejects.toMatchObject({ status: 403 });
    http.expectOne('/api/v1/staff').flush(
      { code: 'PASSWORD_CHANGE_REQUIRED' }, { status: 403, statusText: 'Forbidden' },
    );
    await rejected;
    expect(navigate).toHaveBeenCalledWith('/cambiar-contrasena-temporal', { replaceUrl: true });
  });

  it('CP-RF15-01 and CP-RF15-03: sends public recovery requests without the session bearer', async () => {
    const forgot = api.forgotPassword('staff@example.test');
    const request = http.expectOne('/api/v1/auth/password/forgot');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'staff@example.test' });
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ message: 'Mensaje genérico' }, { status: 202, statusText: 'Accepted' });
    await expect(forgot).resolves.toEqual({ message: 'Mensaje genérico' });

    const reset = api.resetPassword('test-token', 'new-test-password');
    const resetRequest = http.expectOne('/api/v1/auth/password/reset');
    expect(resetRequest.request.method).toBe('POST');
    expect(resetRequest.request.body).toEqual({ token: 'test-token', newPassword: 'new-test-password' });
    expect(resetRequest.request.headers.has('Authorization')).toBe(false);
    resetRequest.flush(null, { status: 204, statusText: 'No Content' });
    await reset;
  });

  it('CP-RF15-09: sends the bearer on both clinic-scoped platform staff requests', async () => {
    const list = api.platformStaff(3);
    const roster = http.expectOne('/api/v1/platform/clinics/3/staff');
    expect(roster.request.method).toBe('GET');
    expect(roster.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
    roster.flush([]);
    await expect(list).resolves.toEqual([]);

    const reset = api.resetStaffPassword(3, 7);
    const resetRequest = http.expectOne('/api/v1/platform/clinics/3/staff/7/password/reset');
    expect(resetRequest.request.method).toBe('POST');
    expect(resetRequest.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
    resetRequest.flush({ temporaryPassword: 'temporary-test-password' });
    await expect(reset).resolves.toEqual({ temporaryPassword: 'temporary-test-password' });
  });

  // Every staff endpoint answers 401 without the token (CP-RF09-04), so each call must send it.
  const staffCalls: [string, string, (a: ClinicApi) => Promise<unknown>][] = [
    ['GET', '/api/v1/dentists', (a) => a.staffDentists()],
    ['GET', '/api/v1/appointments', (a) => a.agenda('2026-10-26')],
    ['GET', '/api/v1/appointments/availability', (a) => a.staffAvailability('1', '1', '2026-10-26')],
    ['POST', '/api/v1/appointments', (a) => a.bookStaff(booking)],
    ['PATCH', '/api/v1/appointments/7/status', (a) => a.changeStatus('7', 'CONFIRMADA')],
    ['PATCH', '/api/v1/appointments/7/reschedule', (a) => a.rescheduleStaff('7', '2026-10-27', '09:00')],
    ['GET', '/api/v1/reports', (a) => a.report(range)],
    ['GET', '/api/v1/reports/export', (a) => a.exportReport(range)],
    ['GET', '/api/v1/reports/history', (a) => a.reportHistory()],
    ['GET', '/api/v1/reports/history/7/pdf', (a) => a.downloadReportPdf(7, '2026-10-01', '2026-10-31')],
    ['GET', '/api/v1/dentists/me/profile', (a) => a.dentistProfile()],
    ['PUT', '/api/v1/dentists/me/profile', (a) => a.saveDentistProfile(profile)],
    ['PUT', '/api/v1/dentists/me/photo', (a) => a.uploadDentistPhoto(new File(['x'], 'foto.jpg', { type: 'image/jpeg' }))],
    ['GET', '/api/v1/assistants/me/profile', (a) => a.assistantProfile()],
    ['PUT', '/api/v1/assistants/me/profile', (a) => a.saveAssistantProfile(assistantProfile)],
    [
      'PUT',
      '/api/v1/assistants/me/photo',
      (a) => a.uploadAssistantPhoto(new File(['x'], 'foto.jpg', { type: 'image/jpeg' })),
    ],
    ['GET', '/api/v1/clinic/settings', (a) => a.clinicSettings()],
    ['PUT', '/api/v1/clinic/settings', (a) => a.saveClinicSettings(settings)],
    [
      'PUT',
      '/api/v1/clinic/settings/logo',
      (a) => a.uploadClinicLogo(new File(['x'], 'logo.png', { type: 'image/png' })),
    ],
    [
      'PUT',
      '/api/v1/clinic/settings/favicon',
      (a) => a.uploadClinicFavicon(new File(['x'], 'favicon.ico', { type: 'image/x-icon' })),
    ],
    ['DELETE', '/api/v1/clinic/settings/logo', (a) => a.removeClinicLogo()],
    ['DELETE', '/api/v1/clinic/settings/favicon', (a) => a.removeClinicFavicon()],
  ];

  it.each(staffCalls)('sends the staff token on %s %s', async (method, url, call) => {
    const pending = call(api);
    const request = http.expectOne((r) => r.url === url);
    expect(request.request.method).toBe(method);
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
    request.flush(url.endsWith('/export') || url.endsWith('/pdf') ? new Blob(['a']) : {});
    await pending;
  });

  // Public endpoints never carry the staff token, even when a staff member is signed in.
  const publicCalls: [string, string, (a: ClinicApi) => Promise<unknown>][] = [
    ['POST', '/api/v1/auth/login', (a) => a.login('ana@villadent.co', 'secret')],
    ['GET', '/api/v1/public/dentists', (a) => a.dentists()],
    ['GET', '/api/v1/public/assistants', (a) => a.assistants()],
    ['GET', '/api/v1/public/procedures', (a) => a.procedures()],
    ['GET', '/api/v1/public/availability', (a) => a.availability('1', '1', '2026-10-26')],
    ['POST', '/api/v1/public/appointments', (a) => a.bookPublic(booking)],
    ['GET', '/api/v1/public/appointments/manage/abc', (a) => a.managed('abc')],
    ['POST', '/api/v1/public/appointments/manage/abc/confirm', (a) => a.confirmManaged('abc')],
    ['POST', '/api/v1/public/appointments/manage/abc/cancel', (a) => a.cancelManaged('abc')],
    ['POST', '/api/v1/public/appointments/manage/abc/reschedule', (a) => a.rescheduleManaged('abc', '2026-10-27', '09:00')],
  ];

  it.each(publicCalls)('does not send the staff token on %s %s', async (method, url, call) => {
    const pending = call(api);
    const request = http.expectOne((r) => r.url === url);
    expect(request.request.method).toBe(method);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
    await pending;
  });

  it('starts a WhatsApp phone verification and returns the code to send', async () => {
    const start = {
      verificationId: 'v-1',
      code: '482913',
      whatsappUrl: 'https://wa.me/573160992256?text=Mi%20c%C3%B3digo',
      expiresAt: '2026-10-26T10:10:00Z',
    };
    const pending = api.startPhoneVerification('3009998877');
    const request = http.expectOne('/api/v1/public/phone-verifications');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ phone: '3009998877' });
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush(start, { status: 201, statusText: 'Created' });
    await expect(pending).resolves.toEqual(start);
  });

  it('exchanges the token for a verification id', async () => {
    const pending = api.exchangeVerificationToken('v-1');
    const request = http.expectOne('/api/v1/public/phone-verifications/v-1/token');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({});
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ verificationToken: 'vt-1' });
    await expect(pending).resolves.toEqual({ verificationToken: 'vt-1' });
  });

  it('normalizes a pending exchange into an ApiError with its code', async () => {
    const pending = api.exchangeVerificationToken('v-1');
    http
      .expectOne('/api/v1/public/phone-verifications/v-1/token')
      .flush(
        { code: 'VERIFICATION_PENDING', detail: 'Aún no recibimos tu mensaje de WhatsApp.' },
        { status: 409, statusText: 'Conflict' },
      );
    await expect(pending).rejects.toEqual(
      new ApiError(409, 'VERIFICATION_PENDING', 'Aún no recibimos tu mensaje de WhatsApp.'),
    );
  });

  it('sends the verification token in the public booking call', async () => {
    const pending = api.bookPublic({ ...booking, verificationToken: 'vt-1' });
    const request = http.expectOne('/api/v1/public/appointments');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ ...booking, verificationToken: 'vt-1' });
    request.flush({
      id: 1,
      code: 'VD-1000',
      dentistId: 1,
      dentistName: 'Dra. Laura Villamizar',
      procedureId: 1,
      procedureName: 'Limpieza',
      date: '2026-10-26',
      time: '10:00',
      durationMinutes: 30,
      status: 'PENDIENTE',
    });
    await pending;
  });

  it('requests the report export as a PDF when format is pdf', async () => {
    const pending = api.exportReport({ ...range, format: 'pdf' });
    const request = http.expectOne((r) => r.url === '/api/v1/reports/export');
    expect(request.request.params.get('from')).toBe('2026-10-26');
    expect(request.request.params.get('to')).toBe('2026-10-31');
    expect(request.request.params.get('format')).toBe('pdf');
    request.flush(new Blob(['%PDF'], { type: 'application/pdf' }), {
      headers: { 'Content-Disposition': 'attachment; filename="reporte-2026-10-26-2026-10-31.pdf"' },
    });
    await expect(pending).resolves.toMatchObject({ filename: 'reporte-2026-10-26-2026-10-31.pdf' });
  });

  it('leaves the CSV export unchanged when no format is requested', async () => {
    const pending = api.exportReport(range);
    const request = http.expectOne((r) => r.url === '/api/v1/reports/export');
    expect(request.request.params.has('format')).toBe(false);
    request.flush(new Blob(['a,b']), {
      headers: { 'Content-Disposition': 'attachment; filename="reporte-2026-10-26-2026-10-31.csv"' },
    });
    await expect(pending).resolves.toMatchObject({ filename: 'reporte-2026-10-26-2026-10-31.csv' });
  });

  it('downloads a generated report PDF from its history entry', async () => {
    const pending = api.downloadReportPdf(7, '2026-10-01', '2026-10-31');
    const request = http.expectOne('/api/v1/reports/history/7/pdf');
    request.flush(new Blob(['%PDF'], { type: 'application/pdf' }), {
      headers: { 'Content-Disposition': 'attachment; filename="reporte-2026-10-01-2026-10-31.pdf"' },
    });
    await expect(pending).resolves.toMatchObject({ filename: 'reporte-2026-10-01-2026-10-31.pdf' });
  });

  it('uploads the profile photo as multipart with the photo part', async () => {    const file = new File(['x'], 'foto.jpg', { type: 'image/jpeg' });
    const pending = api.uploadDentistPhoto(file);
    const request = http.expectOne('/api/v1/dentists/me/photo');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect((request.request.body as FormData).get('photo')).toBe(file);
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
    request.flush({});
    await pending;
  });

  it('uploads the assistant photo as multipart with the photo part', async () => {
    const file = new File(['x'], 'foto.jpg', { type: 'image/jpeg' });
    const pending = api.uploadAssistantPhoto(file);
    const request = http.expectOne('/api/v1/assistants/me/photo');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect((request.request.body as FormData).get('photo')).toBe(file);
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
    request.flush({});
    await pending;
  });

  // E2/#1: the logo has its own column, so it travels on its own request and the answer
  // carries the URL the backend stored.
  it('#1: uploads the clinic logo as multipart with the logo part and reads the stored URL', async () => {
    const file = new File(['x'], 'logo.png', { type: 'image/png' });
    const pending = api.uploadClinicLogo(file);
    const request = http.expectOne('/api/v1/clinic/settings/logo');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toBeInstanceOf(FormData);
    expect((request.request.body as FormData).get('logo')).toBe(file);
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
    request.flush({ logoUrl: 'https://res.cloudinary.com/agendapro/nuevo.png' });
    await expect(pending).resolves.toEqual({
      logoUrl: 'https://res.cloudinary.com/agendapro/nuevo.png',
    });
  });

  it('reads the clinic settings with their schedule and reminder times', async () => {    const pending = api.clinicSettings();
    const request = http.expectOne('/api/v1/clinic/settings');
    expect(request.request.method).toBe('GET');
    request.flush({ slug: 'villadent', ...settings });
    const saved = await pending;
    expect(saved.slug).toBe('villadent');
    expect(saved.schedule).toEqual([
      { dayOfWeek: 1, shifts: [{ name: 'Mañana', start: '08:00', end: '12:00' }] },
    ]);
    expect(saved.reminderTimes).toEqual({ dayBefore: '18:00', sameDay: '08:00' });
  });

  it('saves the clinic settings as the auxiliary edited them', async () => {
    const pending = api.saveClinicSettings(settings);
    const request = http.expectOne('/api/v1/clinic/settings');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(settings);
    request.flush({ slug: 'villadent', ...settings });
    await pending;
  });

  // The screen shows the rejected value next to its field, so the message must survive.
  it('keeps the message of a rejected clinic setting', async () => {
    const pending = api.saveClinicSettings(settings);
    http.expectOne('/api/v1/clinic/settings').flush(
      {
        type: 'about:blank',
        title: 'VALIDATION_ERROR',
        status: 400,
        detail: 'El color primario debe tener el formato #RRGGBB.',
        code: 'VALIDATION_ERROR',
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await expect(pending).rejects.toEqual(
      new ApiError(400, 'VALIDATION_ERROR', 'El color primario debe tener el formato #RRGGBB.'),
    );
  });

  // S8: the platform screens work on `/api/v1/platform/clinics` (PlatformClinicController).
  describe('platform clinics', () => {
    const newClinic = {
      slug: 'demo-dos',
      name: 'Clínica Demo Dos',
      shortName: 'Demo Dos',
      timeZone: 'America/Bogota',
      countryCode: '57',
      appointmentPrefix: 'D2',
      firstAssistant: { name: 'Auxiliar Demo', email: 'auxiliar@demo-dos.co', password: 'clave-segura' },
    };

    const credentials = {
      phoneNumberId: '1234567890',
      businessNumber: '573001112233',
      token: 'EAAB-secreto',
      reminderTemplate: 'recordatorio_cita',
      confirmationTemplate: 'confirmacion_cita',
      verificationTemplate: 'verificacion_telefono',
      templateLanguage: 'es',
    };

    it('lists the clinics of the platform', async () => {
      const pending = api.platformClinics();
      const request = http.expectOne('/api/v1/platform/clinics');
      expect(request.request.method).toBe('GET');
      expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
      request.flush([
        {
          id: 1,
          slug: 'villadent',
          name: 'Centro Odontológico Villadent',
          shortName: 'Villadent',
          timeZone: 'America/Bogota',
          countryCode: '57',
          active: true,
          customDomain: null,
        },
      ]);
      const clinics = await pending;
      expect(clinics).toHaveLength(1);
      expect(clinics[0]).toMatchObject({ id: 1, slug: 'villadent', active: true });
    });

    it('creates a clinic with its first auxiliary', async () => {
      const pending = api.createClinic(newClinic);
      const request = http.expectOne('/api/v1/platform/clinics');
      expect(request.request.method).toBe('POST');
      expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
      expect(request.request.body).toEqual(newClinic);
      request.flush({
        id: 9,
        slug: 'demo-dos',
        name: 'Clínica Demo Dos',
        shortName: 'Demo Dos',
        timeZone: 'America/Bogota',
        countryCode: '57',
        active: true,
        customDomain: null,
      });
      expect(await pending).toMatchObject({ id: 9, slug: 'demo-dos', active: true });
    });

    // The PATCH accepts exactly one of the two fields (UpdatePlatformClinicRequest).
    it('activates a clinic with a PATCH that only carries its new state', async () => {
      const pending = api.setClinicActive(7, false);
      const request = http.expectOne('/api/v1/platform/clinics/7');
      expect(request.request.method).toBe('PATCH');
      expect(request.request.body).toEqual({ active: false });
      request.flush({
        id: 7,
        slug: 'demo-dos',
        name: 'Clínica Demo Dos',
        shortName: 'Demo Dos',
        timeZone: 'America/Bogota',
        countryCode: '57',
        active: false,
        customDomain: null,
      });
      expect(await pending).toMatchObject({ active: false });
    });

    it('sets the custom domain of a clinic with a PATCH that only carries the domain', async () => {
      const pending = api.setClinicDomain(7, 'clinica-demo.com');
      const request = http.expectOne('/api/v1/platform/clinics/7');
      expect(request.request.method).toBe('PATCH');
      expect(request.request.body).toEqual({ customDomain: 'clinica-demo.com' });
      request.flush({
        id: 7,
        slug: 'demo-dos',
        name: 'Clínica Demo Dos',
        shortName: 'Demo Dos',
        timeZone: 'America/Bogota',
        countryCode: '57',
        active: true,
        customDomain: 'clinica-demo.com',
      });
      expect(await pending).toMatchObject({ customDomain: 'clinica-demo.com' });
    });

    // ClinicWhatsAppResponse has no `token` field: the credential never comes back.
    it('saves the WhatsApp credentials and answers without the token', async () => {
      const pending = api.saveClinicWhatsApp(7, credentials);
      const request = http.expectOne('/api/v1/platform/clinics/7/whatsapp');
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual(credentials);
      request.flush({
        clinicId: 7,
        phoneNumberId: '1234567890',
        businessNumber: '573001112233',
        reminderTemplate: 'recordatorio_cita',
        confirmationTemplate: 'confirmacion_cita',
        verificationTemplate: 'verificacion_telefono',
        templateLanguage: 'es',
        active: true,
      });
      const saved = await pending;
      expect(saved).toMatchObject({ clinicId: 7, phoneNumberId: '1234567890' });
      expect(JSON.stringify(saved)).not.toContain('EAAB-secreto');
    });

    it('keeps the code of a WhatsApp number already used by another clinic', async () => {
      const pending = api.saveClinicWhatsApp(7, credentials);
      http.expectOne('/api/v1/platform/clinics/7/whatsapp').flush(
        {
          type: 'about:blank',
          title: 'CONFLICT',
          status: 409,
          detail: 'Ese número de WhatsApp ya está registrado en otra clínica.',
          code: 'WHATSAPP_PHONE_IN_USE',
        },
        { status: 409, statusText: 'Conflict' },
      );
      await expect(pending).rejects.toEqual(
        new ApiError(
          409,
          'WHATSAPP_PHONE_IN_USE',
          'Ese número de WhatsApp ya está registrado en otra clínica.',
        ),
      );
    });
  });

  it('turns a problem detail into an ApiError with the backend code and message', async () => {
    const pending = api.bookPublic(booking);
    http.expectOne('/api/v1/public/appointments').flush(
      { code: 'SLOT_TAKEN', detail: 'Este horario acaba de ser ocupado. Por favor elige otro.' },
      { status: 409, statusText: 'Conflict' },
    );
    await expect(pending).rejects.toEqual(
      new ApiError(409, 'SLOT_TAKEN', 'Este horario acaba de ser ocupado. Por favor elige otro.'),
    );
  });

  // S10: the tenancy filter answers 403 `forbidden` when the token belongs to another clinic.
  const crossClinic = {
    type: 'about:blank',
    title: 'FORBIDDEN',
    status: 403,
    detail: 'No puedes acceder a otra clínica.',
    code: 'forbidden',
  };

  it('S10: closes the staff session when the backend rejects the clinic of the token', async () => {
    const rejected = vi.fn();
    api.setSessionRejectedHandler(rejected);

    const pending = api.staffDentists();
    http.expectOne('/api/v1/dentists').flush(crossClinic, { status: 403, statusText: 'Forbidden' });

    await expect(pending).rejects.toEqual(
      new ApiError(403, 'forbidden', 'No puedes acceder a otra clínica.'),
    );
    expect(rejected).toHaveBeenCalledOnce();

    // The token is gone, so the next authenticated call travels without it.
    const next = api.agenda('2026-10-26');
    const request = http.expectOne((r) => r.url === '/api/v1/appointments');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush([]);
    await next;
  });

  // A missing role is also a 403, but Spring writes the uppercase code: the session stays.
  it('S10: keeps the session when the 403 denies a role instead of another clinic', async () => {
    const rejected = vi.fn();
    api.setSessionRejectedHandler(rejected);

    const pending = api.report(range);
    http.expectOne((r) => r.url === '/api/v1/reports').flush(
      {
        type: 'about:blank',
        title: 'FORBIDDEN',
        status: 403,
        detail: 'No tienes permisos para realizar esta acción.',
        code: 'FORBIDDEN',
      },
      { status: 403, statusText: 'Forbidden' },
    );

    await expect(pending).rejects.toBeInstanceOf(ApiError);
    expect(rejected).not.toHaveBeenCalled();

    const next = api.staffDentists();
    const request = http.expectOne('/api/v1/dentists');
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-staff');
    request.flush([]);
    await next;
  });

  it('S10: closes the staff session when the clinic of the token is inactive', async () => {
    const rejected = vi.fn();
    api.setSessionRejectedHandler(rejected);

    const pending = api.agenda('2026-10-26');
    http.expectOne((r) => r.url === '/api/v1/appointments').flush(
      {
        type: 'about:blank',
        title: 'CLINIC_INACTIVE',
        status: 401,
        detail: 'La clínica está inactiva.',
        code: 'clinic_inactive',
      },
      { status: 401, statusText: 'Unauthorized' },
    );

    await expect(pending).rejects.toBeInstanceOf(ApiError);
    expect(rejected).toHaveBeenCalledOnce();
  });

  it('CP-RF15-13: closes the session on a rejected staff bearer', async () => {
    const rejected = vi.fn();
    api.setSessionRejectedHandler(rejected);

    const pending = api.staffDentists();
    http.expectOne('/api/v1/dentists').flush(
      {
        type: 'about:blank',
        title: 'UNAUTHORIZED',
        status: 401,
        detail: 'Debes iniciar sesión para continuar.',
        code: 'UNAUTHORIZED',
      },
      { status: 401, statusText: 'Unauthorized' },
    );

    await expect(pending).rejects.toBeInstanceOf(ApiError);
    expect(rejected).toHaveBeenCalledExactlyOnceWith('session');
  });
});
