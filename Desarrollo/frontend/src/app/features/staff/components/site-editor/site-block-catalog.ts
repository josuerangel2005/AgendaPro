import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { SiteBlock, SiteBlockType } from '../../../../core/clinic/site-content';
import { BLOCK_CATALOG, BLOCK_TYPE_LABELS } from './site-editor-model';

const BLOCK_DESCRIPTIONS: Record<SiteBlockType, string> = {
  hero: 'Título principal, imagen y botones de acción.',
  quickInfo: 'Horario, teléfono y dirección de un vistazo.',
  booking: 'Formulario de reserva de citas.',
  services: 'Lista de servicios con sus precios.',
  team: 'Presenta a los profesionales de la clínica.',
  hoursLocation: 'Horarios, mapa y cómo llegar.',
  contact: 'Datos de contacto y formulario de mensaje.',
  text: 'Un bloque de texto libre.',
  imageText: 'Una imagen junto a un texto.',
  gallery: 'Una colección de imágenes.',
  faq: 'Preguntas y respuestas frecuentes.',
  cta: 'Invita a reservar o llamar.',
  testimonials: 'Opiniones cortas de pacientes.',
};

@Component({
  selector: 'app-site-block-catalog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    <span id="site-catalog-label" class="sr-only">Agregar bloque</span>
    <input
      type="search"
      aria-label="Buscar bloque"
      placeholder="Buscar un bloque…"
      class="h-10 w-full rounded-md border border-input bg-muted px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      (input)="onSearch($event)"
      (keydown.arrowDown)="focusFirst($event)"
    />
    <div role="listbox" aria-labelledby="site-catalog-label" class="grid gap-2 sm:grid-cols-2">
      @if (filtered().length === 0) {
        <p class="col-span-full px-3 py-4 text-sm text-muted-foreground">No hay bloques que coincidan.</p>
      }
      @for (type of filtered(); track type; let i = $index) {
        <button
          type="button"
          role="option"
          [id]="'site-catalog-option-' + type"
          [attr.aria-selected]="false"
          [attr.aria-disabled]="isAdded(type)"
          [disabled]="isAdded(type)"
          [tabIndex]="i === activeIndex() ? 0 : -1"
          class="flex min-h-24 flex-col items-start gap-1 rounded-2xl border border-border bg-card p-3 text-left outline-none hover:border-primary/40 hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          (click)="choose(type)"
          (keydown)="onKeydown($event, i)"
        >
          <span class="flex w-full items-center justify-between gap-2">
            <span class="text-sm font-medium text-foreground">{{ labelOf(type) }}</span>
            @if (isAdded(type)) {
              <span class="rounded-full bg-secondary px-1.5 text-[11px] font-medium text-muted-foreground">En la página</span>
            }
          </span>
          <span class="text-xs text-muted-foreground">{{ descriptionOf(type) }}</span>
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

  protected readonly available = computed<readonly SiteBlockType[]>(() => BLOCK_CATALOG);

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

  protected descriptionOf(type: SiteBlockType): string {
    return BLOCK_DESCRIPTIONS[type];
  }

  protected isAdded(type: SiteBlockType): boolean {
    return type === 'booking' && this.blocks().some((block) => block.type === 'booking');
  }

  protected onSearch(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.activeIndex.set(0);
  }

  protected choose(type: SiteBlockType): void {
    if (this.isAdded(type)) {
      return;
    }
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
      case 'ArrowRight':
        event.preventDefault();
        this.focusOption(Math.min(index + 1, options.length - 1));
        break;
      case 'ArrowUp':
      case 'ArrowLeft':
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
