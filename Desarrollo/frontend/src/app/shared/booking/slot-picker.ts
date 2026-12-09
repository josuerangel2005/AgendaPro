import { ChangeDetectionStrategy, Component, computed, effect, inject, input, OnInit, output, signal } from '@angular/core';
import { LucideBadgeCheck, LucideCheck, LucideChevronLeft, LucideChevronRight, LucideClock, LucideSparkles, LucideStethoscope } from '@lucide/angular';
import { ClinicConfigService } from '../../core/clinic/clinic-config.service';
import {
  addDays,
  formatLongDate,
  formatTime,
  fromDateKey,
  isMorning,
  isPastDate,
  isWorkingDay,
  longDayName,
  mondayOf,
  monthName,
  overlapsRange,
  shortDayName,
  SLOT_INTERVAL_MINUTES,
  toDateKey,
  toMinutes,
  workWeek,
} from '../../core/domain';
import { Dentist, Procedure } from '../../core/models';
import { AppStore } from '../../core/services/app-store.service';
import { cn } from '../ui/class-names';
import { SelectField, SelectOption } from '../ui/field';

export interface SlotSelection {
  dentistId: string;
  procedureId: string;
  date: string;
  time: string;
}

/**
 * Weekday the closed-day copy names: «sábados», «domingos», «lunes». Plural, because the
 * clinic closes on that weekday every week, not only on the day on screen. The staff
 * agenda prints the same sentence, so the rule lives here once.
 */
export function closedDayWord(dateKey: string): string {
  const name = longDayName(fromDateKey(dateKey));
  return name.endsWith('s') ? name : `${name}s`;
}

const CARD_FOCUS =
  'transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card';
/**
 * Every option the visitor can pick carries the `border-input` boundary at full
 * strength (the only one that reaches 3:1) and swaps it for `--primary` when it is
 * the chosen one; `border-border` is reserved for separators (deviation L4).
 */
const OPTION_IDLE = 'border-input hover:border-primary/40';
const OPTION_ACTIVE = 'border-primary bg-accent/60';
const NAV_BUTTON =
  'flex size-12 items-center justify-center rounded-md border border-input bg-card outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card';
/** Quieter arrows for the landing showcase, where only the month moves. */
const SHOWCASE_NAV =
  'flex size-8 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring';
const EMPTY_HINT = 'text-sm leading-relaxed text-muted-foreground text-pretty';
/**
 * The procedure decides which dentists can take the appointment, so the dentist section has
 * nothing to offer until one is chosen.
 */
const CHOOSE_PROCEDURE_HINT = 'Elige primero el procedimiento para ver los odontólogos que lo realizan.';
/** The catalog entry exists but none of its assigned dentists is still active. */
const NO_CAPABLE_DENTIST_HINT = 'Ningún odontólogo activo realiza este procedimiento. Elige otro procedimiento.';

/**
 * Dentist, procedure, day and hour picker. Catalogs arrive as inputs; free slots come
 * from the API whenever the selection changes. Every change is emitted through `valueChange`.
 */
