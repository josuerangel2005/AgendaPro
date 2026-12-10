import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { SiteBlock } from '../../../../core/clinic/site-content';
import { BLOCK_TYPE_LABELS } from './site-editor-model';

@Component({
  selector: 'app-site-block-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    <ul class="flex flex-col gap-2">
      @for (block of blocks(); track block.id; let i = $index) {
        <li
          [attr.data-block-id]="block.id"
          class="flex items-start gap-2 rounded-md border border-border bg-card p-2"
          [class.border-primary]="block.id === selectedId()"
        >
          <button
            type="button"
            class="flex min-w-0 flex-1 flex-col items-start gap-0.5 rounded px-2 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            [attr.aria-pressed]="block.id === selectedId()"
            (click)="select.emit(block.id)"
            (keydown)="onKeydown($event, block)"
          >
            <span class="text-sm font-medium text-foreground">
              {{ labelOf(block) }}
              <span class="font-normal text-muted-foreground">#{{ block.anchor }}</span>
            </span>
            @if (block.hidden) {
              <span class="text-xs font-medium text-muted-foreground">Oculto</span>
            }
          </button>
          <div class="flex shrink-0 flex-wrap items-center justify-end gap-1">
            <button
              type="button"
              class="rounded px-2 py-1 text-xs font-medium text-foreground hover:bg-secondary disabled:opacity-40"
              [disabled]="i === 0"
              (click)="moveUp.emit(block.id)"
            >
              Subir
            </button>
            <button
              type="button"
              class="rounded px-2 py-1 text-xs font-medium text-foreground hover:bg-secondary disabled:opacity-40"
              [disabled]="i === blocks().length - 1"
              (click)="moveDown.emit(block.id)"
            >
              Bajar
            </button>
            <button
              type="button"
              class="rounded px-2 py-1 text-xs font-medium text-foreground hover:bg-secondary"
              (click)="duplicate.emit(block.id)"
            >
              Duplicar
            </button>
            @if (block.type !== 'booking') {
              <button
                type="button"
                class="rounded px-2 py-1 text-xs font-medium text-foreground hover:bg-secondary"
                (click)="toggleHidden.emit(block.id)"
              >
                {{ block.hidden ? 'Mostrar' : 'Ocultar' }}
              </button>
              <button
                type="button"
                class="rounded px-2 py-1 text-xs font-medium text-destructive hover:bg-destructive/10"
                (click)="remove.emit(block.id)"
              >
                Eliminar
              </button>
            }
          </div>
        </li>
      }
    </ul>
  `,
})
export class SiteBlockList {
  readonly blocks = input.required<readonly SiteBlock[]>();
  readonly selectedId = input<string | null>(null);

  readonly select = output<string>();
  readonly moveUp = output<string>();
  readonly moveDown = output<string>();
  readonly duplicate = output<string>();
  readonly toggleHidden = output<string>();
  readonly remove = output<string>();

  protected labelOf(block: SiteBlock): string {
    return BLOCK_TYPE_LABELS[block.type];
  }

  protected onKeydown(event: KeyboardEvent, block: SiteBlock): void {
    if (!event.altKey) {
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.moveUp.emit(block.id);
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.moveDown.emit(block.id);
    }
  }
}
