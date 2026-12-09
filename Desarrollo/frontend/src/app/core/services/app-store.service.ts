import { PASSWORD_CHANGE_REQUIRED } from '../api/password-change';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  mapAssistant,
  mapAssistantProfile,
  mapDentist,
  mapDentistProfile,
  mapManagedAppointment,
  mapProcedure,
  mapPublicAppointment,
  mapRole,
  mapRoles,
  mapStaffAppointment,
} from '../api/adapters';
import { ApiError } from '../api/api-error';
import { ClinicApi, SessionRejection } from '../api/clinic-api';
import { ApiRole, AssistantProfilePayload, AuditQuery, DentistProfilePayload } from '../api/api.types';
import { ClinicConfigService } from '../clinic/clinic-config.service';
import {
  Appointment,
  AppointmentStatus,
  Assistant,
  AssistantProfile,
  CreateAppointmentResult,
  Dentist,
  DentistProfile,
  NewAppointmentInput,
  Permission,
  Procedure,
  RescheduleAppointmentResult,
  Role,
  Session,
} from '../models';
import { CLOCK, SESSION_STORAGE } from './tokens';

const SESSION_KEY_PREFIX = 'agendapro-session';

/** Pre-SaaS key (S5): read once by the migration below, then deleted. */
const LEGACY_SESSION_KEY = 'villadent-sesion';

/** Clinic that wrote the pre-SaaS keys: only its host adopts them (S5), never another (S10). */
const LEGACY_CLINIC_SLUG = 'villadent';

/** Staff login screen, where a visitor without a session and a closed session land (S10). */
export const STAFF_LOGIN_PATH = '/ingreso';

/** Query parameter the login screen reads to explain why the visitor is back (S10). */
export const SESSION_CLOSED_PARAM = 'motivo';

/** Value of that parameter when the backend rejected the clinic of the token (S10). */
export const SESSION_CLOSED_BY_CLINIC = 'clinica';

/**
 * Where the session of one clinic lives (S5), so two tabs in two clinics never share
 * a login. A host that names no clinic (`localhost`, an IP) falls back to `default`,
 * which keeps a single-clinic host working (S5).
 */
export function sessionStorageKey(slug: string | null): string {
  return `${SESSION_KEY_PREFIX}:${slug ?? 'default'}`;
}

/**
 * Session, catalogs and the currently loaded agenda. Every mutation goes to the API;
 * screens read signals and call the async methods. No prototype data lives here.
 */
@Injectable({ providedIn: 'root' })
export class AppStore {
  private readonly api = inject(ClinicApi);
  private readonly clock = inject(CLOCK);
  private readonly storage = inject(SESSION_STORAGE);
  private readonly clinic = inject(ClinicConfigService);
  private readonly router = inject(Router);
  // Resolved once at boot: the app initializer awaits the clinic before any screen exists.
  private readonly sessionKey = sessionStorageKey(this.clinic.slug());

  private readonly appointmentsState = signal<Appointment[]>([]);
  private readonly dentistsState = signal<Dentist[]>([]);
  private readonly assistantsState = signal<Assistant[]>([]);
  private readonly proceduresState = signal<Procedure[]>([]);
  private readonly sessionState = signal<Session | null>(this.restoreSession());
  /** Photo the header avatar paints; `null` until the profile answers, so it shows initials. */
  private readonly staffPhotoState = signal<string | null>(null);
  /** S5: the assistant list has no other load path, so an empty clinic still needs this. */
  private assistantsLoaded = false;
  /** One request per session: the header mounts on every panel screen. */
  private staffPhotoRequested = false;

  readonly appointments = this.appointmentsState.asReadonly();
  readonly dentists = this.dentistsState.asReadonly();
  readonly assistants = this.assistantsState.asReadonly();
  readonly procedures = this.proceduresState.asReadonly();
  readonly session = this.sessionState.asReadonly();
  readonly staffPhoto = this.staffPhotoState.asReadonly();
  readonly isAuthenticated = computed(() => this.sessionState() !== null);

  constructor() {
    this.api.setToken(this.sessionState()?.token ?? null);
    this.api.setSessionRejectedHandler(
      reason => this.closeRejectedSession(reason),
      token => {
        const session = this.sessionState();
        if (session) this.saveSession({ ...session, token });
      },
    );
  }

