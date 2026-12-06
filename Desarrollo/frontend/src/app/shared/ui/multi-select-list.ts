import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { LucideCircleAlert } from '@lucide/angular';
import { cn } from './class-names';

export interface MultiSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/**
 * Scalable multi-value selector: a searchable listbox with selected chips, instead of
 * a fixed grid of checkboxes that grows without bound as the catalogue grows.
 */
@Component({
  selector: 'app-multi-select-list',
  imports: [LucideCircleAlert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col' },
  template: `
    <span [id]="fieldId() + '-label'" class="mb-1.5 block text-sm font-medium text-foreground">
      {{ label() }}
    </span>

    @if (selectedOptions().length > 0) {
      <div class="mb-2 flex flex-wrap gap-1.5">
        @for (selected of selectedOptions(); track selected.value) {
          <span class="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-foreground">
            {{ selected.label }}
            <button
              type="button"
              class="rounded-full px-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              [attr.aria-label]="'Quitar ' + selected.label"
              (click)="toggle(selected.value)"
            >
              ×
            </button>
          </span>
        }
      </div>
    }

    @if (searchable() && options().length > searchThreshold()) {
      <input
        type="search"
        class="mb-2 h-9 w-full rounded-md border border-input bg-muted px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        placeholder="Buscar…"
        [value]="query()"
        [attr.aria-label]="'Buscar ' + label()"
        (input)="query.set(($any($event.target).value ?? '').toString())"
        (keydown.arrowDown)="focusFirst($event)"
      />
    }

    <div
      role="listbox"
      [attr.aria-multiselectable]="true"
      [attr.aria-labelledby]="fieldId() + '-label'"
      [attr.aria-describedby]="describedBy()"
      [attr.aria-invalid]="!!error()"
      [class]="listClass()"
      (keydown)="onKeydown($event)"
    >
      @if (filteredOptions().length === 0) {
        <p class="px-3 py-2 text-sm text-muted-foreground">Sin resultados.</p>
      }
      @for (option of filteredOptions(); track option.value; let index = $index) {
        <button
          type="button"
          role="option"
          [id]="optionId(option.value)"
          [attr.aria-selected]="isSelected(option.value)"
          [attr.aria-disabled]="option.disabled || null"
          [disabled]="option.disabled"
          [tabIndex]="index === activeIndex() ? 0 : -1"
          [class]="optionClass(option.value, option.disabled === true)"
          (click)="select(option.value, index)"
        >
          <span>{{ option.label }}</span>
          @if (isSelected(option.value)) {
            <span aria-hidden="true" class="text-primary">✓</span>
          }
        </button>
      }
    </div>

    @if (error()) {
      <p [id]="fieldId() + '-error'" role="alert" class="mt-1.5 flex items-start gap-2 text-sm font-medium text-destructive">
        <svg lucideCircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true"></svg>
        <span>{{ error() }}</span>
      </p>
    } @else if (hint()) {
      <p [id]="fieldId() + '-hint'" class="mt-1.5 text-xs text-muted-foreground">{{ hint() }}</p>
    }
  `,
})
export class MultiSelectList {
  readonly fieldId = input.required<string>();
  readonly label = input.required<string>();
  readonly hint = input<string>();
  readonly error = input<string>();
  readonly options = input.required<readonly MultiSelectOption[]>();
  readonly value = input.required<readonly string[]>();
  readonly searchable = input(true);
  readonly searchThreshold = input(6);
  readonly valueChange = output<string[]>();

  protected readonly query = signal('');
  protected readonly activeIndex = signal(0);

  protected readonly selectedOptions = computed(() => {
    const byValue = new Map(this.options().map(option => [option.value, option]));
    return this.value()
      .map(value => byValue.get(value))
      .filter((option): option is MultiSelectOption => option != null);
  });

  protected readonly filteredOptions = computed(() => {
    const query = this.query().trim().toLowerCase();
    if (!query) return this.options();
    return this.options().filter(option => option.label.toLowerCase().includes(query));
  });

  protected readonly describedBy = computed(() => {
    if (this.error()) return `${this.fieldId()}-error`;
    if (this.hint()) return `${this.fieldId()}-hint`;
    return null;
  });

  protected readonly listClass = computed(() =>
    cn(
      'max-h-56 overflow-y-auto rounded-md border bg-card',
      this.error() ? 'border-destructive' : 'border-input',
    ),
  );

  protected isSelected(value: string): boolean {
    return this.value().includes(value);
  }

  protected optionId(value: string): string {
    return `${this.fieldId()}-option-${value}`;
  }

  protected optionClass(value: string, disabled: boolean): string {
    return cn(
      'flex w-full items-center justify-between px-3 py-2 text-left text-sm outline-none',
      'hover:bg-secondary focus-visible:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
      this.isSelected(value) && 'bg-primary/10 font-medium',
      disabled && 'cursor-not-allowed opacity-50',
      this.activeIndex() >= 0 && this.filteredOptions().findIndex(option => option.value === value) === this.activeIndex()
        ? 'ring-1 ring-ring ring-inset'
        : '',
    );
  }

  protected select(value: string, index: number): void {
    this.activeIndex.set(index);
    this.toggle(value);
  }

  protected toggle(value: string): void {
    const option = this.options().find(candidate => candidate.value === value);
    if (!option || option.disabled) return;
    const next = this.isSelected(value)
      ? this.value().filter(current => current !== value)
      : [...this.value(), value];
    if (next.length === 0) return;
    this.valueChange.emit(next);
  }

  protected focusFirst(event: Event): void {
    event.preventDefault();
    this.focusOption(0);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const options = this.filteredOptions();
    if (options.length === 0) return;
    const current = Math.min(this.activeIndex(), options.length - 1);

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.focusOption(Math.min(current + 1, options.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.focusOption(Math.max(current - 1, 0));
    } else if (event.key === 'Home') {
      event.preventDefault();
      this.focusOption(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      this.focusOption(options.length - 1);
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      this.toggle(options[current].value);
    }
  }

  private focusOption(index: number): void {
    const option = this.filteredOptions()[index];
    if (!option) return;
    this.activeIndex.set(index);
    const element = document.getElementById(this.optionId(option.value));
    element?.focus();
  }
}
