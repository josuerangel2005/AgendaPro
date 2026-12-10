import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { STATUS_ORDER, STATUS_STYLES } from '../../../core/data/status-styles';
import { formatLongDate, formatTime, toDateKey, toHhmm } from '../../../core/domain';
import { shiftsForDate } from '../../../core/config/clinic';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { AppStore } from '../../../core/services/app-store.service';
import { type Appointment } from '../../../core/models';
import { formatCop } from '../../../shared/booking/slot-picker';
import { mediaQuery } from '../../../shared/browser/media-query';
import { BigButton } from '../../../shared/ui/big-button';
import { Breadcrumb } from '../../../shared/ui/breadcrumb';
import { Icon } from '../../../shared/ui/icon';
import { AgendaBoard } from '../components/agenda-board';
import { AgendaDetailPanel } from '../components/agenda-detail-panel';
import { AppointmentDetail } from '../components/appointment-detail';
import { DateNav } from '../components/date-nav';
import { NewAppointmentPanel } from '../components/new-appointment-panel';
import { OnboardingChecklist } from '../components/onboarding-checklist';

interface DayStat {
  icon: string;
  label: string;
  value: string;
  sub: string;
  tone: string;
}

interface StatusChip {
  status: (typeof STATUS_ORDER)[number];
  label: string;
  dot: string;
  count: number;
}

/**
 * Staff agenda: prototype `AgendaView` (index-v5) composed from the day board,
 * the KPI row and the desktop detail aside. The mobile layout keeps the existing
 * appointment detail modal; the manual booking panel is unchanged.
 */
@Component({
  selector: 'app-agenda-page',
  imports: [
    BigButton,
    Breadcrumb,
    DateNav,
    AgendaBoard,
    AgendaDetailPanel,
    AppointmentDetail,
    NewAppointmentPanel,
    OnboardingChecklist,
    Icon,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'agenda-theme flex flex-col gap-6' },
  template: `
    <div class="page-header flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <app-breadcrumb area="Operación" />
        <h1 class="page-title">Agenda</h1>
        <p class="page-subtitle tabular-nums">{{ subtitle() }}</p>
      </div>
      <button type="button" appBigButton size="md" class="rounded-full" (click)="newOpen.set(true)">
        <app-icon name="plus" class="size-4" /> Nueva cita
      </button>
    </div>

    <app-onboarding-checklist />

    <!-- grid-cols-1 (minmax(0, 1fr)) and min-w-0 let a long next-patient name truncate
         instead of widening the column past a phone screen. -->
    <section class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Resumen del día">
      @for (stat of stats(); track stat.label) {
        <div class="card flex min-w-0 items-start gap-3 p-4">
          <span
            class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-mist text-brand"
            aria-hidden="true"
          >
            <app-icon [name]="stat.icon" class="size-4" />
          </span>
          <div class="flex min-w-0 flex-col">
            <span class="text-xs text-ink/60">{{ stat.label }}</span>
            <span class="tnum mt-0.5 text-xl font-semibold tracking-tight break-words" [class]="stat.tone">{{ stat.value }}</span>
            <span class="min-w-0 truncate text-[11px] text-ink/50">{{ stat.sub }}</span>
          </div>
        </div>
      }
    </section>

    <div class="card flex flex-col gap-4">
      <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <app-date-nav [date]="date()" [today]="today" (dateChange)="date.set($event)" />
        <div
          class="flex max-w-full min-w-0 flex-wrap items-center gap-1 rounded-full bg-mist p-1"
          role="group"
          aria-label="Filtrar por odontólogo"
        >
          <button
            type="button"
            class="max-w-full min-w-0 rounded-full px-3 py-1.5 text-sm transition-colors break-words"
            [class]="dentistId() === '' ? 'bg-white font-medium text-ink elev' : 'text-ink/60 hover:text-ink'"
            [attr.aria-pressed]="dentistId() === ''"
            (click)="dentistId.set('')"
          >
            Todos
          </button>
          @for (dentist of workingDentists(); track dentist.id) {
            <button
              type="button"
              class="max-w-full min-w-0 rounded-full px-3 py-1.5 text-sm transition-colors break-words"
              [class]="dentistId() === dentist.id ? 'bg-white font-medium text-ink elev' : 'text-ink/60 hover:text-ink'"
              [attr.aria-pressed]="dentistId() === dentist.id"
              (click)="dentistId.set(dentist.id)"
            >
              {{ dentist.name }}
            </button>
          }
        </div>
      </div>
      <ul class="flex flex-wrap gap-2" aria-label="Resumen por estado">
        @for (chip of statusChips(); track chip.status) {
          <li
            class="flex items-center gap-2 rounded-full border border-ink/10 bg-white px-3 py-1.5 text-xs"
            [class.opacity-50]="chip.count === 0"
          >
            <span class="size-2 rounded-full" [class]="chip.dot" aria-hidden="true"></span>
            <span>{{ chip.label }}</span>
            <span class="tnum font-semibold">{{ chip.count }}</span>
          </li>
        }
      </ul>
    </div>

    <div class="flex flex-col gap-4 lg:flex-row lg:items-start">
      <app-agenda-board
        class="flex-1"
        [dentists]="boardDentists()"
        [appointments]="dayAppointments()"
        [dateKey]="date()"
        [today]="today"
        [now]="now"
        [selectedId]="selectedId()"
        (selected)="onSelect($event)"
      />
      @if (isDesktop()) {
        <app-agenda-detail-panel
          [selected]="selected()"
          [upcoming]="upcoming()"
          (reschedule)="modalId.set($event.id)"
          (select)="onSelect($event)"
          (close)="selectedId.set(null)"
        />
      }
    </div>

    <app-appointment-detail [appointmentId]="modalId()" (closed)="modalId.set(null)" />
    <app-new-appointment-panel [open]="newOpen()" [initialDate]="date()" (closed)="newOpen.set(false)" />
  `,
})
export class AgendaPage {
  private readonly store = inject(AppStore);
  private readonly clinic = inject(ClinicConfigService);

