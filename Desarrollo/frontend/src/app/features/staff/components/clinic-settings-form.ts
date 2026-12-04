import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import {
  LucideArrowDown,
  LucideArrowUp,
  LucideCircleCheck,
  LucideImage,
  LucidePlus,
  LucideX,
} from '@lucide/angular';
import {
  ClinicGalleryImageDto,
  ClinicSettingsDto,
  UpdateClinicSettingsPayload,
} from '../../../core/api/api.types';
import { validateDentistPhoto } from '../../../core/domain/dentist-profile';
import { AlertMessage } from '../../../shared/ui/alert-message';
import { BigButton } from '../../../shared/ui/big-button';
import { TextField, TextareaField } from '../../../shared/ui/field';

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
  logoDarkUrl: string;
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
  logoDarkUrl?: string;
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
/** S5: photos of the home carousel the auxiliary may publish at once. */
export const MAX_GALLERY_PHOTOS = 8;
export const MAX_GALLERY_ALT_LENGTH = 160;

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
 * Order of the tabs. It is also the order used to answer a rejected save, so the first tab
 * with an error is the one the auxiliary is taken to.
 */
export const CLINIC_SETTINGS_TABS: readonly { id: ClinicSettingsTabId; label: string }[] = [
  { id: 'identidad', label: 'Identidad' },
  { id: 'contacto', label: 'Contacto' },
  { id: 'horarios', label: 'Horarios' },
  { id: 'recordatorios', label: 'Recordatorios' },
  { id: 'marca', label: 'Marca' },
  { id: 'privacidad', label: 'Privacidad' },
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
  logoDarkUrl: 'marca',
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
    logoDarkUrl: '',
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
    logoDarkUrl: settings.branding?.logoDarkUrl ?? '',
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
      logoDarkUrl: blankToNull(form.logoDarkUrl),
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
  if (form.logoDarkUrl.trim() && !isSiteLogo(form.logoDarkUrl.trim())) {
    errors.logoDarkUrl = LOGO_MESSAGE;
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
    LucideArrowDown,
    LucideArrowUp,
    LucideCircleCheck,
    LucideImage,
    LucidePlus,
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
      <div class="card flex flex-col gap-6">
        <p class="text-sm text-muted-foreground text-pretty">
          Esto es lo que ven tus pacientes en el sitio público: su identidad, cómo contactarte, cuándo
          atiendes y el texto con el que cuidas sus datos.
        </p>

        <!-- One section at a time, one form and one save: the tablist is a way of reading
             the same form, never six forms. Only the open panel is in the page, so the
             value that survives a tab change is the one the parent feeds back. -->
        <div
          role="tablist"
          aria-label="Secciones de la configuración"
          class="flex flex-wrap gap-1 border-b border-border"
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
              {{ entry.label }}
              @if (tabHasError(entry.id)) {
                <!-- A rejected value on a closed tab would be invisible: the tab says so. -->
                <span class="size-2 shrink-0 rounded-full bg-destructive" aria-hidden="true"></span>
                <span class="sr-only">con un valor por corregir</span>
              }
            </button>
          }
        </div>

        @if (activeTab() === 'identidad') {
          <section
            role="tabpanel"
            [id]="panelId('identidad')"
            [attr.aria-labelledby]="tabId('identidad')"
            class="flex flex-col gap-4"
          >
            <div>
              <h2 id="config-identidad" class="text-base font-semibold text-foreground">Identidad</h2>
              <p class="mt-0.5 text-sm text-muted-foreground">
                El nombre con el que tus pacientes reconocen la clínica.
              </p>
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
              <app-text-field
                fieldId="config-nombre"
                label="Nombre de la clínica"
                inputClass="h-11 sm:h-10"
                [required]="true"
                [maxLength]="MAX_NAME_LENGTH"
                [value]="value().name"
                [error]="errors().name"
                (valueChange)="patch('name', $event)"
              />
              <app-text-field
                fieldId="config-nombre-corto"
                label="Nombre corto"
                hint="Como lo nombramos en los mensajes y en el encabezado."
                inputClass="h-11 sm:h-10"
                [required]="true"
                [maxLength]="MAX_SHORT_NAME_LENGTH"
                [value]="value().shortName"
                [error]="errors().shortName"
                (valueChange)="patch('shortName', $event)"
              />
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
              <p class="mt-0.5 text-sm text-muted-foreground">
                La dirección y los teléfonos que publicamos en el sitio.
              </p>
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
              <app-text-field
                fieldId="config-direccion"
                label="Dirección"
                autocomplete="street-address"
                inputClass="h-11 sm:h-10"
                [maxLength]="MAX_ADDRESS_LENGTH"
                [value]="value().address"
                [error]="errors().address"
                (valueChange)="patch('address', $event)"
              />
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
                hint="El número al que escriben los pacientes."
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
              <p class="mt-0.5 text-sm text-muted-foreground">
                Los turnos en que atiendes, con la hora de la clínica. Un día sin turnos queda cerrado.
              </p>
            </div>
            <div class="flex flex-col gap-3">
              @for (day of value().schedule; track day.dayOfWeek) {
                <div class="flex flex-col gap-3 rounded-md border border-border p-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="text-sm font-semibold text-foreground">{{ labelOf(day.dayOfWeek) }}</h3>
                    <button
                      type="button"
                      appBigButton
                      variant="outline"
                      size="md"
                      [attr.aria-label]="'Agregar turno el ' + labelOf(day.dayOfWeek).toLowerCase()"
                      (click)="addShift(day.dayOfWeek)"
                    >
                      <svg lucidePlus aria-hidden="true"></svg>
                      Agregar turno
                    </button>
                  </div>
                  @if (day.shifts.length === 0) {
                    <p class="text-sm text-muted-foreground">Cerrado.</p>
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
                Horas de recordatorio
              </h2>
              <p class="mt-0.5 text-sm text-muted-foreground">
                Cuándo enviamos por WhatsApp el recordatorio de la cita.
              </p>
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
              <app-text-field
                fieldId="config-recordatorio-dia-anterior"
                label="El día anterior"
                type="time"
                inputClass="h-11 sm:h-10"
                [required]="true"
                [value]="value().reminderDayBefore"
                (valueChange)="patch('reminderDayBefore', $event)"
              />
              <app-text-field
                fieldId="config-recordatorio-mismo-dia"
                label="El mismo día"
                type="time"
                inputClass="h-11 sm:h-10"
                [required]="true"
                [value]="value().reminderSameDay"
                (valueChange)="patch('reminderSameDay', $event)"
              />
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
              <p class="mt-0.5 text-sm text-muted-foreground">
                El logo, el icono y los colores que dan identidad al sitio.
              </p>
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

              <!-- The dark-theme logo is its own image and its own column. -->
              <div class="flex flex-col gap-2">
                <span class="text-sm font-medium text-foreground">Logo para el tema oscuro</span>
                <div class="relative">
                  <label
                    class="group relative block aspect-[4/3] cursor-pointer overflow-hidden rounded-md border border-input bg-muted transition-colors hover:bg-secondary focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-card"
                  >
                    <input
                      id="config-logo-oscuro-archivo"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      aria-label="Subir el logo del tema oscuro"
                      [disabled]="logoDarkUploading()"
                      [attr.aria-invalid]="logoDarkFileError() || logoDarkError() ? 'true' : null"
                      [attr.aria-describedby]="
                        logoDarkUploading() ? 'config-logo-oscuro-archivo-estado' : 'config-logo-oscuro-archivo-ayuda'
                      "
                      class="sr-only"
                      (change)="onLogoDarkFile($event)"
                    />
                    @if (logoDarkPreview(); as preview) {
                      <img
                        id="config-logo-oscuro-vista-previa"
                        [src]="preview"
                        alt="Logo actual para el tema oscuro"
                        class="absolute inset-0 size-full object-contain p-3"
                      />
                    } @else {
                      <span class="flex size-full flex-col items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <svg lucideImage class="size-6" aria-hidden="true"></svg>
                        Subir imagen
                      </span>
                    }
                  </label>
                  @if (logoDarkPreview()) {
                    <button
                      type="button"
                      class="absolute right-1.5 top-1.5 z-10 flex size-8 items-center justify-center rounded-full border border-border bg-card text-muted-foreground outline-none transition-colors hover:bg-destructive hover:text-destructive-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:opacity-50"
                      aria-label="Quitar el logo oscuro"
                      title="Quitar el logo oscuro"
                      [disabled]="logoDarkUploading()"
                      (click)="requestLogoDarkRemoval()"
                    >
                      <svg lucideX class="size-4" aria-hidden="true"></svg>
                    </button>
                  }
                </div>
                @if (logoDarkUploading()) {
                  <p id="config-logo-oscuro-archivo-estado" role="status" aria-live="polite" class="text-xs text-muted-foreground">
                    Subiendo el logo oscuro…
                  </p>
                } @else {
                  <p id="config-logo-oscuro-archivo-ayuda" class="text-xs text-muted-foreground">
                    JPG, PNG o WebP de hasta 5 MB. Si no subes una, se usa el logo del tema claro.
                  </p>
                }
                @if (logoDarkFileError() || logoDarkError(); as message) {
                  <p id="config-logo-oscuro-archivo-error" role="alert" class="text-sm font-medium text-destructive">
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

            <!-- S5: photos of the home carousel. They have their own endpoints, so each one is
                 uploaded, described and ordered right away, never by the settings save. -->
            <div class="flex flex-col gap-3">
              <div>
                <h3 class="text-sm font-medium text-foreground">Fotos del carrusel</h3>
                <p class="mt-0.5 text-sm text-muted-foreground">
                  Se muestran en la portada de la clínica. Hasta 8 fotos de 5 MB cada una.
                </p>
              </div>
              @if (gallery().length === 0) {
                <p class="text-sm text-muted-foreground">
                  Aún no hay fotos. La portada usará el logo de la clínica.
                </p>
              }
              <ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                @for (image of gallery(); track image.id; let index = $index) {
                  <li class="flex flex-col gap-2">
                    <div class="relative aspect-[4/3] overflow-hidden rounded-md border border-border bg-muted">
                      <img [src]="image.url" alt="" class="size-full object-cover" />
                      <button
                        type="button"
                        class="absolute right-1.5 top-1.5 z-10 flex size-8 items-center justify-center rounded-full border border-border bg-card text-muted-foreground outline-none transition-colors hover:bg-destructive hover:text-destructive-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                        [attr.aria-label]="'Quitar la foto ' + (index + 1)"
                        [title]="'Quitar la foto ' + (index + 1)"
                        (click)="requestGalleryRemoval(image.id)"
                      >
                        <svg lucideX class="size-4" aria-hidden="true"></svg>
                      </button>
                    </div>
                    <label
                      class="text-xs font-medium text-muted-foreground"
                      [for]="'config-galeria-alt-' + image.id"
                      >Descripción de la foto {{ index + 1 }}</label
                    >
                    <input
                      [id]="'config-galeria-alt-' + image.id"
                      type="text"
                      [maxLength]="MAX_GALLERY_ALT_LENGTH"
                      [value]="image.alt ?? ''"
                      class="min-h-11 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                      (blur)="saveGalleryAlt(image, $event)"
                    />
                    <div class="flex gap-1">
                      <button
                        type="button"
                        class="flex size-11 items-center justify-center rounded-md border border-input bg-card text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:opacity-50"
                        [disabled]="index === 0"
                        [attr.aria-label]="'Mover la foto ' + (index + 1) + ' antes'"
                        (click)="requestGalleryMove(image.id, 'up')"
                      >
                        <svg lucideArrowUp class="size-4" aria-hidden="true"></svg>
                      </button>
                      <button
                        type="button"
                        class="flex size-11 items-center justify-center rounded-md border border-input bg-card text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:opacity-50"
                        [disabled]="index === gallery().length - 1"
                        [attr.aria-label]="'Mover la foto ' + (index + 1) + ' después'"
                        (click)="requestGalleryMove(image.id, 'down')"
                      >
                        <svg lucideArrowDown class="size-4" aria-hidden="true"></svg>
                      </button>
                    </div>
                  </li>
                }
                @if (gallery().length < MAX_GALLERY_PHOTOS) {
                  <li class="flex flex-col gap-2">
                    <label
                      class="group relative flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md border border-input bg-muted text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-card"
                    >
                      <input
                        id="config-galeria-archivo"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        aria-label="Subir una foto del carrusel"
                        [disabled]="galleryUploading()"
                        class="sr-only"
                        (change)="onGalleryFile($event)"
                      />
                      <svg lucideImage class="size-6" aria-hidden="true"></svg>
                      Subir foto
                    </label>
                  </li>
                }
              </ul>
              @if (galleryUploading()) {
                <p role="status" aria-live="polite" class="text-xs text-muted-foreground">
                  Subiendo la foto…
                </p>
              }
              @if (galleryFileError() || galleryError(); as message) {
                <p role="alert" class="text-sm font-medium text-destructive">{{ message }}</p>
              }
            </div>

            <app-text-field
              fieldId="config-descripcion-sitio"
              label="Descripción del sitio"
              hint="Se muestra en el sitio público y en los resultados de búsqueda."
              [maxLength]="MAX_DESCRIPTION_LENGTH"
              [value]="value().siteDescription"
              [error]="errors().siteDescription"
              (valueChange)="patch('siteDescription', $event)"
            />

            <!-- Colours: the palette, separated from the identity above by a hairline. -->
            <div class="grid gap-4 border-t border-border pt-6 sm:grid-cols-2">
              <!-- One value, two ways to write it: the swatch fills the hexadecimal field and
                   follows it, so the label, the hint and the error stay on the text input
                   the validation and the payload already read. -->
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
                <!-- A margin clears the label above the text input, so the swatch sits on the
                     input row and not on the label row. -->
                <input
                  id="config-color-primario-selector"
                  type="color"
                  class="mt-6 h-11 w-14 shrink-0 cursor-pointer rounded-md border border-input bg-muted p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:h-10 dark:bg-secondary"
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
                  class="mt-6 h-11 w-14 shrink-0 cursor-pointer rounded-md border border-input bg-muted p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:h-10 dark:bg-secondary"
                  [value]="accentSwatchColor()"
                  aria-label="Elegir color de acento"
                  (input)="pickAccentColor($event)"
                />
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
            <div>
              <h2 id="config-privacidad-titulo" class="text-base font-semibold text-foreground">
                Texto de privacidad
              </h2>
              <p class="mt-0.5 text-sm text-muted-foreground">
                Lo que lees a tus pacientes sobre el uso de sus datos.
              </p>
            </div>
            <app-textarea-field
              fieldId="config-privacidad"
              label="Política de privacidad"
              [rows]="8"
              [maxLength]="MAX_PRIVACY_LENGTH"
              [value]="value().privacyPolicy"
              [error]="errors().privacyPolicy"
              [counter]="value().privacyPolicy.trim().length + '/20000 caracteres'"
              (valueChange)="patch('privacyPolicy', $event)"
            />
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

        <div
          class="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <p class="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
            @if (dirty()) {
              Tienes cambios sin guardar.
            } @else {
              <svg lucideCircleCheck class="size-4 shrink-0 text-success" aria-hidden="true"></svg>
              Todo guardado.
            }
          </p>
          <button type="submit" appBigButton size="md" [disabled]="saving()">
            {{ saving() ? 'Guardando…' : 'Guardar cambios' }}
          </button>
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
  protected readonly MAX_GALLERY_PHOTOS = MAX_GALLERY_PHOTOS;
  protected readonly MAX_GALLERY_ALT_LENGTH = MAX_GALLERY_ALT_LENGTH;

  readonly value = input.required<ClinicSettingsFormValue>();
  readonly errors = input<ClinicSettingsErrors>({});
  readonly saving = input(false);
  readonly dirty = input(false);
  readonly notice = input<string | null>(null);
  readonly submitError = input<string | null>(null);
  /** The screen is uploading the chosen logo; nothing else on the form is blocked meanwhile. */
  readonly logoUploading = input(false);
  /** Message of a rejected upload, owned by the screen that made the request. */
  readonly logoError = input<string | null>(null);
  /** Same, for the dark-theme logo. */
  readonly logoDarkUploading = input(false);
  readonly logoDarkError = input<string | null>(null);
  /** Same, for the tab icon. */
  readonly faviconUploading = input(false);
  readonly faviconError = input<string | null>(null);
  /** S5: photos of the home carousel, already in the order the auxiliary chose. */
  readonly gallery = input<ClinicGalleryImageDto[]>([]);
  readonly galleryUploading = input(false);
  readonly galleryError = input<string | null>(null);

  readonly valueChange = output<ClinicSettingsFormValue>();
  readonly submitForm = output<void>();
  /** The file the auxiliary chose; the screen uploads it, because only it holds the API. */
  readonly logoFile = output<File>();
  readonly logoDarkFile = output<File>();
  readonly faviconFile = output<File>();
  readonly logoRemove = output<void>();
  readonly logoDarkRemove = output<void>();
  readonly faviconRemove = output<void>();
  /** S5: the screen owns the gallery API, exactly like the logo uploads. */
  readonly galleryFile = output<File>();
  readonly galleryRemove = output<number>();
  readonly galleryMove = output<{ id: number; direction: 'up' | 'down' }>();
  readonly galleryAltSave = output<{ id: number; alt: string }>();

  protected readonly TABS = CLINIC_SETTINGS_TABS;
  /** Client-side error of the chosen file, cleared as soon as another valid one arrives. */
  protected readonly logoFileError = signal<string | null>(null);
  protected readonly logoDarkFileError = signal<string | null>(null);
  protected readonly faviconFileError = signal<string | null>(null);
  protected readonly galleryFileError = signal<string | null>(null);
  /** The tab being read; the form's only state, so no edit is ever held per tab. */
  protected readonly activeTab = signal<ClinicSettingsTabId>('identidad');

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

  /** The open tab is the ink underline; the closed ones keep the hairline of the strip. */
  protected tabClass(id: ClinicSettingsTabId): string {
    const base =
      'flex min-h-11 items-center gap-1.5 border-b-2 px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card';
    return id === this.activeTab()
      ? `${base} border-primary text-foreground`
      : `${base} border-border text-muted-foreground hover:text-foreground`;
  }

  protected tabHasError(id: ClinicSettingsTabId): boolean {
    return Object.keys(this.errors()).some((field) => TAB_OF_FIELD[field as keyof ClinicSettingsErrors] === id);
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

  /** The logo the clinic has right now; the stored URL is what a preview can show here. */
  protected logoPreview(): string | null {
    const logoUrl = this.value().logoUrl.trim();
    return logoUrl && isSiteLogo(logoUrl) ? logoUrl : null;
  }

  /** The dark-theme logo the clinic has right now, for the preview. */
  protected logoDarkPreview(): string | null {
    const logoDarkUrl = this.value().logoDarkUrl.trim();
    return logoDarkUrl && isSiteLogo(logoDarkUrl) ? logoDarkUrl : null;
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

  /** Reads the chosen dark-theme logo, with the same rules as the light one. */
  protected onLogoDarkFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    const message = validateDentistPhoto(file);
    this.logoDarkFileError.set(message);
    if (!message) this.logoDarkFile.emit(file);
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

  /** Reads one carousel photo with the same rules as the logo; the screen uploads it. */
  protected onGalleryFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    const message = validateDentistPhoto(file);
    this.galleryFileError.set(message);
    if (!message) this.galleryFile.emit(file);
  }

  /** Saves the description only when the auxiliary actually changed it. */
  protected saveGalleryAlt(image: ClinicGalleryImageDto, event: Event): void {
    const input = event.target as HTMLInputElement;
    const alt = input.value.trim();
    if (alt === (image.alt ?? '').trim()) return;
    this.galleryAltSave.emit({ id: image.id, alt });
  }

  protected requestGalleryRemoval(id: number): void {
    this.galleryRemove.emit(id);
  }

  protected requestGalleryMove(id: number, direction: 'up' | 'down'): void {
    this.galleryMove.emit({ id, direction });
  }

  /** Asks the screen to remove the stored logo; the screen owns the API and the request. */
  protected requestLogoRemoval(): void {
    this.logoRemove.emit();
  }

  protected requestLogoDarkRemoval(): void {
    this.logoDarkRemove.emit();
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
      | 'logoDarkUrl'
      | 'primaryColor'
      | 'accentColor'
      | 'siteDescription'
      | 'privacyPolicy',
    value: string,
  ): void {
    this.valueChange.emit({ ...this.value(), [field]: value });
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
