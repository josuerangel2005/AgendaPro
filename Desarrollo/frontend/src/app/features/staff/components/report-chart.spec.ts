import { ComponentFixture, TestBed } from '@angular/core/testing';
import './unovis-jsdom';
import { DailyBreakdown } from '../../../core/domain';
import { REPORT_CHART_SERIES } from '../../../core/data/status-styles';
import { text } from '../../../shared/testing/dom';
import { ToastService } from '../../../shared/ui/toast';
import { ReportChart } from './report-chart';

function emptyCounts() {
  return { Pendiente: 0, Confirmada: 0, Reprogramada: 0, Atendida: 0, 'No asistió': 0, Cancelada: 0 };
}

const DAYS: readonly DailyBreakdown[] = [
  {
    date: '2026-10-14',
    total: 4,
    counts: { ...emptyCounts(), Pendiente: 1, Confirmada: 2, Reprogramada: 1 },
  },
  {
    date: '2026-10-15',
    total: 3,
    counts: { ...emptyCounts(), Confirmada: 1, Atendida: 1, 'No asistió': 1 },
  },
];

function cellTexts(row: HTMLTableRowElement): string[] {
  return Array.from(row.querySelectorAll('th, td')).map((cell) => text(cell));
}

describe('ReportChart', () => {
  let fixture: ComponentFixture<ReportChart>;
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(ReportChart);
    fixture.componentRef.setInput('days', DAYS);
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
  });

  it('keeps the chart heading and legend order from the status canon', () => {
    expect(text(el.querySelector('h2') as HTMLElement)).toBe('Citas por día según estado');
    const items = Array.from(el.querySelectorAll<HTMLLIElement>('[aria-label="Leyenda"] li'));
    expect(items).toHaveLength(REPORT_CHART_SERIES.length);
    expect(items.map((item) => text(item).replace(/\s+/g, ' '))).toEqual([
      'Pendiente 1',
      'Confirmada 3',
      'Reprogramada 1',
      'Atendida 1',
      'No asistió 1',
      'Cancelada 0',
    ]);
  });

  it('describes the period of the data', () => {
    expect(text(el)).toContain('Periodo: 14/10/2026 al 15/10/2026');
  });

  it('renders the chart region with an accessible name', () => {
    expect(el.querySelector('[aria-label="Gráfico de barras"]')).not.toBeNull();
    expect(el.querySelector('vis-xy-container')).not.toBeNull();
  });

  it('uses solid fills, with no decorative pattern in the bars or the legend', () => {
    expect(el.querySelector('pattern, [mask], [style*="mask"]')).toBeNull();
    const swatches = el.querySelectorAll('[aria-label="Leyenda"] rect');
    expect(swatches).toHaveLength(REPORT_CHART_SERIES.length);
    for (const swatch of Array.from(swatches)) {
      expect(swatch.getAttribute('mask')).toBeNull();
      expect(swatch.getAttribute('style')).not.toContain('mask');
    }
  });

  it('paints the series with the single-hue chart ramp', () => {
    const colors = REPORT_CHART_SERIES.map((series) => series.color);
    expect(colors).toEqual([
      'var(--chart-series-1)',
      'var(--chart-series-2)',
      'var(--chart-series-3)',
      'var(--chart-series-4)',
      'var(--chart-series-5)',
      'var(--chart-series-6)',
    ]);
    expect(new Set(colors).size).toBe(colors.length);
    const fills = Array.from(
      el.querySelectorAll<SVGRectElement>('[aria-label="Leyenda"] rect'),
    ).map((swatch) => swatch.getAttribute('style') ?? '');
    fills.forEach((fill, index) => expect(fill).toContain(colors[index]));
  });

  it('never animates the chart', () => {
    const chart = fixture.componentInstance as unknown as { duration: number };
    expect(chart.duration).toBe(0);
  });

  it('labels every bar with its total above the bars', () => {
    const chart = fixture.componentInstance as unknown as {
      rows: () => readonly { total: number }[];
      totalTick: (tick: number) => string;
    };
    expect(chart.rows().map((_row, index) => chart.totalTick(index))).toEqual(['4', '3']);
    // Top axis for the totals, bottom axis for the days, left axis for the counts.
    expect(el.querySelectorAll('vis-axis')).toHaveLength(3);
  });

  it('offers the same numbers as a table with Spanish headers', () => {
    const table = el.querySelector('table.chart-table') as HTMLTableElement;
    expect(table).not.toBeNull();
    expect(text(table.querySelector('caption') as HTMLElement)).toBe('Citas por día según estado');
    const headers = Array.from(table.querySelectorAll('thead th')).map((cell) => text(cell));
    expect(headers).toEqual(['Día', ...REPORT_CHART_SERIES.map((series) => series.label), 'Total']);
  });

  it('lists one row per day with every series count and the total', () => {
    const rows = Array.from(el.querySelectorAll<HTMLTableRowElement>('table.chart-table tbody tr'));
    expect(rows).toHaveLength(DAYS.length);
    expect(cellTexts(rows[0])).toEqual(['14/10/2026', '1', '2', '1', '0', '0', '0', '4']);
    expect(cellTexts(rows[1])).toEqual(['15/10/2026', '0', '1', '0', '1', '1', '0', '3']);
  });
  it('filters both the bars and the table and refuses to hide the last status', () => {
    const chips = Array.from(el.querySelectorAll<HTMLButtonElement>('[aria-label="Leyenda"] button'));
    expect(chips).toHaveLength(6);
    chips[0].click();
    fixture.detectChanges();
    expect(chips[0].getAttribute('aria-pressed')).toBe('false');
    expect(cellTexts(el.querySelector('tbody tr')!).at(-1)).toBe('3');
    chips.slice(1).forEach(chip => chip.click());
    fixture.detectChanges();
    expect(chips[5].getAttribute('aria-pressed')).toBe('true');
    expect(TestBed.inject(ToastService).message()).toBe('Debe quedar al menos un estado visible');
    chips[0].click();
    fixture.detectChanges();
    expect(chips[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('compares aligned days with striped bars, a daily average and an accessible difference', () => {
    fixture.componentRef.setInput('previousDays', [DAYS[1], DAYS[0]]);
    fixture.detectChanges();
    const toggle = el.querySelector<HTMLButtonElement>('[role="switch"]')!;
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(el.querySelectorAll('vis-stacked-bar')).toHaveLength(2);
    expect(el.querySelector('vis-plotline')).not.toBeNull();
    expect(text(el)).toContain('3,5');
    expect(cellTexts(el.querySelector('tbody tr')!).slice(-3)).toEqual(['4', '3', '+1']);
    toggle.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('vis-stacked-bar')).toHaveLength(1);
    expect(text(el.querySelector('thead')!)).not.toContain('Periodo anterior');
  });
});
