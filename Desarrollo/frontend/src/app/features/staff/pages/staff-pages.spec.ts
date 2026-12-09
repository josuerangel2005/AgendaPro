import { computed, Provider, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';
import { PasswordChangeGate } from '../../../core/api/password-change';
import { ClinicApi } from '../../../core/api/clinic-api';
import { ClinicSettingsDto } from '../../../core/api/api.types';
import {
  ClinicConfig,
  ClinicConfigService,
  ClinicStatus,
} from '../../../core/clinic/clinic-config.service';
import { Session } from '../../../core/models';
import { makeAppointment } from '../../../core/testing/appointment.fixture';
import { CLOCK } from '../../../core/services/tokens';
import { provideFakeClinicConfig } from '../../../shared/testing/clinic-config.fixture';
import { clickButton, getByText, settle, text, typeInto } from '../../../shared/testing/dom';
import { createFakeStore, FakeStore, provideFakeStore } from '../../../shared/testing/fake-store';
import { ASSISTANT_SESSION, DENTIST_SESSION } from '../../../shared/testing/session';

import '../layout/staff-shell';
import './agenda-page';
import './login-page';
import './forced-password-change-page';
import './access-denied-page';
import './clinic-settings-page';

const NOW = new Date(2026, 9, 14, 9, 10);

/** `GET/PUT /api/v1/clinic/settings` (S8), with the whole week the backend always answers. */
const CLINIC_SETTINGS: ClinicSettingsDto = {
  slug: 'villadent',
  name: 'Centro Odontológico Villadent',
  shortName: 'Villadent',
  address: 'Cra. 10 #21-14, Villa Del Rosario',
  phone: '+57 314 4223133',
  whatsapp: '+57 314 4223133',
  timeZone: 'America/Bogota',
  countryCode: 'CO',
  schedule: [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({ dayOfWeek, shifts: [] })),
  branding: { logoUrl: null, primaryColor: null, accentColor: null, siteDescription: null },
  gallery: [],
  privacyPolicy: null,
  reminderTimes: { dayBefore: '18:00', sameDay: '08:00' },
};

/** The settings screen reads its own endpoints, so the panel spec answers them here. */
const WHATSAPP_DISCONNECTED = {
  connected: false,
  origin: null,
  state: 'sin_conexion',
  wabaId: null,
  phoneNumberId: null,
  businessNumber: null,
  reminderTemplate: null,
  confirmationTemplate: null,
  verificationTemplate: null,
  templateLanguage: null,
  connectedAt: null,
};

const CLINIC_API = {
  clinicSettings: async () => CLINIC_SETTINGS,
  saveClinicSettings: async () => CLINIC_SETTINGS,
  changePassword: vi.fn().mockResolvedValue(undefined),
  clinicWhatsAppStatus: async () => WHATSAPP_DISCONNECTED,
};

const APPOINTMENTS = [
  makeAppointment({ id: 'c1', code: 'VD-1046', patientName: 'Gloria Inés Mantilla', dentistId: 'd1', date: '2026-10-14', time: '08:30' }),
  makeAppointment({ id: 'c2', code: 'VD-1047', patientName: 'Sebastián Gómez', dentistId: 'd2', date: '2026-10-14', time: '10:00' }),
  makeAppointment({ id: 'c3', code: 'VD-1048', patientName: 'Hernando Ariza', dentistId: 'd3', date: '2026-10-14', time: '11:00' }),
  makeAppointment({ id: 'c9', code: 'VD-1049', patientName: 'Rosa Elvira Jaimes', dentistId: 'd1', date: '2026-10-14', time: '14:00', procedureId: 'p4', procedureName: 'Exodoncia', durationMinutes: 60 }),
  makeAppointment({ id: 'c10', code: 'VD-1050', patientName: 'María Fernanda Ruiz', dentistId: 'd1', date: '2026-10-15', time: '09:00' }),
  makeAppointment({ id: 'c11', code: 'VD-1051', patientName: 'Jorge Salazar', dentistId: 'd2', date: '2026-10-15', time: '10:00' }),
  makeAppointment({ id: 'c12', code: 'VD-1052', patientName: 'Lucía Prada', dentistId: 'd3', date: '2026-10-15', time: '11:00' }),
];

describe('staff pages', () => {
  let harness: RouterTestingHarness;
  /** Store double of the last page opened, so a case can answer like the API would. */
  let store: FakeStore;

  /**
   * The platform host (S8): the app initializer finds no clinic because there is none,
   * and the screens of the panel are the site there.
   */
  const PLATFORM_HOST: Provider[] = [
    {
      provide: ClinicConfigService,
      useValue: {
        clinic: signal<ClinicConfig | null>(null).asReadonly(),
        status: signal<ClinicStatus>('platform').asReadonly(),
        slug: computed(() => null),
        load: async () => null,
      },
    },
  ];

  async function open(
    url: string,
    session?: Session,
    extraProviders: Provider[] = [],
  ): Promise<HTMLElement> {
    store = createFakeStore({ now: NOW, session: session ?? null, appointments: APPOINTMENTS.map((a) => ({ ...a })) });
    Object.assign(store, { restoreDentistAfterPasswordChange: vi.fn().mockResolvedValue(undefined) });
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: CLOCK, useValue: () => new Date(NOW) },
        provideFakeStore(store),
        provideFakeClinicConfig(),
        ...extraProviders,
        { provide: ClinicApi, useValue: CLINIC_API },
      ],
    });
    harness = await RouterTestingHarness.create(url);
    await settle();
    harness.detectChanges();
    return harness.fixture.nativeElement as HTMLElement;
  }

  /** Opens the account menu of the header, where «Mi perfil» and the clinic settings live. */
  function openAccountMenu(el: HTMLElement): void {
    (el.querySelector('header button[aria-haspopup="menu"]') as HTMLButtonElement).click();
    harness.detectChanges();
  }

  /** Opens the manual panel, picks a free slot and its patient, and presses «Guardar cita». */
  async function saveManualPanel(el: HTMLElement): Promise<HTMLElement> {
    clickButton(el, 'Nueva cita manual');
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    const dialog = el.querySelector('dialog') as HTMLElement;
    const choose = (id: string, value: string): void => {
      const select = dialog.querySelector(id) as HTMLSelectElement;
      select.value = value;
      select.dispatchEvent(new Event('change'));
      harness.detectChanges();
    };
    choose('#sp-proc-select', 'p1');
    choose('#sp-dentista-select', 'd1');
    getByText(dialog, '[aria-label="Día"] button', '15').click();
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    getByText(dialog, '[aria-label="Horarios de la mañana"] button', '10:00 AM').click();
    harness.detectChanges();
    typeInto(dialog.querySelector('#nc-nombre') as HTMLInputElement, 'Ana Pérez');
    harness.detectChanges();
    typeInto(dialog.querySelector('#nc-telefono') as HTMLInputElement, '300 999 8877');
    harness.detectChanges();
    clickButton(dialog, 'Guardar cita');
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    return dialog;
  }

  /** Opens the detail of `c9` from the agenda, reschedules it and confirms the new slot. */
  async function rescheduleFromAgenda(el: HTMLElement): Promise<HTMLElement> {
    (el.querySelector('button[aria-label^="Rosa Elvira Jaimes,"]') as HTMLButtonElement).click();
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    clickButton(el, 'Reprogramar');
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    const dialog = el.querySelector('dialog') as HTMLElement;
    getByText(dialog, '[aria-label="Día"] button', '15').click();
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    getByText(dialog, '[aria-label="Horarios de la mañana"] button', '10:00 AM').click();
    harness.detectChanges();
    clickButton(dialog, 'Confirmar nuevo horario');
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    return dialog;
  }

  it('renders the login page with the public header and footer', async () => {
    const el = await open('/ingreso');
    expect(text(el)).toContain('Ingreso del personal');
    expect(el.querySelector('header')).not.toBeNull();
    expect(el.querySelector('footer')).not.toBeNull();
    expect((el.querySelector('main > div') as HTMLElement).classList).toContain('max-w-5xl');
  });

  // S10: a session closed by the clinic lands here with a short, neutral message.
  it('S10: explains a session closed by the clinic without naming one', async () => {
    const el = await open('/ingreso?motivo=clinica');
    expect(text(el.querySelector('[role="status"]') as HTMLElement)).toBe(
      'Cerramos tu sesión porque pertenece a otra clínica.',
    );
    expect(text(el)).toContain('Ingreso del personal');
  });

  it('S10: shows no closed-session notice on a plain visit to the login', async () => {
    const el = await open('/ingreso');
    expect(el.querySelector('[role="status"]')).toBeNull();
  });

  // S8: a platform host has no clinic, so the login keeps the product chrome only. The
  // clinic footer would print the contact and the opening hours of a clinic that does
  // not exist there (and a WhatsApp link to nowhere).
  it('S8: opens the login on the platform host without the clinic footer', async () => {
    const el = await open('/ingreso', undefined, PLATFORM_HOST);
    expect(text(el)).toContain('Ingreso del personal');
    expect(el.querySelector('#login-email')).not.toBeNull();
    expect(el.querySelector('#login-password')).not.toBeNull();
    expect(el.querySelector('header')).not.toBeNull();
    expect(el.querySelector('footer')).toBeNull();
    expect(el.querySelector('a[href="/olvide-mi-contrasena"]')).toBeNull();
  });

  it('explains the denied route and links to the role screen', async () => {
    const el = await open('/acceso-denegado?ruta=%2Fpanel%2Freportes', DENTIST_SESSION);
    expect(text(el)).toContain('Acceso denegado');
    expect((el.querySelector('main > div') as HTMLElement).classList).toContain('max-w-5xl');
    expect(text(el)).toContain(
      'Tu rol no tiene permiso para ver esta sección (/panel/reportes). Si crees que es un error, comunícate con la administración.',
    );
    expect(getByText(el, 'a', 'Ir a mi agenda').getAttribute('href')).toBe('/panel/mi-agenda');
    expect(getByText(el, 'a', 'Volver al inicio').getAttribute('href')).toBe('/');
  });

  it('points anonymous visitors of the denied page to the login', async () => {
    const el = await open('/acceso-denegado');
    expect(text(el)).toContain('Tu rol no tiene permiso para ver esta sección. Si crees');
    expect(getByText(el, 'a', 'Ir al ingreso del personal').getAttribute('href')).toBe('/ingreso');
  });

  // RF11: both clinic roles own a profile, and the shared route dispatches to the page of
  // the role. The assistant never reaches the dentist profile (the API answers 403 for her
  // there, CP-RF11-08): the UI wiring has no case of its own in the plan.
  it('gives the assistant her own profile at «Mi perfil»', async () => {
    const el = await open('/panel/mi-perfil', ASSISTANT_SESSION);
    openAccountMenu(el);
    expect(getByText(el, '[role="menuitem"]', 'Mi perfil').getAttribute('href')).toBe('/panel/mi-perfil');
    expect(el.querySelector('app-assistant-profile-page')).not.toBeNull();
    expect(el.querySelector('app-dentist-profile-page')).toBeNull();
    expect(text(el)).toContain('Nuestro equipo');
    (getByText(el, '[role="tab"]', 'Avanzado') as HTMLElement).click();
    harness.detectChanges();
    expect(text(el)).toContain('Seguridad');
    expect(getByText(el, 'button', 'Cambiar contraseña')).toBeTruthy();
    expect(el.querySelector('app-change-password-form')).toBeNull();
    expect(text(el)).toContain('Primer nombre');
    expect(text(el)).not.toContain('Título académico');
  });

  it('CP-RF11-08: shows «Mi perfil» to the dentist and opens her page', async () => {
    const el = await open('/panel/mi-perfil', DENTIST_SESSION);
    openAccountMenu(el);
    expect(getByText(el, '[role="menuitem"]', 'Mi perfil').getAttribute('href')).toBe('/panel/mi-perfil');
    expect(el.querySelector('app-dentist-profile-page')).not.toBeNull();
    expect(el.querySelector('app-assistant-profile-page')).toBeNull();
    (getByText(el, '[role="tab"]', 'Avanzado') as HTMLElement).click();
    harness.detectChanges();
    expect(text(el)).toContain('Seguridad');
    expect(getByText(el, 'button', 'Cambiar contraseña')).toBeTruthy();
    expect(el.querySelector('app-change-password-form')).toBeNull();
    expect(text(el)).toContain('Primer nombre');
    const firstName = el.querySelector('#perfil-primer-nombre') as HTMLInputElement;
    expect(firstName.value).toBe('Laura');
  });

  it('CP-RF15-10: blocks other routes until password change and then opens the role home', async () => {
    await open('/panel/mi-perfil', ASSISTANT_SESSION);
    const gate = TestBed.inject(PasswordChangeGate);
    const router = TestBed.inject(Router);
    gate.require();
    await harness.navigateByUrl('/panel/agenda');
    expect(router.url).toBe('/cambiar-contrasena-temporal');
    const el = harness.routeNativeElement!;
    expect(el.querySelector('nav')).toBeNull();
    expect(text(el)).toContain('Debes cambiar tu contraseña temporal.');
    CLINIC_API.changePassword.mockImplementationOnce(async () => gate.clear());
    typeInto(el.querySelector('#current-password')!, 'temporary-password');
    typeInto(el.querySelector('#new-password')!, 'new-test-password');
    typeInto(el.querySelector('#confirm-password')!, 'new-test-password');
    harness.detectChanges();
    el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await harness.fixture.whenStable();
    expect(CLINIC_API.changePassword).toHaveBeenCalledWith('temporary-password', 'new-test-password');
    expect(router.url).toBe('/panel/agenda');
  });

  // S8: «Configuración de la clínica» is the auxiliary's own screen, at its own route.
  it('S8: opens «Configuración de la clínica» for the assistant', async () => {
    const el = await open('/panel/configuracion', ASSISTANT_SESSION);
    openAccountMenu(el);
    expect(text(getByText(el, '[role="menuitem"]', 'Configuración de la clínica'))).toBe(
      'Configuración de la clínica',
    );
    expect(text(el)).toContain('Configuración de la clínica');
    expect(text(el)).toContain('Identificador público: villadent');
    // E1/#2: the six sections are one tab each, so the screen opens on the first one and
    // names the rest in its tab strip instead of stacking them.
    expect(text(el)).toContain('Nombre de la clínica');
    for (const label of ['Identidad', 'Contacto', 'Horarios', 'Recordatorios', 'Marca', 'Privacidad']) {
      expect(
        Array.from(el.querySelectorAll('[role="tab"]')).map((tab) => text(tab).split(' con un')[0]),
      ).toContain(label);
    }
  });

  it('S8: keeps the clinic configuration away from the dentist', async () => {
    const el = await open('/panel/configuracion', DENTIST_SESSION);
    expect(text(el)).toContain('Acceso denegado');
    expect(text(el)).toContain('(/panel/configuracion)');
  });

  it('shows the full agenda with every dentist and the day count', async () => {
    const el = await open('/panel/agenda', ASSISTANT_SESSION);
    expect(text(el)).toContain('Agenda del día');
    expect(text(el)).toContain('4 citas registradas.');
    expect((el.querySelector('app-agenda-page') as HTMLElement).classList).toContain('gap-6');
    expect(el.querySelectorAll('[data-testid="odontologo"]')).toHaveLength(3);
    expect(text(el.querySelector('[aria-label="Leyenda de estados"]') as HTMLElement)).toBe(
      'Pendiente Confirmada Reprogramada Atendida No asistió Cancelada',
    );

    const filter = el.querySelector('#filtro-dentista') as HTMLSelectElement;
    filter.value = 'd2';
    filter.dispatchEvent(new Event('change'));
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    expect(el.querySelectorAll('[data-testid="odontologo"]')).toHaveLength(1);
    expect(text(el.querySelector('[data-testid="odontologo"]') as HTMLElement)).toContain(
      'Dr. Andrés Peña',
    );
  });

  it('switches the agenda between the compact and the full day view', async () => {
    const el = await open('/panel/agenda', ASSISTANT_SESSION);
    const toggle = el.querySelector('[data-testid="alternar-vista"]') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(text(toggle)).toBe('Ver día completo');
    expect(el.querySelector('[data-testid="agenda-compacta"]')).not.toBeNull();

    toggle.click();
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    expect(text(toggle)).toBe('Ocultar horas vacías');
    expect(el.querySelector('[data-testid="agenda-compacta"]')).toBeNull();
    // The traditional timeline is back, with one group per dentist.
    expect(el.querySelectorAll('[aria-label^="Agenda de "]')).toHaveLength(3);
  });

  it('filters the day appointments by dentist', async () => {
    const el = await open('/panel/agenda', ASSISTANT_SESSION);
    expect(text(el)).toContain('4 citas registradas.');
    const filter = el.querySelector('#filtro-dentista') as HTMLSelectElement;
    filter.value = 'd2';
    filter.dispatchEvent(new Event('change'));
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    expect(text(el)).toContain('1 cita registrada.');
    expect(text(el)).toContain('Sebastián Gómez');
    expect(text(el)).not.toContain('Rosa Elvira Jaimes');
    expect(text(el)).not.toContain('Gloria Inés Mantilla');
    filter.value = '';
    filter.dispatchEvent(new Event('change'));
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    expect(text(el)).toContain('4 citas registradas.');
    expect(text(el)).toContain('Rosa Elvira Jaimes');
  });

  it('opens the appointment detail and the manual booking panel', async () => {
    const el = await open('/panel/agenda', ASSISTANT_SESSION);
    (el.querySelector('button[aria-label^="Rosa Elvira Jaimes,"]') as HTMLButtonElement).click();
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    expect(text(el)).toContain('Cita VD-1049');
    (el.querySelector('dialog [aria-label="Cerrar"]') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(text(el)).not.toContain('Cita VD-1049');

    clickButton(el, 'Nueva cita manual');
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    expect(text(el.querySelector('dialog') as HTMLElement)).toContain(
      'Para solicitudes recibidas por llamada o WhatsApp.',
    );
  });

  // The server names the weekday and the clinic's real windows when the time is outside
  // the opening hours, so the panel repeats that message instead of the taken-slot text
  // or the connection error.
  it('shows the server out-of-hours message on a manual booking', async () => {
    const el = await open('/panel/agenda', ASSISTANT_SESSION);
    const outOfHours = 'La clínica no atiende a esa hora: lunes 08:00-12:00 y 14:00-18:00.';
    store.createAppointment.mockResolvedValue({ ok: false, reason: 'fuera-de-horario', message: outOfHours });

    const dialog = await saveManualPanel(el);

    const alerts = Array.from(dialog.querySelectorAll('form > [role="alert"]')).map((a) => text(a));
    expect(alerts).toContain(outOfHours);
    expect(text(dialog)).not.toContain('Este horario acaba de ser ocupado');
    expect(text(dialog)).not.toContain('Revisa la conexión');
  });

  // PRESERVE: a slot somebody else took keeps the previous wording and clears the hour.
  it('keeps the taken-slot message on a manual booking conflict', async () => {
    const el = await open('/panel/agenda', ASSISTANT_SESSION);
    store.createAppointment.mockResolvedValue({ ok: false, reason: 'conflicto' });

    const dialog = await saveManualPanel(el);

    expect(Array.from(dialog.querySelectorAll('form > [role="alert"]')).map((a) => text(a))).toEqual([
      'Este horario acaba de ser ocupado, elige otro.',
    ]);
  });

  // A weekday the clinic never opens leaves no hour to move to, so the panel repeats the
  // server's sentence and sends the auxiliar back to choose another day.
  it('shows the server closed-day message on a manual booking', async () => {
    const el = await open('/panel/agenda', ASSISTANT_SESSION);
    const closed = 'La clínica no abre los sábados. Elige otro día.';
    store.createAppointment.mockResolvedValue({ ok: false, reason: 'cerrado', message: closed });

    const dialog = await saveManualPanel(el);

    const alerts = Array.from(dialog.querySelectorAll('form > [role="alert"]')).map((a) => text(a));
    expect(alerts).toContain(closed);
    expect(text(dialog)).not.toContain('Este horario acaba de ser ocupado');
    expect(text(dialog)).not.toContain('Revisa la conexión');
    expect(getByText(dialog, '[aria-label="Día"] button', '15').getAttribute('aria-checked')).toBe('false');
  });

  // The same contract on the agenda: outside the opening hours the panel repeats the
  // server's sentence instead of the taken-slot text or the generic failure.
  it('shows the server out-of-hours message when rescheduling from the agenda', async () => {
    const el = await open('/panel/agenda', ASSISTANT_SESSION);
    const outOfHours = 'La clínica no atiende a esa hora: lunes 08:00-12:00 y 14:00-18:00.';
    store.rescheduleAppointment.mockResolvedValue({ ok: false, reason: 'fuera-de-horario', message: outOfHours });

    const dialog = await rescheduleFromAgenda(el);

    const alerts = Array.from(dialog.querySelectorAll('[role="alert"]')).map((a) => text(a));
    expect(alerts).toContain(outOfHours);
    expect(text(dialog)).not.toContain('Este horario acaba de ser ocupado');
    expect(text(dialog)).not.toContain('No pudimos reprogramar la cita');
  });

  // The agenda repeats the same closed-day sentence and unfixes the day of the reschedule.
  it('shows the server closed-day message when rescheduling from the agenda', async () => {
    const el = await open('/panel/agenda', ASSISTANT_SESSION);
    const closed = 'La clínica no abre los sábados. Elige otro día.';
    store.rescheduleAppointment.mockResolvedValue({ ok: false, reason: 'cerrado', message: closed });

    const dialog = await rescheduleFromAgenda(el);

    const alerts = Array.from(dialog.querySelectorAll('[role="alert"]')).map((a) => text(a));
    expect(alerts).toContain(closed);
    expect(text(dialog)).not.toContain('Este horario acaba de ser ocupado');
    expect(text(dialog)).not.toContain('No pudimos reprogramar la cita');
    expect(getByText(dialog, '[aria-label="Día"] button', '15').getAttribute('aria-checked')).toBe('false');
  });

  it('guides the dentist to change dates without suggesting appointment creation', async () => {
    const el = await open('/panel/mi-agenda', DENTIST_SESSION);
    const page = el.querySelector('app-my-agenda-page') as HTMLElement;
    const timeline = page.querySelector('app-day-agenda') as HTMLElement;
    const list = page.querySelector('[aria-labelledby="lista-pacientes"]') as HTMLElement;
    expect(list.querySelector('button')).not.toBeNull();

    for (let day = 0; day < 2; day++) {
      (page.querySelector('[aria-label="Día siguiente"]') as HTMLButtonElement).click();
      harness.detectChanges();
      await settle();
      harness.detectChanges();
    }

    expect(Array.from(timeline.querySelectorAll('p'), text)).toEqual([
      'No hay citas para este día',
      'Cambia de fecha.',
    ]);
    expect(timeline.querySelector('button')).toBeNull();
    expect(text(list)).toBe('Pacientes del día (0 por atender) No tienes citas este día.');
    expect(list.querySelector('button')).toBeNull();
    expect(text(page)).not.toContain('Nueva cita manual');
  });

  it('moves the agenda to the next day', async () => {
    const el = await open('/panel/agenda', ASSISTANT_SESSION);
    (el.querySelector('[aria-label="Día siguiente"]') as HTMLButtonElement).click();
    harness.detectChanges();
    await settle();
    harness.detectChanges();
    expect(text(el)).toContain('jueves 15 de octubre de 2026');
    expect(text(el)).toContain('3 citas registradas.');
  });
});
