import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { LucideCalendarX } from '@lucide/angular';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { shiftsForDate } from '../../../core/config/clinic';
import { STATUS_STYLES } from '../../../core/data/status-styles';
import {
  endOf,
  formatPhone,
  formatTime,
  formatTimeFromMinutes,
  toMinutes,
} from '../../../core/domain';
import { Appointment, Dentist } from '../../../core/models';
import { closedDayWord } from '../../../shared/booking/slot-picker';
import { mediaQuery } from '../../../shared/browser/media-query';
import { cn } from '../../../shared/ui/class-names';

const DAY_START_FALLBACK = 8 * 60; // 8:00
const DAY_END_FALLBACK = 18 * 60; // 18:00
/**
 * Tint of the dentist chip, by position in the loaded list, from the agenda reference
 * palette: a pastel disc behind the ink initials. Written as literals so the Tailwind
 * scanner emits them, and stable per dentist because the list order is the clinic's.
 */
const AVATAR_TINTS = [
  'bg-agenda-avatar-1',
  'bg-agenda-avatar-2',
  'bg-agenda-avatar-3',
  'bg-agenda-avatar-4',
  'bg-agenda-avatar-5',
  'bg-agenda-avatar-6',
] as const;
/** 30 min = 72px: enough for name + procedure without clipping. */
const PX_PER_MINUTE = 2.4;
/**
 * Height of the divider the agenda draws where the clinic closes between turns. The two
 * hours do not keep their proportional space, but they are not dropped either: the band
 * carries the hour that starts it above and the hour that resumes the day below, so 11:00
 * never jumps straight to 2:00 PM.
 */
const BREAK_ROW_HEIGHT = 40;
const TIME_AXIS_REM = 5;
const SINGLE_LANE_MAX_REM = 30;
export const SINGLETON_FRAME_CONTENT_WIDTH = `${TIME_AXIS_REM + SINGLE_LANE_MAX_REM}rem`;
/** The cap of the frame, borders included, so the box never outgrows its column. */
export const SINGLETON_FRAME_MAX_WIDTH = `calc(${SINGLETON_FRAME_CONTENT_WIDTH} + 2px)`;
/** The compact axis shows a full range, so it needs more room than the hour axis. */
const COMPACT_TIME_AXIS_REM = 8;
export const COMPACT_SINGLETON_FRAME_MAX_WIDTH = `calc(${COMPACT_TIME_AXIS_REM + SINGLE_LANE_MAX_REM}rem + 2px)`;
/** Keeps the clock and its AM/PM suffix together when the range wraps. */
const NBSP = '\u00A0';

/**
 * The block keeps its proportional height, but spends 6px on each side on an invisible
 * pseudo-element so even a 15-minute slot (32px) reaches the 44px touch target without
 * overlapping its neighbours visually. The plate is white and its status edge is the one
 * colour: a 4px bar on the leading side plus the pill that prints the status in words,
 * so the colour is a second cue and never the only one (S5, agenda reference).
 * Hover and press move the fill a step toward the ink; nothing moves the box, so the
 * neighbouring blocks never shift.
 */
const BLOCK_BASE =
  "absolute inset-x-1.5 rounded-md border bg-secondary text-left leading-tight outline-none transition-colors hover:brightness-95 active:brightness-90 after:absolute after:inset-x-0 after:-top-1.5 after:-bottom-1.5 after:content-[''] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card";
const BLOCK_CONTENT = 'absolute inset-0 flex flex-col gap-0.5 overflow-hidden px-2 sm:px-2.5';
/**
 * The same block in the compact table: it lives in the flow of its cell instead of being
 * positioned on a timeline, so the status edge and fill are the only geometry it keeps.
 */
const CARD_BASE =
  'w-full rounded-md border bg-secondary px-2 py-1.5 text-left leading-tight outline-none transition-colors hover:brightness-95 active:brightness-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card';

/** The hours a break removes from the scale: the clinic is closed between them. */
interface LunchSpan {
  start: number;
  end: number;
}

/**
 * Pixels the break takes out of the scale above this minute: the hours the clinic closes
 * keep only the divider row. Minutes before the break keep their proportional position.
 */
