import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { STATUS_STYLES } from '../../../core/data/status-styles';
import { formatDate, formatTime, toHhmm, toMinutes } from '../../../core/domain';
import { Appointment, AppointmentStatus } from '../../../core/models';
import { AppStore } from '../../../core/services/app-store.service';
import { formatCop } from '../../../shared/booking/slot-picker';
import { Icon } from '../../../shared/ui/icon';

interface PanelAction {
  label: string;
  status: AppointmentStatus | 'reprogramar';
  primary: boolean;
  danger?: boolean;
}

const ACTIONS: Record<AppointmentStatus, PanelAction[]> = {
  Pendiente: [
    { label: 'Confirmar', status: 'Confirmada', primary: true },
    { label: 'Reprogramar', status: 'reprogramar', primary: false },
    { label: 'Cancelar', status: 'Cancelada', primary: false, danger: true },
  ],
  Confirmada: [
    { label: 'Marcar atendida', status: 'Atendida', primary: true },
    { label: 'No asistió', status: 'No asistió', primary: false },
    { label: 'Reprogramar', status: 'reprogramar', primary: false },
    { label: 'Cancelar', status: 'Cancelada', primary: false, danger: true },
  ],
  Reprogramada: [
    { label: 'Confirmar', status: 'Confirmada', primary: true },
    { label: 'Cancelar', status: 'Cancelada', primary: false, danger: true },
  ],
  Atendida: [],
  'No asistió': [{ label: 'Reprogramar', status: 'reprogramar', primary: true }],
  Cancelada: [{ label: 'Restaurar', status: 'Pendiente', primary: true }],
};

const STATUS_MESSAGE: Partial<Record<AppointmentStatus, string>> = {
  Confirmada: 'Asistencia confirmada.',
  Atendida: 'La cita se marcó como atendida.',
  'No asistió': 'La cita se marcó como inasistencia.',
  Cancelada: 'La cita fue cancelada y el horario quedó liberado.',
  Pendiente: 'La cita volvió a quedar pendiente.',
};

/**
 * Desktop side panel for the prototype agenda: an empty state with the "Por atender"
 * list, or the selected appointment with its data, state actions and WhatsApp link.
 * Reuses the agenda status tokens; omits the tracking timeline, the "Nuevo" badge and
 * the internal note because the API does not expose them (S4).
 */
@Component({
  selector: 'app-agenda-detail-panel',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block w-full shrink-0 lg:sticky lg:top-24 lg:w-80' },
  template: `
    <section class="card flex flex-col gap-4 p-5" aria-label="Detalle de la cita">
      @if (selected(); as cita) {
        <header class="flex items-start gap-3">
          <span
            class="flex size-11 shrink-0 items-center justify-center rounded-full bg-mist text-sm font-semibold text-deep"
            >{{ initials(cita.patientName) }}</span
          >
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold">{{ cita.patientName }}</p>
            <p class="tnum text-xs text-ink/60">{{ cita.patientPhone }}</p>
          </div>
          <button
            type="button"
            class="flex size-7 items-center justify-center rounded-full text-ink/50 hover:bg-mist"
            aria-label="Cerrar detalle"
            (click)="close.emit()"
          >
            <app-icon name="x" class="size-4" />
          </button>
        </header>

        <span
          class="inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
          [class]="statusPill()"
        >
          <span class="size-1.5 rounded-full" [class]="statusDot()"></span>
          {{ statusLabel() }}
        </span>

        @if (message(); as text) {
          <p class="text-sm text-success" role="status">{{ text }}</p>
        }

        <dl class="grid grid-cols-2 gap-3 rounded-xl bg-mist p-4 text-sm">
          <div>
            <dt class="text-[11px] text-ink/50">Procedimiento</dt>
            <dd class="font-medium">{{ cita.procedureName }}</dd>
          </div>
          <div>
            <dt class="text-[11px] text-ink/50">Horario</dt>
            <dd class="tnum font-medium">{{ timeRange() }}</dd>
          </div>
          <div>
            <dt class="text-[11px] text-ink/50">Odontólogo</dt>
            <dd class="font-medium">{{ cita.dentistName }}</dd>
          </div>
          <div>
            <dt class="text-[11px] text-ink/50">Valor</dt>
            <dd class="tnum font-medium">{{ price() }}</dd>
          </div>
        </dl>

        @if (actions().length > 0) {
          <div class="flex flex-col gap-2" aria-label="Acciones">
            @for (action of actions(); track action.label) {
              <button
                type="button"
                class="rounded-full px-4 py-2 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand"
                [class]="actionClass(action)"
                (click)="run(cita, action)"
              >
                {{ action.label }}
              </button>
            }
          </div>
        } @else {
          <p class="text-sm text-ink/60">Cita finalizada. No hay acciones pendientes.</p>
        }

        @if (isAdmin() && cita.patientId != null) {
          <button
            type="button"
            class="inline-flex items-center justify-center gap-2 rounded-full border border-ink/15 px-4 py-2 text-sm font-medium outline-none transition-colors hover:bg-mist focus-visible:ring-2 focus-visible:ring-brand"
            (click)="exportPatient(cita)"
          >
            <app-icon name="download" class="size-4" />Exportar datos del paciente
          </button>
        }

        <a
          class="inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-brand hover:bg-mist"
          [href]="whatsappHref(cita.patientPhone)"
          target="_blank"
          rel="noopener"
        >
          <app-icon name="message-circle" class="size-4" />Escribir por WhatsApp
        </a>
      } @else {
        <div class="flex flex-col items-center gap-2 py-6 text-center">
          <span class="flex size-10 items-center justify-center rounded-full bg-mist text-brand">
            <app-icon name="mouse-pointer-click" class="size-5" />
          </span>
          <p class="font-semibold">Selecciona una cita</p>
          <p class="text-sm text-ink/60">
            Verás los datos del paciente y podrás confirmar, reprogramar o marcarla como atendida.
          </p>
        </div>

        @if (upcoming().length > 0) {
          <div class="border-t border-ink/10 pt-4">
            <p class="mb-2 text-[11px] font-semibold tracking-wide text-ink/50 uppercase">Por atender</p>
            <ul class="flex flex-col gap-1">
              @for (cita of upcoming(); track cita.id) {
                <li>
                  <button
                    type="button"
                    class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-mist"
                    (click)="select.emit(cita)"
                  >
                    <span class="tnum w-16 text-xs text-ink/60">{{ time(cita.time) }}</span>
                    <span class="min-w-0 flex-1">
                      <span class="block truncate font-medium">{{ cita.patientName }}</span>
                      <span class="block truncate text-xs text-ink/60">{{
                        cita.procedureName
                      }}</span>
                    </span>
                    <span class="size-1.5 rounded-full" [class]="dotFor(cita.status)"></span>
                  </button>
                </li>
              }
            </ul>
          </div>
        }
      }
    </section>
  `,
})
export class AgendaDetailPanel {
  private readonly store = inject(AppStore);

