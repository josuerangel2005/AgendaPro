import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import {
  VisPlotlineModule,
  VisAxisModule,
  VisCrosshairModule,
  VisStackedBarModule,
  VisTooltipModule,
  VisXYContainerModule,
} from '@unovis/angular';
import { FillPatternType } from '@unovis/ts/styles/patterns';
import { ToastService } from '../../../shared/ui/toast';
import { DailyBreakdown, formatDate, fromDateKey, shortDayName } from '../../../core/domain';
import { REPORT_CHART_SERIES } from '../../../core/data/status-styles';

/** Interactive, single-hue status stacks with an optional striped comparison. */
@Component({
  selector: 'section[appReportChart]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'card elev min-w-0 flex flex-col gap-4',
    'aria-labelledby': 'grafico',
  },
  imports: [
    VisXYContainerModule,
    VisPlotlineModule,
    VisStackedBarModule,
    VisAxisModule,
    VisCrosshairModule,
    VisTooltipModule,
  ],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-col gap-1">
        <h2 id="grafico" class="card-title tracking-tight">Citas por día según estado</h2>
        <p class="text-sm text-muted-foreground">{{ periodLabel() }}</p>
      </div>
      <label class="inline-flex items-center gap-2 text-xs">
        <button type="button" class="switch" role="switch" aria-label="Comparar con periodo anterior"
          [disabled]="!available()" [attr.aria-checked]="comparing()" (click)="compare.set(!compare())"></button>
        Comparar con periodo anterior
      </label>
    </div>
    <dl class="tnum grid grid-cols-3 divide-x rounded-xl bg-mist p-3 text-sm">
      <div class="px-2"><dt>Total</dt><dd class="text-xl font-semibold">{{ total() }}</dd></div>
      <div class="px-2"><dt>Promedio diario</dt><dd class="text-xl font-semibold">{{ averageLabel() }}</dd></div>
      <div class="px-2"><dt>Día pico</dt><dd class="font-semibold">{{ peak()?.date ? formatDate(peak()!.date) : '—' }}</dd></div>
    </dl>
    <p class="text-xs text-muted-foreground">Toca un estado para ocultarlo o mostrarlo</p>
    <ul class="flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted-foreground" aria-label="Leyenda">
        @for (item of legend(); track item.status) {
          <li><button type="button" class="flex items-center gap-2 rounded-full border px-2.5 py-1 aria-pressed:bg-card"
            [class.line-through]="hidden().has(item.status)" [attr.aria-pressed]="!hidden().has(item.status)"
            (click)="toggle(item.status)">
            <svg class="size-2.5 shrink-0" viewBox="0 0 12 12" aria-hidden="true">
              <rect width="12" height="12" rx="2" [style.fill]="item.color"></rect>
            </svg>
            <span>{{ item.label }} <span class="font-semibold text-foreground tabular-nums">{{ item.total }}</span></span>
          </button></li>
        }
      </ul>

    <div role="group" class="tabular-nums" aria-label="Gráfico de barras">
      <vis-xy-container
        [data]="rows()"
        [height]="288"
        ariaLabel="Citas por día según estado"
        [duration]="duration"
        [xDomain]="xDomain()"
        [yDomain]="yDomain()"
        [preventEmptyDomain]="true"
        [margin]="chartMargin"
      >
        <vis-stacked-bar
          [x]="comparing() ? currentX : x"
          [dataStep]="comparing() ? 0.5 : 1"
          [y]="yAccessors"
          [color]="colors"
          [barStyle]="barStyle"
          [roundedCorners]="4"
          [barPadding]="0.35"
          [barMaxWidth]="48"
          [duration]="duration"
        />
        @if (comparing()) {
          <vis-stacked-bar [x]="previousX" [y]="previousY" [pattern]="stripes" color="var(--chart-series-4)"
            [dataStep]="0.5" [barMaxWidth]="48" [barPadding]="0.35" [roundedCorners]="4" [duration]="duration" />
        }
        <vis-plotline axis="y" [value]="average()" color="var(--brand)" [lineStyle]="dash"
          [labelText]="'Prom. ' + averageLabel()" [duration]="duration" />
        <vis-axis
          type="x"
          position="top"
          [gridLine]="false"
          [tickLine]="false"
          [domainLine]="false"
          [tickValues]="xTicks()"
          [tickFormat]="totalTick"
        />
        <vis-axis
          type="x"
          position="bottom"
          [gridLine]="false"
          [tickLine]="false"
          [domainLine]="false"
          [tickValues]="xTicks()"
          [tickFormat]="xTickFormat"
          [tickTextHideOverlapping]="true"
        />
        <vis-axis
          type="y"
          position="left"
          [gridLine]="true"
          [tickLine]="false"
          [domainLine]="false"
          [numTicks]="4"
          [tickFormat]="integerTick"
        />
        <vis-crosshair [x]="x" [yStacked]="yAccessors" [template]="tooltipTemplate" />
        <vis-tooltip />
      </vis-xy-container>
    </div>

    @if (comparing()) {
      <p class="text-xs text-muted-foreground">Periodo actual: barras sólidas · Periodo anterior: barras rayadas</p>
    }
    <details>
      <summary class="text-sm font-medium text-muted-foreground">Ver tabla de datos</summary>
      <div class="mt-2 overflow-x-auto">
        <table class="chart-table w-full border-collapse text-left text-sm">
          <caption class="sr-only">
            Citas por día según estado
          </caption>
          <thead>
            <tr class="border-b">
              <th scope="col" class="py-2 pr-4 font-semibold">Día</th>
              @for (series of visible(); track series.status) {
                <th scope="col" class="py-2 pr-4 text-right font-semibold">{{ series.label }}</th>
              }
              <th scope="col" class="py-2 text-right font-semibold">Total</th>
              @if (comparing()) {
                <th scope="col" class="text-right">Periodo anterior</th><th scope="col" class="text-right">Diferencia</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.date) {
              <tr class="border-b last:border-0">
                <th scope="row" class="py-2 pr-4 font-normal">{{ formatDate(row.date) }}</th>
                @for (series of visible(); track series.status) {
                  <td class="py-2 pr-4 text-right tabular-nums">{{ row.counts[series.status] }}</td>
                }
                <td class="py-2 text-right font-semibold tabular-nums">{{ row.total }}</td>
                @if (comparing()) {
                  <td class="text-right">{{ row.previous ?? '—' }}</td><td class="text-right">{{ difference(row) }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </details>
  `,
})
export class ReportChart {
  readonly days = input.required<readonly DailyBreakdown[]>();

  protected readonly formatDate = formatDate;
  /** Previous days aligned by the page to the current calendar dates. */
  readonly previousDays = input<readonly (DailyBreakdown | null)[] | null>(null);
  private readonly toast = inject(ToastService);
  protected readonly hidden = signal<ReadonlySet<Status>>(new Set());
  protected readonly visible = computed(() => REPORT_CHART_SERIES.filter(item => !this.hidden().has(item.status)));
  protected readonly compare = signal(true);
  protected readonly available = computed(() => !!this.previousDays()?.some(Boolean));
  protected readonly comparing = computed(() => this.available() && this.compare());
  protected readonly stripes = FillPatternType.StripesDiagonal;
  protected readonly dash = [5, 4];
  protected readonly currentX = (_row: ChartRow, index: number) => index - 0.21;
  protected readonly previousX = (_row: ChartRow, index: number) => index + 0.21;
  protected readonly previousY = (row: ChartRow) => row.previous ?? 0;

  protected toggle(status: Status): void {
    const next = new Set(this.hidden());
    if (!next.delete(status)) {
      if (this.visible().length === 1) {
        this.toast.show('Debe quedar al menos un estado visible');
        return;
      }
      next.add(status);
    }
    this.hidden.set(next);
  }

  protected readonly colors = REPORT_CHART_SERIES.map((series) => series.color);
  /** Sober charts never animate, regardless of the motion preference. */
  protected readonly duration = 0;
  protected readonly chartMargin = { top: 24, right: 8, bottom: 24, left: 32 };
  /** Thin separator between stacked segments, drawn in the card background colour. */
  protected readonly barStyle = (): { stroke: string; strokeWidth: number } => ({
    stroke: 'var(--card)',
    strokeWidth: 1,
  });

  protected readonly x = (_row: ChartRow, index: number): number => index;
  protected readonly yAccessors = REPORT_CHART_SERIES.map(
    (_series, index) => (row: ChartRow): number => row.values[index],
  );

  protected readonly rows = computed<ChartRow[]>(() =>
    this.days().map((day, index) => {
      const previous = this.previousDays()?.[index];
      const values = REPORT_CHART_SERIES.map(item => this.hidden().has(item.status) ? 0 : day.counts[item.status]);
      const date = fromDateKey(day.date);
      return {
        date: day.date,
        total: values.reduce((sum, n) => sum + n, 0),
        previous: previous ? this.visible().reduce((sum, item) => sum + previous.counts[item.status], 0) : null,
        counts: day.counts,
        values,
        dayName: shortDayName(date),
        dayOfMonth: date.getDate(),
      };
    }),
  );

  protected readonly total = computed(() => this.rows().reduce((sum, row) => sum + row.total, 0));
  protected readonly average = computed(() => this.total() / (this.rows().length || 1));
  protected readonly averageLabel = computed(() => this.average().toLocaleString('es-CO', { maximumFractionDigits: 1 }));
  protected readonly peak = computed(() => this.rows().reduce<ChartRow | null>(
    (peak, row) => row.total > (peak?.total ?? 0) ? row : peak, null));
  protected difference(row: ChartRow): string {
    if (row.previous === null) return '—';
    const delta = row.total - row.previous;
    return delta > 0 ? '+' + delta : String(delta);
  }

  protected readonly periodLabel = computed(() => {
    const days = this.days();
    if (!days.length) return '';
    const first = formatDate(days[0].date);
    const last = formatDate(days[days.length - 1].date);
    return first === last ? `Periodo: ${first}` : `Periodo: ${first} al ${last}`;
  });

  protected readonly xDomain = computed<[number, number]>(() => {
    const count = this.days().length;
    return [-0.5, Math.max(0, count - 0.5)];
  });

  /** A little headroom above the tallest bar so its total never crowds the axis. */
  protected readonly yDomain = computed<[number, number]>(() => {
    const peak = this.rows().reduce((max, row) => Math.max(max, row.total, this.comparing() ? row.previous ?? 0 : 0), 0);
    return [0, Math.max(1, Math.ceil(peak * 1.15))];
  });

  protected readonly xTicks = computed(() => this.rows().map((_row, index) => index));

  protected readonly legend = computed(() => {
    const days = this.days();
    return REPORT_CHART_SERIES.map((series) => ({
      status: series.status,
      label: series.label,
      color: series.color,
      total: days.reduce((sum, day) => sum + day.counts[series.status], 0),
    }));
  });

  protected readonly xTickFormat = (tick: number | Date): string => {
    const row = this.rows()[Number(tick)];
    return row ? `${row.dayName} ${row.dayOfMonth}` : '';
  };

  /** Total of each bar, printed above it by the top axis. */
  protected readonly totalTick = (tick: number | Date): string => {
    const row = this.rows()[Number(tick)];
    return row ? String(row.total) : '';
  };

  protected readonly integerTick = (tick: number | Date): string => String(Math.round(Number(tick)));

  protected readonly tooltipTemplate = (row: ChartRow): string => {
    const present = this.visible().filter((series) => row.counts[series.status] > 0);
    const lines = present
      .map(
        (series) =>
          `<div class="flex items-center justify-between gap-4"><span class="flex items-center gap-2"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${series.color}"></span>${series.label}</span><span class="font-semibold tabular-nums">${row.counts[series.status]}</span></div>`,
      )
      .join('');
    const comparison = this.comparing() ? `<p>Periodo anterior: ${row.previous ?? '—'} · Diferencia: ${this.difference(row)}</p>` : '';
    return `<div class="flex min-w-36 flex-col gap-1 text-xs"><p class="font-medium">${formatDate(row.date)}</p>${lines}<div class="mt-1 flex items-center justify-between gap-4 border-t pt-1 text-muted-foreground"><span>Total</span><span class="font-semibold tabular-nums">${row.total}</span></div>${comparison}</div>`;
  };
}

type Status = keyof DailyBreakdown['counts'];

interface ChartRow {
  previous: number | null;
  date: string;
  total: number;
  counts: DailyBreakdown['counts'];
  values: number[];
  dayName: string;
  dayOfMonth: number;
}
