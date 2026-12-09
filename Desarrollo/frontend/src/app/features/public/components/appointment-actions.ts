import { ViewportScroller } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, Injector, input, linkedSignal, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideCalendarClock,
  LucideCircleCheck,
  LucideCircleX,
  LucideSearchX,
} from '@lucide/angular';
import { formatDate, formatTime, isActiveStatus, reminderInfo } from '../../../core/domain';
import { STATUS_STYLES } from '../../../core/data/status-styles';
import { Appointment, AppointmentStatus } from '../../../core/models';
import { AppStore } from '../../../core/services/app-store.service';
import { AppointmentSummary } from '../../../shared/ui/appointment-summary';
import { BigButton } from '../../../shared/ui/big-button';
import { Modal } from '../../../shared/ui/modal';
import { WhatsappBubble } from '../../../shared/ui/whatsapp-bubble';
import { AlertMessage } from '../../../shared/ui/alert-message';
import { ResultPanel } from './result-panel';
import { SlotPicker, SlotSelection } from '../../../shared/booking/slot-picker';

type View = 'summary' | 'reschedule' | 'confirmed' | 'cancelled' | 'rescheduled' | 'deleted';

const CONFLICT_MESSAGE = 'Este horario acaba de ser ocupado. Por favor elige otro.';

