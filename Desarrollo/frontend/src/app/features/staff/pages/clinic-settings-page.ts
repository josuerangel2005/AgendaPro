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
import { ApiError } from '../../../core/api/api-error';
import { ClinicApi } from '../../../core/api/clinic-api';
import { ClinicBrandingDto, ClinicGalleryImageDto, ClinicPlanDto, ClinicSettingsDto } from '../../../core/api/api.types';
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
  imports: [RouterLink, ClinicSettingsForm, WhatsAppConnectPanel, BigButton, AlertMessage, OnboardingChecklist],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    <div class="page-header flex flex-col gap-2">
      <h1 class="page-title">Configuración de la clínica</h1>
      <p class="page-subtitle text-pretty">
        Los datos con los que tus pacientes encuentran la clínica y agendan en el sitio público.
      </p>
      @if (identityLine(); as line) {
        <p class="text-sm text-muted-foreground text-pretty">{{ line }}</p>
      }
      <a
        routerLink="/panel/configuracion/sitio"
        class="mt-1 inline-flex w-fit flex-col gap-0.5 rounded-md border border-border bg-card px-4 py-3 outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span class="text-sm font-medium text-primary">Sitio web</span>
        <span class="text-xs text-muted-foreground text-pretty">
          Personaliza el encabezado, las secciones y las imágenes de la página pública.
        </span>
      </a>
    </div>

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
      <app-clinic-settings-form
        [value]="form()"
        [errors]="errors()"
        [saving]="saving()"
        [dirty]="dirty()"
        [notice]="notice()"
        [submitError]="submitError()"
        [logoUploading]="logoUploading()"
        [logoError]="logoError()"
        [faviconUploading]="faviconUploading()"
        [faviconError]="faviconError()"
        [gallery]="gallery()"
        [galleryUploading]="galleryUploading()"
        [galleryError]="galleryError()"
        (valueChange)="onEdit($event)"
        (submitForm)="save()"
        (logoFile)="uploadLogo($event)"
        (faviconFile)="uploadFavicon($event)"
        (logoRemove)="removeLogo()"
        (faviconRemove)="removeFavicon()"
        (galleryFile)="uploadGalleryImage($event)"
        (galleryRemove)="removeGalleryImage($event)"
        (galleryMove)="moveGalleryImage($event)"
        (galleryAltSave)="saveGalleryAlt($event)"
      />

      @if (plan(); as current) {
        <section class="card flex flex-col gap-3" aria-labelledby="plan-titulo">
          <h2 id="plan-titulo" class="card-title">Plan</h2>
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

      <app-whatsapp-connect-panel mode="clinic" />
    }
  `,
})
export class ClinicSettingsPage implements OnInit {
  private readonly api = inject(ClinicApi);
  private readonly checklist = inject(OnboardingChecklistService);
  private readonly sharedClinic = inject(ClinicConfigService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly submitError = signal<string | null>(null);
  protected readonly logoUploading = signal(false);
  protected readonly logoError = signal<string | null>(null);
  protected readonly faviconUploading = signal(false);
  protected readonly faviconError = signal<string | null>(null);
  /** S5: carousel photos; their endpoints live outside the settings payload. */
  protected readonly gallery = signal<ClinicGalleryImageDto[]>([]);
  protected readonly galleryUploading = signal(false);
  protected readonly galleryError = signal<string | null>(null);
  /** RF19: plan, expiry and monthly usage; ADMIN only, and informative if it fails. */
  protected readonly plan = signal<ClinicPlanDto | null>(null);
  protected readonly errors = signal<ClinicSettingsErrors>({});
  protected readonly form = signal<ClinicSettingsFormValue>(emptyClinicSettingsForm());
  private readonly settings = signal<ClinicSettingsDto | null>(null);
  private readonly savedSnapshot = signal('');

  protected readonly dirty = computed(() => clinicSettingsSnapshot(this.form()) !== this.savedSnapshot());

  /** The facts the auxiliary cannot change here, named so the screen never hides them. */
  protected readonly identityLine = computed(() => {
    const settings = this.settings();
    if (!settings) return null;
    return `Identificador público: ${settings.slug} · Zona horaria: ${settings.timeZone} (${settings.countryCode})`;
  });

  async ngOnInit(): Promise<void> {
    // The card lives here now: re-read it so a step finished on this visit disappears
    // without a full reload, and the header indicator updates with it.
    void this.checklist.refresh();
    await Promise.all([this.load(), this.loadPlan()]);
  }

  private async loadPlan(): Promise<void> {
    // The endpoint itself is ADMIN-only: a 403 leaves the section out for other roles.
    try {
      this.plan.set(await this.api.plan());
    } catch {
      // The section is informative: a failed read leaves the rest of the page untouched.
    }
  }

  protected readonly formatDate = formatDate;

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
    this.galleryError.set(null);
    this.gallery.set(settings.gallery ?? []);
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
      this.reconcileBrandingUrl('logoUrl', null);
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
      this.reconcileBrandingUrl('faviconUrl', null);
    } catch (caught) {
      this.faviconError.set(
        caught instanceof ApiError ? caught.message : 'No pudimos quitar la imagen. Intenta de nuevo.',
      );
    } finally {
      this.faviconUploading.set(false);
    }
  }

  /**
   * S5: uploads one carousel photo. The carousel has its own endpoints, so the photo is
   * stored right away and the rest of the form keeps its pending edits.
   */
  protected async uploadGalleryImage(file: File): Promise<void> {
    if (this.galleryUploading()) return;
    this.galleryError.set(null);
    this.notice.set(null);
    this.galleryUploading.set(true);
    try {
      const image = await this.api.uploadClinicGalleryImage(file);
      this.gallery.update((images) => [...images, image]);
    } catch (caught) {
      this.galleryError.set(
        caught instanceof ApiError ? caught.message : 'No pudimos subir la imagen. Intenta de nuevo.',
      );
    } finally {
      this.galleryUploading.set(false);
    }
  }

  /** Removes one photo from the carousel; the backend deactivates it and keeps its row. */
  protected async removeGalleryImage(imageId: number): Promise<void> {
    this.galleryError.set(null);
    this.notice.set(null);
    try {
      await this.api.removeClinicGalleryImage(imageId);
      this.gallery.update((images) => images.filter((image) => image.id !== imageId));
    } catch (caught) {
      this.galleryError.set(
        caught instanceof ApiError ? caught.message : 'No pudimos quitar la foto. Intenta de nuevo.',
      );
    }
  }

  /** Moves one photo one place up or down and stores the whole order the backend answers. */
  protected async moveGalleryImage(event: {
    id: number;
    direction: 'up' | 'down';
  }): Promise<void> {
    const images = this.gallery();
    const index = images.findIndex((image) => image.id === event.id);
    const target = event.direction === 'up' ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= images.length) return;
    const reordered = [...images];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    this.galleryError.set(null);
    this.notice.set(null);
    try {
      this.gallery.set(await this.api.reorderClinicGallery(reordered.map((image) => image.id)));
    } catch (caught) {
      this.galleryError.set(
        caught instanceof ApiError ? caught.message : 'No pudimos reordenar las fotos. Intenta de nuevo.',
      );
      await this.refreshGallery();
    }
  }

  /** Stores the description the carousel uses as `alt` of one photo. */
  protected async saveGalleryAlt(event: { id: number; alt: string }): Promise<void> {
    this.galleryError.set(null);
    try {
      const updated = await this.api.updateClinicGalleryImageAlt(event.id, event.alt);
      this.gallery.update((images) =>
        images.map((image) => (image.id === updated.id ? updated : image)),
      );
    } catch (caught) {
      this.galleryError.set(
        caught instanceof ApiError
          ? caught.message
          : 'No pudimos guardar la descripción. Intenta de nuevo.',
      );
    }
  }

  /** Reloads the stored carousel after a request that left the screen out of date. */
  private async refreshGallery(): Promise<void> {
    try {
      this.gallery.set(await this.api.clinicGallery());
    } catch {
      // The message of the failed action is already on screen; nothing else to add.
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
    this.savedSnapshot.set(clinicSettingsSnapshot(clinicSettingsToForm(stored)));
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
