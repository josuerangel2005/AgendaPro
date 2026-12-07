import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import {
  LucideChevronDown,
  LucideClock,
  LucideListFilter,
  LucideLock,
  LucideLockOpen,
  LucidePencil,
  LucidePlus,
  LucideSearch,
} from '@lucide/angular';
import { AdminProcedureDto } from '../../../core/api/clinic-api';
import { Dentist } from '../../../core/models';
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
const PRICE_REQUIRED = 'Escribe el precio del procedimiento.';
const PRICE_INVALID = 'El precio debe ser un número entero mayor o igual a 0.';
const DENTIST_REQUIRED = 'Seleccione al menos un odontólogo.';

const COP_FORMAT = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

/** Formats the price in Colombian pesos without decimals. */
export function formatCop(value: number): string {
  return COP_FORMAT.format(value);
}

/**
 * The duration is a whole number of minutes: every character that is not a digit is
 * dropped as it is typed or pasted, so the field never holds text (CP-RF12-02).
 */
export function sanitizeMinutesInput(value: string): string {
  return value.replace(/\D/g, '');
}

/** Same rule as the duration: the price field only ever holds digits (whole COP). */
export function sanitizePriceInput(value: string): string {
  return value.replace(/\D/g, '');
}

@Component({
  selector: 'app-admin-procedures-page',
  imports: [
    AlertMessage,
    BigButton,
    DentistMultiSelect,
    TextField,
    Modal,
    LucideChevronDown,
    LucideClock,
    LucideListFilter,
    LucideLock,
    LucideLockOpen,
    LucidePencil,
    LucidePlus,
    LucideSearch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    <div class="page-header grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2">
      <h1 class="page-title">Procedimientos</h1>
      <div class="flex items-center gap-2 justify-self-end lg:row-span-2 lg:self-center">
        <span class="hidden lg:inline-flex">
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
        </span>
        <button type="button" appBigButton size="md" (click)="openCreate()">
          <svg lucidePlus aria-hidden="true"></svg>
          Agregar<span class="hidden sm:inline">procedimiento</span>
        </button>
      </div>
      <p class="page-subtitle col-span-2 text-pretty lg:col-span-1">
        Crea los procedimientos de la clínica y define qué odontólogos los realizan.
      </p>
    </div>

    @if (error()) {
      <p appAlertMessage>{{ error() }}</p>
    }

    @if (notice()) {
      <p role="status" class="rounded-md border border-success/40 bg-success/10 px-4 py-3 text-sm font-medium">
        {{ notice() }}
      </p>
    }

    <section class="card flex flex-col gap-5" aria-labelledby="procedimientos-lista">
      <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 id="procedimientos-lista" class="card-title">Procedimientos registrados</h2>
          <p class="card-subtitle hidden lg:block">
            Ajusta los odontólogos de cada procedimiento y actívalo o desactívalo.
          </p>
        </div>

        <!-- Search and filter are client-side: the panel already holds every procedure. -->
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div class="relative w-full sm:w-64">
            <svg
              lucideSearch
              class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            ></svg>
            <input
              type="search"
              data-testid="procedure-search"
              class="field pr-3 pl-9"
              placeholder="Buscar procedimiento…"
              aria-label="Buscar procedimiento por nombre"
              [value]="query()"
              (input)="setQuery($event)"
            />
          </div>

          <div class="relative w-full sm:w-52">
            <svg
              lucideListFilter
              class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground lg:hidden"
              aria-hidden="true"
            ></svg>
            <select
              id="procedure-dentist-filter"
              data-testid="procedure-dentist-filter"
              class="field appearance-none pl-9 lg:pl-3"
              aria-label="Filtrar por odontólogo"
              [value]="dentistFilter()"
              (change)="setDentistFilter($event)"
            >
              <option value="">Odontólogos</option>
              @for (dentist of dentists(); track dentist.id) {
                <option [value]="dentist.id">{{ dentist.name }}</option>
              }
            </select>
            <svg
              lucideChevronDown
              class="pointer-events-none absolute top-1/2 right-3 hidden size-4 -translate-y-1/2 text-muted-foreground lg:block"
              aria-hidden="true"
            ></svg>
          </div>
        </div>
      </div>

      @if (loading()) {
        <p role="status" class="text-sm text-muted-foreground">Cargando procedimientos…</p>
      } @else if (procedures().length === 0) {
        <p
          role="status"
          class="rounded-md border border-border bg-background px-4 py-5 text-center text-sm text-muted-foreground"
        >
          Aún no hay procedimientos registrados.
        </p>
      } @else if (filteredProcedures().length === 0) {
        <p
          role="status"
          class="rounded-md border border-border bg-background px-4 py-5 text-center text-sm text-muted-foreground"
        >
          No hay procedimientos que coincidan con la búsqueda.
        </p>
      } @else {
        <ul class="flex flex-col gap-3">
          @for (procedure of filteredProcedures(); track procedure.id) {
            <li
              class="flex flex-col gap-3 rounded-xl border border-border bg-background p-4"
            >
              <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div class="flex min-w-0 flex-col gap-2">
                  <!-- Phones keep the duration and the state beside the name; from lg they
                       drop under it, as the desktop mockup lays the row out. -->
                  <div
                    class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 lg:flex-col lg:items-start lg:gap-1"
                  >
                    <h3 class="text-base font-semibold text-foreground">{{ procedure.name }}</h3>
                    <p class="flex items-center gap-2 text-sm text-muted-foreground">
                      <svg lucideClock class="size-4 shrink-0" aria-hidden="true"></svg>
                      <span>{{ procedure.durationMinutes }} min</span>
                      <span aria-hidden="true">·</span>
                      <span>{{ formatCop(procedure.priceCop) }}</span>
                      <span
                        class="inline-flex rounded-full px-2 py-0.5 text-xs font-semibold"
                        [class]="
                          procedure.active
                            ? 'bg-success/15 text-success'
                            : 'bg-muted-foreground/15 text-muted-foreground'
                        "
                      >
                        {{ procedure.active ? 'Activo' : 'Inactivo' }}
                      </span>
                    </p>
                  </div>

                  @let assigned = procedureDentists(procedure);
                  @if (assigned.length === 0) {
                    <p class="text-sm text-muted-foreground">Todos los odontólogos activos</p>
                  } @else {
                    <ul class="flex flex-wrap items-center gap-1.5">
                      @for (dentist of assigned; track dentist.id) {
                        <li
                          class="inline-flex items-center gap-1.5 rounded-full bg-muted-foreground/10 py-0.5 pr-3 pl-0.5 text-xs font-medium text-foreground"
                        >
                          <span
                            class="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-muted-foreground/20 text-[0.65rem] font-semibold"
                            aria-hidden="true"
                          >
                            {{ dentist.initials }}
                          </span>
                          {{ dentist.name }}
                        </li>
                      }
                    </ul>
                  }
                </div>

                <div
                  class="flex flex-wrap gap-2 border-t border-border pt-2 lg:shrink-0 lg:border-0 lg:pt-0"
                >
                  <button
                    type="button"
                    appBigButton
                    variant="link"
                    size="md"
                    class="flex-1 px-3 text-sm whitespace-nowrap sm:text-base lg:flex-none"
                    (click)="openDetails(procedure)"
                    [attr.aria-label]="'Editar ' + procedure.name"
                  >
                    <svg lucidePencil aria-hidden="true"></svg>
                    Editar
                  </button>
                  <button
                    type="button"
                    appBigButton
                    variant="link"
                    size="md"
                    class="flex-1 px-3 text-sm whitespace-nowrap sm:text-base lg:flex-none"
                    (click)="startEditing(procedure)"
                    [attr.aria-label]="'Editar odontólogos de ' + procedure.name"
                  >
                    Odontólogos
                  </button>
                  @if (procedure.active) {
                    <button
                      type="button"
                      appBigButton
                      variant="dangerLink"
                      size="md"
                      class="shrink-0 px-3 text-sm whitespace-nowrap sm:text-base"
                      [disabled]="saving()"
                      (click)="askSetActive(procedure, false)"
                    >
                      <svg lucideLock aria-hidden="true"></svg>
                      Eliminar
                    </button>
                  } @else {
                    <button
                      type="button"
                      appBigButton
                      variant="successLink"
                      size="md"
                      class="shrink-0 px-3 text-sm whitespace-nowrap sm:text-base"
                      [disabled]="saving()"
                      (click)="askSetActive(procedure, true)"
                    >
                      <svg lucideLockOpen aria-hidden="true"></svg>
                      Activar
                    </button>
                  }
                </div>
              </div>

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
                      Guardar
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
          <app-text-field
            fieldId="procedimiento-precio"
            label="Precio (COP)"
            inputClass="h-11 sm:h-10"
            inputMode="numeric"
            placeholder="ej: 120000"
            [required]="true"
            hint="Precio en pesos colombianos, sin decimales."
            [sanitize]="sanitizePrice"
            [value]="price()"
            [error]="priceError() ?? undefined"
            (valueChange)="setPrice($event)"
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

    <app-modal
      [open]="detailsOpen()"
      (closed)="closeDetails()"
      title="Editar procedimiento"
      description="Actualiza el nombre, la duración y el precio del procedimiento."
      layout="side"
      widthClass="max-w-[29.16rem]"
    >
      <form class="flex flex-col gap-4" (submit)="saveDetails($event)" novalidate>
        <app-text-field
          fieldId="procedimiento-editar-nombre"
          label="Nombre"
          inputClass="h-11 sm:h-10"
          [required]="true"
          [value]="editName()"
          [error]="editNameError() ?? undefined"
          (valueChange)="setEditName($event)"
        />
        <app-text-field
          fieldId="procedimiento-editar-duracion"
          label="Duración (en minutos)"
          inputClass="h-11 sm:h-10"
          inputMode="numeric"
          [required]="true"
          hint="Escribe los minutos que dura el procedimiento, de 5 a 480."
          [sanitize]="sanitizeMinutes"
          [value]="editDuration()"
          [error]="editDurationError() ?? undefined"
          (valueChange)="setEditDuration($event)"
        />
        <app-text-field
          fieldId="procedimiento-editar-precio"
          label="Precio (COP)"
          inputClass="h-11 sm:h-10"
          inputMode="numeric"
          [required]="true"
          hint="Precio en pesos colombianos, sin decimales."
          [sanitize]="sanitizePrice"
          [value]="editPrice()"
          [error]="editPriceError() ?? undefined"
          (valueChange)="setEditPrice($event)"
        />
        @if (detailsError()) {
          <p appAlertMessage>{{ detailsError() }}</p>
        }
        <div class="flex flex-wrap justify-end gap-2">
          <button type="submit" appBigButton size="md" [disabled]="saving()">Guardar cambios</button>
          <button type="button" appBigButton variant="secondary" size="md" (click)="closeDetails()">
            Cancelar
          </button>
        </div>
      </form>
    </app-modal>

    <app-modal
      [open]="pendingToggle() !== null"
      (closed)="cancelToggle()"
      [title]="pendingToggleTitle()"
      mobilePlacement="center"
      size="sm"
    >
      @if (pendingToggle()) {
        <div class="flex flex-col gap-4">
          <p class="text-sm leading-relaxed text-muted-foreground text-pretty">
            Se desactivará y dejará de aparecer en el catálogo público. Conservarás su historial.
          </p>
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              appBigButton
              variant="danger"
              size="md"
              [disabled]="saving()"
              (click)="confirmToggle()"
            >
              Sí, eliminar
            </button>
            <button type="button" appBigButton variant="secondary" size="md" (click)="cancelToggle()">
              Cancelar
            </button>
          </div>
        </div>
      }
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
  protected readonly sanitizePrice = sanitizePriceInput;
  protected readonly formatCop = formatCop;

  protected readonly name = signal('');
  protected readonly duration = signal('');
  protected readonly price = signal('');
  protected readonly selectedDentistIds = signal<readonly string[]>([]);
  protected readonly nameError = signal<string | null>(null);
  protected readonly durationError = signal<string | null>(null);
  protected readonly priceError = signal<string | null>(null);
  protected readonly dentistError = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  readonly formOpen = signal(false);

  protected readonly editingId = signal<number | null>(null);
  protected readonly editingDentistIds = signal<readonly string[]>([]);
  protected readonly editError = signal<string | null>(null);

  protected readonly detailsOpen = signal(false);
  protected readonly detailsId = signal<number | null>(null);
  protected readonly editName = signal('');
  protected readonly editDuration = signal('');
  protected readonly editPrice = signal('');
  protected readonly editNameError = signal<string | null>(null);
  protected readonly editDurationError = signal<string | null>(null);
  protected readonly editPriceError = signal<string | null>(null);
  protected readonly detailsError = signal<string | null>(null);

  protected readonly notice = signal<string | null>(null);
  protected readonly pendingToggle = signal<AdminProcedureDto | null>(null);
  /** Free text of the search box: a fragment of the procedure name. */
  protected readonly query = signal('');
  /** Dentist the list is narrowed to; `''` shows the procedures of every dentist. */
  protected readonly dentistFilter = signal('');
  protected readonly filteredProcedures = computed(() => {
    const search = this.query().trim().toLowerCase();
    const dentistId = this.dentistFilter();
    return this.procedures().filter((procedure) => {
      if (search !== '' && !procedure.name.toLowerCase().includes(search)) return false;
      if (dentistId !== '' && !procedure.dentistIds.map(String).includes(dentistId)) return false;
      return true;
    });
  });
  /** Question the confirmation modal asks before deactivating a procedure. */
  protected readonly pendingToggleTitle = computed(() => {
    const procedure = this.pendingToggle();
    return procedure ? `¿Eliminar ${procedure.name}?` : '';
  });

  ngOnInit(): void {
    void this.store.ensureCatalogs();
    void this.api.load();
  }

  protected setQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected setDentistFilter(event: Event): void {
    this.dentistFilter.set((event.target as HTMLSelectElement).value);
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

  protected setPrice(value: string): void {
    this.price.set(value);
    this.priceError.set(null);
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
    this.price.set('');
    this.selectedDentistIds.set([]);
    this.nameError.set(null);
    this.durationError.set(null);
    this.priceError.set(null);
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
    const priceText = this.price().trim();
    const priceCop = Number(priceText);
    const priceError = this.priceErrorMessage(priceText, priceCop);
    const dentistIds = this.selectedDentistIds();

    this.nameError.set(name.length === 0 ? NAME_REQUIRED : null);
    this.durationError.set(durationError);
    this.priceError.set(priceError);
    this.dentistError.set(dentistIds.length === 0 ? DENTIST_REQUIRED : null);
    if (!name || durationError || priceError || dentistIds.length === 0) return;

    void this.api
      .create({
        name,
        durationMinutes,
        priceCop,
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

  private priceErrorMessage(text: string, priceCop: number): string | null {
    if (text.length === 0) return PRICE_REQUIRED;
    if (!Number.isInteger(priceCop) || priceCop < 0) return PRICE_INVALID;
    return null;
  }

  /** Dentists of a procedure, resolved against the clinic catalog (initials included). */
  protected procedureDentists(procedure: AdminProcedureDto): Dentist[] {
    const byId = new Map(this.dentists().map((dentist) => [String(dentist.id), dentist]));
    return procedure.dentistIds
      .map((id) => byId.get(String(id)))
      .filter((dentist): dentist is Dentist => Boolean(dentist));
  }

  protected openDetails(procedure: AdminProcedureDto): void {
    this.detailsId.set(procedure.id);
    this.editName.set(procedure.name);
    this.editDuration.set(String(procedure.durationMinutes));
    this.editPrice.set(String(procedure.priceCop));
    this.editNameError.set(null);
    this.editDurationError.set(null);
    this.editPriceError.set(null);
    this.detailsError.set(null);
    this.notice.set(null);
    this.detailsOpen.set(true);
  }

  protected closeDetails(): void {
    this.detailsOpen.set(false);
    this.detailsId.set(null);
    this.detailsError.set(null);
  }

  protected setEditName(value: string): void {
    this.editName.set(value);
    this.editNameError.set(null);
    this.detailsError.set(null);
  }

  protected setEditDuration(value: string): void {
    this.editDuration.set(value);
    this.editDurationError.set(null);
    this.detailsError.set(null);
  }

  protected setEditPrice(value: string): void {
    this.editPrice.set(value);
    this.editPriceError.set(null);
    this.detailsError.set(null);
  }

  protected saveDetails(event: Event): void {
    event.preventDefault();
    const id = this.detailsId();
    if (id === null) return;
    const name = this.editName().trim();
    const durationText = this.editDuration().trim();
    const durationMinutes = Number(durationText);
    const durationError = this.durationErrorMessage(durationText, durationMinutes);
    const priceText = this.editPrice().trim();
    const priceCop = Number(priceText);
    const priceError = this.priceErrorMessage(priceText, priceCop);

    this.editNameError.set(name.length === 0 ? NAME_REQUIRED : null);
    this.editDurationError.set(durationError);
    this.editPriceError.set(priceError);
    if (!name || durationError || priceError) return;

    void this.api.update(id, { name, durationMinutes, priceCop }).then((saved) => {
      if (!saved) {
        this.detailsError.set(this.api.error());
        return;
      }
      this.closeDetails();
      this.notice.set('Procedimiento actualizado.');
    });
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
      if (saved) {
        this.notice.set(active ? 'Procedimiento activado.' : 'Procedimiento eliminado (desactivado).');
      }
    });
  }
}
