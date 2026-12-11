import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import {
  LucideBellRing,
  LucideCircleCheck,
  LucideClock,
  LucideCopy,
  LucideIdCard,
  LucideImage,
  LucideLock,
  LucideMapPin,
  LucidePalette,
  LucidePlus,
  LucideShieldCheck,
  LucideTriangleAlert,
  LucideX,
} from '@lucide/angular';
import {
  ClinicSettingsDto,
  UpdateClinicSettingsPayload,
} from '../../../core/api/api.types';
import { validateDentistPhoto } from '../../../core/domain/dentist-profile';
import { AlertMessage } from '../../../shared/ui/alert-message';
import { BigButton } from '../../../shared/ui/big-button';
import { TextField, TextareaField } from '../../../shared/ui/field';
import { ClinicSettingsPrivacyPreview } from './clinic-settings-privacy-preview';
import { ClinicSettingsWeekStrip } from './clinic-settings-week-strip';

/** One opening window while it is being edited; times are `HH:mm` text of the time input. */
export interface ClinicShiftFormValue {
  name: string;
  start: string;
  end: string;
}

/** Opening windows of one weekday; `dayOfWeek` 1 = Monday … 7 = Sunday (S4). */
export interface ClinicScheduleDayFormValue {
  dayOfWeek: number;
  shifts: ClinicShiftFormValue[];
}

/** Everything the auxiliary edits on «Configuración de la clínica» (S8). */
export interface ClinicSettingsFormValue {
  name: string;
  shortName: string;
  address: string;
  phone: string;
  whatsapp: string;
  schedule: ClinicScheduleDayFormValue[];
  reminderDayBefore: string;
  reminderSameDay: string;
  logoUrl: string;
  faviconUrl: string;
  primaryColor: string;
  accentColor: string;
  siteDescription: string;
  privacyPolicy: string;
}

/**
 * Field errors of the form. `schedule` holds one message per weekday so the hours can
 * point at the day whose windows are wrong instead of a single line for the week.
 */
export interface ClinicSettingsErrors {
  name?: string;
  shortName?: string;
  address?: string;
  phone?: string;
  whatsapp?: string;
  schedule?: Record<number, string>;
  reminderTimes?: string;
  logoUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  siteDescription?: string;
  privacyPolicy?: string;
}

export const MAX_NAME_LENGTH = 150;
export const MAX_SHORT_NAME_LENGTH = 60;
export const MAX_ADDRESS_LENGTH = 255;
export const MAX_PHONE_LENGTH = 20;
/** The update service rejects a longer WhatsApp even though the request record allows 40. */
export const MAX_WHATSAPP_LENGTH = 20;
export const MAX_SHIFT_NAME_LENGTH = 30;
export const MAX_LOGO_URL_LENGTH = 500;
export const MAX_DESCRIPTION_LENGTH = 300;
export const MAX_PRIVACY_LENGTH = 20000;

const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

/** One tab of the screen: the six sections are read one at a time, never all stacked. */
export type ClinicSettingsTabId =
  | 'identidad'
  | 'contacto'
  | 'horarios'
  | 'recordatorios'
  | 'marca'
  | 'privacidad';

/**
 * Order of the tabs, with the title and description of the design. It is also the order
 * used to answer a rejected save, so the first tab with an error is the one shown.
 */
export const CLINIC_SETTINGS_TABS: readonly {
  id: ClinicSettingsTabId;
  label: string;
  description: string;
}[] = [
  {
    id: 'identidad',
    label: 'Identidad',
    description: 'El nombre con el que tus pacientes reconocen la clínica.',
  },
  {
    id: 'contacto',
    label: 'Contacto',
    description: 'La dirección y los teléfonos que publicamos en el sitio.',
  },
  {
    id: 'horarios',
    label: 'Horarios',
    description: 'Los turnos en que atiendes, en la hora de la clínica. Un día sin turnos queda cerrado.',
  },
  {
    id: 'recordatorios',
    label: 'Recordatorios',
    description: 'Cuándo enviamos por WhatsApp el recordatorio de la cita.',
  },
  {
    id: 'marca',
    label: 'Marca',
    description: 'El logo, el icono y los colores que dan identidad al sitio.',
  },
  {
    id: 'privacidad',
    label: 'Privacidad',
    description: 'Lo que les dices a tus pacientes sobre el uso de sus datos.',
  },
];

/** The tab that holds each field, so an error is never shown on a tab nobody is looking at. */
export const TAB_OF_FIELD: Readonly<Record<keyof ClinicSettingsErrors, ClinicSettingsTabId>> = {
  name: 'identidad',
  shortName: 'identidad',
  address: 'contacto',
  phone: 'contacto',
  whatsapp: 'contacto',
  schedule: 'horarios',
  reminderTimes: 'recordatorios',
  logoUrl: 'marca',
  primaryColor: 'marca',
  accentColor: 'marca',
  siteDescription: 'marca',
  privacyPolicy: 'privacidad',
};

/** First tab (in reading order) that holds a rejected field; `null` when nothing was rejected. */
export function firstTabWithError(errors: ClinicSettingsErrors): ClinicSettingsTabId | null {
  const rejected = Object.keys(errors) as (keyof ClinicSettingsErrors)[];
  if (rejected.length === 0) return null;
  return (
    CLINIC_SETTINGS_TABS.find((tab) =>
      rejected.some((field) => TAB_OF_FIELD[field] === tab.id),
    )?.id ?? null
  );
}

/** Tabs whose current value differs from the last saved one; drives the dirty marker. */
export function clinicSettingsDirtyTabs(
  form: ClinicSettingsFormValue,
  saved: ClinicSettingsFormValue,
): ClinicSettingsTabId[] {
  const current = sectionSnapshots(form);
  const previous = sectionSnapshots(saved);
  return CLINIC_SETTINGS_TABS.filter((tab) => current[tab.id] !== previous[tab.id]).map(
    (tab) => tab.id,
  );
}

function sectionSnapshots(form: ClinicSettingsFormValue): Record<ClinicSettingsTabId, string> {
  return {
    identidad: JSON.stringify([form.name.trim(), form.shortName.trim()]),
    contacto: JSON.stringify([form.address.trim(), form.phone.trim(), form.whatsapp.trim()]),
    horarios: JSON.stringify(
      form.schedule.map((day) => ({
        dayOfWeek: day.dayOfWeek,
        shifts: filledShifts(day.shifts),
      })),
    ),
    recordatorios: JSON.stringify([form.reminderDayBefore, form.reminderSameDay]),
    marca: JSON.stringify([
      form.logoUrl.trim(),
      form.faviconUrl.trim(),
      form.primaryColor.trim(),
      form.accentColor.trim(),
      form.siteDescription.trim(),
    ]),
    privacidad: JSON.stringify([form.privacyPolicy.trim()]),
  };
}

/** `dayOfWeek` 1 = Monday … 7 = Sunday, the numbering of the public contract. */
export const WEEKDAYS: readonly { dayOfWeek: number; label: string }[] = [
  { dayOfWeek: 1, label: 'Lunes' },
  { dayOfWeek: 2, label: 'Martes' },
  { dayOfWeek: 3, label: 'Miércoles' },
  { dayOfWeek: 4, label: 'Jueves' },
  { dayOfWeek: 5, label: 'Viernes' },
  { dayOfWeek: 6, label: 'Sábado' },
  { dayOfWeek: 7, label: 'Domingo' },
];