/** Patient page for one appointment: confirm, reschedule or cancel (container). */
@Component({
  selector: 'app-appointment-actions',
  imports: [
    RouterLink,
    AppointmentSummary,
    WhatsappBubble,
    SlotPicker,
    BigButton,
    Modal,
    AlertMessage,
    ResultPanel,
    LucideArrowLeft,
    LucideCalendarClock,
    LucideCircleCheck,
    LucideCircleX,
    LucideSearchX,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <p role="status" class="sr-only">{{ viewAnnouncement() }}</p>
    @if (loading()) {
      <p role="status" class="card text-center text-sm text-muted-foreground">
        Cargando tu cita…
      </p>
    } @else if (appointment(); as cita) {
      @switch (view()) {
        @case ('confirmed') {
          <app-result-panel
            tone="success"
            heading="¡Gracias por confirmar!"
            [text]="
              'Te esperamos el ' +
              formatDate(cita.date) +
              ' a las ' +
              formatTime(cita.time) +
              '. Si algo cambia, puedes reprogramar o cancelar desde este mismo enlace.'
            "
          >
            <svg icon lucideCircleCheck class="size-8" aria-hidden="true"></svg>
            <dl appAppointmentSummary [appointment]="cita" [showPatient]="false"></dl>
            <a appBigButton variant="secondary" size="lg" [full]="true" routerLink="/">Volver al inicio</a>
          </app-result-panel>
        }
        @case ('cancelled') {
          <app-result-panel tone="muted" heading="Tu cita fue cancelada" text="Gracias por avisarnos con tiempo.">
            <svg icon lucideCircleX class="size-8" aria-hidden="true"></svg>
            @if (releasedSlot(); as slot) {
              <p class="rounded-xl border border-border bg-muted px-6 py-4 text-base leading-relaxed text-pretty">
                El horario del <strong>{{ formatDate(slot.date) }}</strong> a las
                <strong>{{ formatTime(slot.time) }}</strong> quedó liberado para otro paciente.
              </p>
            }
            <a appBigButton size="lg" [full]="true" routerLink="/agendar">Agendar mi cita</a>
            <a appBigButton variant="secondary" size="lg" [full]="true" routerLink="/">Volver al inicio</a>
          </app-result-panel>
        }
        @case ('rescheduled') {
          <app-result-panel
            tone="success"
            heading="¡Tu cita fue reprogramada!"
            [text]="'Te enviamos una nueva confirmación por WhatsApp y un recordatorio ' + reminderText(cita) + '.'"
          >
            <svg icon lucideCalendarClock class="size-8" aria-hidden="true"></svg>
            <dl appAppointmentSummary [appointment]="cita" [showPatient]="false"></dl>
            <a appBigButton variant="secondary" size="lg" [full]="true" routerLink="/">Volver al inicio</a>
          </app-result-panel>
        }
        @case ('reschedule') {
          <div class="flex flex-col gap-6">
            <header class="flex flex-col gap-2">
              <h1 class="text-2xl font-normal tracking-tight text-balance text-foreground">Elige tu nuevo horario</h1>
              <p class="page-subtitle text-pretty">
                Estás reprogramando la cita
                <span class="font-mono font-semibold text-foreground">{{ cita.code }}</span>, que hoy está agendada el
                {{ formatDate(cita.date) }} a las {{ formatTime(cita.time) }}. La nueva cita será con el mismo odontólogo.
              </p>
            </header>
            @if (notice(); as message) {
              <p appAlertMessage>{{ message }}</p>
            }
            <app-slot-picker
              [value]="selection()"
              [dentists]="store.dentists()"
              [procedures]="store.procedures()"
              [now]="now"
              [fixedDentist]="true"
              [fixedProcedure]="true"
              (valueChange)="onSelectionChange($event)"
            />
            <div class="flex flex-col gap-3 sm:flex-row-reverse">
              <button
                type="button"
                appBigButton
                size="xl"
                class="flex-1"
                [disabled]="!selection().date || !selection().time"
                (click)="reschedule()"
              >
                Confirmar nuevo horario
              </button>
              <button type="button" appBigButton variant="secondary" size="xl" class="sm:w-auto" (click)="goTo('summary')">
                <svg lucideArrowLeft aria-hidden="true"></svg> Volver
              </button>
            </div>
          </div>
        }
        @case ('deleted') {
          <app-result-panel
            tone="muted"
            heading="Tus datos fueron eliminados."
            text="Cancelamos tus citas futuras y anonimizamos tus datos personales. Este enlace ya no permite gestionar la cita."
          >
            <svg icon lucideCircleX class="size-8" aria-hidden="true"></svg>
            <a appBigButton size="lg" [full]="true" routerLink="/agendar">Agendar mi cita</a>
            <a appBigButton variant="secondary" size="lg" [full]="true" routerLink="/">Volver al inicio</a>
          </app-result-panel>
        }
        @default {
          @let active = isActive();
          <div class="flex flex-col gap-6">
            <header class="flex flex-col gap-2">
              <h1 class="text-2xl font-normal tracking-tight text-balance text-foreground">Hola, {{ firstName() }}</h1>
              <p class="page-subtitle text-pretty">
                {{ active ? 'Estos son los detalles de tu cita. ¿Qué deseas hacer?' : 'Estos son los detalles de tu cita.' }}
              </p>
            </header>

            <dl appAppointmentSummary [appointment]="cita"></dl>

            @if (notice(); as message) {
              <p appAlertMessage>{{ message }}</p>
            }

            @if (active) {
              <div class="flex flex-col gap-3">
                <button
                  type="button"
                  appBigButton
                  size="xl"
                  [full]="true"
                  [disabled]="cita.status === 'Confirmada'"
                  (click)="confirmAttendance()"
                >
                  <svg lucideCircleCheck aria-hidden="true"></svg>
                  {{ cita.status === 'Confirmada' ? 'Asistencia confirmada' : 'Confirmar asistencia' }}
                </button>
                <button type="button" appBigButton variant="secondary" size="xl" [full]="true" (click)="goTo('reschedule')">
                  <svg lucideCalendarClock aria-hidden="true"></svg> Reprogramar
                </button>
                <!-- The secondary fill owns the surface; the important flag is the only way to
                     repaint just this action's text, because the variant sets its colour. -->
                <button
                  type="button"
                  appBigButton
                  variant="secondary"
                  size="xl"
                  [full]="true"
                  class="text-destructive!"
                  (click)="confirmCancel.set(true)"
                >
                  <svg lucideCircleX aria-hidden="true"></svg> Cancelar cita
                </button>
                <button
                  type="button"
                  appBigButton
                  variant="secondary"
                  size="xl"
                  [full]="true"
                  class="text-destructive!"
                  (click)="confirmDelete.set(true)"
                >
                  <svg lucideCircleX aria-hidden="true"></svg> Eliminar mis datos
                </button>
              </div>
            } @else {
              <div class="flex flex-col gap-3 rounded-xl border border-border bg-muted px-6 py-4">
                <p class="text-base text-pretty">
                  Esta cita ya no admite cambios (estado: <strong>{{ statusLabel(cita.status) }}</strong>).
                </p>
                <a appBigButton size="lg" routerLink="/agendar">Agendar mi cita</a>
              </div>
            }

            <section class="flex flex-col gap-3" aria-labelledby="whatsapp-preview">
              <h2 id="whatsapp-preview" class="text-xl font-normal tracking-tight text-balance text-foreground">Así se ve el recordatorio que recibes</h2>
              <figure appWhatsappBubble [appointment]="cita"></figure>
            </section>

            <app-modal
              [open]="confirmCancel()"
              (closed)="confirmCancel.set(false)"
              title="¿Seguro que deseas cancelar?"
              [description]="
                'Tu cita del ' +
                formatDate(cita.date) +
                ' a las ' +
                formatTime(cita.time) +
                ' se cancelará y el turno quedará libre para otro paciente.'
              "
              size="sm"
            >
              <div class="flex flex-col gap-3">
                <button type="button" appBigButton variant="danger" size="lg" [full]="true" (click)="cancel()">
                  Sí, cancelar mi cita
                </button>
                <button type="button" appBigButton variant="secondary" size="lg" [full]="true" (click)="confirmCancel.set(false)">
                  No, conservar mi cita
                </button>
              </div>
            </app-modal>

            <app-modal
              [open]="confirmDelete()"
              (closed)="confirmDelete.set(false)"
              title="¿Seguro que deseas eliminar tus datos?"
              description="Se cancelarán tus citas futuras activas, tus datos personales se anonimizarán y este enlace dejará de funcionar."
              size="sm"
            >
              <div class="flex flex-col gap-3">
                <button type="button" appBigButton variant="danger" size="lg" [full]="true" (click)="deleteData()">
                  Sí, eliminar mis datos
                </button>
                <button type="button" appBigButton variant="secondary" size="lg" [full]="true" (click)="confirmDelete.set(false)">
                  No, conservar mis datos
                </button>
              </div>
            </app-modal>
          </div>
        }
      }
    } @else {
      <div class="card flex flex-col items-center gap-6 text-center">
        <span class="flex size-16 items-center justify-center rounded-xl border border-border bg-muted text-muted-foreground" aria-hidden="true">
          <svg lucideSearchX class="size-8" aria-hidden="true"></svg>
        </span>
        <h1 class="text-2xl font-normal tracking-tight text-balance text-foreground">No encontramos esta cita</h1>
        <p class="max-w-md text-base text-muted-foreground text-pretty">
          El enlace no corresponde a una cita activa. Revisa el mensaje de WhatsApp o comunícate con la clínica.
        </p>
        <a appBigButton size="lg" routerLink="/agendar">Agendar mi cita</a>
      </div>
    }
  `,
})
export class AppointmentActions implements OnInit {
  protected readonly store = inject(AppStore);
  private readonly scroller = inject(ViewportScroller);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly injector = inject(Injector);

  /** Opaque management token from the WhatsApp link. */
  readonly token = input.required<string>();
  /** `reprogramar` opens the reschedule view directly (`?accion=reprogramar`). */
  readonly initialAction = input<string>();

  protected readonly formatDate = formatDate;
  protected readonly formatTime = formatTime;
  /** Fixed for the lifetime of the page so the slot picker gets a stable input. */
  protected readonly now = this.store.now();

  protected readonly appointment = signal<Appointment | null>(null);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly isActive = computed(() => {
    const a = this.appointment();
    return !!a && isActiveStatus(a.status);
  });
  protected readonly firstName = computed(() => this.appointment()?.patientName.split(' ')[0] ?? '');

  protected readonly view = signal<View>('summary');
  /** Screen-reader announcement for the current view (voiced via the role=status region). */
  protected readonly viewAnnouncement = computed(() => {
    switch (this.view()) {
      case 'reschedule':
        return 'Elige tu nuevo horario.';
      case 'confirmed':
        return 'Asistencia confirmada. Te esperamos.';
      case 'cancelled':
        return 'Tu cita fue cancelada.';
      case 'rescheduled':
        return 'Tu cita fue reprogramada.';
      case 'deleted':
        return 'Tus datos fueron eliminados.';
      default:
        return 'Detalles de tu cita.';
    }
  });
  protected readonly confirmCancel = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly releasedSlot = signal<{ date: string; time: string } | null>(null);
  /** New slot for rescheduling: same dentist and procedure, day and hour to choose. */
  protected readonly selection = linkedSignal<string | undefined, SlotSelection>({
    source: () => this.appointment()?.id,
    computation: () => ({
      dentistId: this.appointment()?.dentistId ?? '',
      procedureId: this.appointment()?.procedureId ?? '',
      date: '',
      time: '',
    }),
  });

  ngOnInit(): void {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      await this.store.ensureCatalogs();
      this.appointment.set(await this.store.managed(this.token()));
      if (this.initialAction() === 'reprogramar' && this.isActive()) this.view.set('reschedule');
    } catch {
      this.appointment.set(null);
    } finally {
      this.loading.set(false);
    }
  }

  protected reminderText(appointment: { date: string; time: string }): string {
    return reminderInfo(appointment).text;
  }

  /** Visible status copy from the single source of truth (never the raw enum). */
  protected statusLabel(status: AppointmentStatus): string {
    return STATUS_STYLES[status].label;
  }

  protected onSelectionChange(next: SlotSelection): void {
    this.selection.set(next);
    if (this.notice()) this.notice.set(null);
  }

  protected async confirmAttendance(): Promise<void> {
    if (!this.appointment() || this.saving()) return;
    this.saving.set(true);
    try {
      this.appointment.set(await this.store.confirmManaged(this.token()));
      this.view.set('confirmed');
    } catch {
      this.notice.set('No pudimos confirmar tu cita. Intenta de nuevo.');
    } finally {
      this.saving.set(false);
      this.scrollToTop();
    }
  }

  protected async cancel(): Promise<void> {
    const current = this.appointment();
    if (!current || this.saving()) return;
    this.releasedSlot.set({ date: current.date, time: current.time });
    this.saving.set(true);
    try {
      this.appointment.set(await this.store.cancelManaged(this.token()));
      this.confirmCancel.set(false);
      this.view.set('cancelled');
    } catch {
      this.notice.set('No pudimos cancelar tu cita. Intenta de nuevo.');
    } finally {
      this.saving.set(false);
      this.scrollToTop();
    }
  }

  protected async deleteData(): Promise<void> {
    if (!this.appointment() || this.saving()) return;
    this.saving.set(true);
    try {
      await this.store.deleteManagedData(this.token());
      this.confirmDelete.set(false);
      this.view.set('deleted');
    } catch {
      this.notice.set('No pudimos eliminar tus datos. Intenta de nuevo.');
    } finally {
      this.saving.set(false);
      this.scrollToTop();
    }
  }

  protected async reschedule(): Promise<void> {
    if (!this.appointment() || this.saving()) return;
    const { date, time } = this.selection();
    this.saving.set(true);
    try {
      const result = await this.store.rescheduleManaged(this.token(), date, time);
      if (result.ok) {
        this.appointment.set(result.appointment);
        this.view.set('rescheduled');
      } else {
        // Outside the clinic hours the server names the weekday and the real windows;
        // a weekday the clinic never opens gets its own sentence. Both are repeated
        // here, while a real taken slot keeps the conflict wording.
        const closed = result.reason === 'cerrado';
        this.notice.set(result.reason === 'fuera-de-horario' || closed ? result.message : CONFLICT_MESSAGE);
        // A closed weekday leaves no valid hour, so the chosen day is dropped as well.
        this.selection.update((s) => (closed ? { ...s, date: '', time: '' } : { ...s, time: '' }));
      }
    } catch {
      this.notice.set(CONFLICT_MESSAGE);
      this.selection.update((s) => ({ ...s, time: '' }));
    } finally {
      this.saving.set(false);
      this.scrollToTop();
    }
  }

  /** Switches view and re-anchors focus on the new heading ("Atrás"/"Volver" and buttons). */
  protected goTo(view: View): void {
    this.view.set(view);
    this.scrollToTop();
  }

  private scrollToTop(): void {
    this.scroller.scrollToPosition([0, 0]);
    // Wait for the next render: after an API call the new view is not in the DOM yet.
    afterNextRender(() => {
      const heading = this.host.nativeElement.querySelector('h1');
      if (!heading) return;
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }, { injector: this.injector });
  }
}