  protected readonly now = this.store.now();
  protected readonly today = toDateKey(this.now);
  protected readonly isDesktop = mediaQuery('(min-width: 1024px)');

  protected readonly date = signal(this.today);
  protected readonly dentistId = signal('');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly modalId = signal<string | null>(null);
  protected readonly newOpen = signal(false);

  protected readonly shifts = computed(() => shiftsForDate(this.clinic.clinic(), this.date()));
  protected readonly workingDentists = computed(() => {
    const working = this.shifts().length > 0;
    return working ? this.store.dentists() : [];
  });

  protected readonly boardDentists = computed(() => {
    const id = this.dentistId();
    const dentists = this.store.dentists();
    return id ? dentists.filter((dentist) => dentist.id === id) : dentists;
  });

  protected readonly dayAppointments = computed(() => {
    const dentistId = this.dentistId();
    return this.store.appointments().filter(
      (appointment) => appointment.date === this.date() && (!dentistId || appointment.dentistId === dentistId),
    );
  });

  protected readonly activeCount = computed(
    () => this.dayAppointments().filter((appointment) => appointment.status !== 'Cancelada').length,
  );

  protected readonly subtitle = computed(() => {
    const count = this.activeCount();
    const label = formatLongDate(this.date());
    const capitalized = label.charAt(0).toUpperCase() + label.slice(1);
    return `${count} ${count === 1 ? 'cita activa' : 'citas activas'} · ${capitalized}`;
  });

  protected readonly statusChips = computed<StatusChip[]>(() => {
    const appointments = this.dayAppointments();
    return STATUS_ORDER.map((status) => ({
      status,
      label: STATUS_STYLES[status].label,
      dot: STATUS_STYLES[status].dot,
      count: appointments.filter((appointment) => appointment.status === status).length,
    }));
  });

  protected readonly stats = computed<DayStat[]>(() => {
    const appointments = this.dayAppointments();
    const active = appointments.filter((appointment) => appointment.status !== 'Cancelada');
    const confirmed = active.filter((appointment) => appointment.status === 'Confirmada').length;
    const confirmedPct = active.length ? Math.round((confirmed / active.length) * 100) : 0;
    const estimated = active.reduce(
      (sum, appointment) => sum + (this.store.procedureById(appointment.procedureId)?.priceCop ?? 0),
      0,
    );
    const upcoming = this.nextAppointment(active);
    return [
      {
        icon: 'calendar-check',
        label: 'Citas activas',
        value: String(active.length),
        sub: `${appointments.length} agendadas en total`,
        tone: 'text-ink',
      },
      {
        icon: 'badge-check',
        label: 'Confirmadas',
        value: `${confirmedPct}%`,
        sub: `${confirmed} de ${active.length} citas`,
        tone: 'text-agenda-confirmada-ink',
      },
      {
        icon: 'wallet',
        label: 'Ingreso estimado',
        value: formatCop(estimated),
        sub: 'Según tarifas vigentes',
        tone: 'text-ink',
      },
      {
        icon: 'alarm-clock',
        label: 'Próxima cita',
        value: upcoming ? formatTime(upcoming.time) : '—',
        sub: upcoming ? `${upcoming.patientName} · ${upcoming.procedureName}` : 'Sin citas por atender',
        tone: 'text-brand',
      },
    ];
  });

  protected readonly selected = computed<Appointment | null>(() => {
    const id = this.selectedId();
    return id ? (this.store.appointments().find((appointment) => appointment.id === id) ?? null) : null;
  });

  protected readonly upcoming = computed<Appointment[]>(() => {
    const open: Appointment['status'][] = ['Pendiente', 'Confirmada', 'Reprogramada'];
    return this.dayAppointments()
      .filter((appointment) => open.includes(appointment.status))
      .sort((a, b) => a.time.localeCompare(b.time));
  });

  private readonly agendaSeq = { value: 0 };

  constructor() {
    effect(() => {
      const date = this.date();
      const dentistId = this.dentistId();
      const seq = ++this.agendaSeq.value;
      void this.store
        .ensureCatalogs()
        .then(() => (seq === this.agendaSeq.value ? this.store.loadAgenda(date, dentistId || undefined) : undefined))
        .catch(() => undefined);
    });
  }

  protected onSelect(appointment: Appointment): void {
    if (this.isDesktop()) {
      this.selectedId.set(appointment.id);
    } else {
      this.modalId.set(appointment.id);
    }
  }

  private nextAppointment(active: readonly Appointment[]): Appointment | undefined {
    const nowTime = toHhmm(this.now.getHours() * 60 + this.now.getMinutes());
    return active
      .filter((appointment) => appointment.status !== 'Atendida' && appointment.status !== 'No asistió')
      .filter(
        (appointment) =>
          appointment.date > this.today || (appointment.date === this.today && appointment.time >= nowTime),
      )
      .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))[0];
  }
}