  /** Current instant from the injected clock. */
  now(): Date {
    return this.clock();
  }

  dentistById(id: string): Dentist | undefined {
    return this.dentistsState().find((d) => d.id === id);
  }

  procedureById(id: string): Procedure | undefined {
    return this.proceduresState().find((p) => p.id === id);
  }

  async ensureCatalogs(): Promise<void> {
    if (this.dentistsState().length > 0 && this.proceduresState().length > 0) {
      if (this.assistantsLoaded) return;
      // The clinic may have no assistant, so the flag — not the empty list — marks the load.
      const assistants = await this.api.assistants();
      this.assistantsState.set(assistants.map(mapAssistant));
      this.assistantsLoaded = true;
      return;
    }
    const [dentists, procedures, assistants] = await Promise.all([
      this.api.dentists(),
      this.api.procedures(),
      this.api.assistants(),
    ]);
    // The public endpoints already list active records only, without an `active` flag.
    this.dentistsState.set(dentists.map(mapDentist));
    this.proceduresState.set(procedures.map(mapProcedure));
    this.assistantsState.set(assistants.map(mapAssistant));
    this.assistantsLoaded = true;
  }

  async assistantProfile(): Promise<AssistantProfile> {
    const profile = mapAssistantProfile(await this.api.assistantProfile());
    this.staffPhotoState.set(profile.photoUrl ?? null);
    return profile;
  }

  async saveAssistantProfile(payload: AssistantProfilePayload): Promise<AssistantProfile> {
    const profile = mapAssistantProfile(await this.api.saveAssistantProfile(payload));
    this.syncAssistant(profile);
    return profile;
  }

  async uploadAssistantPhoto(file: File): Promise<AssistantProfile> {
    const profile = mapAssistantProfile(await this.api.uploadAssistantPhoto(file));
    this.syncAssistant(profile);
    return profile;
  }

  /** Keeps the public catalog in sync so «Nuestro equipo» shows the edited profile. */
  private syncAssistant(profile: AssistantProfile): void {
    // The header avatar reads the same photo, so an upload shows up without a reload.
    this.staffPhotoState.set(profile.photoUrl ?? null);
    this.assistantsState.update((list) =>
      list.map((assistant) =>
        assistant.id === profile.id
          ? {
              ...assistant,
              name: profile.fullName,
              position: profile.position,
              description: profile.description,
              photoUrl: profile.photoUrl,
            }
          : assistant,
      ),
    );
  }

  async dentistProfile(): Promise<DentistProfile> {
    const profile = mapDentistProfile(await this.api.dentistProfile());
    this.staffPhotoState.set(profile.photoUrl ?? null);
    return profile;
  }

  async saveDentistProfile(payload: DentistProfilePayload): Promise<DentistProfile> {
    const profile = mapDentistProfile(await this.api.saveDentistProfile(payload));
    this.syncDentist(profile);
    return profile;
  }

  async uploadDentistPhoto(file: File): Promise<DentistProfile> {
    const profile = mapDentistProfile(await this.api.uploadDentistPhoto(file));
    this.syncDentist(profile);
    return profile;
  }

  /** Keeps the public catalog in sync so the booking site shows the edited profile. */
  private syncDentist(profile: DentistProfile): void {
    // The header avatar reads the same photo, so an upload shows up without a reload.
    this.staffPhotoState.set(profile.photoUrl ?? null);
    this.dentistsState.update((list) =>
      list.map((dentist) =>
        dentist.id === profile.id
          ? {
              ...dentist,
              name: profile.fullName,
              description: profile.description,
              photoUrl: profile.photoUrl,
              academicTitles: profile.academicTitles,
            }
          : dentist,
      ),
    );
  }

  /**
   * Loads the photo of the signed-in staff member for the header avatar, once per
   * session. A failure keeps the initials: the avatar is decoration, never a blocker.
   */
  async loadStaffPhoto(): Promise<void> {
    const session = this.sessionState();
    if (!session || this.staffPhotoRequested) return;
    if (session.roles.includes('Plataforma')) return;
    this.staffPhotoRequested = true;
    try {
      // Both calls publish the photo on the same signal the avatar reads.
      if (session.roles.includes('Odontóloga')) await this.dentistProfile();
      else await this.assistantProfile();
    } catch {
      // The initials stand in; the next session tries again.
      this.staffPhotoRequested = false;
    }
  }

