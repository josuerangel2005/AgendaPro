import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideArrowUpRight,
  LucideChevronRight,
  LucideCircleCheck,
  LucideCopy,
  LucideExternalLink,
  LucideGlobe,
} from '@lucide/angular';
import { ApiError } from '../../../core/api/api-error';
import { ClinicApi } from '../../../core/api/clinic-api';
import { ClinicBrandingDto, ClinicPlanDto, ClinicSettingsDto } from '../../../core/api/api.types';
import { ClinicConfigService, ClinicPatch } from '../../../core/clinic/clinic-config.service';
import { OnboardingChecklistService } from '../../../core/services/onboarding-checklist.service';
import { formatDate } from '../../../core/domain/dates';
import { AlertMessage } from '../../../shared/ui/alert-message';
import { BigButton } from '../../../shared/ui/big-button';
import { WhatsAppConnectPanel } from '../../../shared/ui/whatsapp-connect-panel';
import { OnboardingChecklist } from '../components/onboarding-checklist';
import {
  ClinicSettingsErrors,
  ClinicSettingsForm,
  ClinicSettingsFormValue,
  ClinicSettingsTabId,
  clinicSettingsDirtyTabs,
  clinicSettingsSnapshot,
  clinicSettingsToForm,
  emptyClinicSettingsForm,
  formToClinicSettingsPayload,
  validateClinicSettings,
} from '../components/clinic-settings-form';

/** A value the backend rejected with a message that names its own field. */
type ClinicSettingsField = Exclude<keyof ClinicSettingsErrors, 'schedule'>;

/** Field messages of the settings PUT, as `UpdateClinicSettingsService` writes them. */
const SERVER_FIELD_ERRORS: Readonly<Record<string, ClinicSettingsField>> = {
  'El nombre de la clínica es obligatorio.': 'name',
  'El nombre de la clínica no puede superar 150 caracteres.': 'name',
  'El nombre corto de la clínica es obligatorio.': 'shortName',
  'El nombre corto no puede superar 60 caracteres.': 'shortName',
  'La dirección no puede superar 255 caracteres.': 'address',
  'El teléfono no puede superar 20 caracteres.': 'phone',
  'El WhatsApp no puede superar 20 caracteres.': 'whatsapp',
  'El WhatsApp no puede superar 40 caracteres.': 'whatsapp',
  'Las horas de los recordatorios son obligatorias.': 'reminderTimes',
  'El logo debe ser una URL https o una ruta del sitio.': 'logoUrl',
  'El logo no puede superar 500 caracteres.': 'logoUrl',
  'El color primario debe tener el formato #RRGGBB.': 'primaryColor',
  'El color de acento no puede superar 7 caracteres.': 'accentColor',
  'El color de acento debe tener el formato #RRGGBB.': 'accentColor',
  'La descripción del sitio no puede superar 300 caracteres.': 'siteDescription',
  'La política de privacidad no puede superar 20000 caracteres.': 'privacyPolicy',
};

const LOAD_ERROR = 'No pudimos cargar la configuración de la clínica. Intenta de nuevo.';
const SAVE_ERROR = 'No pudimos guardar la configuración de la clínica. Intenta de nuevo.';
const SAVED_NOTICE = 'Guardaste la configuración de la clínica.';

/**
 * «Configuración de la clínica» (S8): the auxiliary edits the public profile of its own
 * clinic. The page loads `GET /api/v1/clinic/settings`, validates with the rules of the
 * form and stores with `PUT /api/v1/clinic/settings`; a rejected value shows on its field
 * and nothing is claimed as saved.
 */