function breakShrink(minutes: number, lunch: LunchSpan | null): number {
  if (!lunch || minutes < lunch.end) return 0;
  return (lunch.end - lunch.start) * PX_PER_MINUTE - BREAK_ROW_HEIGHT;
}

/**
 * The timeline starts exactly on the first hour and ends on the last one: no outer margin,
 * so no empty band shows up above the opening hour or under the closing one. The first and
 * last labels are anchored to their own line instead of centred on it, which is what the
 * margin used to buy.
 */
function positionFor(minutes: number, axisStart: number, lunch: LunchSpan | null): number {
  return (minutes - axisStart) * PX_PER_MINUTE - breakShrink(minutes, lunch);
}

interface Block {
  appointment: Appointment;
  label: string;
  procedureName: string;
  statusLabel: string;
  range: string;
  phone: string;
  top: number;
  height: number;
  compact: boolean;
  tall: boolean;
  className: string;
  contentClass: string;
  /** The same block as a cell card of the compact table, with no absolute position. */
  cardClass: string;
  /** Tint, ink and edge of the status pill printed inside the card. */
  pillClass: string;
}

/** One row of the compact table: an hour with something in it. */
interface AgendaRow {
  minute: number;
  /** Hour of the row, as the axis words it. */
  label: string;
  /** Earliest start and latest end of the row, as the left column words it. */
  rangeLabel: string;
  cells: ReadonlyArray<{ dentist: Dentist; blocks: readonly Block[] }>;
}

/**
 * Day timeline with one column per dentist (prototype `DayAgenda`). Narrow screens show
 * one dentist at a time with tabs. Presentational: emits the clicked appointment.
 */
