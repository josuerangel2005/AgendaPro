import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ApiError } from '../api/api-error';
import {
  AssistantDto,
  AssistantProfileDto,
  AssistantProfilePayload,
  LoginResponseDto,
  ManagedAppointmentDto,
  PublicAppointmentDto,
  StaffAppointmentDto,
} from '../api/api.types';
import { ClinicApi } from '../api/clinic-api';
import { ClinicConfigService } from '../clinic/clinic-config.service';
import { NewAppointmentInput } from '../models';
import { AppStore } from './app-store.service';
import { CLOCK, SESSION_STORAGE } from './tokens';

class MemoryStorage implements Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

const NOW = new Date(2026, 9, 14, 9, 10);
const THURSDAY = '2026-10-15';

// Exactly what GET /api/v1/public/dentists and /procedures return: active records only,
// without `active` or `userId`.
const dentist = {
  id: 1,
  name: 'Dra. Laura Villamizar',
  specialty: 'Odontología general',
};
const procedure = {
  id: 1,
  name: 'Limpieza',
  durationMinutes: 30,
};
// GET /api/v1/dentists (staff only) adds the linked user and the active flag.
const staffDentist = { ...dentist, userId: 3, active: true };
const staffAppointment: StaffAppointmentDto = {
  id: 10,
  code: 'VD-1057',
  patientId: 1,
  patientName: 'Nuevo Paciente',
  patientPhone: '3001112222',
  dentistId: 1,
  dentistName: 'Dra. Laura Villamizar',
  procedureId: 1,
  procedureName: 'Limpieza',
  date: THURSDAY,
  time: '10:00',
  durationMinutes: 30,
  status: 'PENDIENTE',
  origin: 'MANUAL',
  reminderStatus: 'PROGRAMADO',
  reminderAttempts: 0,
};
const publicAppointment: PublicAppointmentDto = {
  id: 10,
  code: 'VD-1057',
  dentistId: 1,
  dentistName: 'Dra. Laura Villamizar',
  procedureId: 1,
  procedureName: 'Limpieza',
  date: THURSDAY,
  time: '10:00',
  durationMinutes: 30,
  status: 'PENDIENTE',
};
const managedAppointment: ManagedAppointmentDto = {
  id: 10,
  code: 'VD-1057',
  dentistId: 1,
  procedureId: 1,
  patientName: 'Nuevo Paciente',
  patientPhone: '3001112222',
  dentistName: 'Dra. Laura Villamizar',
  procedureName: 'Limpieza',
  date: THURSDAY,
  time: '10:00',
  durationMinutes: 30,
  status: 'PENDIENTE',
};