const DAY_ABBREVIATIONS: Readonly<Record<number, string>> = {
  1: 'Lun',
  2: 'Mar',
  3: 'Mié',
  4: 'Jue',
  5: 'Vie',
  6: 'Sáb',
  7: 'Dom',
};

export function weekdayLabel(dayOfWeek: number): string {
  return WEEKDAYS.find((day) => day.dayOfWeek === dayOfWeek)?.label ?? '';
}

/** Empty form: the whole week closed, so the auxiliary can open the days it works. */
export function emptyClinicSettingsForm(): ClinicSettingsFormValue {
  return {
    name: '',
    shortName: '',
    address: '',
    phone: '',
    whatsapp: '',
    schedule: WEEKDAYS.map((day) => ({ dayOfWeek: day.dayOfWeek, shifts: [] })),
    reminderDayBefore: '',
    reminderSameDay: '',
    logoUrl: '',
    faviconUrl: '',
    primaryColor: '',
    accentColor: '',
    siteDescription: '',
    privacyPolicy: '',
  };
}

/** Form of a clinic as the settings endpoint answers it; missing days arrive closed. */
export function clinicSettingsToForm(settings: ClinicSettingsDto): ClinicSettingsFormValue {
  const empty = emptyClinicSettingsForm();
  return {
    name: settings.name ?? '',
    shortName: settings.shortName ?? '',
    address: settings.address ?? '',
    phone: settings.phone ?? '',
    whatsapp: settings.whatsapp ?? '',
    schedule: empty.schedule.map((day) => {
      const stored = settings.schedule.find((entry) => entry.dayOfWeek === day.dayOfWeek);
      return {
        dayOfWeek: day.dayOfWeek,
        shifts: (stored?.shifts ?? []).map((shift) => ({
          name: shift.name,
          start: shift.start,
          end: shift.end,
        })),
      };
    }),
    reminderDayBefore: settings.reminderTimes?.dayBefore ?? '',
    reminderSameDay: settings.reminderTimes?.sameDay ?? '',
    logoUrl: settings.branding?.logoUrl ?? '',
    faviconUrl: settings.branding?.faviconUrl ?? '',
    primaryColor: settings.branding?.primaryColor ?? '',
    accentColor: settings.branding?.accentColor ?? '',
    siteDescription: settings.branding?.siteDescription ?? '',
    privacyPolicy: settings.privacyPolicy ?? '',
  };
}

/**
 * Body of the PUT. The slug is not accepted, and the time zone and the country code
 * are not editable here, so they travel back unchanged to keep the request valid.
 */
export function formToClinicSettingsPayload(
  form: ClinicSettingsFormValue,
  settings: Pick<ClinicSettingsDto, 'timeZone' | 'countryCode'>,
): UpdateClinicSettingsPayload {
  return {
    name: form.name.trim(),
    shortName: form.shortName.trim(),
    address: blankToNull(form.address),
    phone: blankToNull(form.phone),
    whatsapp: blankToNull(form.whatsapp),
    timeZone: settings.timeZone,
    countryCode: settings.countryCode,
    schedule: form.schedule.map((day) => ({
      dayOfWeek: day.dayOfWeek,
      shifts: filledShifts(day.shifts),
    })),
    branding: {
      logoUrl: blankToNull(form.logoUrl),
      primaryColor: blankToNull(form.primaryColor),
      accentColor: blankToNull(form.accentColor),
      siteDescription: blankToNull(form.siteDescription),
    },
    privacyPolicy: blankToNull(form.privacyPolicy),
    reminderTimes: { dayBefore: form.reminderDayBefore, sameDay: form.reminderSameDay },
  };
}

/** Comparable text of a form, used to know whether saving would change anything. */
export function clinicSettingsSnapshot(form: ClinicSettingsFormValue): string {
  return JSON.stringify(formToClinicSettingsPayload(form, { timeZone: '', countryCode: '' }));
}

/**
 * Client-side rules, worded exactly as the backend words them, so a rejected value
 * shows the same message whether it was caught here or by the API.
 */
export function validateClinicSettings(form: ClinicSettingsFormValue): ClinicSettingsErrors {
  const errors: ClinicSettingsErrors = {};

  const name = form.name.trim();
  if (!name) errors.name = 'El nombre de la clínica es obligatorio.';
  else if (name.length > MAX_NAME_LENGTH) {
    errors.name = 'El nombre de la clínica no puede superar 150 caracteres.';
  }

  const shortName = form.shortName.trim();
  if (!shortName) errors.shortName = 'El nombre corto de la clínica es obligatorio.';
  else if (shortName.length > MAX_SHORT_NAME_LENGTH) {
    errors.shortName = 'El nombre corto no puede superar 60 caracteres.';
  }

  if (form.address.trim().length > MAX_ADDRESS_LENGTH) {
    errors.address = 'La dirección no puede superar 255 caracteres.';
  }
  if (form.phone.trim().length > MAX_PHONE_LENGTH) {
    errors.phone = 'El teléfono no puede superar 20 caracteres.';
  }
  if (form.whatsapp.trim().length > MAX_WHATSAPP_LENGTH) {
    errors.whatsapp = 'El WhatsApp no puede superar 20 caracteres.';
  }

  const schedule = validateSchedule(form.schedule);
  if (schedule) errors.schedule = schedule;

  if (!form.reminderDayBefore || !form.reminderSameDay) {
    errors.reminderTimes = 'Las horas de los recordatorios son obligatorias.';
  }

  if (form.logoUrl.trim() && !isSiteLogo(form.logoUrl.trim())) {
    errors.logoUrl = LOGO_MESSAGE;
  }

  const color = form.primaryColor.trim();
  if (color && !COLOR_PATTERN.test(color)) {
    errors.primaryColor = 'El color primario debe tener el formato #RRGGBB.';
  }
  const accent = form.accentColor.trim();
  if (accent && !COLOR_PATTERN.test(accent)) {
    errors.accentColor = 'El color de acento debe tener el formato #RRGGBB.';
  }
  if (form.siteDescription.trim().length > MAX_DESCRIPTION_LENGTH) {
    errors.siteDescription = 'La descripción del sitio no puede superar 300 caracteres.';
  }
  if (form.privacyPolicy.trim().length > MAX_PRIVACY_LENGTH) {
    errors.privacyPolicy = 'La política de privacidad no puede superar 20000 caracteres.';
  }
  return errors;
}

const LOGO_MESSAGE = 'El logo debe ser una URL https o una ruta del sitio.';

function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** A window that was added and left fully empty is not a window: it is not sent. */
function filledShifts(shifts: readonly ClinicShiftFormValue[]): ClinicShiftFormValue[] {
  return shifts
    .filter((shift) => shift.name.trim() || shift.start || shift.end)
    .map((shift) => ({ name: shift.name.trim(), start: shift.start, end: shift.end }));
}