@Component({
  selector: 'app-day-agenda',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideCalendarX],
  host: { class: 'flex flex-col gap-3' },
  template: `
    @if (useTabs()) {
      <div role="group" aria-label="Odontólogo a mostrar" class="flex gap-2 overflow-x-auto pb-1">
        @for (d of dentists(); track d.id) {
          @let active = d.id === mobileDentistId();
          <button
            type="button"
            [attr.aria-pressed]="active"
            (click)="mobileDentistId.set(d.id)"
            [class]="
              cn(
                'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-md border px-3 text-sm font-medium outline-none transition-colors select-none active:translate-y-px focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-secondary text-secondary-foreground hover:bg-secondary/80'
              )
            "
          >
            <span
              [class]="
                cn(
                  'flex size-6 items-center justify-center rounded-full text-[11px] font-semibold text-foreground',
                  tintFor(d.id)
                )
              "
              aria-hidden="true"
            >
              {{ d.initials }}
            </span>
            {{ d.name }}
          </button>
        }
      </div>
    }

    <!--
      The schedule is the one block where the reference's row/divider language is
      adapted instead of copied: a flush card (the padding of the card utility would
      break the lane geometry the two agendas rely on), hairline grid, tabular hours.
      The table is the white plate of the reference; each appointment is its own card
      with the status edge and pill.
    -->
    <div
      class="w-full overflow-x-auto rounded-xl border border-border bg-secondary"
      [style.max-width]="singletonFrameMaxWidth()"
    >
      @if (closed() && appointments().length === 0) {
        <div class="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span
            class="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground"
            aria-hidden="true"
          >
            <svg lucideCalendarX class="size-5"></svg>
          </span>
          <p class="text-sm font-semibold">La clínica no abre los {{ closedDayName() }}</p>
          <p class="text-xs text-muted-foreground">Elige otro día para ver la agenda.</p>
        </div>
      } @else if (appointments().length === 0) {
        <div class="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span
            class="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground"
            aria-hidden="true"
          >
            <svg lucideCalendarX class="size-5"></svg>
          </span>
          <p class="text-sm font-semibold">No hay citas para este día</p>
          <p class="text-xs text-muted-foreground">{{ emptyHint() }}</p>
        </div>
      } @else {
        @if (closed()) {
          <p class="border-b border-border bg-muted/60 px-3 py-2 text-sm font-medium text-muted-foreground">
            La clínica no abre los {{ closedDayName() }}: solo se muestran las citas ya agendadas.
          </p>
        }
        @if (compact()) {
          <!-- The compact table: one row per hour with something in it, plus the break.
               Empty cells stay so the columns keep their alignment. -->
          <div class="grid" [style.grid-template-columns]="compactGridColumns()" data-testid="agenda-compacta">
            <div class="border-b border-border bg-secondary" aria-hidden="true"></div>
            @for (d of visibleDentists(); track d.id) {
              <div
                data-testid="odontologo"
                class="flex min-w-0 items-center gap-2.5 border-b border-l border-border bg-secondary px-3 py-2.5"
              >
                <span
                  [class]="
                    cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-foreground',
                      tintFor(d.id)
                    )
                  "
                  aria-hidden="true"
                >
                  {{ d.initials }}
                </span>
                <div class="flex min-w-0 flex-col leading-tight">
                  <span class="truncate text-sm font-semibold">{{ d.name }}</span>
                  <span class="truncate text-xs text-muted-foreground">{{ d.specialty }}</span>
                </div>
              </div>
            }
            @for (row of compactRows(); track row.minute) {
                <div
                  data-testid="hora"
                  class="flex items-center justify-end border-t border-border py-2 pr-2"
                >
                  <span
                    class="block whitespace-pre-line text-right text-xs font-medium tabular-nums leading-tight text-muted-foreground first-line:font-semibold first-line:text-foreground"
                  >
                    {{ row.rangeLabel }}
                  </span>
                </div>
                @for (cell of row.cells; track cell.dentist.id) {
                  <div
                    class="flex min-w-0 flex-col gap-1.5 border-t border-l border-border p-1.5"
                    role="group"
                    [attr.aria-label]="'Citas de ' + cell.dentist.name + ' a las ' + row.label"
                  >
                    @for (b of cell.blocks; track b.appointment.id) {
                      <button
                        type="button"
                        (click)="selected.emit(b.appointment)"
                        [attr.aria-label]="b.label"
                        [class]="b.cardClass"
                      >
                        <span class="flex items-center justify-between gap-2">
                          <span class="truncate text-sm font-semibold">{{ b.appointment.patientName }}</span>
                          <span [class]="cn('badge shrink-0 whitespace-nowrap', b.pillClass)">{{
                            b.statusLabel
                          }}</span>
                        </span>
                        <span class="block truncate text-xs text-muted-foreground">{{ b.procedureName }}</span>
                      </button>
                    }
                  </div>
                }
            }
          </div>
        } @else {
        <div class="relative grid" [style.grid-template-columns]="gridColumns()">
        <!-- Headers -->
        <div class="border-b border-border bg-secondary" aria-hidden="true"></div>
        @for (d of visibleDentists(); track d.id) {
          <div class="flex min-w-0 items-center gap-2.5 border-b border-l border-border bg-secondary px-3 py-2.5">
            <span
              [class]="
                cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-foreground',
                  tintFor(d.id)
                )
              "
              aria-hidden="true"
            >
              {{ d.initials }}
            </span>
            <div class="flex min-w-0 flex-col leading-tight">
              <span class="truncate text-sm font-semibold">{{ d.name }}</span>
              <span class="truncate text-xs text-muted-foreground">{{ d.specialty }}</span>
            </div>
          </div>
        }

        <!-- Everything under the headers shares one coordinate system: the axis, the lanes
             and the break row, so the row lands on its hour instead of on the header. -->
        <div class="relative [grid-column:1/-1]">
        <div class="grid" [style.grid-template-columns]="gridColumns()">
        <!-- Hour axis: the selected day's own windows. -->
        <div class="relative" [style.height.px]="axisHeight()">
          @for (h of hours(); track h; let first = $first, last = $last) {
            <span [class]="labelClass(h, first, last)" [style.top.px]="top(h)">
              {{ formatTimeFromMinutes(h) }}
            </span>
          }
        </div>

        <!-- Columns -->
        @for (column of columns(); track column.dentist.id) {
          <div
            class="relative min-w-0 border-l border-border"
            role="group"
            [style.height.px]="axisHeight()"
            [attr.aria-label]="'Agenda de ' + column.dentist.name"
          >
            @for (h of hours(); track h) {
              <div class="absolute inset-x-0 border-t border-border" [style.top.px]="top(h)" aria-hidden="true"></div>
            }
            @for (h of halfHours(); track h) {
              <div
                class="absolute inset-x-0 border-t border-border/60"
                [style.top.px]="top(h + 30)"
                aria-hidden="true"
              ></div>
            }
            @for (b of column.blocks; track b.appointment.id) {
              <button
                type="button"
                (click)="selected.emit(b.appointment)"
                [attr.aria-label]="b.label"
                [class]="b.className"
                [style.top.px]="b.top + 2"
                [style.height.px]="b.height - 4"
              >
                <span [class]="b.contentClass">
                  @if (b.compact) {
                    <span class="flex items-center gap-2">
                      <span class="truncate text-sm font-semibold">{{ b.appointment.patientName }}</span>
                      <span class="truncate text-[11px] tabular-nums">{{ b.procedureName }} · {{ b.range }}</span>
                      <span [class]="cn('badge ml-auto shrink-0 whitespace-nowrap', b.pillClass)">{{
                        b.statusLabel
                      }}</span>
                    </span>
                  } @else {
                    <span class="flex items-start justify-between gap-2">
                      <span class="truncate text-sm font-semibold">{{ b.appointment.patientName }}</span>
                      <span [class]="cn('badge shrink-0 whitespace-nowrap', b.pillClass)">{{
                        b.statusLabel
                      }}</span>
                    </span>
                    <span class="truncate text-xs text-muted-foreground tabular-nums">{{
                      b.procedureName
                    }} · {{ b.range }}</span>
                    @if (b.tall) {
                      <span class="truncate text-[11px] text-muted-foreground tabular-nums">{{ b.phone }}</span>
                    }
                  }
                </span>
              </button>
            }
          </div>
        }
        @if (breakSpan(); as band) {
          <div
            data-testid="divisor"
            class="absolute inset-x-0 z-10 border-y border-border bg-muted"
            [style.top.px]="top(band.start)"
            [style.height.px]="breakRowHeight"
            aria-hidden="true"
          ></div>
        }
        </div>
        </div>
        </div>
        }
      }
    </div>
  `,
})
export class DayAgenda {
  readonly dentists = input.required<readonly Dentist[]>();
  /** Appointments of the day (any dentist; each column keeps its own). */
  readonly appointments = input.required<readonly Appointment[]>();
  /** Day on display `yyyy-mm-dd`. */
  readonly dateKey = input.required<string>();
  readonly emptyHint = input('Cambia de fecha o registra una cita nueva.');
  /** Compact table by default: only the hours somebody works, plus the break. The page
   * that owns the screen decides with its toolbar switch, so this stays presentational. */
  readonly compact = input(true);
  readonly selected = output<Appointment>();