function createApi() {
  return {
    setToken: vi.fn(),
    setSessionRejectedHandler: vi.fn(),
    login: vi.fn(() =>
      Promise.resolve<LoginResponseDto>({
        token: 'jwt-token',
        tokenType: 'Bearer',
        expiresInSeconds: 3600,
        user: { id: 3, name: 'Dra. Laura Villamizar', email: 'laura@villadent.co', role: 'ODONTOLOGO', active: true },
      }),
    ),
    dentists: vi.fn(() => Promise.resolve([dentist])),
    assistants: vi.fn(() => Promise.resolve<AssistantDto[]>([])),
    assistantProfile: vi.fn(() =>
      Promise.resolve<AssistantProfileDto>({
        id: 2,
        firstName: 'Ana',
        secondName: 'María',
        firstSurname: 'Rueda',
        secondSurname: null,
        fullName: 'Ana María Rueda',
        position: 'Auxiliar administrativa',
        photoUrl: null,
        description: 'Te recibe en recepción.',
      }),
    ),
    saveAssistantProfile: vi.fn((payload: AssistantProfilePayload) =>
      Promise.resolve<AssistantProfileDto>({
        id: 2,
        firstName: payload.firstName,
        secondName: payload.secondName,
        firstSurname: payload.firstSurname,
        secondSurname: payload.secondSurname,
        fullName: [payload.firstName, payload.secondName, payload.firstSurname, payload.secondSurname]
          .filter((part): part is string => !!part)
          .join(' '),
        position: payload.position,
        photoUrl: null,
        description: payload.description,
      }),
    ),
    staffDentists: vi.fn(() => Promise.resolve([staffDentist, { ...staffDentist, id: 2, name: 'Dr. Andrés Peña', userId: null }])),
    procedures: vi.fn(() => Promise.resolve([procedure])),
    availability: vi.fn(() => Promise.resolve({ dentistId: 1, procedureId: 1, date: THURSDAY, slots: ['10:00', '10:30'] })),
    staffAvailability: vi.fn(() => Promise.resolve({ dentistId: 1, procedureId: 1, date: THURSDAY, slots: ['10:00', '10:30'] })),
    agenda: vi.fn(() => Promise.resolve([staffAppointment])),
    bookPublic: vi.fn(() => Promise.resolve(publicAppointment)),
    bookStaff: vi.fn(() => Promise.resolve(staffAppointment)),
    rescheduleStaff: vi.fn(() => Promise.resolve({ ...staffAppointment, time: '10:30', status: 'REPROGRAMADA' as const })),
    changeStatus: vi.fn(() => Promise.resolve({ ...staffAppointment, status: 'CONFIRMADA' as const })),
    managed: vi.fn(() => Promise.resolve(managedAppointment)),
    confirmManaged: vi.fn(() => Promise.resolve({ ...managedAppointment, status: 'CONFIRMADA' as const })),
    cancelManaged: vi.fn(() => Promise.resolve({ ...managedAppointment, status: 'CANCELADA' as const })),
    rescheduleManaged: vi.fn(() => Promise.resolve({ ...managedAppointment, time: '10:30', status: 'REPROGRAMADA' as const })),
    report: vi.fn(() => Promise.resolve({ from: '2026-10-12', to: '2026-10-17', dentistId: null, total: 0, attended: 0, cancelled: 0, noShow: 0, noShowRate: 0, daily: [] })),
    exportReport: vi.fn(() => Promise.resolve({ blob: new Blob(['a']), filename: 'reporte.csv' })),
  };
}

type FakeApi = ReturnType<typeof createApi>;

/** The clinic the host names (S5); `null` stands for a bare host such as `localhost`. */
function clinicFor(slug: string | null): { provide: typeof ClinicConfigService; useValue: ClinicConfigService } {
  return {
    provide: ClinicConfigService,
    useValue: { slug: () => slug } as unknown as ClinicConfigService,
  };
}

function setup(
  storage = new MemoryStorage(),
  api: FakeApi = createApi(),
  slug: string | null = 'villadent',
): { store: AppStore; api: FakeApi } {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ClinicApi, useValue: api },
      { provide: CLOCK, useValue: () => new Date(NOW) },
      { provide: SESSION_STORAGE, useValue: storage },
      clinicFor(slug),
    ],
  });
  return { store: TestBed.inject(AppStore), api };
}

const booking: NewAppointmentInput = {
  dentistId: '1',
  procedureId: '1',
  date: THURSDAY,
  time: '10:00',
  patientName: 'Nuevo Paciente',
  patientPhone: '3001112222',
  origin: 'Web',
};