  /** Returns the session, or `null` for rejected credentials. Other failures are thrown. */
  async login(email: string, password: string): Promise<Session | null> {
    let response;
    try {
      response = await this.api.login(email.trim().toLowerCase(), password);
    } catch (error) {
      // Only the 401 means the credentials were rejected. Any other answer (a pending
      // email, a server failure) has to reach the screen with its own message.
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
    this.api.setToken(response.token);
    await this.ensureCatalogs().catch(() => undefined);
    const roles = mapRoles(
      response.user.roles && response.user.roles.length > 0
        ? response.user.roles
        : [response.user.role],
    );
    // Only the staff endpoint links a dentist record to its user account.
    const dentistId =
      roles.includes('Odontóloga')
        ? await this.dentistIdFor(response.user.id).catch((error: unknown) => {
            if (error instanceof ApiError && error.status === 403 && error.code === PASSWORD_CHANGE_REQUIRED) {
              return undefined;
            }
            throw error;
          })
        : undefined;
    const session: Session = {
      email: response.user.email,
      name: response.user.name,
      role: roles[0] ?? platformRoleOf(response.user.role),
      roles,
      permissions: (response.user.permissions ?? []) as Permission[],
      userId: String(response.user.id),
      dentistId: dentistId == null ? undefined : String(dentistId),
      token: response.token,
    };
    this.saveSession(session);
    return session;
  }

  async restoreDentistAfterPasswordChange(): Promise<void> {
    const session = this.sessionState();
    if (!session?.roles.includes('Odontóloga') || session.dentistId) return;
    const dentistId = await this.dentistIdFor(Number(session.userId));
    if (dentistId === undefined || this.sessionState() !== session) return;
    this.saveSession({ ...session, dentistId: String(dentistId) });
  }

  private saveSession(session: Session): void {
    this.sessionState.set(session);
    this.writeStorage(() => this.storage?.setItem(this.sessionKey, JSON.stringify(session)));
  }

  private async dentistIdFor(userId: number): Promise<number | undefined> {
    return (await this.api.staffDentists()).find(dentist => dentist.userId === userId)?.id;
  }

  logout(): void {
    this.sessionState.set(null);
    this.appointmentsState.set([]);
    this.staffPhotoState.set(null);
    this.staffPhotoRequested = false;
    this.api.setToken(null);
    this.writeStorage(() => this.storage?.removeItem(this.sessionKey));
  }

  /** Close a rejected session; show the clinic notice only for a clinic rejection. */
  private closeRejectedSession(reason: SessionRejection = 'clinic'): void {
    if (!this.sessionState()) return;
    this.logout();
    if (reason === 'clinic') {
      void this.router.navigate([STAFF_LOGIN_PATH], {
        queryParams: { [SESSION_CLOSED_PARAM]: SESSION_CLOSED_BY_CLINIC },
      });
    } else {
      void this.router.navigate([STAFF_LOGIN_PATH]);
    }
  }

  async loadAgenda(date: string, dentistId?: string): Promise<void> {
    const appointments = await this.api.agenda(date, dentistId);
    this.appointmentsState.set(appointments.map(mapStaffAppointment));
  }

  /**
   * Free slots of a dentist, procedure and day. `staff` picks the authenticated read the
   * agenda screens use: the public one is throttled per client IP, which a clinic shares
   * between its staff and its patients, so the manual panel would lose its hours there.
   */
  async availability(
    dentistId: string,
    procedureId: string,
    date: string,
    staff = false,
  ): Promise<string[]> {
    if (!dentistId || !procedureId || !date) return [];
    const response = staff
      ? await this.api.staffAvailability(dentistId, procedureId, date)
      : await this.api.availability(dentistId, procedureId, date);
    return response.slots;
  }

  async createAppointment(
    input: NewAppointmentInput & {
      verificationToken?: string;
      dataConsent?: boolean;
    },
  ): Promise<CreateAppointmentResult> {
    // The backend is authoritative for dentist, procedure, duration and conflicts.
    const payload = {
      patientName: input.patientName,
      patientPhone: input.patientPhone,
      dentistId: Number(input.dentistId),
      procedureId: Number(input.procedureId),
      date: input.date,
      time: input.time,
    };
    try {
      if (input.origin === 'Manual') {
        // Staff book by phone; the patient never verifies a code, so no token travels.
        const created = mapStaffAppointment(await this.api.bookStaff(payload));
        this.upsert(created);
        return { ok: true, appointment: created };
      }
      const created = mapPublicAppointment(
        await this.api.bookPublic({
          ...payload,
          dataConsent: true,
          ...(input.verificationToken ? { verificationToken: input.verificationToken } : {}),
        }),
        input.patientName,
        input.patientPhone,
      );
      return { ok: true, appointment: created };
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === 'ACTIVE_APPOINTMENT_EXISTS') {
        return { ok: false, reason: 'cita-activa' };
      }
      if (error.code === 'SLOT_TAKEN') return { ok: false, reason: 'conflicto' };
      // The server names the weekday and the clinic's real windows in `detail`, so the
      // caller can repeat it instead of guessing why the hour was rejected.
      if (error.code === 'OUTSIDE_CLINIC_HOURS') {
        return { ok: false, reason: 'fuera-de-horario', message: error.message };
      }
      // A weekday without shifts rejects the whole day, and its `detail` names it.
      if (error.code === 'CLINIC_CLOSED') {
        return { ok: false, reason: 'cerrado', message: error.message };
      }
      // RF19: plan limits arrive as a business-rule rejection carrying the public
      // sentence in `detail`, so the caller repeats it instead of guessing.
      if (error.status === 409) {
        return { ok: false, reason: 'rechazada', message: error.message };
      }
      throw error;
    }
  }

