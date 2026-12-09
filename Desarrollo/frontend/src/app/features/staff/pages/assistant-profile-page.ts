import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { LucideCircleCheck } from '@lucide/angular';
import { ApiError } from '../../../core/api/api-error';
import { AssistantProfilePayload } from '../../../core/api/api.types';
import { AssistantProfile, AssistantProfileForm } from '../../../core/models';
import { AppStore } from '../../../core/services/app-store.service';
import {
  AssistantProfileErrors,
  MAX_DESCRIPTION_LENGTH,
  MAX_POSITION_LENGTH,
  composeFullName,
  validateAssistantProfile,
  validateDentistPhoto,
} from '../../../core/domain';
import { AlertMessage } from '../../../shared/ui/alert-message';
import { BigButton } from '../../../shared/ui/big-button';
import { TextField, TextareaField } from '../../../shared/ui/field';

const EMPTY_FORM: AssistantProfileForm = {
  firstName: '',
  secondName: '',
  firstSurname: '',
  secondSurname: '',
  position: '',
  description: '',
};

/** Server `400` messages belong to the field the backend names. */
const SERVER_FIELD_ERRORS: Record<string, keyof AssistantProfileErrors> = {
  'El primer nombre es obligatorio.': 'firstName',
  'El primer apellido es obligatorio.': 'firstSurname',
  'El cargo es obligatorio.': 'position',
  'El cargo no puede superar 80 caracteres.': 'position',
  'La descripción es obligatoria.': 'description',
  'La descripción no puede superar 500 caracteres.': 'description',
};

const LOAD_ERROR = 'No pudimos cargar tu perfil. Intenta de nuevo.';
const PHOTO_FAILURE = 'No pudimos subir la imagen. Intenta de nuevo.';

/**
 * «Mi perfil» page of the assistant: she edits what «Nuestro equipo» publishes about her
 * on the public site. Validation lives in `core/domain/assistant-profile`; this page only
 * binds it.
 *
 * The layout is the dentist's profile-management surface — an identity header with a
 * completeness meter, one form card split into named sections, and a live preview of the
 * public card beside it on desktop (after the form on phones) — without the academic
 * titles and the specialty, which the assistant does not have.
 */
