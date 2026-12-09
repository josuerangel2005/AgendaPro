import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { Icon } from '../../../shared/ui/icon';
import { ToastService } from '../../../shared/ui/toast';
import { addDays, fromDateKey, toDateKey, formatDate, formatDateTime, reportRange, ReportShortcut } from '../../../core/domain';
import { AppointmentStatus } from '../../../core/models';
import { DailyReportDto, ReportDto, ReportHistoryDto } from '../../../core/api/api.types';
import { AppStore } from '../../../core/services/app-store.service';
import { BigButton } from '../../../shared/ui/big-button';
import { Breadcrumb } from '../../../shared/ui/breadcrumb';
import { cn } from '../../../shared/ui/class-names';
import { SelectField, SelectOption, TextField } from '../../../shared/ui/field';
import { Pagination } from '../../../shared/ui/pagination';
import { ReportCard } from '../components/report-card';
import { ReportChart } from '../components/report-chart';

type Shortcut = ReportShortcut | 'personalizado';

const SHORTCUTS: readonly { value: ReportShortcut; label: string }[] = [
  { value: 'hoy', label: 'Hoy' },
  { value: 'semana', label: 'Esta semana' },
  { value: 'mes', label: 'Este mes' },
  { value: '30', label: 'Últimos 30 días' },
];

const HISTORY_PAGE_SIZE = 10;