/** Mirrors the backend rule: `https://…` or a path of the site, never `//…`. */
function isSiteLogo(logo: string): boolean {
  return (
    logo.startsWith('https://') ||
    (logo.startsWith('/') && !logo.startsWith('//') && !logo.startsWith('/\\'))
  );
}

const FAVICON_MAX_BYTES = 1024 * 1024;
const FAVICON_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp', 'image/x-icon'];

/** Client-side rules of the tab icon, worded exactly as the backend words them. */
function validateFavicon(file: File | null): string | null {
  if (!file) return null;
  if (file.size > FAVICON_MAX_BYTES) return 'La imagen no puede superar 1 MB.';
  if (!FAVICON_TYPES.includes(file.type)) return 'La imagen debe ser JPG, PNG, WebP o ICO.';
  return null;
}

function validateSchedule(
  days: readonly ClinicScheduleDayFormValue[],
): Record<number, string> | undefined {
  let errors: Record<number, string> | undefined;
  for (const day of days) {
    const message = validateDay(day.shifts);
    if (message) (errors ??= {})[day.dayOfWeek] = message;
  }
  return errors;
}

function validateDay(shifts: readonly ClinicShiftFormValue[]): string | null {
  const windows = filledShifts(shifts);
  for (const shift of windows) {
    if (shift.name.length > MAX_SHIFT_NAME_LENGTH) {
      return 'El nombre del turno no puede superar 30 caracteres.';
    }
    if (!shift.name) return 'El nombre del turno es obligatorio.';
    if (!shift.start || !shift.end) {
      return 'La hora de inicio y la hora de fin son obligatorias.';
    }
    if (minutesOf(shift.end) <= minutesOf(shift.start)) {
      return 'La hora de fin debe ser posterior a la hora de inicio.';
    }
  }
  const ordered = windows
    .map((shift) => ({ start: minutesOf(shift.start), end: minutesOf(shift.end) }))
    .sort((a, b) => a.start - b.start);
  for (let index = 1; index < ordered.length; index++) {
    if (ordered[index].start < ordered[index - 1].end) {
      return 'Los turnos de un mismo día no pueden superponerse.';
    }
  }
  return null;
}

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : Number.NaN;
}

/**
 * Form of «Configuración de la clínica» (S8): identity, contact, opening hours, reminder
 * times, brand and privacy text. It only binds the value it receives and emits the next
 * one; loading, validation and saving belong to the page.
 */
