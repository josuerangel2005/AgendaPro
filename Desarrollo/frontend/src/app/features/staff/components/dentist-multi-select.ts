import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { LucideCheck, LucideChevronDown } from '@lucide/angular';
import { Dentist } from '../../../core/models';
import { cn } from '../../../shared/ui/class-names';

const OPTION_BASE =
  'flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm outline-none transition-colors hover:bg-secondary focus-visible:bg-secondary focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';
const OPTION_ACTIVE = 'bg-accent/60 font-medium';

/**
 * Multi-select "input list" of dentists: a field shows the chosen doctors, and opening it
 * lists every dentist so several can be marked with a check at once (WAI-APG multi-select
 * listbox). The panel stays open while the auxiliary marks doctors and closes on Escape,
 * Tab or a click outside; the selection is a list because one procedure can be performed by
 * more than one dentist.
 */
@Component({
  selector: 'app-dentist-multi-select',
  imports: [LucideCheck, LucideChevronDown],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative flex flex-col',
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    <p [id]="fieldId() + '-label'" class="mb-1.5 text-sm font-medium text-foreground">
      {{ legend() }}
    </p>
    <button
      [id]="fieldId()"
      type="button"
      aria-haspopup="listbox"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="open() ? fieldId() + '-list' : null"
      [attr.aria-labelledby]="fieldId() + '-label ' + fieldId()"
      (click)="toggle()"
      (keydown.arrowdown)="openWithFocus($event)"
      class="flex h-11 w-full items-center gap-2 rounded-md border border-input bg-muted px-3 text-left text-sm outline-none transition-colors hover:border-primary/40 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:h-10"
    >
      <span
        [class]="
          cn(
            'min-w-0 flex-1 truncate',
            selectedIds().length === 0 ? 'text-placeholder-foreground' : 'text-foreground'
          )
        "
      >
        {{ summary() }}
      </span>
      <svg
        lucideChevronDown
        [class]="cn('size-4 shrink-0 text-muted-foreground transition-transform', open() && 'rotate-180')"
        aria-hidden="true"
      ></svg>
    </button>

    @if (open()) {
      <div
        [id]="fieldId() + '-list'"
        role="listbox"
        aria-multiselectable="true"
        [attr.aria-labelledby]="fieldId() + '-label'"
        (keydown)="onListKeydown($event)"
        class="absolute top-full left-0 z-30 mt-1 flex max-h-72 w-full flex-col gap-0.5 overflow-y-auto rounded-xl border border-border bg-popover p-1"
      >
        @if (dentists().length === 0) {
          <p class="px-2 py-3 text-sm text-muted-foreground">{{ emptyMessage() }}</p>
        } @else {
          @for (dentist of dentists(); track dentist.id) {
            @let active = isSelected(dentist.id);
            <button
              type="button"
              role="option"
              [attr.aria-selected]="active"
              [tabindex]="-1"
              [attr.aria-label]="(active ? 'Quitar ' : 'Agregar ') + dentist.name"
              (click)="toggleDentist(dentist.id)"
              [class]="cn(optionBase, active && optionActive)"
            >
              @if (dentist.photoUrl) {
                <img [src]="dentist.photoUrl" alt="" class="size-8 shrink-0 rounded-full object-cover" />
              } @else {
                <span
                  [class]="
                    cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                      active ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'
                    )
                  "
                  aria-hidden="true"
                >
                  {{ dentist.initials }}
                </span>
              }
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="truncate text-sm font-medium leading-tight">{{ dentist.name }}</span>
                <span class="truncate text-xs text-muted-foreground">{{ dentist.specialty }}</span>
              </span>
              @if (active) {
                <svg lucideCheck class="size-5 shrink-0 text-primary" aria-hidden="true"></svg>
              }
            </button>
          }
        }
      </div>
    }
    <p class="mt-1.5 text-xs text-muted-foreground">Marca uno o varios odontólogos.</p>
  `,
})
export class DentistMultiSelect {
  readonly fieldId = input.required<string>();
  readonly dentists = input.required<readonly Dentist[]>();
  readonly selectedIds = input.required<readonly string[]>();
  readonly legend = input('Odontólogos');
  readonly placeholder = input('Selecciona los odontólogos');
  readonly emptyMessage = input('No hay odontólogos activos disponibles.');
  readonly selectionChange = output<readonly string[]>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly optionBase = OPTION_BASE;
  protected readonly optionActive = OPTION_ACTIVE;
  protected readonly cn = cn;
  protected readonly open = signal(false);

  /** What the field shows: the placeholder, one name, or how many doctors are marked. */
  protected readonly summary = computed(() => {
    const selected = this.selected();
    if (selected.length === 0) return this.placeholder();
    if (selected.length === 1) return selected[0].name;
    return `${selected.length} odontólogos seleccionados`;
  });

  private readonly selected = computed(() =>
    this.dentists().filter((dentist) => this.selectedIds().includes(dentist.id)),
  );

  protected isSelected(id: string): boolean {
    return this.selectedIds().includes(id);
  }

  protected toggle(): void {
    this.open.update((open) => !open);
  }

  protected openWithFocus(event: Event): void {
    event.preventDefault();
    this.open.set(true);
    this.focusFirstOption();
  }

  protected toggleDentist(id: string): void {
    const ids = this.selectedIds();
    this.selectionChange.emit(
      ids.includes(id) ? ids.filter((selected) => selected !== id) : [...ids, id],
    );
  }

  /** Arrows move the focus among the doctors; Space and Enter mark, because each row is a button. */
  protected onListKeydown(event: KeyboardEvent): void {
    if (event.key === 'Tab') {
      // Leaving the panel closes it, the way a click outside it does.
      this.open.set(false);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const options = this.options();
    if (options.length === 0) return;
    event.preventDefault();
    let index = options.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = options.length - 1;
    else if (index === -1) index = 0;
    else {
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      index = (index + delta + options.length) % options.length;
    }
    options[index].focus();
  }

  protected onDocumentPointerDown(event: Event): void {
    if (!this.open()) return;
    if (!this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }

  protected onEscape(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.trigger()?.focus();
  }

  private options(): HTMLButtonElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLButtonElement>('[role="option"]'));
  }

  /** The panel only exists after the change detection this turn schedules. */
  private focusFirstOption(): void {
    setTimeout(() => this.options()[0]?.focus());
  }

  private trigger(): HTMLButtonElement | null {
    return this.host.nativeElement.querySelector<HTMLButtonElement>('button[aria-haspopup="listbox"]');
  }
}
