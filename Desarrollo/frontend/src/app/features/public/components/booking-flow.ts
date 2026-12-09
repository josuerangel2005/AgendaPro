import { ViewportScroller } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { LucideArrowLeft, LucideArrowRight, LucideCalendarX2, LucideCircleCheck, LucideMessageCircle } from '@lucide/angular';
import { formatPhone, normalizePhone, PatientData, PatientErrors, reminderInfo, validatePatient, formatDate, formatTime } from '../../../core/domain';
import { ApiError } from '../../../core/api/api-error';
import { ClinicApi } from '../../../core/api/clinic-api';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { Appointment } from '../../../core/models';
import { AppStore } from '../../../core/services/app-store.service';
import { AppointmentSummary } from '../../../shared/ui/appointment-summary';
import { BigButton } from '../../../shared/ui/big-button';
import { cn } from '../../../shared/ui/class-names';
import { AlertMessage } from '../../../shared/ui/alert-message';
import { PatientForm } from '../../../shared/booking/patient-form';
import { SlotSelection } from '../../../shared/booking/slot-picker';
import { BOOKING_INCOMPLETE_MESSAGE, BookingStepOne } from './booking-step-one';
import { BookingTicket } from './booking-ticket';

const STEPS = ['Elige tu horario', 'Tus datos', 'Confirma tu cita'] as const;
const CONFLICT_MESSAGE = 'Este horario acaba de ser ocupado. Por favor elige otro.';
const INCOMPLETE_MESSAGE = BOOKING_INCOMPLETE_MESSAGE;
const POLL_INTERVAL_MS = 3000;
const VERIFICATION_STORAGE_KEY = 'villadent.phone-verification';
const VERIFICATION_TOKEN_TTL_MS = 15 * 60 * 1000;
const VERIFICATION_EXPIRED_MESSAGE = 'Tu verificación venció. Genera un código nuevo.';

type StoredVerification = { phone: string; token: string; expiresAt: number };
const START_ERROR_MESSAGE = 'No pudimos iniciar la verificación. Intenta de nuevo en unos minutos.';
const SAVE_ERROR_MESSAGE = 'No pudimos guardar tu cita. Revisa tu conexión e intenta de nuevo.';
const PHONE_HINT = '10 dígitos. Lo verificaremos por WhatsApp y a este número enviaremos el recordatorio.';
const PHONE_NOT_VERIFIED_MESSAGE = 'Verifica tu número de celular para confirmar la cita.';
const CONSENT_MESSAGE = 'Debes autorizar el tratamiento de tus datos para agendar la cita.';
const CODE_ERRORS: Record<string, string> = {
  CODE_EXPIRED: 'El código venció. Solicita uno nuevo.',
  TOO_MANY_ATTEMPTS: 'Superaste los intentos permitidos. Solicita un código nuevo.',
};
const REQUEST_ERRORS: Record<string, string> = {
  TOO_MANY_CODE_REQUESTS: 'Has solicitado demasiados códigos. Intenta de nuevo más tarde.',
};

type Step = 1 | 2 | 3;
type View = Step | 'blocked' | 'success';
type VerificationState = 'idle' | 'starting' | 'pending' | 'verified' | 'retry';

const EMPTY_SELECTION: SlotSelection = { dentistId: '', procedureId: '', date: '', time: '' };

