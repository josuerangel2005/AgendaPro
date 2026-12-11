import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { ClinicScheduleDayFormValue } from './clinic-settings-form';

/** Abbreviation of each weekday, `dayOfWeek` 1 = Monday … 7 = Sunday. */
const DAY_ABBREVIATIONS: Readonly<Record<number, string>> = {
  1: 'Lun',
  2: 'Mar',
  3: 'Mié',
  4: 'Jue',
  5: 'Vie',
  6: 'Sáb',
  7: 'Dom',
};

/** The strip paints the opening hours on a fixed 06:00–21:00 scale, as the design does. */
const SCALE_START = 6 * 60;
const SCALE_END = 21 * 60;
const SCALE_SPAN = SCALE_END - SCALE_START;

const TICKS = [6, 9, 12, 15, 18, 21];

/** Weekly overview of the opening hours: one track per day and a bar per shift. */
@Component({
  selector: 'app-clinic-settings-week-strip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="card flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-sm font-semibold text-foreground">Tu semana</h3>
        <p class="text-sm text-muted-foreground">{{ weekHours() }} de atención</p>
      </div>
      <div class="flex flex-col gap-2">
        @for (day of schedule(); track day.dayOfWeek) {
          <div class="grid grid-cols-[44px_minmax(0,1fr)] items-center gap-2">
            <span class="text-xs font-medium text-muted-foreground" aria-hidden="true">
              {{ abbreviation(day.dayOfWeek) }}
            </span>
            <span class="sr-only">{{ fullLabel(day.dayOfWeek) }}</span>
            <div class="relative h-5 overflow-hidden rounded-md bg-mist" aria-hidden="true">
              @if (day.shifts.length === 0) {
                <span class="absolute inset-0 flex items-center px-2 text-[11px] text-muted-foreground">
                  Cerrado
                </span>
              } @else {
                @for (shift of day.shifts; track $index) {
                  <span
                    class="absolute inset-y-0 rounded-sm bg-primary/80"
                    [style.left.%]="barLeft(shift)"
                    [style.width.%]="barWidth(shift)"
                    [title]="shift.name + ' ' + shift.start + '–' + shift.end"
                  ></span>
                }
              }
            </div>
          </div>
        }
      </div>
      <div class="ml-[52px] flex justify-between text-[10px] text-muted-foreground" aria-hidden="true">
        @for (tick of ticks; track tick) {
          <span>{{ tickLabel(tick) }}</span>
        }
      </div>
    </div>
  `,
})
export class ClinicSettingsWeekStrip {
  readonly schedule = input.required<readonly ClinicScheduleDayFormValue[]>();

  protected readonly ticks = TICKS;

  protected readonly weekHours = computed(() => {
    let minutes = 0;
    for (const day of this.schedule()) {
      for (const shift of day.shifts) {
        const start = minutesOf(shift.start);
        const end = minutesOf(shift.end);
        if (Number.isFinite(start) && Number.isFinite(end) && end > start) minutes += end - start;
      }
    }
    const hours = minutes / 60;
    const rounded = Math.round(hours * 10) / 10;
    return Number.isInteger(rounded) ? `${rounded} h` : `${rounded.toFixed(1)} h`;
  });

  protected abbreviation(dayOfWeek: number): string {
    return DAY_ABBREVIATIONS[dayOfWeek] ?? '';
  }

  protected fullLabel(dayOfWeek: number): string {
    return ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'][dayOfWeek] ?? '';
  }

  protected tickLabel(hour: number): string {
    const meridiem = hour < 12 ? 'a. m.' : 'p. m.';
    const display = hour % 12 === 0 ? 12 : hour % 12;
    return `${display} ${meridiem}`;
  }

  protected barLeft(shift: { start: string; end: string }): number {
    const start = minutesOf(shift.start);
    if (!Number.isFinite(start)) return 0;
    return clamp(((start - SCALE_START) / SCALE_SPAN) * 100);
  }

  protected barWidth(shift: { start: string; end: string }): number {
    const start = minutesOf(shift.start);
    const end = minutesOf(shift.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
    return clamp(((end - start) / SCALE_SPAN) * 100);
  }
}

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : Number.NaN;
}

function clamp(value: number): number {
  return Math.min(100, Math.max(0, value));
}