  readonly selected = input<Appointment | null>(null);
  readonly upcoming = input<readonly Appointment[]>([]);

  readonly reschedule = output<Appointment>();
  readonly select = output<Appointment>();
  readonly close = output<void>();

  protected readonly message = signal<string | null>(null);

  protected readonly isAdmin = computed(
    () => this.store.session()?.roles.includes('Administrador') ?? false,
  );

  protected readonly actions = computed<PanelAction[]>(() => {
    const cita = this.selected();
    return cita ? ACTIONS[cita.status] : [];
  });

  protected readonly statusLabel = computed(() => {
    const cita = this.selected();
    return cita ? STATUS_STYLES[cita.status].label : '';
  });

  protected readonly statusPill = computed(() => {
    const cita = this.selected();
    return cita ? STATUS_STYLES[cita.status].pill : '';
  });

  protected readonly statusDot = computed(() => {
    const cita = this.selected();
    return cita ? STATUS_STYLES[cita.status].dot : '';
  });

  protected readonly timeRange = computed(() => {
    const cita = this.selected();
    if (!cita) return '';
    const start = toMinutes(cita.time);
    return `${formatTime(cita.time)} – ${formatTime(toHhmm(start + cita.durationMinutes))}`;
  });

  protected readonly price = computed(() => {
    const cita = this.selected();
    return cita ? formatCop(this.store.procedureById(cita.procedureId)?.priceCop ?? 0) : '';
  });

  protected initials(name: string): string {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word.charAt(0).toUpperCase())
      .join('');
  }

  protected time(hhmm: string): string {
    return formatTime(hhmm);
  }

  protected dotFor(status: AppointmentStatus): string {
    return STATUS_STYLES[status].dot;
  }

  protected whatsappHref(phone: string): string {
    return `https://wa.me/57${phone.replace(/\D/g, '')}`;
  }

  protected actionClass(action: PanelAction): string {
    if (action.primary) return 'bg-brand text-white hover:bg-deep';
    if (action.danger) return 'text-agenda-cancelada-ink hover:bg-agenda-cancelada-bg';
    return 'border border-ink/15 hover:bg-mist';
  }

  protected async exportPatient(cita: Appointment): Promise<void> {
    if (cita.patientId == null) return;
    try {
      const { blob, filename } = await this.store.exportPatient(cita.patientId);
      this.saveBlob(blob, filename);
      this.message.set('Datos del paciente exportados.');
    } catch {
      this.message.set('No pudimos exportar los datos del paciente. Intenta de nuevo.');
    }
  }

  private saveBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  protected async run(cita: Appointment, action: PanelAction): Promise<void> {
    if (action.status === 'reprogramar') {
      this.reschedule.emit(cita);
      return;
    }
    try {
      await this.store.changeStatus(cita.id, action.status);
      this.message.set(STATUS_MESSAGE[action.status] ?? 'Cita actualizada.');
    } catch {
      this.message.set('No pudimos actualizar la cita. Intenta de nuevo.');
    }
  }
}
