import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { STATUS_STYLES } from '../../../core/data/status-styles';
import { isActiveStatus } from '../../../core/domain';
import { fromDateKey, longDayName } from '../../../core/domain';
import { formatTimeFromMinutes, toMinutes } from '../../../core/domain';
import { Appointment, AppointmentStatus, Dentist } from '../../../core/models';
import { shiftsForDate } from '../../../core/config/clinic';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { Icon } from '../../../shared/ui/icon';

/** Pixels per minute of the prototype board (index-v5 `.agenda` grid). */
const PX_PER_MINUTE = 1.15;

/** Static utility classes per status, kept literal so the design tokens are compiled. */
const STATUS_BLOCK: Record<AppointmentStatus, string> = {
  Pendiente: 'bg-agenda-pendiente-bg text-agenda-pendiente-ink border-agenda-pendiente-dot',
  Confirmada: 'bg-agenda-confirmada-bg text-agenda-confirmada-ink border-agenda-confirmada-dot',
  Reprogramada: 'bg-agenda-reprogramada-bg text-agenda-reprogramada-ink border-agenda-reprogramada-dot',
  Atendida: 'bg-agenda-atendida-bg text-agenda-atendida-ink border-agenda-atendida-dot',
  'No asistió': 'bg-agenda-no-asistio-bg text-agenda-no-asistio-ink border-agenda-no-asistio-dot',
  Cancelada: 'bg-agenda-cancelada-bg text-agenda-cancelada-ink border-agenda-cancelada-dot',
};

const DOT: Record<AppointmentStatus, string> = {
  Pendiente: 'bg-agenda-pendiente',
  Confirmada: 'bg-agenda-confirmada',
  Reprogramada: 'bg-agenda-reprogramada',
  Atendida: 'bg-agenda-atendida',
  'No asistió': 'bg-agenda-no-asistio',
  Cancelada: 'bg-agenda-cancelada',
};

interface BoardBlock {
  appointment: Appointment;
  top: number;
  height: number;
  className: string;
  dot: string;
  cancelada: boolean;
  hint: string | null;
  range: string;
  ariaLabel: string;
}

interface BoardColumn {
  dentist: Dentist;
  occupancy: number;
  count: number;
  blocks: BoardBlock[];
}

interface ClosedBand {
  top: number;
  height: number;
  label: string | null;
}

/**
 * Prototype day board (index-v5 `AgendaView` grid): one column per dentist, a sticky
 * header with the occupancy of the day, striped closed bands, the red "now" line and
 * status-tinted appointment blocks. Presentational: it only draws what the API already
 * returned and emits the clicked appointment (S4).
 */
