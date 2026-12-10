import { computed, signal } from '@angular/core';
import { vi } from 'vitest';
import {
  ClinicConfig,
  ClinicConfigService,
  ClinicScheduleDay,
  ClinicShift,
  ClinicStatus,
} from '../../core/clinic/clinic-config.service';
import { DEFAULT_SITE } from '../../core/clinic/site-content';

/** Monday to Friday: morning and afternoon, with the lunch break between them. */
const WEEKDAY_SHIFTS: ClinicShift[] = [
  { name: 'Mañana', start: '08:00', end: '12:00' },
  { name: 'Tarde', start: '14:00', end: '18:00' },
];

/** Sunday: one continuous morning. */
const SUNDAY_SHIFTS: ClinicShift[] = [{ name: 'Mañana', start: '08:00', end: '13:00' }];

/** `dayOfWeek` 1 = Monday … 7 = Sunday; Saturday (6) arrives with no windows. */
const VILLADENT_SCHEDULE: ClinicScheduleDay[] = [
  { dayOfWeek: 1, shifts: WEEKDAY_SHIFTS },
  { dayOfWeek: 2, shifts: WEEKDAY_SHIFTS },
  { dayOfWeek: 3, shifts: WEEKDAY_SHIFTS },
  { dayOfWeek: 4, shifts: WEEKDAY_SHIFTS },
  { dayOfWeek: 5, shifts: WEEKDAY_SHIFTS },
  { dayOfWeek: 6, shifts: [] },
  { dayOfWeek: 7, shifts: SUNDAY_SHIFTS },
];

/**
 * Villadent exactly as `GET /api/v1/public/clinic` answers it (S4): the data every
 * spec asserts. `start`/`end` are `HH:mm` text; a clinic may have no logo at all.
 */
export const VILLADENT: ClinicConfig = {
  slug: 'villadent',
  name: 'Centro Odontológico Villadent',
  shortName: 'Villadent',
  address: 'Cra. 10 #21-14, Villa Del Rosario, Norte de Santander, Colombia',
  phone: '+57 314 4223133',
  whatsapp: '+57 314 4223133',
  timeZone: 'America/Bogota',
  countryCode: 'CO',
  schedule: VILLADENT_SCHEDULE,
  branding: {
    logoUrl: 'https://res.cloudinary.com/agendapro/villadent.png',
    primaryColor: '#0f766e',
    accentColor: '#0f766e',
    siteDescription: 'Odontología familiar en Villa del Rosario.',
  },
  gallery: [],
  privacyPolicy: 'Tus datos se usan solo para gestionar la cita.',
  site: DEFAULT_SITE,
};

/** Signal-backed `ClinicConfigService` double: the loaded clinic, already `ready`. */
export function createFakeClinicConfig(
  config: ClinicConfig | null = VILLADENT,
  status: ClinicStatus = config ? 'ready' : 'loading',
) {
  const clinicState = signal<ClinicConfig | null>(config);
  const statusState = signal<ClinicStatus>(status);
  return {
    clinic: clinicState.asReadonly(),
    status: statusState.asReadonly(),
    slug: computed(() => clinicState()?.slug ?? null),
    load: vi.fn(async () => clinicState()),
  };
}

export type FakeClinicConfig = ReturnType<typeof createFakeClinicConfig>;

export function provideFakeClinicConfig(
  config: ClinicConfig | null = VILLADENT,
  status?: ClinicStatus,
): {
  provide: typeof ClinicConfigService;
  useValue: ClinicConfigService;
} {
  return {
    provide: ClinicConfigService,
    useValue: createFakeClinicConfig(config, status) as unknown as ClinicConfigService,
  };
}
