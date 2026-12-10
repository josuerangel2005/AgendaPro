import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import {
  LucideChevronDown,
  LucideEllipsis,
  LucideEye,
  LucideEyeOff,
  LucideGripVertical,
  LucidePlus,
} from '@lucide/angular';
import { SiteBlock, fillClinic } from '../../../../core/clinic/site-content';
import { BLOCK_TYPE_LABELS } from './site-editor-model';

@Component({
  selector: 'app-site-block-list',
  imports: [
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    LucideChevronDown,
    LucideEllipsis,
    LucideEye,
    LucideEyeOff,
    LucideGripVertical,
    LucidePlus,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    <ul cdkDropList (cdkDropListDropped)="onDrop($event)" class="flex flex-col gap-2">
      @for (block of blocks(); track block.id; let i = $index) {
        <li
          cdkDrag
          [cdkDragData]="block"
          [attr.data-block-id]="block.id"
          class="rounded-2xl border bg-card"
          [class.border-primary]="block.id === selectedId()"
          [class.border-border]="block.id !== selectedId()"
        >
          <div class="flex items-start gap-1 p-2">
            <button
              type="button"
              cdkDragHandle
              class="mt-1 cursor-grab rounded px-1 py-1 text-muted-foreground hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
              [attr.aria-label]="'Arrastrar para mover ' + labelOf(block)"
            >
              <svg lucideGripVertical class="size-4" aria-hidden="true"></svg>
            </button>
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
              [attr.aria-expanded]="isOpen(block)"
              (click)="onToggle(block)"
              (keydown)="onKeydown($event, block)"
            >
              <span class="flex size-8 shrink-0 items-center justify-center rounded-md bg-secondary text-primary">
                <svg lucidePlus class="size-4" aria-hidden="true"></svg>
              </span>
              <span class="flex min-w-0 flex-col">
                <span class="flex items-center gap-1.5">
                  <span class="truncate text-sm font-medium text-foreground">{{ labelOf(block) }}</span>
                  <span class="font-mono text-xs text-muted-foreground">#{{ block.anchor }}</span>
                  @if (block.hidden) {
                    <span class="rounded-full bg-secondary px-1.5 text-[11px] font-medium text-muted-foreground">Oculto</span>
                  }
                </span>
                <span class="truncate text-xs text-muted-foreground">{{ summaryOf(block) }}</span>
              </span>
            </button>
            <div class="flex shrink-0 items-center gap-0.5">
              @if (block.type === 'booking') {
                <span class="px-1 text-xs font-medium text-muted-foreground" title="Bloque obligatorio">Obligatorio</span>
              } @else {
                <button
                  type="button"
                  class="rounded px-1 py-1 text-muted-foreground hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
                  [attr.title]="block.hidden ? 'Mostrar en el sitio' : 'Ocultar del sitio'"
                  [attr.aria-label]="block.hidden ? 'Mostrar en el sitio' : 'Ocultar del sitio'"
                  (click)="toggleHidden.emit(block.id)"
                >
                  @if (block.hidden) {
                    <svg lucideEyeOff class="size-4" aria-hidden="true"></svg>
                  } @else {
                    <svg lucideEye class="size-4" aria-hidden="true"></svg>
                  }
                </button>
              }
              <div class="relative">
                <button
                  type="button"
                  class="rounded px-1 py-1 text-muted-foreground hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Más acciones"
                  aria-haspopup="menu"
                  [attr.aria-expanded]="openMenuId() === block.id"
                  (click)="toggleMenu(block.id)"
                >
                  <svg lucideEllipsis class="size-4" aria-hidden="true"></svg>
                </button>
                @if (openMenuId() === block.id) {
                  <div
                    role="menu"
                    class="absolute right-0 z-10 mt-1 flex w-52 flex-col rounded-md border border-border bg-card p-1 text-sm"
                  >
                    <button type="button" role="menuitem" class="rounded px-2 py-1.5 text-left hover:bg-secondary" (click)="run(insertBelow, block)">
                      Insertar bloque debajo
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      class="rounded px-2 py-1.5 text-left hover:bg-secondary disabled:opacity-40"
                      [disabled]="i === 0"
                      (click)="run(moveUp, block)"
                    >
                      Mover arriba
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      class="rounded px-2 py-1.5 text-left hover:bg-secondary disabled:opacity-40"
                      [disabled]="i === blocks().length - 1"
                      (click)="run(moveDown, block)"
                    >
                      Mover abajo
                    </button>
                    <button type="button" role="menuitem" class="rounded px-2 py-1.5 text-left hover:bg-secondary" (click)="run(duplicate, block)">
                      Duplicar
                    </button>
                    @if (block.type !== 'booking') {
                      <button type="button" role="menuitem" class="rounded px-2 py-1.5 text-left hover:bg-secondary" (click)="run(toggleHidden, block)">
                        {{ block.hidden ? 'Mostrar' : 'Ocultar' }}
                      </button>
                    }
                    <button type="button" role="menuitem" class="rounded px-2 py-1.5 text-left hover:bg-secondary" (click)="copyLink(block)">
                      Copiar enlace
                    </button>
                    @if (block.type !== 'booking') {
                      <button type="button" role="menuitem" class="rounded px-2 py-1.5 text-left text-destructive hover:bg-destructive/10" (click)="run(remove, block)">
                        Eliminar
                      </button>
                    }
                  </div>
                }
              </div>
              <button
                type="button"
                class="rounded px-1 py-1 text-muted-foreground hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
                [attr.aria-label]="isOpen(block) ? 'Contraer ' + labelOf(block) : 'Expandir ' + labelOf(block)"
                [attr.aria-expanded]="isOpen(block)"
                (click)="onToggle(block)"
              >
                <svg
                  lucideChevronDown
                  class="size-4 transition-transform"
                  [class.rotate-180]="isOpen(block)"
                  aria-hidden="true"
                ></svg>
              </button>
            </div>
          </div>
        </li>
      }
    </ul>
    <p class="sr-only" role="status" aria-live="polite">{{ announcement() }}</p>
  `,
})
export class SiteBlockList {
  readonly blocks = input.required<readonly SiteBlock[]>();
  readonly selectedId = input<string | null>(null);
  /** Name the `{clinica}` token of a block summary resolves to (S4). */
  readonly clinicName = input<string>('');

  readonly select = output<string>();
  readonly moveUp = output<string>();
  readonly moveDown = output<string>();
  readonly duplicate = output<string>();
  readonly toggleHidden = output<string>();
  readonly remove = output<string>();
  readonly insertBelow = output<string>();
  readonly reorder = output<{ id: string; toIndex: number }>();

  protected readonly announcement = signal('');
  protected readonly openMenuId = signal<string | null>(null);
  private readonly manualOpen = signal<ReadonlyMap<string, boolean>>(new Map());

  protected readonly openIds = computed(() => {
    const manual = this.manualOpen();
    const open = new Set<string>();
    for (const block of this.blocks()) {
      const forced = manual.get(block.id);
      if (forced === true || (forced === undefined && block.id === this.selectedId())) {
        open.add(block.id);
      }
    }
    return open;
  });

  protected labelOf(block: SiteBlock): string {
    return BLOCK_TYPE_LABELS[block.type];
  }

  protected summaryOf(block: SiteBlock): string {
    const data = block.data as { title?: unknown };
    const title = typeof data.title === 'string' ? data.title.trim() : '';
    return title === '' ? 'Sin título' : fillClinic(title, this.clinicName());
  }

  protected isOpen(block: SiteBlock): boolean {
    return this.openIds().has(block.id);
  }

  protected onToggle(block: SiteBlock): void {
    this.select.emit(block.id);
    const next = new Map(this.manualOpen());
    next.set(block.id, !this.isOpen(block));
    this.manualOpen.set(next);
    this.openMenuId.set(null);
  }

  expandAll(): void {
    const next = new Map(this.manualOpen());
    for (const block of this.blocks()) {
      next.set(block.id, true);
    }
    this.manualOpen.set(next);
  }

  collapseAll(): void {
    const next = new Map(this.manualOpen());
    for (const block of this.blocks()) {
      next.set(block.id, false);
    }
    this.manualOpen.set(next);
  }

  protected toggleMenu(id: string): void {
    this.openMenuId.set(this.openMenuId() === id ? null : id);
  }

  protected run(action: { emit: (id: string) => void }, block: SiteBlock): void {
    this.openMenuId.set(null);
    action.emit(block.id);
  }

  protected copyLink(block: SiteBlock): void {
    this.openMenuId.set(null);
    const link = `#${block.anchor}`;
    void navigator.clipboard?.writeText(link).catch(() => undefined);
    this.announcement.set(`Enlace ${link} copiado.`);
  }

  onDrop(event: CdkDragDrop<readonly SiteBlock[]>): void {
    if (event.previousIndex === event.currentIndex) {
      return;
    }
    const block =
      (event.item.data as SiteBlock | undefined) ?? this.blocks()[event.previousIndex];
    if (!block) {
      return;
    }
    this.reorder.emit({ id: block.id, toIndex: event.currentIndex });
    this.announcement.set(
      `Se movió ${this.labelOf(block)} a la posición ${event.currentIndex + 1}.`,
    );
  }

  protected onKeydown(event: KeyboardEvent, block: SiteBlock): void {
    if (event.key === 'Escape') {
      this.openMenuId.set(null);
      return;
    }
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
