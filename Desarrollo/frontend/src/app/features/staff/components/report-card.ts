import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from '../../../shared/ui/icon';
import { cn } from '../../../shared/ui/class-names';

/** Metric card of the reports screen (prototype `Tarjeta`, presentational). */
@Component({
  selector: 'div[appReportCard]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  host: { class: 'card elev flex flex-col gap-1 p-5' },
  template: `
    <div class="relative mb-3">
      @if (sparkline().length > 1) {
        <svg viewBox="0 0 100 24" [class]="'absolute right-0 top-0 h-6 w-1/4 max-w-20 ' + tone()" aria-hidden="true">
          <polyline [attr.points]="sparklinePoints()" fill="none" stroke="currentColor" stroke-width="1.5" />
        </svg>
      }
      @if (secondary(); as detail) {
        <dl class="tnum">
          <dt class="pr-[28%] text-sm text-muted-foreground">{{ heading() }}</dt>
          <dd><span [class]="valueClass()" data-testid="report-value">{{ value() }}</span></dd>
          <dd class="text-xs text-muted-foreground">{{ note() }}</dd>
          <div class="mt-1 flex gap-1 text-xs text-muted-foreground">
            <dt>{{ detail.label }}:</dt><dd><span>{{ detail.value }}</span></dd>
          </div>
        </dl>
      } @else {
        <span class="block pr-[28%] text-sm text-muted-foreground">{{ heading() }}</span>
        <span [class]="valueClass()" data-testid="report-value">{{ value() }}</span>
        <p class="tnum text-xs text-muted-foreground">{{ note() }}</p>
      }
    </div>
    <div class="mt-auto flex flex-wrap items-center gap-1.5 border-t pt-3 text-xs text-muted-foreground">
      @if (delta() == null) { Sin datos del periodo anterior }
      @else if (delta() === 0) { Igual que el periodo anterior }
      @else {
        <span [class]="deltaClass()" data-testid="report-delta">
          <app-icon [name]="delta()! > 0 ? 'arrow-up-right' : 'arrow-down-right'" class="size-3" />
          {{ abs(delta()!) }}{{ deltaUnit() === 'pts' ? ' pts' : '%' }}
        </span> vs. periodo anterior
      }
    </div>
  `,
})
export class ReportCard {
  readonly heading = input.required<string>();
  readonly value = input.required<number | string>();
  /** Text color class for the value. */
  readonly tone = input.required<string>();
  readonly secondary = input<{ label: string; value: number }>();
  readonly note = input<string>();
  /** Percentage change versus the previous period; null when it cannot be computed. */
  readonly delta = input<number | null>(null);
  /** Whether a positive delta is good (true) or bad (false). */
  readonly deltaUnit = input<'%' | 'pts'>('%');
  readonly deltaPositiveIsGood = input(true);
  /** Series rendered as an inline sparkline. */
  readonly sparkline = input<readonly number[]>([]);

  protected readonly abs = Math.abs;
  protected readonly valueClass = computed(() => cn('text-4xl max-[360px]:text-3xl font-semibold tracking-tight tabular-nums', this.tone()));
  protected readonly deltaClass = computed(() => {
    const delta = this.delta();
    if (delta == null || delta === 0) return 'text-xs text-muted-foreground tabular-nums';
    const good = delta > 0 === this.deltaPositiveIsGood();
    return cn('tnum inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', good ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive');
  });
  protected readonly sparklinePoints = computed(() => {
    const values = this.sparkline();
    if (values.length < 2) return '';
    const max = Math.max(...values);
    const min = Math.min(...values);
    const span = max - min || 1;
    return values
      .map((value, index) => `${(index / (values.length - 1)) * 100},${24 - ((value - min) / span) * 24}`)
      .join(' ');
  });
}