/** Public three-step booking flow (container: talks to the store). */
@Component({
  selector: 'app-booking-flow',
  imports: [
    RouterLink,
    PatientForm,
    AppointmentSummary,
    BigButton,
    AlertMessage,
    BookingStepOne,
    BookingTicket,
    LucideArrowLeft,
    LucideArrowRight,
    LucideCalendarX2,
    LucideCircleCheck,
    LucideMessageCircle,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @switch (view()) {
      @case ('success') {
        @if (created(); as appointment) {
          <div class="flex flex-col gap-6">
            <div class="card flex flex-col items-center gap-6 text-center">
              <span class="flex size-16 items-center justify-center rounded-xl bg-success/15 text-success" aria-hidden="true">
                <svg lucideCircleCheck class="size-8"></svg>
              </span>
              <div class="flex flex-col gap-2">
                <h1 tabindex="-1" class="text-2xl font-normal tracking-tight text-balance text-foreground">¡Tu cita quedó agendada!</h1>
                <p class="page-subtitle">
                  Guarda este código: <span class="font-mono font-semibold text-foreground">{{ appointment.code }}</span>
                </p>
              </div>
            </div>
            <dl appAppointmentSummary [appointment]="appointment" class="w-full text-left"></dl>
            <div class="flex w-full items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-6 text-left">
              <svg lucideMessageCircle class="mt-0.5 size-5 shrink-0 text-whatsapp" aria-hidden="true"></svg>
              <p class="text-base leading-relaxed text-pretty">
                Apenas agendes te enviamos una confirmación por WhatsApp al
                <strong>{{ formatPhone(appointment.patientPhone) }}</strong>. Además, recibirás un
                recordatorio <strong>{{ reminderText(appointment) }}</strong>. Desde ese recordatorio
                podrás confirmar, reprogramar o cancelar.
              </p>
            </div>
            <div class="flex w-full flex-col gap-3 sm:flex-row">
              <a appBigButton variant="secondary" size="lg" class="flex-1" routerLink="/">Volver al inicio</a>
            </div>
          </div>
        }
      }
      @case ('blocked') {
        <div class="card flex flex-col items-center gap-6 text-center">
          <span class="flex size-16 items-center justify-center rounded-xl bg-warning/20 text-warning-foreground" aria-hidden="true">
            <svg lucideCalendarX2 class="size-8"></svg>
          </span>
          <h1 tabindex="-1" class="text-2xl font-normal tracking-tight text-balance text-foreground">Ya tienes una cita programada</h1>
          <p class="max-w-xl text-base leading-relaxed text-muted-foreground text-pretty">
            Con el celular <strong class="text-foreground">{{ formatPhone(patient().phone) }}</strong> ya existe una cita
            activa. Para cuidar el tiempo de todos, cada paciente puede tener una sola cita pendiente a la vez. Usa el
            enlace personal de tu recordatorio para reprogramarla o cancelarla.
          </p>
          <button type="button" appBigButton variant="secondary" size="lg" (click)="goTo(1)">
            <svg lucideArrowLeft aria-hidden="true"></svg> Volver
          </button>
        </div>
      }
      @default {
        @let current = step();
        @let ticket = ticketDraft();
        <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div class="flex min-w-0 flex-col gap-6">
            <ol class="flex items-start gap-3" aria-label="Progreso">
              @for (label of steps; track label; let i = $index) {
                @let number = i + 1;
                @let done = number < current;
                @let active = number === current;
                <li
                  class="flex min-w-0 flex-1 flex-col gap-2"
                  [attr.aria-current]="active ? 'step' : null"
                >
                  <span
                    [class]="cn('h-1.5 rounded-full', done ? 'bg-primary' : active ? 'bg-primary/50' : 'bg-border')"
                  ></span>
                  <div class="flex items-center gap-2">
                    <span
                      [class]="
                        cn(
                          'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums',
                          done || active
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-card text-muted-foreground'
                        )
                      "
                      aria-hidden="true"
                    >
                      {{ number }}
                    </span>
                    <span
                      [class]="
                        cn(
                          'truncate text-xs font-medium',
                          active ? 'text-primary' : done ? 'text-foreground' : 'text-muted-foreground'
                        )
                      "
                      >{{ label }}</span
                    >
                  </div>
                </li>
              }
            </ol>

            <header class="flex flex-col gap-2">
              <p role="status" class="sr-only">{{ stepAnnouncement() }}</p>
              <h1 tabindex="-1" class="text-2xl font-normal tracking-tight text-balance text-foreground">{{ steps[current - 1] }}</h1>
              @switch (current) {
                @case (1) {
                  <p class="page-subtitle">Empieza por el procedimiento y elige al odontólogo que lo realiza.</p>
                }
                @case (3) {
                  <p class="page-subtitle">Revisa que todo esté correcto antes de confirmar.</p>
                }
              }
            </header>

            @let message = notice();
            @if (message && message !== incompleteMessage) {
              <p appAlertMessage>{{ message }}</p>
            }

            @switch (current) {
            @case (1) {
              <app-booking-step-one
                [value]="selection()"
                [dentists]="store.dentists()"
                [procedures]="store.procedures()"
                [now]="now"
                [message]="notice()"
                [incompleteMessage]="incompleteMessage"
                [showStepper]="false"
                (valueChange)="onSelectionChange($event)"
                (continueStep)="goToStep2()"
              />
            }
            @case (2) {
              <form class="card flex flex-col gap-6" novalidate (submit)="$event.preventDefault(); goToStep3()">
                <!-- The data the patient is about to write belongs to one appointment, so the
                     screen names it here instead of waiting for the summary on step 3. -->
                <div
                  id="booking-eleccion"
                  class="flex flex-col gap-1 rounded-md border border-border bg-muted px-4 py-3"
                >
                  <p class="text-sm font-medium text-foreground">Tu cita</p>
                  <p class="text-sm text-pretty text-muted-foreground">{{ selectionLine() }}</p>
                </div>
                <app-patient-form
                  [data]="patient()"
                  [errors]="errors()"
                  [phoneHint]="phoneHint"
                  (dataChange)="onPatientChange($event)"
                />
                <p class="text-sm leading-relaxed text-muted-foreground text-pretty">
                  Al continuar aceptas el tratamiento de tus datos según la
                  <a routerLink="/privacidad" class="rounded-sm font-medium text-primary underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card">Política de privacidad</a>.
                </p>
                <div class="card-divider flex flex-col gap-3 sm:flex-row-reverse">
                  <button type="submit" appBigButton size="xl" class="flex-1">Continuar <svg lucideArrowRight aria-hidden="true"></svg></button>
                  <button type="button" appBigButton variant="secondary" size="xl" class="sm:w-auto" (click)="goTo(1)">
                    <svg lucideArrowLeft aria-hidden="true"></svg> Atrás
                  </button>
                </div>
              </form>
            }
            @case (3) {
              <div class="flex flex-col gap-6">
                <dl appAppointmentSummary [appointment]="draft()"></dl>
                <p class="flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-6 text-base leading-relaxed text-pretty">
                  <svg lucideMessageCircle class="mt-0.5 size-5 shrink-0 text-whatsapp" aria-hidden="true"></svg>
                  <span>
                    Al agendar te enviamos una confirmación por WhatsApp y, además, un recordatorio
                    <strong>{{ reminderText(selection()) }}</strong>.
                  </span>
                </p>
                <label class="flex items-start gap-3 rounded-xl border border-border bg-muted p-4 text-sm leading-relaxed text-pretty">
                  <input
                    id="booking-consent"
                    type="checkbox"
                    class="mt-1 size-4 shrink-0 accent-primary"
                    [checked]="dataConsent()"
                    (change)="onConsentChange($event)"
                    [attr.aria-describedby]="consentError() ? 'booking-consent-error' : null"
                    [attr.aria-invalid]="consentError() ? 'true' : null"
                  />
                  <span>
                    Autorizo el tratamiento de mis datos personales y el envío de mensajes por WhatsApp según la
                    <a routerLink="/privacidad" class="rounded-sm font-medium text-primary underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card">política de privacidad</a>.
                  </span>
                </label>
                @if (consentError(); as error) {
                  <p id="booking-consent-error" role="alert" class="text-sm font-medium text-destructive">{{ error }}</p>
                }
                @if (requestError(); as error) {
                  <p appAlertMessage>{{ error }}</p>
                }
                @if (verificationError(); as error) {
                  <p appAlertMessage>{{ error }}</p>
                }
                @if (verificationState() === 'pending' || verificationState() === 'verified') {
                  @if (verificationState() === 'pending') {
                    <div class="card flex flex-col gap-2">
                      <p class="text-base text-foreground">
                        Tu código: <strong class="font-mono font-semibold">{{ verificationCode() }}</strong>
                      </p>
                      <p class="text-sm text-muted-foreground">
                        Envía el mensaje que preparamos en WhatsApp sin cambiarlo.
                      </p>
                      <a
                        [href]="whatsappUrl() ?? ''"
                        target="_blank"
                        rel="noopener"
                        class="self-start rounded-sm font-medium text-primary underline decoration-1 underline-offset-4 outline-none transition-[text-decoration-thickness] hover:decoration-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                        >Abrir WhatsApp</a
                      >
                    </div>
                  }
                  @if (verificationState() === 'pending') {
                    <p role="status" aria-live="polite" class="text-sm text-muted-foreground">
                      Esperando tu mensaje de WhatsApp…
                    </p>
                  } @else {
                    <div
                      role="status"
                      class="flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-6 leading-relaxed"
                    >
                      <svg lucideCircleCheck class="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true"></svg>
                      <div class="flex flex-col gap-1">
                        <p class="font-semibold text-foreground">Número verificado</p>
                        <p class="text-sm text-muted-foreground">Ya puedes confirmar tu cita.</p>
                      </div>
                    </div>
                  }
                  <div class="flex flex-col gap-3 sm:flex-row-reverse">
                    <button
                      type="button"
                      appBigButton
                      size="xl"
                      class="flex-1"
                      [disabled]="verificationState() !== 'verified' || saving()"
                      (click)="confirm()"
                    >
                      {{ saving() ? 'Guardando…' : 'Confirmar cita' }}
                    </button>
                    <button type="button" appBigButton variant="secondary" size="xl" class="sm:w-auto" (click)="goTo(2)">
                      <svg lucideArrowLeft aria-hidden="true"></svg> Atrás
                    </button>
                  </div>
                } @else {
                  <div class="flex flex-col gap-3 sm:flex-row-reverse">
                    <button
                      type="button"
                      appBigButton
                      size="xl"
                      class="flex-1"
                      [disabled]="verificationState() === 'starting'"
                      (click)="startVerification()"
                    >
                      {{
                        verificationState() === 'starting'
                          ? 'Enviando…'
                          : verificationState() === 'retry'
                            ? 'Generar un código nuevo'
                            : 'Verificar por WhatsApp'
                      }}
                    </button>
                    <button type="button" appBigButton variant="secondary" size="xl" class="sm:w-auto" (click)="goTo(2)">
                      <svg lucideArrowLeft aria-hidden="true"></svg> Atrás
                    </button>
                  </div>
                }
                @if (bookingError(); as error) {
                  <p appAlertMessage>{{ error }}</p>
                }
                <p class="text-center text-sm text-muted-foreground">
                  ¿Necesitas ayuda? Escríbenos al WhatsApp {{ whatsappNumber() }} o
                  <a
                    routerLink="/"
                    class="rounded-sm font-medium text-primary underline decoration-1 underline-offset-4 outline-none transition-[text-decoration-thickness] hover:decoration-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                    >vuelve al inicio</a
                  >.
                </p>
              </div>
            }
            }
          </div>

          <aside
            appBookingTicket
            class="lg:sticky lg:top-24"
            [procedureName]="ticket.procedureName"
            [priceCop]="ticket.priceCop"
            [durationMinutes]="ticket.durationMinutes"
            [dentistName]="ticket.dentistName"
            [date]="ticket.date"
            [time]="ticket.time"
          ></aside>
        </div>
      }
    }
  `,
})
export class BookingFlow implements OnInit, OnDestroy {
  protected readonly store = inject(AppStore);
  private readonly api = inject(ClinicApi);
  private readonly route = inject(ActivatedRoute);
  private readonly scroller = inject(ViewportScroller);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly injector = inject(Injector);

  protected readonly steps = STEPS;
  private readonly clinicConfig = inject(ClinicConfigService);
  protected readonly formatPhone = formatPhone;
  protected readonly cn = cn;
  /** Fixed for the lifetime of the flow so the slot picker gets a stable input. */
  protected readonly now = this.store.now();

  protected readonly view = signal<View>(1);
  protected readonly selection = signal<SlotSelection>(EMPTY_SELECTION);
  protected readonly patient = signal<PatientData>({ name: '', phone: '' });
  protected readonly errors = signal<PatientErrors>({});
  protected readonly notice = signal<string | null>(null);
  protected readonly incompleteMessage = INCOMPLETE_MESSAGE;
  protected readonly whatsappNumber = computed(() => this.clinicConfig.clinic()?.whatsapp ?? '');
  protected readonly phoneHint = PHONE_HINT;
  protected readonly created = signal<Appointment | null>(null);
  protected readonly saving = signal(false);
  protected readonly dataConsent = signal(false);
  protected readonly consentError = signal<string | null>(null);

  // WhatsApp phone verification (S5): start, show the code and poll for the token.
  protected readonly verificationState = signal<VerificationState>('idle');
  protected readonly verificationCode = signal('');
  protected readonly whatsappUrl = signal<string | null>(null);
  protected readonly verificationError = signal<string | null>(null);
  protected readonly requestError = signal<string | null>(null);
  protected readonly bookingError = signal<string | null>(null);
  private verificationId: string | null = null;
  private verificationToken: string | null = null;
  private verifiedPhone: string | null = null;
  private expiresAt: number | null = null;
  private verifiedUntil: number | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private expiryTimer: ReturnType<typeof setTimeout> | null = null;
  private verificationGeneration = 0;
  private pollInFlight = false;

  protected readonly step = computed<Step>(() => {
    const view = this.view();
    return typeof view === 'number' ? view : 1;
  });

  /** Natural-language step name for the live region (never a bare "Paso N" label). */
  protected readonly stepAnnouncement = computed(() => `Estás en: ${this.steps[this.step() - 1]}.`);

  protected readonly selectionComplete = computed(() => {
    const s = this.selection();
    return Boolean(s.dentistId && s.procedureId && s.date && s.time);
  });

  protected readonly draft = computed(() => {
    const selection = this.selection();
    const procedure = this.store.procedureById(selection.procedureId);
    return {
      ...selection,
      durationMinutes: procedure?.durationMinutes ?? 30,
      dentistName: this.store.dentistById(selection.dentistId)?.name ?? '',
      procedureName: procedure?.name ?? '',
      patientName: this.patient().name.trim(),
      patientPhone: this.patient().phone,
    };
  });

  /** What the ticket may show: nothing defaults, so its rows fall back to «Por definir». */
  protected readonly ticketDraft = computed(() => {
    const selection = this.selection();
    const procedure = this.store.procedureById(selection.procedureId);
    return {
      procedureName: procedure?.name ?? '',
      priceCop: procedure?.priceCop ?? null,
      durationMinutes: procedure?.durationMinutes ?? null,
      dentistName: this.store.dentistById(selection.dentistId)?.name ?? '',
      date: selection.date,
      time: selection.time,
    };
  });

  ngOnInit(): void {
    void this.store.ensureCatalogs();
    void this.applyPrefill();
  }

  /**
   * S3: the home page hands the chosen slot over as `/agendar?paso=2`. The selection is
   * re-checked against the API before opening step 2, because the slot may have been taken
   * while the visitor read the page; when it is gone, the flow starts at step 1 with the
   * same sentence a lost slot prints at confirmation.
   */
  private async applyPrefill(): Promise<void> {
    const query = this.route.snapshot.queryParamMap;
    if (query.get('paso') !== '2') return;
    const dentistId = query.get('odontologo') ?? '';
    const procedureId = query.get('procedimiento') ?? '';
    const date = query.get('fecha') ?? '';
    const time = query.get('hora') ?? '';
    if (!dentistId || !procedureId || !date || !time) return;
    await this.store.ensureCatalogs();
    if (!this.store.dentistById(dentistId) || !this.store.procedureById(procedureId)) return;
    try {
      const slots = await this.store.availability(dentistId, procedureId, date);
      if (!slots.includes(time)) {
        this.notice.set(CONFLICT_MESSAGE);
        return;
      }
    } catch {
      // The API could not confirm the slot: step 1 lets the visitor pick again.
      return;
    }
    this.selection.set({ dentistId, procedureId, date, time });
    this.view.set(2);
  }

  ngOnDestroy(): void {
    this.verificationGeneration++;
    this.stopTimers();
  }

  protected reminderText(appointment: Pick<Appointment, 'date' | 'time'>): string {
    return reminderInfo(appointment).text;
  }

  /** What the visitor chose, in one line, so step 2 never asks for data without context. */
  protected readonly selectionLine = computed(() => {
    const draft = this.draft();
    return [
      draft.procedureName,
      `${draft.durationMinutes} min`,
      draft.dentistName,
      formatDate(draft.date),
      formatTime(draft.time),
    ]
      .filter((part) => part.length > 0)
      .join(' · ');
  });

  protected onSelectionChange(next: SlotSelection): void {
    this.selection.set(next);
    if (this.notice()) this.notice.set(null);
  }

  /** Changing the phone discards any verification already in progress (S5). */
  protected onPatientChange(next: PatientData): void {
    const previous = normalizePhone(this.patient().phone);
    const updated = normalizePhone(next.phone);
    this.patient.set(next);
    if (previous === updated) return;
    if (this.verificationState() !== 'idle') {
      this.resetVerification();
    } else {
      // Typing the phone after a reload may find a token saved for that same number.
      this.restoreVerification(updated);
    }
  }

  protected onConsentChange(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.dataConsent.set(checked);
    if (checked) this.consentError.set(null);
  }

  protected goToStep2(): void {
    if (!this.selectionComplete()) {
      this.notice.set(INCOMPLETE_MESSAGE);
      return;
    }
    this.notice.set(null);
    this.goTo(2);
  }

  protected goToStep3(): void {
    const errors = validatePatient(this.patient());
    this.errors.set(errors);
    if (Object.keys(errors).length > 0) {
      this.focusFirstInvalidField();
      return;
    }
    this.view.set(3);
    this.restoreVerification(this.patient().phone);
    this.resumeVerification();
    this.scrollToTop();
  }

  /** Moves to another step and re-anchors focus (used by every "Atrás" and "Volver"). */
  protected goTo(view: Step): void {
    if (view < 3) this.pauseVerification();
    this.view.set(view);
    this.scrollToTop();
  }

  /** Puts the caret on the first rejected field so keyboard users land on the error. */
  private focusFirstInvalidField(): void {
    afterNextRender(() => {
      const field = this.host.nativeElement.querySelector('input[aria-invalid="true"]') as HTMLInputElement | null;
      field?.focus({ preventScroll: true });
    }, { injector: this.injector });
  }

  /** Starts the WhatsApp verification, opens the chat and polls until the token arrives. */
  protected async startVerification(): Promise<void> {
    if (this.verificationState() === 'starting' || this.verificationState() === 'pending') return;
    this.resetVerification();
    const generation = ++this.verificationGeneration;
    this.verificationState.set('starting');
    const phone = normalizePhone(this.patient().phone);
    try {
      const { verificationId, code, whatsappUrl, expiresAt } = await this.api.startPhoneVerification(phone);
      if (generation !== this.verificationGeneration) return;
      this.verificationId = verificationId;
      this.verifiedPhone = phone;
      this.verificationCode.set(code);
      this.whatsappUrl.set(whatsappUrl);
      const parsedExpiry = Date.parse(expiresAt);
      this.expiresAt = Number.isNaN(parsedExpiry) ? null : parsedExpiry;
      this.verificationState.set('pending');
      window.open(whatsappUrl, '_blank', 'noopener');
      this.startPolling();
    } catch (error) {
      if (generation !== this.verificationGeneration) return;
      this.verificationState.set('idle');
      this.requestError.set(this.startErrorMessage(error));
    }
  }

  private startPolling(): void {
    this.stopTimers();
    const generation = ++this.verificationGeneration;
    void this.pollToken(generation);
    this.pollTimer = setInterval(() => void this.pollToken(generation), POLL_INTERVAL_MS);
    if (this.expiresAt !== null) {
      const remaining = Math.max(this.expiresAt - Date.now(), 0);
      this.expiryTimer = setTimeout(() => this.expire(generation), remaining);
    }
  }

  private expire(generation: number): void {
    if (generation !== this.verificationGeneration || this.verificationState() !== 'pending') return;
    this.stopTimers();
    this.verificationError.set(CODE_ERRORS['CODE_EXPIRED']);
    this.verificationState.set('retry');
  }

  /** Polls the token endpoint; 409 VERIFICATION_PENDING and transient failures keep waiting. */
  private async pollToken(generation: number): Promise<void> {
    if (generation !== this.verificationGeneration) return;
    if (this.verificationState() !== 'pending' || !this.verificationId || this.pollInFlight) return;
    if (this.expiresAt !== null && Date.now() >= this.expiresAt) {
      this.expire(generation);
      return;
    }
    this.pollInFlight = true;
    try {
      const { verificationToken, activeAppointment } = await this.api.exchangeVerificationToken(
        this.verificationId,
      );
      if (generation !== this.verificationGeneration) return;
      this.verificationToken = verificationToken;
      this.stopTimers();
      this.persistVerification();
      this.verificationState.set('verified');
      this.armVerifiedExpiry();
      // CP-RF07-06: the number is proven, so it is safe to say at once that it already has an
      // appointment, instead of letting the patient find out only when confirming.
      if (activeAppointment) this.view.set('blocked');
    } catch (error) {
      if (generation !== this.verificationGeneration) return;
      if (error instanceof ApiError && error.code && CODE_ERRORS[error.code]) {
        this.stopTimers();
        this.verificationError.set(CODE_ERRORS[error.code]);
        this.verificationState.set('retry');
      }
    } finally {
      this.pollInFlight = false;
    }
  }

  private stopTimers(): void {
    if (this.pollTimer !== null) clearInterval(this.pollTimer);
    if (this.expiryTimer !== null) clearTimeout(this.expiryTimer);
    this.pollTimer = null;
    this.expiryTimer = null;
  }

  /** Stops waiting without discarding the verification: the visitor may come back. */
  private pauseVerification(): void {
    this.stopTimers();
  }

  /** Re-arms polling or the token expiry when the visitor returns to step 3. */
  private resumeVerification(): void {
    if (this.verificationState() === 'pending') {
      if (this.expiresAt !== null && Date.now() >= this.expiresAt) {
        this.expire(this.verificationGeneration);
        return;
      }
      this.startPolling();
    } else if (this.verificationState() === 'verified') {
      this.armVerifiedExpiry();
    }
  }

  /** Keeps the token across a reload, but only for the phone that earned it. */
  private persistVerification(): void {
    const phone = this.verifiedPhone;
    const token = this.verificationToken;
    if (!phone || !token) return;
    const expiresAt = Date.now() + VERIFICATION_TOKEN_TTL_MS;
    this.verifiedUntil = expiresAt;
    try {
      const stored: StoredVerification = { phone: normalizePhone(phone), token, expiresAt };
      sessionStorage.setItem(VERIFICATION_STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Storage may be unavailable; the in-memory token still completes the booking.
    }
  }

  private readStoredVerification(): StoredVerification | null {
    try {
      const raw = sessionStorage.getItem(VERIFICATION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<StoredVerification>;
      if (
        typeof parsed.phone !== 'string' ||
        typeof parsed.token !== 'string' ||
        typeof parsed.expiresAt !== 'number'
      ) {
        return null;
      }
      return { phone: parsed.phone, token: parsed.token, expiresAt: parsed.expiresAt };
    } catch {
      return null;
    }
  }

  private clearStoredVerification(): void {
    try {
      sessionStorage.removeItem(VERIFICATION_STORAGE_KEY);
    } catch {
      // Nothing to remove when storage is unavailable.
    }
  }

  private restoreVerification(phone: string): void {
    if (this.verificationState() !== 'idle') return;
    const normalized = normalizePhone(phone);
    if (!normalized) return;
    const stored = this.readStoredVerification();
    if (!stored || stored.phone !== normalized) return;
    if (Date.now() >= stored.expiresAt) {
      this.clearStoredVerification();
      return;
    }
    this.verificationToken = stored.token;
    this.verifiedPhone = normalized;
    this.verifiedUntil = stored.expiresAt;
    this.verificationState.set('verified');
    this.armVerifiedExpiry();
  }

  private armVerifiedExpiry(): void {
    if (this.expiryTimer !== null) clearTimeout(this.expiryTimer);
    const remaining = this.verifiedUntil === null ? 0 : this.verifiedUntil - Date.now();
    if (remaining <= 0) {
      this.expireVerified();
      return;
    }
    this.expiryTimer = setTimeout(() => this.expireVerified(), remaining);
  }

  private expireVerified(): void {
    if (this.verificationState() !== 'verified') return;
    this.stopTimers();
    this.verificationToken = null;
    this.verifiedPhone = null;
    this.verifiedUntil = null;
    this.clearStoredVerification();
    this.verificationError.set(VERIFICATION_EXPIRED_MESSAGE);
    this.verificationState.set('retry');
  }

  protected async confirm(): Promise<void> {
    if (!this.dataConsent()) {
      this.consentError.set(CONSENT_MESSAGE);
      afterNextRender(
        () =>
          (this.host.nativeElement.querySelector('#booking-consent') as HTMLInputElement | null)?.focus({
            preventScroll: true,
          }),
        { injector: this.injector },
      );
      return;
    }
    if (this.saving() || this.verificationState() !== 'verified') return;
    const phone = normalizePhone(this.patient().phone);
    if (this.verifiedPhone !== phone || !this.verificationToken) {
      this.resetVerification();
      this.verificationError.set(PHONE_NOT_VERIFIED_MESSAGE);
      this.verificationState.set('retry');
      return;
    }
    this.saving.set(true);
    this.bookingError.set(null);
    try {
      // The store owns the booking call and the conflict mapping; the flow adds the token.
      const result = await this.store.createAppointment({
        patientName: this.patient().name.trim(),
        patientPhone: phone,
        dentistId: this.selection().dentistId,
        procedureId: this.selection().procedureId,
        date: this.selection().date,
        time: this.selection().time,
        origin: 'Web',
        verificationToken: this.verificationToken,
        dataConsent: true,
      });
      if (result.ok) {
        this.created.set(result.appointment);
        this.stopTimers();
        this.verifiedUntil = null;
        this.clearStoredVerification();
        this.view.set('success');
      } else if (result.reason === 'cita-activa') {
        this.view.set('blocked');
      } else if (result.reason === 'rechazada') {
        // RF19: the server's sentence explains the plan limit as-is.
        this.bookingError.set(result.message);
      } else if (result.reason === 'fuera-de-horario') {
        // The server already names the weekday and the clinic's real windows in the
        // rejection, so the visitor reads the reason instead of a taken-slot claim.
        this.notice.set(result.message);
        this.selection.update((s) => ({ ...s, time: '' }));
        this.view.set(1);
      } else if (result.reason === 'cerrado') {
        // A closed weekday has no valid hour at all, so the day goes with the hour and
        // the visitor starts over from step 1 with the server's own sentence.
        this.notice.set(result.message);
        this.selection.update((s) => ({ ...s, date: '', time: '' }));
        this.view.set(1);
      } else {
        this.notice.set(CONFLICT_MESSAGE);
        this.selection.update((s) => ({ ...s, time: '' }));
        this.view.set(1);
      }
    } catch (error) {
      this.handleBookingError(error);
    } finally {
      this.saving.set(false);
    }
    this.scrollToTop();
  }

  /** The backend rejected the token at booking time: ask for a new code (S4). */
  private handleBookingError(error: unknown): void {
    if (error instanceof ApiError && error.code === 'PHONE_NOT_VERIFIED') {
      this.verificationToken = null;
      this.verifiedUntil = null;
      this.clearStoredVerification();
      this.verificationError.set(PHONE_NOT_VERIFIED_MESSAGE);
      this.verificationState.set('retry');
      return;
    }
    this.bookingError.set(SAVE_ERROR_MESSAGE);
  }

  /** S1/S2 failures keep the spec messages; any other API detail (503) is shown as-is. */
  private startErrorMessage(error: unknown): string {
    if (error instanceof ApiError) {
      if (error.code && REQUEST_ERRORS[error.code]) return REQUEST_ERRORS[error.code];
      if (error.message) return error.message;
    }
    return START_ERROR_MESSAGE;
  }

  /** Leaving step 3, changing the phone or a failed token discards the whole verification (S5). */
  private resetVerification(): void {
    this.verificationGeneration++;
    this.stopTimers();
    this.pollInFlight = false;
    this.verificationState.set('idle');
    this.verificationCode.set('');
    this.whatsappUrl.set(null);
    this.verificationError.set(null);
    this.requestError.set(null);
    this.bookingError.set(null);
    this.verificationId = null;
    this.verificationToken = null;
    this.verifiedPhone = null;
    this.expiresAt = null;
    this.verifiedUntil = null;
    this.clearStoredVerification();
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