/** Attendance reports for the administrative assistant (prototype `ReportesView`, container). */
@Component({
  selector: 'app-reports-page',
  imports: [BigButton, Breadcrumb, TextField, SelectField, ReportCard, ReportChart, Pagination, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'view flex flex-col gap-6' },
  styles: `
    @media (width < 40rem) {
      .report-metrics {
        /* At most two columns; each needs 9rem, so larger text can fall back to one. */
        grid-template-columns: repeat(auto-fit, minmax(min(100%, max(9rem, 40%)), 1fr));
      }

      .report-metrics > div {
        overflow-wrap: anywhere;
        padding-inline: 0.75rem;
      }
    }
  `,
  template: `
    <div class="page-header flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <app-breadcrumb area="Análisis" />
        <h1 class="page-title">Reportes</h1>
        <p class="page-subtitle tabular-nums">
          Periodo del {{ formatDate(from()) }} al {{ formatDate(to()) }}{{ dentistSuffix() }}
        </p>
      </div>
      <div class="flex flex-col items-start gap-2 lg:items-end">
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            appBigButton
            variant="ghost"
            size="md"
            (click)="exportReport()"
            [disabled]="empty() || invalidRange() || exporting() !== null"
          >
            <app-icon name="file-spreadsheet" class="size-4" /> {{ exporting() === 'csv' ? 'Exportando…' : 'Exportar CSV' }}
          </button>
          <button
            type="button"
            appBigButton
            variant="primary"
            size="md"
            (click)="exportReportPdf()"
            [disabled]="empty() || invalidRange() || exporting() !== null"
          >
            <app-icon name="download" class="size-4" /> {{ exporting() === 'pdf' ? 'Generando…' : 'Descargar PDF' }}
          </button>
        </div>
        @if (exported()) {
          <p role="status" class="text-xs text-muted-foreground">
            {{ exported() === 'pdf' ? 'Archivo PDF descargado.' : 'Archivo CSV descargado.' }}
          </p>
        }
      </div>
    </div>

    <section class="card elev flex flex-col gap-4 lg:flex-row lg:items-end" aria-labelledby="filtros">
      <h2 id="filtros" class="sr-only">Filtros</h2>
      <div class="no-scrollbar flex max-w-full shrink-0 gap-1 overflow-x-auto rounded-full bg-mist p-1" role="group" aria-label="Periodos rápidos">
        @for (s of shortcuts; track s.value) {
          <button
            type="button"
            [attr.aria-pressed]="shortcut() === s.value"
            (click)="applyShortcut(s.value)"
            [class]="
              cn(
                'shrink-0 rounded-full px-3 py-1.5 text-sm text-muted-foreground',
                shortcut() === s.value && 'bg-card font-medium text-foreground elev'
              )
            "
          >
            {{ s.label }}
          </button>
        }
      </div>
      <div class="grid min-w-0 flex-1 gap-3 sm:grid-cols-3">
        <app-text-field
          fieldId="desde"
          label="Desde"
          type="date"
          [value]="from()"
          (valueChange)="setRange($event, to())"
        />
        <app-text-field
          fieldId="hasta"
          label="Hasta"
          type="date"
          [value]="to()"
          [error]="invalidRange() ? 'La fecha final debe ser igual o posterior a la inicial.' : undefined"
          (valueChange)="setRange(from(), $event)"
        />
        <app-select-field
          fieldId="rep-dentista"
          label="Odontólogo"
          placeholder="Todos"
          [options]="dentistOptions()"
          [value]="dentistId()"
          (valueChange)="dentistId.set($event)"
        />
      </div>
    </section>

    @if (loading()) {
      <p role="status" class="card text-center text-sm text-muted-foreground">
        Cargando el reporte…
      </p>
    } @else if (error()) {
      <div class="flex flex-col items-center gap-3 rounded-md border border-destructive/40 bg-destructive/10 px-5 py-8 text-center">
        <p class="text-sm font-semibold">No pudimos cargar el reporte.</p>
        <button type="button" appBigButton variant="secondary" size="md" (click)="reload()">Reintentar</button>
      </div>
    } @else if (empty()) {
      <div class="card flex flex-col items-center gap-3 text-center">
        <span class="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground" aria-hidden="true">
          <app-icon name="chart-column" class="size-5" />
        </span>
        <p class="text-sm font-semibold">No hay datos para el periodo seleccionado</p>
        <p class="max-w-md text-xs text-muted-foreground text-pretty">
          Prueba con otro rango de fechas o quita el filtro de odontólogo.
        </p>
      </div>
    } @else {
      @let m = metrics();
      <section class="report-metrics grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Resumen">
        <div appReportCard heading="Citas en el periodo" [value]="m.total" tone="text-foreground"
          [secondary]="{ label: 'Inasistencias', value: m.noShow }"
          [delta]="deltas().total" [sparkline]="sparklines().total" [note]="(m.total - m.cancelled) + ' activas'"></div>
        <div
          appReportCard
          heading="Pacientes atendidos"
          [value]="m.attended"
          tone="text-primary"
          [note]="m.attendedShare + '% del total'"
          [delta]="deltas().attended"
          [sparkline]="sparklines().attended"
        ></div>
        <div
          appReportCard
          heading="Citas canceladas"
          [value]="m.cancelled"
          tone="text-destructive"
          [note]="m.cancelledShare + '% del total'"
          [delta]="deltas().cancelled"
          [deltaPositiveIsGood]="false"
          [sparkline]="sparklines().cancelled"
        ></div>
        <div
          appReportCard
          heading="Índice de inasistencia"
          [value]="m.noShowRate + '%'"
          [tone]="m.noShowRate >= 20 ? 'text-destructive' : 'text-foreground'"
          [note]="m.noShow + ' de ' + (m.attended + m.noShow) + ' citas finalizadas'"
          deltaUnit="pts"
          [delta]="deltas().noShowRate"
          [deltaPositiveIsGood]="false"
          [sparkline]="sparklines().noShowRate"
        ></div>
      </section>

      <section appReportChart [days]="breakdown()" [previousDays]="previousDays()"></section>
    }

    <section class="card elev flex flex-col gap-3 overflow-hidden" aria-labelledby="reportes-generados">
      <header class="flex items-center justify-between gap-3 border-b pb-4">
        <div><h2 id="reportes-generados" class="font-semibold">Reportes generados</h2>
          <p class="text-xs text-muted-foreground">Historial de descargas del equipo</p></div>
        @if (!historyLoading() && !historyError()) {
          <span class="tnum rounded-full bg-mist px-2.5 py-1 text-xs">{{ history().length }} {{ history().length === 1 ? 'archivo' : 'archivos' }}</span>
        }
      </header>

      @if (historyLoading()) {
        <p role="status" class="text-base text-muted-foreground">Cargando los reportes generados…</p>
      } @else if (historyError()) {
        <div class="flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-6 py-8 text-center">
          <p class="text-base font-semibold">No pudimos cargar los reportes generados.</p>
          <button type="button" appBigButton variant="outline" size="md" (click)="loadHistory()">Reintentar</button>
        </div>
      } @else if (history().length === 0) {
        <p class="text-base text-muted-foreground">Aún no hay reportes generados.</p>
      } @else {
        @if (downloadError()) {
          <p role="alert" class="text-sm text-destructive">No pudimos descargar el reporte. Inténtalo de nuevo.</p>
        }
        <ul class="divide-y divide-border">
          @for (entry of pagedHistory(); track entry.id) {
            <li class="flex items-center gap-3 py-3">
              <app-icon name="clipboard-list" class="size-9 rounded-md bg-mist p-2 text-brand" />
              <div class="min-w-0 flex-1">
                <p class="text-sm font-medium">Periodo {{ period(entry) }} · {{ entry.dentistName ?? 'Todos' }}</p>
                <p class="tnum text-xs text-muted-foreground">{{ formatDateTime(entry.generatedAt) }} · {{ entry.generatedBy }}</p>
              </div>
              <button type="button" appBigButton variant="ghost" class="size-10 min-h-10 rounded-full p-2"
                [attr.aria-label]="'Descargar reporte del ' + period(entry)" title="Descargar de nuevo"
                [disabled]="downloadingId() !== null" (click)="downloadHistory(entry)">
                <app-icon name="download" class="size-4" />
              </button>
            </li>
          }
        </ul>
        @if (historyPageCount() > 1) {
          <app-pagination
            [page]="historyPage()"
            [pageCount]="historyPageCount()"
            [total]="history().length"
            [pageSize]="historyPageSize"
            (pageChange)="changeHistoryPage($event)"
          />
        }
      }
    </section>
  `,
})
export class ReportsPage {
  private readonly store = inject(AppStore);

