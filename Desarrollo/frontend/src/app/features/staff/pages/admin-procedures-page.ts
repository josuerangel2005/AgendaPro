import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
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
import { Breadcrumb } from '../../../shared/ui/breadcrumb';
import { TextField } from '../../../shared/ui/field';
import { Icon } from '../../../shared/ui/icon';
import { Modal } from '../../../shared/ui/modal';
import { ToastService } from '../../../shared/ui/toast';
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
    Breadcrumb,
    DentistMultiSelect,
    TextField,
    Icon,
    Modal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    <div class="page-header grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2">
      <div class="min-w-0">
        <app-breadcrumb area="Configuración" />
        <h1 class="page-title">Procedimientos</h1>
      </div>
      <div class="flex items-center gap-2 justify-self-end lg:row-span-2 lg:self-center">
        <button
          type="button"
          appBigButton
          variant="ghost"
          size="md"
          class="!px-2"
          [disabled]="loading()"
          aria-label="Actualizar"
          (click)="reload()"
        >
          <app-icon name="rotate-ccw" class="size-4" />
        </button>
        <button type="button" appBigButton size="md" (click)="openCreate()">
          <app-icon name="plus" class="size-4" />
          Agregar<span class="hidden sm:inline">procedimiento</span>
        </button>
      </div>
      <p class="page-subtitle col-span-2 text-pretty lg:col-span-1">{{ subheading() }}</p>
    </div>

    <section class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Resumen de procedimientos">
      @for (stat of stats(); track stat.label) {
        <div class="card flex flex-col gap-1">
          <span class="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <app-icon [name]="stat.icon" class="size-4 text-brand" />
            {{ stat.label }}
          </span>
          <span class="text-2xl font-semibold tnum">{{ stat.value }}</span>
          <span class="text-xs text-muted-foreground">{{ stat.sub }}</span>
        </div>
      }
    </section>

    @if (error()) {
      <p appAlertMessage>{{ error() }}</p>
    }

    @if (notice()) {
      <p role="status" class="rounded-md border border-success/40 bg-success/10 px-4 py-3 text-sm font-medium">
        {{ notice() }}
      </p>
    }

    <section class="card flex flex-col gap-4" aria-labelledby="procedimientos-lista">
      <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <h2 id="procedimientos-lista" class="card-title">Procedimientos registrados</h2>

        <!-- Search and filter are client-side: the panel already holds every procedure. -->
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div class="relative w-full sm:w-64">
            <app-icon
              name="search"
              class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              data-testid="procedure-search"
              class="field pr-3 pl-9"
              placeholder="Buscar procedimiento"
              aria-label="Buscar procedimiento por nombre"
              [value]="query()"
              (input)="setQuery($event)"
            />
          </div>

          <select
            id="procedure-dentist-filter"
            data-testid="procedure-dentist-filter"
            class="field w-full sm:w-52"
            aria-label="Filtrar por odontólogo"
            [value]="dentistFilter()"
            (change)="setDentistFilter($event)"
          >
            <option value="">Odontólogos</option>
            @for (dentist of dentists(); track dentist.id) {
              <option [value]="dentist.id">{{ dentist.name }}</option>
            }
          </select>
        </div>
      </div>

      @if (loading()) {
        <p role="status" class="text-sm text-muted-foreground">Cargando procedimientos…</p>
      } @else if (procedures().length === 0) {
        <p role="status" class="rounded-md border border-border bg-background px-4 py-5 text-center text-sm text-muted-foreground">
          Aún no hay procedimientos registrados.
        </p>
      } @else if (filteredProcedures().length === 0) {
        <p role="status" class="px-5 py-16 text-center text-sm text-muted-foreground">
          No hay procedimientos que coincidan con la búsqueda.
        </p>
      } @else {
        <div data-testid="procedure-list" class="flex flex-col">
          <div
            class="hidden items-center gap-3 border-b px-4 pb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase md:grid md:grid-cols-[minmax(0,2.2fr)_90px_130px_minmax(0,1.4fr)_90px_96px]"
          >
            <span>Procedimiento</span>
            <span>Duración</span>
            <span>Precio</span>
            <span>Odontólogos</span>
            <span>Visible</span>
            <span class="sr-only">Acciones</span>
          </div>

          <ul class="flex flex-col">
            @for (procedure of filteredProcedures(); track procedure.id) {
              <li
                data-testid="procedure-row"
                class="grid gap-3 border-b px-4 py-3 last:border-0 md:grid-cols-[minmax(0,2.2fr)_90px_130px_minmax(0,1.4fr)_90px_96px] md:items-center"
                [class]="procedure.active ? '' : 'bg-mist/40'"
              >
                <!-- Identity: generic procedure tile, name and hidden badge. -->
                <div class="flex min-w-0 items-center gap-3">
                  <span
                    class="inline-flex size-10 shrink-0 items-center justify-center rounded-xl"
                    [class]="procedure.active ? 'bg-mist text-brand' : 'bg-ink/5 text-ink/40'"
                    aria-hidden="true"
                  >
                    <app-icon name="stethoscope" class="size-[18px]" />
                  </span>
                  <div class="min-w-0">
                    <p class="flex items-center gap-2 font-semibold text-foreground">
                      <span class="truncate">{{ procedure.name }}</span>
                      @if (!procedure.active) {
                        <span class="inline-flex shrink-0 rounded-full bg-ink/5 px-1.5 py-0.5 text-[10px] font-medium text-ink/50">
                          Oculto
                        </span>
                      }
                    </p>
                    <p class="text-xs text-muted-foreground tnum md:hidden">
                      {{ procedure.durationMinutes }} min · {{ formatCop(procedure.priceCop) }}
                    </p>
                  </div>
                </div>

                <div class="hidden items-center gap-1 whitespace-nowrap text-sm text-muted-foreground md:inline-flex">
                  <app-icon name="clock" class="size-4 shrink-0" />
                  {{ procedure.durationMinutes }} min
                </div>

                <div class="hidden whitespace-nowrap text-sm md:block">
                  {{ formatCop(procedure.priceCop) }}
                </div>

                <div class="flex min-w-0 items-center gap-2">
                  @let assigned = procedureDentists(procedure);
                  @if (assigned.length === 0) {
                    <span class="truncate text-sm text-muted-foreground">Todos los odontólogos activos</span>
                  } @else {
                    <div class="flex -space-x-2" aria-hidden="true">
                      @for (dentist of assigned.slice(0, 3); track dentist.id) {
                        <span
                          data-testid="dentist-avatar"
                          class="inline-flex size-7 items-center justify-center rounded-full bg-mist text-[10px] font-semibold text-brand ring-2 ring-white"
                          [title]="dentist.name"
                        >
                          {{ dentist.initials }}
                        </span>
                      }
                      @if (assigned.length > 3) {
                        <span class="inline-flex size-7 items-center justify-center rounded-full bg-ink/10 text-[10px] font-semibold text-ink/60 ring-2 ring-white">
                          +{{ assigned.length - 3 }}
                        </span>
                      }
                    </div>
                    <span class="truncate text-sm text-muted-foreground">
                      {{ assigned.length === 1 ? assigned[0].name : assigned.length + ' odontólogos' }}
                    </span>
                  }
                </div>

                <div class="flex items-center gap-2 md:justify-start">
                  <button
                    type="button"
                    role="switch"
                    class="switch shrink-0"
                    [attr.aria-checked]="procedure.active"
                    [attr.aria-label]="
                      (procedure.active ? 'Ocultar ' : 'Mostrar ') + procedure.name + ' a pacientes'
                    "
                    [disabled]="saving()"
                    (click)="toggleVisible(procedure)"
                  ></button>
                  <span class="hidden text-xs text-muted-foreground lg:inline">
                    {{ procedure.active ? 'Sí' : 'No' }}
                  </span>
                </div>

                <div class="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    class="inline-flex size-9 items-center justify-center rounded-full text-ink/70 transition-colors hover:bg-mist hover:text-brand focus-visible:ring-2 focus-visible:ring-ring"
                    [attr.aria-label]="'Editar ' + procedure.name"
                    (click)="openDetails(procedure)"
                  >
                    <app-icon name="pencil" class="size-4" />
                  </button>
                  <button
                    type="button"
                    class="inline-flex size-9 items-center justify-center rounded-full text-ink/70 transition-colors hover:bg-agenda-cancelada-bg hover:text-agenda-cancelada-ink focus-visible:ring-2 focus-visible:ring-ring"
                    [attr.aria-label]="'Eliminar ' + procedure.name"
                    [disabled]="saving()"
                    (click)="askSetActive(procedure, false)"
                  >
                    <app-icon name="trash-2" class="size-4" />
                  </button>
                </div>
              </li>
            }
          </ul>
        </div>
      }

      <p class="flex items-start gap-2 rounded-md bg-mist px-4 py-3 text-xs text-muted-foreground">
        <app-icon name="info" class="mt-0.5 size-4 shrink-0 text-brand" />
        Los precios son de referencia. El valor final del tratamiento se confirma con el paciente en la valoración.
      </p>
    </section>

    <app-modal
      [open]="formOpen()"
      (closed)="closeForm()"
      title="Nuevo procedimiento"
      description="Duración y precio se muestran al paciente al agendar."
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
      description="Duración y precio se muestran al paciente al agendar."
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
        <div class="flex flex-col gap-2">
          <app-dentist-multi-select
            fieldId="procedimiento-editar-odontologos"
            [dentists]="dentists()"
            [selectedIds]="editDentistIds()"
            (selectionChange)="setEditDentists($event)"
          />
          @if (editDentistError()) {
            <p appAlertMessage>{{ editDentistError() }}</p>
          }
        </div>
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
            Las citas ya agendadas se conservan. Este procedimiento dejará de aparecer en la
            agenda y en el sitio público. Si solo quieres ocultarlo temporalmente, usa el
            interruptor Visible.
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
  private readonly toast = inject(ToastService);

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

  /** Subtitle with the count of procedures patients can currently see. */
  protected readonly subheading = computed(() => {
    const procedures = this.procedures();
    const active = procedures.filter((procedure) => procedure.active).length;
    return `${active} de ${procedures.length} activos · Lo que actives aquí es lo que los pacientes ven al agendar.`;
  });

  protected readonly stats = computed(() => {
    const procedures = this.procedures();
    const active = procedures.filter((procedure) => procedure.active);
    const average = (values: number[]) =>
      values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
    const averageDuration = average(active.map((procedure) => procedure.durationMinutes));
    const averagePrice = average(active.map((procedure) => procedure.priceCop));
    return [
      {
        icon: 'list-checks',
        label: 'Visibles al público',
        value: `${active.length} de ${procedures.length}`,
        sub: 'En el sitio de agendamiento',
      },
      {
        icon: 'timer',
        label: 'Duración promedio',
        value: `${averageDuration} min`,
        sub: 'Procedimientos activos',
      },
      {
        icon: 'receipt',
        label: 'Tarifa promedio',
        value: formatCop(averagePrice),
        sub: 'Sin incluir descuentos',
      },
      {
        icon: 'eye',
        label: 'Ocultos',
        value: String(procedures.length - active.length),
        sub: 'No visibles al público',
      },
    ];
  });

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

  protected readonly detailsOpen = signal(false);
  protected readonly detailsId = signal<number | null>(null);
  protected readonly editName = signal('');
  protected readonly editDuration = signal('');
  protected readonly editPrice = signal('');
  protected readonly editDentistIds = signal<readonly string[]>([]);
  protected readonly editNameError = signal<string | null>(null);
  protected readonly editDurationError = signal<string | null>(null);
  protected readonly editPriceError = signal<string | null>(null);
  protected readonly editDentistError = signal<string | null>(null);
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
        this.toast.show('Procedimiento agregado');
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
    this.editDentistIds.set(procedure.dentistIds.map(String));
    this.editNameError.set(null);
    this.editDurationError.set(null);
    this.editPriceError.set(null);
    this.editDentistError.set(null);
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

  protected setEditDentists(ids: readonly string[]): void {
    this.editDentistIds.set(ids);
    this.editDentistError.set(null);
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
    const dentistIds = this.editDentistIds();

    this.editNameError.set(name.length === 0 ? NAME_REQUIRED : null);
    this.editDurationError.set(durationError);
    this.editPriceError.set(priceError);
    this.editDentistError.set(dentistIds.length === 0 ? DENTIST_REQUIRED : null);
    if (!name || durationError || priceError || dentistIds.length === 0) return;

    void this.api
      .update(id, { name, durationMinutes, priceCop })
      .then((saved) => {
        if (!saved) {
          this.detailsError.set(this.api.error());
          return;
        }
        void this.api.updateDentists(id, dentistIds.map(Number));
        this.closeDetails();
        this.notice.set('Procedimiento actualizado.');
        this.toast.show('Cambios guardados');
      });
  }

  /** The visible switch: hiding asks for confirmation, showing happens at once. */
  protected toggleVisible(procedure: AdminProcedureDto): void {
    this.askSetActive(procedure, !procedure.active);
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
        this.notice.set(
          active ? 'Procedimiento activado.' : 'Procedimiento eliminado (desactivado).',
        );
        this.toast.show(
          active ? `${procedure.name} visible para pacientes` : `${procedure.name} oculto para pacientes`,
        );
      }
    });
  }
}
