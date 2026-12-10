/** Wire shapes returned by the Spring Boot API. IDs arrive as numbers. */

export type ApiRole = 'AUXILIAR' | 'ODONTOLOGO' | 'ADMIN' | 'PLATAFORMA';
export type ApiStatus =
  | 'PENDIENTE'
  | 'CONFIRMADA'
  | 'CANCELADA'
  | 'REPROGRAMADA'
  | 'ATENDIDA'
  | 'NO_ASISTIO';
export type ApiOrigin = 'WEB' | 'MANUAL';

export interface LoginResponseDto {
  token: string;
  tokenType: string;
  expiresInSeconds: number;
  user: {
    id: number;
    name: string;
    email: string;
    /** Legacy single value; `roles` is the source of truth. */
    role: ApiRole;
    roles?: ApiRole[];
    permissions?: string[];
    active: boolean;
  };
}

/** GET /api/v1/public/dentists: the backend lists active dentists only. */
export interface DentistDto {
  id: number;
  name: string;
  specialty: string;
  photoUrl: string | null;
  academicTitles: string[];
  description: string | null;
}

/**
 * GET /api/v1/public/assistants: active assistants only, with the name and photo they
 * publish in «Nuestro equipo». Never carries mail, phone, user or Cloudinary ids.
 */
export interface AssistantDto {
  id: number;
  name: string;
  /**
   * Her own position, shown under her name in «Nuestro equipo» (S3/S5). Absent on
   * payloads older than migration V31 or from a backend that has not deployed it yet;
   * the adapter falls back to «Auxiliar administrativa».
   */
  position?: string;
  photoUrl: string | null;
  description: string | null;
}

/** POST /api/v1/auth/verify-email: the account whose address the token proved (S5). */
export interface EmailVerificationDto {
  email: string;
  verified: boolean;
}

/** GET/PUT /api/v1/dentists/me/profile. Absent optional values arrive as null. */
export interface DentistProfileDto {
  id: number;
  /** Null for a single-token legacy name (e.g. "Ana") that has no first name. */
  firstName: string | null;
  secondName: string | null;
  /** Null for a single-token legacy name (e.g. "Ana") that has no surname. */
  firstSurname: string | null;
  secondSurname: string | null;
  fullName: string;
  specialty: string;
  photoUrl: string | null;
  /** Null for dentists that existed before migration V5 and have not edited their profile. */
  academicTitles: string[] | null;
  /** Null for dentists that existed before migration V5 and have not edited their profile. */
  description: string | null;
}

/** PUT /api/v1/dentists/me/profile body. */
export interface DentistProfilePayload {
  firstName: string;
  secondName: string | null;
  firstSurname: string;
  secondSurname: string | null;
  academicTitles: string[];
  description: string;
}

/** GET/PUT /api/v1/assistants/me/profile. Absent optional values arrive as null. */
export interface AssistantProfileDto {
  id: number;
  /** Null for a single-token legacy name (e.g. "Ana") that has no first name. */
  firstName: string | null;
  secondName: string | null;
  /** Null for a single-token legacy name (e.g. "Ana") that has no surname. */
  firstSurname: string | null;
  secondSurname: string | null;
  fullName: string;
  /** Her own position (S2); absent on payloads older than migration V31. */
  position?: string;
  photoUrl: string | null;
  /** Null for assistants that existed before migration V24 and never edited their profile. */
  description: string | null;
}

/** PUT /api/v1/assistants/me/profile body. */
export interface AssistantProfilePayload {
  firstName: string;
  secondName: string | null;
  firstSurname: string;
  secondSurname: string | null;
  /** Her own position (S2). Required by the backend; always sent by the form. */
  position: string;
  description: string;
}

/** GET /api/v1/dentists (staff): adds the linked staff user and the active flag. */
export interface StaffDentistDto extends DentistDto {
  userId: number | null;
  active: boolean;
}

/** GET /api/v1/public/procedures: the backend lists active procedures only. */
export interface ProcedureDto {
  id: number;
  name: string;
  durationMinutes: number;
  priceCop: number;
  /** Dentists who perform the procedure; absent on older payloads. */
  dentistIds?: number[];
}

export interface AvailabilityDto {
  dentistId: number;
  date: string;
  procedureId: number;
  slots: string[];
}

export interface PublicAppointmentDto {
  id: number;
  code: string;
  dentistId: number;
  dentistName: string;
  procedureId: number;
  procedureName: string;
  date: string;
  time: string;
  durationMinutes: number;
  status: ApiStatus;
}