  async rescheduleAppointment(
    id: string,
    date: string,
    time: string,
  ): Promise<RescheduleAppointmentResult> {
    try {
      const changed = mapStaffAppointment(await this.api.rescheduleStaff(id, date, time));
      this.upsert(changed);
      return { ok: true, appointment: changed };
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === 'SLOT_TAKEN') return { ok: false, reason: 'conflicto' };
      // The server names the weekday and the clinic's real windows in `detail`, so the
      // panel can repeat it instead of guessing why the hour was rejected.
      if (error.code === 'OUTSIDE_CLINIC_HOURS') {
        return { ok: false, reason: 'fuera-de-horario', message: error.message };
      }
      // A weekday without shifts rejects the whole day, and its `detail` names it.
      if (error.code === 'CLINIC_CLOSED') {
        return { ok: false, reason: 'cerrado', message: error.message };
      }
      throw error;
    }
  }

  async changeStatus(id: string, status: AppointmentStatus): Promise<Appointment> {
    const changed = mapStaffAppointment(await this.api.changeStatus(id, toApiStatus(status)));
    this.upsert(changed);
    return changed;
  }

  async confirm(id: string): Promise<Appointment> {
    return this.changeStatus(id, 'Confirmada');
  }

  async cancel(id: string): Promise<Appointment> {
    return this.changeStatus(id, 'Cancelada');
  }

  async managed(token: string): Promise<Appointment | null> {
    try {
      return mapManagedAppointment(await this.api.managed(token));
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }

  async confirmManaged(token: string): Promise<Appointment> {
    return mapManagedAppointment(await this.api.confirmManaged(token));
  }

  async cancelManaged(token: string): Promise<Appointment> {
    return mapManagedAppointment(await this.api.cancelManaged(token));
  }

  /** Deletes the patient's data from the manage link; returns whether the server applied it. */
  async deleteManagedData(token: string): Promise<boolean> {
    const result = await this.api.deleteManagedData(token);
    return result.deleted;
  }

  async rescheduleManaged(
    token: string,
    date: string,
    time: string,
  ): Promise<RescheduleAppointmentResult> {
    try {
      const changed = mapManagedAppointment(await this.api.rescheduleManaged(token, date, time));
      return { ok: true, appointment: changed };
    } catch (error) {
      // Only the hour rejections that name their reason need their own wording; every
      // other failure keeps the previous behaviour of the manage page, which shows the
      // taken-slot sentence.
      if (error instanceof ApiError && error.code === 'OUTSIDE_CLINIC_HOURS') {
        return { ok: false, reason: 'fuera-de-horario', message: error.message };
      }
      if (error instanceof ApiError && error.code === 'CLINIC_CLOSED') {
        return { ok: false, reason: 'cerrado', message: error.message };
      }
      throw error;
    }
  }

  async report(from: string, to: string, dentistId?: string) {
    return this.api.report({ from, to, dentistId });
  }

  async exportReport(from: string, to: string, dentistId?: string) {
    return this.api.exportReport({ from, to, dentistId });
  }

  async exportReportPdf(from: string, to: string, dentistId?: string) {
    return this.api.exportReport({ from, to, dentistId, format: 'pdf' });
  }

  async reportHistory() {
    return this.api.reportHistory();
  }

  async downloadReportPdf(id: number, from: string, to: string) {
    return this.api.downloadReportPdf(id, from, to);
  }

  async exportPatient(id: number) {
    return this.api.exportPatient(id);
  }

  async audit(query: AuditQuery) {
    return this.api.audit(query);
  }

  async auditActions() {
    return this.api.auditActions();
  }

  async auditUsers() {
    return this.api.auditUsers();
  }

  async exportAuditCsv(query: AuditQuery) {
    return this.api.exportAuditCsv(query);
  }

  private upsert(appointment: Appointment): void {
    this.appointmentsState.update((list) => {
      const index = list.findIndex((a) => a.id === appointment.id);
      if (index === -1) return [...list, appointment];
      return list.map((a) => (a.id === appointment.id ? appointment : a));
    });
  }

  private restoreSession(): Session | null {
    try {
      this.migrateLegacySession();
      const saved = this.storage?.getItem(this.sessionKey);
      if (!saved) return null;
      const session = JSON.parse(saved) as Session;
      if (!session.token || !Array.isArray(session.roles) || !Array.isArray(session.permissions)) {
        // A session written before the multi-role model has no permissions: force a login.
        this.writeStorage(() => this.storage?.removeItem(this.sessionKey));
        return null;
      }
      return session;
    } catch {
      return null;
    }
  }

  /**
   * One-shot S5 migration: the pre-SaaS session of Villadent moves to this clinic's key
   * and the old key is deleted, so nothing reads the old name after the first visit.
   * Copy-then-delete keeps it non-destructive, and it leaves every other key alone.
   */
  private migrateLegacySession(): void {
    if (!this.isLegacyClinic()) return;
    const legacy = this.storage?.getItem(LEGACY_SESSION_KEY);
    if (legacy == null) return;
    this.storage?.setItem(this.sessionKey, legacy);
    this.storage?.removeItem(LEGACY_SESSION_KEY);
  }

  /**
   * Only the host of the pre-SaaS clinic adopts the old key, and a bare host (local
   * development) resolves that same default clinic. Another clinic's host must never
   * restore a Villadent login under its own key (S10), so it leaves the key untouched.
   */
  private isLegacyClinic(): boolean {
    const slug = this.clinic.slug();
    return slug === null || slug === LEGACY_CLINIC_SLUG;
  }

  private writeStorage(write: () => void): void {
    try {
      write();
    } catch {
      // Storage may be unavailable (private mode, quota); the in-memory session still works.
    }
  }
}

/**
 * Role of the session from the `role` claim of the login answer. `mapRole` maps the two
 * roles of a clinic (adapters.ts); the platform administrator (S8) is added here.
 */
function platformRoleOf(role: ApiRole): Role {
  return mapRole(role);
}

function toApiStatus(status: AppointmentStatus): string {
  switch (status) {
    case 'Pendiente':
      return 'PENDIENTE';
    case 'Confirmada':
      return 'CONFIRMADA';
    case 'Cancelada':
      return 'CANCELADA';
    case 'Reprogramada':
      return 'REPROGRAMADA';
    case 'Atendida':
      return 'ATENDIDA';
    case 'No asistió':
      return 'NO_ASISTIO';
  }
}
