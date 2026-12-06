import type { ClinicConfig, ClinicShift } from '../clinic/clinic-config.service';
import { Shift } from '../models';
import { fromDateKey } from '../domain/dates';
import { formatTime, toMinutes } from '../domain/time';

/** Sunday's `dayOfWeek` in the API contract: 1 = Monday … 7 = Sunday. */
const SUNDAY = 7;

/** Weekday names of the API contract, in its order; only the first word of a line is capped. */
const DAY_NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/**
 * The API sends the windows as `HH:mm` text; the UI maths works in minutes from
 * midnight (`end` exclusive). Converted here, at the boundary, on purpose (S4).
 */
export function toShift(shift: ClinicShift): Shift {
  return { name: shift.name, start: toMinutes(shift.start), end: toMinutes(shift.end) };
}

/**
 * UI opening windows of a weekday (`Date#getDay()` index, 0 = Sunday), read from the
 * schedule the loaded clinic delivered. Empty when the schedule has no windows for
 * that day, and while the configuration is not loaded yet. Availability itself is
 * always owned by the API: this is only what the screens draw (S3).
 */
export function shiftsForDay(clinic: ClinicConfig | null, day: number): readonly Shift[] {
  const dayOfWeek = day === 0 ? SUNDAY : day;
  const shifts = clinic?.schedule.find((entry) => entry.dayOfWeek === dayOfWeek)?.shifts ?? [];
  return shifts.map(toShift);
}

/** Opening windows of the day a `yyyy-mm-dd` key falls on. Empty when the clinic is closed. */
export function shiftsForDate(clinic: ClinicConfig | null, dateKey: string): readonly Shift[] {
  return shiftsForDay(clinic, fromDateKey(dateKey).getDay());
}

/** `wa.me` link of a clinic WhatsApp number: the digits only, no punctuation. */
export function whatsappLink(whatsapp: string): string {
  return 'https://wa.me/' + whatsapp.replace(/\D/g, '');
}

/** The windows of one day as `8:00 AM - 12:00 PM y 2:00 PM - 6:00 PM`. */
function windowsText(shifts: readonly ClinicShift[]): string {
  return shifts.map((shift) => `${formatTime(shift.start)} - ${formatTime(shift.end)}`).join(' y ');
}

/** `Lunes`, `Lunes y martes`, `Lunes a viernes`: one line label per group of days. */
function daysText(days: readonly number[]): string {
  const names = days.map((dayOfWeek) => DAY_NAMES[dayOfWeek - 1]);
  let label = names[0];
  if (names.length === 2) label = `${names[0]} y ${names[1]}`;
  if (names.length > 2) label = `${names[0]} a ${names[names.length - 1]}`;
  // Spanish capitalises the first word of the label only: «Lunes a viernes», «Sábado y domingo».
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Every `dayOfWeek` the range from `start` to `end` covers, both included. */
function dayRange(start: number, end: number): number[] {
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

/**
 * Opening hours as the footer prints them: `Lunes a viernes: 8:00 AM - 12:00 PM y
 * 2:00 PM - 6:00 PM`. Consecutive days with the same windows become one range, days
 * without windows are left out, and nothing at all is printed while the clinic has
 * not loaded. Read from the loaded schedule, never from a bundled one (S2); it is
 * display only, since availability is still the API's call (S3).
 */
export function scheduleLines(clinic: ClinicConfig | null): readonly string[] {
  const groups: { start: number; end: number; text: string }[] = [];
  for (let dayOfWeek = 1; dayOfWeek <= SUNDAY; dayOfWeek += 1) {
    const shifts = clinic?.schedule.find((entry) => entry.dayOfWeek === dayOfWeek)?.shifts ?? [];
    if (shifts.length === 0) continue;

    const text = windowsText(shifts);
    const last = groups[groups.length - 1];
    // A day continues the previous group only when it is the very next day, same windows.
    if (last && last.end === dayOfWeek - 1 && last.text === text) {
      last.end = dayOfWeek;
    } else {
      groups.push({ start: dayOfWeek, end: dayOfWeek, text });
    }
  }

  return groups.map((group) => `${daysText(dayRange(group.start, group.end))}: ${group.text}`);
}

/** One row of the weekly schedule: the day, and its windows or `Cerrado`. */
export interface DaySchedule {
  dayOfWeek: number;
  label: string;
  windows: string;
}

/**
 * The whole week, Monday first, with `Cerrado` for the days without windows. Read from
 * the loaded schedule (S2); the panel shows it as the clinic's opening hours, never as
 * free slots, which remain the API's call (S3).
 */
export function weekSchedule(clinic: ClinicConfig | null): readonly DaySchedule[] {
  return DAY_NAMES.map((name, index) => {
    const shifts = clinic?.schedule.find((entry) => entry.dayOfWeek === index + 1)?.shifts ?? [];
    return {
      dayOfWeek: index + 1,
      label: name.charAt(0).toUpperCase() + name.slice(1),
      windows: shifts.length > 0 ? windowsText(shifts) : 'Cerrado',
    };
  });
}