  private readonly toast = inject(ToastService);
  protected readonly cn = cn;
  protected readonly formatDate = formatDate;
  protected readonly formatDateTime = formatDateTime;
  protected readonly shortcuts = SHORTCUTS;
  protected readonly dentistOptions = computed<SelectOption[]>(() =>
    this.store.dentists().map((d) => ({ value: d.id, label: d.name })),
  );
  protected readonly report = signal<ReportDto | null>(null);
  protected readonly previous = signal<ReportDto | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal(false);
  protected readonly exporting = signal<'csv' | 'pdf' | null>(null);

  protected readonly shortcut = signal<Shortcut>('semana');
  private readonly range = signal<[string, string]>(reportRange('semana', this.store.now()));
  protected readonly from = computed(() => this.range()[0]);
  protected readonly to = computed(() => this.range()[1]);
  protected readonly dentistId = signal('');
  protected readonly exported = signal<'csv' | 'pdf' | null>(null);

  protected readonly history = signal<ReportHistoryDto[]>([]);
  protected readonly historyPage = signal(1);
  protected readonly historyPageSize = HISTORY_PAGE_SIZE;
  protected readonly historyPageCount = computed(() =>
    Math.max(1, Math.ceil(this.history().length / HISTORY_PAGE_SIZE)),
  );
  protected readonly pagedHistory = computed(() => {
    const start = (this.historyPage() - 1) * HISTORY_PAGE_SIZE;
    return this.history().slice(start, start + HISTORY_PAGE_SIZE);
  });
  protected readonly historyLoading = signal(false);
  protected readonly historyError = signal(false);
  protected readonly downloadError = signal(false);
  protected readonly downloadingId = signal<number | null>(null);

