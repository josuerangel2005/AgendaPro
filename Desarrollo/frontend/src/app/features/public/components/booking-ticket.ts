import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideShieldCheck } from '@lucide/angular';
import { formatDate, formatTime } from '../../../core/domain';
import { formatCop } from '../../../shared/booking/slot-picker';

/**
 * Live summary of the appointment being booked, styled as the reference's dark
 * "ticket" (notches on the dashed divider, service and price, then the four rows).
 * Presentational only: the flow owns the draft and passes whatever is known so far.
 */
@Component({
  selector: 'aside[appBookingTicket]',
  imports: [LucideShieldCheck],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-label': 'Resumen de tu cita', class: 'block' },
  template: `
    <div class="relative overflow-visible rounded-xl bg-brand-deep p-6 text-primary-foreground">
      <div class="flex items-center justify-between gap-4">
        <h2 class="text-xs font-semibold uppercase tracking-widest text-primary-foreground/70">
          Resumen de tu cita
        </h2>
      </div>
      <p class="mt-4 text-2xl font-semibold leading-tight text-balance">
        {{ procedureName() || 'Elige un procedimiento' }}
      </p>
      @if (price(); as price) {
        <p class="mt-1 text-sm tabular-nums text-primary-foreground/70">{{ price }}</p>
      }
      <div class="relative my-6 border-t border-dashed border-primary-foreground/25">
        <span class="absolute -left-8 -top-2 size-4 rounded-full bg-muted" aria-hidden="true"></span>
        <span class="absolute -right-8 -top-2 size-4 rounded-full bg-muted" aria-hidden="true"></span>
      </div>
      <dl class="flex flex-col gap-4 text-sm">
        <div class="flex items-start justify-between gap-4">
          <dt class="text-primary-foreground/70">Profesional</dt>
          <dd class="text-right font-medium">{{ dentistName() || 'Por definir' }}</dd>
        </div>
        <div class="flex items-start justify-between gap-4">
          <dt class="text-primary-foreground/70">Fecha</dt>
          <dd class="text-right font-medium">{{ dateLabel() }}</dd>
        </div>
        <div class="flex items-start justify-between gap-4">
          <dt class="text-primary-foreground/70">Hora</dt>
          <dd class="text-right font-medium">{{ timeLabel() }}</dd>
        </div>
        <div class="flex items-start justify-between gap-4">
          <dt class="text-primary-foreground/70">Duración</dt>
          <dd class="text-right font-medium">{{ durationLabel() }}</dd>
        </div>
      </dl>
    </div>
    <p class="mt-4 flex items-start gap-2 px-2 text-xs leading-relaxed text-muted-foreground">
      <svg lucideShieldCheck class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true"></svg>
      Solo usamos tus datos para gestionar tu cita y enviarte recordatorios por WhatsApp.
    </p>
  `,
})
export class BookingTicket {
  readonly procedureName = input('');
  readonly priceCop = input<number | null>(null);
  readonly durationMinutes = input<number | null>(null);
  readonly dentistName = input('');
  readonly date = input('');
  readonly time = input('');

  /** Zero means the clinic quotes it: «$ 0» would read like a free service. */
  protected readonly price = computed(() => {
    const value = this.priceCop();
    if (value === null) return '';
    return value > 0 ? formatCop(value) : 'Consultar';
  });

  protected readonly dateLabel = computed(() => (this.date() ? formatDate(this.date()) : 'Por definir'));
  protected readonly timeLabel = computed(() => (this.time() ? formatTime(this.time()) : 'Por definir'));
  protected readonly durationLabel = computed(() => {
    const minutes = this.durationMinutes();
    return minutes === null ? 'Por definir' : `${minutes} min`;
  });
}