@Component({
  selector: 'app-assistant-profile-page',
  imports: [TextField, TextareaField, BigButton, AlertMessage, LucideCircleCheck],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    <div class="page-header flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
      <div class="min-w-0">
        <h1 class="page-title">Mi perfil</h1>
        @if (identityLine()) {
          <p class="page-subtitle text-pretty">{{ identityLine() }}</p>
          <p class="mt-1 text-sm text-muted-foreground text-pretty">
            Así te ve la gente en «Nuestro equipo», en la página de inicio de la clínica.
          </p>
        } @else {
          <p class="page-subtitle text-pretty">
            Así te ve la gente en «Nuestro equipo», en la página de inicio de la clínica.
          </p>
        }
      </div>

      @if (!loading() && !loadError()) {
        <div class="flex w-full flex-col gap-2 sm:max-w-xs lg:w-64 lg:shrink-0">
          <div class="flex items-center justify-between gap-3 text-sm">
            <span class="font-medium text-foreground">Perfil</span>
            <span class="tabular-nums text-muted-foreground">{{ completeness().percent }}% completo</span>
          </div>
          <div
            class="h-1.5 w-full overflow-hidden rounded-full bg-accent"
            role="progressbar"
            aria-valuemin="0"
            aria-valuemax="100"
            [attr.aria-valuenow]="completeness().percent"
            [attr.aria-label]="'Perfil ' + completeness().percent + '% completo'"
          >
            <div
              class="h-full rounded-full bg-primary transition-[width] duration-200"
              [style.width.%]="completeness().percent"
            ></div>
          </div>
        </div>
      }
    </div>

    @if (loading()) {
      <div class="flex flex-col gap-6" role="status" aria-live="polite">
        <span class="sr-only">Cargando tu perfil…</span>
        <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start" aria-hidden="true">
          <div class="card flex flex-col gap-6">
            <div class="flex flex-col gap-4">
              <div class="h-4 w-28 rounded-sm bg-accent"></div>
              <div class="grid gap-4 sm:grid-cols-2">
                <div class="flex flex-col gap-2">
                  <div class="h-3 w-24 rounded-sm bg-accent"></div>
                  <div class="h-11 w-full rounded-md bg-accent"></div>
                </div>
                <div class="flex flex-col gap-2">
                  <div class="h-3 w-24 rounded-sm bg-accent"></div>
                  <div class="h-11 w-full rounded-md bg-accent"></div>
                </div>
                <div class="flex flex-col gap-2">
                  <div class="h-3 w-24 rounded-sm bg-accent"></div>
                  <div class="h-11 w-full rounded-md bg-accent"></div>
                </div>
                <div class="flex flex-col gap-2">
                  <div class="h-3 w-24 rounded-sm bg-accent"></div>
                  <div class="h-11 w-full rounded-md bg-accent"></div>
                </div>
              </div>
            </div>
            <div class="flex flex-col gap-4 border-t border-border pt-6">
              <div class="h-4 w-28 rounded-sm bg-accent"></div>
              <div class="flex items-center gap-4">
                <div class="size-20 rounded-full bg-accent"></div>
                <div class="flex flex-1 flex-col gap-2">
                  <div class="h-11 w-32 rounded-md bg-accent"></div>
                  <div class="h-3 w-48 rounded-sm bg-accent"></div>
                </div>
              </div>
            </div>
            <div class="flex flex-col gap-4 border-t border-border pt-6">
              <div class="h-4 w-32 rounded-sm bg-accent"></div>
              <div class="h-32 w-full rounded-md bg-accent"></div>
            </div>
          </div>
          <div class="card flex flex-col gap-4">
            <div class="h-4 w-24 rounded-sm bg-accent"></div>
            <div class="h-3 w-40 rounded-sm bg-accent"></div>
            <div class="h-24 w-full rounded-md bg-accent"></div>
          </div>
        </div>
      </div>
    } @else if (loadError()) {
      <div class="card flex flex-col gap-4">
        <p appAlertMessage>{{ loadError() }}</p>
        <div>
          <button type="button" appBigButton variant="outline" size="md" (click)="load()">
            Reintentar
          </button>
        </div>
      </div>
    } @else {
      <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <form class="min-w-0" (submit)="save($event)" novalidate>
          <div class="card flex flex-col gap-6">
            @if (missingLabels().length > 0) {
              <div class="flex flex-col gap-3 rounded-md border border-border bg-muted p-4">
                <h2 class="text-base font-semibold text-foreground">Completa tu perfil</h2>
                <p class="text-sm text-muted-foreground text-pretty">
                  Una ficha completa ayuda a que la gente te reconozca en el sitio. Te falta:
                </p>
                <ul class="flex flex-wrap gap-x-4 gap-y-1.5">
                  @for (item of missingLabels(); track item) {
                    <li class="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <span class="size-1 rounded-full bg-muted-foreground" aria-hidden="true"></span>
                      {{ item }}
                    </li>
                  }
                </ul>
              </div>
            }

            <section class="flex flex-col gap-4" aria-labelledby="perfil-identidad">
              <h2 id="perfil-identidad" class="text-base font-semibold text-foreground">Identidad</h2>
              <div class="grid gap-4 sm:grid-cols-2">
                <app-text-field
                  fieldId="perfil-primer-nombre"
                  label="Primer nombre"
                  autocomplete="given-name"
                  inputClass="h-11 sm:h-10"
                  [required]="true"
                  [value]="form().firstName"
                  [error]="errors().firstName"
                  (valueChange)="patch('firstName', $event)"
                />
                <app-text-field
                  fieldId="perfil-segundo-nombre"
                  label="Segundo nombre"
                  autocomplete="additional-name"
                  inputClass="h-11 sm:h-10"
                  [value]="form().secondName"
                  (valueChange)="patch('secondName', $event)"
                />
                <app-text-field
                  fieldId="perfil-primer-apellido"
                  label="Primer apellido"
                  autocomplete="family-name"
                  inputClass="h-11 sm:h-10"
                  [required]="true"
                  [value]="form().firstSurname"
                  [error]="errors().firstSurname"
                  (valueChange)="patch('firstSurname', $event)"
                />
                <app-text-field
                  fieldId="perfil-segundo-apellido"
                  label="Segundo apellido"
                  autocomplete="family-name"
                  inputClass="h-11 sm:h-10"
                  [value]="form().secondSurname"
                  (valueChange)="patch('secondSurname', $event)"
                />
              </div>
            </section>

            <section
              class="flex flex-col gap-4 border-t border-border pt-6"
              aria-labelledby="perfil-foto-titulo"
            >
              <div>
                <h2 id="perfil-foto-titulo" class="text-base font-semibold text-foreground">
                  Foto de perfil
                </h2>
              </div>
              <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
                @if (photoPreview() || photoUrl()) {
                  <img
                    [src]="photoPreview() ?? photoUrl()"
                    alt="Vista previa de tu foto de perfil"
                    class="size-[6.75rem] shrink-0 rounded-full border border-border object-cover"
                  />
                } @else {
                  <span
                    class="flex size-[6.75rem] shrink-0 items-center justify-center rounded-full bg-secondary text-2xl font-semibold text-secondary-foreground"
                    aria-hidden="true"
                  >
                    {{ initials() }}
                  </span>
                }

                <div class="flex min-w-0 flex-1 flex-col gap-3">
                  <div class="flex flex-wrap items-center gap-3">
                    <label
                      for="perfil-foto"
                      class="relative inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md border border-border bg-secondary px-4 text-sm font-medium text-secondary-foreground hover:bg-secondary/80 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-card"
                      [class.pointer-events-none]="uploading()"
                      [class.opacity-60]="uploading()"
                      [attr.aria-disabled]="uploading() ? 'true' : null"
                    >
                      {{ uploading() ? 'Subiendo…' : 'Subir foto' }}
                      <input
                        id="perfil-foto"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        class="sr-only"
                        [attr.aria-invalid]="!!photoError()"
                        [attr.aria-describedby]="photoError() ? 'perfil-foto-error' : null"
                        (change)="onPhotoSelected($event)"
                      />
                    </label>
                  </div>
                  <p class="text-xs text-muted-foreground">JPG, PNG o WebP. Máximo 5 MB.</p>
                  @if (photoError()) {
                    <p
                      id="perfil-foto-error"
                      role="alert"
                      tabindex="-1"
                      class="text-sm font-medium text-destructive"
                    >
                      {{ photoError() }}
                    </p>
                  }
                </div>
              </div>
            </section>

            <section
              class="flex flex-col gap-4 border-t border-border pt-6"
              aria-labelledby="perfil-presentacion"
            >
              <h2 id="perfil-presentacion" class="text-base font-semibold text-foreground">
                Presentación
              </h2>
              <app-text-field
                fieldId="perfil-cargo"
                label="Cargo"
                autocomplete="organization-title"
                inputClass="h-11 sm:h-10"
                [required]="true"
                [maxLength]="MAX_POSITION_LENGTH"
                [value]="form().position"
                [error]="errors().position"
                hint="Aparece debajo de tu nombre en «Nuestro equipo»."
                (valueChange)="patch('position', $event)"
              />
              <app-textarea-field
                fieldId="perfil-descripcion"
                label="Breve descripción"
                [rows]="5"
                [required]="true"
                [maxLength]="MAX_DESCRIPTION_LENGTH"
                [value]="form().description"
                [error]="errors().description"
                [counter]="descriptionLength(form().description) + '/500 caracteres'"
                (valueChange)="patch('description', $event)"
              />
            </section>

            @if (submitError()) {
              <p appAlertMessage>{{ submitError() }}</p>
            }
            @if (notice()) {
              <p role="status" class="flex items-center gap-2 text-sm font-medium text-success">
                <svg lucideCircleCheck class="size-4 shrink-0" aria-hidden="true"></svg>
                {{ notice() }}
              </p>
            }

            <div
              class="sticky bottom-0 z-10 -mx-5 -mb-5 flex flex-col gap-3 border-t border-border bg-card px-5 pb-5 pt-4 sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-6 lg:mx-0 lg:mb-0 lg:px-0 lg:pb-0"
            >
              <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p class="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
                  @if (dirty()) {
                    Tienes cambios sin guardar.
                  } @else {
                    <svg lucideCircleCheck class="size-4 shrink-0 text-success" aria-hidden="true"></svg>
                    Todo guardado.
                  }
                </p>
                <button type="submit" appBigButton size="md" [disabled]="saving() || !dirty()">
                  {{ saving() ? 'Guardando…' : 'Guardar cambios' }}
                </button>
              </div>
            </div>
          </div>
        </form>

        <aside class="flex flex-col gap-4 self-start lg:sticky lg:top-6" aria-labelledby="perfil-vista-previa">
          <div>
            <h2 id="perfil-vista-previa" class="card-title">Vista previa</h2>
            <p class="card-subtitle">Así aparece tu tarjeta en «Nuestro equipo».</p>
          </div>

          <div class="flex items-center gap-3 rounded-md border border-input bg-card p-4">
            @if (photoPreview() || photoUrl()) {
              <img
                [src]="photoPreview() ?? photoUrl()"
                alt=""
                class="size-12 shrink-0 rounded-full object-cover"
              />
            } @else {
              <span
                class="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
                aria-hidden="true"
              >
                {{ initials() }}
              </span>
            }
            <span class="flex min-w-0 flex-col">
              <span class="text-base font-medium leading-tight text-foreground">
                {{ previewName() || '—' }}
              </span>
              <span class="text-sm text-muted-foreground">
                {{ previewPosition() || '—' }}
              </span>
              <span class="text-sm text-muted-foreground text-pretty">
                {{ previewDescription() || '—' }}
              </span>
            </span>
          </div>

          <p class="border-t border-border pt-3 text-xs text-muted-foreground text-pretty">
            La foto se publica al subirla. El resto de los cambios se publica al guardar.
          </p>
        </aside>
      </div>
    }
  `,
})
export class AssistantProfilePage implements OnInit {
  private readonly store = inject(AppStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly MAX_DESCRIPTION_LENGTH = MAX_DESCRIPTION_LENGTH;
  protected readonly MAX_POSITION_LENGTH = MAX_POSITION_LENGTH;
  protected readonly descriptionLength = (value: string): number => value.length;

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly uploading = signal(false);
  protected readonly form = signal<AssistantProfileForm>({ ...EMPTY_FORM });
  protected readonly errors = signal<AssistantProfileErrors>({});
  protected readonly photoUrl = signal<string | null>(null);
  protected readonly photoPreview = signal<string | null>(null);
  protected readonly photoError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly submitError = signal<string | null>(null);

  /** Normalised snapshot of the last persisted form, used only to detect unsaved changes. */
  private readonly savedSnapshot = signal(this.snapshot(EMPTY_FORM));

  protected readonly dirty = computed(() => this.snapshot(this.form()) !== this.savedSnapshot());

  protected readonly initials = computed(() =>
    [this.form().firstName, this.form().firstSurname]
      .map((part) => (part ?? '').trim().charAt(0))
      .join('')
      .toUpperCase(),
  );

  protected readonly previewName = computed(() => composeFullName(this.form()));

  protected readonly previewDescription = computed(() => this.form().description.trim());

  protected readonly previewPosition = computed(() => this.form().position.trim());

  protected readonly identityLine = computed(() => {
    const name = this.previewName();
    const position = this.previewPosition();
    return [name, position].filter((part) => part.length > 0).join(' · ');
  });

  protected readonly completeness = computed(() => {
    const form = this.form();
    const hasName =
      (form.firstName ?? '').trim().length > 0 && (form.firstSurname ?? '').trim().length > 0;
    const checks = [
      hasName,
      this.previewPosition().length > 0,
      this.previewDescription().length > 0,
      !!(this.photoPreview() ?? this.photoUrl()),
    ];
    const done = checks.filter(Boolean).length;
    return { done, total: checks.length, percent: Math.round((done / checks.length) * 100) };
  });

  protected readonly missingLabels = computed(() => {
    const form = this.form();
    const missing: string[] = [];
    if (
      (form.firstName ?? '').trim().length === 0 ||
      (form.firstSurname ?? '').trim().length === 0
    ) {
      missing.push('Tu nombre completo');
    }
    if (this.previewPosition().length === 0) missing.push('Tu cargo');
    if (this.previewDescription().length === 0) missing.push('Tu presentación');
    if (!(this.photoPreview() ?? this.photoUrl())) missing.push('Tu foto de perfil');
    return missing;
  });

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      this.applyProfile(await this.store.assistantProfile());
    } catch {
      this.loadError.set(LOAD_ERROR);
    } finally {
      this.loading.set(false);
    }
  }

  protected patch(
    field: 'firstName' | 'secondName' | 'firstSurname' | 'secondSurname' | 'position' | 'description',
    value: string,
  ): void {
    this.form.update((form) => ({ ...form, [field]: value }));
    this.clearError(field);
  }

  /** Reads the chosen file and uploads it right away, so a single button does both. */
  protected async onPhotoSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    const error = validateDentistPhoto(file);
    this.photoError.set(error);
    this.notice.set(null);
    if (error) {
      this.photoPreview.set(null);
      return;
    }
    this.uploading.set(true);
    this.submitError.set(null);
    this.photoPreview.set(
      typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null,
    );
    try {
      const profile = await this.store.uploadAssistantPhoto(file);
      // Only the photo changed: the fields she is still editing survive the upload, so
      // saving right after it does not drop what she just wrote.
      this.photoUrl.set(profile.photoUrl);
      this.photoPreview.set(null);
      this.notice.set('Actualizaste tu foto de perfil.');
    } catch (caught) {
      this.photoPreview.set(null);
      this.photoError.set(
        caught instanceof ApiError && caught.status === 502 ? PHOTO_FAILURE : (caught as Error).message,
      );
      this.focusFirstInvalid();
    } finally {
      this.uploading.set(false);
    }
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.notice.set(null);
    this.submitError.set(null);
    const form = this.form();
    const errors = validateAssistantProfile(form);
    this.errors.set(errors);
    if (Object.keys(errors).length > 0) {
      this.focusFirstInvalid();
      return;
    }
    this.saving.set(true);
    try {
      const saved = await this.store.saveAssistantProfile(this.toPayload(form));
      this.applyProfile(saved);
      this.notice.set('Guardaste los cambios de tu perfil.');
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 400) {
        const field = SERVER_FIELD_ERRORS[caught.message];
        if (field) {
          this.errors.update((current) => ({ ...current, [field]: caught.message }));
          this.focusFirstInvalid();
        } else {
          this.submitError.set(caught.message);
        }
      } else {
        this.submitError.set(
          caught instanceof ApiError ? caught.message : 'No pudimos guardar tu perfil. Intenta de nuevo.',
        );
      }
    } finally {
      this.saving.set(false);
    }
  }

  private toPayload(form: AssistantProfileForm): AssistantProfilePayload {
    return {
      firstName: form.firstName.trim(),
      secondName: form.secondName.trim() || null,
      firstSurname: form.firstSurname.trim(),
      secondSurname: form.secondSurname.trim() || null,
      position: form.position.trim(),
      description: form.description.trim(),
    };
  }

  private applyProfile(profile: AssistantProfile): void {
    const form: AssistantProfileForm = {
      firstName: profile.firstName,
      secondName: profile.secondName ?? '',
      firstSurname: profile.firstSurname,
      secondSurname: profile.secondSurname ?? '',
      position: profile.position,
      description: profile.description,
    };
    this.form.set(form);
    this.savedSnapshot.set(this.snapshot(form));
    this.photoUrl.set(profile.photoUrl);
    this.photoPreview.set(null);
  }

  private snapshot(form: AssistantProfileForm): string {
    return JSON.stringify({
      firstName: (form.firstName ?? '').trim(),
      secondName: form.secondName.trim(),
      firstSurname: (form.firstSurname ?? '').trim(),
      secondSurname: form.secondSurname.trim(),
      position: (form.position ?? '').trim(),
      description: form.description.trim(),
    });
  }

  private clearError(field: string): void {
    const key = field as keyof AssistantProfileErrors;
    if (!this.errors()[key]) return;
    this.errors.update((errors) => {
      const next = { ...errors };
      delete next[key];
      return next;
    });
  }

  private focusFirstInvalid(): void {
    setTimeout(() => {
      this.host.nativeElement
        .querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')
        ?.focus();
    });
  }
}
