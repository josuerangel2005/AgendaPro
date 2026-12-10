import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { LucideExternalLink } from '@lucide/angular';
import { ApiError } from '../../../core/api/api-error';
import { ClinicApi } from '../../../core/api/clinic-api';
import {
  ClinicEmailDto,
  ClinicEmailPayload,
  ClinicWhatsAppDto,
  ClinicWhatsAppPayload,
  ClinicPlan,
  ClinicMetricsDto,
  CreateClinicPayload,
  PlatformClinicDto,
} from '../../../core/api/api.types';
import { formatDate, formatDateTimeInZone } from '../../../core/domain/dates';
import { AlertMessage } from '../../../shared/ui/alert-message';
import { BigButton } from '../../../shared/ui/big-button';
import { TextField } from '../../../shared/ui/field';
import { Modal } from '../../../shared/ui/modal';
import { ClinicCreateForm } from '../components/clinic-create-form';
import { ClinicStaffSection } from '../components/clinic-staff-section';
import { ClinicEmailForm } from '../components/clinic-email-form';
import { ClinicWhatsAppForm } from '../components/clinic-whatsapp-form';
import { WhatsAppConnectPanel } from '../../../shared/ui/whatsapp-connect-panel';
import { PAGE_HOST, clinicSiteUrl } from '../platform-host';

const LOAD_ERROR = 'No pudimos cargar las clínicas. Intenta de nuevo.';
const DOMAIN_SAVED = 'Guardamos el dominio propio de la clínica.';
const DOMAIN_CLEARED = 'Quitamos el dominio propio de la clínica.';

/**
 * Platform administration of the clinics (S8): the list, the creation of a clinic with
 * its first auxiliary, activating and deactivating, the custom domain, the WhatsApp
 * credentials and the SMTP mailbox identity mail leaves through (S4).
 *
 * The page never keeps a WhatsApp token nor an application password: each form is the
 * only place its secret is typed, it is sent once and the answer of the backend has no
 * secret field, so the summaries below can only show the visible configuration.
 */