@Component({
  selector: 'app-clinic-settings-page',
  imports: [
    RouterLink,
    ClinicSettingsForm,
    WhatsAppConnectPanel,
    BigButton,
    AlertMessage,
    OnboardingChecklist,
    LucideArrowUpRight,
    LucideChevronRight,
    LucideCircleCheck,
    LucideCopy,
    LucideExternalLink,
    LucideGlobe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    <header class="page-header flex flex-col gap-3">
      <nav aria-label="Ruta" class="flex items-center gap-1 text-xs text-muted-foreground">
        <span>Clínica</span>
        <svg lucideChevronRight class="size-3.5" aria-hidden="true"></svg>
        <span class="font-medium text-foreground">Configuración</span>
      </nav>
      <div class="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div class="flex flex-col gap-2">
          <h1 class="page-title">Configuración de la clínica</h1>
          <p class="page-subtitle text-pretty">
            Los datos con los que tus pacientes encuentran la clínica y agendan en el sitio público.
          </p>
          <p
            class="inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-xs font-medium"
            aria-live="polite"
            [class.bg-warning/15]="dirty()"
            [class.text-warning-foreground]="dirty()"
            [class.bg-success/10]="!dirty()"
            [class.text-success]="!dirty()"
          >
            @if (dirty()) {
              Cambios sin guardar
            } @else {
              <svg lucideCircleCheck class="size-3.5" aria-hidden="true"></svg>
              Todo guardado
            }
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <a
            href="/"
            target="_blank"
            rel="noopener"
            appBigButton
            variant="outline"
            size="md"
            class="hidden sm:inline-flex"
          >
            <svg lucideExternalLink aria-hidden="true"></svg>
            Ver sitio
          </a>
          <button
            type="button"
            appBigButton
            variant="outline"
            size="md"
            [disabled]="!dirty() || saving()"
            (click)="askDiscard()"
          >
            Descartar
          </button>
          <button
            type="button"
            id="config-guardar"
            appBigButton
            variant="primary"
            size="md"
            [disabled]="saving() || !dirty()"
            (click)="save()"
          >
            {{ saving() ? 'Guardando…' : dirty() ? 'Guardar cambios' : 'Guardar' }}
          </button>
        </div>
      </div>
    </header>

    <app-onboarding-checklist id="primeros-pasos" tabindex="-1" />

    @if (loading()) {
      <p role="status" aria-live="polite" class="text-sm text-muted-foreground">
        Cargando la configuración…
      </p>
    } @else if (loadError(); as message) {
      <div class="card flex flex-col gap-4">
        <p appAlertMessage>{{ message }}</p>
        <div>
          <button type="button" appBigButton variant="outline" size="md" (click)="load()">
            Reintentar
          </button>
        </div>
      </div>
    } @else {
      <div class="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start xl:gap-8">
        <div class="flex min-w-0 flex-col gap-6">
          <app-clinic-settings-form
            [value]="form()"
            [errors]="errors()"
            [saving]="saving()"
            [dirty]="dirty()"
            [dirtyTabs]="dirtyTabs()"
            [notice]="notice()"
            [submitError]="submitError()"
            [slug]="settings()?.slug ?? ''"
            [timeZone]="settings()?.timeZone ?? ''"
            [whatsappConnected]="whatsappConnected()"
            [logoUploading]="logoUploading()"
            [logoError]="logoError()"
            [faviconUploading]="faviconUploading()"
            [faviconError]="faviconError()"
            (valueChange)="onEdit($event)"
            (submitForm)="save()"
            (logoFile)="uploadLogo($event)"
            (faviconFile)="uploadFavicon($event)"
            (logoRemove)="removeLogo()"
            (faviconRemove)="removeFavicon()"
          />
        </div>

        <aside class="flex min-w-0 flex-col gap-4 xl:sticky xl:top-6 xl:self-start" aria-label="Estado de la clínica">
          <app-whatsapp-connect-panel mode="clinic" (statusChange)="onWhatsAppStatus($event)" />

          @if (plan(); as current) {
            <section class="card flex flex-col gap-3" aria-labelledby="plan-titulo">
              <div class="flex items-center justify-between gap-2">
                <h2 id="plan-titulo" class="card-title">Plan</h2>
                <span class="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-secondary-foreground">
                  {{ planName(current) }}
                </span>
              </div>
              <p class="text-sm text-foreground">
                Plan actual: <strong>{{ planName(current) }}</strong>
                @if (current.plan === 'PRO' && current.expiresOn) {
                  · Vence el {{ formatDate(current.expiresOn) }}
                }
              </p>
              <ul class="flex flex-col gap-1 text-sm text-muted-foreground">
                <li>Citas este mes: {{ appointmentsLine(current) }}</li>
                <li>Odontólogos activos: {{ dentistsLine(current) }}</li>
              </ul>
              <p class="text-sm text-muted-foreground text-pretty">
                Para cambiar de plan, contacta a la plataforma:
                <a class="underline" [href]="'mailto:' + current.contactEmail">{{ current.contactEmail }}</a>.
              </p>
            </section>
          }

          <section class="card flex flex-col gap-3" aria-labelledby="detalles-titulo">
            <h2 id="detalles-titulo" class="card-title">Detalles</h2>
            <p class="text-sm text-foreground">
              Identificador público: <span class="font-medium">{{ settings()?.slug }}</span>
            </p>
            <div class="flex items-center justify-between gap-2 rounded-md border border-input bg-muted px-3 py-2">
              <span class="min-w-0 truncate text-sm text-muted-foreground">
                {{ publicHost() }}/{{ settings()?.slug }}
              </span>
              <button
                type="button"
                class="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Copiar enlace público"
                title="Copiar enlace público"
                (click)="copyPublicLink()"
              >
                <svg lucideCopy class="size-4" aria-hidden="true"></svg>
              </button>
            </div>
            <p class="text-sm text-muted-foreground">
              Zona horaria: {{ settings()?.timeZone }} ({{ settings()?.countryCode }})
            </p>
            <a
              routerLink="/panel/configuracion/sitio"
              class="flex items-center gap-3 rounded-xl border border-border p-3 outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span class="flex size-9 shrink-0 items-center justify-center rounded-md bg-secondary text-secondary-foreground">
                <svg lucideGlobe class="size-4" aria-hidden="true"></svg>
              </span>
              <span class="flex min-w-0 flex-col">
                <span class="text-sm font-medium text-foreground">Sitio web</span>
                <span class="text-xs text-muted-foreground text-pretty">
                  Edita secciones e imágenes de la página.
                </span>
              </span>
              <svg lucideArrowUpRight class="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden="true"></svg>
            </a>
          </section>
        </aside>
      </div>
    }

    @if (discardOpen()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
        role="presentation"
        (click)="cancelDiscard()"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="descartar-titulo"
          class="w-full max-w-md rounded-2xl border border-border bg-card p-5"
          (click)="$event.stopPropagation()"
        >
          <h2 id="descartar-titulo" class="card-title">¿Descartar los cambios?</h2>
          <p class="mt-2 text-sm text-muted-foreground text-pretty">
            Se perderán los cambios en {{ dirtyTabsText() }}.
          </p>
          <div class="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" appBigButton variant="outline" size="md" (click)="cancelDiscard()">
              Seguir editando
            </button>
            <button type="button" appBigButton variant="danger" size="md" (click)="discard()">
              Descartar
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ClinicSettingsPage implements OnInit {
  private readonly api = inject(ClinicApi);
  private readonly checklist = inject(OnboardingChecklistService);
  private readonly sharedClinic = inject(ClinicConfigService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly document = inject(DOCUMENT);

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly submitError = signal<string | null>(null);
  protected readonly logoUploading = signal(false);
  protected readonly logoError = signal<string | null>(null);
  protected readonly faviconUploading = signal(false);
  protected readonly faviconError = signal<string | null>(null);
  /** RF19: plan, expiry and monthly usage; ADMIN only, and informative if it fails. */
  protected readonly plan = signal<ClinicPlanDto | null>(null);
  protected readonly errors = signal<ClinicSettingsErrors>({});
  protected readonly form = signal<ClinicSettingsFormValue>(emptyClinicSettingsForm());
  /** `true` connected, `false` not connected, `null` unknown; the reminder warning needs it. */
  protected readonly whatsappConnected = signal<boolean | null>(null);
  protected readonly discardOpen = signal(false);
  protected readonly settings = signal<ClinicSettingsDto | null>(null);
  private readonly savedSnapshot = signal('');

  protected readonly dirty = computed(() => clinicSettingsSnapshot(this.form()) !== this.savedSnapshot());

  /** The saved form, used to mark each tab whose value is not stored yet. */
  private readonly savedForm = computed<ClinicSettingsFormValue>(() => {
    const settings = this.settings();
    return settings ? clinicSettingsToForm(settings) : emptyClinicSettingsForm();
  });

  protected readonly dirtyTabs = computed<ClinicSettingsTabId[]>(() =>
    clinicSettingsDirtyTabs(this.form(), this.savedForm()),
  );

  protected readonly dirtyTabsText = computed(() => {
    const labels: Record<ClinicSettingsTabId, string> = {
      identidad: 'Identidad',
      contacto: 'Contacto',
      horarios: 'Horario de atención',
      recordatorios: 'Recordatorios',
      marca: 'Marca',
      privacidad: 'Texto de privacidad',
    };
    return this.dirtyTabs()
      .map((id) => labels[id])
      .join(', ');
  });

  /** Host of the public site of this clinic; the staff panel runs on the same host. */
  protected readonly publicHost = computed(() => {
    const location = this.document.location;
    return `${location.protocol}//${location.host}`.replace(/\/$/, '');
  });

  protected readonly formatDate = formatDate;

  async ngOnInit(): Promise<void> {
    // The card lives here now: re-read it so a step finished on this visit disappears
    // without a full reload, and the header indicator updates with it.
    void this.checklist.refresh();
    await Promise.all([this.load(), this.loadPlan(), this.loadWhatsAppStatus()]);
  }

  private async loadPlan(): Promise<void> {
    // The endpoint itself is ADMIN-only: a 403 leaves the section out for other roles.
    try {
      this.plan.set(await this.api.plan());
    } catch {
      // The section is informative: a failed read leaves the rest of the page untouched.
    }
  }

  /** Reads the connection state once, so the reminder warning can be told the truth. */
  private async loadWhatsAppStatus(): Promise<void> {
    const api = this.api as ClinicApi & {
      clinicWhatsAppStatus?: () => Promise<{ connected: boolean }>;
    };
    if (typeof api.clinicWhatsAppStatus !== 'function') return;
    try {
      const status = await api.clinicWhatsAppStatus();
      this.whatsappConnected.set(status.connected);
    } catch {
      this.whatsappConnected.set(null);
    }
  }

  protected onWhatsAppStatus(status: { connected: boolean }): void {
    this.whatsappConnected.set(status.connected);
  }

  protected planName(plan: ClinicPlanDto): string {
    return plan.plan === 'PRO' ? 'Pro' : 'Gratis';
  }

  protected appointmentsLine(plan: ClinicPlanDto): string {
    if (plan.plan === 'PRO' || plan.usage.appointmentLimit === null) return 'Sin límite';
    return `${plan.usage.appointmentsThisMonth} de ${plan.usage.appointmentLimit} citas este mes`;
  }

  protected dentistsLine(plan: ClinicPlanDto): string {
    if (plan.plan === 'PRO' || plan.usage.dentistLimit === null) return 'Sin límite';
    return `${plan.usage.activeDentists} de ${plan.usage.dentistLimit} odontólogo activo`;
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      this.apply(await this.api.clinicSettings());
    } catch {
      this.loadError.set(LOAD_ERROR);
    } finally {
      this.loading.set(false);
    }
  }

  protected onEdit(value: ClinicSettingsFormValue): void {
    this.form.set(value);
    this.notice.set(null);
    this.submitError.set(null);
    // Editing a field is the answer to its error; the next save validates everything again.
    if (Object.keys(this.errors()).length > 0) this.errors.set({});
  }

  protected askDiscard(): void {
    if (!this.dirty()) return;
    this.discardOpen.set(true);
  }

  protected cancelDiscard(): void {
    this.discardOpen.set(false);
  }

  /** Restores the last saved values and drops every message of the unsaved draft. */
  protected discard(): void {
    const settings = this.settings();
    if (settings) this.form.set(clinicSettingsToForm(settings));
    this.errors.set({});
    this.notice.set(null);
    this.submitError.set(null);
    this.discardOpen.set(false);
  }

  protected copyPublicLink(): void {
    const slug = this.settings()?.slug ?? '';
    const url = `${this.publicHost()}/${slug}`;
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(url).catch(() => undefined);
  }

  protected async save(): Promise<void> {
    const settings = this.settings();
    if (this.saving() || !settings) return;
    this.notice.set(null);
    this.submitError.set(null);

    const errors = validateClinicSettings(this.form());
    this.errors.set(errors);
    if (Object.keys(errors).length > 0) {
      this.focusFirstInvalid();
      return;
    }

    this.saving.set(true);
    try {
      const saved = await this.api.saveClinicSettings(formToClinicSettingsPayload(this.form(), settings));
      this.apply(saved);
      this.notice.set(SAVED_NOTICE);
    } catch (caught) {
      const error = caught instanceof ApiError ? caught : null;
      const field = error?.status === 400 ? SERVER_FIELD_ERRORS[error.message] : undefined;
      if (error && field) {
        const fieldErrors: ClinicSettingsErrors = {};
        fieldErrors[field] = error.message;
        this.errors.set(fieldErrors);
        this.focusFirstInvalid();
      } else {
        this.submitError.set(error ? error.message : SAVE_ERROR);
      }
    } finally {
      this.saving.set(false);
    }
  }

  private apply(settings: ClinicSettingsDto): void {
    const form = clinicSettingsToForm(settings);
    this.settings.set(settings);
    this.form.set(form);
    this.savedSnapshot.set(clinicSettingsSnapshot(form));
    this.errors.set({});
    this.logoError.set(null);
    this.faviconError.set(null);
    this.syncSharedClinic(settings);
  }

  /**
   * Copies the saved profile into the shared configuration, so the sidebar, the header
   * and the tab icon follow the edit without a reload. A branding value the clinic left
   * empty keeps the one already painted, because those keys are not nullable there.
   */
  private syncSharedClinic(settings: ClinicSettingsDto): void {
    const branding = settings.branding;
    const patch: ClinicPatch = { name: settings.name, shortName: settings.shortName };
    if (branding) {
      patch.branding = {
        logoUrl: branding.logoUrl,
        faviconUrl: branding.faviconUrl ?? null,
        ...(branding.primaryColor ? { primaryColor: branding.primaryColor } : {}),
        ...(branding.accentColor ? { accentColor: branding.accentColor } : {}),
        ...(branding.siteDescription ? { siteDescription: branding.siteDescription } : {}),
      };
    }
    this.sharedClinic.patch(patch);
  }

  /**
   * Uploads the logo the auxiliary chose. The logo has its own endpoint and its own column, so
   * it is stored right away; the form is reconciled with the URL that comes back instead of
   * waiting for the settings save, and the other unsaved edits stay unsaved.
   */
  protected async uploadLogo(file: File): Promise<void> {
    if (this.logoUploading()) return;
    this.logoError.set(null);
    this.notice.set(null);
    this.logoUploading.set(true);
    try {
      const { logoUrl } = await this.api.uploadClinicLogo(file);
      this.reconcileBrandingUrl('logoUrl', logoUrl);
    } catch (caught) {
      this.logoError.set(
        caught instanceof ApiError ? caught.message : 'No pudimos subir la imagen. Intenta de nuevo.',
      );
    } finally {
      this.logoUploading.set(false);
    }
  }

  /** Uploads the tab icon, stored in its own column by its own endpoint. */
  protected async uploadFavicon(file: File): Promise<void> {
    if (this.faviconUploading()) return;
    this.faviconError.set(null);
    this.notice.set(null);
    this.faviconUploading.set(true);
    try {
      const { faviconUrl } = await this.api.uploadClinicFavicon(file);
      this.reconcileBrandingUrl('faviconUrl', faviconUrl);
    } catch (caught) {
      this.faviconError.set(
        caught instanceof ApiError ? caught.message : 'No pudimos subir la imagen. Intenta de nuevo.',
      );
    } finally {
      this.faviconUploading.set(false);
    }
  }

  /** Removes the stored logo and clears it from the form and the saved snapshot. */
  protected async removeLogo(): Promise<void> {
    if (this.logoUploading()) return;
    this.logoError.set(null);
    this.notice.set(null);
    this.logoUploading.set(true);
    try {
      await this.api.removeClinicLogo();
      this.reconcileBrandingUrl('logoUrl', null, false);
    } catch (caught) {
      this.logoError.set(
        caught instanceof ApiError ? caught.message : 'No pudimos quitar la imagen. Intenta de nuevo.',
      );
    } finally {
      this.logoUploading.set(false);
    }
  }

  /** Removes the stored tab icon and clears it from the form. */
  protected async removeFavicon(): Promise<void> {
    if (this.faviconUploading()) return;
    this.faviconError.set(null);
    this.notice.set(null);
    this.faviconUploading.set(true);
    try {
      await this.api.removeClinicFavicon();
      this.reconcileBrandingUrl('faviconUrl', null, false);
    } catch (caught) {
      this.faviconError.set(
        caught instanceof ApiError ? caught.message : 'No pudimos quitar la imagen. Intenta de nuevo.',
      );
    } finally {
      this.faviconUploading.set(false);
    }
  }

  /**
   * Applies the stored image to the form and to what counts as saved. Only the uploaded image
   * stops being an unsaved change: every other edit the auxiliary made stays pending, and the
   * next save sends the new URL instead of restoring the previous one.
   */
  private reconcileBrandingUrl(
    field: 'logoUrl' | 'faviconUrl',
    url: string | null,
    markSaved = true,
  ): void {
    const settings = this.settings();
    if (!settings) return;
    const branding = settings.branding ?? {
      logoUrl: null,
      faviconUrl: null,
      primaryColor: null,
      accentColor: null,
      siteDescription: null,
    };
    const updated: ClinicBrandingDto = {
      ...branding,
      logoUrl: field === 'logoUrl' ? url : branding.logoUrl,
      faviconUrl: field === 'faviconUrl' ? url : (branding.faviconUrl ?? null),
    };
    const stored: ClinicSettingsDto = { ...settings, branding: updated };
    this.settings.set(stored);
    // Removing an image is stored too, but keeping it pending until the next save keeps the
    // removal in the payload instead of silently dropping a change the auxiliary just made.
    if (markSaved) {
      this.savedSnapshot.set(clinicSettingsSnapshot(clinicSettingsToForm(stored)));
    }
    const form = this.form();
    this.form.set({
      ...form,
      logoUrl: field === 'logoUrl' ? (url ?? '') : form.logoUrl,
      faviconUrl: field === 'faviconUrl' ? (url ?? '') : form.faviconUrl,
    });
    this.syncSharedClinic(stored);
  }

  private focusFirstInvalid(): void {
    setTimeout(() => {
      this.host.nativeElement
        .querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')
        ?.focus();
    });
  }
}
