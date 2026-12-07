import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  LucideChevronDown,
  LucideLock,
  LucideLockOpen,
  LucidePencil,
  LucidePlus,
  LucideRefreshCw,
  LucideSearch,
  LucideSlidersHorizontal,
} from '@lucide/angular';
import { ApiError } from '../../../core/api/api-error';
import { AppStore } from '../../../core/services/app-store.service';
import { BigButton } from '../../../shared/ui/big-button';
import { cn } from '../../../shared/ui/class-names';
import { SelectOption, TextField } from '../../../shared/ui/field';
import { MultiSelectList } from '../../../shared/ui/multi-select-list';
import { Modal } from '../../../shared/ui/modal';
import { Pagination } from '../../../shared/ui/pagination';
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

/** Same roles as `ROLE_OPTIONS`, in the order the filter of the mockup lists them. */
const ROLE_FILTER_OPTIONS: readonly SelectOption[] = [
  { value: '', label: 'Todos' },
  { value: 'ADMIN', label: 'Administrador' },
  { value: 'ODONTOLOGO', label: 'Odontólogo' },
  { value: 'AUXILIAR', label: 'Auxiliar administrativa' },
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

/** Admin panel: add, edit, deactivate and reactivate the clinic staff. */
@Component({
  selector: 'app-admin-staff-page',
  imports: [
    BigButton,
    TextField,
    MultiSelectList,
    Modal,
    Pagination,
    LucideChevronDown,
    LucideLock,
    LucideLockOpen,
    LucidePencil,
    LucidePlus,
    LucideRefreshCw,
    LucideSearch,
    LucideSlidersHorizontal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    <div class="page-header flex flex-row items-start justify-between gap-4 lg:items-center">
      <div>
        <h1 class="page-title">Personal</h1>
        <p class="page-subtitle text-pretty">
          Agrega, edita y elimina las cuentas de tu equipo.
          <span class="hidden sm:inline">Eliminar un usuario lo desactiva y conserva su historial.</span>
        </p>
      </div>
      <div class="flex shrink-0 flex-wrap gap-2">
        <button
          type="button"
          appBigButton
          size="md"
          aria-label="Agregar personal"
          (click)="openCreate()"
        >
          <svg lucidePlus aria-hidden="true"></svg>
          Agregar<span class="sr-only sm:not-sr-only"> personal</span>
        </button>
      </div>
    </div>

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

    <!-- Phone: the list is a stack of cards on the canvas, so the card recipe (the same
         border, radius, fill and padding as the shared card utility) only starts at xl,
         where the table takes over. -->
    <section
      class="flex min-w-0 flex-col gap-4 lg:rounded-xl lg:border lg:border-border lg:bg-card lg:p-6"
      aria-labelledby="staff-list-title"
    >
        <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <!-- Phone: search and filter ride above the heading, as one bar. -->
          <h2 id="staff-list-title" class="card-title order-2 lg:order-1">Equipo</h2>

          <div class="order-1 flex flex-col gap-2 lg:order-2 lg:flex-row lg:items-center">
            <!-- Search and filter are client-side: the panel already holds the whole team. -->
            <div class="flex items-center gap-2">
              <div class="relative w-full lg:w-64">
                <svg
                  lucideSearch
                  class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                ></svg>
                <input
                  type="search"
                  data-testid="staff-search"
                  class="field pr-3 pl-9"
                  placeholder="Buscar por nombre, correo…"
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
                <svg lucideSlidersHorizontal class="size-5" aria-hidden="true"></svg>
              </button>
            </div>

            <!-- The label sits inside the control, as in the reference: the field reads
                 «Filtrar por rol:» and then the role it is narrowed to. -->
            <div id="staff-filters" [class]="filtersClass()">
              <div class="relative w-full lg:w-72">
                <span
                  class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm whitespace-nowrap text-foreground"
                  aria-hidden="true"
                >
                  Filtrar por rol:
                </span>
                <select
                  id="staff-role-filter"
                  data-testid="staff-role-filter"
                  class="field appearance-none pr-9 pl-[7.5rem] text-muted-foreground"
                  aria-label="Filtrar por rol"
                  [value]="roleFilter()"
                  (change)="setRoleFilter($event)"
                >
                  @for (option of roleFilterOptions; track option.value) {
                    <option [value]="option.value">{{ option.label }}</option>
                  }
                </select>
                <svg
                  lucideChevronDown
                  class="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                ></svg>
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
          <p
            role="status"
            class="rounded-md border border-border px-4 py-5 text-center text-sm text-muted-foreground"
          >
            Aún no hay cuentas registradas.
          </p>
        } @else if (filteredMembers().length === 0) {
          <p
            role="status"
            class="rounded-md border border-border px-4 py-5 text-center text-sm text-muted-foreground"
          >
            No hay cuentas que coincidan con la búsqueda.
          </p>
        } @else {
          <!-- One card per account, as the procedures list: the panel is a grey surface
               and each member is a white row card that separates the two blocks. -->
          <div data-testid="staff-cards" class="flex flex-col gap-3">
            @for (member of pagedMembers(); track member.id) {
              <article
                class="flex flex-wrap items-center gap-x-3 gap-y-3 rounded-xl border border-border bg-background p-4"
              >
                <div class="flex min-w-0 flex-1 items-center gap-3">
                  <span
                    [class]="
                      cn(
                        'inline-flex size-12 shrink-0 items-center justify-center rounded-full text-sm font-semibold lg:size-10 lg:text-xs',
                        avatarTone(member)
                      )
                    "
                    aria-hidden="true"
                  >
                    {{ initials(member.name) }}
                  </span>
                  <div class="min-w-0">
                    <p class="truncate font-medium text-foreground">{{ member.name }}</p>
                    <p class="truncate text-sm text-muted-foreground" [title]="member.email">
                      {{ member.email }}
                    </p>
                  </div>
                </div>

                <div class="order-2 ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5 lg:order-4">
                  <span
                    [class]="
                      cn(
                        'inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold',
                        member.active ? 'bg-success/15 text-success' : 'bg-foreground/10 text-muted-foreground'
                      )
                    "
                  >
                    {{ member.active ? 'Activo' : 'Inactivo' }}
                  </span>
                </div>

                <div class="order-3 flex basis-full flex-wrap items-center gap-2 lg:basis-auto">
                  @for (role of memberRoles(member); track role) {
                    <span class="inline-flex rounded-full bg-foreground/10 px-3 py-1 text-sm text-foreground">
                      {{ roleLabel(role) }}
                    </span>
                  }
                  @if (member.specialty) {
                    <span class="inline-flex rounded-full bg-foreground/10 px-3 py-1 text-sm text-foreground">
                      {{ member.specialty }}
                    </span>
                  } @else if (member.dentistId !== null) {
                    <span class="inline-flex rounded-full bg-foreground/10 px-3 py-1 text-sm text-muted-foreground">
                      Sin especialidad
                    </span>
                  }
                  <!-- Phones: the pending plate drops under the pills instead of crowding
                       the name next to the state. -->
                  @if (!member.emailVerified) {
                    <span class="basis-full sm:basis-auto">
                      <span
                        class="inline-flex whitespace-nowrap rounded-full bg-warning/15 px-2.5 py-1 text-xs font-semibold text-warning"
                      >
                        Pendiente de verificación
                      </span>
                    </span>
                  }
                </div>

                <div
                  class="order-4 flex basis-full flex-wrap items-center gap-2 border-t border-border pt-2 lg:order-5 lg:basis-auto lg:flex-nowrap lg:border-0 lg:pt-0"
                >
                  <button
                    type="button"
                    appBigButton
                    variant="link"
                    size="md"
                    class="flex-1 lg:flex-none"
                    (click)="startEdit(member)"
                    [attr.aria-label]="'Editar a ' + member.name"
                  >
                    <svg lucidePencil aria-hidden="true"></svg>
                    Editar
                  </button>
                  @if (canDeactivate()) {
                    @let blocked = member.active ? deactivationBlockedReason(member) : null;
                    <button
                      type="button"
                      appBigButton
                      [variant]="member.active ? (blocked ? 'ghost' : 'dangerLink') : 'successLink'"
                      size="md"
                      class="flex-1 lg:flex-none"
                      [disabled]="blocked !== null"
                      [attr.title]="blocked"
                      (click)="askToggle(member)"
                      [attr.aria-label]="
                        (member.active ? 'Eliminar a ' : 'Reactivar a ') +
                        member.name +
                        (blocked ? '. ' + blocked : '')
                      "
                    >
                      @if (member.active) {
                        <svg lucideLock aria-hidden="true"></svg>
                      } @else {
                        <svg lucideLockOpen aria-hidden="true"></svg>
                      }
                      {{ member.active ? 'Eliminar' : 'Reactivar' }}
                    </button>
                  }
                  @if (!member.emailVerified) {
                    <button
                      type="button"
                      appBigButton
                      variant="secondary"
                      size="md"
                      class="basis-full lg:ml-auto lg:basis-auto"
                      (click)="resendVerification(member)"
                      [disabled]="resending() === member.id"
                      [attr.aria-label]="'Reenviar verificación a ' + member.name"
                    >
                      <svg lucideRefreshCw aria-hidden="true"></svg>
                      {{ resending() === member.id ? 'Reenviando…' : 'Reenviar verificación' }}
                    </button>
                  }
                </div>
              </article>
            }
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
                  ? 'La cuenta podrá volver a ingresar y el odontólogo aparecerá en la agenda pública.'
                  : 'La cuenta se desactivará, no podrá ingresar y el odontólogo dejará de aparecer en la agenda pública. Su historial se conserva.'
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
                {{ saving() ? 'Guardando…' : confirmation.active ? 'Sí, reactivar' : 'Sí, eliminar' }}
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

  readonly members = signal<StaffMember[]>([]);
  protected readonly page = signal(1);
  protected readonly pageSize = STAFF_PAGE_SIZE;
  /** Free text of the search box: a name or an e-mail fragment. */
  protected readonly query = signal('');
  /** Role the list is narrowed to; `''` shows every role. */
  protected readonly roleFilter = signal<'' | StaffAdminRole>('');
  protected readonly roleFilterOptions = ROLE_FILTER_OPTIONS;
  /** Phone only: the filter button unfolds the role selector. */
  protected readonly filtersOpen = signal(false);
  /**
   * The role selector is folded under the filter button on a phone and always visible
   * from xl up, where the toolbar is a single row inside the card.
   */
  protected readonly filtersClass = computed(() =>
    this.filtersOpen()
      ? 'flex items-center gap-2'
      : 'hidden items-center gap-2 lg:flex',
  );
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

  private isOwnAccount(member: StaffMember): boolean {
    const userId = this.store.session()?.userId;
    return userId !== undefined && String(member.id) === userId;
  }

  /** Question the confirmation modal asks about the member waiting for it. */
  readonly pendingTitle = computed(() => {
    const pending = this.pending();
    return pending
      ? `¿${pending.active ? 'Reactivar' : 'Eliminar'} a ${pending.member.name}?`
      : '';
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

  setRoleFilter(event: Event): void {
    this.roleFilter.set((event.target as HTMLSelectElement).value as '' | StaffAdminRole);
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
