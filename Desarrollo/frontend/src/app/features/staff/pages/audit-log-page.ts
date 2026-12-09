import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import type { AuditActionDto, AuditEntryDto, AuditPageDto, AuditQuery, AuditUserDto } from '../../../core/api/api.types';
import { ClinicConfigService } from '../../../core/clinic/clinic-config.service';
import { addDays, formatDateTimeInZone, toDateKey } from '../../../core/domain';
import { AppStore } from '../../../core/services/app-store.service';
import { BigButton } from '../../../shared/ui/big-button';
import { Breadcrumb } from '../../../shared/ui/breadcrumb';
import { SelectField, TextField, type SelectOption } from '../../../shared/ui/field';
import { Icon } from '../../../shared/ui/icon';
import { Pagination } from '../../../shared/ui/pagination';
import { ToastService } from '../../../shared/ui/toast';

const PAGE_SIZE = 20;

interface AuditFilters {
  from: string;
  to: string;
  userId: string;
  action: string;
  page: number;
  reload: number;
}

@Component({
  selector: 'app-audit-log-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BigButton, Breadcrumb, Icon, Pagination, SelectField, TextField],
  host: { class: 'view flex flex-col gap-6' },
  template: `
    <div class="page-header flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div class="flex flex-col gap-2">
        <app-breadcrumb area="Auditoría" />
        <h1 class="page-title">Auditoría</h1>
        <p class="page-subtitle">Registro de actividad de la clínica.</p>
      </div>
      <button
        type="button"
        appBigButton
        variant="primary"
        size="md"
        [disabled]="loading() || empty() || invalidRange() || exporting()"
        (click)="exportCsv()"
      >
        <app-icon name="download" class="size-4" />
        {{ exporting() ? 'Exportando…' : 'Exportar CSV' }}
      </button>
    </div>

    <section class="card elev flex flex-col gap-4" aria-labelledby="filtros">
      <h2 id="filtros" class="sr-only">Filtros</h2>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <app-text-field
          fieldId="aud-desde"
          label="Desde"
          type="date"
          [value]="from()"
          (valueChange)="setFrom($event)"
        />
        <app-text-field
          fieldId="aud-hasta"
          label="Hasta"
          type="date"
          [value]="to()"
          (valueChange)="setTo($event)"
        />
        <app-select-field
          fieldId="aud-usuario"
          label="Usuario"
          placeholder="Todos"
          [options]="userOptions()"
          [value]="userId()"
          (valueChange)="setUser($event)"
        />
        <app-select-field
          fieldId="aud-accion"
          label="Acción"
          placeholder="Todas"
          [options]="actionOptions()"
          [value]="action()"
          (valueChange)="setAction($event)"
        />
      </div>
    </section>

    @if (loading()) {
      <p class="card text-center text-sm text-muted-foreground" role="status">Cargando registros…</p>
    } @else if (error(); as message) {
      <div class="card border-destructive/40 bg-destructive/10">
        <p class="text-sm font-semibold">No se pudo cargar la auditoría.</p>
        <p class="text-sm text-muted-foreground">{{ message }}</p>
        <button type="button" appBigButton variant="ghost" size="md" class="mt-3" (click)="retry()">
          Reintentar
        </button>
      </div>
    } @else if (empty()) {
      <div class="card">
        <p class="text-sm font-semibold">No hay registros para estos filtros.</p>
      </div>
    } @else {
      <div class="card overflow-x-auto">
        <table class="w-full text-left text-sm">
          <caption class="sr-only">Registros de auditoría</caption>
          <thead>
            <tr>
              <th scope="col" class="py-2 font-semibold">Fecha</th>
              <th scope="col" class="py-2 font-semibold">Usuario</th>
              <th scope="col" class="py-2 font-semibold">Acción</th>
              <th scope="col" class="py-2 font-semibold">Objeto</th>
            </tr>
          </thead>
          <tbody>
            @for (entry of items(); track entry.id) {
              <tr class="row">
                <td class="pr-4 tabular-nums">{{ dateLabel(entry) }}</td>
                <td class="pr-4">{{ actorLabel(entry) }}</td>
                <td class="pr-4">{{ actionLabel(entry.action) }}</td>
                <td class="pr-4">{{ targetLabel(entry) }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (totalPages() > 1) {
        <app-pagination
          [page]="page()"
          [pageCount]="totalPages()"
          [total]="total()"
          [pageSize]="pageSize"
          (pageChange)="page.set($event)"
        />
      }
    }
  `,
})
export class AuditLogPage {
  private readonly store = inject(AppStore);
  private readonly clinicConfig = inject(ClinicConfigService);
  private readonly toast = inject(ToastService);

  protected readonly pageSize = PAGE_SIZE;

