import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ApiError } from '../../../core/api/api-error';
import { AppStore } from '../../../core/services/app-store.service';
import { BigButton } from '../../../shared/ui/big-button';
import { Breadcrumb } from '../../../shared/ui/breadcrumb';
import { cn } from '../../../shared/ui/class-names';
import { SelectOption, TextField } from '../../../shared/ui/field';
import { Icon } from '../../../shared/ui/icon';
import { MultiSelectList } from '../../../shared/ui/multi-select-list';
import { Modal } from '../../../shared/ui/modal';
import { Pagination } from '../../../shared/ui/pagination';
import { ToastService } from '../../../shared/ui/toast';
import {
  CreateStaffPayload,
  StaffAdminApi,
  StaffAdminRole,
  StaffMember,
  UpdateStaffPayload,
} from '../data/staff-admin-api';

const ROLE_OPTIONS: readonly SelectOption[] = [
  { value: 'AUXILIAR', label: 'Auxiliar administrativa' },
  { value: 'ADMIN', label: 'Administrador' },
  { value: 'ODONTOLOGO', label: 'Odontólogo' },
];

/**
 * Tints for the initials plate. They only use the semantic tokens the palette already
 * defines (`--success`, `--warning`, `--destructive` and the ink tints), picked from
 * the account id so the same person always keeps the same tone.
 */
const AVATAR_TONES: readonly string[] = [
  'bg-primary/10 text-primary',
  'bg-success/15 text-success',
  'bg-warning/15 text-warning-foreground',
  'bg-destructive/10 text-destructive',
  'bg-foreground/10 text-foreground',
];

const STAFF_PAGE_SIZE = 10;

/** One cell of the "Roles y permisos" matrix. */
type PermissionCell = 'full' | 'own' | 'none';

interface PermissionRow {
  module: string;
  admin: PermissionCell;
  dentist: PermissionCell;
  assistant: PermissionCell;
}

/**
 * Side panel matrix, mirroring the real role→permission grants of the backend
 * (`RolePermissions`): AUXILIAR manages agenda/procedures/staff but does not see
 * reports; ODONTOLOGO only sees their own agenda; only ADMIN sees reports and may
 * deactivate accounts.
 */
const PERMISSION_MATRIX: readonly PermissionRow[] = [
  { module: 'Agenda', admin: 'full', dentist: 'own', assistant: 'full' },
  { module: 'Reportes', admin: 'full', dentist: 'none', assistant: 'none' },
  { module: 'Procedimientos', admin: 'full', dentist: 'none', assistant: 'full' },
  { module: 'Personal', admin: 'full', dentist: 'none', assistant: 'full' },
];