@Component({
  selector: 'app-clinic-settings-form',
  imports: [
    TextField,
    TextareaField,
    BigButton,
    AlertMessage,
    ClinicSettingsWeekStrip,
    ClinicSettingsPrivacyPreview,
    LucideBellRing,
    LucideCircleCheck,
    LucideClock,
    LucideCopy,
    LucideIdCard,
    LucideImage,
    LucideLock,
    LucideMapPin,
    LucidePalette,
    LucidePlus,
    LucideShieldCheck,
    LucideTriangleAlert,
    LucideX,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <form
      class="flex flex-col gap-6"
      novalidate
      [attr.aria-busy]="saving() ? 'true' : null"
      (submit)="submit($event)"
    >
      <div class="card flex flex-col gap-5">
        <!-- One section at a time, one form and one save: the tablist is a way of reading
             the same form, never six forms. Only the open panel is in the page, so the
             value that survives a tab change is the one the parent feeds back. -->
        <div class="-mx-1 overflow-x-auto">
          <div
            role="tablist"
            aria-label="Secciones de la configuración"
            class="-mb-px flex min-w-max gap-1"
          >
            @for (entry of TABS; track entry.id) {
              <button
                type="button"
                role="tab"
                [id]="tabId(entry.id)"
                [attr.aria-controls]="panelId(entry.id)"
                [attr.aria-selected]="entry.id === activeTab()"
                [attr.tabindex]="entry.id === activeTab() ? 0 : -1"
                [class]="tabClass(entry.id)"
                (click)="openTab(entry.id)"
                (keydown)="onTabKey($event, entry.id)"
              >
                @switch (entry.id) {
                  @case ('identidad') {
                    <svg lucideIdCard class="size-4 shrink-0" aria-hidden="true"></svg>
                  }
                  @case ('contacto') {
                    <svg lucideMapPin class="size-4 shrink-0" aria-hidden="true"></svg>
                  }
                  @case ('horarios') {
                    <svg lucideClock class="size-4 shrink-0" aria-hidden="true"></svg>
                  }
                  @case ('recordatorios') {
                    <svg lucideBellRing class="size-4 shrink-0" aria-hidden="true"></svg>
                  }
                  @case ('marca') {
                    <svg lucidePalette class="size-4 shrink-0" aria-hidden="true"></svg>
                  }
                  @case ('privacidad') {
                    <svg lucideShieldCheck class="size-4 shrink-0" aria-hidden="true"></svg>
                  }
                }
                <span>{{ entry.label }}</span>
                @if (tabErrorCount(entry.id) > 0) {
                  <span
                    class="flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-destructive-foreground"
                    [attr.aria-label]="tabErrorCount(entry.id) + ' errores'"
                  >{{ tabErrorCount(entry.id) }}</span>
                } @else if (tabIsDirty(entry.id)) {
                  <span
                    class="size-1.5 shrink-0 rounded-full bg-warning"
                    role="img"
                    aria-label="con cambios"
                  ></span>
                }
              </button>
            }
          </div>
        </div>

        @if (activeTab() === 'identidad') {
          <section
            role="tabpanel"
            [id]="panelId('identidad')"
            [attr.aria-labelledby]="tabId('identidad')"
            class="flex flex-col gap-5"
          >
            <div>
              <h2 id="config-identidad" class="text-base font-semibold text-foreground">Identidad</h2>
              <p class="mt-0.5 text-sm text-muted-foreground">{{ descriptionOf('identidad') }}</p>
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
              <app-text-field
                fieldId="config-nombre"
                label="Nombre de la clínica"
                autocomplete="organization"
                inputClass="h-11 sm:h-10"
                [required]="true"
                [maxLength]="MAX_NAME_LENGTH"
                [value]="value().name"
                [error]="errors().name"
                (valueChange)="patch('name', $event)"
              />
              <div class="flex flex-col gap-1">
                <app-text-field
                  fieldId="config-nombre-corto"
                  label="Nombre corto"
                  hint="Así firmamos los mensajes y aparece en el encabezado."
                  inputClass="h-11 sm:h-10"
                  [required]="true"
                  [maxLength]="MAX_SHORT_NAME_LENGTH"
                  [value]="value().shortName"
                  [error]="errors().shortName"
                  (valueChange)="patch('shortName', $event)"
                />
                <p class="text-right text-xs text-muted-foreground" aria-live="polite">
                  {{ value().shortName.length }}/{{ MAX_SHORT_NAME_LENGTH }} caracteres
                </p>
              </div>
            </div>
            <!-- The identity also shows the facts the auxiliary cannot edit here. -->
            <div class="rounded-xl border border-border bg-mist/60 p-4">
              <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">Así se ve</p>
              <div class="mt-2 flex flex-wrap items-center gap-2">
                <span
                  class="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-sm font-medium text-foreground"
                >
                  @if (faviconPreview(); as icon) {
                    <img [src]="icon" alt="" class="size-4 rounded-sm object-contain" />
                  }
                  {{ value().shortName || 'Tu clínica' }} · Agenda tu cita
                </span>
                <span class="inline-flex items-center rounded-full border border-border bg-card px-3 py-1 text-sm text-muted-foreground">
                  Mensaje de {{ value().shortName || 'tu clínica' }}
                </span>
              </div>
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
              <div class="flex flex-col gap-1">
                <span class="text-sm font-medium text-foreground">Identificador público</span>
                <span class="flex h-10 items-center gap-2 rounded-md border border-input bg-muted px-3 text-sm text-muted-foreground">
                  <svg lucideLock class="size-4 shrink-0" aria-hidden="true"></svg>
                  {{ slug() || 'tu-clinica' }}
                </span>
                <span class="text-xs text-muted-foreground">
                  Lo asigna la plataforma. Escríbenos si necesitas cambiarlo.
                </span>
              </div>
              <div class="flex flex-col gap-1">
                <span class="text-sm font-medium text-foreground">Zona horaria</span>
                <span class="flex h-10 items-center rounded-md border border-input bg-muted px-3 text-sm text-muted-foreground">
                  {{ timeZone() || '—' }}
                </span>
                <span class="text-xs text-muted-foreground">
                  Todas las horas de la agenda y los recordatorios usan esta zona.
                </span>
              </div>
            </div>
          </section>
        }

        @if (activeTab() === 'contacto') {
          <section
            role="tabpanel"
            [id]="panelId('contacto')"
            [attr.aria-labelledby]="tabId('contacto')"
            class="flex flex-col gap-4"
          >
            <div>
              <h2 id="config-contacto" class="text-base font-semibold text-foreground">Contacto</h2>
              <p class="mt-0.5 text-sm text-muted-foreground">{{ descriptionOf('contacto') }}</p>
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
              <div class="sm:col-span-2">
                <app-textarea-field
                  fieldId="config-direccion"
                  label="Dirección"
                  [rows]="2"
                  [maxLength]="MAX_ADDRESS_LENGTH"
                  [value]="value().address"
                  [error]="errors().address"
                  (valueChange)="patch('address', $event)"
                />
              </div>
              <app-text-field
                fieldId="config-telefono"
                label="Teléfono"
                type="tel"
                autocomplete="tel"
                inputClass="h-11 sm:h-10"
                [maxLength]="MAX_PHONE_LENGTH"
                [value]="value().phone"
                [error]="errors().phone"
                (valueChange)="patch('phone', $event)"
              />
              <app-text-field
                fieldId="config-whatsapp"
                label="WhatsApp"
                type="tel"
                hint="El número al que escriben los pacientes desde el sitio."
                inputClass="h-11 sm:h-10"
                [maxLength]="MAX_WHATSAPP_LENGTH"
                [value]="value().whatsapp"
                [error]="errors().whatsapp"
                (valueChange)="patch('whatsapp', $event)"
              />
            </div>
          </section>
        }

        @if (activeTab() === 'horarios') {
          <section
            role="tabpanel"
            [id]="panelId('horarios')"
            [attr.aria-labelledby]="tabId('horarios')"
            class="flex flex-col gap-4"
          >
            <div>
              <h2 id="config-horario" class="text-base font-semibold text-foreground">
                Horario de atención
              </h2>
              <p class="mt-0.5 text-sm text-muted-foreground">{{ descriptionOf('horarios') }}</p>
            </div>
            <app-clinic-settings-week-strip [schedule]="value().schedule" />
            <div class="flex flex-col gap-3">
              @for (day of value().schedule; track day.dayOfWeek) {
                <div class="flex flex-col gap-3 rounded-xl border border-border p-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-3">
                      <button
                        type="button"
                        role="switch"
                        [attr.aria-checked]="day.shifts.length > 0"
                        [attr.aria-label]="
                          (day.shifts.length > 0 ? 'Cerrar el ' : 'Abrir el ') +
                          labelOf(day.dayOfWeek).toLowerCase()
                        "
                        class="relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full border border-border outline-none transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                        [class.bg-primary]="day.shifts.length > 0"
                        [class.bg-muted]="day.shifts.length === 0"
                        (click)="toggleDay(day.dayOfWeek)"
                      >
                        <span
                          class="inline-block size-4 rounded-full bg-card shadow transition-transform motion-reduce:transition-none"
                          [class.translate-x-4]="day.shifts.length > 0"
                          [class.translate-x-1]="day.shifts.length === 0"
                        ></span>
                      </button>
                      <h3 class="text-sm font-semibold text-foreground">{{ labelOf(day.dayOfWeek) }}</h3>
                      <span class="text-xs text-muted-foreground">{{ abbreviationOf(day.dayOfWeek) }}</span>
                    </div>
                    <div class="flex items-center gap-1">
                      @if (day.shifts.length > 0) {
                        <button
                          type="button"
                          appBigButton
                          variant="ghost"
                          size="md"
                          [attr.aria-label]="'Copiar ' + labelOf(day.dayOfWeek).toLowerCase() + ' a lunes a viernes'"
                          (click)="copyDayToWeekdays(day.dayOfWeek)"
                        >
                          <svg lucideCopy aria-hidden="true"></svg>
                        </button>
                      }
                      <button
                        type="button"
                        appBigButton
                        variant="outline"
                        size="md"
                        [attr.aria-label]="'Agregar turno el ' + labelOf(day.dayOfWeek).toLowerCase()"
                        (click)="addShift(day.dayOfWeek)"
                      >
                        <svg lucidePlus aria-hidden="true"></svg>
                        Turno
                      </button>
                    </div>
                  </div>
                  @if (day.shifts.length === 0) {
                    <p class="text-sm text-muted-foreground">Cerrado</p>
                  } @else {
                    @for (shift of day.shifts; track $index) {
                      <!-- The two time columns keep a floor wide enough for the browser's
                           own 07:00 AM / 12:00 PM rendering, which varies with the locale,
                           and grow past it instead of clipping the meridiem. -->
                      <div
                        class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(8.5rem,auto)_minmax(8.5rem,auto)_auto] sm:items-start"
                      >
                        <app-text-field
                          [fieldId]="shiftFieldId(day.dayOfWeek, $index, 'nombre')"
                          [label]="'Turno ' + ($index + 1)"
                          [placeholder]="'Turno ' + ($index + 1)"
                          inputClass="h-11 sm:h-10"
                          [maxLength]="MAX_SHIFT_NAME_LENGTH"
                          [value]="shift.name"
                          (valueChange)="setShift(day.dayOfWeek, $index, 'name', $event)"
                        />
                        <app-text-field
                          [fieldId]="shiftFieldId(day.dayOfWeek, $index, 'inicio')"
                          label="Inicio"
                          type="time"
                          inputClass="h-11 sm:h-10"
                          [value]="shift.start"
                          (valueChange)="setShift(day.dayOfWeek, $index, 'start', $event)"
                        />
                        <app-text-field
                          [fieldId]="shiftFieldId(day.dayOfWeek, $index, 'fin')"
                          label="Fin"
                          type="time"
                          inputClass="h-11 sm:h-10"
                          [value]="shift.end"
                          (valueChange)="setShift(day.dayOfWeek, $index, 'end', $event)"
                        />
                        <button
                          type="button"
                          appBigButton
                          variant="ghost"
                          size="md"
                          [attr.aria-label]="
                            'Quitar el turno ' + ($index + 1) + ' del ' + labelOf(day.dayOfWeek).toLowerCase()
                          "
                          (click)="removeShift(day.dayOfWeek, $index)"
                        >
                          <svg lucideX aria-hidden="true"></svg>
                        </button>
                      </div>
                    }
                  }
                  @if (errors().schedule?.[day.dayOfWeek]; as message) {
                    <p
                      [id]="'config-horario-' + day.dayOfWeek + '-error'"
                      role="alert"
                      class="text-sm font-medium text-destructive"
                    >
                      {{ message }}
                    </p>
                  }
                </div>
              }
            </div>
          </section>
        }

        @if (activeTab() === 'recordatorios') {
          <section
            role="tabpanel"
            [id]="panelId('recordatorios')"
            [attr.aria-labelledby]="tabId('recordatorios')"
            class="flex flex-col gap-4"
          >
            <div>
              <h2 id="config-recordatorios" class="text-base font-semibold text-foreground">
                Recordatorios
              </h2>
              <p class="mt-0.5 text-sm text-muted-foreground">{{ descriptionOf('recordatorios') }}</p>
            </div>
            @if (whatsappConnected() === false) {
              <div class="flex flex-wrap items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-foreground">
                <svg lucideTriangleAlert class="size-4 shrink-0 text-warning" aria-hidden="true"></svg>
                Los recordatorios no se enviarán hasta que conectes el WhatsApp de la clínica.
              </div>
            }
            <div class="grid gap-4 lg:grid-cols-2">
              <div class="flex flex-col gap-3 rounded-xl border border-border p-4">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-sm font-semibold text-foreground">El día anterior</h3>
                  <span class="text-xs text-muted-foreground">Para que el paciente organice su día.</span>
                </div>
                <app-text-field
                  fieldId="config-recordatorio-dia-anterior"
                  label="El día anterior"
                  type="time"
                  inputClass="h-11 sm:h-10"
                  [required]="true"
                  [value]="value().reminderDayBefore"
                  (valueChange)="patch('reminderDayBefore', $event)"
                />
                <p class="text-xs text-muted-foreground">
                  Ejemplo · se envía el día anterior a las {{ formatTime12(value().reminderDayBefore) }}
                </p>
                <div class="rounded-xl bg-mist p-3 text-sm text-ink">
                  <p class="rounded-xl border border-border bg-card p-3">
                    Hola Laura, te recordamos tu cita de <strong>Limpieza dental</strong> mañana a las
                    {{ formatTime12(value().reminderDayBefore) }} con la Dra. Pérez en
                    {{ value().shortName || 'la clínica' }}. Responde <strong>1</strong> para confirmar o
                    <strong>2</strong> para reprogramar.
                  </p>
                </div>
              </div>
              <div class="flex flex-col gap-3 rounded-xl border border-border p-4">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-sm font-semibold text-foreground">El mismo día</h3>
                  <span class="text-xs text-muted-foreground">Un aviso corto antes de la cita.</span>
                </div>
                <app-text-field
                  fieldId="config-recordatorio-mismo-dia"
                  label="El mismo día"
                  type="time"
                  inputClass="h-11 sm:h-10"
                  [required]="true"
                  [value]="value().reminderSameDay"
                  (valueChange)="patch('reminderSameDay', $event)"
                />
                <p class="text-xs text-muted-foreground">
                  Ejemplo · se envía el mismo día a las {{ formatTime12(value().reminderSameDay) }}
                </p>
                <div class="rounded-xl bg-mist p-3 text-sm text-ink">
                  <p class="rounded-xl border border-border bg-card p-3">
                    Hola Laura, te recordamos tu cita de <strong>Limpieza dental</strong> hoy a las
                    {{ formatTime12(value().reminderSameDay) }} con la Dra. Pérez en
                    {{ value().shortName || 'la clínica' }}. Responde <strong>1</strong> para confirmar o
                    <strong>2</strong> para reprogramar.
                  </p>
                </div>
              </div>
            </div>
            @if (errors().reminderTimes; as message) {
              <p id="config-recordatorios-error" role="alert" class="text-sm font-medium text-destructive">
                {{ message }}
              </p>
            }
          </section>
        }

        @if (activeTab() === 'marca') {
          <section
            role="tabpanel"
            [id]="panelId('marca')"
            [attr.aria-labelledby]="tabId('marca')"
            class="flex flex-col gap-6"
          >
            <div>
              <h2 id="config-marca" class="text-base font-semibold text-foreground">Marca</h2>
              <p class="mt-0.5 text-sm text-muted-foreground">{{ descriptionOf('marca') }}</p>
            </div>
            <!-- Brand images: three equal tiles, so the favicon is never a stray full-width row. -->
            <div class="grid gap-4 sm:grid-cols-3">
              <!-- The clinic logo is uploaded as an image; the file goes to Cloudinary and is
                   stored in its own column, so it never travels inside the settings payload. -->
              <div class="flex flex-col gap-2">
                <span class="text-sm font-medium text-foreground">Logo</span>
                <div class="relative">
                  <label
                    class="group relative block aspect-[4/3] cursor-pointer overflow-hidden rounded-md border border-input bg-muted transition-colors hover:bg-secondary focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-card"
                  >
                    <input
                      id="config-logo-archivo"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      aria-label="Subir el logo"
                      [disabled]="logoUploading()"
                      [attr.aria-invalid]="logoFileError() || logoError() ? 'true' : null"
                      [attr.aria-describedby]="
                        logoUploading() ? 'config-logo-archivo-estado' : 'config-logo-archivo-ayuda'
                      "
                      class="sr-only"
                      (change)="onLogoFile($event)"
                    />
                    @if (logoPreview(); as preview) {
                      <img
                        id="config-logo-vista-previa"
                        [src]="preview"
                        alt="Logo actual de la clínica"
                        class="absolute inset-0 size-full object-contain p-3"
                      />
                    } @else {
                      <span class="flex size-full flex-col items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <svg lucideImage class="size-6" aria-hidden="true"></svg>
                        Subir imagen
                      </span>
                    }
                  </label>
                  @if (logoPreview()) {
                    <button
                      type="button"
                      class="absolute right-1.5 top-1.5 z-10 flex size-8 items-center justify-center rounded-full border border-border bg-card text-muted-foreground outline-none transition-colors hover:bg-destructive hover:text-destructive-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:opacity-50"
                      aria-label="Quitar el logo"
                      title="Quitar el logo"
                      [disabled]="logoUploading()"
                      (click)="requestLogoRemoval()"
                    >
                      <svg lucideX class="size-4" aria-hidden="true"></svg>
                    </button>
                  }
                </div>
                @if (logoUploading()) {
                  <p id="config-logo-archivo-estado" role="status" aria-live="polite" class="text-xs text-muted-foreground">
                    Subiendo el logo…
                  </p>
                } @else {
                  <p id="config-logo-archivo-ayuda" class="text-xs text-muted-foreground">
                    JPG, PNG o WebP de hasta 5 MB.
                  </p>
                }
                @if (logoFileError() || logoError(); as message) {
                  <p id="config-logo-archivo-error" role="alert" class="text-sm font-medium text-destructive">
                    {{ message }}
                  </p>
                }
              </div>

              <!-- The tab icon is uploaded as an image too; it is set by its own endpoint. -->
              <div class="flex flex-col gap-2">
                <span class="text-sm font-medium text-foreground">Favicon (icono de la pestaña)</span>
                <div class="relative">
                  <label
                    class="group relative block aspect-[4/3] cursor-pointer overflow-hidden rounded-md border border-input bg-muted transition-colors hover:bg-secondary focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-card"
                  >
                    <input
                      id="config-favicon-archivo"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/x-icon"
                      aria-label="Subir el favicon"
                      [disabled]="faviconUploading()"
                      [attr.aria-invalid]="faviconFileError() || faviconError() ? 'true' : null"
                      [attr.aria-describedby]="
                        faviconUploading() ? 'config-favicon-archivo-estado' : 'config-favicon-archivo-ayuda'
                      "
                      class="sr-only"
                      (change)="onFaviconFile($event)"
                    />
                    @if (faviconPreview(); as preview) {
                      <img
                        id="config-favicon-vista-previa"
                        [src]="preview"
                        alt="Icono actual de la pestaña"
                        class="absolute inset-0 size-full object-contain p-6"
                      />
                    } @else {
                      <span class="flex size-full flex-col items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <svg lucideImage class="size-6" aria-hidden="true"></svg>
                        Subir imagen
                      </span>
                    }
                  </label>
                  @if (faviconPreview()) {
                    <button
                      type="button"
                      class="absolute right-1.5 top-1.5 z-10 flex size-8 items-center justify-center rounded-full border border-border bg-card text-muted-foreground outline-none transition-colors hover:bg-destructive hover:text-destructive-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:opacity-50"
                      aria-label="Quitar el favicon"
                      title="Quitar el favicon"
                      [disabled]="faviconUploading()"
                      (click)="requestFaviconRemoval()"
                    >
                      <svg lucideX class="size-4" aria-hidden="true"></svg>
                    </button>
                  }
                </div>
                @if (faviconUploading()) {
                  <p id="config-favicon-archivo-estado" role="status" aria-live="polite" class="text-xs text-muted-foreground">
                    Subiendo el favicon…
                  </p>
                } @else {
                  <p id="config-favicon-archivo-ayuda" class="text-xs text-muted-foreground">
                    JPG, PNG, WebP o ICO de hasta 1 MB.
                  </p>
                }
                @if (faviconFileError() || faviconError(); as message) {
                  <p id="config-favicon-archivo-error" role="alert" class="text-sm font-medium text-destructive">
                    {{ message }}
                  </p>
                }
              </div>
            </div>

            <div class="flex flex-col gap-2">
              <app-text-field
                fieldId="config-descripcion-sitio"
                label="Descripción del sitio"
                hint="Se muestra en el sitio público y en los resultados de búsqueda."
                [maxLength]="MAX_DESCRIPTION_LENGTH"
                [value]="value().siteDescription"
                [error]="errors().siteDescription"
                (valueChange)="patch('siteDescription', $event)"
              />
              <!-- Search-result preview, so the auxiliary reads the description as the patient will. -->
              <div class="rounded-md border border-border bg-card p-3">
                <p class="text-xs text-muted-foreground">{{ slug() || 'tu-clinica' }}</p>
                <p class="text-sm font-medium text-primary">{{ value().name || 'Tu clínica' }}</p>
                <p class="text-xs text-muted-foreground text-pretty">
                  {{ value().siteDescription || 'La descripción que verán tus pacientes en Google.' }}
                </p>
              </div>
            </div>

            <!-- Colours: the palette, separated from the identity above by a hairline. -->
            <div class="grid gap-4 border-t border-border pt-6 sm:grid-cols-2">
              <div class="flex items-start gap-2">
                <app-text-field
                  class="min-w-0 flex-1"
                  fieldId="config-color-primario"
                  label="Color primario"
                  hint="Formato #RRGGBB. Si no cumple el contraste mínimo, el sitio usa su paleta."
                  inputClass="h-11 sm:h-10"
                  [value]="value().primaryColor"
                  [error]="errors().primaryColor"
                  (valueChange)="patch('primaryColor', $event)"
                />
                <input
                  id="config-color-primario-selector"
                  type="color"
                  class="mt-6 h-11 w-14 shrink-0 cursor-pointer rounded-md border border-input bg-muted p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:h-10"
                  [value]="swatchColor()"
                  aria-label="Elegir color primario"
                  (input)="pickColor($event)"
                />
              </div>
              <div class="flex items-start gap-2">
                <app-text-field
                  class="min-w-0 flex-1"
                  fieldId="config-color-acento"
                  label="Color de acento"
                  hint="Formato #RRGGBB. Si no cumple el contraste mínimo, el sitio usa su paleta."
                  inputClass="h-11 sm:h-10"
                  [value]="value().accentColor"
                  [error]="errors().accentColor"
                  (valueChange)="patch('accentColor', $event)"
                />
                <input
                  id="config-color-acento-selector"
                  type="color"
                  class="mt-6 h-11 w-14 shrink-0 cursor-pointer rounded-md border border-input bg-muted p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:h-10"
                  [value]="accentSwatchColor()"
                  aria-label="Elegir color de acento"
                  (input)="pickAccentColor($event)"
                />
              </div>
              <div class="sm:col-span-2">
                <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">Así se ve</p>
                <div class="mt-2 flex flex-wrap items-center gap-2">
                  <span
                    class="rounded-full px-4 py-1.5 text-sm font-medium text-white"
                    [style.background-color]="swatchColor() || null"
                    [class.bg-primary]="!swatchColor()"
                  >
                    Agendar cita
                  </span>
                  <span
                    class="rounded-full border-2 px-4 py-1.5 text-sm font-medium"
                    [style.border-color]="accentSwatchColor() || null"
                    [class.border-input]="!accentSwatchColor()"
                  >
                    Abierto ahora
                  </span>
                </div>
                <p class="mt-2 text-xs text-muted-foreground">
                  @if (contrastLine(value().primaryColor); as line) {
                    {{ line }}
                  } @else {
                    Si un color no cumple el contraste mínimo, el sitio usa su paleta por defecto.
                  }
                </p>
              </div>
            </div>
          </section>
        }

        @if (activeTab() === 'privacidad') {
          <section
            role="tabpanel"
            [id]="panelId('privacidad')"
            [attr.aria-labelledby]="tabId('privacidad')"
            class="flex flex-col gap-4"
          >
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="config-privacidad-titulo" class="text-base font-semibold text-foreground">
                  Texto de privacidad
                </h2>
                <p class="mt-0.5 text-sm text-muted-foreground">{{ descriptionOf('privacidad') }}</p>
              </div>
              <div class="inline-flex rounded-md border border-border p-1" role="group" aria-label="Modo del texto de privacidad">
                <button
                  type="button"
                  class="rounded px-3 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  [class.bg-secondary]="privacyMode() === 'edit'"
                  [class.text-foreground]="privacyMode() === 'edit'"
                  [class.text-muted-foreground]="privacyMode() !== 'edit'"
                  [attr.aria-pressed]="privacyMode() === 'edit'"
                  (click)="privacyMode.set('edit')"
                >
                  Escribir
                </button>
                <button
                  type="button"
                  class="rounded px-3 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  [class.bg-secondary]="privacyMode() === 'preview'"
                  [class.text-foreground]="privacyMode() === 'preview'"
                  [class.text-muted-foreground]="privacyMode() !== 'preview'"
                  [attr.aria-pressed]="privacyMode() === 'preview'"
                  (click)="privacyMode.set('preview')"
                >
                  Vista previa
                </button>
              </div>
            </div>
            <p class="text-xs text-muted-foreground">
              Usa # para títulos, - para listas y **negrita**.
            </p>
            @if (privacyMode() === 'edit') {
              <app-textarea-field
                fieldId="config-privacidad"
                label="Política de privacidad"
                [rows]="16"
                [maxLength]="MAX_PRIVACY_LENGTH"
                [value]="value().privacyPolicy"
                [error]="errors().privacyPolicy"
                [counter]="value().privacyPolicy.trim().length + ' / 20000 caracteres'"
                (valueChange)="patch('privacyPolicy', $event)"
              />
            } @else {
              <app-clinic-settings-privacy-preview [markdown]="value().privacyPolicy" />
              <p class="text-xs text-muted-foreground">
                {{ value().privacyPolicy.trim().length }} / 20000 caracteres
              </p>
            }
            @if (errors().privacyPolicy; as message) {
              <p id="config-privacidad-error" role="alert" class="text-sm font-medium text-destructive">
                {{ message }}
              </p>
            }
            <p class="text-xs text-muted-foreground text-pretty">
              Se muestra en el sitio y se enlaza en el formulario de agendamiento. Revísalo con tu
              asesor legal; en Colombia aplica la Ley 1581 de 2012.
            </p>
          </section>
        }

        @if (submitError(); as message) {
          <p appAlertMessage>{{ message }}</p>
        }
        @if (notice(); as message) {
          <p role="status" class="flex items-center gap-2 text-sm font-medium text-success">
            <svg lucideCircleCheck class="size-4 shrink-0" aria-hidden="true"></svg>
            {{ message }}
          </p>
        }

        <div class="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p class="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
            @if (dirty()) {
              Tienes cambios sin guardar.
            } @else {
              <svg lucideCircleCheck class="size-4 shrink-0 text-success" aria-hidden="true"></svg>
              Todo guardado.
            }
          </p>
        </div>
      </div>
    </form>
  `,
})
export class ClinicSettingsForm {
  protected readonly MAX_NAME_LENGTH = MAX_NAME_LENGTH;
  protected readonly MAX_SHORT_NAME_LENGTH = MAX_SHORT_NAME_LENGTH;
  protected readonly MAX_ADDRESS_LENGTH = MAX_ADDRESS_LENGTH;
  protected readonly MAX_PHONE_LENGTH = MAX_PHONE_LENGTH;
  protected readonly MAX_WHATSAPP_LENGTH = MAX_WHATSAPP_LENGTH;
  protected readonly MAX_SHIFT_NAME_LENGTH = MAX_SHIFT_NAME_LENGTH;
  protected readonly MAX_LOGO_URL_LENGTH = MAX_LOGO_URL_LENGTH;
  protected readonly MAX_DESCRIPTION_LENGTH = MAX_DESCRIPTION_LENGTH;
  protected readonly MAX_PRIVACY_LENGTH = MAX_PRIVACY_LENGTH;

  readonly value = input.required<ClinicSettingsFormValue>();
  readonly errors = input<ClinicSettingsErrors>({});
  readonly saving = input(false);
  readonly dirty = input(false);
  /** Tabs whose value differs from the last saved one, so the marker can be painted. */
  readonly dirtyTabs = input<readonly ClinicSettingsTabId[]>([]);
  readonly notice = input<string | null>(null);
  readonly submitError = input<string | null>(null);
  /** Facts the page knows and the form only reads. */
  readonly slug = input('');
  readonly timeZone = input('');
  /** `true` connected, `false` not connected, `null` unknown (the warning is omitted). */
  readonly whatsappConnected = input<boolean | null>(null);
  /** The screen is uploading the chosen logo; nothing else on the form is blocked meanwhile. */
  readonly logoUploading = input(false);
  /** Message of a rejected upload, owned by the screen that made the request. */
  readonly logoError = input<string | null>(null);
  /** Same, for the tab icon. */
  readonly faviconUploading = input(false);
  readonly faviconError = input<string | null>(null);

  readonly valueChange = output<ClinicSettingsFormValue>();
  readonly submitForm = output<void>();
  /** The file the auxiliary chose; the screen uploads it, because only it holds the API. */
  readonly logoFile = output<File>();
  readonly faviconFile = output<File>();
  readonly logoRemove = output<void>();
  readonly faviconRemove = output<void>();

  protected readonly TABS = CLINIC_SETTINGS_TABS;
  /** Client-side error of the chosen file, cleared as soon as another valid one arrives. */
  protected readonly logoFileError = signal<string | null>(null);
  protected readonly faviconFileError = signal<string | null>(null);
  /** The tab being read; the form's only state, so no edit is ever held per tab. */
  protected readonly activeTab = signal<ClinicSettingsTabId>('identidad');
  protected readonly privacyMode = signal<'edit' | 'preview'>('edit');

  constructor() {
    // A value rejected on a closed tab would show its message where nobody can read it.
    effect(() => {
      const rejected = firstTabWithError(this.errors());
      if (rejected) this.activeTab.set(rejected);
    });
  }

  protected tabId(id: ClinicSettingsTabId): string {
    return `config-tab-${id}`;
  }

  protected panelId(id: ClinicSettingsTabId): string {
    return `config-panel-${id}`;
  }

  protected descriptionOf(id: ClinicSettingsTabId): string {
    return CLINIC_SETTINGS_TABS.find((tab) => tab.id === id)?.description ?? '';
  }

  /** The open tab is the brand underline; the closed ones keep the hairline of the strip. */
  protected tabClass(id: ClinicSettingsTabId): string {
    const base =
      'flex min-h-11 items-center gap-1.5 border-b-2 px-3 text-sm outline-none transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card';
    return id === this.activeTab()
      ? `${base} border-primary font-medium text-foreground`
      : `${base} border-b-transparent text-muted-foreground hover:text-foreground`;
  }

  protected tabErrorCount(id: ClinicSettingsTabId): number {
    return Object.keys(this.errors()).filter(
      (field) => TAB_OF_FIELD[field as keyof ClinicSettingsErrors] === id,
    ).length;
  }

  protected tabIsDirty(id: ClinicSettingsTabId): boolean {
    return this.dirtyTabs().includes(id);
  }

  protected openTab(id: ClinicSettingsTabId): void {
    this.activeTab.set(id);
  }

  /**
   * Arrow keys move through the tabs and Home/End jump to the ends, as the ARIA tabs
   * pattern asks; selection follows focus, so there is no second step to read a section.
   */
  protected onTabKey(event: KeyboardEvent, id: ClinicSettingsTabId): void {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const last = CLINIC_SETTINGS_TABS.length - 1;
    const current = CLINIC_SETTINGS_TABS.findIndex((entry) => entry.id === id);
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? last
          : event.key === 'ArrowRight'
            ? (current + 1) % CLINIC_SETTINGS_TABS.length
            : (current + last) % CLINIC_SETTINGS_TABS.length;
    this.activeTab.set(CLINIC_SETTINGS_TABS[next].id);
    const list = (event.currentTarget as HTMLElement).parentElement;
    Array.from(list?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])[next]?.focus();
  }

  protected labelOf(dayOfWeek: number): string {
    return weekdayLabel(dayOfWeek);
  }

  protected abbreviationOf(dayOfWeek: number): string {
    return DAY_ABBREVIATIONS[dayOfWeek] ?? '';
  }

  /**
   * What the swatch paints: the hexadecimal text when it is one, and nothing while it is
   * empty or half-typed, so the browser keeps its own default and the swatch never claims a
   * colour the clinic did not choose. A colour input accepts only lowercase `#rrggbb`, so
   * the value is normalised here; the fallback is never written back into the text the form
   * sends, and no colour is spelled in this file: the panel paints only tokens.
   */
  protected swatchColor(): string {
    const color = this.value().primaryColor.trim();
    return COLOR_PATTERN.test(color) ? color.toLowerCase() : '';
  }

  protected pickColor(event: Event): void {
    this.patch('primaryColor', (event.target as HTMLInputElement).value);
  }

  /** The accent swatch mirrors the hexadecimal field, exactly like the primary one. */
  protected accentSwatchColor(): string {
    const color = this.value().accentColor.trim();
    return COLOR_PATTERN.test(color) ? color.toLowerCase() : '';
  }

  protected pickAccentColor(event: Event): void {
    this.patch('accentColor', (event.target as HTMLInputElement).value);
  }

  /** Contrast against white, as the «Así se ve» preview of the design reports it. */
  protected contrastLine(color: string): string | null {
    const ratio = contrastRatio(color);
    if (ratio === null) return null;
    return ratio >= 4.5
      ? `Contraste ${ratio.toFixed(1)}:1 · cumple AA`
      : 'Contraste insuficiente, usaremos la paleta.';
  }

  /** Twelve-hour label of a `HH:mm` reminder time, in the design's «9:00 a. m.» shape. */
  protected formatTime12(time: string): string {
    const [hours, minutes] = time.split(':').map(Number);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return '';
    const meridiem = hours < 12 ? 'a. m.' : 'p. m.';
    const hour = hours % 12 === 0 ? 12 : hours % 12;
    return `${hour}:${String(minutes).padStart(2, '0')} ${meridiem}`;
  }

  /** The logo the clinic has right now; the stored URL is what a preview can show here. */
  protected logoPreview(): string | null {
    const logoUrl = this.value().logoUrl.trim();
    return logoUrl && isSiteLogo(logoUrl) ? logoUrl : null;
  }

  /** The tab icon the clinic has right now, for the preview. */
  protected faviconPreview(): string | null {
    const faviconUrl = this.value().faviconUrl.trim();
    return faviconUrl && isSiteLogo(faviconUrl) ? faviconUrl : null;
  }

  /**
   * Reads the chosen file. A rejected one shows the message the backend words the same way and
   * is never emitted, so the screen makes no request; the control is reset either way, so the
   * very same file can be chosen again after a fix.
   */
  protected onLogoFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    const message = validateDentistPhoto(file);
    this.logoFileError.set(message);
    if (!message) this.logoFile.emit(file);
  }

  /** Reads the chosen tab icon, with the favicon rules the backend enforces. */
  protected onFaviconFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    const message = validateFavicon(file);
    this.faviconFileError.set(message);
    if (!message) this.faviconFile.emit(file);
  }

  /** Asks the screen to remove the stored logo; the screen owns the API and the request. */
  protected requestLogoRemoval(): void {
    this.logoRemove.emit();
  }

  protected requestFaviconRemoval(): void {
    this.faviconRemove.emit();
  }

  protected shiftFieldId(dayOfWeek: number, index: number, part: string): string {
    return `config-turno-${dayOfWeek}-${index}-${part}`;
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.saving()) return;
    this.submitForm.emit();
  }

  protected patch(
    field:
      | 'name'
      | 'shortName'
      | 'address'
      | 'phone'
      | 'whatsapp'
      | 'reminderDayBefore'
      | 'reminderSameDay'
      | 'logoUrl'
      | 'primaryColor'
      | 'accentColor'
      | 'siteDescription'
      | 'privacyPolicy',
    value: string,
  ): void {
    this.valueChange.emit({ ...this.value(), [field]: value });
  }

  /**
   * A closed day is a day with no windows: the switch opens it with a first morning window
   * and closes it by emptying the list, as the design's week editor does.
   */
  protected toggleDay(dayOfWeek: number): void {
    const day = this.value().schedule.find((entry) => entry.dayOfWeek === dayOfWeek);
    if (!day) return;
    if (day.shifts.length > 0) {
      this.updateDay(dayOfWeek, () => []);
    } else {
      this.updateDay(dayOfWeek, () => [{ name: 'Mañana', start: '08:00', end: '12:00' }]);
    }
  }

  /** Copies the windows of one day to Monday–Friday, the design's copy shortcut. */
  protected copyDayToWeekdays(dayOfWeek: number): void {
    const source = this.value().schedule.find((entry) => entry.dayOfWeek === dayOfWeek);
    if (!source || source.shifts.length === 0) return;
    const shifts = source.shifts.map((shift) => ({ ...shift }));
    this.valueChange.emit({
      ...this.value(),
      schedule: this.value().schedule.map((day) =>
        day.dayOfWeek <= 5 ? { ...day, shifts: shifts.map((shift) => ({ ...shift })) } : day,
      ),
    });
  }

  protected addShift(dayOfWeek: number): void {
    this.updateDay(dayOfWeek, (day) => [...day.shifts, { name: '', start: '', end: '' }]);
  }

  protected removeShift(dayOfWeek: number, index: number): void {
    this.updateDay(dayOfWeek, (day) => day.shifts.filter((_, position) => position !== index));
  }

  protected setShift(
    dayOfWeek: number,
    index: number,
    field: keyof ClinicShiftFormValue,
    value: string,
  ): void {
    this.updateDay(dayOfWeek, (day) =>
      day.shifts.map((shift, position) => (position === index ? { ...shift, [field]: value } : shift)),
    );
  }

  private updateDay(
    dayOfWeek: number,
    change: (day: ClinicScheduleDayFormValue) => ClinicShiftFormValue[],
  ): void {
    this.valueChange.emit({
      ...this.value(),
      schedule: this.value().schedule.map((day) =>
        day.dayOfWeek === dayOfWeek ? { ...day, shifts: change(day) } : day,
      ),
    });
  }
}

/** sRGB relative luminance contrast against white; `null` when the text is not a colour. */
function contrastRatio(color: string): number | null {
  const value = color.trim();
  if (!COLOR_PATTERN.test(value)) return null;
  const channels = [1, 3, 5].map((index) => {
    const channel = parseInt(value.slice(index, index + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return 1.05 / (luminance + 0.05);
}