  protected readonly metrics = computed(() => {
    const report = this.report();
    return {
      total: report?.total ?? 0,
      attendedShare: report?.total ? Math.round(100 * report.attended / report.total) : 0,
      cancelledShare: report?.total ? Math.round(100 * report.cancelled / report.total) : 0,
      attended: report?.attended ?? 0,
      cancelled: report?.cancelled ?? 0,
      noShow: report?.noShow ?? 0,
      noShowRate: report?.noShowRate ?? 0,
    };
  });
  protected readonly breakdown = computed(() =>
    (this.report()?.daily ?? []).map((day) => ({
      date: day.date,
      total: day.total,
      counts: mapCounts(day),
    })),
  );
  // Pair days by calendar offset, not array index: either response can omit a day.
  protected readonly previousDays = computed(() => {
    const previous = this.previous();
    if (!previous) return null;
    const byDate = new Map(previous.daily.map(day => [day.date, day]));
    const length = rangeLength(this.from(), this.to());
    return this.breakdown().map(day => {
      const prior = byDate.get(toDateKey(addDays(fromDateKey(day.date), -length)));
      return prior ? { ...prior, counts: mapCounts(prior) } : null;
    });
  });
  protected readonly deltas = computed(() => {
    const current = this.report();
    const previous = this.previous();
    const pct = (value: number, base: number) => (base === 0 ? null : Math.round(((value - base) / base) * 100));
    return {
      attended: current && previous ? pct(current.attended, previous.attended) : null,
      cancelled: current && previous ? pct(current.cancelled, previous.cancelled) : null,
      total: current && previous ? pct(current.total, previous.total) : null,
      noShowRate: current && previous && previous.attended + previous.noShow > 0 ? current.noShowRate - previous.noShowRate : null,
    };
  });
  protected readonly sparklines = computed(() => {
    const daily = this.report()?.daily ?? [];
    return {
      attended: daily.map((day) => day.counts.attended),
      cancelled: daily.map((day) => day.counts.cancelled),
      total: daily.map((day) => day.total),
      noShowRate: daily.map((day) => {
        const finished = day.counts.attended + day.counts.noShow;
        return finished ? Math.round((day.counts.noShow / finished) * 100) : 0;
      }),
    };
  });
  protected readonly empty = computed(() => (this.report()?.total ?? 0) === 0);
  protected readonly invalidRange = computed(() => this.from() > this.to());
  protected readonly dentistSuffix = computed(() => {
    const id = this.dentistId();
    if (!id) return '';
    const name = this.store.dentists().find((d) => d.id === id)?.name;
    return name ? ` · ${name}` : '';
  });

  private requestSeq = 0;
  private historySeq = 0;

  constructor() {
    void this.store.ensureCatalogs();
    this.loadHistory();
    effect(() => {
      const from = this.from();
      const to = this.to();
      const dentistId = this.dentistId();
      const seq = ++this.requestSeq;
      if (!from || !to || from > to) {
        // The date field already shows the error; the empty state follows, without a request.
        this.report.set(null);
        this.loading.set(false);
        this.error.set(false);
        return;
      }
      this.loading.set(true);
      this.error.set(false);
      this.exported.set(null);
      this.previous.set(null);
      const [prevFrom, prevTo] = previousRange(from, to);
      void this.store
        .report(prevFrom, prevTo, dentistId || undefined)
        .then((previous) => {
          if (seq !== this.requestSeq) return;
          this.previous.set(previous);
        })
        .catch(() => {
          if (seq === this.requestSeq) this.previous.set(null);
        });
      this.store
        .report(from, to, dentistId || undefined)
        .then((report) => {
          if (seq !== this.requestSeq) return;
          this.report.set(report);
          this.loading.set(false);
        })
        .catch(() => {
          if (seq !== this.requestSeq) return;
          this.error.set(true);
          this.loading.set(false);
        });
    });
  }

