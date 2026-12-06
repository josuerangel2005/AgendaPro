import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { LucidePlus } from '@lucide/angular';
import { AdminProcedureDto } from '../../../core/api/clinic-api';
import {
  PROCEDURE_DURATION_RANGE_MESSAGE,
  PROCEDURE_MAX_MINUTES,
  PROCEDURE_MIN_MINUTES,
} from '../../../core/domain';
import { AppStore } from '../../../core/services/app-store.service';
import { AlertMessage } from '../../../shared/ui/alert-message';
import { BigButton } from '../../../shared/ui/big-button';
import { TextField } from '../../../shared/ui/field';
import { Modal } from '../../../shared/ui/modal';
import { DentistMultiSelect } from '../components/dentist-multi-select';
import { ProceduresAdminApi } from '../data/procedures-admin-api';

const NAME_REQUIRED = 'El nombre del procedimiento es obligatorio.';
const DURATION_REQUIRED = 'Escribe la duración en minutos.';
const DENTIST_REQUIRED = 'Seleccione al menos un odontólogo.';

/**
 * The duration is a whole number of minutes: every character that is not a digit is
 * dropped as it is typed or pasted, so the field never holds text (CP-RF12-02).
 */
export function sanitizeMinutesInput(value: string): string {
  return value.replace(/\D/g, '');
}

