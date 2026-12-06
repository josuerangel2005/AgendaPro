import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BigButton } from './big-button';

/**
 * Page controls for a client-side list. The caller owns the data and the current
 * page; this component only reports the page the user asked for.
 */
@Component({
  selector: 'app-pagination',
  imports: [BigButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3' },
  template: `
    <p role="status" aria-live="polite" class="text-sm text-muted-foreground tabular-nums">
      Mostrando {{ first() }} a {{ last() }} de {{ total() }} · Página {{ page() }} de {{ pageCount() }}
    </p>
    <div class="flex flex-wrap gap-2">
      <button
        type="button"
        appBigButton
        variant="ghost"
        size="md"
        [disabled]="page() <= 1"
        aria-label="Página anterior"
        (click)="go(page() - 1)"
      >
        Anterior
      </button>
      <button
        type="button"
        appBigButton
        variant="ghost"
        size="md"
        [disabled]="page() >= pageCount()"
        aria-label="Página siguiente"
        (click)="go(page() + 1)"
      >
        Siguiente
      </button>
    </div>
  `,
})
export class Pagination {
  readonly page = input.required<number>();
  readonly pageCount = input.required<number>();
  readonly total = input.required<number>();
  readonly pageSize = input.required<number>();
  readonly pageChange = output<number>();

  protected readonly first = computed(() => (this.page() - 1) * this.pageSize() + 1);
  protected readonly last = computed(() => Math.min(this.page() * this.pageSize(), this.total()));

  protected go(page: number): void {
    if (page < 1 || page > this.pageCount() || page === this.page()) return;
    this.pageChange.emit(page);
  }
}
