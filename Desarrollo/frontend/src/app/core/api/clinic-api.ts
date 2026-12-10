import { PasswordChangeGate } from './password-change';
import { HttpClient, HttpHeaders, HttpParams, HttpResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { ApiError, toApiError } from './api-error';
import {
  AssistantDto,
  AssistantProfileDto,
  AssistantProfilePayload,
  AuditActionDto,
  AuditPageDto,
  AuditQuery,
  AuditUserDto,
  AvailabilityDto,
  ClinicEmailDto,
  ClinicEmailPayload,
  ClinicGalleryImageDto,
  ClinicMetricsDto,
  ClinicPlanDto,
  ClinicSettingsDto,
  ClinicWhatsAppDto,
  ClinicWhatsAppPayload,
  CreateClinicPayload,
  DentistDto,
  DentistProfileDto,
  DentistProfilePayload,
  EmbeddedSignupCompletionPayload,
  EmbeddedSignupIntentDto,
  EmailVerificationDto,
  LoginResponseDto,
  ManagedAppointmentDto,
  OnboardingChecklistItemDto,
  PhoneVerificationStartDto,
  PhoneVerificationTokenDto,
  PlatformClinicDto,
  PlatformStaffDto,
  ProcedureDto,
  StaffDentistDto,
  PublicAppointmentDto,
  ReportDto,
  ReportHistoryDto,
  SignupAcceptedDto,
  SignupConfirmDto,
  SignupPayload,
  SlugAvailabilityDto,
  StaffAppointmentDto,
  UpdateClinicPlanPayload,
  UpdateClinicSettingsPayload,
  WhatsAppStatusDto,
  WhatsAppTemplatesPayload,
} from './api.types';

export interface BookAppointmentPayload {
  patientName: string;
  patientPhone: string;
  dentistId: number;
  procedureId: number;
  date: string;
  time: string;
  /** Opaque token from the phone verification; the backend requires it on public bookings. */
  verificationToken?: string;
  /** Public bookings only: the patient explicitly authorizes data processing and WhatsApp messages. */
  dataConsent?: boolean;
}

/** Staff catalog entry with the dentists who perform the procedure. */
export interface AdminProcedureDto {
  id: number;
  name: string;
  durationMinutes: number;
  priceCop: number;
  active: boolean;
  dentistIds: number[];
}

export interface CreateProcedurePayload {
  name: string;
  durationMinutes: number;
  priceCop: number;
  dentistIds: number[];
}

export interface UpdateProcedurePayload {
  name: string;
  durationMinutes: number;
  priceCop: number;
}

export interface ReportQuery {
  from: string;
  to: string;
  dentistId?: string;
  /** `pdf` asks for a PDF; omitted or `csv` keeps the original CSV export. */
  format?: 'csv' | 'pdf';
}

/**
 * Backend `code` values that mean the staff token cannot be used on this clinic (S10):
 * `forbidden` is the tenancy filter's rejection of a token of another clinic and
 * `clinic_inactive` its rejection of a disabled one. A missing role is also a 403, but
 * Spring writes it as `FORBIDDEN`, and an expired token is `UNAUTHORIZED`, so neither
 * of those ends the session.
 */
const CLINIC_REJECTION_CODES: ReadonlySet<string> = new Set(['forbidden', 'clinic_inactive']);

export type SessionRejection = 'session' | 'clinic';

/** Thin HTTP client for `/api/v1`. Every failure is normalized to `ApiError`. */
@Injectable({ providedIn: 'root' })
export class ClinicApi {
  private readonly http = inject(HttpClient);
  private readonly passwordGate = inject(PasswordChangeGate);
  readonly passwordChangeRequired = this.passwordGate.required;

  private readonly bearer = signal<string | null>(null);
  private pendingPasswordChange: { bearer: string; requests: number; rejection: SessionRejection | null } | null = null;
  private sessionTokenReplacedHandler: ((token: string) => void) | null = null;
  private sessionRejectedHandler: ((reason: SessionRejection) => void) | null = null;

  setToken(token: string | null): void {
    if (this.bearer() !== token) {
      this.passwordGate.clear();
      this.pendingPasswordChange = null;
    }
    this.bearer.set(token);
  }

  /**
   * Registers the owner of the staff session (S10), so it can close it when the
   * backend rejects the bearer or its clinic. The token is dropped here first.
   */
  setSessionRejectedHandler(handler: ((reason: SessionRejection) => void) | null, onTokenReplaced?: (token: string) => void): void {
    this.sessionRejectedHandler = handler;
    this.sessionTokenReplacedHandler = onTokenReplaced ?? null;
  }

  rejectBearer(authorization: string, reason: SessionRejection): void {
    const token = this.bearer();
    if (token === null || authorization !== `Bearer ${token}`) return;
    // The password update may already have invalidated this bearer, while its
    // replacement is still in flight. Close only if that update does not succeed.
    if (this.pendingPasswordChange?.bearer === token) {
      this.pendingPasswordChange.rejection = reason;
      return;
    }
    this.setToken(null);
    this.sessionRejectedHandler?.(reason);
  }

  async login(email: string, password: string): Promise<LoginResponseDto> {
    return this.request(
      this.http.post<LoginResponseDto>('/api/v1/auth/login', { email, password }),
    );
  }

  forgotPassword(email: string): Promise<{ message: string }> {
    return this.request(this.http.post<{ message: string }>('/api/v1/auth/password/forgot', { email }));
  }

  resetPassword(token: string, newPassword: string): Promise<void> {
    return this.request(this.http.post<void>('/api/v1/auth/password/reset', { token, newPassword }));
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const previous = this.bearer();
    const pending = previous === null ? null
      : (this.pendingPasswordChange ??= { bearer: previous, requests: 0, rejection: null });
    if (pending) pending.requests++;
    try {
      const { token } = await this.request(
        this.http.put<{ token: string }>('/api/v1/auth/password',
          { currentPassword, newPassword }, { headers: this.auth() }),
      );
      if (previous !== null && this.bearer() === previous) {
        this.setToken(token);
        this.sessionTokenReplacedHandler?.(token);
      }
    } finally {
      if (pending && --pending.requests === 0 && this.pendingPasswordChange === pending) {
        this.pendingPasswordChange = null;
        if (pending.rejection) this.rejectBearer(`Bearer ${pending.bearer}`, pending.rejection);
      }
    }
  }

  /**
   * First half of the email-code password change: checks the current password and asks
   * the backend to mail a six-digit code. The session bearer travels, so the backend
   * knows whose password changes.
   */
  requestPasswordChangeCode(currentPassword: string): Promise<void> {
    return this.request(
      this.http.post<void>(
        '/api/v1/auth/password/code',
        { currentPassword },
        { headers: this.auth() },
      ),
    );
  }

  /**
   * Second half: confirms the mailed code with the new password and stores the
   * replacement token, because the backend invalidates the old session bearer.
   */
  async confirmPasswordChangeCode(code: string, newPassword: string): Promise<void> {
    const { token } = await this.request(
      this.http.post<{ token: string }>(
        '/api/v1/auth/password/code/confirm',
        { code, newPassword },
        { headers: this.auth() },
      ),
    );
    this.setToken(token);
    this.sessionTokenReplacedHandler?.(token);
  }

  platformStaff(clinicId: number): Promise<PlatformStaffDto[]> {
    return this.request(
      this.http.get<PlatformStaffDto[]>(`/api/v1/platform/clinics/${clinicId}/staff`, {
        headers: this.auth(),
      }),
    );
  }

  resetStaffPassword(clinicId: number, userId: number): Promise<{ temporaryPassword: string }> {
    return this.request(
      this.http.post<{ temporaryPassword: string }>(
        `/api/v1/platform/clinics/${clinicId}/staff/${userId}/password/reset`, null, { headers: this.auth() },
      ),
    );
  }

  /**
   * Public confirmation of a staff email address: the token travels in the link of the
   * mail (S5). An expired, already used or unknown token comes back as `ApiError` with the
   * message of the backend.
   */
  async verifyEmail(token: string): Promise<EmailVerificationDto> {
    return this.request(
      this.http.post<EmailVerificationDto>('/api/v1/auth/verify-email', { token }),
    );
  }

  /** S2: creates a clinic and its first administrator; the clinic stays pending (S3). */
  signup(payload: SignupPayload): Promise<SignupAcceptedDto> {
    return this.request(this.http.post<SignupAcceptedDto>('/api/v1/public/signup', payload));
  }

  /** S3: burns the single-use token and activates the clinic. */
  confirmSignup(token: string): Promise<SignupConfirmDto> {
    return this.request(
      this.http.post<SignupConfirmDto>('/api/v1/public/signup/confirm', { token }),
    );
  }

  /** S3: sends the confirmation link again; the answer is always the same (S5). */
  resendSignup(email: string): Promise<void> {
    return this.request(this.http.post<void>('/api/v1/public/signup/resend', { email }));
  }

  /** S4: live slug check for the signup form. */
  slugAvailability(slug: string): Promise<SlugAvailabilityDto> {
    const params = new HttpParams().set('slug', slug);
    return this.request(
      this.http.get<SlugAvailabilityDto>('/api/v1/public/signup/slug-availability', { params }),
    );
  }

  /** S6: the administrator's «Primeros pasos» rows. */
  async onboardingChecklist(): Promise<OnboardingChecklistItemDto[]> {
    return this.request(
      this.http.get<OnboardingChecklistItemDto[]>('/api/v1/onboarding/checklist', {
        headers: this.auth(),
      }),
    );
  }

  async dentists(): Promise<DentistDto[]> {
    return this.request(this.http.get<DentistDto[]>('/api/v1/public/dentists'));
  }

  /** Staff catalog with the linked user ids; needs a staff token. */
  async staffDentists(): Promise<StaffDentistDto[]> {
    return this.request(this.http.get<StaffDentistDto[]>('/api/v1/dentists', { headers: this.auth() }));
  }

  /** Own profile of the signed-in dentist; the backend resolves it from the JWT. */
  async dentistProfile(): Promise<DentistProfileDto> {
    return this.request(
      this.http.get<DentistProfileDto>('/api/v1/dentists/me/profile', { headers: this.auth() }),
    );
  }

  async saveDentistProfile(payload: DentistProfilePayload): Promise<DentistProfileDto> {
    return this.request(
      this.http.put<DentistProfileDto>('/api/v1/dentists/me/profile', payload, {
        headers: this.auth(),
      }),
    );
  }

  /** Uploads the photo as `multipart/form-data`; the browser sets the boundary. */
  async uploadDentistPhoto(file: File): Promise<DentistProfileDto> {
    const body = new FormData();
    body.append('photo', file);
    return this.request(
      this.http.put<DentistProfileDto>('/api/v1/dentists/me/photo', body, {
        headers: this.auth(),
      }),
    );
  }

  async procedures(): Promise<ProcedureDto[]> {
    return this.request(this.http.get<ProcedureDto[]>('/api/v1/public/procedures'));
  }

  /** Active assistants of the clinic, as «Nuestro equipo» lists them (S5). */
  async assistants(): Promise<AssistantDto[]> {
    return this.request(this.http.get<AssistantDto[]>('/api/v1/public/assistants'));
  }

  /** Own profile of the signed-in assistant; the backend resolves it from the JWT. */
  async assistantProfile(): Promise<AssistantProfileDto> {
    return this.request(
      this.http.get<AssistantProfileDto>('/api/v1/assistants/me/profile', { headers: this.auth() }),
    );
  }

  async saveAssistantProfile(payload: AssistantProfilePayload): Promise<AssistantProfileDto> {
    return this.request(
      this.http.put<AssistantProfileDto>('/api/v1/assistants/me/profile', payload, {
        headers: this.auth(),
      }),
    );
  }

  /** Uploads the profile photo as `multipart/form-data` with part `photo`. */
  async uploadAssistantPhoto(file: File): Promise<AssistantProfileDto> {
    const body = new FormData();
    body.append('photo', file);
    return this.request(
      this.http.put<AssistantProfileDto>('/api/v1/assistants/me/photo', body, {
        headers: this.auth(),
      }),
    );
  }

  /** Staff catalog with inactive entries and their dentists; needs a staff token. */
  async adminProcedures(): Promise<AdminProcedureDto[]> {
    return this.request(
      this.http.get<AdminProcedureDto[]>('/api/v1/procedures', { headers: this.auth() }),
    );
  }

  async createProcedure(payload: CreateProcedurePayload): Promise<AdminProcedureDto> {
    return this.request(
      this.http.post<AdminProcedureDto>('/api/v1/procedures', payload, { headers: this.auth() }),
    );
  }

  async updateProcedure(id: number, payload: UpdateProcedurePayload): Promise<AdminProcedureDto> {
    return this.request(
      this.http.put<AdminProcedureDto>(`/api/v1/procedures/${id}`, payload, { headers: this.auth() }),
    );
  }

  async updateProcedureDentists(
    id: number,
    dentistIds: number[],
  ): Promise<AdminProcedureDto> {
    return this.request(
      this.http.put<AdminProcedureDto>(
        `/api/v1/procedures/${id}/dentists`,
        { dentistIds },
        { headers: this.auth() },
      ),
    );
  }

  async setProcedureActive(id: number, active: boolean): Promise<AdminProcedureDto> {
    return this.request(
      this.http.patch<AdminProcedureDto>(
        `/api/v1/procedures/${id}/${active ? 'activar' : 'desactivar'}`,
        {},
        { headers: this.auth() },
      ),
    );
  }

  async availability(dentistId: string, procedureId: string, date: string): Promise<AvailabilityDto> {
    const params = new HttpParams()
      .set('dentistId', dentistId)
      .set('procedureId', procedureId)
      .set('date', date);
    return this.request(this.http.get<AvailabilityDto>('/api/v1/public/availability', { params }));
  }

  /**
   * Same free slots as the public read, for the staff screens. It is its own endpoint
   * because the public one carries a brake per client IP that the clinic's staff shares
   * with its patients; the staff read needs the session and is not counted there.
   */
  async staffAvailability(dentistId: string, procedureId: string, date: string): Promise<AvailabilityDto> {
    const params = new HttpParams()
      .set('dentistId', dentistId)
      .set('procedureId', procedureId)
      .set('date', date);
    return this.request(
      this.http.get<AvailabilityDto>('/api/v1/appointments/availability', { params, headers: this.auth() }),
    );
  }

  /** Starts the WhatsApp verification and returns the code the patient must send. */
  async startPhoneVerification(phone: string): Promise<PhoneVerificationStartDto> {
    return this.request(
      this.http.post<PhoneVerificationStartDto>('/api/v1/public/phone-verifications', { phone }),
    );
  }

  /** Polls for the token once the patient has sent the WhatsApp message. */
  async exchangeVerificationToken(verificationId: string): Promise<PhoneVerificationTokenDto> {
    const id = encodeURIComponent(verificationId);
    return this.request(
      this.http.post<PhoneVerificationTokenDto>(`/api/v1/public/phone-verifications/${id}/token`, {}),
    );
  }

  async bookPublic(payload: BookAppointmentPayload): Promise<PublicAppointmentDto> {
    return this.request(this.http.post<PublicAppointmentDto>('/api/v1/public/appointments', payload));
  }

  async managed(token: string): Promise<ManagedAppointmentDto> {
    return this.request(
      this.http.get<ManagedAppointmentDto>(`/api/v1/public/appointments/manage/${encodeURIComponent(token)}`),
    );
  }

  async confirmManaged(token: string): Promise<ManagedAppointmentDto> {
    return this.request(
      this.http.post<ManagedAppointmentDto>(
        `/api/v1/public/appointments/manage/${encodeURIComponent(token)}/confirm`,
        {},
      ),
    );
  }

  async cancelManaged(token: string): Promise<ManagedAppointmentDto> {
    return this.request(
      this.http.post<ManagedAppointmentDto>(
        `/api/v1/public/appointments/manage/${encodeURIComponent(token)}/cancel`,
        {},
      ),
    );
  }

  async rescheduleManaged(token: string, date: string, time: string): Promise<ManagedAppointmentDto> {
    return this.request(
      this.http.post<ManagedAppointmentDto>(
        `/api/v1/public/appointments/manage/${encodeURIComponent(token)}/reschedule`,
        { date, time },
      ),
    );
  }

  /** Patient self-service deletion: cancels future appointments and anonymizes the patient. */
  async deleteManagedData(token: string): Promise<{ deleted: boolean }> {
    return this.request(
      this.http.post<{ deleted: boolean }>(
        `/api/v1/public/appointments/manage/${encodeURIComponent(token)}/delete-data`,
        {},
      ),
    );
  }

  /** Staff-only export of one patient's data and authorization records. */
  async exportPatient(id: number): Promise<{ blob: Blob; filename: string }> {
    const response = await this.request(
      this.http.get(`/api/v1/patients/${id}/export`, {
        headers: this.auth(),
        responseType: 'blob',
        observe: 'response',
      }),
    );
    return {
      blob: response.body ?? new Blob(),
      filename: this.filename(response) ?? `paciente-${id}.json`,
    };
  }

  async agenda(date: string, dentistId?: string): Promise<StaffAppointmentDto[]> {
    let params = new HttpParams().set('date', date);
    if (dentistId) params = params.set('dentistId', dentistId);
    return this.request(
      this.http.get<StaffAppointmentDto[]>('/api/v1/appointments', { params, headers: this.auth() }),
    );
  }

  async bookStaff(payload: BookAppointmentPayload): Promise<StaffAppointmentDto> {
    return this.request(
      this.http.post<StaffAppointmentDto>('/api/v1/appointments', payload, { headers: this.auth() }),
    );
  }

  async changeStatus(id: string, status: string): Promise<StaffAppointmentDto> {
    return this.request(
      this.http.patch<StaffAppointmentDto>(`/api/v1/appointments/${id}/status`, { status }, { headers: this.auth() }),
    );
  }

  async rescheduleStaff(id: string, date: string, time: string): Promise<StaffAppointmentDto> {
    return this.request(
      this.http.patch<StaffAppointmentDto>(
        `/api/v1/appointments/${id}/reschedule`,
        { date, time },
        { headers: this.auth() },
      ),
    );
  }

  async report(query: ReportQuery): Promise<ReportDto> {
    return this.request(
      this.http.get<ReportDto>('/api/v1/reports', {
        params: this.reportParams(query),
        headers: this.auth(),
      }),
    );
  }

  async exportReport(query: ReportQuery): Promise<{ blob: Blob; filename: string }> {
    const response = await this.request(
      this.http.get('/api/v1/reports/export', {
        params: this.reportParams(query),
        headers: this.auth(),
        responseType: 'blob',
        observe: 'response',
      }),
    );
    const extension = query.format === 'pdf' ? 'pdf' : 'csv';
    return {
      blob: response.body ?? new Blob(),
      filename: this.filename(response) ?? `reporte-${query.from}-${query.to}.${extension}`,
    };
  }

  /** Generated reports, newest first, at most 50 entries. */
  async reportHistory(): Promise<ReportHistoryDto[]> {
    return this.request(this.http.get<ReportHistoryDto[]>('/api/v1/reports/history', { headers: this.auth() }));
  }

  /** Downloads the stored PDF of a generated report. */
  async downloadReportPdf(id: number, from: string, to: string): Promise<{ blob: Blob; filename: string }> {
    const response = await this.request(
      this.http.get(`/api/v1/reports/history/${id}/pdf`, {
        headers: this.auth(),
        responseType: 'blob',
        observe: 'response',
      }),
    );
    return {
      blob: response.body ?? new Blob(),
      filename: this.filename(response) ?? `reporte-${from}-${to}.pdf`,
    };
  }

  /** One page of the append-only audit trail (RF17); pages are 0-based. */
  async audit(query: AuditQuery): Promise<AuditPageDto> {
    return this.request(
      this.http.get<AuditPageDto>('/api/v1/audit', {
        params: this.auditParams(query),
        headers: this.auth(),
      }),
    );
  }

  /** Actions that can be used as an audit filter, with their Spanish labels. */
  async auditActions(): Promise<AuditActionDto[]> {
    return this.request(this.http.get<AuditActionDto[]>('/api/v1/audit/actions', { headers: this.auth() }));
  }

  /** Staff of the clinic that can be used as an audit filter. */
  async auditUsers(): Promise<AuditUserDto[]> {
    return this.request(this.http.get<AuditUserDto[]>('/api/v1/audit/users', { headers: this.auth() }));
  }

  /** CSV export of the audit trail with the same filters as `audit`. */
  async exportAuditCsv(query: AuditQuery): Promise<{ blob: Blob; filename: string }> {
    const response = await this.request(
      this.http.get('/api/v1/audit/export.csv', {
        params: this.auditParams(query),
        headers: this.auth(),
        responseType: 'blob',
        observe: 'response',
      }),
    );
    return {
      blob: response.body ?? new Blob(),
      filename: this.filename(response) ?? `auditoria-${query.from}-${query.to}.csv`,
    };
  }

  /**
   * Settings of the clinic of the staff token (S8): the public profile plus the
   * reminder times. Needs an AUXILIAR token.
   */
  async clinicSettings(): Promise<ClinicSettingsDto> {
    return this.request(
      this.http.get<ClinicSettingsDto>('/api/v1/clinic/settings', { headers: this.auth() }),
    );
  }

  /** Replaces the editable profile of the clinic and answers with what the backend stored. */
  async saveClinicSettings(payload: UpdateClinicSettingsPayload): Promise<ClinicSettingsDto> {
    return this.request(
      this.http.put<ClinicSettingsDto>('/api/v1/clinic/settings', payload, {
        headers: this.auth(),
      }),
    );
  }

  /**
   * Replaces the logo of the clinic as `multipart/form-data` (part `logo`) and answers with
   * the URL it stored. The logo has its own column, so it travels on its own request instead
   * of inside the settings payload. Needs an AUXILIAR token.
   */
  async uploadClinicLogo(file: File): Promise<{ logoUrl: string }> {
    const body = new FormData();
    body.append('logo', file);
    return this.request(
      this.http.put<{ logoUrl: string }>('/api/v1/clinic/settings/logo', body, {
        headers: this.auth(),
      }),
    );
  }

  /**
   * Replaces the tab icon as `multipart/form-data` (part `favicon`) and answers with the URL
   * it stored. It has its own column, so it never travels inside the settings payload.
   * Needs an AUXILIAR token.
   */
  async uploadClinicFavicon(file: File): Promise<{ faviconUrl: string }> {
    const body = new FormData();
    body.append('favicon', file);
    return this.request(
      this.http.put<{ faviconUrl: string }>('/api/v1/clinic/settings/favicon', body, {
        headers: this.auth(),
      }),
    );
  }

  /** Removes the clinic logo, so the site falls back to the packaged mark. */
  async removeClinicLogo(): Promise<void> {
    return this.request(
      this.http.delete<void>('/api/v1/clinic/settings/logo', { headers: this.auth() }),
    );
  }

  /** Removes the tab icon, so the browser falls back to the packaged one. */
  async removeClinicFavicon(): Promise<void> {
    return this.request(
      this.http.delete<void>('/api/v1/clinic/settings/favicon', { headers: this.auth() }),
    );
  }

  /**
   * Photos of the home carousel, in the order the auxiliary chose. Needs an AUXILIAR
   * token; the carousel has its own endpoints because the settings body never carries it.
   */
  async clinicGallery(): Promise<ClinicGalleryImageDto[]> {
    return this.request(
      this.http.get<ClinicGalleryImageDto[]>('/api/v1/clinic/settings/gallery', {
        headers: this.auth(),
      }),
    );
  }

  /** Uploads one carousel photo (`multipart/form-data`, part `image`) and answers it. */
  async uploadClinicGalleryImage(file: File, alt?: string): Promise<ClinicGalleryImageDto> {
    const body = new FormData();
    body.append('image', file);
    if (alt) body.append('alt', alt);
    return this.request(
      this.http.post<ClinicGalleryImageDto>('/api/v1/clinic/settings/gallery', body, {
        headers: this.auth(),
      }),
    );
  }

  /** Rewrites the description the carousel uses as `alt`; empty clears it. */
  async updateClinicGalleryImageAlt(
    imageId: number,
    alt: string | null,
  ): Promise<ClinicGalleryImageDto> {
    return this.request(
      this.http.patch<ClinicGalleryImageDto>(
        `/api/v1/clinic/settings/gallery/${imageId}`,
        { alt },
        { headers: this.auth() },
      ),
    );
  }

  /** Sends the whole carousel in its new order and answers it already ordered. */
  async reorderClinicGallery(ids: number[]): Promise<ClinicGalleryImageDto[]> {
    return this.request(
      this.http.put<ClinicGalleryImageDto[]>(
        '/api/v1/clinic/settings/gallery/order',
        { ids },
        { headers: this.auth() },
      ),
    );
  }

  /** Removes one photo from the carousel; the backend deactivates it, never deletes it. */
  async removeClinicGalleryImage(imageId: number): Promise<void> {
    return this.request(
      this.http.delete<void>(`/api/v1/clinic/settings/gallery/${imageId}`, {
        headers: this.auth(),
      }),
    );
  }

  /**
   * Platform screens (S8): every clinic with its state and its domain. Needs a
   * PLATAFORMA token, which carries no clinic; the backend answers 403 to any other role.
   */
  async platformClinics(): Promise<PlatformClinicDto[]> {
    return this.request(
      this.http.get<PlatformClinicDto[]>('/api/v1/platform/clinics', { headers: this.auth() }),
    );
  }

  /**
   * RNF08: one clinic's usage counters for the platform panel. Needs a PLATAFORMA
   * token; the backend answers 403 to any other role and 404 to an unknown clinic.
   */
  async platformClinicMetrics(id: number): Promise<ClinicMetricsDto> {
    return this.request(
      this.http.get<ClinicMetricsDto>(`/api/v1/platform/clinics/${id}/metrics`, {
        headers: this.auth(),
      }),
    );
  }

  /** Creates a clinic with its first auxiliary; the backend answers 201 with the new clinic. */
  async createClinic(payload: CreateClinicPayload): Promise<PlatformClinicDto> {
    return this.request(
      this.http.post<PlatformClinicDto>('/api/v1/platform/clinics', payload, {
        headers: this.auth(),
      }),
    );
  }

  /**
   * Reissues the confirmation link of a clinic's pending first auxiliary (S5). The recovery
   * path of a clinic created from this panel: it resolves the pending account from the clinic
   * id alone, so a creation answered with `invitationDelivered: false` can be recovered.
   */
  async resendAssistantVerification(id: number): Promise<void> {
    return this.request(
      this.http.post<void>(`/api/v1/platform/clinics/${id}/assistant/verification`, {}, {
        headers: this.auth(),
      }),
    );
  }

  /** Activates or deactivates a clinic; the PATCH carries only the new state. */
  async setClinicActive(id: number, active: boolean): Promise<PlatformClinicDto> {
    return this.request(
      this.http.patch<PlatformClinicDto>(
        `/api/v1/platform/clinics/${id}`,
        { active },
        { headers: this.auth() },
      ),
    );
  }

  /** Registers the custom domain of a clinic; the PATCH carries only the domain. */
  async setClinicDomain(id: number, customDomain: string): Promise<PlatformClinicDto> {
    return this.request(
      this.http.patch<PlatformClinicDto>(
        `/api/v1/platform/clinics/${id}`,
        { customDomain },
        { headers: this.auth() },
      ),
    );
  }

  /** RF19: changes the plan of a clinic and its Pro expiry (null means no expiry). */
  async setClinicPlan(id: number, payload: UpdateClinicPlanPayload): Promise<PlatformClinicDto> {
    return this.request(
      this.http.patch<PlatformClinicDto>(`/api/v1/platform/clinics/${id}/plan`, payload, {
        headers: this.auth(),
      }),
    );
  }

  /** RF19: plan, expiry and usage of the caller's clinic; ADMIN only. */
  async plan(): Promise<ClinicPlanDto> {
    return this.request(this.http.get<ClinicPlanDto>('/api/v1/plan', { headers: this.auth() }));
  }

  /** Stores the WhatsApp credentials of a clinic; the answer never includes the token. */
  async saveClinicWhatsApp(
    id: number,
    payload: ClinicWhatsAppPayload,
  ): Promise<ClinicWhatsAppDto> {
    return this.request(
      this.http.put<ClinicWhatsAppDto>(`/api/v1/platform/clinics/${id}/whatsapp`, payload, {
        headers: this.auth(),
      }),
    );
  }

  /**
   * Stores the SMTP mailbox of a clinic (S4); the answer never includes the application
   * password, so the screen cannot show the stored secret again.
   */
  async saveClinicEmail(id: number, payload: ClinicEmailPayload): Promise<ClinicEmailDto> {
    return this.request(
      this.http.put<ClinicEmailDto>(`/api/v1/platform/clinics/${id}/email`, payload, {
        headers: this.auth(),
      }),
    );
  }

  /**
   * Complete JSON copy of a clinic, the backup the platform keeps before deleting it (S3).
   * The answer names the file `clinica-{slug}.json` through `Content-Disposition`.
   */
  async exportPlatformClinic(id: number): Promise<{ blob: Blob; filename: string }> {
    const response = await this.request(
      this.http.get(`/api/v1/platform/clinics/${id}/export`, {
        headers: this.auth(),
        responseType: 'blob',
        observe: 'response',
      }),
    );
    return {
      blob: response.body ?? new Blob(),
      filename: this.filename(response) ?? `clinica-${id}.json`,
    };
  }

  /**
   * Deletes a suspended clinic and everything it owns (S2/S4). The typed slug confirms the
   * intent, so a wrong value is rejected instead of deleting the wrong clinic.
   */
  async deletePlatformClinic(id: number, confirmSlug: string): Promise<void> {
    return this.request(
      this.http.delete<void>(`/api/v1/platform/clinics/${id}`, {
        headers: this.auth(),
        body: { confirmSlug },
      }),
    );
  }

  /**
   * Status of the clinic's own WhatsApp connection (B13). The clinic comes from the JWT;
   * the answer never includes the token or the PIN.
   */
  async clinicWhatsAppStatus(): Promise<WhatsAppStatusDto> {
    return this.request(
      this.http.get<WhatsAppStatusDto>('/api/v1/clinic/whatsapp/status', {
        headers: this.auth(),
      }),
    );
  }

  /** Creates the single-use embedded-signup intent that the browser hands to Meta (B13). */
  async createWhatsAppSignupIntent(): Promise<EmbeddedSignupIntentDto> {
    return this.request(
      this.http.post<EmbeddedSignupIntentDto>(
        '/api/v1/clinic/whatsapp/embedded-signup-intents',
        {},
        { headers: this.auth() },
      ),
    );
  }

  /** Sends the Meta code plus the PIN; answers the resulting WhatsApp status (B13). */
  async completeWhatsAppSignup(
    payload: EmbeddedSignupCompletionPayload,
  ): Promise<WhatsAppStatusDto> {
    return this.request(
      this.http.post<WhatsAppStatusDto>(
        '/api/v1/clinic/whatsapp/embedded-signup-completions',
        payload,
        { headers: this.auth() },
      ),
    );
  }

  /** Stores the template names of the clinic without resending the token (B13). */
  async saveClinicWhatsAppTemplates(
    payload: WhatsAppTemplatesPayload,
  ): Promise<WhatsAppStatusDto> {
    return this.request(
      this.http.put<WhatsAppStatusDto>('/api/v1/clinic/whatsapp/templates', payload, {
        headers: this.auth(),
      }),
    );
  }

  /** Status of one clinic's WhatsApp connection from the platform panel (B13). */
  async platformWhatsAppStatus(id: number): Promise<WhatsAppStatusDto> {
    return this.request(
      this.http.get<WhatsAppStatusDto>(`/api/v1/platform/clinics/${id}/whatsapp`, {
        headers: this.auth(),
      }),
    );
  }

  /** Creates an embedded-signup intent for a clinic from the platform panel (B13). */
  async createPlatformWhatsAppSignupIntent(id: number): Promise<EmbeddedSignupIntentDto> {
    return this.request(
      this.http.post<EmbeddedSignupIntentDto>(
        `/api/v1/platform/clinics/${id}/whatsapp/embedded-signup-intents`,
        {},
        { headers: this.auth() },
      ),
    );
  }

  /** Completes an embedded signup for a clinic from the platform panel (B13). */
  async completePlatformWhatsAppSignup(
    id: number,
    payload: EmbeddedSignupCompletionPayload,
  ): Promise<WhatsAppStatusDto> {
    return this.request(
      this.http.post<WhatsAppStatusDto>(
        `/api/v1/platform/clinics/${id}/whatsapp/embedded-signup-completions`,
        payload,
        { headers: this.auth() },
      ),
    );
  }

  /** Stores the template names of a clinic from the platform panel (B13). */
  async savePlatformWhatsAppTemplates(
    id: number,
    payload: WhatsAppTemplatesPayload,
  ): Promise<WhatsAppStatusDto> {
    return this.request(
      this.http.put<WhatsAppStatusDto>(`/api/v1/platform/clinics/${id}/whatsapp/templates`, payload, {
        headers: this.auth(),
      }),
    );
  }

  /** Headers of the staff session, shared with clients that reuse the same bearer token. */
  staffHeaders(): HttpHeaders {
    return this.auth();
  }

  private auth(): HttpHeaders {
    const token = this.bearer();
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  private reportParams(query: ReportQuery): HttpParams {
    let params = new HttpParams().set('from', query.from).set('to', query.to);
    if (query.dentistId) params = params.set('dentistId', query.dentistId);
    if (query.format === 'pdf') params = params.set('format', 'pdf');
    return params;
  }

  private auditParams(query: AuditQuery): HttpParams {
    let params = new HttpParams().set('from', query.from).set('to', query.to);
    if (query.userId) params = params.set('userId', query.userId);
    if (query.action) params = params.set('action', query.action);
    if (query.page !== undefined) params = params.set('page', String(query.page));
    if (query.size !== undefined) params = params.set('size', String(query.size));
    return params;
  }

  private filename(response: HttpResponse<Blob>): string | null {
    const header = response.headers.get('content-disposition') ?? '';
    const match = /filename="?([^";]+)"?/i.exec(header);
    return match?.[1] ?? null;
  }

  private async request<T>(request: Observable<T>): Promise<T> {
    const bearer = this.bearer();
    try {
      return await firstValueFrom(request);
    } catch (error) {
      const apiError = toApiError(error);
      if (bearer !== null && this.isClinicRejection(apiError)) {
        this.rejectBearer(`Bearer ${bearer}`, 'clinic');
      }
      throw apiError;
    }
  }

  /** True when an authenticated call failed because of the clinic of the token (S10). */
  private isClinicRejection(error: ApiError): boolean {
    return this.bearer() !== null && error.code !== null && CLINIC_REJECTION_CODES.has(error.code);
  }
}
