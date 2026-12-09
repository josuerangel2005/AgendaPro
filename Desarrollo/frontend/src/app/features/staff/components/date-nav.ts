import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import { addDays, formatDate, formatLongDate, fromDateKey, toDateKey } from '../../../core/domain';
import { cn } from '../../../shared/ui/class-names';

const NAV_BUTTON =
  'flex size-8 shrink-0 items-center justify-center rounded-full text-ink/60 outline-none transition-colors select-none hover:bg-white hover:text-ink active:translate-y-px focus-visible:ring-2 focus-visible:ring-brand/40';

/** Prototype date bar (index-v5): a rounded pill with previous / Hoy / next and the long date. */
@Component({
  selector: 'app-date-nav',
  imports: [LucideChevronLeft, LucideChevronRight],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-wrap items-center gap-3' },
  template: `
    <div class="inline-flex items-center rounded-full border border-ink/10 bg-white p-1">
      <button type="button" aria-label="Día anterior" [class]="navButton" (click)="move(-1)">
        <svg lucideChevronLeft class="size-4"></svg>
      </button>
      <button type="button" [class]="todayClass()" (click)="dateChange.emit(today())">Hoy</button>
      <button type="button" aria-label="Día siguiente" [class]="navButton" (click)="move(1)">
        <svg lucideChevronRight class="size-4"></svg>
      </button>
    </div>
    <div class="flex flex-col leading-tight">
      <span class="text-sm font-semibold text-foreground first-letter:uppercase tabular-nums">{{ longDate() }}</span>
      <span class="text-xs text-muted-foreground tabular-nums">{{ shortDate() }}</span>
    </div>
  `,
})
export class DateNav {
  readonly date = input.required<string>();
  readonly today = input.required<string>();

  readonly dateChange = output<string>();

  protected readonly navButton = NAV_BUTTON;

  protected readonly longDate = computed(() => formatLongDate(this.date()));
  protected readonly shortDate = computed(() => formatDate(this.date()));

  protected readonly todayClass = computed(() =>
    cn(
      'inline-flex h-8 shrink-0 items-center justify-center rounded-full px-3 text-sm font-medium outline-none transition-colors select-none active:translate-y-px focus-visible:ring-2 focus-visible:ring-brand/40',
      this.date() === this.today()
        ? 'bg-mist font-semibold text-brand'
        : 'text-ink/60 hover:bg-white hover:text-ink',
    ),
  );

  protected move(days: number): void {
    this.dateChange.emit(toDateKey(addDays(fromDateKey(this.date()), days)));
  }
}
