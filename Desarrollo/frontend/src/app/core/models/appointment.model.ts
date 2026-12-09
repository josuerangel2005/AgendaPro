/** Appointment status. Values are the Spanish labels shown in the UI. */
export type AppointmentStatus =
  'Pendiente' | 'Confirmada' | 'Cancelada' | 'Reprogramada' | 'Atendida' | 'No asistió';

/** WhatsApp reminder status. Values are the Spanish labels shown in the UI. */
export type ReminderStatus = 'Programado' | 'Enviado' | 'Falló' | 'Cancelado';

export type AppointmentOrigin = 'Web' | 'Manual';

export interface Appointment {
  id: string;
  /** Patient id used by staff-only endpoints such as the data export. */
  patientId?: number;
  /** Public code, e.g. `VD-1041`. */
  code: string;
  dentistId: string;
  procedureId: string;
  /** Local date key `yyyy-mm-dd`. */
  date: string;
  /** Start time `HH:MM` (24 h). */
  time: string;
  patientName: string;
  patientPhone: string;
  /** Procedure length copied from the API, so no screen needs the catalog to draw a block. */
  durationMinutes: number;
  dentistName: string;
  procedureName: string;
  status: AppointmentStatus;
  reminder: ReminderStatus;
  origin: AppointmentOrigin;
}

export type NewAppointmentInput = Pick<
  Appointment,
  'dentistId' | 'procedureId' | 'date' | 'time' | 'patientName' | 'patientPhone' | 'origin'
>;

export type CreateAppointmentResult =
  | { ok: true; appointment: Appointment }
  | { ok: false; reason: 'conflicto' }
  /** Outside the clinic opening hours: `message` is the server's own explanation. */
  | { ok: false; reason: 'fuera-de-horario'; message: string }
  /** Weekday the clinic never opens: `message` names that weekday. */
  | { ok: false; reason: 'cerrado'; message: string }
  /** Any other business rule (RF19 plan limits): `message` is the server's own sentence. */
  | { ok: false; reason: 'rechazada'; message: string }
  | { ok: false; reason: 'cita-activa'; activeAppointment?: Appointment };

export type RescheduleAppointmentResult =
  | { ok: true; appointment: Appointment }
  | { ok: false; reason: 'conflicto' }
  /** Outside the clinic opening hours: `message` is the server's own explanation. */
  | { ok: false; reason: 'fuera-de-horario'; message: string }
  /** Weekday the clinic never opens: `message` names that weekday. */
  | { ok: false; reason: 'cerrado'; message: string };