  protected reload(): void {
    const from = this.from();
    const to = this.to();
    if (from > to) return;
    void this.store
      .report(from, to, this.dentistId() || undefined)
      .then((report) => {
        this.report.set(report);
        this.error.set(false);
      })
      .catch(() => this.error.set(true));
  }

  protected async exportReport(): Promise<void> {
    if (this.empty() || this.invalidRange() || this.exporting() !== null) return;
    this.exporting.set('csv');
    try {
      const { blob, filename } = await this.store.exportReport(this.from(), this.to(), this.dentistId() || undefined);
      this.saveBlob(blob, filename);
      this.exported.set('csv');
      this.toast.show('Reporte CSV generado');
    } catch {
      this.error.set(true);
    } finally {
      this.exporting.set(null);
    }
  }

  protected async exportReportPdf(): Promise<void> {
    if (this.empty() || this.invalidRange() || this.exporting() !== null) return;
    this.exporting.set('pdf');
    try {
      const { blob, filename } = await this.store.exportReportPdf(this.from(), this.to(), this.dentistId() || undefined);
      this.saveBlob(blob, filename);
      this.exported.set('pdf');
      this.toast.show('Reporte PDF generado');
      // The backend stores every generated PDF, so the list changes after a successful export.
      this.loadHistory();
    } catch {
      this.error.set(true);
    } finally {
      this.exporting.set(null);
    }
  }

  protected loadHistory(): void {
    this.historyPage.set(1);
    const seq = ++this.historySeq;
    this.historyLoading.set(true);
    this.historyError.set(false);
    this.downloadError.set(false);
    this.store
      .reportHistory()
      .then((entries) => {
        if (seq !== this.historySeq) return;
        const newestFirst = [...entries].sort(
          (a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime(),
        );
        this.history.set(newestFirst);
        this.historyLoading.set(false);
      })
      .catch(() => {
        if (seq !== this.historySeq) return;
        this.historyError.set(true);
        this.historyLoading.set(false);
      });
  }

  protected changeHistoryPage(page: number): void {
    this.historyPage.set(Math.min(Math.max(1, page), this.historyPageCount()));
  }

  protected async downloadHistory(entry: ReportHistoryDto): Promise<void> {
    if (this.downloadingId() !== null) return;
    this.downloadingId.set(entry.id);
    this.downloadError.set(false);
    try {
      const { blob, filename } = await this.store.downloadReportPdf(entry.id, entry.from, entry.to);
      this.saveBlob(blob, filename);
    } catch {
      this.downloadError.set(true);
    } finally {
      this.downloadingId.set(null);
    }
  }

  protected period(entry: ReportHistoryDto): string {
    return `${formatDate(entry.from)} al ${formatDate(entry.to)}`;
  }

  private saveBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  protected applyShortcut(shortcut: ReportShortcut): void {
    this.shortcut.set(shortcut);
    this.range.set(reportRange(shortcut, this.store.now()));
  }

  protected setRange(from: string, to: string): void {
    this.shortcut.set('personalizado');
    this.range.set([from, to]);
  }
}

function mapCounts(day: DailyReportDto): Record<AppointmentStatus, number> {
  return {
    Pendiente: day.counts.pending,
    Confirmada: day.counts.confirmed,
    Reprogramada: day.counts.rescheduled,
    Cancelada: day.counts.cancelled,
    Atendida: day.counts.attended,
    'No asistió': day.counts.noShow,
  };
}

function previousRange(from: string, to: string): [string, string] {
  const start = fromDateKey(from);
  return [toDateKey(addDays(start, -rangeLength(from, to))), toDateKey(addDays(start, -1))];
}

function rangeLength(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
}