  protected readonly cn = cn;
  protected readonly formatTimeFromMinutes = formatTimeFromMinutes;
  private readonly clinicConfig = inject(ClinicConfigService);

  /**
   * Opening windows of the day on display, from the schedule of the loaded clinic:
   * a day without windows is closed and has nothing to draw.
   */
  private readonly windows = computed(() => shiftsForDate(this.clinicConfig.clinic(), this.dateKey()));

  /** A day without windows in the schedule does not open. */
  protected readonly closed = computed(() => this.windows().length === 0);

  /** Weekday of the day on display, as the closed-day sentence names it. */
  protected readonly closedDayName = computed(() => closedDayWord(this.dateKey()));

  /**
   * Hour axis bounds. A closed day keeps the former 08:00-18:00 span so appointments
   * booked before the rule changed stay visible instead of being clipped away.
   */
  private readonly axisStart = computed(() => this.windows()[0]?.start ?? DAY_START_FALLBACK);
  private readonly axisEnd = computed(() => this.windows().at(-1)?.end ?? DAY_END_FALLBACK);
  protected readonly axisHeight = computed(() => {
    const span = (this.axisEnd() - this.axisStart()) * PX_PER_MINUTE;
    const band = this.breakSpan();
    const skipped = band ? (band.end - band.start) * PX_PER_MINUTE - BREAK_ROW_HEIGHT : 0;
    return span - skipped;
  });
  protected readonly hours = computed(() => {
    const band = this.breakSpan();
    return Array.from(
      { length: (this.axisEnd() - this.axisStart()) / 60 + 1 },
      (_, i) => this.axisStart() + i * 60,
    ).filter((h) => !band || h <= band.start || h >= band.end);
  });
  /** Half-hour rules, never inside the divider: those minutes are not on the scale. */
  protected readonly halfHours = computed(() => {
    const band = this.breakSpan();
    return this.hours()
      .slice(0, -1)
      .filter((h) => !band || !(h + 30 > band.start && h + 30 < band.end));
  });