@Component({
  selector: 'app-admin-procedures-page',
  imports: [AlertMessage, BigButton, DentistMultiSelect, TextField, Modal, LucidePlus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    <div class="page-header flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <h1 class="page-title">Procedimientos</h1>
        <p class="page-subtitle text-pretty">
          Crea los procedimientos de la clínica y define qué odontólogos los realizan.
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          appBigButton
          variant="ghost"
          size="md"
          [disabled]="loading()"
          (click)="reload()"
        >
          Actualizar
        </button>
        <button type="button" appBigButton size="md" (click)="openCreate()">
          <svg lucidePlus class="size-5" aria-hidden="true"></svg>
          Agregar procedimiento
        </button>
      </div>
    </div>

    @if (error()) {
      <p appAlertMessage>{{ error() }}</p>
    }

    @if (notice()) {
      <p role="status" class="rounded-md border border-success/40 bg-success/10 px-4 py-3 text-sm font-medium">
        {{ notice() }}
      </p>
    }

    <section class="card flex flex-col gap-4" aria-labelledby="procedimientos-lista">
      <div>
        <h2 id="procedimientos-lista" class="text-xl font-semibold text-foreground">
          Procedimientos registrados
        </h2>
        <p class="mt-0.5 text-sm text-muted-foreground">
          Ajusta los odontólogos de cada procedimiento y actívalo o desactívalo.
        </p>
      </div>

      @if (loading()) {
        <p role="status" class="text-sm text-muted-foreground">Cargando procedimientos…</p>
      } @else if (procedures().length === 0) {
        <p
          role="status"
          class="rounded-md border border-border px-4 py-5 text-center text-sm text-muted-foreground"
        >
          Aún no hay procedimientos registrados.
        </p>
      } @else {
        <ul class="flex flex-col gap-4">
          @for (procedure of procedures(); track procedure.id) {
            <li class="flex flex-col gap-3 rounded-md border border-border p-4">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 class="text-base font-semibold text-foreground">{{ procedure.name }}</h3>
                  <p class="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <span>{{ procedure.durationMinutes }} min</span>
                    <span
                      class="inline-flex rounded-full px-2 py-0.5 text-xs font-semibold"
                      [class]="procedure.active ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground'"
                    >
                      {{ procedure.active ? 'Activo' : 'Inactivo' }}
                    </span>
                  </p>
                </div>
                <div class="flex flex-wrap gap-2">
                  <button
                    type="button"
                    appBigButton
                    variant="secondary"
                    size="md"
                    (click)="startEditing(procedure)"
                  >
                    Editar odontólogos
                  </button>
                  @if (procedure.active) {
                    <button
                      type="button"
                      appBigButton
                      variant="ghost"
                      size="md"
                      [disabled]="saving()"
                      (click)="askSetActive(procedure, false)"
                    >
                      Desactivar
                    </button>
                  } @else {
                    <button
                      type="button"
                      appBigButton
                      variant="ghost"
                      size="md"
                      [disabled]="saving()"
                      (click)="askSetActive(procedure, true)"
                    >
                      Activar
                    </button>
                  }
                </div>
              </div>

              <p class="text-sm text-muted-foreground">{{ dentistNames(procedure) }}</p>

              @if (pendingToggle()?.id === procedure.id) {
                <div
                  class="flex flex-col gap-3 rounded-md border border-border bg-muted px-4 py-3"
                  role="alertdialog"
                  aria-labelledby="confirmar-desactivar-{{ procedure.id }}"
                  (keydown.escape)="cancelToggle()"
                  tabindex="-1"
                >
                  <p id="confirmar-desactivar-{{ procedure.id }}" class="text-sm">
                    ¿Desactivar {{ procedure.name }}? Podrás activarlo de nuevo cuando quieras.
                  </p>
                  <div class="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      appBigButton
                      variant="ghost"
                      size="md"
                      (click)="cancelToggle()"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      appBigButton
                      variant="danger"
                      size="md"
                      [disabled]="saving()"
                      (click)="confirmToggle()"
                    >
                      Desactivar
                    </button>
                  </div>
                </div>
              }

              @if (editingId() === procedure.id) {
                <div class="flex flex-col gap-3 border-t border-border pt-3">
                  <app-dentist-multi-select
                    fieldId="procedimiento-odontologos-edicion"
                    [dentists]="dentists()"
                    [selectedIds]="editingDentistIds()"
                    (selectionChange)="setEditingDentists($event)"
                  />
                  @if (editError()) {
                    <p appAlertMessage>{{ editError() }}</p>
                  }
                  <div class="flex justify-end gap-2">
                    <button
                      type="button"
                      appBigButton
                      variant="ghost"
                      size="md"
                      (click)="cancelEditing()"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      appBigButton
                      size="md"
                      [disabled]="saving()"
                      (click)="saveDentists(procedure)"
                    >
                      Guardar odontólogos
                    </button>
                  </div>
                </div>
              }
            </li>
          }
        </ul>
      }

    </section>

    <app-modal
      [open]="formOpen()"
      (closed)="closeForm()"
      title="Nuevo procedimiento"
      description="Todo procedimiento debe tener al menos un odontólogo activo."
      layout="side"
      widthClass="max-w-[29.16rem]"
    >
      <form class="flex flex-col gap-4" (submit)="save($event)" novalidate>
        <div class="flex flex-col gap-4">
          <app-text-field
            fieldId="procedimiento-nombre"
            label="Nombre"
            inputClass="h-11 sm:h-10"
            [required]="true"
            [value]="name()"
            [error]="nameError() ?? undefined"
            (valueChange)="setName($event)"
          />
          <app-text-field
            fieldId="procedimiento-duracion"
            label="Duración (en minutos)"
            inputClass="h-11 sm:h-10"
            inputMode="numeric"
            placeholder="ej: 30"
            [required]="true"
            hint="Escribe los minutos que dura el procedimiento, de 5 a 480."
            [sanitize]="sanitizeMinutes"
            [value]="duration()"
            [error]="durationError() ?? undefined"
            (valueChange)="setDuration($event)"
          />
          <div class="flex flex-col gap-2">
            <app-dentist-multi-select
              fieldId="procedimiento-odontologos"
              [dentists]="dentists()"
              [selectedIds]="selectedDentistIds()"
              (selectionChange)="setSelectedDentists($event)"
            />
            @if (dentistError()) {
              <p appAlertMessage>{{ dentistError() }}</p>
            }
          </div>
        </div>

        @if (formError()) {
          <p appAlertMessage>{{ formError() }}</p>
        }

        <div class="flex flex-wrap justify-end gap-2">
          <button type="submit" appBigButton size="md" [disabled]="saving()">
            Guardar procedimiento
          </button>
          <button type="button" appBigButton variant="secondary" size="md" (click)="closeForm()">
            Cancelar
          </button>
        </div>
      </form>
    </app-modal>
  `,
})
export class AdminProceduresPage implements OnInit {
  private readonly api = inject(ProceduresAdminApi);
  private readonly store = inject(AppStore);

  protected readonly procedures = this.api.procedures;
  protected readonly dentists = this.store.dentists;
  protected readonly loading = this.api.loading;
  protected readonly saving = this.api.saving;
  protected readonly error = this.api.error;

  protected readonly minDuration = PROCEDURE_MIN_MINUTES;
  protected readonly maxDuration = PROCEDURE_MAX_MINUTES;
  protected readonly sanitizeMinutes = sanitizeMinutesInput;

  protected readonly name = signal('');
  protected readonly duration = signal('');
  protected readonly selectedDentistIds = signal<readonly string[]>([]);
  protected readonly nameError = signal<string | null>(null);
  protected readonly durationError = signal<string | null>(null);
  protected readonly dentistError = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  readonly formOpen = signal(false);

  protected readonly editingId = signal<number | null>(null);
  protected readonly editingDentistIds = signal<readonly string[]>([]);
  protected readonly editError = signal<string | null>(null);

  protected readonly notice = signal<string | null>(null);
  protected readonly pendingToggle = signal<AdminProcedureDto | null>(null);

  ngOnInit(): void {
    void this.store.ensureCatalogs();
    void this.api.load();
  }

  protected reload(): void {
    void this.api.load();
  }

  protected setName(value: string): void {
    this.name.set(value);
    this.nameError.set(null);
    this.formError.set(null);
  }

  protected setDuration(value: string): void {
    this.duration.set(value);
    this.durationError.set(null);
    this.formError.set(null);
  }

  protected setSelectedDentists(ids: readonly string[]): void {
    this.selectedDentistIds.set(ids);
    this.dentistError.set(null);
    this.formError.set(null);
  }

  private resetCreateForm(): void {
    this.name.set('');
    this.duration.set('');
    this.selectedDentistIds.set([]);
    this.nameError.set(null);
    this.durationError.set(null);
    this.dentistError.set(null);
    this.formError.set(null);
  }

  openCreate(): void {
    this.resetCreateForm();
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.resetCreateForm();
  }

  protected save(event: Event): void {
    event.preventDefault();
    this.notice.set(null);

    const name = this.name().trim();
    const durationText = this.duration().trim();
    const durationMinutes = Number(durationText);
    const durationError = this.durationErrorMessage(durationText, durationMinutes);
    const dentistIds = this.selectedDentistIds();

    this.nameError.set(name.length === 0 ? NAME_REQUIRED : null);
    this.durationError.set(durationError);
    this.dentistError.set(dentistIds.length === 0 ? DENTIST_REQUIRED : null);
    if (!name || durationError || dentistIds.length === 0) return;

    void this.api
      .create({
        name,
        durationMinutes,
        dentistIds: dentistIds.map(Number),
      })
      .then((saved) => {
        if (!saved) {
          this.formError.set(this.api.error());
          return;
        }
        this.notice.set('Procedimiento guardado.');
        this.closeForm();
      });
  }

  /**
   * CP-RF12-02: the auxiliary writes the minutes; only a whole number from 5 to 480 is
   * accepted, and the backend answers the same message when the API is called directly.
   */
  private durationErrorMessage(text: string, minutes: number): string | null {
    if (text.length === 0) return DURATION_REQUIRED;
    if (!Number.isInteger(minutes) || minutes < this.minDuration || minutes > this.maxDuration) {
      return PROCEDURE_DURATION_RANGE_MESSAGE;
    }
    return null;
  }

  protected dentistNames(procedure: AdminProcedureDto): string {
    const byId = new Map(this.dentists().map((dentist) => [String(dentist.id), dentist]));
    const names = procedure.dentistIds
      .map((id) => byId.get(String(id))?.name)
      .filter((name): name is string => Boolean(name));
    if (names.length === 0) return 'Todos los odontólogos activos';
    return `Odontólogos: ${names.join(', ')}`;
  }

  protected startEditing(procedure: AdminProcedureDto): void {
    this.editingId.set(procedure.id);
    this.editingDentistIds.set(procedure.dentistIds.map(String));
    this.editError.set(null);
    this.notice.set(null);
  }

  protected cancelEditing(): void {
    this.editingId.set(null);
    this.editingDentistIds.set([]);
    this.editError.set(null);
  }

  protected setEditingDentists(ids: readonly string[]): void {
    this.editingDentistIds.set(ids);
    this.editError.set(null);
  }

  protected saveDentists(procedure: AdminProcedureDto): void {
    const dentistIds = this.editingDentistIds();
    if (dentistIds.length === 0) {
      this.editError.set(DENTIST_REQUIRED);
      return;
    }

    void this.api.updateDentists(procedure.id, dentistIds.map(Number)).then((saved) => {
      if (!saved) {
        this.editError.set(this.api.error());
        return;
      }
      this.cancelEditing();
      this.notice.set('Odontólogos actualizados.');
    });
  }

  protected askSetActive(procedure: AdminProcedureDto, active: boolean): void {
    if (active) {
      this.setActive(procedure, true);
      return;
    }
    this.notice.set(null);
    this.pendingToggle.set(procedure);
  }

  protected cancelToggle(): void {
    this.pendingToggle.set(null);
  }

  protected confirmToggle(): void {
    const procedure = this.pendingToggle();
    if (!procedure) return;
    this.pendingToggle.set(null);
    this.setActive(procedure, false);
  }

  protected setActive(procedure: AdminProcedureDto, active: boolean): void {
    this.notice.set(null);
    void this.api.setActive(procedure.id, active).then((saved) => {
      if (saved) this.notice.set(active ? 'Procedimiento activado.' : 'Procedimiento desactivado.');
    });
  }
}
