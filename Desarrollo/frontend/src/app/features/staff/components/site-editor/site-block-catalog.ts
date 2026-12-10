import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { SiteBlock, SiteBlockType } from '../../../../core/clinic/site-content';
import { BLOCK_CATALOG, BLOCK_TYPE_LABELS } from './site-editor-model';

@Component({
  selector: 'app-site-block-catalog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    <span id="site-catalog-label" class="text-sm font-medium text-foreground">Agregar bloque</span>
    <input
      type="search"
      aria-label="Buscar bloque"
      placeholder="Buscar un bloque…"
      class="h-9 w-full rounded-md border border-input bg-muted px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      (input)="onSearch($event)"
      (keydown.arrowDown)="focusFirst($event)"
    />
    <div
      role="listbox"
      aria-labelledby="site-catalog-label"
      class="max-h-56 overflow-y-auto rounded-md border border-input bg-card"
    >
      @if (filtered().length === 0) {
        <p class="px-3 py-2 text-sm text-muted-foreground">Sin resultados.</p>
      }
      @for (type of filtered(); track type; let i = $index) {
        <button
          type="button"
          role="option"
          [id]="'site-catalog-option-' + type"
          [attr.aria-selected]="false"
          [tabIndex]="i === activeIndex() ? 0 : -1"
          class="flex w-full items-center px-3 py-2 text-left text-sm text-foreground outline-none hover:bg-secondary focus-visible:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          (click)="choose(type)"
          (keydown)="onKeydown($event, i)"
        >
          {{ labelOf(type) }}
        </button>
      }
    </div>
  `,
})
export class SiteBlockCatalog {
  readonly blocks = input.required<readonly SiteBlock[]>();

  readonly add = output<SiteBlockType>();

  protected readonly query = signal('');
  protected readonly activeIndex = signal(0);

  protected readonly available = computed<readonly SiteBlockType[]>(() => {
    const hasBooking = this.blocks().some((block) => block.type === 'booking');
    return BLOCK_CATALOG.filter((type) => type !== 'booking' || !hasBooking);
  });

  protected readonly filtered = computed<readonly SiteBlockType[]>(() => {
    const query = this.query().trim().toLowerCase();
    if (query === '') {
      return this.available();
    }
    return this.available().filter((type) => BLOCK_TYPE_LABELS[type].toLowerCase().includes(query));
  });

  protected labelOf(type: SiteBlockType): string {
    return BLOCK_TYPE_LABELS[type];
  }

  protected onSearch(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.activeIndex.set(0);
  }

  protected choose(type: SiteBlockType): void {
    this.add.emit(type);
    this.query.set('');
    this.activeIndex.set(0);
  }

  protected focusFirst(event: Event): void {
    event.preventDefault();
    this.activeIndex.set(0);
    const type = this.filtered()[0];
    if (type) {
      document.getElementById(`site-catalog-option-${type}`)?.focus();
    }
  }

  protected onKeydown(event: KeyboardEvent, index: number): void {
    const options = this.filtered();
    if (options.length === 0) {
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.focusOption(Math.min(index + 1, options.length - 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.focusOption(Math.max(index - 1, 0));
        break;
      case 'Home':
        event.preventDefault();
        this.focusOption(0);
        break;
      case 'End':
        event.preventDefault();
        this.focusOption(options.length - 1);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        this.choose(options[index]);
        break;
    }
  }

  private focusOption(index: number): void {
    this.activeIndex.set(index);
    const type = this.filtered()[index];
    if (type) {
      document.getElementById(`site-catalog-option-${type}`)?.focus();
    }
  }
}
