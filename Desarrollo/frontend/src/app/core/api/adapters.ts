import {
  Appointment,
  AppointmentOrigin,
  AppointmentStatus,
  Assistant,
  AssistantProfile,
  Dentist,
  DentistProfile,
  Procedure,
  ReminderStatus,
  Role,
} from '../models';
import {
  ApiOrigin,
  ApiStatus,
  AssistantDto,
  AssistantProfileDto,
  DentistDto,
  DentistProfileDto,
  ManagedAppointmentDto,
  ProcedureDto,
  PublicAppointmentDto,
  ApiRole,
  StaffAppointmentDto,
} from './api.types';

const STATUS: Record<ApiStatus, AppointmentStatus> = {
  PENDIENTE: 'Pendiente',
  CONFIRMADA: 'Confirmada',
  CANCELADA: 'Cancelada',
  REPROGRAMADA: 'Reprogramada',
  ATENDIDA: 'Atendida',
  NO_ASISTIO: 'No asistió',
};

const ORIGIN: Record<ApiOrigin, AppointmentOrigin> = {
  WEB: 'Web',
  MANUAL: 'Manual',
};

/** Position the public card and profile show when the payload does not carry one. */
const DEFAULT_POSITION = 'Auxiliar administrativa';

export function mapRole(role: ApiRole): Role {
  if (role === 'PLATAFORMA') return 'Plataforma';
  if (role === 'ADMIN') return 'Administrador';
  return role === 'ODONTOLOGO' ? 'Odontóloga' : 'Auxiliar administrativa';
}

export function mapRoles(roles: readonly ApiRole[]): Role[] {
  return roles.map(mapRole);
}

export function mapDentist(dto: DentistDto): Dentist {
  return {
    id: String(dto.id),
    name: dto.name,
    specialty: dto.specialty,
    description: dto.description ?? dto.specialty,
    initials: initials(dto.name),
    photoUrl: dto.photoUrl ?? null,
    academicTitles: dto.academicTitles ?? [],
  };
}

/** Public assistant card of «Nuestro equipo» (S5). */
export function mapAssistant(dto: AssistantDto): Assistant {
  return {
    id: String(dto.id),
    name: dto.name,
    position: dto.position ?? DEFAULT_POSITION,
    description: dto.description ?? '',
    initials: initials(dto.name),
    photoUrl: dto.photoUrl ?? null,
  };
}

export function mapDentistProfile(dto: DentistProfileDto): DentistProfile {
  return {
    id: String(dto.id),
    // Single-token legacy names arrive with a null first name or surname; the profile
    // form and its previews treat them as text, so they must never reach it as null.
    firstName: dto.firstName ?? '',
    secondName: dto.secondName,
    firstSurname: dto.firstSurname ?? '',
    secondSurname: dto.secondSurname,
    fullName: dto.fullName,
    specialty: dto.specialty,
    photoUrl: dto.photoUrl,
    academicTitles: dto.academicTitles ?? [],
    description: dto.description ?? '',
  };
}

export function mapAssistantProfile(dto: AssistantProfileDto): AssistantProfile {
  return {
    id: String(dto.id),
    // Single-token legacy names arrive with a null first name or surname; the profile
    // form and its previews treat them as text, so they must never reach it as null.
    firstName: dto.firstName ?? '',
    secondName: dto.secondName,
    firstSurname: dto.firstSurname ?? '',
    secondSurname: dto.secondSurname,
    fullName: dto.fullName,
    position: dto.position ?? DEFAULT_POSITION,
    photoUrl: dto.photoUrl,
    description: dto.description ?? '',
  };
}

export function mapProcedure(dto: ProcedureDto): Procedure {
  return {
    id: String(dto.id),
    name: dto.name,
    durationMinutes: dto.durationMinutes,
    priceCop: dto.priceCop,
    dentistIds: (dto.dentistIds ?? []).map(String),
  };
}

export function mapStaffAppointment(dto: StaffAppointmentDto): Appointment {
  return {
    id: String(dto.id),
    patientId: dto.patientId,
    code: dto.code,
    dentistId: String(dto.dentistId),
    procedureId: String(dto.procedureId),
    date: dto.date,
    time: dto.time,
    patientName: dto.patientName,
    patientPhone: dto.patientPhone,
    durationMinutes: dto.durationMinutes,
    dentistName: dto.dentistName,
    procedureName: dto.procedureName,
    status: STATUS[dto.status],
    reminder: mapReminder(dto.reminderStatus),
    origin: ORIGIN[dto.origin],
  };
}

export function mapPublicAppointment(
  dto: PublicAppointmentDto,
  patientName: string,
  patientPhone: string,
): Appointment {
  return {
    id: String(dto.id),
    code: dto.code,
    dentistId: String(dto.dentistId),
    procedureId: String(dto.procedureId),
    date: dto.date,
    time: dto.time,
    patientName,
    patientPhone,
    durationMinutes: dto.durationMinutes,
    dentistName: dto.dentistName,
    procedureName: dto.procedureName,
    status: STATUS[dto.status],
    reminder: 'Programado',
    origin: 'Web',
  };
}

export function mapManagedAppointment(dto: ManagedAppointmentDto): Appointment {
  const status = STATUS[dto.status];
  const active = status === 'Pendiente' || status === 'Confirmada' || status === 'Reprogramada';
  return {
    id: String(dto.id),
    code: dto.code,
    dentistId: String(dto.dentistId),
    procedureId: String(dto.procedureId),
    date: dto.date,
    time: dto.time,
    patientName: dto.patientName,
    patientPhone: dto.patientPhone,
    durationMinutes: dto.durationMinutes,
    dentistName: dto.dentistName,
    procedureName: dto.procedureName,
    status,
    reminder: active ? 'Programado' : 'Cancelado',
    origin: 'Web',
  };
}

function mapReminder(status: StaffAppointmentDto['reminderStatus']): ReminderStatus {
  if (status === 'ENVIADO') return 'Enviado';
  if (status === 'PROGRAMADO') return 'Programado';
  if (status === 'CANCELADO') return 'Cancelado';
  return 'Falló';
}

function initials(name: string): string {
  return name
    .replace(/^Dra?\.\s*/, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase();
}