  /**
   * The hours the clinic closes between the two windows. The agenda draws no row for
   * them: the scale skips them, so the morning and the afternoon meet. A day with a
   * single window (Sunday) has none.
   */
  protected readonly breakSpan = computed(() => {
    const [morning, afternoon] = this.windows();
    return afternoon ? { start: morning.end, end: afternoon.start } : null;
  });

  protected readonly breakRowHeight = BREAK_ROW_HEIGHT;

  protected top(minutes: number): number {
    return positionFor(minutes, this.axisStart(), this.breakSpan());
  }

  /**
   * Where each hour label sits against its own line. The first hour has no room above it;
   * the last has none below. The hour that opens the divider hangs above the band and the
   * one that closes it hangs below, so 12:00 and 2:00 PM never collide with the row.
   */
  protected labelClass(minutes: number, first: boolean, last: boolean): string {
    const band = this.breakSpan();
    const below = first || (band !== null && minutes === band.end);
    const above = last || (band !== null && minutes === band.start);
    return cn(
      'absolute right-2 text-xs font-medium text-muted-foreground tabular-nums whitespace-nowrap',
      below ? '' : above ? '-translate-y-full' : '-translate-y-1/2',
    );
  }

  /** Narrow screens cannot fit several columns: one dentist at a time with tabs. */
  private readonly narrow = mediaQuery('(max-width: 1023px)');

  /** Dentist shown on narrow screens; falls back to the first one when the list changes. */
  protected readonly mobileDentistId = linkedSignal<readonly Dentist[], string>({
    source: this.dentists,
    computation: (dentists, previous) =>
      previous && dentists.some((d) => d.id === previous.value) ? previous.value : (dentists[0]?.id ?? ''),
  });

  protected readonly useTabs = computed(() => this.narrow() && this.dentists().length > 1);

  protected readonly visibleDentists = computed(() =>
    this.useTabs() ? this.dentists().filter((d) => d.id === this.mobileDentistId()) : this.dentists(),
  );

  /**
   * Tint of each dentist's chip, keyed by id and taken from the clinic's list order, so
   * a dentist keeps the same disc in the tabs, in the headers and after filtering.
   */
  private readonly avatarTints = computed(() => {
    const tints = new Map<string, string>();
    this.dentists().forEach((dentist, index) => {
      tints.set(dentist.id, AVATAR_TINTS[index % AVATAR_TINTS.length] ?? AVATAR_TINTS[0]);
    });
    return tints;
  });

  protected tintFor(dentistId: string): string {
    return this.avatarTints().get(dentistId) ?? AVATAR_TINTS[0];
  }

  /**
   * The frame is capped including its two 1px borders: with `border-box` the cap is the
   * content width of the tracks plus the borders, so the frame never grows past the
   * column that holds it. A `content-box` cap added the borders on top of the cap and
   * pushed the page 2px wider than the viewport on a 360px screen.
   */
  protected readonly singletonFrameMaxWidth = computed(() => {
    if (this.appointments().length === 0 || this.visibleDentists().length !== 1) return null;
    return this.compact() ? COMPACT_SINGLETON_FRAME_MAX_WIDTH : SINGLETON_FRAME_MAX_WIDTH;
  });

