import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LucidePlus } from '@lucide/angular';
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

const STAFF_PAGE_SIZE = 10;

/** Admin panel: add, edit, deactivate and reactivate the clinic staff. */
@Component({
  selector: 'app-admin-staff-page',
  imports: [BigButton, TextField, MultiSelectList, Modal, Pagination, LucidePlus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-6' },
  template: `
    <div class="page-header flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <h1 class="page-title">Personal</h1>
        <p class="page-subtitle text-pretty">
          Agrega, edita y desactiva las cuentas del personal. Desactivar conserva el historial.
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" appBigButton size="md" (click)="openCreate()">
          <svg lucidePlus class="size-5" aria-hidden="true"></svg>
          Agregar personal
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

    <section class="card flex min-w-0 flex-col gap-4" aria-labelledby="staff-list-title">
        <h2 id="staff-list-title" class="text-xl font-semibold">Equipo</h2>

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
        } @else {
          <!-- Phones and tablets: one card per account, so the actions never sit off-screen. -->
          <div data-testid="staff-cards" class="flex flex-col gap-3 xl:hidden">
            @for (member of pagedMembers(); track member.id) {
              <article class="flex flex-col gap-3 rounded-md border border-border p-4">
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0">
                    <p class="font-medium text-foreground">{{ member.name }}</p>
                    <p class="truncate text-sm text-muted-foreground" [title]="member.email">
                      {{ member.email }}
                    </p>
                  </div>
                  <div class="flex shrink-0 flex-col items-end gap-1">
                    <span
                      [class]="
                        cn(
                          'inline-flex rounded-full px-2 py-0.5 text-xs font-semibold',
                          member.active ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground'
                        )
                      "
                    >
                      {{ member.active ? 'Activo' : 'Inactivo' }}
                    </span>
                    @if (!member.emailVerified) {
                      <span
                        class="inline-flex whitespace-nowrap rounded-full bg-warning/15 px-2 py-0.5 text-xs font-semibold text-warning"
                      >
                        Pendiente de verificación
                      </span>
                    }
                  </div>
                </div>

                <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  <dt class="text-muted-foreground">Rol</dt>
                  <dd>{{ rolesLabel(member) }}</dd>
                  <dt class="text-muted-foreground">Especialidad</dt>
                  <dd>{{ member.specialty ?? '—' }}</dd>
                </dl>

                <div class="flex flex-wrap gap-2">
                  <button
                    type="button"
                    appBigButton
                    variant="secondary"
                    size="md"
                    class="flex-1"
                    (click)="startEdit(member)"
                    [attr.aria-label]="'Editar a ' + member.name"
                  >
                    Editar
                  </button>
                  @if (canDeactivate()) {
                    <button
                      type="button"
                      appBigButton
                      variant="ghost"
                      size="md"
                      class="flex-1"
                      (click)="askToggle(member)"
                      [attr.aria-label]="(member.active ? 'Desactivar a ' : 'Reactivar a ') + member.name"
                    >
                      {{ member.active ? 'Desactivar' : 'Reactivar' }}
                    </button>
                  }
                </div>
                @if (!member.emailVerified) {
                  <button
                    type="button"
                    appBigButton
                    variant="secondary"
                    size="md"
                    [full]="true"
                    (click)="resendVerification(member)"
                    [disabled]="resending() === member.id"
                    [attr.aria-label]="'Reenviar verificación a ' + member.name"
                  >
                    {{ resending() === member.id ? 'Reenviando…' : 'Reenviar verificación' }}
                  </button>
                }
              </article>
            }
          </div>

          <div data-testid="staff-table" class="relative hidden overflow-x-auto xl:block">
            <table class="w-full border-collapse text-left text-sm">
              <caption class="sr-only">Personal de la clínica</caption>
              <thead>
                <tr class="border-b text-muted-foreground">
                  <th scope="col" class="min-w-56 px-2 py-2 font-semibold">Nombre</th>
                  <th scope="col" class="px-2 py-2 font-semibold">Correo</th>
                  <th scope="col" class="w-px whitespace-nowrap px-2 py-2 font-semibold">Rol</th>
                  <th scope="col" class="w-px whitespace-nowrap px-2 py-2 font-semibold">Especialidad</th>
                  <th scope="col" class="w-px whitespace-nowrap px-2 py-2 font-semibold">Estado</th>
                  <th scope="col" class="min-w-[15rem] whitespace-nowrap px-2 py-2"><span class="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                @for (member of pagedMembers(); track member.id) {
                  <tr class="border-b align-top last:border-0">
                    <td class="min-w-56 px-2 py-3 font-medium">{{ member.name }}</td>
                    <td class="px-2 py-3">
                      <!-- S22: one line, ellipsis and the full address on hover, so a long
                           mail never stretches the row. -->
                      <span
                        class="block truncate whitespace-nowrap"
                        [title]="member.email"
                        >{{ member.email }}</span
                      >
                    </td>
                    <td class="w-px whitespace-nowrap px-2 py-3">{{ rolesLabel(member) }}</td>
                    <td class="w-px whitespace-nowrap px-2 py-3">{{ member.specialty ?? '—' }}</td>
                    <td class="w-px whitespace-nowrap px-2 py-3">
                      <div class="flex flex-col items-start gap-1">
                        <span
                          [class]="
                            cn(
                              'inline-flex rounded-full px-2 py-0.5 text-xs font-semibold',
                              member.active
                                ? 'bg-success/15 text-success'
                                : 'bg-muted text-muted-foreground'
                            )
                          "
                        >
                          {{ member.active ? 'Activo' : 'Inactivo' }}
                        </span>
                        @if (!member.emailVerified) {
                          <!-- S23: one line, so the orange plate hugs the text instead of
                               filling a wrapped two-line pill. -->
                          <span
                            class="inline-flex self-start whitespace-nowrap rounded-full bg-warning/15 px-2 py-0.5 text-xs font-semibold text-warning"
                          >
                            Pendiente de verificación
                          </span>
                        }
                      </div>
                    </td>
                    <td class="min-w-[15rem] whitespace-nowrap px-2 py-3">
                      <div class="flex flex-col items-stretch gap-2 sm:items-end">
                        <div class="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            appBigButton
                            variant="secondary"
                            size="md"
                            (click)="startEdit(member)"
                            [attr.aria-label]="'Editar a ' + member.name"
                          >
                            Editar
                          </button>
                          @if (canDeactivate()) {
                            <button
                              type="button"
                              appBigButton
                              variant="ghost"
                              size="md"
                              (click)="askToggle(member)"
                              [attr.aria-label]="(member.active ? 'Desactivar a ' : 'Reactivar a ') + member.name"
                            >
                              {{ member.active ? 'Desactivar' : 'Reactivar' }}
                            </button>
                          }
                        </div>
                        @if (!member.emailVerified) {
                          <button
                            type="button"
                            appBigButton
                            variant="secondary"
                            size="md"
                            (click)="resendVerification(member)"
                            [disabled]="resending() === member.id"
                            [attr.aria-label]="'Reenviar verificación a ' + member.name"
                          >
                            {{ resending() === member.id ? 'Reenviando…' : 'Reenviar verificación' }}
                          </button>
                        }
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (pageCount() > 1) {
            <app-pagination
              [page]="page()"
              [pageCount]="pageCount()"
              [total]="members().length"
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
              label="Especialidad"
              [value]="specialty()"
              [required]="true"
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
                  : 'La cuenta no podrá ingresar y el odontólogo dejará de aparecer en la agenda pública.'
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
                {{ saving() ? 'Guardando…' : confirmation.active ? 'Sí, reactivar' : 'Sí, desactivar' }}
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
  protected readonly pageCount = computed(() =>
    Math.max(1, Math.ceil(this.members().length / STAFF_PAGE_SIZE)),
  );
  protected readonly pagedMembers = computed(() => {
    const start = (this.page() - 1) * STAFF_PAGE_SIZE;
    return this.members().slice(start, start + STAFF_PAGE_SIZE);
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
  /** Question the confirmation modal asks about the member waiting for it. */
  readonly pendingTitle = computed(() => {
    const pending = this.pending();
    return pending
      ? `¿${pending.active ? 'Reactivar' : 'Desactivar'} a ${pending.member.name}?`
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

  rolesLabel(member?: StaffMember): string {
    const roles = member
      ? (member.roles?.length ? member.roles : [member.role])
      : this.selectedRoles();
    return roles.map(role => this.roleLabel(role)).join(' · ');
  }

  startEdit(member: StaffMember): void {
    this.editingId.set(member.id);
    this.name.set(member.name);
    this.email.set(member.email);
    const memberRoles = member.roles?.length ? member.roles : [member.role];
    this.selectedRoles.set([...memberRoles]);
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
    this.specialtyError.set(
      this.isDentist() && !specialty
        ? 'La especialidad es obligatoria para un odontólogo.'
        : null,
    );
    this.passwordError.set(
      this.editingId() === null && !this.password().trim()
        ? 'La contraseña es obligatoria.'
        : null,
    );
    if (
      this.nameError() ||
      this.emailError() ||
      this.rolesError() ||
      this.specialtyError() ||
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
        confirmation.active ? 'Se reactivó la cuenta.' : 'Se desactivó la cuenta sin borrar su historial.',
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
