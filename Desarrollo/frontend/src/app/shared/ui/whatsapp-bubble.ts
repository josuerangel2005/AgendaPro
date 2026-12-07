import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LucideCheckCheck } from '@lucide/angular';
import { ClinicConfigService } from '../../core/clinic/clinic-config.service';
import { formatDate, formatTime, reminderInfo } from '../../core/domain';
import { Appointment } from '../../core/models';

/** Preview of the WhatsApp reminder the patient receives. */
@Component({
  selector: 'figure[appWhatsappBubble]',
  imports: [LucideCheckCheck],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex flex-col gap-3 rounded-xl border border-success/30 bg-success/10 p-4',
    'aria-label': 'Vista previa del mensaje de WhatsApp',
  },
  template: `
    <figcaption class="flex items-center gap-3">
      <span
        class="flex size-10 items-center justify-center rounded-full bg-whatsapp text-sm font-semibold text-whatsapp-foreground"
        aria-hidden="true"
      >
        {{ initial() }}
      </span>
      <span class="flex flex-col leading-tight">
        <span class="font-semibold">{{ clinic()?.shortName }}</span>
        <span class="text-xs tabular-nums text-muted-foreground">
          WhatsApp · {{ formatDate(reminder().date) }} {{ formatTime(reminder().time) }}
        </span>
      </span>
    </figcaption>
    <div class="relative ml-2 max-w-prose rounded-md rounded-tl-sm border border-border bg-card px-4 py-3 text-sm leading-relaxed">
      <p>Hola {{ firstName() }}, te recordamos tu cita en {{ clinic()?.name }}:</p>
      <p class="mt-2">
        <strong>{{ formatDate(appointment().date) }}</strong> a las <strong>{{ formatTime(appointment().time) }}</strong>
        <br />
        {{ appointment().procedureName }} con {{ appointment().dentistName }}
      </p>
      <p class="mt-2">
        Por favor confirma tu asistencia o reprograma aquí:
        <br />
        <span class="wrap-anywhere">villadent.co/<wbr />cita/<wbr />enlace-<wbr />personal</span>
      </p>
      <p class="mt-2 text-muted-foreground">Si no puedes asistir, cancela con anticipación para liberar el turno. Gracias.</p>
      <span class="mt-1 flex items-center justify-end gap-1 text-xs tabular-nums text-muted-foreground">
        {{ formatTime(reminder().time) }}
        <svg lucideCheckCheck class="size-4 text-primary" aria-hidden="true"></svg>
      </span>
    </div>
  `,
})
export class WhatsappBubble {
  readonly appointment = input.required<Appointment>();

  protected readonly clinic = inject(ClinicConfigService).clinic;
  /** Avatar letter of the preview: the first letter of the loaded clinic's short name. */
  protected readonly initial = computed(() => this.clinic()?.shortName.charAt(0) ?? '');
  protected readonly formatDate = formatDate;
  protected readonly formatTime = formatTime;
  protected readonly reminder = computed(() => reminderInfo(this.appointment()));
  protected readonly firstName = computed(() => this.appointment().patientName.split(' ')[0]);
}