@Component({
  selector: 'app-platform-clinics-page',
  imports: [
    ClinicCreateForm,
    ClinicWhatsAppForm,
    WhatsAppConnectPanel,
    ClinicEmailForm,
    ClinicStaffSection,
    TextField,
    BigButton,
    AlertMessage,
    Modal,
    LucideExternalLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div class="flex min-w-0 flex-col gap-2">
        <h1 class="page-title">Clínicas de la plataforma</h1>
        <p class="page-subtitle text-pretty">
          Cada clínica tiene su propio sitio, su horario y su cuenta de WhatsApp.
        </p>
        @if (!loading() && !loadError() && clinics().length > 0) {
          <p class="text-sm text-muted-foreground" role="status">{{ summary() }}</p>
        }
      </div>
      @if (!loading() && !loadError() && !creating() && clinics().length > 0) {
        <button
          type="button"
          appBigButton
          size="md"
          id="nueva-clinica"
          [disabled]="busy()"
          (click)="toggleCreate()"
        >
          Nueva clínica
        </button>
      }
    </div>

    @if (loading()) {
      <div class="flex flex-col gap-4" role="status" aria-live="polite">
        <span class="sr-only">Cargando las clínicas…</span>
        @for (row of [1, 2, 3]; track row) {
          <div class="card flex flex-col gap-3" aria-hidden="true">
            <div class="h-5 w-48 animate-pulse rounded bg-muted"></div>
            <div class="h-4 w-72 max-w-full animate-pulse rounded bg-muted"></div>
            <div class="h-10 w-56 max-w-full animate-pulse rounded bg-muted"></div>
          </div>
        }
      </div>
    } @else if (loadError(); as message) {
      <div class="card flex flex-col gap-4">
        <p appAlertMessage>{{ message }}</p>
        <div>
          <button type="button" appBigButton size="md" (click)="load()">Reintentar</button>
        </div>
      </div>
    } @else {
      @if (notice(); as message) {
        <p
          role="status"
          class="rounded-md border border-border bg-secondary px-4 py-3 text-sm text-foreground"
        >
          {{ message }}
        </p>
      }

      @if (creating()) {
        <app-clinic-create-form
          [saving]="saving()"
          [submitError]="createError()"
          (submitForm)="create($event)"
          (cancelForm)="cancelCreate()"
        />
      }

      @if (clinics().length === 0 && !creating()) {
        <div class="card flex flex-col items-start gap-3">
          <h2 class="card-title">Aún no hay clínicas</h2>
          <p class="text-sm text-muted-foreground text-pretty">
            Crea la primera clínica para que tenga su sitio, su horario y su cuenta de WhatsApp.
          </p>
          <button
            type="button"
            appBigButton
            size="md"
            id="nueva-clinica-vacia"
            [disabled]="busy()"
            (click)="toggleCreate()"
          >
            Nueva clínica
          </button>
        </div>
      }

      @if (clinics().length > 0) {
        <ul class="flex flex-col gap-4" aria-label="Clínicas de la plataforma">
          @for (clinic of clinics(); track clinic.id) {
            <li
              class="card flex flex-col gap-4"
              [attr.data-clinica]="clinic.slug"
              [attr.aria-busy]="busyClinic() === clinic.id ? 'true' : null"
            >
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="flex min-w-0 flex-1 flex-col gap-2">
                  <div class="flex flex-wrap items-center gap-2">
                    <h2 class="card-title min-w-0 break-words">{{ clinic.name || clinic.slug }}</h2>
                    <span [class]="statusClass(clinic)">
                      {{ statusLabel(clinic) }}
                    </span>
                  </div>
                  <div
                    class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground"
                  >
                    <span class="whitespace-nowrap">{{ clinic.slug }}</span>
                    <span aria-hidden="true">·</span>
                    <span class="whitespace-nowrap">{{
                      clinic.customDomain ?? 'Sin dominio propio'
                    }}</span>
                    <span aria-hidden="true">·</span>
                    <span class="whitespace-nowrap">{{ planLabel(clinic) }}</span>
                  </div>
                </div>
              @if (metricsFor(clinic.id); as clinicMetrics) {
                <dl
                  class="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2"
                  [attr.aria-label]="'Métricas de ' + clinic.name"
                >
                  <div class="flex justify-between gap-3 sm:flex-col sm:gap-0">
                    <dt class="text-muted-foreground">Citas este mes</dt>
                    <dd class="font-medium">{{ clinicMetrics.appointmentsThisMonth }}</dd>
                  </div>
                  <div class="flex justify-between gap-3 sm:flex-col sm:gap-0">
                    <dt class="text-muted-foreground">Pacientes</dt>
                    <dd class="font-medium">{{ clinicMetrics.patients }}</dd>
                  </div>
                  <div class="flex justify-between gap-3 sm:flex-col sm:gap-0">
                    <dt class="text-muted-foreground">Odontólogos activos</dt>
                    <dd class="font-medium">{{ clinicMetrics.activeDentists }}</dd>
                  </div>
                  <div class="flex justify-between gap-3 sm:flex-col sm:gap-0">
                    <dt class="text-muted-foreground">Recordatorios enviados (30 días)</dt>
                    <dd class="font-medium">{{ clinicMetrics.remindersSent30d }}</dd>
                  </div>
                  <div class="flex justify-between gap-3 sm:flex-col sm:gap-0">
                    <dt class="text-muted-foreground">Recordatorios fallidos (30 días)</dt>
                    <dd class="font-medium">{{ clinicMetrics.remindersFailed30d }}</dd>
                  </div>
                  <div class="flex justify-between gap-3 sm:flex-col sm:gap-0">
                    <dt class="text-muted-foreground">Último acceso del personal</dt>
                    <dd class="font-medium">{{ lastLoginLabel(clinic) }}</dd>
                  </div>
                </dl>
              }
                @if (!clinic.deletedAt) {
                  <div class="flex w-full flex-wrap gap-2 sm:w-auto sm:justify-end">
                  @if (siteUrl(clinic); as href) {
                    <a
                      [href]="href"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="btn-quiet min-h-11 px-3"
                      [id]="'visitar-' + clinic.id"
                      [attr.aria-label]="
                        'Visitar sitio de ' + clinic.name + ' (se abre en una pestaña nueva)'
                      "
                    >
                      <svg lucideExternalLink class="size-4" aria-hidden="true"></svg>
                      Visitar sitio
                    </a>
                  }
                  <button
                    type="button"
                    class="btn-quiet min-h-11 px-3"
                    [id]="'activacion-' + clinic.id"
                    [disabled]="busy()"
                    (click)="setActive(clinic)"
                  >
                    {{ clinic.active ? 'Desactivar' : 'Activar' }}
                  </button>
                  <button
                    type="button"
                    class="btn-quiet min-h-11 px-3"
                    [id]="'gestionar-' + clinic.id"
                    [attr.aria-expanded]="isManaging(clinic.id)"
                    [attr.aria-controls]="'acciones-' + clinic.id"
                    [disabled]="busy()"
                    (click)="toggleManaging(clinic.id)"
                  >
                    Gestionar
                  </button>
                  </div>
                }
              </div>

              @if (actionErrorFor(clinic.id); as message) {
                <p appAlertMessage>{{ message }}</p>
              }

              @if (!clinic.deletedAt && isManaging(clinic.id)) {
                <div
                  [id]="'acciones-' + clinic.id"
                  class="flex flex-wrap gap-2 border-t border-border pt-4"
                >
                  <button
                    type="button"
                    class="btn-quiet min-h-11 px-3"
                    [id]="'dominio-accion-' + clinic.id"
                    [attr.aria-expanded]="domainFor() === clinic.id"
                    [attr.aria-controls]="'dominio-panel-' + clinic.id"
                    [disabled]="busy()"
                    (click)="openDomain(clinic)"
                  >
                    Dominio propio
                  </button>
                  <button
                    type="button"
                    class="btn-quiet min-h-11 px-3"
                    [id]="'plan-accion-' + clinic.id"
                    [attr.aria-expanded]="planFor() === clinic.id"
                    [attr.aria-controls]="'plan-panel-' + clinic.id"
                    [disabled]="busy()"
                    (click)="openPlan(clinic)"
                  >
                    Cambiar plan
                  </button>
                  <button
                    type="button"
                    class="btn-quiet min-h-11 px-3"
                    [id]="'whatsapp-accion-' + clinic.id"
                    [attr.aria-expanded]="whatsAppFor() === clinic.id"
                    [attr.aria-controls]="'whatsapp-form-' + clinic.id"
                    [disabled]="busy()"
                    (click)="openWhatsApp(clinic)"
                  >
                    Credenciales de WhatsApp
                  </button>
                  <button
                    type="button"
                    class="btn-quiet min-h-11 px-3"
                    [id]="'correo-accion-' + clinic.id"
                    [attr.aria-expanded]="emailFor() === clinic.id"
                    [attr.aria-controls]="'correo-form-' + clinic.id"
                    [disabled]="busy()"
                    (click)="openEmail(clinic)"
                  >
                    Credenciales de correo
                  </button>
                  <button
                    type="button"
                    class="btn-quiet min-h-11 px-3"
                    [id]="'invitacion-accion-' + clinic.id"
                    [disabled]="busy()"
                    (click)="resendInvitation(clinic)"
                  >
                    Reenviar invitación
                  </button>
                  @if (!clinic.active) {
                    <button
                      type="button"
                      class="btn-quiet min-h-11 px-3"
                      [id]="'exportar-' + clinic.id"
                      [disabled]="busy()"
                      (click)="exportClinic(clinic)"
                    >
                      Exportar datos
                    </button>
                    <button
                      type="button"
                      class="btn-quiet min-h-11 px-3"
                      [id]="'eliminar-accion-' + clinic.id"
                      [disabled]="busy()"
                      (click)="openDelete(clinic)"
                    >
                      Eliminar clínica
                    </button>
                  }
                </div>
              }

              @if (!clinic.deletedAt && isManaging(clinic.id)) {
                <app-clinic-staff-section [clinicId]="clinic.id" />
              }

              @if (domainFor() === clinic.id) {
                <div
                  [id]="'dominio-panel-' + clinic.id"
                  class="flex flex-col gap-3 sm:flex-row sm:items-end"
                >
                  <app-text-field
                    [fieldId]="'dominio-' + clinic.id"
                    label="Dominio propio"
                    placeholder="www.miclinica.com"
                    hint="Solo el nombre del dominio, sin https ni rutas."
                    autocomplete="off"
                    inputClass="sm:w-80"
                    [value]="domainDraft()"
                    (valueChange)="domainDraft.set($event)"
                  />
                  <div class="flex flex-wrap gap-2">
                    <button
                      type="button"
                      appBigButton
                      size="md"
                      [disabled]="busy()"
                      (click)="saveDomain(clinic)"
                    >
                      Guardar dominio
                    </button>
                    <button
                      type="button"
                      appBigButton
                      size="md"
                      variant="ghost"
                      [disabled]="busy()"
                      (click)="closeDomain(clinic)"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              }

              @if (planFor() === clinic.id) {
                <div [id]="'plan-panel-' + clinic.id" class="flex flex-col gap-3">
                  <fieldset class="flex flex-col gap-2">
                    <legend class="text-sm font-medium text-foreground">Plan de la clínica</legend>
                    <div class="flex flex-wrap gap-4">
                      <label class="flex items-center gap-2 text-sm text-foreground">
                        <input
                          type="radio"
                          [id]="'plan-gratis-' + clinic.id"
                          [name]="'plan-' + clinic.id"
                          [checked]="planDraft() === 'GRATIS'"
                          (change)="planDraft.set('GRATIS')"
                        />
                        Gratis
                      </label>
                      <label class="flex items-center gap-2 text-sm text-foreground">
                        <input
                          type="radio"
                          [id]="'plan-pro-' + clinic.id"
                          [name]="'plan-' + clinic.id"
                          [checked]="planDraft() === 'PRO'"
                          (change)="planDraft.set('PRO')"
                        />
                        Pro
                      </label>
                    </div>
                  </fieldset>
                  <label class="flex flex-col gap-1.5 text-sm font-medium text-foreground">
                    Vence el
                    <input
                      type="date"
                      class="field w-full sm:w-56"
                      [id]="'plan-vencimiento-' + clinic.id"
                      [value]="planExpiry()"
                      [disabled]="planDraft() === 'GRATIS'"
                      (input)="planExpiry.set($any($event.target).value)"
                    />
                  </label>
                  <p class="text-sm text-muted-foreground text-pretty">
                    Sin fecha, el plan Pro no vence. El plan Gratis no usa fecha de vencimiento.
                  </p>
                  <div class="flex flex-wrap gap-2">
                    <button
                      type="button"
                      appBigButton
                      size="md"
                      [disabled]="busy()"
                      (click)="savePlan(clinic)"
                    >
                      Guardar plan
                    </button>
                    <button
                      type="button"
                      appBigButton
                      size="md"
                      variant="ghost"
                      [disabled]="busy()"
                      (click)="cancelPlan(clinic)"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              }

              @if (whatsAppFor() === clinic.id) {
                <div [id]="'whatsapp-form-' + clinic.id" class="flex flex-col gap-4">
                  <app-whatsapp-connect-panel mode="platform" [clinicId]="clinic.id" />
                  <app-clinic-whatsapp-form
                    [clinicName]="clinic.name"
                    [saving]="busyClinic() === clinic.id"
                    [submitError]="whatsAppError()"
                    (submitForm)="saveWhatsApp(clinic, $event)"
                    (cancelForm)="cancelWhatsApp(clinic)"
                  />
                </div>
              } @else if (credentialsOf(clinic.id); as saved) {
                <p class="text-sm text-muted-foreground text-pretty">
                  {{ credentialsLine(saved) }}
                </p>
              }

              @if (emailFor() === clinic.id) {
                <div [id]="'correo-form-' + clinic.id">
                  <app-clinic-email-form
                    [clinicName]="clinic.name"
                    [saving]="busyClinic() === clinic.id"
                    [submitError]="emailError()"
                    (submitForm)="saveEmail(clinic, $event)"
                    (cancelForm)="cancelEmail(clinic)"
                  />
                </div>
              } @else if (emailOf(clinic.id); as savedEmail) {
                <p class="text-sm text-muted-foreground text-pretty">{{ emailLine(savedEmail) }}</p>
              }

              @if (deletingFor() === clinic.id) {
                <app-modal
                  [open]="true"
                  (closed)="cancelDelete(clinic)"
                  title="Eliminar clínica"
                  size="sm"
                >
                  <div class="flex flex-col gap-4">
                    <p class="text-sm text-muted-foreground text-pretty">
                      Esta acción es irreversible: se borra todo el contenido de la clínica y no se
                      puede deshacer. Descarga el respaldo con «Exportar datos» antes de continuar.
                    </p>
                    @if (deleteError(); as message) {
                      <p appAlertMessage>{{ message }}</p>
                    }
                    <app-text-field
                      [fieldId]="'eliminar-slug-' + clinic.id"
                      label="Escribe el slug de la clínica para confirmar"
                      [placeholder]="clinic.slug"
                      autocomplete="off"
                      [value]="deleteDraft()"
                      (valueChange)="deleteDraft.set($event)"
                    />
                    <div class="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        appBigButton
                        size="md"
                        variant="ghost"
                        [disabled]="busy()"
                        (click)="cancelDelete(clinic)"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        appBigButton
                        size="md"
                        variant="danger"
                        [id]="'eliminar-confirmar-' + clinic.id"
                        [disabled]="busy() || !canDelete(clinic)"
                        (click)="deleteClinic(clinic)"
                      >
                        Eliminar definitivamente
                      </button>
                    </div>
                  </div>
                </app-modal>
              }
            </li>
          }
        </ul>
      }
    }
  `,
})
export class PlatformClinicsPage implements OnInit {
  private readonly api = inject(ClinicApi);
  private readonly host = inject(PAGE_HOST);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly clinics = signal<PlatformClinicDto[]>([]);
  /** RNF08: usage counters per clinic, loaded after the list and tolerant to failures. */
  private readonly metrics = signal<ReadonlyMap<number, ClinicMetricsDto>>(new Map());
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  /** Set while the create form is open. */
  protected readonly creating = signal(false);
  protected readonly saving = signal(false);
  protected readonly createError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  /** Clinic whose row is waiting for the backend; the other rows stay usable. */
  protected readonly busyClinic = signal<number | null>(null);
  /** One error per clinic, so a failure never paints every row. */
  private readonly actionErrors = signal<ReadonlyMap<number, string>>(new Map());
  /** Clinics whose secondary actions are disclosed. */
  private readonly managing = signal<ReadonlySet<number>>(new Set());
  /** Clinic whose custom-domain input is open, and what is typed in it. */
  protected readonly domainFor = signal<number | null>(null);
  protected readonly domainDraft = signal('');
  /** Clinic whose plan panel is open, the plan being chosen and its expiry date. */
  protected readonly planFor = signal<number | null>(null);
  protected readonly planDraft = signal<ClinicPlan>('GRATIS');
  protected readonly planExpiry = signal('');
  /** Clinic whose WhatsApp form is open, with the error of its last save, if any. */
  protected readonly whatsAppFor = signal<number | null>(null);
  protected readonly whatsAppError = signal<string | null>(null);
  /** Credentials as the backend answered them: the token is not part of them. */
  private readonly credentials = signal<ReadonlyMap<number, ClinicWhatsAppDto>>(new Map());
  /** Clinic whose SMTP form is open, with the error of its last save, if any (S4). */
  protected readonly emailFor = signal<number | null>(null);
  protected readonly emailError = signal<string | null>(null);
  /** Mailbox as the backend answered it: the application password is not part of it. */
  private readonly mailboxes = signal<ReadonlyMap<number, ClinicEmailDto>>(new Map());
  /** Clinic whose delete confirmation is open, what is typed in it and its last error. */
  protected readonly deletingFor = signal<number | null>(null);
  protected readonly deleteDraft = signal('');
  protected readonly deleteError = signal<string | null>(null);

  protected readonly summary = computed(() => {
    const clinics = this.clinics().filter((clinic) => !clinic.deletedAt);
    const active = clinics.filter((clinic) => clinic.active).length;
    return (
      `${clinics.length} ${clinics.length === 1 ? 'clínica' : 'clínicas'} · ` +
      `${active} ${active === 1 ? 'activa' : 'activas'}`
    );
  });

  protected readonly busy = computed(() => this.saving() || this.busyClinic() !== null);

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const clinics = await this.api.platformClinics();
      this.clinics.set(clinics);
      void this.loadMetrics(clinics);
    } catch {
      this.loadError.set(LOAD_ERROR);
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * RNF08: the counters are a secondary read, so one failed clinic must not break the
   * panel: the card simply omits its metrics instead of showing an error.
   */
  private async loadMetrics(clinics: PlatformClinicDto[]): Promise<void> {
    const entries = await Promise.all(
      clinics.map(async (clinic): Promise<[number, ClinicMetricsDto] | null> => {
        try {
          return [clinic.id, await this.api.platformClinicMetrics(clinic.id)];
        } catch {
          return null;
        }
      }),
    );
    this.metrics.set(new Map(entries.filter((entry) => entry !== null)));
  }

  protected metricsFor(id: number): ClinicMetricsDto | null {
    return this.metrics().get(id) ?? null;
  }

  protected lastLoginLabel(clinic: PlatformClinicDto): string {
    const metrics = this.metricsFor(clinic.id);
    return metrics?.lastStaffLoginAt
      ? formatDateTimeInZone(metrics.lastStaffLoginAt, clinic.timeZone)
      : 'Sin accesos';
  }

  protected toggleCreate(): void {
    if (this.saving()) return;
    this.createError.set(null);
    this.notice.set(null);
    if (this.creating()) {
      this.cancelCreate();
      return;
    }
    this.creating.set(true);
    this.focusLater('#nueva-slug');
  }

  /**
   * «Cancelar» of the create form: closes it without calling the API. The form is
   * destroyed, so whatever was typed is dropped and reopening «Nueva clínica» starts
   * empty instead of resuming the abandoned draft.
   */
  protected cancelCreate(): void {
    if (this.saving()) return;
    this.createError.set(null);
    this.creating.set(false);
    this.focusLater('#nueva-clinica, #nueva-clinica-vacia');
  }

  protected async create(payload: CreateClinicPayload): Promise<void> {
    if (this.busy()) return;
    this.saving.set(true);
    this.createError.set(null);
    this.notice.set(null);
    try {
      const created = await this.api.createClinic(payload);
      this.clinics.update((clinics) => [...clinics, created]);
      this.creating.set(false);
      this.notice.set(this.createdMessage(created));
      this.focusLater('#nueva-clinica, #nueva-clinica-vacia');
    } catch (caught) {
      this.createError.set(this.messageOf(caught));
    } finally {
      this.saving.set(false);
    }
  }

  protected async setActive(clinic: PlatformClinicDto): Promise<void> {
    await this.change(clinic, () => this.api.setClinicActive(clinic.id, !clinic.active));
  }

  /**
   * Reissues the confirmation link of the clinic's pending first auxiliary (S5). It is the
   * only way back for a clinic whose invitation failed to leave or expired: the staff resend
   * needs a signed-in auxiliary, and a new clinic only has the pending one.
   */
  protected async resendInvitation(clinic: PlatformClinicDto): Promise<void> {
    await this.runForClinic(
      clinic,
      () => this.api.resendAssistantVerification(clinic.id),
      () => this.notice.set(`Reenviamos la invitación al auxiliar de ${clinic.name}.`),
    );
  }

  protected openDomain(clinic: PlatformClinicDto): void {
    this.openManagement(clinic.id);
    this.closeOtherForms(clinic.id);
    this.notice.set(null);
    this.domainFor.set(clinic.id);
    this.domainDraft.set(clinic.customDomain ?? '');
    this.focusLater(`#dominio-${clinic.id}`);
  }

  protected closeDomain(clinic: PlatformClinicDto): void {
    this.domainFor.set(null);
    this.domainDraft.set('');
    this.focusLater(`#dominio-accion-${clinic.id}`);
  }

  protected async saveDomain(clinic: PlatformClinicDto): Promise<void> {
    const domain = this.domainDraft().trim();
    const changed = await this.change(clinic, () => this.api.setClinicDomain(clinic.id, domain));
    if (changed) {
      const updated = this.clinics().find((entry) => entry.id === clinic.id) ?? clinic;
      this.closeDomain(clinic);
      this.notice.set(this.domainMessage(domain, updated));
    }
  }

  protected planLabel(clinic: PlatformClinicDto): string {
    const plan = clinic.plan === 'PRO' ? 'Pro' : 'Gratis';
    if (clinic.plan === 'PRO' && clinic.planExpiresOn) {
      return `Plan: ${plan} · Vence el ${formatDate(clinic.planExpiresOn)}`;
    }
    return `Plan: ${plan}`;
  }

  protected openPlan(clinic: PlatformClinicDto): void {
    this.openManagement(clinic.id);
    this.closeOtherForms(clinic.id);
    this.notice.set(null);
    this.planFor.set(clinic.id);
    this.planDraft.set(clinic.plan);
    this.planExpiry.set(clinic.planExpiresOn ?? '');
    this.focusLater(`#plan-gratis-${clinic.id}`);
  }

  protected cancelPlan(clinic: PlatformClinicDto): void {
    this.planFor.set(null);
    this.planDraft.set('GRATIS');
    this.planExpiry.set('');
    this.focusLater(`#plan-accion-${clinic.id}`);
  }

  protected async savePlan(clinic: PlatformClinicDto): Promise<void> {
    const plan = this.planDraft();
    const expiresOn = plan === 'PRO' && this.planExpiry() ? this.planExpiry() : null;
    const changed = await this.change(clinic, () =>
      this.api.setClinicPlan(clinic.id, { plan, expiresOn }),
    );
    if (changed) {
      this.planFor.set(null);
      this.planDraft.set('GRATIS');
      this.planExpiry.set('');
      this.notice.set('Actualizamos el plan de la clínica.');
      this.focusLater(`#plan-accion-${clinic.id}`);
    }
  }

  protected openWhatsApp(clinic: PlatformClinicDto): void {
    this.openManagement(clinic.id);
    this.closeOtherForms(clinic.id);
    this.notice.set(null);
    this.whatsAppError.set(null);
    this.whatsAppFor.set(clinic.id);
    this.focusLater('#whatsapp-numero-id');
  }

  protected cancelWhatsApp(clinic: PlatformClinicDto): void {
    this.whatsAppFor.set(null);
    this.whatsAppError.set(null);
    this.focusLater(`#whatsapp-accion-${clinic.id}`);
  }

  protected async saveWhatsApp(
    clinic: PlatformClinicDto,
    payload: ClinicWhatsAppPayload,
  ): Promise<void> {
    await this.runForClinic(
      clinic,
      () => this.api.saveClinicWhatsApp(clinic.id, payload),
      (saved) => {
        this.credentials.update((credentials) => new Map(credentials).set(clinic.id, saved));
        // The form is unmounted with the credentials it held, including the typed token.
        this.whatsAppFor.set(null);
        this.notice.set(
          `Guardamos las credenciales de WhatsApp de ${clinic.name}. El token no se vuelve a mostrar.`,
        );
        this.focusLater(`#whatsapp-accion-${clinic.id}`);
      },
      (message) => this.whatsAppError.set(message),
    );
  }

  protected credentialsOf(id: number): ClinicWhatsAppDto | null {
    return this.credentials().get(id) ?? null;
  }

  /** What the platform may read back: never the token, only how the account is set up. */
  protected credentialsLine(saved: ClinicWhatsAppDto): string {
    const confirmation = saved.confirmationTemplate
      ? `confirmación ${saved.confirmationTemplate}`
      : 'confirmación sin configurar';
    return (
      `WhatsApp: ${saved.businessNumber} · número ${saved.phoneNumberId} · ` +
      `plantilla de recordatorio ${saved.reminderTemplate} · ${confirmation} ` +
      `(${saved.templateLanguage}). El token no se vuelve a mostrar.`
    );
  }

  protected openEmail(clinic: PlatformClinicDto): void {
    this.openManagement(clinic.id);
    this.closeOtherForms(clinic.id);
    this.notice.set(null);
    this.emailError.set(null);
    this.emailFor.set(clinic.id);
    this.focusLater('#correo-servidor');
  }

  protected cancelEmail(clinic: PlatformClinicDto): void {
    this.emailFor.set(null);
    this.emailError.set(null);
    this.focusLater(`#correo-accion-${clinic.id}`);
  }

  protected async saveEmail(clinic: PlatformClinicDto, payload: ClinicEmailPayload): Promise<void> {
    await this.runForClinic(
      clinic,
      () => this.api.saveClinicEmail(clinic.id, payload),
      (saved) => {
        this.mailboxes.update((mailboxes) => new Map(mailboxes).set(clinic.id, saved));
        // The form is unmounted with the credentials it held, including the typed secret.
        this.emailFor.set(null);
        this.notice.set(
          `Guardamos las credenciales de correo de ${clinic.name}. El secreto no se vuelve a mostrar.`,
        );
        this.focusLater(`#correo-accion-${clinic.id}`);
      },
      (message) => this.emailError.set(message),
    );
  }

  protected emailOf(id: number): ClinicEmailDto | null {
    return this.mailboxes().get(id) ?? null;
  }

  /** What the platform may read back: never the secret, only the mailbox it configured. */
  protected emailLine(saved: ClinicEmailDto): string {
    const sender = saved.senderName ? `${saved.senderName} <${saved.sender}>` : saved.sender;
    return `Correo: ${sender} · ${saved.host}:${saved.port}. El secreto no se vuelve a mostrar.`;
  }

  /** Opens the typed-slug confirmation of a suspended clinic (S2/S4). */
  protected openDelete(clinic: PlatformClinicDto): void {
    this.openManagement(clinic.id);
    this.closeOtherForms(clinic.id);
    this.notice.set(null);
    this.deleteError.set(null);
    this.deleteDraft.set('');
    this.deletingFor.set(clinic.id);
    this.focusLater(`#eliminar-slug-${clinic.id}`);
  }

  protected cancelDelete(clinic: PlatformClinicDto): void {
    this.deletingFor.set(null);
    this.deleteDraft.set('');
    this.deleteError.set(null);
    this.focusLater(`#eliminar-accion-${clinic.id}`);
  }

  /** The confirmation only unlocks when the typed slug is the one of this clinic. */
  protected canDelete(clinic: PlatformClinicDto): boolean {
    return this.deleteDraft().trim() === clinic.slug;
  }

  protected async deleteClinic(clinic: PlatformClinicDto): Promise<void> {
    if (!this.canDelete(clinic)) return;
    await this.runForClinic(
      clinic,
      () => this.api.deletePlatformClinic(clinic.id, this.deleteDraft().trim()),
      () => {
        this.markDeleted(clinic.id);
        this.deletingFor.set(null);
        this.deleteDraft.set('');
        this.deleteError.set(null);
        this.notice.set('Clínica eliminada.');
      },
      (message) => this.deleteError.set(message),
    );
  }

  /** Downloads the copy the platform keeps before deleting the clinic (S3). */
  protected async exportClinic(clinic: PlatformClinicDto): Promise<void> {
    await this.runForClinic(
      clinic,
      () => this.api.exportPlatformClinic(clinic.id),
      ({ blob, filename }) => this.saveBlob(blob, filename || `clinica-${clinic.slug}.json`),
    );
  }

  /** A tombstone keeps its row, its slug address and the moment it was deleted. */
  private markDeleted(id: number): void {
    this.clinics.update((clinics) =>
      clinics.map((entry) =>
        entry.id === id
          ? { ...entry, active: false, deletedAt: new Date().toISOString() }
          : entry,
      ),
    );
  }

  private saveBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  protected isManaging(id: number): boolean {
    return this.managing().has(id);
  }

  protected actionErrorFor(id: number): string | null {
    return this.actionErrors().get(id) ?? null;
  }

  protected siteUrl(clinic: PlatformClinicDto): string | null {
    return clinicSiteUrl(this.host, clinic);
  }

  protected statusLabel(clinic: PlatformClinicDto): string {
    if (clinic.deletedAt) return 'Eliminada';
    return clinic.active ? 'Activa' : 'Inactiva';
  }

  protected statusClass(clinic: PlatformClinicDto): string {
    if (clinic.deletedAt) {
      return 'badge whitespace-nowrap border border-border bg-secondary normal-case tracking-normal text-muted-foreground';
    }
    return clinic.active
      ? 'badge whitespace-nowrap border border-success/30 bg-success/15 normal-case tracking-normal text-success'
      : 'badge whitespace-nowrap border border-border bg-secondary normal-case tracking-normal text-muted-foreground';
  }

  protected toggleManaging(id: number): void {
    const open = new Set(this.managing());
    if (open.has(id)) {
      open.delete(id);
      this.managing.set(open);
      this.closeFormsFor(id);
      this.focusLater(`#gestionar-${id}`);
      return;
    }
    open.add(id);
    this.managing.set(open);
    this.focusLater(`#dominio-accion-${id}`);
  }

  /** The owner learns the clinic exists and where its site lives, at every host. */
  private createdMessage(clinic: PlatformClinicDto): string {
    const created = `Creamos la clínica ${clinic.name}.`;
    const site = clinicSiteUrl(this.host, clinic);
    const address = site
      ? `${created} Su sitio público es ${site}.`
      : `${created} Su sitio público se publica con el identificador ${clinic.slug}.`;
    return clinic.invitationDelivered
      ? address
      : `${address} La invitación del auxiliar no salió: reenvíala con «Reenviar invitación».`;
  }

  /**
   * The notice of a saved custom domain names the public site of the clinic with the
   * address the API answered and the existing helper builds. `PlatformClinicDto` carries
   * no domain-verification state, so a saved domain is reported with its address; clearing
   * it falls back to the slug address only when the host allows building one.
   */
  private domainMessage(domain: string, updated: PlatformClinicDto): string {
    const site = clinicSiteUrl(this.host, updated);
    if (!domain) {
      return site ? `${DOMAIN_CLEARED} Su sitio público es ${site}.` : DOMAIN_CLEARED;
    }
    return site ? `${DOMAIN_SAVED} Su sitio público es ${site}.` : DOMAIN_SAVED;
  }

  /** Applies one change of a clinic and keeps the row in step with the answer. */
  private async change(
    clinic: PlatformClinicDto,
    call: () => Promise<PlatformClinicDto>,
  ): Promise<boolean> {
    return this.runForClinic(clinic, call, (updated) => {
      this.clinics.update((clinics) =>
        clinics.map((entry) => (entry.id === updated.id ? updated : entry)),
      );
    });
  }

  /**
   * One request at a time on the clinic that asked for it: the row shows its busy state,
   * its previous error disappears and the failure lands on that row, not on every card.
   */
  private async runForClinic<T>(
    clinic: PlatformClinicDto,
    call: () => Promise<T>,
    onSuccess: (value: T) => void,
    onError: (message: string) => void = (message) => this.setActionError(clinic.id, message),
  ): Promise<boolean> {
    if (this.busy()) return false;
    this.busyClinic.set(clinic.id);
    this.clearActionError(clinic.id);
    this.notice.set(null);
    try {
      onSuccess(await call());
      return true;
    } catch (caught) {
      onError(this.messageOf(caught));
      return false;
    } finally {
      this.busyClinic.set(null);
    }
  }

  private openManagement(id: number): void {
    const open = new Set(this.managing());
    open.add(id);
    this.managing.set(open);
  }

  /** Only one inline panel stays open, so the card never stacks two forms. */
  private closeOtherForms(id: number): void {
    if (this.domainFor() !== id) {
      this.domainFor.set(null);
      this.domainDraft.set('');
    }
    if (this.planFor() !== id) {
      this.planFor.set(null);
      this.planDraft.set('GRATIS');
      this.planExpiry.set('');
    }
    if (this.whatsAppFor() !== id) {
      this.whatsAppFor.set(null);
      this.whatsAppError.set(null);
    }
    if (this.emailFor() !== id) {
      this.emailFor.set(null);
      this.emailError.set(null);
    }
  }

  private closeFormsFor(id: number): void {
    if (this.domainFor() === id) {
      this.domainFor.set(null);
      this.domainDraft.set('');
    }
    if (this.planFor() === id) {
      this.planFor.set(null);
      this.planDraft.set('GRATIS');
      this.planExpiry.set('');
    }
    if (this.whatsAppFor() === id) {
      this.whatsAppFor.set(null);
      this.whatsAppError.set(null);
    }
    if (this.emailFor() === id) {
      this.emailFor.set(null);
      this.emailError.set(null);
    }
  }

  private setActionError(id: number, message: string): void {
    this.actionErrors.update((errors) => new Map(errors).set(id, message));
  }

  private clearActionError(id: number): void {
    this.actionErrors.update((errors) => {
      if (!errors.has(id)) return errors;
      const next = new Map(errors);
      next.delete(id);
      return next;
    });
  }

  /** Focus after the panel the action opened has been painted. */
  private focusLater(selector: string): void {
    setTimeout(() => {
      this.element.nativeElement.querySelector<HTMLElement>(selector)?.focus();
    });
  }

  /** The backend words every rejection; a failure without one gets a plain sentence. */
  private messageOf(caught: unknown): string {
    return caught instanceof ApiError && caught.message
      ? caught.message
      : 'No pudimos guardar el cambio. Intenta de nuevo.';
  }
}