/** POST /api/v1/public/phone-verifications: starts the WhatsApp verification. */
export interface PhoneVerificationStartDto {
  verificationId: string;
  code: string;
  whatsappUrl: string;
  expiresAt: string;
}

/** POST /api/v1/public/phone-verifications/{id}/token: opaque proof of phone ownership. */
export interface PhoneVerificationTokenDto {
  verificationToken: string;
  /** The verified phone already has an active appointment (CP-RF07-06). */
  activeAppointment: boolean;
}

export interface ManagedAppointmentDto {
  id: number;
  code: string;
  dentistId: number;
  procedureId: number;
  patientName: string;
  patientPhone: string;
  dentistName: string;
  procedureName: string;
  date: string;
  time: string;
  durationMinutes: number;
  status: ApiStatus;
}

export interface StaffAppointmentDto {
  id: number;
  code: string;
  patientId: number;
  patientName: string;
  patientPhone: string;
  dentistId: number;
  dentistName: string;
  procedureId: number;
  procedureName: string;
  date: string;
  time: string;
  durationMinutes: number;
  status: ApiStatus;
  origin: ApiOrigin;
  reminderStatus: 'PROGRAMADO' | 'ENVIADO' | 'FALLIDO' | 'CANCELADO' | null;
  reminderAttempts: number;
}

export interface ReportCountsDto {
  pending: number;
  confirmed: number;
  rescheduled: number;
  cancelled: number;
  attended: number;
  noShow: number;
}

export interface DailyReportDto {
  date: string;
  total: number;
  counts: ReportCountsDto;
}

export interface ReportDto {
  from: string;
  to: string;
  dentistId: number | null;
  total: number;
  attended: number;
  cancelled: number;
  noShow: number;
  noShowRate: number;
  daily: DailyReportDto[];
}

export interface ReportHistoryDto {
  id: number;
  from: string;
  to: string;
  dentistId: number | null;
  dentistName: string | null;
  generatedAt: string;
  generatedBy: string;
}

export type AuditActorType = 'STAFF' | 'PACIENTE' | 'SISTEMA';

/** One append-only audit entry (RF17). `userName` is staff-only, never a patient name. */
export interface AuditEntryDto {
  id: number;
  occurredAt: string;
  actorType: AuditActorType;
  userId: number | null;
  userName: string | null;
  roles: string[];
  action: string;
  targetType: string;
  targetId: string | null;
  ip: string | null;
}