@Component({
  selector: 'app-agenda-board',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    @if (closed()) {
      <div class="card closed flex flex-col items-center justify-center gap-2 py-24 text-center">
        <span class="flex size-11 items-center justify-center rounded-full bg-white text-ink/60">
          <app-icon name="moon" class="size-5" />
        </span>
        <p class="font-semibold">La clínica no atiende este {{ longDay() }}</p>
        <p class="text-sm text-ink/60">Elige otro día para ver la agenda.</p>
      </div>
    } @else {
      <div class="card overflow-hidden p-0">
        <div class="overflow-x-auto">
          <div class="min-w-full" [style.min-width.px]="minWidth()">
            <div class="sticky top-0 z-10 flex border-b border-ink/10 bg-white">
              <div class="w-16 shrink-0"></div>
              @for (column of columns(); track column.dentist.id) {
                <div class="min-w-0 flex-1 border-l border-ink/10 px-3 py-2.5" [attr.data-testid]="'odontologo'">
                  <div class="flex items-center gap-2">
                    <span
                      class="flex size-8 shrink-0 items-center justify-center rounded-full bg-agenda-atendida-bg text-[11px] font-semibold text-deep"
                      >{{ column.dentist.initials }}</span
                    >
                    <div class="min-w-0">
                      <p class="truncate text-sm font-semibold">{{ column.dentist.name }}</p>
                      <p class="tnum text-[11px] text-ink/60">{{ column.occupancy }}% ocupado</p>
                    </div>
                  </div>
                  <p class="mt-1 truncate text-[11px] text-ink/50">
                    {{ column.dentist.specialty }} · {{ column.count }} cita{{ column.count === 1 ? '' : 's' }}
                  </p>
                  <div
                    class="mt-1 h-1 overflow-hidden rounded-full bg-ink/10"
                    role="img"
                    [attr.aria-label]="column.occupancy + '% de ocupación'"
                  >
                    <span class="block h-full rounded-full bg-brand" [style.width.%]="column.occupancy"></span>
                  </div>
                </div>
              }
            </div>

            <div class="flex" [style.height.px]="bodyHeight()">
              <div class="relative w-16 shrink-0">
                @for (tick of ticks(); track tick.minute) {
                  <span
                    class="absolute right-2 -translate-y-1/2 text-[11px] text-ink/40 tnum"
                    [style.top.px]="tick.top"
                    >{{ tick.label }}</span
                  >
                }
              </div>
              @for (column of columns(); track column.dentist.id) {
                <div
                  class="grid-lines relative min-w-0 flex-1 border-l border-ink/10"
                  role="group"
                  [attr.aria-label]="'Citas de ' + column.dentist.name"
                  [style.--hour]="hourHeight() + 'px'"
                >
                  @for (band of closedBands(); track band.top) {
                    <div
                      class="closed absolute inset-x-0 flex items-center justify-center overflow-hidden"
                      [style.top.px]="band.top"
                      [style.height.px]="band.height"
                    >
                      @if (band.label) {
                        <span class="rounded-full bg-white/80 px-2 py-0.5 text-[10px] text-ink/40">{{ band.label }}</span>
                      }
                    </div>
                  }

                  @for (block of column.blocks; track block.appointment.id) {
                    <button
                      type="button"
                      class="absolute inset-x-1.5 overflow-hidden rounded-md border-l-[3px] px-2.5 py-1 text-left outline-none elev focus-visible:ring-2 focus-visible:ring-brand"
                      [class]="block.className"
                      [class.opacity-60]="block.cancelada"
                      [class.ring-2]="block.appointment.id === selectedId()"
                      [class.ring-brand]="block.appointment.id === selectedId()"
                      [style.top.px]="block.top"
                      [style.height.px]="block.height"
                      [attr.aria-label]="block.ariaLabel"
                      (click)="selected.emit(block.appointment)"
                    >
                      <p class="truncate text-[13px] font-semibold" [class.line-through]="block.cancelada">
                        {{ block.appointment.patientName }}
                      </p>
                      <p class="tnum truncate text-[11px] opacity-80">
                        {{ block.appointment.procedureName }} · {{ block.range }}
                      </p>
                      @if (block.hint) {
                        <p class="mt-0.5 flex items-center gap-1 text-[10px] opacity-80">
                          <app-icon name="message-circle" class="size-3" />{{ block.hint }}
                        </p>
                      }
                    </button>
                  }

                  @if (nowTop() !== null) {
                    <!-- Clipped to its column: on a phone four columns are narrower than the time badge. -->
                    <div class="pointer-events-none absolute inset-x-0 z-[5] overflow-hidden" [style.top.px]="nowTop()">
                      <div class="flex items-center gap-1">
                        <span class="shrink-0 rounded-full bg-agenda-cancelada px-1.5 py-0.5 text-[10px] font-semibold text-white">{{
                          nowLabel()
                        }}</span>
                        <span class="h-px flex-1 bg-agenda-cancelada"></span>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class AgendaBoard {
  private readonly clinic = inject(ClinicConfigService);

  readonly dentists = input.required<readonly Dentist[]>();
  readonly appointments = input.required<readonly Appointment[]>();
  readonly dateKey = input.required<string>();
  readonly today = input.required<string>();
  readonly now = input.required<Date>();
  readonly selectedId = input<string | null>(null);

  readonly selected = output<Appointment>();

  private readonly window = computed(() => {
    const shifts = shiftsForDate(this.clinic.clinic(), this.dateKey());
    if (shifts.length === 0) {
      return { closed: true, start: 0, end: 0, totalMinutes: 0, bands: [] as ClosedBand[] };
    }
    const start = Math.min(...shifts.map((shift) => shift.start));
    const end = Math.max(...shifts.map((shift) => shift.end));
    const totalMinutes = shifts.reduce((sum, shift) => sum + (shift.end - shift.start), 0);

    const bands: ClosedBand[] = [];
    const ordered = [...shifts].sort((a, b) => a.start - b.start);
    let cursor = start;
    for (const shift of ordered) {
      if (shift.start > cursor) {
        bands.push({
          top: (cursor - start) * PX_PER_MINUTE,
          height: (shift.start - cursor) * PX_PER_MINUTE,
          label: cursor === 720 ? 'Almuerzo' : 'Cerrado',
        });
      }
      cursor = Math.max(cursor, shift.end);
    }
    if (cursor < end) {
      bands.push({ top: (cursor - start) * PX_PER_MINUTE, height: (end - cursor) * PX_PER_MINUTE, label: 'Cerrado' });
    }
    return { closed: false, start, end, totalMinutes, bands };
  });

  protected readonly closed = computed(() => this.window().closed);
  protected readonly longDay = computed(() => longDayName(fromDateKey(this.dateKey())));
  protected readonly closedBands = computed(() => this.window().bands);
  protected readonly bodyHeight = computed(() => Math.max(0, this.window().end - this.window().start) * PX_PER_MINUTE);
  protected readonly hourHeight = computed(() => 60 * PX_PER_MINUTE);
  protected readonly minWidth = computed(() => 64 + this.dentists().length * 220);

  protected readonly ticks = computed(() => {
    const { start, end, closed } = this.window();
    if (closed) return [];
    const ticks: { minute: number; top: number; label: string }[] = [];
    for (let minute = start; minute <= end; minute += 60) {
      ticks.push({ minute, top: (minute - start) * PX_PER_MINUTE, label: formatTimeFromMinutes(minute) });
    }
    return ticks;
  });

  protected readonly columns = computed<BoardColumn[]>(() => {
    const { start, closed, totalMinutes } = this.window();
    if (closed) return [];
    const appointments = this.appointments();
    const active = appointments.filter((appointment) => isActiveStatus(appointment.status));

    return this.dentists().map((dentist) => {
      const mine = appointments.filter((appointment) => appointment.dentistId === dentist.id);
      const busy = active
        .filter((appointment) => appointment.dentistId === dentist.id)
        .reduce((sum, appointment) => sum + appointment.durationMinutes, 0);
      const occupancy = totalMinutes > 0 ? Math.min(100, Math.round((busy / totalMinutes) * 100)) : 0;

      const blocks = mine.map((appointment) => this.toBlock(appointment, start));
      return { dentist, occupancy, count: mine.length, blocks };
    });
  });

  protected readonly nowTop = computed<number | null>(() => {
    if (this.dateKey() !== this.today() || this.window().closed) return null;
    const now = this.now();
    const minute = now.getHours() * 60 + now.getMinutes();
    const { start, end } = this.window();
    if (minute < start || minute > end) return null;
    return (minute - start) * PX_PER_MINUTE;
  });

  protected readonly nowLabel = computed(() => formatTimeFromMinutes(this.now().getHours() * 60 + this.now().getMinutes()));

  private toBlock(appointment: Appointment, start: number): BoardBlock {
    const begin = toMinutes(appointment.time);
    const height = Math.max(22, appointment.durationMinutes * PX_PER_MINUTE);
    const cancelada = appointment.status === 'Cancelada';
    const hint =
      appointment.status === 'Confirmada'
        ? 'Confirmó por WhatsApp'
        : appointment.reminder === 'Enviado'
          ? 'Recordatorio enviado'
          : null;
    return {
      appointment,
      top: Math.max(0, (begin - start) * PX_PER_MINUTE),
      height,
      className: STATUS_BLOCK[appointment.status],
      dot: DOT[appointment.status],
      cancelada,
      hint: height > 72 ? hint : null,
      range: `${formatTimeFromMinutes(begin)} – ${formatTimeFromMinutes(begin + appointment.durationMinutes)}`,
      ariaLabel: `${appointment.patientName}, ${appointment.procedureName}, ${formatTimeFromMinutes(begin)}, ${STATUS_STYLES[appointment.status].label}`,
    };
  }
}
