import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { LucidePlus } from '@lucide/angular';
import { STATUS_ORDER, STATUS_STYLES } from '../../../core/data/status-styles';
import { toDateKey } from '../../../core/domain';
import { AppStore } from '../../../core/services/app-store.service';
import { BigButton } from '../../../shared/ui/big-button';
import { cn } from '../../../shared/ui/class-names';
import { SelectField, SelectOption } from '../../../shared/ui/field';
import { AppointmentDetail } from '../components/appointment-detail';
import { DateNav } from '../components/date-nav';
import { DayAgenda } from '../components/day-agenda';
import { NewAppointmentPanel } from '../components/new-appointment-panel';

/** Full day agenda for the administrative assistant (prototype `AgendaView`, container). */
@Component({
  selector: 'app-agenda-page',
  imports: [BigButton, SelectField, DateNav, DayAgenda, AppointmentDetail, NewAppointmentPanel, LucidePlus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'agenda-theme flex flex-col gap-6' },
  template: `
    <div class="page-header flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <h1 class="page-title">Agenda del día</h1>
        <p class="page-subtitle tabular-nums">{{ countText() }}</p>
      </div>
      <button type="button" appBigButton size="md" (click)="newOpen.set(true)">
        <svg lucidePlus></svg> Nueva cita manual
      </button>
    </div>

    <!-- One band of card for the day controls; the legend is its divided foot (S5). -->
    <div class="card flex flex-col gap-4">
      <div class="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <app-date-nav [date]="date()" [today]="today" (dateChange)="date.set($event)" />
        <div class="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div class="w-full sm:w-72">
            <app-select-field
              fieldId="filtro-dentista"
              label="Odontólogo"
              placeholder="Todos los odontólogos"
              [options]="dentistOptions()"
              [value]="dentistId()"
              (valueChange)="dentistId.set($event)"
            />
          </div>
          <!-- Compact by default: the hours nobody works are not rendered. -->
          <button
            type="button"
            appBigButton
            variant="outline"
            size="md"
            data-testid="alternar-vista"
            [attr.aria-pressed]="compactView()"
            (click)="compactView.set(!compactView())"
          >
            {{ compactView() ? 'Ver día completo' : 'Ocultar horas vacías' }}
          </button>
        </div>
      </div>

      <ul class="card-divider flex flex-wrap gap-x-4 gap-y-2" aria-label="Leyenda de estados">
        @for (item of legend; track item.status) {
          <li class="flex items-center gap-2 text-xs text-muted-foreground">
            <span [class]="item.swatch" aria-hidden="true"></span>
            {{ item.label }}
          </li>
        }
      </ul>
    </div>

    <app-day-agenda
      class="min-w-0"
      [dentists]="dentists()"
      [appointments]="dayAppointments()"
      [dateKey]="date()"
      [compact]="compactView()"
      (selected)="selectedId.set($event.id)"
    />

    <app-appointment-detail [appointmentId]="selectedId()" (closed)="selectedId.set(null)" />
    <app-new-appointment-panel [open]="newOpen()" [initialDate]="date()" (closed)="newOpen.set(false)" />
  `,
})
export class AgendaPage {
  private readonly store = inject(AppStore);

  protected readonly now = this.store.now();
  protected readonly today = toDateKey(this.now);
  protected readonly dentistOptions = computed<SelectOption[]>(() =>
    this.store.dentists().map((d) => ({ value: d.id, label: d.name })),
  );
  protected readonly legend = STATUS_ORDER.map((status) => ({
    status,
    label: STATUS_STYLES[status].label,
    swatch: cn('size-2.5 shrink-0 rounded-full', STATUS_STYLES[status].dot),
  }));

  protected readonly date = signal(this.today);
  protected readonly dentistId = signal('');
  /** The agenda opens compact: only the hours somebody works. */
  protected readonly compactView = signal(true);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly newOpen = signal(false);

  protected readonly dentists = computed(() => {
    const id = this.dentistId();
    const dentists = this.store.dentists();
    return id ? dentists.filter((d) => d.id === id) : dentists;
  });

  protected readonly dayAppointments = computed(() => {
    const dentistId = this.dentistId();
    return this.store
      .appointments()
      .filter((a) => a.date === this.date() && (!dentistId || a.dentistId === dentistId));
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

  protected readonly countText = computed(() => {
    const n = this.dayAppointments().length;
    if (n === 0) return 'Sin citas registradas.';
    return `${n} cita${n === 1 ? '' : 's'} registrada${n === 1 ? '' : 's'}.`;
  });
}