export interface AuditPageDto {
  items: AuditEntryDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Action code and its Spanish label for the filter. */
export interface AuditActionDto {
  code: string;
  label: string;
}

/** Staff member that can be filtered by userId. */
export interface AuditUserDto {
  id: number;
  name: string;
}

export interface AuditQuery {
  from: string;
  to: string;
  userId?: string;
  action?: string;
  page?: number;
  size?: number;
}

/** One opening window of the clinic settings; `start`/`end` are `HH:mm` text, `end` exclusive. */
export interface ClinicShiftDto {
  name: string;
  start: string;
  end: string;
}

/** Opening windows of one weekday, `dayOfWeek` 1 = Monday … 7 = Sunday (S4). */
export interface ClinicScheduleDayDto {
  dayOfWeek: number;
  shifts: ClinicShiftDto[];
}

/** Logo, tab icon and colour of the clinic; every value is null until the clinic sets it. */
export interface ClinicBrandingDto {
  logoUrl: string | null;
  primaryColor: string | null;
  accentColor: string | null;
  siteDescription: string | null;
  /**
   * Tab icon. Read-only for the settings screen: it is set by
   * `PUT /api/v1/clinic/settings/favicon` and the settings body never carries it.
   * Optional so the stored `ClinicSettingsDto` fixtures that predate the favicon keep
   * compiling; the backend always sends the key (null when the clinic has none).
   */
  faviconUrl?: string | null;
}

/** Reminder send times as `HH:mm` text. */
export interface ReminderTimesDto {
  dayBefore: string;
  sameDay: string;
}

/** One photo of the home carousel (S5); `alt` is the description the auxiliary wrote. */
export interface ClinicGalleryImageDto {
  id: number;
  url: string;
  alt: string | null;
  position: number;
}

/**
 * GET/PUT `/api/v1/clinic/settings` (S8): the public profile of the clinic plus the
 * reminder times. `slug` is read-only, and so are `timeZone`/`countryCode`, which the
 * PUT still requires.
 */
export interface ClinicSettingsDto {
  slug: string;
  name: string;
  shortName: string;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  timeZone: string;
  countryCode: string;
  schedule: ClinicScheduleDayDto[];
  /** Null when the clinic never set its brand. */
  branding: ClinicBrandingDto | null;
  /** Photos of the home carousel, already in the order the auxiliary chose. */
  gallery: ClinicGalleryImageDto[];
  privacyPolicy: string | null;
  /** Null when the clinic has no stored reminder times. */
  reminderTimes: ReminderTimesDto | null;
}

/**
 * PUT `/api/v1/clinic/settings` body: every field the auxiliary may change. The carousel
 * lives outside this payload: its own endpoints upload, describe and order the photos.
 */
export type UpdateClinicSettingsPayload = Omit<ClinicSettingsDto, 'slug' | 'gallery'>;

/** One clinic as the platform screens see it (`PlatformClinicResponse`). */
export interface PlatformClinicDto {
  id: number;
  slug: string;
  name: string;
  shortName: string;
  timeZone: string;
  countryCode: string;
  active: boolean;
  /** Null until the platform registers the domain of the clinic. */
  customDomain: string | null;
  /**
   * Only meaningful on the creation answer: `false` when the clinic and its pending first
   * auxiliary were created but their confirmation link could not be issued or delivered,
   * so the panel must resend it. Always `true` on the list and every other route.
   */
  invitationDelivered: boolean;
  /**
   * Set once the clinic is deleted (S2/S4): the row is a tombstone, the slug stays reserved
   * and the clinic never resolves again. Null while the clinic exists.
   */
  deletedAt: string | null;
  /** RF19: the plan that governs the clinic's limits. */
  plan: ClinicPlan;
  /** RF19: last day the Pro plan is valid (`YYYY-MM-DD`); null means no expiry. */
  planExpiresOn: string | null;
}

/**
 * RNF08: one clinic's usage counters as the platform panel shows them
 * (`ClinicMetrics`). Read with the platform datasource, so row level security is
 * bypassed for this read-only summary.
 */
export interface ClinicMetricsDto {
  appointmentsThisMonth: number;
  patients: number;
  activeDentists: number;
  remindersSent30d: number;
  remindersFailed30d: number;
  /** ISO-8601 instant of the last successful staff sign-in; null when nobody signed in. */
  lastStaffLoginAt: string | null;
}

/** RF19: the two plans the platform sells. */
export type ClinicPlan = 'GRATIS' | 'PRO';

/**
 * POST `/api/v1/platform/clinics` body (`CreateClinicRequest`). The scope of the project is
 * national (S1), so the clinic is not asked for a time zone nor a phone prefix: the backend
 * stores `America/Bogota` and `57` for every new clinic.
 */
export interface CreateClinicPayload {
  slug: string;
  name: string;
  shortName: string;
  appointmentPrefix: string;
  firstAssistant: {
    name: string;
    email: string;
    password: string;
  };
}

/**
 * PATCH `/api/v1/platform/clinics/{id}` body: exactly one of the two fields travels
 * (`UpdatePlatformClinicRequest`), because the request cannot tell the two changes apart.
 */
export type UpdatePlatformClinicPayload = { active: boolean } | { customDomain: string };

/**
 * PATCH `/api/v1/platform/clinics/{id}/plan` body (RF19). Pro accepts a date or `null` for
 * no expiry; Gratis ignores both, so the backend clears `planExpiresOn`.
 */
export interface UpdateClinicPlanPayload {
  plan: ClinicPlan;
  expiresOn: string | null;
}

/** Monthly usage of the plan limits. Both limits are null on Pro (no ceiling). */
export interface ClinicPlanUsageDto {
  appointmentsThisMonth: number;
  appointmentLimit: number | null;
  activeDentists: number;
  dentistLimit: number | null;
}

/** GET `/api/v1/plan` (ADMIN): the plan of the caller's clinic and its current usage. */
export interface ClinicPlanDto {
  plan: ClinicPlan;
  expiresOn: string | null;
  /** True during the 7 days before a Pro expiry (and until it expires). */
  expiringSoon: boolean;
  usage: ClinicPlanUsageDto;
  contactEmail: string;
}

/** PUT `/api/v1/platform/clinics/{id}/whatsapp` body (`ClinicWhatsAppRequest`). */
export interface ClinicWhatsAppPayload {
  phoneNumberId: string;
  businessNumber: string;
  token: string;
  reminderTemplate: string;
  verificationTemplate: string | null;
  confirmationTemplate: string;
  templateLanguage: string | null;
}

/**
 * Answer of the WhatsApp credentials PUT (`ClinicWhatsAppResponse`). It has no `token`
 * field on purpose: the stored credential is never returned, encrypted or not.
 */
export interface ClinicWhatsAppDto {
  clinicId: number;
  phoneNumberId: string;
  businessNumber: string;
  reminderTemplate: string;
  verificationTemplate: string | null;
  confirmationTemplate: string | null;
  templateLanguage: string;
  active: boolean;
}

/**
 * PUT `/api/v1/platform/clinics/{id}/email` body (`ClinicEmailRequest`). `secret` is an
 * application password of the mailbox, never the password of the person who owns it.
 */
export interface ClinicEmailPayload {
  host: string;
  port: number;
  user: string;
  secret: string;
  sender: string;
  senderName: string | null;
}

/**
 * Answer of the SMTP credentials PUT (`ClinicEmailResponse`). It has no `secret` field
 * on purpose: the stored application password is never returned, encrypted or not.
 */
export interface ClinicEmailDto {
  clinicId: number;
  host: string;
  port: number;
  user: string;
  sender: string;
  senderName: string | null;
  active: boolean;
}

export interface ProblemDetailDto {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  /** Optional per-field messages; the backend may answer with `detail` only. */
  errors?: Record<string, string>;
  fieldErrors?: Record<string, string>;
}

export interface PlatformStaffDto {
  id: number;
  name: string;
  email: string;
  role: 'AUXILIAR' | 'ODONTOLOGO' | 'ADMIN';
  active: boolean;
}

/** Server-side state of the clinic WhatsApp connection (`WhatsAppStatusResponse`). */
export type WhatsAppConnectionState =
  | 'sin_conexion'
  | 'conectado'
  | 'conectado_sin_plantillas'
  | 'requiere_reconexion'
  | 'desconectado'
  | 'restringido';

/** How the current connection was created: the manual form or Meta Embedded Signup. */
export type WhatsAppConnectionOrigin = 'manual' | 'embedded';

/**
 * WhatsApp status body, shared by the clinic and platform endpoints. It never carries
 * the access token nor the PIN: the completion body is the only place the PIN travels.
 */
export interface WhatsAppStatusDto {
  connected: boolean;
  origin: WhatsAppConnectionOrigin | null;
  state: WhatsAppConnectionState;
  wabaId: string | null;
  phoneNumberId: string | null;
  businessNumber: string | null;
  reminderTemplate: string | null;
  confirmationTemplate: string | null;
  verificationTemplate: string | null;
  templateLanguage: string | null;
  connectedAt: string | null;
}

/** Answer of the embedded-signup intent POST (`EmbeddedSignupIntentResponse`). */
export interface EmbeddedSignupIntentDto {
  intentId: string;
  state: string;
  appId: string;
  configId: string;
  graphVersion: string;
  expiresAt: string;
}

/**
 * Body of the embedded-signup completion POST (`EmbeddedSignupCompletionRequest`).
 * `pin` is the 6 digit PIN the clinic chose in WhatsApp Manager.
 */
export interface EmbeddedSignupCompletionPayload {
  intentId: string;
  state: string;
  code: string;
  wabaId: string;
  phoneNumberId: string;
  businessId: string | null;
  pin: string;
}

/** Body of the templates PUT (`ClinicWhatsAppTemplatesRequest`). */
export interface WhatsAppTemplatesPayload {
  reminderTemplate: string | null;
  confirmationTemplate: string | null;
  verificationTemplate: string | null;
  templateLanguage: string;
}

/**
 * Body of the public clinic signup (`POST /api/v1/public/signup`). `website` is the
 * honeypot: a filled value makes the request succeed without creating anything (S5).
 */
export interface SignupPayload {
  clinicName: string;
  slug: string;
  adminName: string;
  email: string;
  password: string;
  website: string;
}

/** Accepted signup: the address the confirmation email went to. */
export interface SignupAcceptedDto {
  email: string;
}

/** Accepted confirmation: the slug of the clinic that was just activated. */
export interface SignupConfirmDto {
  slug: string;
}

/** Live answer of the public slug check (`GET /api/v1/public/signup/slug-availability`). */
export interface SlugAvailabilityDto {
  available: boolean;
  reason: string | null;
}

/** One row of the administrator's «Primeros pasos» card (S6). */
export interface OnboardingChecklistItemDto {
  key: 'schedule' | 'procedures' | 'dentists' | 'whatsapp';
  label: string;
  done: boolean;
  route: string;
}