@Component({
  selector: 'app-slot-picker',
  imports: [SelectField, LucideBadgeCheck, LucideCheck, LucideClock, LucideChevronLeft, LucideChevronRight, LucideSparkles, LucideStethoscope],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    <!-- Procedure -->
    <section class="flex flex-col gap-3" aria-labelledby="sp-proc">
      <h2
        id="sp-proc"
        [class]="showcase() ? 'flex items-center gap-2 text-base font-semibold' : 'card-title'"
      >
        @if (showcase()) {
          <span
            class="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
            aria-hidden="true"
            >1<span class="sr-only">.</span></span
          >
          ¿Qué procedimiento necesitas?
        } @else {
          {{ fixedProcedure() || compact() ? 'Procedimiento' : '1. ¿Qué procedimiento necesitas?' }}
        }
      </h2>
      @if (fixedProcedure() && procedure(); as p) {
        <div class="flex items-center justify-between rounded-md border border-border bg-muted px-4 py-3">
          <span class="text-sm font-medium">{{ p.name }}</span>
          <span class="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
            <svg lucideClock class="size-4" aria-hidden="true"></svg> {{ p.durationMinutes }} min
            <span aria-hidden="true">·</span> {{ formatPrice(p.priceCop) }}
          </span>
        </div>
      } @else if (showcase()) {
        <div
          role="radiogroup"
          aria-label="Procedimiento"
          class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"
          (keydown)="onGroupKeydown($event)"
        >
          @for (p of procedures(); track p.id; let i = $index) {
            @let active = value().procedureId === p.id;
            <button
              type="button"
              role="radio"
              [attr.aria-checked]="active"
              [tabindex]="radioTabindex(value().procedureId, p.id, procedures()[0].id)"
              (click)="patch({ procedureId: p.id })"
              [class]="
                cn(
                  'relative flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border bg-card px-2 py-3 text-center ' + cardFocus,
                  active ? optionActive : optionIdle
                )
              "
            >
              @if (active) {
                <span
                  class="absolute top-2 right-2 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground"
                  aria-hidden="true"
                >
                  <svg lucideCheck class="size-3"></svg>
                </span>
              }
              <span
                class="flex size-8 items-center justify-center rounded-md bg-primary/10 text-primary"
                aria-hidden="true"
              >
                @switch (i % 4) {
                  @case (0) {
                    <svg lucideSparkles class="size-4"></svg>
                  }
                  @case (1) {
                    <svg lucideStethoscope class="size-4"></svg>
                  }
                  @case (2) {
                    <svg lucideBadgeCheck class="size-4"></svg>
                  }
                  @default {
                    <svg lucideClock class="size-4"></svg>
                  }
                }
              </span>
              <span class="text-xs font-medium leading-tight">{{ p.name }}</span>
              <!-- The size stays available to assistive tech, not as noise on the tile. -->
              <span class="sr-only">
                {{ p.durationMinutes }} min <span aria-hidden="true">·</span> {{ formatPrice(p.priceCop) }}
              </span>
            </button>
          }
        </div>
      } @else {
        <app-select-field
          fieldId="sp-proc-select"
          label="Procedimiento"
          [labelHidden]="true"
          inputClass="h-11"
          placeholder="Selecciona el procedimiento"
          [options]="procedureOptions()"
          [value]="value().procedureId"
          (valueChange)="patch({ procedureId: $event })"
        />
      }
    </section>

    <!-- Dentist -->
    <section class="flex flex-col gap-3" aria-labelledby="sp-dentista">
      <h2
        id="sp-dentista"
        [class]="showcase() ? 'flex items-center gap-2 text-base font-semibold' : 'card-title'"
      >
        @if (showcase()) {
          <span
            class="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
            aria-hidden="true"
            >2<span class="sr-only">.</span></span
          >
          ¿Con quién deseas tu cita?
        } @else {
          {{ fixedDentist() || compact() ? 'Odontólogo' : '2. ¿Con quién deseas tu cita?' }}
        }
      </h2>
      @if (fixedDentist() && dentist(); as d) {
        <div class="flex items-center gap-3 rounded-md border border-border bg-muted px-4 py-3">
          <span
            class="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
            aria-hidden="true"
          >
            {{ d.initials }}
          </span>
          <span class="flex min-w-0 flex-col">
            <span class="text-sm font-medium leading-tight">{{ d.name }}</span>
            <span class="text-xs text-muted-foreground">{{ d.specialty }}</span>
          </span>
        </div>
      } @else if (dentistHint(); as hint) {
        <p [class]="emptyHint">{{ hint }}</p>
      } @else if (compact() || showcase()) {
        <app-select-field
          fieldId="sp-dentista-select"
          label="Odontólogo"
          [labelHidden]="true"
          inputClass="h-11"
          placeholder="Selecciona un profesional"
          [options]="dentistOptions()"
          [value]="value().dentistId"
          (valueChange)="patch({ dentistId: $event })"
        />
      } @else {
        <div
          role="radiogroup"
          aria-label="Odontólogo"
          class="grid gap-3 sm:grid-cols-3"
          (keydown)="onGroupKeydown($event)"
        >
          @for (d of capableDentists(); track d.id) {
            @let active = value().dentistId === d.id;
            <button
              type="button"
              role="radio"
              [attr.aria-checked]="active"
              [tabindex]="radioTabindex(value().dentistId, d.id, capableDentists()[0].id)"
              [class.col-span-full]="capableDentists().length === 1"
              (click)="patch({ dentistId: d.id })"
              [class]="
                cn(
                  'relative flex min-h-14 items-center gap-3 rounded-md border bg-card p-4 text-left ' + cardFocus,
                  active ? optionActive : optionIdle
                )
              "
            >
              @if (d.photoUrl) {
                <img [src]="d.photoUrl" alt="" class="size-11 shrink-0 rounded-full object-cover" />
              } @else {
                <span
                  [class]="
                    cn(
                      'flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                      active ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'
                    )
                  "
                  aria-hidden="true"
                >
                  {{ d.initials }}
                </span>
              }
              <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                <span class="text-sm font-medium leading-tight">{{ d.name }}</span>
                <span class="text-xs text-muted-foreground">{{ d.specialty }}</span>
                @if (d.academicTitles?.length) {
                  <span class="text-xs font-medium text-foreground/80">
                    {{ d.academicTitles?.join(' · ') }}
                  </span>
                }
                @if (d.description && d.description !== d.specialty) {
                  <span class="text-xs text-pretty text-muted-foreground">{{ d.description }}</span>
                }
              </span>
              <!--
                The check is painted over the card's right edge, outside the row layout: it
                takes no width from the name, so choosing a dentist never re-wraps the text or
                makes the card taller. Every card keeps it and only reveals it when chosen.
              -->
              <svg
                lucideCheck
                [class]="
                  cn(
                    'absolute top-1/2 right-3 size-5 -translate-y-1/2',
                    active ? 'text-primary' : 'invisible'
                  )
                "
                aria-hidden="true"
              ></svg>
            </button>
          }
        </div>
      }
    </section>

    <!-- Day -->
    <section class="flex flex-col gap-3" aria-labelledby="sp-fecha">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="sp-fecha"
          [class]="showcase() ? 'flex items-center gap-2 text-base font-semibold' : 'card-title'"
        >
          @if (showcase()) {
            <span
              class="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
              aria-hidden="true"
              >3<span class="sr-only">.</span></span
            >
            Elige el día
          } @else {
            {{ fixedProcedure() || compact() ? 'Día' : '3. Elige el día' }}
          }
        </h2>
        <div class="flex w-full items-center gap-2 sm:w-auto">
          <button
            type="button"
            (click)="shiftWeek(-7)"
            [disabled]="isCurrentWeek()"
            aria-label="Semana anterior"
            [class]="cn(showcase() ? showcaseNav : navButton, 'disabled:opacity-40')"
          >
            <svg lucideChevronLeft class="size-6"></svg>
          </button>
          <span class="min-w-0 flex-1 text-center text-sm font-medium tabular-nums text-muted-foreground sm:min-w-44 sm:flex-none">
            @if (showcase()) {
              <span class="capitalize">{{ monthLabel() }}</span>
              <span class="sr-only">{{ weekRange() }}</span>
            } @else {
              {{ weekRange() }}
            }
          </span>
          <button
            type="button"
            (click)="shiftWeek(7)"
            aria-label="Semana siguiente"
            [class]="showcase() ? showcaseNav : navButton"
          >
            <svg lucideChevronRight class="size-6"></svg>
          </button>
        </div>
      </div>
      <div
        role="radiogroup"
        aria-label="Día"
        [class]="cn('grid gap-2', showcase() ? 'grid-cols-7' : 'grid-cols-4 sm:grid-cols-7')"
        (keydown)="onGroupKeydown($event)"
      >
        @for (day of days(); track day.key) {
          @let active = value().date === day.key;
          <button
            type="button"
            role="radio"
            [attr.aria-checked]="active"
            [attr.aria-label]="day.label"
            [tabindex]="!day.past && !day.closed && day.key === dayTabStop() ? 0 : -1"
            [disabled]="day.past || day.closed"
            (click)="patch({ date: day.key })"
            [class]="
              cn(
                'flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-lg border bg-card ' +
                  cardFocus +
                  ' disabled:cursor-not-allowed disabled:border-border disabled:bg-background disabled:text-muted-foreground',
                active ? 'border-primary bg-primary text-primary-foreground' : optionIdle
              )
            "
          >
            <span
              [class]="cn('text-xs font-medium capitalize', active ? 'text-primary-foreground/80' : 'text-muted-foreground')"
            >
              {{ day.shortName }}
            </span>
            <span class="text-lg font-semibold leading-none tabular-nums">{{ day.dayOfMonth }}</span>
            @if (day.closed) {
              <span class="text-[10px] font-semibold text-muted-foreground">Cerrado</span>
            } @else if (day.past) {
              <span class="text-[10px] font-semibold text-muted-foreground">Pasado</span>
            } @else if (day.today) {
              <span [class]="cn('text-[10px] font-semibold', active ? 'text-primary-foreground/80' : 'text-primary')">Hoy</span>
            }
          </button>
        }
      </div>
    </section>

    <!-- Hours -->
    <section class="flex flex-col gap-3" aria-labelledby="sp-hora">
      <h2
        id="sp-hora"
        [class]="showcase() ? 'flex items-center gap-2 text-base font-semibold' : 'card-title'"
      >
        @if (showcase()) {
          <span
            class="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
            aria-hidden="true"
            >4<span class="sr-only">.</span></span
          >
          Elige la hora
        } @else {
          {{ fixedProcedure() || compact() ? 'Hora disponible' : '4. Elige la hora' }}
        }
      </h2>
      @if (!value().dentistId || !value().procedureId || !value().date) {
        <p [class]="emptyHint">
          Selecciona el procedimiento, el odontólogo y el día para ver los horarios disponibles.
        </p>
      } @else if (closedDay()) {
        <p [class]="emptyHint">La clínica no abre los {{ closedDayName() }}. Elige otro día.</p>
      } @else if (loadingSlots()) {
        <p role="status" [class]="emptyHint">Buscando horarios disponibles…</p>
      } @else if (slotsError()) {
        <p role="alert" [class]="emptyHint">No pudimos cargar los horarios. Intenta de nuevo.</p>
      } @else if (slots().length === 0) {
        <p [class]="emptyHint">No hay horarios disponibles este día. Prueba con otro día.</p>
      } @else {
        <p class="sr-only" role="status">{{ slotsAnnouncement() }}</p>
        <div class="flex flex-col gap-4">
          @for (group of slotGroups(); track group.title) {
            <div class="flex flex-col gap-2">
              <p [class]="showcase() ? 'sr-only' : 'text-sm font-medium text-muted-foreground'">{{ group.title }}</p>
              <div
                role="radiogroup"
                [attr.aria-label]="'Horarios de la ' + group.title.toLowerCase()"
                [class]="
                  cn(
                    'grid gap-2',
                    showcase() ? 'grid-cols-3 sm:grid-cols-4 lg:grid-cols-5' : 'grid-cols-3 sm:grid-cols-4'
                  )
                "
                (keydown)="onGroupKeydown($event)"
              >
                @for (slot of group.slots; track slot) {
                  @let active = value().time === slot;
                  <button
                    type="button"
                    role="radio"
                    [attr.aria-checked]="active"
                    [tabindex]="slot === timeTabStop(group.slots) ? 0 : -1"
                    (click)="selectTime(slot)"
                    [class]="
                      cn(
                        'min-h-11 rounded-md border bg-card px-2 text-sm font-medium tabular-nums ' + cardFocus,
                        active ? 'border-primary bg-primary text-primary-foreground' : optionIdle
                      )
                    "
                  >
                    {{ formatTime(slot) }}
                  </button>
                }
              </div>
            </div>
          }
          @if (procedure(); as p) {
            <p [class]="showcase() ? 'sr-only' : 'text-xs text-muted-foreground'">
              Solo se muestran horarios donde caben los {{ p.durationMinutes }} minutos del procedimiento dentro de la
              jornada. Las horas van en saltos de {{ p.durationMinutes }} minutos, según la duración del procedimiento.
            </p>
          }
        </div>
      }
    </section>
  `,
})
export class SlotPicker implements OnInit {
  readonly value = input.required<SlotSelection>();
  readonly dentists = input.required<readonly Dentist[]>();
  readonly procedures = input.required<readonly Procedure[]>();
  /** Current instant (today and past days). */
  readonly now = input.required<Date>();
  /** Dentist cannot be changed (rescheduling). */
  readonly fixedDentist = input(false);
  /** Procedure cannot be changed (rescheduling). */
  readonly fixedProcedure = input(false);
  /** Compact selects instead of cards (staff panel). */
  readonly compact = input(false);
  /** Landing page: procedure as illustrated cards and a visible progress stepper. */
  readonly showcase = input(false);
  /** Staff screens read the authenticated availability, not the throttled public one. */
  readonly staff = input(false);
  readonly valueChange = output<SlotSelection>();

  protected readonly cn = cn;
  protected readonly cardFocus = CARD_FOCUS;
  protected readonly navButton = NAV_BUTTON;
  protected readonly showcaseNav = SHOWCASE_NAV;
  protected readonly optionIdle = OPTION_IDLE;
  protected readonly optionActive = OPTION_ACTIVE;
  protected readonly emptyHint = EMPTY_HINT;
  protected readonly formatTime = formatTime;
  /** A price of zero means the clinic quotes it: printing «$ 0» reads like a free service. */
  protected formatPrice(value: number): string {
    return value > 0 ? formatCop(value) : 'Consultar';
  }
  private readonly store = inject(AppStore);
  private readonly clinicConfig = inject(ClinicConfigService);
  protected readonly dentistOptions = computed<SelectOption[]>(() =>
    this.capableDentists().map((d) => ({ value: d.id, label: `${d.name} · ${d.specialty}` })),
  );
  protected readonly procedureOptions = computed<SelectOption[]>(() =>
    this.procedures().map((p) => ({
      value: p.id,
      label: `${p.name} · ${p.durationMinutes} min · ${this.formatPrice(p.priceCop)}`,
    })),
  );
  protected readonly loadingSlots = signal(false);
  protected readonly slotsError = signal(false);
  private readonly slotsState = signal<string[]>([]);
  private lastKey = '';
  private requestSeq = 0;

  /** Monday of the week on display; set from the initial value (or today) on init. */
  private readonly weekStart = signal<Date | null>(null);

  protected readonly dentist = computed(() =>
    this.capableDentists().find((d) => d.id === this.value().dentistId),
  );
  protected readonly procedure = computed(() =>
    this.procedures().find((p) => p.id === this.value().procedureId),
  );

  /**
   * Dentists who perform the chosen procedure. A catalog entry without an explicit
   * assignment keeps every dentist available, so legacy entries stay bookable.
   */
  protected readonly capableDentists = computed<readonly Dentist[]>(() => {
    const dentistIds = this.procedure()?.dentistIds ?? [];
    const dentists = this.dentists();
    return dentistIds.length === 0
      ? dentists
      : dentists.filter((d) => dentistIds.includes(d.id));
  });

  /** What replaces the dentist list when there is none to offer: why, not an empty grid. */
  protected readonly dentistHint = computed<string | null>(() => {
    if (this.fixedDentist()) return null;
    if (!this.fixedProcedure() && !this.value().procedureId) return CHOOSE_PROCEDURE_HINT;
    return this.capableDentists().length === 0 ? NO_CAPABLE_DENTIST_HINT : null;
  });

  private readonly week = computed(() => workWeek(this.weekStart() ?? mondayOf(this.now())));

  protected readonly days = computed(() => {
    const now = this.now();
    const today = toDateKey(now);
    return this.week().map((d) => {
      const key = toDateKey(d);
      const closed = !this.isOpen(key);
      const past = isPastDate(key, now);
      /** Every day carries its full date and state as its accessible name. */
      const label = closed
        ? `${formatLongDate(key)}: la clínica no abre`
        : past
          ? `${formatLongDate(key)}: día pasado`
          : key === today
            ? `${formatLongDate(key)}, hoy`
            : formatLongDate(key);
      return {
        key,
        shortName: shortDayName(d),
        dayOfMonth: d.getDate(),
        past,
        today: key === today,
        closed,
        label,
      };
    });
  });

  /** The chosen day is closed: no hours are offered, not even from the API. */
  protected readonly closedDay = computed(() => {
    const date = this.value().date;
    return !!date && !this.isOpen(date);
  });

  /** Weekday of the chosen day, as the closed-day sentence names it. */
  protected readonly closedDayName = computed(() => {
    const date = this.value().date;
    return date ? closedDayWord(date) : '';
  });

  protected readonly isCurrentWeek = computed(
    () => toDateKey(this.week()[0]) === toDateKey(mondayOf(this.now())),
  );

  protected readonly weekRange = computed(() => {
    const week = this.week();
    const first = week[0];
    const last = week[week.length - 1];
    return `${first.getDate()} - ${last.getDate()} de ${monthName(last)} de ${last.getFullYear()}`;
  });

  /** Month the shown week belongs to; the landing showcase labels the arrows with it. */
  protected readonly monthLabel = computed(() => {
    const week = this.week();
    const last = week[week.length - 1];
    return `${monthName(last)} ${last.getFullYear()}`;
  });

  protected readonly slots = this.slotsState.asReadonly();

  /** Window of the chosen hour on the day on screen, in minutes; null while none is chosen. */
  private readonly chosenWindow = computed(() => {
    const time = this.value().time;
    if (!time) return null;
    const duration = this.procedure()?.durationMinutes ?? SLOT_INTERVAL_MINUTES;
    const start = toMinutes(time);
    return { start, end: start + duration };
  });

  /**
   * Whether the visitor can keep a start: the chosen hour stays on screen, every other start
   * whose procedure would run into it goes. A 60-minute procedure chosen at 08:00 therefore
   * stops offering 08:30, which the visitor could never hold (A15). The predicate is the one
   * the availability domain already uses.
   */
  private isStillOffered(slot: string): boolean {
    const chosen = this.chosenWindow();
    if (!chosen || slot === this.value().time) return true;
    const start = toMinutes(slot);
    return !overlapsRange(start, start + (chosen.end - chosen.start), chosen.start, chosen.end);
  }

  protected readonly slotsAnnouncement = computed(() => {
    const count = this.slots().length;
    const date = this.value().date;
    if (!count || !date) return '';
    const noun = count === 1 ? 'horario disponible' : 'horarios disponibles';
    return `${count} ${noun} el ${formatLongDate(date)}.`;
  });

  protected readonly slotGroups = computed(() => {
    const slots = this.slots().filter((slot) => this.isStillOffered(slot));
    return [
      { title: 'Mañana', slots: slots.filter(isMorning) },
      { title: 'Tarde', slots: slots.filter((s) => !isMorning(s)) },
    ].filter((g) => g.slots.length > 0);
  });

  constructor() {
    effect(() => {
      const { dentistId, procedureId, date } = this.value();
      const key = dentistId && procedureId && date ? `${dentistId}|${procedureId}|${date}` : '';
      if (!key) {
        this.lastKey = '';
        this.slotsState.set([]);
        this.loadingSlots.set(false);
        this.slotsError.set(false);
        return;
      }
      if (key === this.lastKey) return;
      this.lastKey = key;
      // A closed day has no windows: asking the API would invent hours the clinic never opens.
      if (!this.isOpen(date)) {
        this.slotsState.set([]);
        this.loadingSlots.set(false);
        this.slotsError.set(false);
        return;
      }
      const seq = ++this.requestSeq;
      this.loadingSlots.set(true);
      this.slotsError.set(false);
      this.slotsState.set([]);
      this.store
        .availability(dentistId, procedureId, date, this.staff())
        .then((slots) => {
          if (seq !== this.requestSeq) return;
          this.slotsState.set(slots);
          this.loadingSlots.set(false);
        })
        .catch(() => {
          if (seq !== this.requestSeq) return;
          this.slotsState.set([]);
          this.loadingSlots.set(false);
          this.slotsError.set(true);
        });
    });

    // Choosing a procedure that the selected dentist does not perform clears the dentist.
    effect(() => {
      if (this.fixedDentist()) return;
      const selected = this.value().dentistId;
      if (!selected) return;
      if (this.capableDentists().some((d) => d.id === selected)) return;
      this.valueChange.emit({ ...this.value(), dentistId: '', time: '' });
    });
  }

  ngOnInit(): void {
    const date = this.value().date;
    this.weekStart.set(mondayOf(date ? fromDateKey(date) : this.now()));
  }

  /** A day opens when the loaded schedule gives it windows; availability is the API's. */
  private isOpen(dateKey: string): boolean {
    return isWorkingDay(this.clinicConfig.clinic(), dateKey);
  }

  protected shiftWeek(days: number): void {
    this.weekStart.update((start) => addDays(start ?? mondayOf(this.now()), days));
  }

  /** Changing dentist, procedure or day clears the chosen hour. */
  protected patch(change: Partial<Omit<SlotSelection, 'time'>>): void {
    this.valueChange.emit({ ...this.value(), time: '', ...change });
  }

  protected selectTime(time: string): void {
    this.valueChange.emit({ ...this.value(), time });
  }

  /** A selection on another week must not remove the displayed week's tab stop. */
  protected readonly dayTabStop = computed(() => {
    const enabled = this.days().filter((day) => !day.past && !day.closed);
    return enabled.find((day) => day.key === this.value().date)?.key ?? enabled[0]?.key;
  });

  /** Morning and afternoon are separate keyboard groups, but share one selection. */
  protected timeTabStop(slots: readonly string[]): string | undefined {
    const selected = this.value().time;
    return slots.includes(selected) ? selected : slots[0];
  }

  /**
   * Roving tabindex for radiogroups: the checked option — or the first
   * enabled one when nothing is checked — is the single tab stop.
   */
  protected radioTabindex(activeId: string, id: string, firstEnabledId: string): number {
    if (id === activeId) return 0;
    if (activeId) return -1;
    return id === firstEnabledId ? 0 : -1;
  }

  /** Arrow-key navigation with automatic selection (WAI-APG radio group pattern). */
  protected onGroupKeydown(event: KeyboardEvent): void {
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const group = event.currentTarget as HTMLElement | null;
    const buttons = group ? Array.from(group.querySelectorAll<HTMLButtonElement>('button:not([disabled])')) : [];
    if (buttons.length === 0) return;
    event.preventDefault();
    let index = buttons.findIndex((b) => b === document.activeElement);
    if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = buttons.length - 1;
    else if (index === -1) index = 0;
    else {
      const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
      index = (index + delta + buttons.length) % buttons.length;
    }
    buttons[index].focus();
    buttons[index].click();
  }
}

const COP_FORMAT = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

/** Formats the procedure price in Colombian pesos without decimals. */
export function formatCop(value: number): string {
  return COP_FORMAT.format(value);
}