describe('AppStore', () => {
  it('loads the public catalogs exactly as the API sends them', async () => {
    const { store, api } = setup();
    api.dentists.mockResolvedValue([dentist, { id: 2, name: 'Dr. Andrés Peña', specialty: 'Ortodoncia' }]);
    await store.ensureCatalogs();
    expect(store.dentists().map((d) => d.name)).toEqual(['Dra. Laura Villamizar', 'Dr. Andrés Peña']);
    expect(store.dentists()[0]).toMatchObject({ id: '1', specialty: 'Odontología general' });
    expect(store.procedures()).toEqual([
      { id: '1', name: 'Limpieza', durationMinutes: 30, dentistIds: [] },
    ]);
  });

  it('keeps the dentists that perform each procedure', async () => {
    const { store, api } = setup();
    api.procedures.mockResolvedValue([
      { id: 1, name: 'Limpieza', durationMinutes: 30, dentistIds: [4, 7] },
    ] as unknown as Awaited<ReturnType<FakeApi['procedures']>>);

    await store.ensureCatalogs();

    expect(store.procedures()[0].dentistIds).toEqual(['4', '7']);
  });

  // S5: «Nuestro equipo» lists the assistants beside the dentists.
  it('loads the assistants of «Nuestro equipo» with the public catalogs', async () => {
    const { store, api } = setup();
    api.assistants.mockResolvedValue([
      {
        id: 2,
        name: 'Ana María Rueda',
        position: 'Recepcionista',
        photoUrl: null,
        description: 'Te recibe en recepción.',
      },
    ]);

    await store.ensureCatalogs();

    expect(store.assistants()).toEqual([
      {
        id: '2',
        name: 'Ana María Rueda',
        position: 'Recepcionista',
        description: 'Te recibe en recepción.',
        initials: 'AM',
        photoUrl: null,
      },
    ]);
  });

  // S5: saving her profile refreshes the public card without a reload, cargo included.
  it('CP-RF11-19: saving the assistant profile refreshes her card with the new position', async () => {
    const { store, api } = setup();
    api.assistants.mockResolvedValue([
      {
        id: 2,
        name: 'Ana María Rueda',
        position: 'Auxiliar administrativa',
        photoUrl: null,
        description: 'Te recibe en recepción.',
      },
    ]);

    await store.ensureCatalogs();
    await store.saveAssistantProfile({
      firstName: 'Ana',
      secondName: 'María',
      firstSurname: 'Rueda',
      secondSurname: null,
      position: 'Recepcionista',
      description: 'Te recibe en recepción.',
    });

    expect(store.assistants()[0].position).toBe('Recepcionista');
  });

  // A clinic may have no assistant at all: the empty list is still a finished load.
  it('loads the assistants once even when the clinic has none', async () => {
    const { store, api } = setup();

    await store.ensureCatalogs();
    await store.ensureCatalogs();

    expect(api.assistants).toHaveBeenCalledTimes(1);
    expect(store.assistants()).toEqual([]);
  });

  it('books a public appointment through the API and maps the response', async () => {
    const { store, api } = setup();
    await store.ensureCatalogs();

    const result = await store.createAppointment(booking);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.appointment).toMatchObject({ id: '10', code: 'VD-1057', status: 'Pendiente', origin: 'Web' });
    expect(api.bookPublic).toHaveBeenCalledWith({
      patientName: 'Nuevo Paciente',
      patientPhone: '3001112222',
      dentistId: 1,
      procedureId: 1,
      date: THURSDAY,
      time: '10:00',
      dataConsent: true,
    });
  });

  it('forwards the phone verification token on a public booking', async () => {
    const { store, api } = setup();
    await store.ensureCatalogs();
    const command: NewAppointmentInput & { verificationToken?: string } = {
      ...booking,
      verificationToken: 'vt-1',
    };

    await store.createAppointment(command);

    expect(api.bookPublic).toHaveBeenCalledWith({
      patientName: 'Nuevo Paciente',
      patientPhone: '3001112222',
      dentistId: 1,
      procedureId: 1,
      date: THURSDAY,
      time: '10:00',
      dataConsent: true,
      verificationToken: 'vt-1',
    });
  });

  it('never sends the verification token on a manual booking', async () => {
    const { store, api } = setup();
    await store.ensureCatalogs();
    const command: NewAppointmentInput & { verificationToken?: string } = {
      ...booking,
      origin: 'Manual',
      verificationToken: 'vt-1',
    };

    await store.createAppointment(command);

    expect(api.bookStaff).toHaveBeenCalledWith({
      patientName: 'Nuevo Paciente',
      patientPhone: '3001112222',
      dentistId: 1,
      procedureId: 1,
      date: THURSDAY,
      time: '10:00',
    });
  });

  it('translates an active-appointment rejection', async () => {
    const { store, api } = setup();
    await store.ensureCatalogs();
    api.bookPublic.mockRejectedValue(new ApiError(409, 'ACTIVE_APPOINTMENT_EXISTS', 'Ya existe'));

    await expect(store.createAppointment(booking)).resolves.toEqual({ ok: false, reason: 'cita-activa' });
  });

  it('translates a taken-slot rejection', async () => {
    const { store, api } = setup();
    await store.ensureCatalogs();
    api.bookPublic.mockRejectedValue(new ApiError(409, 'SLOT_TAKEN', 'Ocupado'));

    await expect(store.createAppointment(booking)).resolves.toEqual({ ok: false, reason: 'conflicto' });
  });

  // Outside the clinic hours the server names the weekday and the real windows, so the
  // store hands that message back instead of the taken-slot reason or a rethrow.
  it('translates an out-of-hours rejection with the server message', async () => {
    const { store, api } = setup();
    await store.ensureCatalogs();
    const detail = 'La clínica no atiende a esa hora: lunes 08:00-12:00 y 14:00-18:00.';
    api.bookStaff.mockRejectedValue(new ApiError(409, 'OUTSIDE_CLINIC_HOURS', detail));

    await expect(store.createAppointment({ ...booking, origin: 'Manual' })).resolves.toEqual({
      ok: false,
      reason: 'fuera-de-horario',
      message: detail,
    });
  });

  // A weekday without shifts is not a taken slot either: the server names the weekday it
  // never opens, so the store carries that sentence back to every booking surface.
  it('translates a closed-day rejection with the server message', async () => {
    const { store, api } = setup();
    await store.ensureCatalogs();
    const detail = 'La clínica no abre los sábados. Elige otro día.';
    api.bookStaff.mockRejectedValue(new ApiError(409, 'CLINIC_CLOSED', detail));

    await expect(store.createAppointment({ ...booking, origin: 'Manual' })).resolves.toEqual({
      ok: false,
      reason: 'cerrado',
      message: detail,
    });
  });

  // CP-RF19-02: a plan limit is another business rule with its own public sentence.
  it('CP-RF19-02: carries the plan-limit rejection message as-is', async () => {
    const { store, api } = setup();
    await store.ensureCatalogs();
    const detail = 'Esta clínica no puede recibir más citas este mes.';
    api.bookStaff.mockRejectedValue(new ApiError(409, 'APPOINTMENT_LIMIT_REACHED', detail));

    await expect(store.createAppointment({ ...booking, origin: 'Manual' })).resolves.toEqual({
      ok: false,
      reason: 'rechazada',
      message: detail,
    });
  });

  it('loads availability slots from the API', async () => {
    const { store, api } = setup();
    await expect(store.availability('1', '1', THURSDAY)).resolves.toEqual(['10:00', '10:30']);
    expect(api.availability).toHaveBeenCalledWith('1', '1', THURSDAY);
  });

  it('asks the authenticated read for the staff availability', async () => {
    const { store, api } = setup();
    await expect(store.availability('1', '1', THURSDAY, true)).resolves.toEqual(['10:00', '10:30']);
    expect(api.staffAvailability).toHaveBeenCalledWith('1', '1', THURSDAY);
    expect(api.availability).not.toHaveBeenCalled();
  });

  it('loads the agenda and upserts staff mutations', async () => {
    const { store, api } = setup();
    await store.loadAgenda(THURSDAY, '1');
    expect(store.appointments()).toHaveLength(1);

    const changed = await store.confirm('10');
    expect(changed.status).toBe('Confirmada');
    expect(store.appointments()[0].status).toBe('Confirmada');
    expect(api.changeStatus).toHaveBeenCalledWith('10', 'CONFIRMADA');
  });

  it('reschedules through the API and maps a conflict', async () => {
    const { store, api } = setup();
    await store.loadAgenda(THURSDAY, '1');
    const moved = await store.rescheduleAppointment('10', THURSDAY, '10:30');
    expect(moved.ok).toBe(true);
    expect(store.appointments()[0]).toMatchObject({ time: '10:30', status: 'Reprogramada' });

    api.rescheduleStaff.mockRejectedValue(new ApiError(409, 'SLOT_TAKEN', 'Ocupado'));
    await expect(store.rescheduleAppointment('10', THURSDAY, '09:00')).resolves.toEqual({ ok: false, reason: 'conflicto' });
  });

  // Outside the clinic hours is not a taken slot: the server names the weekday and the
  // real windows, so the store carries that sentence instead of the conflict reason.
  it('translates an out-of-hours rejection on a staff reschedule with the server message', async () => {
    const { store, api } = setup();
    await store.loadAgenda(THURSDAY, '1');
    const detail = 'La clínica no atiende a esa hora: lunes 08:00-12:00 y 14:00-18:00.';
    api.rescheduleStaff.mockRejectedValue(new ApiError(409, 'OUTSIDE_CLINIC_HOURS', detail));

    await expect(store.rescheduleAppointment('10', THURSDAY, '07:00')).resolves.toEqual({
      ok: false,
      reason: 'fuera-de-horario',
      message: detail,
    });
    // Nothing moved: the rejected hour never reaches the stored agenda.
    expect(store.appointments()[0]).toMatchObject({ date: THURSDAY, time: '10:00', status: 'Pendiente' });
  });

  it('translates an out-of-hours rejection on a managed reschedule with the server message', async () => {
    const { store, api } = setup();
    const detail = 'La clínica no atiende a esa hora: lunes 08:00-12:00 y 14:00-18:00.';
    api.rescheduleManaged.mockRejectedValue(new ApiError(409, 'OUTSIDE_CLINIC_HOURS', detail));

    await expect(store.rescheduleManaged('token-1', THURSDAY, '07:00')).resolves.toEqual({
      ok: false,
      reason: 'fuera-de-horario',
      message: detail,
    });
  });

  // A closed weekday is a rejection of the whole day, not of one hour.
  it('translates a closed-day rejection on a staff reschedule with the server message', async () => {
    const { store, api } = setup();
    await store.loadAgenda(THURSDAY, '1');
    const detail = 'La clínica no abre los sábados. Elige otro día.';
    api.rescheduleStaff.mockRejectedValue(new ApiError(409, 'CLINIC_CLOSED', detail));

    await expect(store.rescheduleAppointment('10', THURSDAY, '10:30')).resolves.toEqual({
      ok: false,
      reason: 'cerrado',
      message: detail,
    });
  });

  it('translates a closed-day rejection on a managed reschedule with the server message', async () => {
    const { store, api } = setup();
    const detail = 'La clínica no abre los sábados. Elige otro día.';
    api.rescheduleManaged.mockRejectedValue(new ApiError(409, 'CLINIC_CLOSED', detail));

    await expect(store.rescheduleManaged('token-1', THURSDAY, '10:30')).resolves.toEqual({
      ok: false,
      reason: 'cerrado',
      message: detail,
    });
  });

  it('manages a public appointment by opaque token', async () => {
    const { store } = setup();
    await expect(store.managed('token-1')).resolves.toMatchObject({ id: '10', code: 'VD-1057' });
    await expect(store.confirmManaged('token-1')).resolves.toMatchObject({ status: 'Confirmada' });
    await expect(store.cancelManaged('token-1')).resolves.toMatchObject({ status: 'Cancelada' });
    await expect(store.rescheduleManaged('token-1', THURSDAY, '10:30')).resolves.toMatchObject({
      ok: true,
      appointment: { time: '10:30', status: 'Reprogramada' },
    });
  });

  it('returns null when the management token is unknown', async () => {
    const { store, api } = setup();
    api.managed.mockRejectedValue(new ApiError(404, null, 'No encontrada'));
    await expect(store.managed('missing')).resolves.toBeNull();
  });

  describe('session', () => {
    it('logs in, maps the role and resolves its dentist', async () => {
      const storage = new MemoryStorage();
      const { store, api } = setup(storage);

      const session = await store.login('  LAURA@villadent.co ', 'secret');

      expect(api.login).toHaveBeenCalledWith('laura@villadent.co', 'secret');
      expect(session).toMatchObject({
        email: 'laura@villadent.co',
        role: 'Odontóloga',
        dentistId: '1',
        userId: '3',
        token: 'jwt-token',
      });
      expect(api.setToken).toHaveBeenCalledWith('jwt-token');
      // The public catalog has no userId: the dentist link comes from the staff endpoint.
      expect(api.staffDentists).toHaveBeenCalled();
      expect(store.isAuthenticated()).toBe(true);
      expect(JSON.parse(storage.getItem('agendapro-session:villadent') ?? 'null')).toMatchObject({ token: 'jwt-token' });
    });

    it('CP-RF15-10: retains the dentist session through a required password change', async () => {
      const { store, api } = setup();
      api.staffDentists.mockRejectedValueOnce(
        new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'Debes cambiar tu contraseña temporal.'),
      );
      await expect(store.login('laura@villadent.co', 'temporary-password')).resolves.toMatchObject({
        userId: '3', token: 'jwt-token', dentistId: undefined,
      });
      await store.restoreDentistAfterPasswordChange();
      expect(store.session()?.dentistId).toBe('1');
    });

    // S8: the platform administrator has no clinic, so the session says who she is
    // without pretending to be the clinic's auxiliary.
    it('maps the platform role and skips the clinic catalog of the assistant', async () => {
      const storage = new MemoryStorage();
      const { store, api } = setup(storage);
      api.login.mockResolvedValue({
        token: 'jwt-platform',
        tokenType: 'Bearer',
        expiresInSeconds: 3600,
        user: {
          id: 9,
          name: 'Administrador de plataforma',
          email: 'plataforma@agendapro.co',
          role: 'PLATAFORMA',
          active: true,
        },
      });

      const session = await store.login('plataforma@agendapro.co', 'secret');

      expect(session).toMatchObject({
        email: 'plataforma@agendapro.co',
        role: 'Plataforma',
        userId: '9',
        token: 'jwt-platform',
      });
      expect(session?.dentistId).toBeUndefined();
      expect(api.staffDentists).not.toHaveBeenCalled();
    });

    it('returns null for rejected credentials', async () => {
      const { store, api } = setup();
      api.login.mockRejectedValue(new ApiError(401, null, 'Credenciales'));
      await expect(store.login('ana@villadent.co', 'wrong')).resolves.toBeNull();
      expect(store.session()).toBeNull();
    });

    // S2: a pending account is not a wrong password. The screen has to say why.
    it('rethrows a pending email verification instead of treating it as bad credentials', async () => {
      const { store, api } = setup();
      api.login.mockRejectedValue(
        new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Debes verificar tu correo antes de ingresar.'),
      );
      await expect(store.login('ana@villadent.co', 'secret')).rejects.toMatchObject({
        status: 403,
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Debes verificar tu correo antes de ingresar.',
      });
      expect(store.session()).toBeNull();
    });

    it('rethrows connection failures', async () => {
      const { store, api } = setup();
      api.login.mockRejectedValue(new Error('offline'));
      await expect(store.login('ana@villadent.co', 'secret')).rejects.toThrow('offline');
    });

    it('restores the session from storage and clears it on logout', () => {
      const storage = new MemoryStorage();
      const saved = {
        email: 'laura@villadent.co',
        name: 'Dra. Laura Villamizar',
        role: 'Odontóloga',
        roles: ['Odontóloga'],
        permissions: ['agenda:ver_propia', 'perfil:editar'],
        userId: '3',
        dentistId: '1',
        token: 'jwt-token',
      };
      storage.setItem('agendapro-session:villadent', JSON.stringify(saved));
      const { store, api } = setup(storage);

      expect(store.session()).toEqual(saved);
      expect(api.setToken).toHaveBeenCalledWith('jwt-token');

      store.logout();
      expect(store.session()).toBeNull();
      expect(storage.getItem('agendapro-session:villadent')).toBeNull();
    });

    it('ignores a corrupted stored session', () => {
      const storage = new MemoryStorage();
      storage.setItem('agendapro-session:villadent', '{not json');
      expect(setup(storage).store.session()).toBeNull();
    });

    it('moves a pre-SaaS session to this clinic key once and deletes the old one (S5)', () => {
      const storage = new MemoryStorage();
      const saved = { email: 'ana@villadent.co', name: 'Ana María Rueda', role: 'Auxiliar administrativa', roles: ['Auxiliar administrativa', 'Administrador'], permissions: ['agenda:ver_todas', 'reportes:ver'], userId: '2', token: 'jwt-token' };
      storage.setItem('villadent-sesion', JSON.stringify(saved));

      const { store } = setup(storage);

      expect(store.session()).toEqual(saved);
      expect(storage.getItem('agendapro-session:villadent')).toBe(JSON.stringify(saved));
      expect(storage.getItem('villadent-sesion')).toBeNull();
    });

    it('does not resurrect the pre-SaaS session once it was migrated', () => {
      const storage = new MemoryStorage();
      storage.setItem('villadent-sesion', JSON.stringify({ token: 'old-token' }));
      setup(storage).store.logout();
      TestBed.resetTestingModule();

      // Second boot: the old key is gone, so nothing comes back.
      expect(setup(storage).store.session()).toBeNull();
      expect(storage.getItem('agendapro-session:villadent')).toBeNull();
    });

    it('falls back to the `default` slug when the host names no clinic (S5)', () => {
      const storage = new MemoryStorage();
      const saved = { email: 'ana@villadent.co', name: 'Ana María Rueda', role: 'Auxiliar administrativa', roles: ['Auxiliar administrativa', 'Administrador'], permissions: ['agenda:ver_todas', 'reportes:ver'], userId: '2', token: 'jwt-token' };
      storage.setItem('agendapro-session:default', JSON.stringify(saved));

      const { store } = setup(storage, createApi(), null);

      expect(store.session()).toEqual(saved);
      expect(storage.getItem('villadent-sesion')).toBeNull();
    });

    it('keeps the sessions of two clinics apart (S5)', () => {
      const storage = new MemoryStorage();
      const villadent = { email: 'ana@villadent.co', name: 'Ana María Rueda', role: 'Auxiliar administrativa', roles: ['Auxiliar administrativa', 'Administrador'], permissions: ['agenda:ver_todas'], userId: '2', token: 'jwt-villadent' };
      storage.setItem('agendapro-session:villadent', JSON.stringify(villadent));
      storage.setItem('agendapro-session:otra-clinica', JSON.stringify({ ...villadent, token: 'jwt-otra' }));

      expect(setup(storage).store.session()).toMatchObject({ token: 'jwt-villadent' });
      TestBed.resetTestingModule();
      expect(setup(storage, createApi(), 'otra-clinica').store.session()).toMatchObject({ token: 'jwt-otra' });
    });

    it('S10: logs in under the key of the clinic of the host', async () => {
      const storage = new MemoryStorage();
      const { store } = setup(storage, createApi(), 'otra-clinica');

      await store.login('ana@otra-clinica.co', 'secret');

      expect(JSON.parse(storage.getItem('agendapro-session:otra-clinica') ?? 'null')).toMatchObject({
        token: 'jwt-token',
      });
      expect(storage.getItem('agendapro-session:villadent')).toBeNull();
    });

    it('S10: never restores a session stored for another clinic', () => {
      const storage = new MemoryStorage();
      const villadent = { email: 'ana@villadent.co', name: 'Ana María Rueda', role: 'Auxiliar administrativa', roles: ['Auxiliar administrativa', 'Administrador'], permissions: ['agenda:ver_todas'], userId: '2', token: 'jwt-villadent' };
      storage.setItem('agendapro-session:villadent', JSON.stringify(villadent));
      // The pre-SaaS key belongs to Villadent: another clinic neither adopts nor deletes it.
      storage.setItem('villadent-sesion', JSON.stringify({ ...villadent, token: 'jwt-legacy' }));

      const { store } = setup(storage, createApi(), 'otra-clinica');

      expect(store.session()).toBeNull();
      expect(storage.getItem('agendapro-session:otra-clinica')).toBeNull();
      expect(storage.getItem('agendapro-session:villadent')).not.toBeNull();
      expect(storage.getItem('villadent-sesion')).not.toBeNull();
    });

    it('S10: ends the session and lands on the login when the API rejects the clinic', () => {
      const storage = new MemoryStorage();
      const saved = { email: 'ana@villadent.co', name: 'Ana María Rueda', role: 'Auxiliar administrativa', roles: ['Auxiliar administrativa', 'Administrador'], permissions: ['agenda:ver_todas', 'reportes:ver'], userId: '2', token: 'jwt-token' };
      storage.setItem('agendapro-session:villadent', JSON.stringify(saved));
      const { store, api } = setup(storage);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      // ClinicApi reports the rejection to the owner of the session.
      const rejectClinic = api.setSessionRejectedHandler.mock.calls[0][0] as () => void;
      rejectClinic();

      expect(store.session()).toBeNull();
      expect(store.appointments()).toEqual([]);
      expect(storage.getItem('agendapro-session:villadent')).toBeNull();
      expect(api.setToken).toHaveBeenLastCalledWith(null);
      expect(navigate).toHaveBeenCalledWith(['/ingreso'], { queryParams: { motivo: 'clinica' } });
    });

    it('S10: stays put when there is no session to close', () => {
      const { api } = setup(new MemoryStorage());
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      const rejectClinic = api.setSessionRejectedHandler.mock.calls[0][0] as () => void;
      rejectClinic();

      expect(navigate).not.toHaveBeenCalled();
    });
  });
});