  protected readonly gridColumns = computed(() => {
    const count = this.visibleDentists().length;
    return count <= 1
      ? `${TIME_AXIS_REM}rem minmax(0, ${SINGLE_LANE_MAX_REM}rem)`
      : `${TIME_AXIS_REM}rem repeat(${count}, minmax(0, 1fr))`;
  });

  protected readonly compactGridColumns = computed(() => {
    const count = this.visibleDentists().length;
    return count <= 1
      ? `${COMPACT_TIME_AXIS_REM}rem minmax(0, ${SINGLE_LANE_MAX_REM}rem)`
      : `${COMPACT_TIME_AXIS_REM}rem repeat(${count}, minmax(0, 1fr))`;
  });


  protected readonly columns = computed(() => {
    const lunch = this.breakSpan();
    return this.visibleDentists().map((dentist) => ({
      dentist,
      blocks: this.appointments()
        .filter((a) => a.dentistId === dentist.id)
        .map((a) => toBlock(a, this.axisStart(), lunch)),
    }));
  });

  /**
   * The compact table: one row per hour that has at least one appointment, sorted by the
   * hour. Every dentist gets a cell in every row, empty when nothing happens there, so the
   * columns never lose their alignment.
   *
   * <p>An appointment belongs to the hour it starts in, also when it ends later. The row
   * states the range it covers (earliest start to latest end) in the left rail, and the
   * compact card keeps the patient and the procedure; the full time stays in its aria label.
   */
  protected readonly compactRows = computed<readonly AgendaRow[]>(() => {
    const byHour = new Map<number, Map<string, Block[]>>();
    for (const column of this.columns()) {
      for (const block of column.blocks) {
        const hour = Math.floor(toMinutes(block.appointment.time) / 60) * 60;
        const cells = byHour.get(hour) ?? new Map<string, Block[]>();
        cells.set(column.dentist.id, [...(cells.get(column.dentist.id) ?? []), block]);
        byHour.set(hour, cells);
      }
    }
    return [...byHour.keys()].sort((a, b) => a - b).map((minute) => {
      const cells = this.visibleDentists().map((dentist) => ({
        dentist,
        blocks: [...(byHour.get(minute)?.get(dentist.id) ?? [])].sort(
          (a, b) => toMinutes(a.appointment.time) - toMinutes(b.appointment.time),
        ),
      }));
      const blocks = cells.flatMap((cell) => cell.blocks);
      const start = Math.min(...blocks.map((block) => toMinutes(block.appointment.time)));
      const end = Math.max(...blocks.map((block) => endOf(block.appointment)));
      const startLabel = formatTimeFromMinutes(start).replace(' ', NBSP);
      const endLabel = formatTimeFromMinutes(end).replace(' ', NBSP);
      return {
        minute,
        label: formatTimeFromMinutes(minute),
        rangeLabel: `${startLabel}
- ${endLabel}`,
        cells,
      };
    });
  });
}

function toBlock(appointment: Appointment, axisStart: number, lunch: LunchSpan | null): Block {
  const start = toMinutes(appointment.time);
  const end = endOf(appointment);
  const procedureName = appointment.procedureName;
  // Labels come from the shared canon, never from the raw enum.
  const statusLabel = STATUS_STYLES[appointment.status].label;
  const height = (end - start) * PX_PER_MINUTE;
  // 15-minute appointments: a single line.
  const compact = height < 60;
  return {
    appointment,
    label: `${appointment.patientName}, ${procedureName}, ${formatTime(appointment.time)}, ${statusLabel}`,
    procedureName,
    statusLabel,
    range: `${formatTime(appointment.time)}-${formatTimeFromMinutes(end)}`,
    phone: formatPhone(appointment.patientPhone),
    top: positionFor(start, axisStart, lunch),
    height,
    compact,
    tall: height >= 100,
    className: cn(BLOCK_BASE, STATUS_STYLES[appointment.status].block),
    contentClass: cn(BLOCK_CONTENT, compact ? 'items-stretch justify-center py-0' : 'justify-start py-1.5'),
    cardClass: cn(CARD_BASE, STATUS_STYLES[appointment.status].block),
    pillClass: cn('border', STATUS_STYLES[appointment.status].pill),
  };
}