  private readonly now = this.store.now();
  protected readonly from = signal(toDateKey(addDays(this.now, -29)));
  protected readonly to = signal(toDateKey(this.now));
  protected readonly userId = signal('');
  protected readonly action = signal('');
  protected readonly page = signal(1);
  private readonly reload = signal(0);

  protected readonly loading = signal(true);
  protected readonly exporting = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly pageData = signal<AuditPageDto | null>(null);
  private readonly actions = signal<AuditActionDto[]>([]);
  private readonly users = signal<AuditUserDto[]>([]);

  protected readonly items = computed(() => this.pageData()?.items ?? []);
  protected readonly total = computed(() => this.pageData()?.totalElements ?? 0);
  protected readonly totalPages = computed(() => this.pageData()?.totalPages ?? 0);
  protected readonly invalidRange = computed(() => this.from() > this.to());
  protected readonly empty = computed(
    () => !this.loading() && !this.error() && this.items().length === 0,
  );
  protected readonly userOptions = computed<SelectOption[]>(() =>
    this.users().map((user) => ({ value: String(user.id), label: user.name })),
  );
  protected readonly actionOptions = computed<SelectOption[]>(() =>
    this.actions().map((action) => ({ value: action.code, label: action.label })),
  );
  private readonly actionLabels = computed(
    () => new Map(this.actions().map((action) => [action.code, action.label])),
  );
  private readonly filters = computed<AuditFilters>(() => ({
    from: this.from(),
    to: this.to(),
    userId: this.userId(),
    action: this.action(),
    page: this.page(),
    reload: this.reload(),
  }));

  private requestSeq = 0;

  constructor() {
    void this.loadOptions();
    effect(() => {
      const filters = this.filters();
      void this.load(filters);
    });
  }

  protected setFrom(value: string): void {
    this.from.set(value);
    this.page.set(1);
  }

  protected setTo(value: string): void {
    this.to.set(value);
    this.page.set(1);
  }

  protected setUser(value: string): void {
    this.userId.set(value);
    this.page.set(1);
  }

  protected setAction(value: string): void {
    this.action.set(value);
    this.page.set(1);
  }

  protected retry(): void {
    this.reload.update((value) => value + 1);
  }

  protected dateLabel(entry: AuditEntryDto): string {
    return formatDateTimeInZone(entry.occurredAt, this.clinicConfig.clinic()?.timeZone);
  }

  protected actorLabel(entry: AuditEntryDto): string {
    if (entry.actorType === 'PACIENTE') return 'Paciente (enlace de gestión)';
    if (entry.actorType === 'SISTEMA') return 'Sistema';
    return entry.userName ?? '—';
  }

  protected actionLabel(code: string): string {
    return this.actionLabels().get(code) ?? code;
  }

  protected targetLabel(entry: AuditEntryDto): string {
    return `${entry.targetType}${entry.targetId ? ` · ${entry.targetId}` : ''}`;
  }

  protected async exportCsv(): Promise<void> {
    if (this.loading() || this.empty() || this.invalidRange() || this.exporting()) return;
    this.exporting.set(true);
    try {
      const { blob, filename } = await this.store.exportAuditCsv(this.csvQuery());
      this.saveBlob(blob, filename);
      this.toast.show('Auditoría exportada');
    } catch (cause) {
      this.error.set(cause instanceof Error ? cause.message : 'No se pudo exportar la auditoría.');
    } finally {
      this.exporting.set(false);
    }
  }

  private async loadOptions(): Promise<void> {
    try {
      const [users, actions] = await Promise.all([this.store.auditUsers(), this.store.auditActions()]);
      this.users.set(users);
      this.actions.set(actions);
    } catch {
      // Filters are optional; the table still loads with the default range.
    }
  }

  private async load(filters: AuditFilters): Promise<void> {
    if (filters.from > filters.to) {
      this.pageData.set(null);
      this.error.set(null);
      this.loading.set(false);
      return;
    }
    const seq = ++this.requestSeq;
    this.loading.set(true);
    this.error.set(null);
    const query: AuditQuery = {
      from: filters.from,
      to: filters.to,
      page: filters.page - 1,
      size: PAGE_SIZE,
    };
    if (filters.userId) query.userId = filters.userId;
    if (filters.action) query.action = filters.action;
    try {
      const page = await this.store.audit(query);
      if (seq !== this.requestSeq) return;
      this.pageData.set(page);
    } catch (cause) {
      if (seq !== this.requestSeq) return;
      this.pageData.set(null);
      this.error.set(cause instanceof Error ? cause.message : 'No se pudo cargar la auditoría.');
    } finally {
      if (seq === this.requestSeq) this.loading.set(false);
    }
  }

  private csvQuery(): AuditQuery {
    const query: AuditQuery = { from: this.from(), to: this.to() };
    if (this.userId()) query.userId = this.userId();
    if (this.action()) query.action = this.action();
    return query;
  }

  private saveBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }
}