/** Admin panel: add, edit, deactivate and reactivate the clinic staff. */
@Component({
  selector: 'app-admin-staff-page',
  imports: [
    BigButton,
    Breadcrumb,
    TextField,
    MultiSelectList,
    Icon,
    Modal,
    Pagination,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    <div class="page-header flex flex-row items-start justify-between gap-4 lg:items-center">
      <div>
        <app-breadcrumb area="Configuración" />
        <h1 class="page-title">Personal</h1>
        <p class="page-subtitle text-pretty">
          Cuentas de tu equipo. Eliminar a alguien desactiva su acceso y conserva su historial de citas.
        </p>
      </div>
      <div class="flex shrink-0 flex-wrap gap-2">
        <button type="button" appBigButton size="md" aria-label="Agregar personal" (click)="openCreate()">
          <app-icon name="user-plus" class="size-4" />
          Agregar<span class="sr-only sm:not-sr-only"> personal</span>
        </button>
      </div>
    </div>

    <section class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Resumen del personal">
      @for (stat of stats(); track stat.label) {
        <div class="card flex flex-col gap-1">
          <span class="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <app-icon [name]="stat.icon" class="size-4" [class]="stat.highlight ? 'text-brand' : 'text-muted-foreground'" />
            {{ stat.label }}
          </span>
          <span class="text-2xl font-semibold tnum">{{ stat.value }}</span>
          <span class="text-xs text-muted-foreground">{{ stat.sub }}</span>
        </div>
      }
    </section>

    @if (notice()) {
      <p role="status" class="rounded-md border border-success/40 bg-success/10 px-4 py-3 text-sm font-medium">
        {{ notice() }}
      </p>
    }

    @if (actionError()) {
      <p role="alert" class="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
        {{ actionError() }}
      </p>
    }

    <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <!-- The card recipe (border, radius, fill and padding) only starts at lg. -->
      <section
        class="flex min-w-0 flex-col gap-4 lg:rounded-xl lg:border lg:border-border lg:bg-card lg:p-6"
        aria-labelledby="staff-list-title"
      >
        <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <h2 id="staff-list-title" class="card-title order-2 lg:order-1">Equipo</h2>

          <div class="order-1 flex flex-col gap-2 lg:order-2 lg:flex-row lg:items-center">
            <!-- Search and the role filter are client-side: the panel holds the whole team. -->
            <div class="flex items-center gap-2">
              <div class="relative w-full lg:w-64">
                <app-icon
                  name="search"
                  class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  type="search"
                  data-testid="staff-search"
                  class="field pr-3 pl-9"
                  placeholder="Buscar por nombre o correo"
                  aria-label="Buscar por nombre o correo"
                  [value]="query()"
                  (input)="setQuery($event)"
                />
              </div>
              <button
                type="button"
                data-testid="staff-filter-toggle"
                class="inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-input bg-muted text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card lg:hidden"
                aria-controls="staff-filters"
                [attr.aria-expanded]="filtersOpen()"
                aria-label="Filtrar por rol"
                (click)="toggleFilters()"
              >
                <app-icon name="list-checks" class="size-5" />
              </button>
            </div>

            <!-- Segmented role filter with the count per role. -->
            <div id="staff-filters" [class]="filtersClass()">
              <div
                role="group"
                aria-label="Filtrar por rol"
                class="flex flex-wrap items-center gap-1 rounded-full bg-mist p-1"
              >
                @for (segment of roleSegments(); track segment.value) {
                  <button
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition-colors"
                    [class]="
                      roleFilter() === segment.value
                        ? 'bg-white font-medium elev'
                        : 'text-ink/70 hover:text-ink'
                    "
                    [attr.aria-pressed]="roleFilter() === segment.value"
                    (click)="selectRole(segment.value)"
                  >
                    {{ segment.label }}
                    <span class="text-xs text-ink/50 tnum">{{ segment.count }}</span>
                  </button>
                }
              </div>
            </div>
          </div>
        </div>

        @if (loading()) {
          <p role="status" class="text-sm text-muted-foreground">Cargando el personal…</p>
        } @else if (listError()) {
          <div class="flex flex-col items-start gap-3 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-5">
            <p class="text-sm font-semibold">{{ listError() }}</p>
            <button type="button" appBigButton variant="secondary" size="md" (click)="load()">Reintentar</button>
          </div>
        } @else if (members().length === 0) {
          <p role="status" class="px-4 py-5 text-center text-sm text-muted-foreground">
            Aún no hay cuentas registradas.
          </p>
        } @else if (filteredMembers().length === 0) {
          <p role="status" class="px-4 py-5 text-center text-sm text-muted-foreground">
            No hay cuentas que coincidan con la búsqueda.
          </p>
        } @else {
          <div data-testid="staff-cards" class="flex flex-col">
            <div
              class="hidden items-center gap-3 border-b px-2 pb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_120px_130px_96px]"
            >
              <span>Persona</span>
              <span>Rol</span>
              <span>Acceso</span>
              <span>Estado</span>
              <span class="sr-only">Acciones</span>
            </div>

            <ul class="flex flex-col">
              @for (member of pagedMembers(); track member.id) {
                <li
                  data-testid="staff-row"
                  class="grid gap-3 border-b px-2 py-3 last:border-0 md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_120px_130px_96px] md:items-center"
                  [class]="member.active ? '' : 'opacity-60'"
                >
                  <!-- Persona: avatar, name, "Tú" marker, email and verification state. -->
                  <div class="flex min-w-0 items-center gap-3">
                    <span
                      [class]="
                        cn(
                          'inline-flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                          avatarTone(member)
                        )
                      "
                      aria-hidden="true"
                    >
                      {{ initials(member.name) }}
                    </span>
                    <div class="min-w-0">
                      <p class="flex items-center gap-2 font-semibold text-foreground">
                        <span class="truncate">{{ member.name }}</span>
                        @if (isOwnAccount(member)) {
                          <span class="inline-flex shrink-0 rounded-full bg-mist px-2 py-0.5 text-[10px] font-medium text-brand">
                            Tú
                          </span>
                        }
                      </p>
                      <p class="truncate text-sm text-ink/70" [title]="member.email">{{ member.email }}</p>
                      @if (!member.emailVerified) {
                        <div class="mt-1 flex flex-wrap items-center gap-2">
                          <span class="inline-flex whitespace-nowrap rounded-full bg-warning/15 px-2.5 py-1 text-xs font-semibold text-warning">
                            Pendiente de verificación
                          </span>
                          <button
                            type="button"
                            appBigButton
                            variant="secondary"
                            size="md"
                            (click)="resendVerification(member)"
                            [disabled]="resending() === member.id"
                            [attr.aria-label]="'Reenviar verificación a ' + member.name"
                          >
                            <app-icon name="rotate-ccw" class="size-4" />
                            {{ resending() === member.id ? 'Reenviando…' : 'Reenviar verificación' }}
                          </button>
                        </div>
                      }
                    </div>
                  </div>

                  <!-- Rol: every role, plus the odontólogo specialty. -->
                  <div data-testid="staff-roles" class="flex min-w-0 flex-col gap-0.5">
                    <span class="text-sm font-medium text-foreground">{{ rolesLabel(member) }}</span>
                    @if (member.specialty) {
                      <span class="text-xs text-muted-foreground">{{ member.specialty }}</span>
                    } @else if (member.dentistId !== null) {
                      <span class="text-xs text-muted-foreground">Sin especialidad</span>
                    }
                  </div>

                  <!-- Acceso: administrator badge vs the standard panel. -->
                  <div class="flex items-center">
                    @if (hasRole(member, 'ADMIN')) {
                      <span class="inline-flex items-center gap-1 rounded-full bg-deep px-2.5 py-1 text-xs font-semibold text-white">
                        <app-icon name="shield-check" class="size-3.5" />
                        Admin
                      </span>
                    } @else {
                      <span class="text-xs text-muted-foreground">Estándar</span>
                    }
                  </div>

                  <!-- Estado: active or deactivated (the last login is not exposed by the API). -->
                  <div class="flex items-center gap-1.5">
                    @if (member.active) {
                      <span class="inline-flex size-2 rounded-full bg-open" aria-hidden="true"></span>
                      <span class="text-sm text-foreground">Activo</span>
                    } @else {
                      <span class="text-sm text-muted-foreground">Desactivado</span>
                    }
                  </div>

                  <!-- Acciones: edit, deactivate/reactivate. -->
                  <div class="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      class="inline-flex size-9 items-center justify-center rounded-full text-ink/70 transition-colors hover:bg-mist hover:text-brand focus-visible:ring-2 focus-visible:ring-ring"
                      (click)="startEdit(member)"
                      [attr.aria-label]="'Editar a ' + member.name"
                    >
                      <app-icon name="pencil" class="size-4" />
                    </button>
                    @if (canDeactivate()) {
                      @let blocked = member.active ? deactivationBlockedReason(member) : null;
                      @if (member.active) {
                        <button
                          type="button"
                          class="inline-flex size-9 items-center justify-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-ring"
                          [class]="
                            blocked !== null
                              ? 'cursor-not-allowed text-ink/25'
                              : 'text-ink/70 hover:bg-agenda-cancelada-bg hover:text-agenda-cancelada-ink'
                          "
                          [disabled]="blocked !== null"
                          [attr.title]="blocked"
                          (click)="askToggle(member)"
                          [attr.aria-label]="'Desactivar a ' + member.name + (blocked ? '. ' + blocked : '')"
                        >
                          <app-icon name="trash-2" class="size-4" />
                        </button>
                      } @else {
                        <button
                          type="button"
                          class="inline-flex size-9 items-center justify-center rounded-full text-ink/70 transition-colors hover:bg-mist hover:text-brand focus-visible:ring-2 focus-visible:ring-ring"
                          (click)="askToggle(member)"
                          [attr.aria-label]="'Reactivar a ' + member.name"
                        >
                          <app-icon name="rotate-ccw" class="size-4" />
                        </button>
                      }
                    }
                  </div>
                </li>
              }
            </ul>
          </div>
          @if (pageCount() > 1) {
            <app-pagination
              [page]="page()"
              [pageCount]="pageCount()"
              [total]="filteredMembers().length"
              [pageSize]="pageSize"
              (pageChange)="changePage($event)"
            />
          }
        }
      </section>

      <!-- Side panel: what each account type is allowed to do, from the real grants. -->
      <aside
        class="card flex flex-col gap-3 lg:sticky lg:top-24"
        aria-labelledby="staff-permissions-title"
      >
        <h2 id="staff-permissions-title" class="card-title">Roles y permisos</h2>
        <p class="text-sm text-muted-foreground">Qué puede hacer cada tipo de cuenta</p>

        <table class="w-full text-left text-sm">
          <thead>
            <tr class="border-b text-xs text-muted-foreground">
              <th scope="col" class="py-2 font-semibold">Módulo</th>
              <th scope="col" class="py-2 text-center font-semibold">Admin</th>
              <th scope="col" class="py-2 text-center font-semibold">Odont.</th>
              <th scope="col" class="py-2 text-center font-semibold">Aux.</th>
            </tr>
          </thead>
          <tbody>
            @for (row of permissionMatrix; track row.module) {
              <tr class="border-b last:border-0">
                <th scope="row" class="py-2 text-left font-medium text-foreground">{{ row.module }}</th>
                @for (cell of [row.admin, row.dentist, row.assistant]; track $index) {
                  <td class="py-2 text-center">
                    @if (cell === 'full') {
                      <span class="inline-flex size-6 items-center justify-center rounded-md bg-agenda-confirmada-bg text-agenda-confirmada-ink" title="Acceso completo">
                        <app-icon name="check" class="size-3.5" />
                        <span class="sr-only">Acceso completo</span>
                      </span>
                    } @else if (cell === 'own') {
                      <span class="inline-flex size-6 items-center justify-center rounded-md bg-mist text-brand" title="Solo propias">
                        <app-icon name="eye" class="size-3.5" />
                        <span class="sr-only">Solo propias</span>
                      </span>
                    } @else {
                      <span class="inline-flex size-6 items-center justify-center text-ink/25" title="Sin acceso">
                        <app-icon name="minus" class="size-3.5" />
                        <span class="sr-only">Sin acceso</span>
                      </span>
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>

        <p class="flex items-start gap-2 text-xs text-muted-foreground">
          <app-icon name="eye" class="mt-0.5 size-3.5 shrink-0 text-brand" />
          Solo ve sus propias citas y resultados.
        </p>
        <p class="rounded-md bg-mist px-3 py-2 text-xs text-muted-foreground">
          Solo un administrador puede desactivar cuentas.
        </p>
      </aside>
    </div>

    <app-modal
      [open]="formOpen()"
      (closed)="closeForm()"
      [title]="editingId() === null ? 'Agregar personal' : 'Editar personal'"
      [description]="editingId() === null ? 'La cuenta y su ficha se crean juntas.' : 'Actualiza el nombre, el correo y la especialidad.'"
      layout="side"
      widthClass="max-w-[29.16rem]"
    >
      @if (formError()) {
        <p role="alert" class="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
          {{ formError() }}
        </p>
      }

      <div class="flex flex-col gap-4">
        <app-text-field
          data-testid="staff-name"
          fieldId="staff-name"
          label="Nombre"
          [value]="name()"
          [required]="true"
          [error]="nameError() ?? undefined"
          (valueChange)="setName($event)"
        />
        <app-text-field
          data-testid="staff-email"
          fieldId="staff-email"
          label="Correo"
          type="email"
          [value]="email()"
          [required]="true"
          [error]="emailError() ?? undefined"
          (valueChange)="setEmail($event)"
        />
        @if (editingId() === null) {
          <app-text-field
            data-testid="staff-password"
            fieldId="staff-password"
            label="Contraseña"
            type="password"
            [value]="password()"
            [required]="true"
            [error]="passwordError() ?? undefined"
            (valueChange)="setPassword($event)"
          />
        }
        @if (editingId() === null || canAssignAdmin()) {
          <app-multi-select-list
            data-testid="staff-roles"
            fieldId="staff-roles"
            label="Roles"
            hint="Puedes combinar varios roles. La cuenta debe tener al menos uno."
            [options]="roleOptions()"
            [value]="selectedRoles()"
            [error]="rolesError() ?? undefined"
            (valueChange)="setRoles($event)"
          />
        } @else {
          <p class="text-sm text-muted-foreground">Roles: {{ rolesLabel() }}</p>
        }
        @if (isDentist()) {
          <app-text-field
            data-testid="staff-specialty"
            fieldId="staff-specialty"
            label="Especialidad (opcional)"
            hint="Puedes dejarla vacía."
            [value]="specialty()"
            [error]="specialtyError() ?? undefined"
            (valueChange)="setSpecialty($event)"
          />
        }

        <div class="flex flex-wrap gap-2">
          <button type="button" appBigButton size="md" (click)="submit()" [disabled]="saving()">
            {{ saving() ? 'Guardando…' : editingId() === null ? 'Agregar' : 'Guardar cambios' }}
          </button>
          <button type="button" appBigButton variant="secondary" size="md" (click)="closeForm()">
            Cancelar
          </button>
        </div>
      </div>
    </app-modal>

    <app-modal
      [open]="pending() !== null"
      (closed)="cancelToggle()"
      [title]="pendingTitle()"
      mobilePlacement="center"
      size="sm"
    >
      @if (pending(); as confirmation) {
        <div class="flex flex-col gap-4">
          <p class="text-sm leading-relaxed text-muted-foreground text-pretty">
            {{
              confirmation.active
                ? 'Podrá volver a ingresar y el odontólogo aparecerá en la agenda pública.'
                : 'Perderá acceso al panel de inmediato. Sus citas e historial se conservan.'
            }}
          </p>
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              appBigButton
              [variant]="confirmation.active ? 'success' : 'danger'"
              size="md"
              (click)="confirmToggle()"
              [disabled]="saving()"
            >
              {{ saving() ? 'Guardando…' : confirmation.active ? 'Sí reactivar' : 'Sí, desactivar' }}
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
export class AdminStaffPage {
  private readonly api = inject(StaffAdminApi);
  private readonly store = inject(AppStore);
  private readonly toast = inject(ToastService);

  readonly members = signal<StaffMember[]>([]);
  protected readonly page = signal(1);
  protected readonly pageSize = STAFF_PAGE_SIZE;
  /** Free text of the search box: a name or an e-mail fragment. */
  protected readonly query = signal('');
  /** Role the list is narrowed to; `''` shows every role. */
  protected readonly roleFilter = signal<'' | StaffAdminRole>('');
  /** Phone only: the filter button unfolds the role segments. */
  protected readonly filtersOpen = signal(false);
  /**
   * The role segments are folded under the filter button on a phone and always visible
   * from lg up, where the toolbar is a single row inside the card.
   */
  protected readonly filtersClass = computed(() =>
    this.filtersOpen() ? 'flex items-center gap-2' : 'hidden items-center gap-2 lg:flex',
  );
  protected readonly permissionMatrix = PERMISSION_MATRIX;

  /** Every role segment with the count of accounts holding it (the whole team, not the page). */
  protected readonly roleSegments = computed(() => {
    const members = this.members();
    const count = (role: StaffAdminRole) =>
      members.filter((member) => this.memberRoles(member).includes(role)).length;
    return [
      { value: '' as const, label: 'Todos', count: members.length },
      { value: 'ODONTOLOGO' as const, label: 'Odontólogos', count: count('ODONTOLOGO') },
      { value: 'AUXILIAR' as const, label: 'Auxiliares', count: count('AUXILIAR') },
      { value: 'ADMIN' as const, label: 'Administradores', count: count('ADMIN') },
    ];
  });

  protected readonly filteredMembers = computed(() => {
    const search = this.query().trim().toLowerCase();
    const role = this.roleFilter();
    return this.members().filter((member) => {
      if (role !== '' && !this.memberRoles(member).includes(role)) return false;
      if (search === '') return true;
      return (
        member.name.toLowerCase().includes(search) || member.email.toLowerCase().includes(search)
      );
    });
  });
  protected readonly stats = computed(() => {
    const members = this.members();
    const active = members.filter((member) => member.active);
    const countRole = (role: StaffAdminRole) =>
      active.filter((member) => this.memberRoles(member).includes(role)).length;
    return [
      {
        icon: 'users',
        label: 'Miembros activos',
        value: String(active.length),
        sub: `${members.length} cuentas en total`,
        highlight: false,
      },
      {
        icon: 'stethoscope',
        label: 'Odontólogos',
        value: String(countRole('ODONTOLOGO')),
        sub: 'Con agenda propia',
        highlight: false,
      },
      {
        icon: 'headset',
        label: 'Auxiliares',
        value: String(countRole('AUXILIAR')),
        sub: 'Recepción y agenda',
        highlight: false,
      },
      {
        icon: 'shield-check',
        label: 'Administradores',
        value: String(countRole('ADMIN')),
        sub: 'Acceso completo',
        highlight: true,
      },
    ];
  });
  protected readonly pageCount = computed(() =>
    Math.max(1, Math.ceil(this.filteredMembers().length / STAFF_PAGE_SIZE)),
  );
  protected readonly pagedMembers = computed(() => {
    const start = (this.page() - 1) * STAFF_PAGE_SIZE;
    return this.filteredMembers().slice(start, start + STAFF_PAGE_SIZE);
  });
  readonly loading = signal(true);
  readonly listError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly resending = signal<number | null>(null);
  readonly pending = signal<{ member: StaffMember; active: boolean } | null>(null);
  readonly formOpen = signal(false);

  readonly editingId = signal<number | null>(null);
  readonly name = signal('');
  readonly email = signal('');
  readonly password = signal('');
  readonly selectedRoles = signal<StaffAdminRole[]>(['AUXILIAR']);
  readonly specialty = signal('');
  readonly nameError = signal<string | null>(null);
  readonly emailError = signal<string | null>(null);
  readonly passwordError = signal<string | null>(null);
  readonly rolesError = signal<string | null>(null);
  readonly specialtyError = signal<string | null>(null);

  readonly isDentist = computed(() => this.selectedRoles().includes('ODONTOLOGO'));
  readonly canAssignAdmin = computed(() =>
    this.store.session()?.roles.includes('Administrador') ?? false,
  );
  readonly roleOptions = computed(() =>
    ROLE_OPTIONS.filter(option => option.value !== 'ADMIN' || this.canAssignAdmin()),
  );
  readonly canDeactivate = computed(() =>
    this.store.session()?.permissions.includes('personal:desactivar') ?? false,
  );
  /** Active administrators of the list: the last one cannot be deactivated. */
  private readonly activeAdminCount = computed(
    () =>
      this.members().filter(
        (member) => member.active && this.memberRoles(member).includes('ADMIN'),
      ).length,
  );
  /**
   * Why the account cannot be deactivated right now, or `null` when it can. The API
   * refuses the signed-in account and the last active administrator, so the button
   * shows disabled instead of letting the request fail.
   */
  deactivationBlockedReason(member: StaffMember): string | null {
    if (this.isOwnAccount(member)) return 'No puedes eliminar tu propia cuenta.';
    if (this.memberRoles(member).includes('ADMIN') && this.activeAdminCount() <= 1) {
      return 'No puedes eliminar al último administrador de la clínica.';
    }
    return null;
  }

  /** True when the account belongs to the session user (the "Tú" marker). */
  isOwnAccount(member: StaffMember): boolean {
    const userId = this.store.session()?.userId;
    return userId !== undefined && String(member.id) === userId;
  }

  /** Question the confirmation modal asks about the member waiting for it. */
  readonly pendingTitle = computed(() => {
    const pending = this.pending();
    if (!pending) return '';
    return pending.active ? `Reactivar a ${pending.member.name}` : `Desactivar a ${pending.member.name}`;
  });

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.listError.set(null);
    try {
      this.members.set(await this.api.list());
      this.clampPage();
    } catch (error) {
      this.listError.set(this.messageOf(error));
    } finally {
      this.loading.set(false);
    }
  }

  changePage(page: number): void {
    this.pending.set(null);
    this.page.set(Math.min(Math.max(1, page), this.pageCount()));
  }

  /** Narrowing the list always goes back to its first page. */
  setQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.page.set(1);
  }

  /** Picks one role segment; choosing a role puts the panel back behind the button. */
  selectRole(role: '' | StaffAdminRole): void {
    this.roleFilter.set(role);
    this.page.set(1);
    this.filtersOpen.set(false);
  }

  toggleFilters(): void {
    this.filtersOpen.set(!this.filtersOpen());
  }

  private clampPage(): void {
    this.page.set(Math.min(this.page(), this.pageCount()));
  }

  setName(value: string): void {
    this.name.set(value);
    this.nameError.set(null);
    this.formError.set(null);
  }

  setEmail(value: string): void {
    this.email.set(value);
    this.emailError.set(null);
    this.formError.set(null);
  }

  setPassword(value: string): void {
    this.password.set(value);
    this.passwordError.set(null);
    this.formError.set(null);
  }

  setSpecialty(value: string): void {
    this.specialty.set(value);
    this.specialtyError.set(null);
    this.formError.set(null);
  }

  setRoles(values: string[]): void {
    this.selectedRoles.set(values as StaffAdminRole[]);
    if (!this.isDentist()) this.specialty.set('');
    this.rolesError.set(null);
    this.specialtyError.set(null);
    this.formError.set(null);
  }

  /** Every role the account holds; the single-role field is the fallback of older data. */
  memberRoles(member: StaffMember): StaffAdminRole[] {
    return member.roles?.length ? member.roles : [member.role];
  }

  /** True when the account holds the given role (used to derive the Acceso badge). */
  hasRole(member: StaffMember, role: StaffAdminRole): boolean {
    return this.memberRoles(member).includes(role);
  }

  rolesLabel(member?: StaffMember): string {
    const roles = member ? this.memberRoles(member) : this.selectedRoles();
    return roles.map(role => this.roleLabel(role)).join(' · ');
  }

  /** Two letters for the initials plate: first letter of the first two words. */
  initials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '?';
    const second = words.length > 1 ? words[1].charAt(0) : (words[0].charAt(1) ?? '');
    return `${words[0].charAt(0)}${second}`.toUpperCase();
  }

  /** The same account always gets the same tint, so the plate is a stable cue. */
  avatarTone(member: StaffMember): string {
    return AVATAR_TONES[Math.abs(member.id) % AVATAR_TONES.length];
  }

  startEdit(member: StaffMember): void {
    this.editingId.set(member.id);
    this.name.set(member.name);
    this.email.set(member.email);
    this.selectedRoles.set([...this.memberRoles(member)]);
    this.specialty.set(member.specialty ?? '');
    this.password.set('');
    this.formError.set(null);
    this.clearFieldErrors();
    this.pending.set(null);
    this.formOpen.set(true);
  }

  resetForm(): void {
    this.editingId.set(null);
    this.name.set('');
    this.email.set('');
    this.password.set('');
    this.selectedRoles.set(['AUXILIAR']);
    this.specialty.set('');
    this.formError.set(null);
    this.clearFieldErrors();
  }

  private clearFieldErrors(): void {
    this.nameError.set(null);
    this.emailError.set(null);
    this.passwordError.set(null);
    this.rolesError.set(null);
    this.specialtyError.set(null);
  }

  openCreate(): void {
    this.resetForm();
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.resetForm();
  }

  async submit(): Promise<void> {
    this.formError.set(null);
    this.notice.set(null);
    const name = this.name().trim();
    const email = this.email().trim();
    const specialty = this.specialty().trim();
    this.nameError.set(name ? null : 'El nombre es obligatorio.');
    this.emailError.set(email ? null : 'El correo es obligatorio.');
    this.rolesError.set(
      this.selectedRoles().length === 0 ? 'Debes asignar al menos un rol.' : null,
    );
    this.specialtyError.set(null);
    this.passwordError.set(
      this.editingId() === null && !this.password().trim()
        ? 'La contraseña es obligatoria.'
        : null,
    );
    if (
      this.nameError() ||
      this.emailError() ||
      this.rolesError() ||
      this.passwordError()
    ) {
      return;
    }

    this.saving.set(true);
    try {
      if (this.editingId() === null) {
        const payload: CreateStaffPayload = {
          name,
          email,
          password: this.password(),
          ...(this.isDentist() ? { specialty } : {}),
          roles: this.selectedRoles(),
        };
        await this.api.create(payload);
        this.notice.set('Se agregó la cuenta al personal.');
        this.toast.show('Personal agregado');
      } else {
        const payload: UpdateStaffPayload = {
          name,
          email,
          ...(this.isDentist() ? { specialty } : {}),
          ...(this.editingId() === null || this.canAssignAdmin()
            ? { roles: this.selectedRoles() }
            : {}),
        };
        await this.api.update(this.editingId() as number, payload);
        this.notice.set('Se guardaron los cambios.');
        this.toast.show('Cambios guardados');
      }
      this.closeForm();
      await this.load();
    } catch (error) {
      // The delivery happens after the account is committed: a refused mail means the
      // change or the account already exists and is pending, not that the form failed.
      if (error instanceof ApiError && error.code === 'EMAIL_DELIVERY_FAILED') {
        const wasEditing = this.editingId() !== null;
        this.closeForm();
        this.notice.set(
          wasEditing
            ? 'Los cambios se guardaron, pero el correo de verificación no salió. ' +
                'Usa «Reenviar verificación».'
            : 'La cuenta quedó creada, pero el correo de verificación no salió. ' +
                'Usa «Reenviar verificación».',
        );
        await this.load();
        return;
      }
      this.formError.set(this.messageOf(error));
    } finally {
      this.saving.set(false);
    }
  }

  /** Sends a fresh confirmation link to a pending account of the clinic. */
  async resendVerification(member: StaffMember): Promise<void> {
    if (this.resending() !== null) return;
    this.resending.set(member.id);
    this.notice.set(null);
    this.actionError.set(null);
    try {
      await this.api.resendVerification(member.id);
      this.notice.set(`Reenviamos la verificación a ${member.email}.`);
    } catch (error) {
      this.actionError.set(this.messageOf(error));
    } finally {
      this.resending.set(null);
    }
  }

  askToggle(member: StaffMember): void {
    this.pending.set({ member, active: !member.active });
  }

  cancelToggle(): void {
    this.pending.set(null);
  }

  async confirmToggle(): Promise<void> {
    const confirmation = this.pending();
    if (!confirmation) return;
    this.saving.set(true);
    this.actionError.set(null);
    this.notice.set(null);
    try {
      await this.api.setActive(confirmation.member.id, confirmation.active);
      this.notice.set(
        confirmation.active
          ? 'Se reactivó la cuenta.'
          : 'Se eliminó la cuenta (desactivada) sin borrar su historial.',
      );
      this.toast.show(
        confirmation.active ? `${confirmation.member.name} reactivado` : 'Acceso desactivado',
      );
      this.pending.set(null);
      await this.load();
    } catch (error) {
      this.actionError.set(this.messageOf(error));
      this.pending.set(null);
    } finally {
      this.saving.set(false);
    }
  }

  roleLabel = (role: StaffAdminRole): string => {
    if (role === 'ODONTOLOGO') return 'Odontólogo';
    return role === 'ADMIN' ? 'Administrador' : 'Auxiliar administrativa';
  }

  protected readonly cn = cn;

  private messageOf(error: unknown): string {
    return error instanceof ApiError ? error.message : 'No se pudo completar la solicitud.';
  }
}
